import { beforeEach, describe, expect, test } from "bun:test";
import { kvStore } from "@/lib/test-support";
import { KV_KEYS } from "./types";

const { canCreateDraft, getStorageUsage } = await import("./user-storage");

const USER = "1BitcoinEaterAddressDontSendf59kuE";

function withThemes(themes: number) {
	kvStore.set(KV_KEYS.userStorage(USER), {
		userId: USER,
		draftsCount: {
			themes,
			wallpapers: 0,
			patterns: 0,
			fonts: 0,
			registries: 0,
		},
		blobBytesUsed: 0,
	});
}

describe("draft limits", () => {
	beforeEach(() => kvStore.clear());

	test("5 of a type, and 25 with a Prism Pass", async () => {
		withThemes(5);
		expect((await canCreateDraft(USER, "theme", 0, false)).allowed).toBe(false);
		expect((await canCreateDraft(USER, "theme", 0, true)).allowed).toBe(true);
		withThemes(25);
		expect((await canCreateDraft(USER, "theme", 0, true)).allowed).toBe(false);
	});

	test("50 MB, and 500 MB with a Prism Pass", async () => {
		const size = 60 * 1024 * 1024;
		expect((await canCreateDraft(USER, "font", size, false)).allowed).toBe(
			false,
		);
		expect((await canCreateDraft(USER, "font", size, true)).allowed).toBe(true);
		expect((await getStorageUsage(USER, true)).usage.themes.limit).toBe(25);
		expect((await getStorageUsage(USER, false)).usage.themes.limit).toBe(5);
	});
});
