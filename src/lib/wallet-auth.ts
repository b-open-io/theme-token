/**
 * Tokens that prove to our server which wallet key sent a request, in the
 * format `bitcoin-auth` verifies.
 */
import {
	DEFAULT_DEPOSIT_PREFIX,
	getAuthToken,
	ONESAT_PROTOCOL,
} from "@1sat/actions";
import { WalletSigner } from "@1sat/templates";
import {
	BigNumber,
	BSM,
	Hash,
	PublicKey,
	Signature,
	Utils,
	type WalletInterface,
	type WalletProtocol,
} from "@bsv/sdk";
import { createWalletContext } from "@/lib/wallet-actions";

/** A key the wallet derives, as its outputs' `customInstructions` record it. */
export interface WalletKey {
	protocolID: WalletProtocol;
	keyID: string;
	counterparty?: string;
}

/** The key behind the wallet's deposit address. */
export const DEPOSIT_KEY: WalletKey = {
	protocolID: ONESAT_PROTOCOL,
	keyID: `${DEFAULT_DEPOSIT_PREFIX} 0`,
};

/** The key that holds an output, or null when the wallet doesn't say. */
export function parseWalletKey(customInstructions?: string): WalletKey | null {
	try {
		const { protocolID, keyID, counterparty } = JSON.parse(
			customInstructions ?? "",
		);
		return protocolID && keyID ? { protocolID, keyID, counterparty } : null;
	} catch {
		return null;
	}
}

/** Signs a request body with one derived key. */
export async function signRequest(
	wallet: WalletInterface,
	key: WalletKey,
	requestPath: string,
	body: string,
): Promise<string> {
	const signer = new WalletSigner(
		wallet,
		key.protocolID,
		key.keyID,
		key.counterparty ?? "self",
	);
	const timestamp = new Date().toISOString();
	const bodyHash = body
		? Utils.toHex(Hash.sha256(Utils.toArray(body, "utf8")))
		: "";
	const hash = BSM.magicHash(
		Utils.toArray(`${requestPath}|${timestamp}|${bodyHash}`, "utf8"),
	);
	const [publicKey, der] = await Promise.all([
		signer.getPublicKey(),
		signer.signHash(hash),
	]);
	const signature = Signature.fromDER(der);
	const recovery = signature.CalculateRecoveryFactor(
		PublicKey.fromString(publicKey),
		new BigNumber(hash),
	);
	const compact = signature.toCompact(recovery, true, "base64");
	return [publicKey, "bsm", timestamp, requestPath, compact].join("|");
}

/** Signs a request body with the wallet's identity key. */
export async function signRequestAsIdentity(
	wallet: WalletInterface,
	requestPath: string,
	body: string,
): Promise<string> {
	const result = await getAuthToken.execute(createWalletContext(wallet), {
		requestPath,
		body,
	});
	if (!result.authToken) {
		throw new Error(result.error ?? "The wallet didn't sign the request.");
	}
	return result.authToken;
}
