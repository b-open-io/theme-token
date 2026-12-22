import { describe, expect, test } from "bun:test";
import { parseAuthToken, verifyAuthToken } from "bitcoin-auth";
import { newWallet } from "@/lib/test-support";
import {
	DEPOSIT_KEY,
	parseWalletKey,
	signRequest,
	signRequestAsIdentity,
} from "@/lib/wallet-auth";

const PATH = "/api/drafts";
const BODY = '{"name":"héllo"}';
const verify = (token: string, body = BODY, requestPath = PATH) =>
	verifyAuthToken(
		token,
		{ requestPath, timestamp: new Date().toISOString(), body },
		10,
		"utf8",
		{ maxAgeMinutes: 10 },
	);

describe("wallet request signatures", () => {
	test("a derived key's token verifies for its own request only", async () => {
		const { wallet } = newWallet();
		for (let i = 0; i < 8; i++) {
			const key = { ...DEPOSIT_KEY, keyID: `1sat ${i}` };
			const token = await signRequest(wallet, key, PATH, BODY);
			expect(verify(token)).toBe(true);
			expect(verify(token, "{}")).toBe(false);
			expect(verify(token, BODY, "/api/other")).toBe(false);
		}
	});

	test("the identity key's token verifies and names the identity", async () => {
		const { key, wallet } = newWallet();
		const token = await signRequestAsIdentity(wallet, PATH, BODY);
		expect(verify(token)).toBe(true);
		expect(parseAuthToken(token)?.pubkey).toBe(key.toPublicKey().toString());
	});

	test("reads which key holds an output", () => {
		expect(
			parseWalletKey('{"protocolID":[0,"onesat"],"keyID":"a","name":"x"}'),
		).toEqual({ protocolID: [0, "onesat"], keyID: "a" });
		expect(parseWalletKey('{"name":"x"}')).toBeNull();
		expect(parseWalletKey(undefined)).toBeNull();
	});
});
