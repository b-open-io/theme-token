/**
 * Payments this browser made for generations. Each is kept until a generation
 * has used it, so a failed one is tried again without paying twice.
 */

export interface GenerationPayment {
	txid: string;
	/** What the server is sent: see `payment-proof.ts`. */
	proof: string;
	satoshis: number;
	/** Used by a job that is still running and may give it back. */
	pending?: boolean;
}

const KEY = "theme-token:payments";

/** Holds the payments when the browser can't store them. */
let unstored: GenerationPayment[] | null = null;

function read(): GenerationPayment[] {
	if (unstored) return unstored;
	try {
		const stored = JSON.parse(localStorage.getItem(KEY) ?? "[]");
		return Array.isArray(stored) ? stored : [];
	} catch {
		return [];
	}
}

function write(payments: GenerationPayment[]) {
	try {
		localStorage.setItem(KEY, JSON.stringify(payments));
		unstored = null;
	} catch (error) {
		console.warn("Payments can't be stored in this browser:", error);
		unstored = payments;
	}
}

export function savePayment(payment: GenerationPayment) {
	write([...read().filter((p) => p.txid !== payment.txid), payment]);
}

export function findPayment(txid: string): GenerationPayment | undefined {
	return read().find((p) => p.txid === txid);
}

/** A payment of exactly this much that nothing has used yet. */
export function findUnusedPayment(
	satoshis: number,
): GenerationPayment | undefined {
	return read().find((p) => p.satoshis === satoshis && !p.pending);
}

export function forgetPayment(txid: string) {
	write(read().filter((p) => p.txid !== txid));
}

/** Marks a payment as used by a running job, or gives it back. */
export function setPaymentPending(txid: string, pending: boolean) {
	write(read().map((p) => (p.txid === txid ? { ...p, pending } : p)));
}

/** The running font job, kept so the font studio can follow it after a reload. */
export const FONT_JOB_KEY = "font:activeGeneration";

export function saveFontJob(job: {
	jobId: string;
	prompt: string;
	model?: string;
	paymentTxid: string;
}) {
	localStorage.setItem(
		FONT_JOB_KEY,
		JSON.stringify({ ...job, startedAt: Date.now() }),
	);
}
