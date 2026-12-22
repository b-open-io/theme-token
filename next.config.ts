import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	turbopack: {
		resolveAlias: {
			// @1sat/actions pulls in xdelta3-wasm, whose loader has a Node-only
			// `require("fs")` branch. Browser bundles get an empty module for it.
			fs: { browser: "./src/lib/empty-module.ts" },
		},
	},
	async headers() {
		return [
			{
				source: "/api/themes/cache",
				headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
			},
		];
	},
};

export default nextConfig;
