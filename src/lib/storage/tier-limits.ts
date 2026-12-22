/**
 * Draft storage limits: one set for everyone, a larger one for Prism Pass
 * holders. Who is a member is decided by the pass check, on every request.
 */

export interface StorageLimits {
	name: string;
	/** Draft limit per type */
	draftsPerType: number;
	/** Blob storage limit in bytes */
	blobStorageBytes: number;
	/** Drafts are deleted after this many days */
	retentionDays: number;
}

export const FREE_LIMITS: StorageLimits = {
	name: "Free",
	draftsPerType: 5,
	blobStorageBytes: 50 * 1024 * 1024, // 50 MB
	retentionDays: 30,
};

export const MEMBER_LIMITS: StorageLimits = {
	name: "Prism Pass",
	draftsPerType: 25,
	blobStorageBytes: 500 * 1024 * 1024, // 500 MB
	retentionDays: 90,
};

export function getStorageLimits(member: boolean): StorageLimits {
	return member ? MEMBER_LIMITS : FREE_LIMITS;
}

/**
 * When a draft made now is deleted
 */
export function calculateExpiresAt(member: boolean): number {
	return (
		Date.now() + getStorageLimits(member).retentionDays * 24 * 60 * 60 * 1000
	);
}

/**
 * Format bytes for display
 */
export function formatBytes(bytes: number): string {
	if (bytes === 0) return "0 B";
	const k = 1024;
	const sizes = ["B", "KB", "MB", "GB", "TB"];
	const i = Math.floor(Math.log(bytes) / Math.log(k));
	return `${Number.parseFloat((bytes / k ** i).toFixed(1))} ${sizes[i]}`;
}
