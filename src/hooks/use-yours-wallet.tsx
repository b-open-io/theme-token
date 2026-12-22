/**
 * Backward-compatible re-export of the CWI wallet hook.
 * All 35+ consumer files import from this path.
 */
export {
	type BundleAssetType,
	type BundleInscribeResult,
	type BundleItem,
	FREE_GENERATION,
	type OwnedFont,
	type OwnedPattern,
	type OwnedTheme,
	useYoursWallet,
	WalletProvider,
	type WalletStatus,
} from "./use-wallet";
