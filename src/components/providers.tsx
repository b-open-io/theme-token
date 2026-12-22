"use client";

import { WalletProvider as OneSatWalletProvider } from "@1sat/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { type ReactNode, useState } from "react";
import { BsvRateProvider } from "@/hooks/use-bsv-rate-context";
import { WalletProvider } from "@/hooks/use-yours-wallet";
import { connectAnyWallet } from "@/lib/connect-wallet";

const WALLETS = [
	{ type: "wallet", name: "BSV wallet", connect: connectAnyWallet },
];

export function Providers({ children }: { children: ReactNode }) {
	const [queryClient] = useState(
		() =>
			new QueryClient({
				defaultOptions: {
					queries: {
						staleTime: 60 * 1000, // 1 minute
						refetchOnWindowFocus: false,
					},
				},
			}),
	);

	return (
		<QueryClientProvider client={queryClient}>
			<OneSatWalletProvider providers={WALLETS}>
				<WalletProvider>
					<BsvRateProvider>
						<MotionConfig reducedMotion="user">{children}</MotionConfig>
					</BsvRateProvider>
				</WalletProvider>
			</OneSatWalletProvider>
		</QueryClientProvider>
	);
}
