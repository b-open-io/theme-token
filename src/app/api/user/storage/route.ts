/**
 * User Storage API
 *
 * GET /api/user/storage?userId={ordAddress}&pass={outpoint}
 */

import { type NextRequest, NextResponse } from "next/server";
import {
	accessErrorResponse,
	hasFreeGeneration,
	lookUpPass,
} from "@/lib/server/generation-access";
import { isOutpoint } from "@/lib/server/pass-check";
import { AccessError } from "@/lib/server/payment";
import { getStorageUsage } from "@/lib/storage";

/**
 * Get a user's storage usage and limits, and whether they have a free
 * generation left. `pass` only picks which limits are shown.
 */
export async function GET(request: NextRequest) {
	try {
		const { searchParams } = new URL(request.url);
		const userId = searchParams.get("userId");

		if (!userId) {
			return NextResponse.json(
				{ error: "userId (ordAddress) is required" },
				{ status: 400 },
			);
		}

		const pass = searchParams.get("pass");
		const member = isOutpoint(pass) && !!(await lookUpPass(pass));

		return NextResponse.json({
			...(await getStorageUsage(userId, member)),
			hasFreeGeneration: await hasFreeGeneration(userId),
		});
	} catch (error) {
		if (error instanceof AccessError) return accessErrorResponse(error);
		console.error("Get storage usage error:", error);
		return NextResponse.json(
			{ error: "Failed to get storage usage" },
			{ status: 500 },
		);
	}
}
