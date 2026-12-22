import { ArcadeClient } from "@1sat/client";
import { P2PKH, Transaction, Utils } from "@bsv/sdk";
import { hasCommitment } from "@/lib/payment-proof";
import { FEE_ADDRESS } from "@/lib/pricing";

const ARCADE = "https://api.1sat.app/1sat/arcade";

const ACCEPTED = new Set([
	"ACCEPTED_BY_NETWORK",
	"SEEN_ON_NETWORK",
	"SEEN_MULTIPLE_NODES",
	"MINED",
	"IMMUTABLE",
]);
const REFUSED = new Set(["REJECTED", "DOUBLE_SPEND_ATTEMPTED"]);

/** The request can't be served as it was sent; `status` says why. */
export class AccessError extends Error {
	constructor(
		readonly status: 400 | 401 | 402 | 403 | 409 | 503,
		message: string,
	) {
		super(message);
		this.name = "AccessError";
	}
}

/** Reads a payment and checks it pays us at least `price`; returns its txid. */
export function readPayment(
	payment: string,
	price: number,
): { txid: string; beef: number[] } {
	const match = /^([0-9a-f]{64})\.([0-9a-f]+)$/.exec(payment);
	let tx: Transaction;
	let beef: number[];
	try {
		if (!match) throw new Error("not a payment");
		beef = Utils.toArray(match[2], "hex");
		tx = Transaction.fromAtomicBEEF(beef);
	} catch {
		throw new AccessError(400, "This payment can't be read.");
	}
	if (!hasCommitment(tx, match[1])) {
		throw new AccessError(402, "This payment wasn't made for this request.");
	}
	const ours = new P2PKH().lock(FEE_ADDRESS).toHex();
	const paid = tx.outputs
		.filter((output) => output.lockingScript.toHex() === ours)
		.reduce((sum, output) => sum + (output.satoshis ?? 0), 0);
	if (paid < price) {
		throw new AccessError(
			402,
			`This costs ${price} sats and the payment was ${paid} sats.`,
		);
	}
	return { txid: tx.id("hex"), beef };
}

/** Throws unless the network has accepted the payment. */
export async function requireAccepted({
	txid,
	beef,
}: {
	txid: string;
	beef: number[];
}): Promise<void> {
	const arcade = new ArcadeClient(ARCADE);
	let status: string;
	try {
		// The wallet sent it already; submitting it again returns its status.
		status = (await arcade.submitTransaction(beef)).txStatus;
	} catch {
		status = await arcade.getStatus(txid).then(
			(known) => known.txStatus,
			() => "UNKNOWN",
		);
	}
	if (ACCEPTED.has(status)) return;
	if (REFUSED.has(status)) {
		throw new AccessError(409, "The network refused this payment.");
	}
	throw new AccessError(
		503,
		"The network hasn't confirmed this payment yet. Try again in a moment; you won't be charged twice.",
	);
}
