/** Shared by the tests of the paid routes: a KV store, a network and wallets. */
import { mock } from "bun:test";
import {
	MerklePath,
	P2PKH,
	PrivateKey,
	ProtoWallet,
	Script,
	Transaction,
	UnlockingScript,
	type WalletInterface,
} from "@bsv/sdk";
import { newPaymentSecret, paymentCommitment } from "@/lib/payment-proof";
import { FEE_ADDRESS } from "@/lib/pricing";

export const kvStore = new Map<string, unknown>();

mock.module("@vercel/kv", () => ({
	kv: {
		get: async (key: string) => kvStore.get(key) ?? null,
		set: async (key: string, value: unknown, options?: { nx?: boolean }) => {
			if (options?.nx && kvStore.has(key)) return null;
			kvStore.set(key, value);
			return "OK";
		},
		del: async (key: string) => Number(kvStore.delete(key)),
		mget: async (...keys: string[]) => keys.map((k) => kvStore.get(k) ?? null),
		// One key a step, as a store full of other people's drafts would.
		scan: async (cursor: string, { match }: { match: string }) => {
			const keys = [...kvStore.keys()];
			const next = Number(cursor) + 1;
			return [
				next < keys.length ? String(next) : "0",
				keys
					.slice(next - 1, next)
					.filter((k) => k.startsWith(match.slice(0, -1))),
			];
		},
		incr: async (key: string) => {
			const next = Number(kvStore.get(key) ?? 0) + 1;
			kvStore.set(key, next);
			return next;
		},
		decr: async (key: string) => {
			const next = Number(kvStore.get(key) ?? 0) - 1;
			kvStore.set(key, next);
			return next;
		},
	},
}));

/** What the network answers to a payment. */
export const network = { txStatus: "ACCEPTED_BY_NETWORK" };

const realFetch = globalThis.fetch;

/** Answers the payment check's calls, and refuses every other request. */
export function fakeNetwork() {
	globalThis.fetch = (async (input: RequestInfo | URL) => {
		const url = String(input instanceof Request ? input.url : input);
		if (!url.startsWith("https://api.1sat.app/1sat/arcade/tx")) {
			throw new Error(`unexpected request: ${url}`);
		}
		return Response.json({ txid: "", txStatus: network.txStatus });
	}) as typeof fetch;
}

export function restoreNetwork() {
	globalThis.fetch = realFetch;
	network.txStatus = "ACCEPTED_BY_NETWORK";
}

export function newWallet() {
	const key = PrivateKey.fromRandom();
	const wallet = new ProtoWallet(key) as unknown as WalletInterface;
	return { key, wallet };
}

/** A payment as the browser sends it. */
export function makePayment(
	satoshis: number,
	{ to = FEE_ADDRESS, secret = newPaymentSecret(), hash = "" } = {},
): string {
	const source = new Transaction();
	source.addInput({
		sourceTXID: "00".repeat(32),
		sourceOutputIndex: Math.floor(Math.random() * 2 ** 31),
		unlockingScript: new UnlockingScript(),
		sequence: 0xffffffff,
	});
	source.addOutput({
		lockingScript: new P2PKH().lock(PrivateKey.fromRandom().toAddress()),
		satoshis: satoshis + 1,
	});
	source.merklePath = new MerklePath(800_000, [
		[
			{ offset: 0, hash: source.id("hex"), txid: true },
			{ offset: 1, duplicate: true },
		],
	]);
	const tx = new Transaction();
	tx.addInput({
		sourceTransaction: source,
		sourceOutputIndex: 0,
		unlockingScript: new UnlockingScript(),
		sequence: 0xffffffff,
	});
	tx.addOutput({ lockingScript: new P2PKH().lock(to), satoshis });
	tx.addOutput({
		// The script `sendBsv` builds from `data`.
		lockingScript: Script.fromASM(
			`OP_0 OP_RETURN ${hash || paymentCommitment(secret)}`,
		),
		satoshis: 0,
	});
	return `${secret}.${Buffer.from(tx.toAtomicBEEF()).toString("hex")}`;
}
