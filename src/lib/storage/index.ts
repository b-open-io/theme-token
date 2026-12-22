/**
 * Unified Cloud Storage Library
 *
 * Exports all storage-related functionality.
 */

// Blob service
export {
	deleteAllUserBlobs,
	deleteBlob,
	deleteBlobs,
	generateDraftId,
	getUserBlobStorageUsed,
	listUserBlobs,
	uploadBase64Blob,
	uploadBlob,
} from "./blob-service";
// Draft service
export {
	createDraft,
	deleteDraft,
	deleteExpiredDrafts,
	getAllDraftIds,
	getDraft,
	listDrafts,
	updateDraftMetadata,
} from "./draft-service";

// Storage limits
export {
	calculateExpiresAt,
	FREE_LIMITS,
	formatBytes,
	getStorageLimits,
	MEMBER_LIMITS,
	type StorageLimits,
} from "./tier-limits";
// Types
export type {
	CreateDraftRequest,
	Draft,
	DraftListResponse,
	DraftMetadata,
	DraftType,
	StorageUsage,
	UserStorageRecord,
} from "./types";
export { BLOB_PATHS, KV_KEYS, LOCAL_STORAGE_KEYS } from "./types";
// User storage
export {
	canCreateDraft,
	countDrafts,
	decrementDraftCount,
	getStorageUsage,
	getUserStorageRecord,
	incrementDraftCount,
	recalculateStorageUsage,
	updateUserStorageRecord,
} from "./user-storage";
