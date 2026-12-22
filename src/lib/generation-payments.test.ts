import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import {
	findPayment,
	findUnusedPayment,
	forgetPayment,
	savePayment,
	setPaymentPending,
} from "./generation-payments";

const store = new Map<string, string>();
let full = false;
const original = globalThis.localStorage;
globalThis.localStorage = {
	getItem: (key: string) => store.get(key) ?? null,
	setItem: (key: string, value: string) => {
		if (full) throw new Error("QuotaExceededError");
		store.set(key, value);
	},
} as Storage;

const payment = { txid: "a", satoshis: 500_000, proof: "secret.beef" };

describe("payments kept for a retry", () => {
	beforeEach(() => {
		full = false;
		forgetPayment("a");
	});
	afterAll(() => {
		globalThis.localStorage = original;
	});

	test("an unused payment is found by its exact price", () => {
		savePayment(payment);
		expect(findUnusedPayment(500_000)?.txid).toBe("a");
		expect(findUnusedPayment(1_000_000)).toBeUndefined();
		forgetPayment("a");
		expect(findUnusedPayment(500_000)).toBeUndefined();
	});

	test("a payment held by a running job comes back when it fails", () => {
		savePayment(payment);
		setPaymentPending("a", true);
		expect(findUnusedPayment(500_000)).toBeUndefined();
		setPaymentPending("a", false);
		expect(findUnusedPayment(500_000)?.txid).toBe("a");
	});

	test("isn't lost when the browser's storage is full", () => {
		full = true;
		savePayment(payment);
		expect(findPayment("a")).toEqual(payment);
	});
});
