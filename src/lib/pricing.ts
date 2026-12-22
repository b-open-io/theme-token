/**
 * Centralized pricing configuration for Theme Token
 *
 * All prices in satoshis. Browser and server both price a generation with
 * `generationPrice`, so what the wallet pays is what the server asks for.
 */

/** Where generation payments go. */
export const FEE_ADDRESS = "15q8YQSqUa9uTh6gh4AVixxq29xkpBBP9z";

/** What a Prism Pass holder pays of the full price (0.5 = 50% off) */
export const PRISM_PASS_DISCOUNT = 0.5;

/** Generations a wallet gets before it pays. */
export const FREE_GENERATIONS_PER_IDENTITY = 1;

/** A remix of an existing theme or font by the premium model costs this many times more. */
const PREMIUM_REMIX_MULTIPLIER = 5;

/**
 * Convert USD to satoshis using exchange rate
 * @param usd - Amount in USD
 * @param bsvPriceUsd - Current BSV price in USD
 * @returns Amount in satoshis
 */
export function usdToSatoshis(usd: number, bsvPriceUsd: number): number {
	const bsv = usd / bsvPriceUsd;
	return Math.round(bsv * 100_000_000);
}

/**
 * Format BSV amount for display
 * @param satoshis - Amount in satoshis
 * @returns Formatted BSV string
 */
export function formatBsv(satoshis: number): string {
	const bsv = satoshis / 100_000_000;
	if (bsv >= 1) return `${bsv.toFixed(4)} BSV`;
	if (bsv >= 0.001) return `${bsv.toFixed(6)} BSV`;
	return `${bsv.toFixed(8)} BSV`;
}

/**
 * Base prices for AI generation tools (in satoshis)
 * These are the full prices before any discounts
 */
export const BASE_PRICES = {
	// AI Generation
	generateTheme: 1_000_000, // 1M sats (0.01 BSV)
	generateFont: 10_000_000, // 10M sats (0.10 BSV)
	generatePattern: 1_000_000, // 1M sats (0.01 BSV)
	generateIconSet: 5_000_000, // 5M sats (0.05 BSV)
	generateFavicon: 1_000_000, // 1M sats (0.01 BSV)
	generateWallpaper: 1_000_000, // 1M sats (0.01 BSV)
	generateBlock: 1_000_000, // 1M sats (0.01 BSV)
	generateComponent: 500_000, // 500K sats (0.005 BSV)
	createProject: 1_000_000, // 1M sats (0.01 BSV) - compose assets into preset

	// Inscription fees (approximate, actual may vary by size)
	inscriptionBase: 1_000, // Base inscription fee
	inscriptionPerByte: 1, // Per byte of data
} as const;

export type PricingTool = keyof typeof BASE_PRICES;

/**
 * Tools that require payment before execution
 */
export const PAID_TOOLS = new Set<PricingTool>([
	"generateTheme",
	"generateFont",
	"generatePattern",
	"generateIconSet",
	"generateFavicon",
	"generateWallpaper",
	"generateBlock",
	"generateComponent",
	"createProject",
]);

/**
 * Get the price for a tool, applying discounts if applicable
 *
 * @param tool - The tool/operation to get price for
 * @param hasPrismPass - Whether the user has a Prism Pass
 * @returns Price in satoshis after discounts
 */
export function getPrice(tool: PricingTool, hasPrismPass = false): number {
	const basePrice = BASE_PRICES[tool];

	// Only apply discount to generation tools (not fees)
	if (hasPrismPass && PAID_TOOLS.has(tool)) {
		return Math.floor(basePrice * PRISM_PASS_DISCOUNT);
	}

	return basePrice;
}

/** What one generation costs, in satoshis. */
export function generationPrice(
	tool: PricingTool,
	{ hasPrismPass = false, premiumRemix = false } = {},
): number {
	return (
		getPrice(tool, hasPrismPass) * (premiumRemix ? PREMIUM_REMIX_MULTIPLIER : 1)
	);
}

/**
 * Get all prices for display, with and without discount
 *
 * @param hasPrismPass - Whether to show discounted prices
 * @returns Object with tool prices
 */
export function getAllPrices(
	hasPrismPass = false,
): Record<PricingTool, number> {
	const prices = {} as Record<PricingTool, number>;

	for (const tool of Object.keys(BASE_PRICES) as PricingTool[]) {
		prices[tool] = getPrice(tool, hasPrismPass);
	}

	return prices;
}

/**
 * Format satoshis for display
 *
 * @param satoshis - Amount in satoshis
 * @returns Formatted string (e.g., "1M sats", "500K sats")
 */
export function formatSatoshis(satoshis: number): string {
	if (satoshis >= 1_000_000) {
		const millions = satoshis / 1_000_000;
		return `${millions % 1 === 0 ? millions : millions.toFixed(1)}M sats`;
	}
	if (satoshis >= 1_000) {
		const thousands = satoshis / 1_000;
		return `${thousands % 1 === 0 ? thousands : thousands.toFixed(1)}K sats`;
	}
	return `${satoshis} sats`;
}

/**
 * Get approximate USD value for satoshis
 * Uses a rough estimate - for accurate values, use the exchange rate API
 *
 * @param satoshis - Amount in satoshis
 * @param bsvPriceUsd - Current BSV price in USD (default: ~$50)
 * @returns Approximate USD value
 */
export function satoshisToUsd(satoshis: number, bsvPriceUsd = 50): number {
	const bsv = satoshis / 100_000_000;
	return bsv * bsvPriceUsd;
}

/**
 * Format USD for display
 */
export function formatUsd(usd: number): string {
	if (usd < 0.01) {
		return `~$${usd.toFixed(4)}`;
	}
	if (usd < 1) {
		return `~$${usd.toFixed(2)}`;
	}
	return `~$${usd.toFixed(2)}`;
}

/**
 * Get price display string with both sats and USD
 */
export function getPriceDisplay(
	tool: PricingTool,
	hasPrismPass = false,
	bsvPriceUsd = 50,
): string {
	const satoshis = getPrice(tool, hasPrismPass);
	const usd = satoshisToUsd(satoshis, bsvPriceUsd);
	return `${formatSatoshis(satoshis)} (${formatUsd(usd)})`;
}

/**
 * Check if a tool requires payment
 */
export function requiresPayment(tool: string): boolean {
	return PAID_TOOLS.has(tool as PricingTool);
}
