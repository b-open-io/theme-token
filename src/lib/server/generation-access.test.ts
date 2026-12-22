import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	mock,
	test,
} from "bun:test";
import { PublicKey, Utils, type WalletInterface } from "@bsv/sdk";
import * as actualAdmins from "@/lib/admins";
import * as actualPrismPass from "@/lib/prism-pass";
import {
	AUTH_TOKEN_HEADER,
	IDENTITY_TOKEN_HEADER,
	PASS_HEADER,
	PASS_TOKEN_HEADER,
	signedTarget,
} from "@/lib/request-token";
import * as actualPassCheck from "@/lib/server/pass-check";
import {
	fakeNetwork,
	kvStore,
	makePayment,
	network,
	newWallet,
	restoreNetwork,
} from "@/lib/test-support";
import {
	DEPOSIT_KEY,
	signRequest,
	signRequestAsIdentity,
	type WalletKey,
} from "@/lib/wallet-auth";

const PASS = `${"ab".repeat(32)}_1`;
const PASS_KEY: WalletKey = { protocolID: [0, "onesat"], keyID: "1sat 7" };
const THEME = 1_000_000;

const realAdmins = { ...actualAdmins };
const realPassCheck = { ...actualPassCheck };
const realPrismPass = { ...actualPrismPass };

/** Who holds PASS, or null when it doesn't count. */
let holder: string | null = null;
/** The admin's identity key. */
let admin: string | null = null;
mock.module("@/lib/prism-pass", () => ({
	...realPrismPass,
	PRISM_PASS_COLLECTION_ID: `${"cd".repeat(32)}_0`,
}));
mock.module("@/lib/admins", () => ({
	...realAdmins,
	isAdminIdentity: (key?: string | null) => !!key && key === admin,
}));
mock.module("@/lib/server/pass-check", () => ({
	...realPassCheck,
	readHeldPass: async (outpoint: string) =>
		outpoint === PASS && holder ? { ownerKeyHash: holder } : null,
}));
const { paidRoute } = await import("./generation-access");

const PATH = "/api/generate-theme";

let answer = 200;
const members: boolean[] = [];
const POST = paidRoute("generateTheme", async (_request, access) => {
	members.push(access.member);
	return Response.json({}, { status: answer });
});

async function post(
	body: object,
	{
		wallet,
		pass,
		asIdentity,
		signedBody,
	}: {
		wallet?: WalletInterface;
		pass?: string;
		asIdentity?: boolean;
		signedBody?: string;
	} = {},
): Promise<number> {
	const raw = JSON.stringify(body);
	const headers: Record<string, string> = {};
	const target = signedTarget("POST", PATH);
	const signed = signedBody ?? raw;
	if (pass) headers[PASS_HEADER] = pass;
	if (wallet) {
		headers[AUTH_TOKEN_HEADER] = await signRequest(
			wallet,
			DEPOSIT_KEY,
			target,
			signed,
		);
		if (pass) {
			headers[PASS_TOKEN_HEADER] = await signRequest(
				wallet,
				PASS_KEY,
				target,
				signed,
			);
		}
		if (asIdentity) {
			headers[IDENTITY_TOKEN_HEADER] = await signRequestAsIdentity(
				wallet,
				target,
				signed,
			);
		}
	}
	const response = await POST(
		new Request(`http://localhost${PATH}`, {
			method: "POST",
			headers,
			body: raw,
		}) as never,
	);
	return response.status;
}

async function keyHashOf(wallet: WalletInterface, key: WalletKey) {
	const { publicKey } = await wallet.getPublicKey({
		...key,
		counterparty: "self",
		forSelf: true,
	});
	return Utils.toHex(PublicKey.fromString(publicKey).toHash() as number[]);
}

beforeAll(fakeNetwork);
beforeEach(() => {
	kvStore.clear();
	members.length = 0;
	answer = 200;
	holder = null;
	admin = null;
});
afterEach(() => {
	network.txStatus = "ACCEPTED_BY_NETWORK";
});
afterAll(() => {
	restoreNetwork();
	mock.module("@/lib/prism-pass", () => realPrismPass);
	mock.module("@/lib/admins", () => realAdmins);
	mock.module("@/lib/server/pass-check", () => realPassCheck);
});

describe("paid generations", () => {
	test("needs a payment, whatever txid the request claims", async () => {
		expect(await post({})).toBe(402);
		expect(await post({ paymentTxid: "ab".repeat(32) })).toBe(402);
		expect(await post({ paymentTxid: "free-first-gen" })).toBe(402);
		expect(members).toEqual([]);
	});

	test("runs once for a payment of the full price", async () => {
		const payment = makePayment(THEME);
		expect(await post({ payment })).toBe(200);
		expect(await post({ payment })).toBe(409);
		expect(members).toEqual([false]);
	});

	test("refuses a payment that is short, to someone else, or not the payer's", async () => {
		expect(await post({ payment: makePayment(THEME - 1) })).toBe(402);
		expect(
			await post({
				payment: makePayment(THEME, {
					to: newWallet().key.toAddress(),
				}),
			}),
		).toBe(402);
		expect(
			await post({ payment: makePayment(THEME, { hash: "ab".repeat(32) }) }),
		).toBe(402);
		expect(await post({ payment: "nonsense" })).toBe(400);
		expect(members).toEqual([]);
	});

	test("refuses a payment the network refused, and waits for one it hasn't seen", async () => {
		const payment = makePayment(THEME);
		network.txStatus = "RECEIVED";
		expect(await post({ payment })).toBe(503);
		network.txStatus = "REJECTED";
		expect(await post({ payment })).toBe(409);
		expect(members).toEqual([]);
	});

	test("a failed generation gives its payment back", async () => {
		const payment = makePayment(THEME);
		answer = 500;
		expect(await post({ payment })).toBe(500);
		answer = 200;
		expect(await post({ payment })).toBe(200);
		expect(await post({ payment })).toBe(409);
	});

	test("a premium remix costs five times as much", async () => {
		const remix = { model: "grok-4.6", previousTheme: { name: "x" } };
		expect(await post({ ...remix, payment: makePayment(THEME) })).toBe(402);
		expect(await post({ ...remix, payment: makePayment(THEME * 5) })).toBe(200);
	});
});

describe("member price", () => {
	test("is for the wallet that holds the pass", async () => {
		const { wallet } = newWallet();
		holder = await keyHashOf(wallet, PASS_KEY);
		const payment = makePayment(THEME / 2);
		expect(await post({ payment })).toBe(402);
		expect(await post({ payment }, { wallet, pass: PASS })).toBe(200);
		expect(members).toEqual([true]);
	});

	test("isn't for someone who only names the pass", async () => {
		holder = await keyHashOf(newWallet().wallet, PASS_KEY);
		const payment = makePayment(THEME / 2);
		expect(await post({ payment }, { pass: PASS })).toBe(403);
		expect(
			await post({ payment }, { wallet: newWallet().wallet, pass: PASS }),
		).toBe(403);
		expect(members).toEqual([]);
	});

	test("needs a signature over this very request", async () => {
		const { wallet } = newWallet();
		holder = await keyHashOf(wallet, PASS_KEY);
		const payment = makePayment(THEME / 2);
		expect(
			await post({ payment }, { wallet, pass: PASS, signedBody: "{}" }),
		).toBe(401);
	});

	test("ends when the pass doesn't count", async () => {
		const { wallet } = newWallet();
		const payment = makePayment(THEME / 2);
		expect(await post({ payment }, { wallet, pass: PASS })).toBe(403);
	});
});

describe("free generation", () => {
	test("is one per wallet, and comes back when it fails", async () => {
		const { wallet } = newWallet();
		const signed = { wallet };
		answer = 500;
		expect(await post({}, signed)).toBe(500);
		answer = 200;
		expect(await post({}, signed)).toBe(200);
		expect(await post({}, signed)).toBe(402);
		expect(await post({}, { wallet: newWallet().wallet })).toBe(200);
	});
});

describe("admins", () => {
	test("generate for free with their identity key, and nobody else does", async () => {
		const { wallet, key } = newWallet();
		admin = key.toPublicKey().toString();
		const signed = { wallet, asIdentity: true };
		expect(await post({}, signed)).toBe(200);
		expect(await post({}, signed)).toBe(200);
		expect(await post({}, { ...signed, signedBody: "{ }" })).toBe(401);

		const other = { wallet: newWallet().wallet, asIdentity: true };
		expect(await post({}, other)).toBe(200);
		expect(await post({}, other)).toBe(402);
	});
});
