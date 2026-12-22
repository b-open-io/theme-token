/**
 * Which wallet sent a request. A user's drafts are kept under their deposit
 * address, so the key behind that address is what proves they own them.
 */
import { PublicKey } from "@bsv/sdk";
import { parseAuthToken, verifyAuthToken } from "bitcoin-auth";
import { AUTH_TOKEN_HEADER, signedTarget } from "@/lib/request-token";

const TOKEN_MAX_AGE_MINUTES = 10;

/**
 * The public key whose signature is in this header, over the request's method,
 * path, query and body. Null when there is none, or it isn't valid.
 */
export function requestSigner(
	request: Request,
	header: string,
	rawBody: string,
): string | null {
	const token = request.headers.get(header);
	if (!token) return null;
	const url = new URL(request.url);
	const valid = verifyAuthToken(
		token,
		{
			requestPath: signedTarget(request.method, url.pathname + url.search),
			timestamp: new Date().toISOString(),
			body: rawBody,
		},
		TOKEN_MAX_AGE_MINUTES,
		"utf8",
		{ maxAgeMinutes: TOKEN_MAX_AGE_MINUTES },
	);
	return (valid && parseAuthToken(token)?.pubkey) || null;
}

/** The deposit address of the wallet that signed this request, or null. */
export function requestOwner(request: Request, rawBody = ""): string | null {
	const pubkey = requestSigner(request, AUTH_TOKEN_HEADER, rawBody);
	return pubkey ? PublicKey.fromString(pubkey).toAddress() : null;
}

/** The answer to a request that doesn't prove whose drafts it is about. */
export function notSigned(): Response {
	return Response.json(
		{ error: "Connect your wallet to use your drafts." },
		{ status: 401 },
	);
}
