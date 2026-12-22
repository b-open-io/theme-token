import { Transaction } from "@bsv/sdk";

const ONESAT = "https://api.1sat.app/1sat";
const WOC = "https://api.whatsonchain.com/v1/bsv/main";
const TIMEOUT_MS = 8_000;

/** What the pass check asks the chain. Every method throws without an answer. */
export interface Chain {
	/** The transaction, checked against its txid. */
	tx(txid: string): Promise<Transaction>;
	isUnspent(txid: string, vout: number, scriptHash: string): Promise<boolean>;
}

async function get(url: string, cache: RequestCache): Promise<Response> {
	const response = await fetch(url, {
		cache,
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (!response.ok) throw new Error(`GET ${url}: HTTP ${response.status}`);
	return response;
}

export const chain: Chain = {
	async tx(txid) {
		// A transaction never changes, so it is only fetched once.
		const response = await get(`${ONESAT}/beef/${txid}/tx`, "force-cache");
		const tx = Transaction.fromBinary(
			Array.from(new Uint8Array(await response.arrayBuffer())),
		);
		if (tx.id("hex") !== txid) {
			throw new Error(`transaction ${txid} does not hash to its txid`);
		}
		return tx;
	},

	/**
	 * 1Sat answers "not spent" for an output it has never seen, so an output
	 * counts as unspent only when WhatsOnChain also lists it.
	 */
	async isUnspent(txid, vout, scriptHash) {
		const spend = await get(`${ONESAT}/txo/${txid}.${vout}/spend`, "no-store");
		if ((await spend.json()).spendTxid) return false;

		let token = "";
		do {
			const url = `${WOC}/script/${scriptHash}/unspent/all${token && `?token=${encodeURIComponent(token)}`}`;
			const page = await (await get(url, "no-store")).json();
			if (!Array.isArray(page.result) || page.error) {
				throw new Error(`GET ${url}: unexpected answer`);
			}
			const row = page.result.find(
				(r: { tx_hash: string; tx_pos: number }) =>
					r.tx_hash === txid && r.tx_pos === vout,
			);
			if (row) return row.isSpentInMempoolTx !== true;
			token = page.nextPageToken ?? "";
		} while (token);
		return false;
	},
};
