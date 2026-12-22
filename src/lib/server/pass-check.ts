/**
 * Whether an output is a Prism Pass that counts now, and whose it is. All of
 * it is read from raw transactions and their signatures, never from an index.
 *
 * MintFlow mints a pass into a period collection ("Prism Pass 2027") that
 * belongs to the root collection. Anyone can write the root's id into an item
 * of their own, so an item only counts when the root's signer signed it, and
 * a period collection only when that signer signed it, it names the root as
 * its parent and it spent the root's satoshi.
 */
import { Inscription, MAP, Sigma, SigmaAlgorithm } from "@1sat/templates";
import { Hash, type Transaction, Utils } from "@bsv/sdk";
import { passPeriod, periodCounts } from "@/lib/prism-pass";
import { type Chain, chain as mainnet } from "./chain";

export interface HeldPass {
	/** hash160 of the key that can spend the pass. */
	ownerKeyHash: string;
}

function parseOutpoint(outpoint: string): { txid: string; vout: number } {
	const match = /^([0-9a-f]{64})_(0|[1-9]\d{0,8})$/.exec(outpoint);
	if (!match) throw new TypeError(`not an outpoint: ${outpoint}`);
	return { txid: match[1], vout: Number(match[2]) };
}

export function isOutpoint(value: unknown): value is string {
	try {
		parseOutpoint(value as string);
		return typeof value === "string";
	} catch {
		return false;
	}
}

/** The address whose SIGMA signature covers an output, or null. */
function signerOf(tx: Transaction, vout: number): string | null {
	const script = tx.outputs[vout]?.lockingScript;
	const sig = script && Sigma.parseFromScript(script, vout)[0];
	// Only BSM ties the signature to the address it names.
	if (sig?.algorithm !== SigmaAlgorithm.BSM) return null;
	try {
		return Sigma.verifyTransaction(tx, vout) ? sig.address : null;
	} catch {
		return null;
	}
}

/** Whether an inscription names `collectionId` as its parent. */
function hasParent(tx: Transaction, vout: number, collectionId: string) {
	const parent = Inscription.decode(tx.outputs[vout].lockingScript)?.parent;
	const { txid, vout: parentVout } = parseOutpoint(collectionId);
	const expected = new Utils.Writer()
		.writeReverse(Utils.toArray(txid, "hex"))
		.writeUInt32LE(parentVout)
		.toArray();
	return !!parent && Utils.toHex(Array.from(parent)) === Utils.toHex(expected);
}

function mapOf(tx: Transaction, vout: number): Record<string, string> {
	const script = tx.outputs[vout]?.lockingScript;
	return (script && MAP.decode(script)?.data) || {};
}

/** The signer of a collection, or null when it is not a signed collection. */
function collectionSigner(tx: Transaction, vout: number): string | null {
	const map = mapOf(tx, vout);
	return tx.outputs[vout]?.satoshis === 1 &&
		map.type === "ord" &&
		map.subType === "collection"
		? signerOf(tx, vout)
		: null;
}

/** Where the satoshi of a 1-sat output was first inscribed; null if not 1 sat. */
async function originOf(chain: Chain, outpoint: string) {
	let { txid, vout } = parseOutpoint(outpoint);
	for (;;) {
		const tx = await chain.tx(txid);
		if (tx.outputs[vout]?.satoshis !== 1) return null;
		let offset = tx.outputs
			.slice(0, vout)
			.reduce((sum, output) => sum + (output.satoshis ?? 0), 0);
		let previous: { txid: string; vout: number } | null = null;
		for (const input of tx.inputs) {
			const sourceTxid = input.sourceTXID as string;
			// A coinbase input has no source: the satoshi begins here.
			if (/^0+$/.test(sourceTxid)) break;
			const source = await chain.tx(sourceTxid);
			const satoshis = source.outputs[input.sourceOutputIndex]?.satoshis ?? 0;
			if (offset < satoshis) {
				if (satoshis === 1) {
					previous = { txid: sourceTxid, vout: input.sourceOutputIndex };
				}
				break;
			}
			offset -= satoshis;
		}
		if (!previous) return `${txid}_${vout}`;
		({ txid, vout } = previous);
	}
}

/** Whether `id` is the root, or a period collection of it by the same signer. */
async function belongsToRoot(
	chain: Chain,
	id: string,
	root: string,
	rootSigner: string,
): Promise<boolean> {
	if (id === root) return true;
	const { txid, vout } = parseOutpoint(id);
	const tx = await chain.tx(txid);
	if (collectionSigner(tx, vout) !== rootSigner || !hasParent(tx, vout, root)) {
		return false;
	}
	for (const input of tx.inputs) {
		const spent = `${input.sourceTXID}_${input.sourceOutputIndex}`;
		if ((await originOf(chain, spent)) === root) return true;
	}
	return false;
}

/**
 * The key hash that alone can spend a script: P2PKH, with or without the
 * inscription before it and data after OP_RETURN. A pass listed for sale is
 * in another script, and belongs to nobody here.
 */
function ownerKeyHash(script: number[]): string | null {
	const match = /^76a914([0-9a-f]{40})88ac(?:6a[0-9a-f]*)?$/.exec(
		stripInscription(script),
	);
	return match ? match[1] : null;
}

/** The script in hex, without the inscription envelope it starts with. */
function stripInscription(script: number[]): string {
	if (script[0] !== 0x00 || script[1] !== 0x63) return Utils.toHex(script);
	let i = 2;
	while (i < script.length && script[i] !== 0x68) {
		const op = script[i++];
		if (op <= 0x4b) i += op;
		else if (op <= 0x4e) {
			const size = 2 ** (op - 0x4c);
			let length = 0;
			for (let k = size - 1; k >= 0; k--) length = length * 256 + script[i + k];
			i += size + length;
		}
	}
	return Utils.toHex(script.slice(i + 1));
}

/**
 * The pass at `outpoint` if it counts at `at`, or null: not a genuine pass of
 * `root`, for a period that is over, spent, or in a sale. Throws when the chain can't
 * be read, so that is never mistaken for "not a member".
 */
export async function readHeldPass(
	outpoint: string,
	root: string,
	at: Date = new Date(),
	chain: Chain = mainnet,
): Promise<HeldPass | null> {
	const { txid, vout } = parseOutpoint(outpoint);
	const output = (await chain.tx(txid)).outputs[vout];
	if (output?.satoshis !== 1) return null;
	const script = output.lockingScript.toBinary();
	const owner = ownerKeyHash(script);
	if (!owner) return null;

	// The pass is what it was minted as, whatever is inscribed over it later.
	const origin = await originOf(chain, outpoint);
	if (!origin) return null;
	const minted = parseOutpoint(origin);
	const mint = await chain.tx(minted.txid);
	const map = mapOf(mint, minted.vout);
	if (map.type !== "ord" || map.subType !== "collectionItem") return null;
	let item: { collectionId?: unknown; traits?: unknown };
	try {
		item = JSON.parse(map.subTypeData);
	} catch {
		return null;
	}
	const { collectionId, traits } = item ?? {};
	if (!periodCounts(passPeriod(traits), at) || !isOutpoint(collectionId)) {
		return null;
	}

	const rootAt = parseOutpoint(root);
	const signer = collectionSigner(await chain.tx(rootAt.txid), rootAt.vout);
	if (!signer) throw new Error(`${root} is not a signed collection`);
	if (
		signerOf(mint, minted.vout) !== signer ||
		!hasParent(mint, minted.vout, collectionId) ||
		!(await belongsToRoot(chain, collectionId, root, signer))
	) {
		return null;
	}

	// Script indexes are asked by the byte-reversed hash.
	const scriptHash = Utils.toHex(Hash.sha256(script).reverse());
	return (await chain.isUnspent(txid, vout, scriptHash))
		? { ownerKeyHash: owner }
		: null;
}
