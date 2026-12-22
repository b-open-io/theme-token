/**
 * The Prism Pass: membership for one period at a time. Whoever holds a pass
 * whose `Period` covers today is a member. Browser and server both read this
 * file, so a pass for another year or a month needs no new code.
 */

/**
 * The Prism Pass collection (`<txid>_<vout>`): the root every pass belongs to,
 * whichever period collection it was minted in. The only place it is written.
 * Null until it is minted, and then nobody is a member.
 */
export const PRISM_PASS_COLLECTION_ID: string | null = null;

/** Where the pass on sale is bought. Null until it is on sale. */
export const PRISM_PASS_BUY_URL: string | null = null;

/** The pass on sale. */
export const PRISM_PASS = {
	name: "Prism Pass 2027",
	usdPrice: 4,
	validFrom: "2027-01-01",
	validThrough: "2027-12-31",
} as const;

/** The trait that says when a pass counts: "2027" or "2027-03". */
export const PERIOD_TRAIT = "Period";

const PERIOD = /^\d{4}(-(0[1-9]|1[0-2]))?$/;

/** Whether a period, a year or a month in UTC, contains `at`. */
export function periodCovers(period: unknown, at: Date): boolean {
	return (
		typeof period === "string" &&
		PERIOD.test(period) &&
		at.toISOString().startsWith(`${period}-`)
	);
}

/** A pass's `Period`; null when it has none, or more than one. */
export function passPeriod(traits: unknown): string | null {
	const found = Array.isArray(traits)
		? traits.filter((trait) => trait?.name === PERIOD_TRAIT)
		: [];
	return found.length === 1 && typeof found[0].value === "string"
		? found[0].value
		: null;
}

/** "January 1 – December 31, 2027" */
export function formatPassPeriod({
	validFrom,
	validThrough,
}: {
	validFrom: string;
	validThrough: string;
}): string {
	return new Intl.DateTimeFormat("en-US", {
		dateStyle: "long",
		timeZone: "UTC",
	})
		.formatRange(new Date(validFrom), new Date(validThrough))
		.replace(/\s–\s/, " – ");
}

/** Headers that prove a request comes from a wallet, and from a pass holder. */
export const AUTH_TOKEN_HEADER = "x-auth-token";
export const PASS_HEADER = "x-prism-pass";
