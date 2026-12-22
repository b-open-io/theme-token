/**
 * Who may run a paid generation, decided on the server: an admin, a wallet
 * with a free generation left, or a request that carries its own payment.
 * A pass holder pays the member price.
 */
import { PublicKey, Utils } from "@bsv/sdk";
import { kv } from "@vercel/kv";
import { parseAuthToken, verifyAuthToken } from "bitcoin-auth";
import { NextRequest, NextResponse } from "next/server";
import { isAdminIdentity } from "@/lib/admins";
import { wantsPremiumModel } from "@/lib/ai-models";
import {
	FREE_GENERATIONS_PER_IDENTITY,
	generationPrice,
	type PricingTool,
} from "@/lib/pricing";
import {
	AUTH_TOKEN_HEADER,
	PASS_HEADER,
	PRISM_PASS_COLLECTION_ID,
} from "@/lib/prism-pass";
import { countDrafts, getUserStorageRecord } from "@/lib/storage";
import { type HeldPass, isOutpoint, readHeldPass } from "./pass-check";
import { AccessError, readPayment, requireAccepted } from "./payment";

const TOKEN_MAX_AGE_MINUTES = 10;

/** The public key that signed this request, over its path and body. */
function signerOfRequest(request: Request, rawBody: string): string | null {
	const token = request.headers.get(AUTH_TOKEN_HEADER);
	if (!token) return null;
	const valid = verifyAuthToken(
		token,
		{
			requestPath: new URL(request.url).pathname,
			timestamp: new Date().toISOString(),
			body: rawBody,
		},
		TOKEN_MAX_AGE_MINUTES,
		"utf8",
		{ maxAgeMinutes: TOKEN_MAX_AGE_MINUTES },
	);
	const pubkey = valid && parseAuthToken(token)?.pubkey;
	if (!pubkey) {
		throw new AccessError(401, "The wallet's signature isn't valid.");
	}
	return pubkey;
}

/** The pass at `outpoint`, or null when it isn't one that counts today. */
export async function lookUpPass(outpoint: string): Promise<HeldPass | null> {
	if (!PRISM_PASS_COLLECTION_ID) return null;
	try {
		return await readHeldPass(outpoint, PRISM_PASS_COLLECTION_ID);
	} catch (error) {
		console.error("Pass check failed:", error);
		throw new AccessError(
			503,
			"We couldn't check your Prism Pass. Try again in a moment.",
		);
	}
}

/**
 * Whether the request comes from a pass holder: it names a pass and is signed
 * by the key that holds it. Throws when it names one that doesn't count.
 */
export async function isMemberRequest(
	request: Request,
	rawBody: string,
): Promise<boolean> {
	const outpoint = request.headers.get(PASS_HEADER);
	if (!outpoint) return false;
	const signer = signerOfRequest(request, rawBody);
	const pass = isOutpoint(outpoint) ? await lookUpPass(outpoint) : null;
	const signedBy =
		signer && Utils.toHex(PublicKey.fromString(signer).toHash() as number[]);
	if (!pass || pass.ownerKeyHash !== signedBy) {
		throw new AccessError(
			403,
			"This Prism Pass isn't active in your wallet. Refresh and try again.",
		);
	}
	return true;
}

export interface Access {
	/** The payment that covers it; absent when it is free. */
	txid?: string;
	member: boolean;
	/** The generation succeeded: the payment is used for good. */
	complete(): Promise<void>;
	/** Gives the payment or free generation back, so it can be used again. */
	release(): Promise<void>;
}

const freeKey = (address: string) => `generation:free:${address}`;

/** Whether a wallet still has a free generation; `address` is its deposit address. */
export async function hasFreeGeneration(address: string): Promise<boolean> {
	const [record, used] = await Promise.all([
		getUserStorageRecord(address),
		kv.get<number>(freeKey(address)),
	]);
	return (
		countDrafts(record) === 0 && (used ?? 0) < FREE_GENERATIONS_PER_IDENTITY
	);
}

async function claimFree(address: string): Promise<Access | null> {
	if (!(await hasFreeGeneration(address))) return null;
	const release = async () => {
		await kv.decr(freeKey(address));
	};
	if ((await kv.incr(freeKey(address))) > FREE_GENERATIONS_PER_IDENTITY) {
		await release();
		return null;
	}
	return { member: false, complete: async () => {}, release };
}

/**
 * How long a running generation holds its payment. Longer than any route may
 * run, so a payment is only freed this way when its generation was cut off.
 */
const RUNNING_SECONDS = 15 * 60;

async function claimPayment(txid: string, tool: PricingTool) {
	const key = `generation:payment:${txid}`;
	const claimed = await kv.set(
		key,
		{ tool, state: "running" },
		{ nx: true, ex: RUNNING_SECONDS },
	);
	if (!claimed) {
		const claim = await kv.get<{ state: string }>(key);
		throw claim?.state === "used"
			? new AccessError(409, "This payment has already been used.")
			: new AccessError(
					503,
					"This payment's generation is still running. Try again in a few minutes.",
				);
	}
	return {
		complete: async () => {
			await kv.set(key, { tool, state: "used" });
		},
		release: async () => {
			await kv.del(key);
		},
	};
}

interface GenerationBody {
	model?: unknown;
	previousTheme?: unknown;
	previousFont?: unknown;
	payment?: unknown;
}

export async function claimGeneration(
	request: Request,
	rawBody: string,
	body: GenerationBody,
	tool: PricingTool,
): Promise<Access> {
	if (typeof body.payment === "string") {
		const member = await isMemberRequest(request, rawBody);
		const price = generationPrice(tool, {
			hasPrismPass: member,
			premiumRemix:
				wantsPremiumModel(body.model) &&
				!!(body.previousTheme || body.previousFont),
		});
		const payment = readPayment(body.payment, price);
		await requireAccepted(payment);
		return {
			txid: payment.txid,
			member,
			...(await claimPayment(payment.txid, tool)),
		};
	}

	const signer = signerOfRequest(request, rawBody);
	if (isAdminIdentity(signer)) {
		return {
			member: false,
			complete: async () => {},
			release: async () => {},
		};
	}
	const free =
		signer && (await claimFree(PublicKey.fromString(signer).toAddress()));
	if (!free) {
		throw new AccessError(402, "This generation needs a payment.");
	}
	return free;
}

export function accessErrorResponse(error: unknown): NextResponse {
	if (error instanceof AccessError) {
		return NextResponse.json(
			{ error: error.message },
			{ status: error.status },
		);
	}
	console.error("Access check failed:", error);
	return NextResponse.json(
		{ error: "We couldn't check this request. Try again in a moment." },
		{ status: 503 },
	);
}

/**
 * A generation route behind `claimGeneration`. A generation that doesn't
 * succeed gives its payment back, so the same payment can be tried again.
 */
export function paidRoute(
	tool: PricingTool,
	generate: (request: NextRequest, access: Access) => Promise<Response>,
) {
	return async (request: NextRequest): Promise<Response> => {
		const rawBody = await request.text();
		let body: GenerationBody;
		try {
			body = JSON.parse(rawBody);
			if (!body || typeof body !== "object") throw new TypeError();
		} catch {
			return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
		}

		let access: Access;
		try {
			access = await claimGeneration(request, rawBody, body, tool);
		} catch (error) {
			return accessErrorResponse(error);
		}

		let succeeded = false;
		try {
			const response = await generate(
				new NextRequest(request.url, {
					method: "POST",
					headers: request.headers,
					body: rawBody,
				}),
				access,
			);
			if (response.ok) await access.complete();
			succeeded = response.ok;
			return response;
		} finally {
			if (!succeeded) await access.release();
		}
	};
}
