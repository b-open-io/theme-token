import type { Metadata } from "next";
import type { Graph } from "schema-dts";
import { JsonLd } from "@/components/json-ld";
import { PRISM_PASS_DISCOUNT } from "@/lib/pricing";
import {
	formatValidity,
	PRISM_PASS,
	PRISM_PASS_BUY_URL,
} from "@/lib/prism-pass";
import { PricingPageClient } from "./page-client";

const description = `${PRISM_PASS.name} is Theme Token membership: ${PRISM_PASS_DISCOUNT * 100}% off AI generations and more draft storage. $${PRISM_PASS.usdPrice}, valid ${formatValidity(PRISM_PASS.validThrough)}.`;

export const metadata: Metadata = {
	title: `${PRISM_PASS.name} | Theme Token Membership`,
	description,
	keywords: [
		"Prism Pass",
		"Theme Token Subscription",
		"1Sat Ordinals",
		"Theme Token Membership",
		"BSV",
		"ShadCN Themes",
		"AI Generation Discount",
	],
	openGraph: {
		title: `${PRISM_PASS.name} | Unlock Creative Superpowers`,
		description,
		images: ["/og/pricing.png"],
	},
	twitter: {
		card: "summary_large_image",
		title: `${PRISM_PASS.name} | Unlock Creative Superpowers`,
		description,
		images: ["/og/pricing.png"],
	},
	alternates: {
		canonical: "https://themetoken.dev/pricing",
	},
};

const jsonLd: Graph = {
	"@context": "https://schema.org",
	"@graph": [
		{
			"@type": "WebPage",
			"@id": "https://themetoken.dev/pricing/#webpage",
			url: "https://themetoken.dev/pricing",
			name: `${PRISM_PASS.name} | Theme Token Membership`,
			description,
			isPartOf: { "@id": "https://themetoken.dev/#website" },
			about: { "@id": "https://themetoken.dev/#softwareapplication" },
			inLanguage: "en-US",
		},
		{
			"@type": "Product",
			"@id": "https://themetoken.dev/pricing/#product",
			name: PRISM_PASS.name,
			image: "https://themetoken.dev/og/pricing.png",
			description,
			brand: { "@id": "https://bopen.io/#organization" },
			offers: {
				"@type": "Offer",
				name: PRISM_PASS.name,
				price: String(PRISM_PASS.usdPrice),
				priceCurrency: "USD",
				description,
				...(PRISM_PASS_BUY_URL && {
					url: PRISM_PASS_BUY_URL,
					availability: "https://schema.org/InStock",
				}),
			},
		},
		{
			"@type": "BreadcrumbList",
			itemListElement: [
				{
					"@type": "ListItem",
					position: 1,
					name: "Home",
					item: "https://themetoken.dev",
				},
				{
					"@type": "ListItem",
					position: 2,
					name: "Pricing",
					item: "https://themetoken.dev/pricing",
				},
			],
		},
	],
};

export default function PricingPage() {
	return (
		<>
			<JsonLd data={jsonLd} />
			<PricingPageClient />
		</>
	);
}
