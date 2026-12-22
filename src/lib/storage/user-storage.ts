/**
 * User Storage Record Management
 *
 * Tracks user storage usage.
 * Stored in Vercel KV for fast access.
 */

import { kv } from "@vercel/kv";
import { getStorageLimits } from "./tier-limits";
import {
	type DraftType,
	KV_KEYS,
	type StorageUsage,
	type UserStorageRecord,
} from "./types";

/**
 * Get or create user storage record
 */
export async function getUserStorageRecord(
	userId: string,
): Promise<UserStorageRecord> {
	const key = KV_KEYS.userStorage(userId);
	const existing = await kv.get<UserStorageRecord>(key);

	if (existing) {
		// Migrate old records that don't have registries field
		if (existing.draftsCount && !("registries" in existing.draftsCount)) {
			// Type assertion for old record format
			const oldDraftsCount = existing.draftsCount as unknown as {
				themes: number;
				wallpapers: number;
				patterns: number;
				fonts: number;
			};
			const migrated: UserStorageRecord = {
				...existing,
				draftsCount: {
					themes: oldDraftsCount.themes || 0,
					wallpapers: oldDraftsCount.wallpapers || 0,
					patterns: oldDraftsCount.patterns || 0,
					fonts: oldDraftsCount.fonts || 0,
					registries: 0,
				},
			};
			await kv.set(key, migrated);
			return migrated;
		}
		return existing;
	}

	// Create new record for first-time user
	const newRecord: UserStorageRecord = {
		userId,
		draftsCount: {
			themes: 0,
			wallpapers: 0,
			patterns: 0,
			fonts: 0,
			registries: 0,
		},
		blobBytesUsed: 0,
		createdAt: Date.now(),
		lastActiveAt: Date.now(),
	};

	await kv.set(key, newRecord);
	return newRecord;
}

/**
 * Update user storage record
 */
export async function updateUserStorageRecord(
	userId: string,
	updates: Partial<Omit<UserStorageRecord, "userId" | "createdAt">>,
): Promise<UserStorageRecord> {
	const current = await getUserStorageRecord(userId);
	const updated: UserStorageRecord = {
		...current,
		...updates,
		lastActiveAt: Date.now(),
	};

	await kv.set(KV_KEYS.userStorage(userId), updated);
	return updated;
}

/**
 * Increment draft count for a type
 */
export async function incrementDraftCount(
	userId: string,
	type: DraftType,
	bytes: number,
): Promise<UserStorageRecord> {
	const current = await getUserStorageRecord(userId);

	const draftKey = `${type}s` as keyof typeof current.draftsCount;
	const updated: UserStorageRecord = {
		...current,
		draftsCount: {
			...current.draftsCount,
			[draftKey]: current.draftsCount[draftKey] + 1,
		},
		blobBytesUsed: current.blobBytesUsed + bytes,
		lastActiveAt: Date.now(),
	};

	await kv.set(KV_KEYS.userStorage(userId), updated);
	return updated;
}

/**
 * Decrement draft count for a type
 */
export async function decrementDraftCount(
	userId: string,
	type: DraftType,
	bytes: number,
): Promise<UserStorageRecord> {
	const current = await getUserStorageRecord(userId);

	const draftKey = `${type}s` as keyof typeof current.draftsCount;
	const updated: UserStorageRecord = {
		...current,
		draftsCount: {
			...current.draftsCount,
			[draftKey]: Math.max(0, current.draftsCount[draftKey] - 1),
		},
		blobBytesUsed: Math.max(0, current.blobBytesUsed - bytes),
		lastActiveAt: Date.now(),
	};

	await kv.set(KV_KEYS.userStorage(userId), updated);
	return updated;
}

/** How many drafts a user has, of every type. */
export function countDrafts(record: UserStorageRecord): number {
	return Object.values(record.draftsCount).reduce((sum, n) => sum + n, 0);
}

/**
 * Get full storage usage info with limits
 */
export async function getStorageUsage(
	userId: string,
	member: boolean,
): Promise<StorageUsage> {
	const record = await getUserStorageRecord(userId);
	const limits = getStorageLimits(member);
	const limit = limits.draftsPerType;
	const bytesLimit = limits.blobStorageBytes;

	return {
		member,

		usage: {
			themes: { count: record.draftsCount.themes, limit },
			wallpapers: { count: record.draftsCount.wallpapers, limit },
			patterns: { count: record.draftsCount.patterns, limit },
			fonts: { count: record.draftsCount.fonts, limit },
			registries: { count: record.draftsCount.registries, limit },
			blob: { bytesUsed: record.blobBytesUsed, bytesLimit },
		},

		totalDrafts: countDrafts(record),
		totalDraftLimit: limit * Object.keys(record.draftsCount).length,
		percentUsed: Math.round((record.blobBytesUsed / bytesLimit) * 100),
	};
}

/**
 * Check if user can create a new draft
 */
export async function canCreateDraft(
	userId: string,
	type: DraftType,
	sizeBytes: number,
	member: boolean,
): Promise<{ allowed: boolean; reason?: string }> {
	const record = await getUserStorageRecord(userId);
	const limits = getStorageLimits(member);

	// Check draft count limit
	const draftKey = `${type}s` as keyof typeof record.draftsCount;
	if (record.draftsCount[draftKey] >= limits.draftsPerType) {
		return {
			allowed: false,
			reason: `Draft limit reached (${limits.draftsPerType} ${type}s). Delete drafts${member ? "" : " or get a Prism Pass"}.`,
		};
	}

	// Check storage limit
	if (record.blobBytesUsed + sizeBytes > limits.blobStorageBytes) {
		return {
			allowed: false,
			reason: `Storage limit reached. Delete drafts${member ? "" : " or get a Prism Pass"}.`,
		};
	}

	return { allowed: true };
}

/**
 * Recalculate storage usage from actual blob storage
 * Useful for fixing inconsistencies
 */
export async function recalculateStorageUsage(
	userId: string,
	actualBlobBytes: number,
	actualDraftCounts: {
		themes: number;
		wallpapers: number;
		patterns: number;
		fonts: number;
		registries: number;
	},
): Promise<UserStorageRecord> {
	return updateUserStorageRecord(userId, {
		blobBytesUsed: actualBlobBytes,
		draftsCount: actualDraftCounts,
	});
}
