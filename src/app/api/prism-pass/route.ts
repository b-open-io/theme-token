import { type NextRequest, NextResponse } from "next/server";
import {
	accessErrorResponse,
	lookUpPass,
} from "@/lib/server/generation-access";
import { isOutpoint } from "@/lib/server/pass-check";

/**
 * GET /api/prism-pass?outpoint={txid_vout}
 * Whether the output is a Prism Pass that counts today. Where a pass sits is
 * public, so this says nothing about who is asking; the discount and the
 * member limits also need a signature by the key that holds it.
 */
export async function GET(request: NextRequest) {
	const outpoint = request.nextUrl.searchParams.get("outpoint");
	if (!isOutpoint(outpoint)) {
		return NextResponse.json(
			{ error: "outpoint must be <txid>_<vout>" },
			{ status: 400 },
		);
	}
	try {
		return NextResponse.json({ active: !!(await lookUpPass(outpoint)) });
	} catch (error) {
		return accessErrorResponse(error);
	}
}
