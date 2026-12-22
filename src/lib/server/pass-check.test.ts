import { describe, expect, test } from "bun:test";
import {
	Inscription,
	MAP,
	OrdLockV2,
	Sigma,
	SigmaAlgorithm,
} from "@1sat/templates";
import {
	type LockingScript,
	P2PKH,
	PrivateKey,
	Script,
	Transaction,
	UnlockingScript,
	Utils,
} from "@bsv/sdk";
import type { Chain } from "./chain";
import { readHeldPass } from "./pass-check";

const issuer = PrivateKey.fromRandom();
const holder = PrivateKey.fromRandom();
const stranger = PrivateKey.fromRandom();
const IN_2027 = new Date("2027-06-01T00:00:00Z");

const keyHash = (key: PrivateKey) =>
	Utils.toHex(key.toPublicKey().toHash() as number[]);
const pay = (key: PrivateKey) => new P2PKH().lock(key.toAddress());

/** A chain in memory, holding the transactions the tests make. */
function fakeChain() {
	const txs = new Map<string, Transaction>();
	const spent = new Set<string>();
	const chain: Chain = {
		async tx(txid) {
			const tx = txs.get(txid);
			if (!tx) throw new Error(`no transaction ${txid}`);
			return tx;
		},
		isUnspent: async (txid, vout) => !spent.has(`${txid}_${vout}`),
	};

	function send(
		inputs: string[],
		outputs: { script: Script; satoshis: number; sign?: PrivateKey }[],
	): string {
		let tx = new Transaction();
		for (const input of inputs) {
			const [txid, vout] = input.split("_");
			spent.add(input);
			tx.addInput({
				sourceTXID: txid,
				sourceOutputIndex: Number(vout),
				unlockingScript: new UnlockingScript(),
				sequence: 0xffffffff,
			});
		}
		for (const { script, satoshis } of outputs) {
			tx.addOutput({ lockingScript: script, satoshis });
		}
		outputs.forEach(({ sign }, targetVout) => {
			if (!sign) return;
			tx = Sigma.signTransaction(tx, sign, {
				targetVout,
				refVin: inputs.length - 1,
				algorithm: SigmaAlgorithm.BSM,
			}).signedTx;
		});
		const txid = tx.id("hex");
		txs.set(txid, tx);
		return txid;
	}

	/** Money from nowhere to pay for the next transaction. */
	let coins = 0;
	const coin = () =>
		`${send(
			[`${"0".repeat(64)}_${coins++}`],
			[{ script: pay(issuer), satoshis: 100_000 }],
		)}_0`;

	return { chain, send, coin, spent };
}

function inscribe(
	owner: PrivateKey,
	map: Record<string, string>,
	parent?: string,
): LockingScript {
	const [txid, vout] = parent?.split("_") ?? [];
	return Inscription.create(new Uint8Array([1]), "model/gltf-binary", {
		parent: txid
			? new Uint8Array(
					new Utils.Writer()
						.writeReverse(Utils.toArray(txid, "hex"))
						.writeUInt32LE(Number(vout))
						.toArray(),
				)
			: undefined,
		scriptSuffix: new Script([...pay(owner).chunks, ...MAP.set(map).chunks]),
	}).lock();
}

const COLLECTION = {
	app: "mintflow",
	type: "ord",
	subType: "collection",
	name: "Prism Pass",
	subTypeData: "{}",
};
const item = (collectionId: string, period: string) => ({
	...COLLECTION,
	subType: "collectionItem",
	subTypeData: JSON.stringify({
		collectionId,
		mintNumber: 1,
		traits: [{ name: "Period", value: period }],
	}),
});

/** The root, a period collection in it, and a pass of that period. */
function mintFamily({
	period = "2027",
	categorySigner = issuer,
	passSigner = issuer,
	spendRoot = true,
	categoryParent = true,
} = {}) {
	const fake = fakeChain();
	const { send, coin } = fake;
	const root = `${send(
		[coin()],
		[{ script: inscribe(issuer, COLLECTION), satoshis: 1, sign: issuer }],
	)}_0`;
	const category = `${send(spendRoot ? [root, coin()] : [coin()], [
		{ script: pay(issuer), satoshis: 1 },
		{
			script: inscribe(issuer, COLLECTION, categoryParent ? root : undefined),
			satoshis: 1,
			sign: categorySigner,
		},
	])}_1`;
	const pass = `${send(
		[coin()],
		[
			{
				script: inscribe(holder, item(category, period), category),
				satoshis: 1,
				sign: passSigner,
			},
		],
	)}_0`;
	const check = (outpoint = pass, at = IN_2027) =>
		readHeldPass(outpoint, root, at, fake.chain);
	return { ...fake, root, category, pass, check };
}

describe("Prism Pass check", () => {
	test("a genuine pass counts for its holder", async () => {
		const { check } = mintFamily();
		expect(await check()).toEqual({ ownerKeyHash: keyHash(holder) });
	});

	test("a pass minted straight into the root counts too", async () => {
		const { send, coin, root, check } = mintFamily();
		const txid = send(
			[coin()],
			[
				{
					script: inscribe(holder, item(root, "2027"), root),
					satoshis: 1,
					sign: issuer,
				},
			],
		);
		expect(await check(`${txid}_0`)).toEqual({
			ownerKeyHash: keyHash(holder),
		});
	});

	test("counts until its period ends, a month as well as a year", async () => {
		const year = mintFamily({ period: "2027" });
		const yearAt = (at: string) => year.check(year.pass, new Date(at));
		expect(await yearAt("2026-12-22T00:00:00Z")).not.toBeNull();
		expect(await yearAt("2027-12-31T23:59:59Z")).not.toBeNull();
		expect(await yearAt("2028-01-01T00:00:00Z")).toBeNull();

		const month = mintFamily({ period: "2027-06" });
		expect(await month.check()).not.toBeNull();
		expect(
			await month.check(month.pass, new Date("2027-07-01T00:00:00Z")),
		).toBeNull();
	});

	test("a pass somebody else signed is not one of ours", async () => {
		expect(await mintFamily({ passSigner: stranger }).check()).toBeNull();
	});

	test("a period collection must be signed, name the root and spend it", async () => {
		expect(await mintFamily({ categorySigner: stranger }).check()).toBeNull();
		expect(await mintFamily({ categoryParent: false }).check()).toBeNull();
		expect(await mintFamily({ spendRoot: false }).check()).toBeNull();
	});

	test("follows the pass to whoever holds it now", async () => {
		const { send, coin, pass, check } = mintFamily();
		const moved = `${send(
			[pass, coin()],
			[{ script: pay(stranger), satoshis: 1 }],
		)}_0`;
		expect(await check(moved)).toEqual({ ownerKeyHash: keyHash(stranger) });
		expect(await check(pass)).toBeNull();
	});

	test("a satoshi that only shares a transaction with a pass is not one", async () => {
		const { send, coin, pass, check } = mintFamily();
		const txid = send(
			[pass, coin()],
			[
				{ script: pay(holder), satoshis: 1 },
				{ script: pay(stranger), satoshis: 1 },
			],
		);
		expect(await check(`${txid}_1`)).toBeNull();
	});

	test("a pass listed for sale counts for nobody", async () => {
		const { send, coin, pass, check } = mintFamily();
		const listing = OrdLockV2.lock(
			holder.toAddress(),
			holder.toAddress(),
			400_000,
		);
		const txid = send([pass, coin()], [{ script: listing, satoshis: 1 }]);
		expect(await check(`${txid}_0`)).toBeNull();
	});

	test("throws when the chain can't be read", async () => {
		const { check } = mintFamily();
		await expect(check(`${"ab".repeat(32)}_0`)).rejects.toThrow();
	});
});
