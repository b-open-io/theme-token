/** The header that carries a request's signature. */
export const AUTH_TOKEN_HEADER = "x-auth-token";

/** What a signature covers besides the body, so it fits one request only. */
export function signedTarget(method: string, path: string): string {
	return `${method} ${path}`;
}
