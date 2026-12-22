import { expect, test } from "bun:test";
import type { WalletClient } from "@bsv/sdk";
import { findLocalWallet } from "./connect-wallet";

/** Clients whose searches go as listed: how long each takes, and if it finds a wallet. */
function searches(...list: { ms: number; found: boolean }[]) {
	let made = 0;
	const create = () => {
		const { ms, found } = list[made++];
		return {
			connectToSubstrate: async () => {
				await Bun.sleep(ms);
				if (!found) throw new Error("No wallet available");
			},
		} as WalletClient;
	};
	return { create, made: () => made };
}

test("keeps looking while the person decides whether to allow it", async () => {
	const { create, made } = searches(
		{ ms: 1010, found: false },
		{ ms: 1010, found: false },
		{ ms: 5, found: true },
	);
	expect(await findLocalWallet(create)).not.toBeNull();
	expect(made()).toBe(3);
});

test("gives up at once when there is no wallet", async () => {
	const { create, made } = searches({ ms: 5, found: false });
	expect(await findLocalWallet(create)).toBeNull();
	expect(made()).toBe(1);
});
