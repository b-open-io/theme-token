import type { Metadata } from "next";
import IconStudioPage from "./icon-client";

export const metadata: Metadata = {
	title: "Icon Studio | SVG Icon Generator",
	description: "Generate SVG icon sets and favicons for your design system.",
	openGraph: {
		title: "Icon Studio | SVG Icon Generator",
		description: "Generate SVG icon sets and favicons for your design system.",
		images: ["/og/studio.png"],
	},
	twitter: {
		card: "summary_large_image",
		title: "Icon Studio | SVG Icon Generator",
		description: "Generate SVG icon sets and favicons for your design system.",
		images: ["/og/studio.png"],
	},
};

export default function Page() {
	return <IconStudioPage />;
}
