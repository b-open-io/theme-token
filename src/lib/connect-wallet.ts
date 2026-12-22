import { type ConnectWalletResult, getAvailableProviders } from "@1sat/react";
import { WalletClient } from "@bsv/sdk";

/** How long the SDK gives a wallet on this computer to answer. */
const PROBE_MS = 1000;

/**
 * Finds a wallet on this computer: a desktop app or a browser extension.
 * Null when there is none.
 *
 * The SDK stops looking after a second, but the browser may first ask the
 * person to allow the connection. With no wallet there it gives up sooner, so
 * a search that takes the whole second is still waiting for an answer.
 */
export async function findLocalWallet(
	createClient = () => new WalletClient("auto"),
): Promise<WalletClient | null> {
	for (;;) {
		const client = createClient();
		const started = performance.now();
		try {
			await client.connectToSubstrate();
			return client;
		} catch {
			if (performance.now() - started < PROBE_MS) return null;
		}
	}
}

/** Connects the wallet on this computer, or the web wallet when there is none. */
export async function connectAnyWallet(): Promise<ConnectWalletResult> {
	const wallet = await findLocalWallet();
	if (!wallet) {
		const [webWallet] = getAvailableProviders({
			providers: [
				{ type: "onesat", name: "1Sat Wallet", url: "https://1satwallet.com" },
			],
		});
		try {
			return await webWallet.connect();
		} catch (cause) {
			throw new Error(
				"No wallet answered. Open your BSV wallet and try again.",
				{
					cause,
				},
			);
		}
	}
	await wallet.waitForAuthentication({});
	const { publicKey } = await wallet.getPublicKey({ identityKey: true });
	return {
		wallet,
		provider: "brc100",
		identityKey: publicKey,
		disconnect: () => {},
	};
}
