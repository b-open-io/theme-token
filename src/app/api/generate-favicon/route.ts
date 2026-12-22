import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { paidRoute } from "@/lib/server/generation-access";
import { drawFavicon } from "@/lib/server/icon-art";

export const maxDuration = 120;

const requestSchema = z.object({
	prompt: z.string().default(""),
	params: z.object({
		shape: z.enum(["glyph", "badge"]),
		background: z.enum(["transparent", "theme", "solid"]),
		foreground: z.string().min(1),
		backgroundColor: z.string().min(1),
		themeColor: z.string().min(1),
		size: z.union([z.literal(32), z.literal(64), z.literal(128)]),
		padding: z.number().min(0).max(24),
		radius: z.number().min(0).max(64),
	}),
});

export const POST = paidRoute("generateFavicon", generate);

async function generate(request: NextRequest) {
	try {
		const parsed = requestSchema.safeParse(await request.json());
		if (!parsed.success) {
			return NextResponse.json(
				{ error: parsed.error.issues[0].message },
				{ status: 400 },
			);
		}
		const { prompt, params } = parsed.data;

		return NextResponse.json({
			generated: await drawFavicon(
				prompt,
				params,
				AbortSignal.timeout(100_000),
			),
			prompt,
		});
	} catch (error) {
		console.error("Favicon generation error:", error);
		return NextResponse.json(
			{
				error:
					error instanceof Error ? error.message : "Failed to generate favicon",
			},
			{ status: 500 },
		);
	}
}
