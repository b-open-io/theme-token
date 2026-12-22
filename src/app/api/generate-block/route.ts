import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
	getInstalledPackageNames,
	getUiComponentNames,
	validateGeneratedRegistryCode,
} from "@/lib/registry/validate-generated";
import { extractComponentName } from "@/lib/sandbox";
import { createSandboxPreview } from "@/lib/sandbox-preview";
import { type Access, paidRoute } from "@/lib/server/generation-access";
import { requestOwner } from "@/lib/server/request-signer";
import { createDraft } from "@/lib/storage";
import { generateWithValidation } from "@/lib/validated-generation";

export const runtime = "nodejs";

// Schema for a generated file in a block
const fileSchema = z.object({
	path: z
		.string()
		.describe(
			"File path relative to block root, e.g., 'pricing-table.tsx' or 'hooks/use-pricing.ts'",
		),
	type: z
		.enum([
			"registry:block",
			"registry:component",
			"registry:hook",
			"registry:lib",
			"registry:ui",
		])
		.describe("The registry type for this file"),
	content: z
		.string()
		.describe("The complete file content - React/TypeScript code"),
});

// Schema for a complete block
const blockSchema = z.object({
	name: z
		.string()
		.describe(
			"Block name in kebab-case, e.g., 'pricing-table' or 'stats-dashboard'",
		),
	description: z.string().describe("Short description of what the block does"),
	dependencies: z
		.array(z.string())
		.describe("NPM packages required (e.g., ['lucide-react', 'date-fns'])"),
	registryDependencies: z
		.array(z.string())
		.describe("shadcn components used (e.g., ['button', 'card', 'badge'])"),
	files: z.array(fileSchema).describe("Array of files that make up this block"),
});

type BlockSchema = z.infer<typeof blockSchema>;

// System prompt for block generation
const BLOCK_SYSTEM_PROMPT = `You are a shadcn UI Block Architect. You generate production-ready React blocks that follow shadcn patterns exactly.

## Output Requirements

Generate blocks that:
1. Use TypeScript with proper types
2. Follow shadcn component patterns
3. Are fully theme-aware (CSS variables only)

## CRITICAL: JavaScript Import Syntax

You MUST use valid JavaScript import syntax. These are the ONLY valid patterns:

CORRECT imports:
- import React from "react"
- import * as React from "react"
- import { useState, useEffect, useRef } from "react"
- import { Button } from "@/components/ui/button"
- import { ChevronRight, Star } from "lucide-react"
- import { cn } from "@/lib/utils"
- import { motion } from "framer-motion"

INVALID imports (will cause syntax errors):
- import * from "react"           // WRONG - missing "as X"
- import * from "lucide-react"    // WRONG - missing "as X"
- import * from "framer-motion"   // WRONG - missing "as X"

The pattern "import * from" WITHOUT "as" is INVALID JavaScript and WILL CRASH.
If you need all exports, use: import * as ModuleName from "module"

## Styling Rules (CRITICAL)

NEVER use:
- Hex colors (#fff, #000, #3b82f6)
- RGB/HSL colors (rgb(59, 130, 246))
- Hardcoded color values

ALWAYS use CSS variable classes:
- bg-background, bg-card, bg-popover, bg-primary, bg-secondary, bg-muted, bg-accent, bg-destructive
- text-foreground, text-muted-foreground, text-primary-foreground, text-secondary-foreground
- border-border, border-input
- ring-ring

## Code Quality

- Export the main component as default
- Use descriptive prop names and TypeScript interfaces
- Include proper accessibility attributes (aria-*, role, etc.)
- Use Tailwind's responsive prefixes (sm:, md:, lg:) appropriately
- Include hover/focus states using Tailwind classes

## File Structure

For simple blocks (single component):
- One file: "block-name.tsx"

For complex blocks (with hooks or utilities):
- Main component: "block-name.tsx"
- Hooks: "hooks/use-block-name.ts"
- Types: "types.ts" (if needed)

## Example Output Structure

For a pricing table block:
- name: "pricing-table"
- registryDependencies: ["button", "card", "badge"]
- dependencies: ["lucide-react"]
- files: [
    { path: "pricing-table.tsx", type: "registry:block", content: "..." }
  ]
`;

function buildBlockSystemPrompt(): string {
	const packages = getInstalledPackageNames();
	const ui = getUiComponentNames();
	// Keep this bounded to avoid bloating the prompt.
	const pkgList = packages.slice(0, 120).join(", ");
	const uiList = ui.slice(0, 80).join(", ");

	return `${BLOCK_SYSTEM_PROMPT}

## Available Imports (MUST FOLLOW)
- You may ONLY import from packages already installed in this project.
- If you need something not installed, implement it yourself instead of adding a new dependency.
- Prefer importing shadcn primitives from \`@/components/ui/*\`.

Installed packages (sample): ${pkgList}${packages.length > 120 ? ", ..." : ""}

Available shadcn ui components (sample): ${uiList}${ui.length > 80 ? ", ..." : ""}
`;
}

export const POST = paidRoute("generateBlock", generate);

async function generate(request: NextRequest, access: Access) {
	try {
		const rawBody = await request.text();
		const body = JSON.parse(rawBody);
		// The wallet that signed the request, if one did: the draft is saved to it.
		const userId = requestOwner(request, rawBody);
		const { prompt, name, includeHook, attempt, previousErrors } = body as {
			prompt?: string;
			name?: string;
			includeHook?: boolean;
			attempt?: number;
			previousErrors?: string[];
		};

		if (!prompt) {
			return NextResponse.json(
				{ error: "Prompt is required" },
				{ status: 400 },
			);
		}

		// Build the user prompt with optional constraints
		let userPrompt = `Generate a shadcn UI block based on this description:\n\n${prompt}`;

		if (name) {
			userPrompt += `\n\nBlock name should be: ${name}`;
		}

		if (includeHook) {
			userPrompt += `\n\nInclude a companion React hook to manage state/logic.`;
		}

		const attemptNumber =
			typeof attempt === "number" && attempt > 0 ? attempt : 1;
		if (
			attemptNumber > 1 &&
			Array.isArray(previousErrors) &&
			previousErrors.length > 0
		) {
			userPrompt += `\n\nIMPORTANT: Your previous attempt failed to build/preview. Fix these issues exactly:\n${previousErrors.map((e, i) => `${i + 1}. ${e}`).join("\n")}\n\nRegenerate a complete, working block that only imports from packages already installed in this project and local shadcn components under @/components/ui.`;
		}

		// Generate once per request (retry loop is handled by the client for visible progress)
		const result = await generateWithValidation<BlockSchema>({
			schema: blockSchema,
			systemPrompt: buildBlockSystemPrompt(),
			userPrompt,
			maxRetries: 1,
			codeExtractor: (block) =>
				block.files.map((f) => ({ content: f.content, filename: f.path })),
		});

		if (!result.success || !result.data) {
			return NextResponse.json(
				{
					error: "Code validation failed after multiple attempts",
					validation: result.validation,
					attempts: result.attempts,
				},
				{ status: 422 },
			);
		}

		const block = result.data;

		// Validate imports/dependencies against what's actually available in this project
		const importValidation = validateGeneratedRegistryCode({
			files: block.files.map((f) => ({ path: f.path, content: f.content })),
			declaredDependencies: block.dependencies,
			registryDependencies: block.registryDependencies,
		});

		if (!importValidation.valid) {
			return NextResponse.json(
				{
					error: "Code validation failed",
					validation: {
						valid: false,
						errors: importValidation.errors,
						warnings: [
							...result.validation.warnings,
							...importValidation.warnings,
						],
					},
					attempts: attemptNumber,
				},
				{ status: 422 },
			);
		}

		// Pick the main file for preview bundling (prefer registry:block .tsx)
		const mainFile =
			block.files.find(
				(f) => f.type === "registry:block" && f.path.endsWith(".tsx"),
			) ??
			block.files.find((f) => f.path.endsWith(".tsx")) ??
			block.files[0];

		if (!mainFile) {
			return NextResponse.json(
				{
					error: "Block validation failed",
					validation: {
						valid: false,
						errors: ["No files returned for block"],
						warnings: [],
					},
					attempts: attemptNumber,
				},
				{ status: 422 },
			);
		}

		// Validate that the block can be bundled in the sandbox preview environment
		const componentName = extractComponentName(mainFile.content) ?? undefined;
		const sandboxPreview = await createSandboxPreview({
			files: block.files.map((f) => ({ path: f.path, content: f.content })),
			mainFilePath: mainFile.path,
			componentNameHint: componentName,
		});

		if (!sandboxPreview.success) {
			return NextResponse.json(
				{
					error: "Sandbox preview validation failed",
					validation: {
						valid: false,
						errors: [sandboxPreview.error || "Sandbox bundling failed"],
						warnings: [
							...result.validation.warnings,
							...importValidation.warnings,
						],
					},
					attempts: attemptNumber,
				},
				{ status: 422 },
			);
		}

		// Transform to manifest format compatible with our registry gateway
		const manifest = {
			name: block.name,
			type: "registry:block" as const,
			description: block.description,
			dependencies: block.dependencies,
			registryDependencies: block.registryDependencies,
			files: block.files.map((file, index) => ({
				path: file.path,
				type: file.type,
				content: file.content,
				vout: index + 1,
			})),
		};

		// Save to the drafts of the wallet that signed the request
		let draftId: string | undefined;
		if (userId) {
			try {
				const draft = await createDraft(
					userId,
					{
						type: "registry",
						name: block.name,
						data: {
							manifest,
							paymentTxid: access.txid,
							status: "draft",
						},
						metadata: {
							prompt,
							sourceType: "ai",
						},
					},
					undefined,
					access.member,
				);
				draftId = draft.id;
			} catch (storageError) {
				console.error("Failed to save block to cloud storage:", storageError);
				// Continue even if storage fails - user still gets the block
			}
		}

		return NextResponse.json({
			block: manifest,
			files: block.files,
			previewUrl: sandboxPreview.url,
			validation: {
				valid: true,
				attempts: attemptNumber,
				warnings: [...result.validation.warnings, ...importValidation.warnings],
			},
			draftId,
		});
	} catch (error) {
		console.error("Block generation error:", error);
		return NextResponse.json(
			{
				error:
					error instanceof Error ? error.message : "Failed to generate block",
			},
			{ status: 500 },
		);
	}
}
