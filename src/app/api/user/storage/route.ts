/**
 * User Storage API
 *
 * GET /api/user/storage - Get storage usage and tier info
 */

import { type NextRequest, NextResponse } from "next/server";
import { notSigned, requestOwner } from "@/lib/server/request-signer";
import { getStorageUsage, getTierDisplayInfo } from "@/lib/storage";

/**
 * GET /api/user/storage
 * Get user's storage usage and tier information
 */
export async function GET(request: NextRequest) {
	try {
		const userId = requestOwner(request);
		if (!userId) return notSigned();

		const usage = await getStorageUsage(userId);
		const tierInfo = getTierDisplayInfo(usage.tier);

		return NextResponse.json({
			...usage,
			tierInfo: {
				name: tierInfo.name,
				description: tierInfo.description,
				draftsDisplay: tierInfo.draftsDisplay,
				storageDisplay: tierInfo.storageDisplay,
				retentionDisplay: tierInfo.retentionDisplay,
				discountDisplay: tierInfo.discountDisplay,
			},
		});
	} catch (error) {
		console.error("Get storage usage error:", error);
		return NextResponse.json(
			{ error: "Failed to get storage usage" },
			{ status: 500 },
		);
	}
}
