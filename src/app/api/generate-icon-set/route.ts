import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { paidRoute } from "@/lib/server/generation-access";
import { drawIconSet } from "@/lib/server/icon-art";

export const maxDuration = 300;

const requestSchema = z.object({
	prompt: z.string().default(""),
	iconNames: z.array(z.string().trim().min(1)).min(1, "Add some icon names."),
	params: z.object({
		style: z.enum(["outline", "solid"]),
		strokeWidth: z.number().min(0.5).max(6),
		padding: z.number().min(0).max(8),
	}),
});

export const POST = paidRoute("generateIconSet", generate);

async function generate(request: NextRequest) {
	try {
		const parsed = requestSchema.safeParse(await request.json());
		if (!parsed.success) {
			return NextResponse.json(
				{ error: parsed.error.issues[0].message },
				{ status: 400 },
			);
		}
		const { prompt, iconNames, params } = parsed.data;

		const iconsByName = await drawIconSet(
			iconNames,
			prompt,
			params,
			AbortSignal.timeout(240_000),
		);
		const statusByName = Object.fromEntries(
			Object.keys(iconsByName).map((name) => [name, "generated"]),
		);

		return NextResponse.json({
			generated: { iconsByName, statusByName },
			prompt,
		});
	} catch (error) {
		console.error("Icon set generation error:", error);
		return NextResponse.json(
			{
				error:
					error instanceof Error
						? error.message
						: "Failed to generate icon set",
			},
			{ status: 500 },
		);
	}
}
