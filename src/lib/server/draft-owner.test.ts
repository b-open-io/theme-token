import { beforeEach, describe, expect, mock, test } from "bun:test";
import { PrivateKey, ProtoWallet, type WalletInterface } from "@bsv/sdk";
import { AUTH_TOKEN_HEADER, signedTarget } from "@/lib/request-token";
import { DRAFT_TYPES } from "@/lib/storage/types";
import { DEPOSIT_KEY, signRequest } from "@/lib/wallet-auth";

const store = new Map<string, unknown>();
mock.module("@vercel/kv", () => ({
	kv: {
		get: async (key: string) => store.get(key) ?? null,
		set: async (key: string, value: unknown) => {
			store.set(key, value);
			return "OK";
		},
		del: async (key: string) => Number(store.delete(key)),
		mget: async (...keys: string[]) => keys.map((k) => store.get(k) ?? null),
		// One key a step, as a store full of other people's drafts would.
		scan: async (cursor: string, { match }: { match: string }) => {
			const keys = [...store.keys()];
			const next = Number(cursor) + 1;
			return [
				next < keys.length ? String(next) : "0",
				keys
					.slice(next - 1, next)
					.filter((k) => k.startsWith(match.slice(0, -1))),
			];
		},
	},
}));

const drafts = await import("@/app/api/drafts/route");
const oneDraft = await import("@/app/api/drafts/[id]/route");
const storage = await import("@/app/api/user/storage/route");

const newWallet = () =>
	new ProtoWallet(PrivateKey.fromRandom()) as unknown as WalletInterface;

async function send(
	handler: (request: never, context: never) => Promise<Response>,
	path: string,
	{
		method = "GET",
		body = "",
		signer,
		signed = {},
	}: {
		method?: string;
		body?: string;
		signer?: WalletInterface;
		/** What the signature is for, when that isn't this request. */
		signed?: { method?: string; path?: string; body?: string };
	} = {},
) {
	const headers: Record<string, string> = signer
		? {
				[AUTH_TOKEN_HEADER]: await signRequest(
					signer,
					DEPOSIT_KEY,
					signedTarget(signed.method ?? method, signed.path ?? path),
					signed.body ?? body,
				),
			}
		: {};
	const url = new URL(path, "http://localhost");
	return handler(
		new Request(url, { method, headers, body: body || undefined }) as never,
		{
			params: Promise.resolve({ id: url.pathname.split("/").pop() }),
		} as never,
	);
}

const LIST = "/api/drafts?type=theme";
const owner = newWallet();
let id: string;
let one: string;

beforeEach(async () => {
	store.clear();
	const body = JSON.stringify({ type: "theme", name: "Mine", data: { a: 1 } });
	const response = await send(drafts.POST, "/api/drafts", {
		method: "POST",
		body,
		signer: owner,
	});
	expect(response.status).toBe(201);
	id = (await response.json()).draft.id;
	one = `/api/drafts/${id}?type=theme`;
});

describe("drafts belong to the wallet that signs", () => {
	test("the owner lists, opens, renames and deletes them", async () => {
		const list = await send(drafts.GET, LIST, { signer: owner });
		expect((await list.json()).drafts).toHaveLength(1);
		expect((await send(oneDraft.GET, one, { signer: owner })).status).toBe(200);

		const renamed = await send(oneDraft.PATCH, `/api/drafts/${id}`, {
			method: "PATCH",
			body: JSON.stringify({ type: "theme", name: "New name" }),
			signer: owner,
		});
		expect((await renamed.json()).draft.name).toBe("New name");

		const deleted = await send(oneDraft.DELETE, one, {
			method: "DELETE",
			signer: owner,
		});
		expect(deleted.status).toBe(200);
	});

	test("the list has all of them, newest first", async () => {
		const first = store.get(
			[...store.keys()].find((k) => k.endsWith(id)) ?? "",
		);
		const { userId } = first as { userId: string };
		for (let i = 1; i <= 24; i++) {
			store.set(`drafts:theme:someone:${i}`, { id: `other-${i}` });
			store.set(`drafts:theme:${userId}:${i}`, {
				id: `${i}`,
				userId,
				createdAt: i,
			});
		}
		const list = await send(drafts.GET, LIST, { signer: owner });
		const ids = (await list.json()).drafts.map((d: { id: string }) => d.id);
		expect(ids).toHaveLength(25);
		expect(ids.slice(0, 3)).toEqual([id, "24", "23"]);
	});

	test("the limit counts drafts without content too", async () => {
		const save = () =>
			send(drafts.POST, "/api/drafts", {
				method: "POST",
				body: JSON.stringify({ type: "theme", name: "Empty" }),
				signer: owner,
			});
		const statuses: number[] = [];
		for (let i = 0; i < 5; i++) statuses.push((await save()).status);
		expect(statuses).toEqual([201, 201, 201, 201, 403]);
	});

	test("the owner can list and open every type", async () => {
		for (const type of DRAFT_TYPES) {
			const saved = await send(drafts.POST, "/api/drafts", {
				method: "POST",
				body: JSON.stringify({ type, name: "One", data: {} }),
				signer: owner,
			});
			const { draft } = await saved.json();
			const list = await send(drafts.GET, `/api/drafts?type=${type}`, {
				signer: owner,
			});
			const ids = (await list.json()).drafts.map((d: { id: string }) => d.id);
			expect(ids).toContain(draft.id);
			const path = `/api/drafts/${draft.id}?type=${type}`;
			expect((await send(oneDraft.GET, path, { signer: owner })).status).toBe(
				200,
			);
		}
	});

	test("another wallet doesn't see them", async () => {
		const signer = newWallet();
		const list = await send(drafts.GET, LIST, { signer });
		expect((await list.json()).drafts).toHaveLength(0);
		expect((await send(oneDraft.GET, one, { signer })).status).toBe(404);
		expect(
			(await send(oneDraft.DELETE, one, { method: "DELETE", signer })).status,
		).toBe(404);
	});

	test("naming an address isn't enough", async () => {
		const { userId } = [...store.values()].find(
			(value) => (value as { id?: string }).id === id,
		) as { userId: string };
		for (const [handler, path, method] of [
			[drafts.GET, `${LIST}&userId=${userId}`, "GET"],
			[oneDraft.GET, `${one}&userId=${userId}`, "GET"],
			[oneDraft.DELETE, `${one}&userId=${userId}`, "DELETE"],
			[storage.GET, `/api/user/storage?userId=${userId}`, "GET"],
		] as const) {
			expect((await send(handler, path, { method })).status).toBe(401);
		}
	});

	test("a signature only fits the request it was made for", async () => {
		const reused = await send(oneDraft.DELETE, one, {
			method: "DELETE",
			signer: owner,
			signed: { method: "GET" },
		});
		expect(reused.status).toBe(401);
		const changed = await send(oneDraft.PATCH, `/api/drafts/${id}`, {
			method: "PATCH",
			body: JSON.stringify({ type: "theme", name: "Changed" }),
			signer: owner,
			signed: { body: JSON.stringify({ type: "theme", name: "Signed" }) },
		});
		expect(changed.status).toBe(401);
	});

	test("an update can't touch where the draft's file is", async () => {
		const response = await send(oneDraft.PATCH, `/api/drafts/${id}`, {
			method: "PATCH",
			body: JSON.stringify({
				type: "theme",
				name: "x",
				blobUrl: "https://example.com/someone-elses.png",
				userId: "someone",
			}),
			signer: owner,
		});
		const { draft } = await response.json();
		expect(draft.blobUrl).toBeUndefined();
		expect(draft.userId).not.toBe("someone");
	});
});
