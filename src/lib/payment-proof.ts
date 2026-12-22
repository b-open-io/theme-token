import { Hash, type Transaction, Utils } from "@bsv/sdk";

/**
 * A payment to our address is public the moment it is sent, so a transaction
 * alone does not say who paid. Each payment also carries the hash of a secret
 * made in the payer's browser, in an OP_RETURN output, and only a request that
 * knows the secret can use it.
 *
 * On the wire a payment is `<secret>.<Atomic BEEF>`, both in hex.
 */
export function newPaymentSecret(): string {
	return Utils.toHex(
		Array.from(globalThis.crypto.getRandomValues(new Uint8Array(32))),
	);
}

export function paymentCommitment(secret: string): string {
	return Utils.toHex(Hash.sha256(Utils.toArray(secret, "hex")));
}

export function hasCommitment(tx: Transaction, secret: string): boolean {
	const script = `006a20${paymentCommitment(secret)}`;
	return tx.outputs.some((output) => output.lockingScript.toHex() === script);
}
