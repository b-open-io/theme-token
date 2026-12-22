/** The header that carries the signature of the wallet's deposit key. */
export const AUTH_TOKEN_HEADER = "x-auth-token";

/** The wallet's Prism Pass, and the signature of the key that holds it. */
export const PASS_HEADER = "x-prism-pass";
export const PASS_TOKEN_HEADER = "x-prism-pass-token";

/** The signature of the wallet's identity key, for admins. */
export const IDENTITY_TOKEN_HEADER = "x-identity-token";

/** What a signature covers besides the body, so it fits one request only. */
export function signedTarget(method: string, path: string): string {
	return `${method} ${path}`;
}
