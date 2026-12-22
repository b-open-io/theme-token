import {
	BASE_PRICES,
	formatSatoshis,
	PRISM_PASS_DISCOUNT,
} from "@/lib/pricing";
import { formatValidity, PRISM_PASS } from "@/lib/prism-pass";
import { formatBytes, MEMBER_LIMITS } from "@/lib/storage/tier-limits";

export const AGENTIC_PRICING_MARKDOWN = `# Theme Token pricing

Browsing published themes, editing a theme manually, installing registry
items, and using the Theme Token SDK are free. Wallet transaction and
blockchain inscription fees still apply when you publish or trade an asset.

## AI generation

- Theme: ${formatSatoshis(BASE_PRICES.generateTheme)}
- Font: ${formatSatoshis(BASE_PRICES.generateFont)}
- Pattern: ${formatSatoshis(BASE_PRICES.generatePattern)}
- Icon set: ${formatSatoshis(BASE_PRICES.generateIconSet)}
- Favicon: ${formatSatoshis(BASE_PRICES.generateFavicon)}
- Wallpaper: ${formatSatoshis(BASE_PRICES.generateWallpaper)}
- Block: ${formatSatoshis(BASE_PRICES.generateBlock)}
- Component: ${formatSatoshis(BASE_PRICES.generateComponent)}
- Project preset: ${formatSatoshis(BASE_PRICES.createProject)}

Prices are paid in satoshis. The site may show an approximate fiat value using
the current BSV exchange rate.

## Prism Pass

${PRISM_PASS.name} is a membership for $${PRISM_PASS.usdPrice} USD, valid ${formatValidity(PRISM_PASS.validThrough)}.
The wallet that holds it gets ${PRISM_PASS_DISCOUNT * 100}% off the AI generation
prices above, ${MEMBER_LIMITS.draftsPerType} drafts per asset type kept for ${MEMBER_LIMITS.retentionDays} days, and
${formatBytes(MEMBER_LIMITS.blobStorageBytes)} of draft storage.

## Publishing costs

Publishing and marketplace transactions use the connected BRC-100 wallet.
Network cost depends on the transaction and inscription size, so the wallet
request is the authoritative total before approval.

- [Interactive pricing page](https://themetoken.dev/pricing)
- [Theme Token protocol](https://themetoken.dev/spec)
- [Contact](https://themetoken.dev/contact)
`;
