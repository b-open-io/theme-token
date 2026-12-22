/**
 * Draws icons with a model. The model only answers with path data, which is
 * checked before it goes into an SVG: the studio puts these SVGs in the page.
 */
import { generateText, Output } from "ai";
import sharp from "sharp";
import { z } from "zod";
import { AI_MODELS } from "@/lib/ai-models";
import { oklchToHex, parseOklch } from "@/lib/color-utils";

const PATH_DATA = /^[Mm][MmLlHhVvCcSsQqTtAaZz0-9eE+\-.,\s]*$/;

const pathSchema = z.object({
	d: z.string().describe("Path data only: M L H V C S Q T A Z commands"),
	filled: z.boolean().describe("True to fill the shape, false to stroke it"),
});
type IconPath = z.infer<typeof pathSchema>;

/** The square inside the 24 × 24 grid that every drawing is asked to fill. */
const LIVE_MIN = 2;
const LIVE_SIZE = 20;

const GRID_RULES = `Draw on a 24 × 24 grid, x to the right and y down. Keep every point between 2 and 22, centre the drawing on 12,12 and let it fill that area.
Each icon is a list of paths. Path data uses only M L H V C S Q T A Z commands. Draw circles with two arcs. Holes in a filled shape are extra subpaths in the same path; the fill rule is evenodd.
Every icon must be recognisable at 16 pixels as the thing it is named after. Use few, deliberate shapes and round coordinates to at most two decimals.`;

function checkPaths(paths: IconPath[]): boolean {
	return paths.length > 0 && paths.every(({ d }) => PATH_DATA.test(d.trim()));
}

/** The paths as SVG, moved from the live area into a box of `size` at `at`. */
function placePaths(
	paths: IconPath[],
	{
		at,
		size,
		strokeWidth,
		color,
	}: { at: number; size: number; strokeWidth: number; color: string },
): string {
	const scale = size / LIVE_SIZE;
	const offset = at - LIVE_MIN * scale;
	const n = (value: number) => Number(value.toFixed(3));
	const body = paths
		.map(({ d, filled }) =>
			filled
				? `<path d="${d.trim()}" fill="${color}" fill-rule="evenodd"/>`
				: `<path d="${d.trim()}" fill="none" stroke="${color}" stroke-width="${n(strokeWidth / scale)}" stroke-linecap="round" stroke-linejoin="round"/>`,
		)
		.join("");
	return scale === 1 && offset === 0
		? body
		: `<g transform="translate(${n(offset)} ${n(offset)}) scale(${n(scale)})">${body}</g>`;
}

export interface IconSetStyle {
	style: "outline" | "solid";
	strokeWidth: number;
	padding: number;
}

/** How many icons one model call draws. */
const ICONS_PER_CALL = 12;

async function drawBatch(
	names: string[],
	prompt: string,
	{ style, strokeWidth }: IconSetStyle,
	abortSignal: AbortSignal,
): Promise<Map<string, IconPath[]>> {
	const { output } = await generateText({
		model: AI_MODELS.icon,
		abortSignal,
		output: Output.object({
			name: "icons",
			description: "One drawing for every requested icon",
			schema: z.object({
				icons: z.array(
					z.object({ name: z.string(), paths: z.array(pathSchema) }),
				),
			}),
		}),
		system: `You are an icon designer drawing one consistent set of interface icons.
${GRID_RULES}
${
	style === "outline"
		? `Style: outline. Stroke the paths (filled: false); the stroke is ${strokeWidth} wide with round caps and joins. Fill only small dots.`
		: "Style: solid. Fill the paths (filled: true) and cut details out as holes. Stroke only what is a line by nature, such as an arrow or a cross."
}`,
		prompt: `${prompt ? `The look of the set: ${prompt}\n\n` : ""}Draw these icons and answer with exactly these names:\n${names.join("\n")}`,
	});
	return new Map(
		output.icons
			.filter(({ name, paths }) => names.includes(name) && checkPaths(paths))
			.map(({ name, paths }) => [name, paths]),
	);
}

async function drawAll(
	names: string[],
	prompt: string,
	style: IconSetStyle,
	abortSignal: AbortSignal,
): Promise<Map<string, IconPath[]>> {
	const batches: string[][] = [];
	for (let i = 0; i < names.length; i += ICONS_PER_CALL) {
		batches.push(names.slice(i, i + ICONS_PER_CALL));
	}
	const drawn = await Promise.all(
		batches.map((batch) => drawBatch(batch, prompt, style, abortSignal)),
	);
	return new Map(drawn.flatMap((icons) => [...icons]));
}

/** An SVG for every name. Throws when the model leaves one out twice. */
export async function drawIconSet(
	names: string[],
	prompt: string,
	style: IconSetStyle,
	abortSignal: AbortSignal,
): Promise<Record<string, string>> {
	const wanted = [...new Set(names)];
	const drawn = await drawAll(wanted, prompt, style, abortSignal);
	const missing = wanted.filter((name) => !drawn.has(name));
	if (missing.length > 0) {
		for (const [name, paths] of await drawAll(
			missing,
			prompt,
			style,
			abortSignal,
		)) {
			drawn.set(name, paths);
		}
	}

	return Object.fromEntries(
		wanted.map((name) => {
			const paths = drawn.get(name);
			if (!paths) throw new Error(`The icon "${name}" couldn't be drawn.`);
			const body = placePaths(paths, {
				at: style.padding,
				size: 24 - style.padding * 2,
				strokeWidth: style.strokeWidth,
				color: "currentColor",
			});
			return [
				name,
				`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`,
			];
		}),
	);
}

/** Any CSS colour a favicon file can't resolve by itself, as a hex colour. */
async function toHex(color: string): Promise<string> {
	const oklch = parseOklch(color);
	if (oklch) return oklchToHex(oklch);
	if (!/^[\w#%.,()\s/-]+$/.test(color)) {
		throw new Error(`"${color}" isn't a colour.`);
	}
	// A fill that can't be read leaves the group's own, a different one in each
	// pixel.
	const pixels = await sharp(
		Buffer.from(
			`<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><g fill="#010203"><rect width="1" height="1" fill="${color}"/></g><g fill="#fefdfc"><rect x="1" width="1" height="1" fill="${color}"/></g></svg>`,
		),
	)
		.ensureAlpha()
		.raw()
		.toBuffer();
	const [first, second] = [0, 4].map((i) =>
		pixels.subarray(i, i + 3).toString("hex"),
	);
	if (first !== second || pixels[3] === 0) {
		throw new Error(`"${color}" isn't a colour a favicon can use.`);
	}
	return `#${first}`;
}

/** Black or white, whichever reads better on `hex`. */
function readableOn(hex: string): string {
	const [r, g, b] = [1, 3, 5].map((i) =>
		Number.parseInt(hex.slice(i, i + 2), 16),
	);
	return (r * 299 + g * 587 + b * 114) / 1000 > 140 ? "#111111" : "#ffffff";
}

export interface FaviconStyle {
	shape: "glyph" | "badge";
	background: "transparent" | "theme" | "solid";
	/** A CSS colour, or "currentColor" for one that suits the background. */
	foreground: string;
	backgroundColor: string;
	/** The theme's primary colour. */
	themeColor: string;
	size: number;
	/** Out of 64, whatever the size. */
	padding: number;
	radius: number;
}

const PNG_SIZES = [16, 32, 64, 128];
const FAVICON_BOX = 64;

export async function drawFavicon(
	prompt: string,
	style: FaviconStyle,
	abortSignal: AbortSignal,
): Promise<{ svg: string; pngBySize: Record<number, string> }> {
	const { size, padding, radius } = style;
	const background =
		style.background === "transparent"
			? null
			: await toHex(
					style.background === "theme"
						? style.themeColor
						: style.backgroundColor,
				);
	const color =
		style.foreground !== "currentColor"
			? await toHex(style.foreground)
			: background
				? readableOn(background)
				: await toHex(style.themeColor);

	const { output } = await generateText({
		model: AI_MODELS.icon,
		abortSignal,
		output: Output.object({
			name: "favicon",
			description: "The favicon's symbol as paths",
			schema: z.object({ paths: z.array(pathSchema) }),
		}),
		system: `You are a logo designer drawing the symbol of a favicon in one colour.
${GRID_RULES}
Prefer bold filled shapes over thin lines; strokes are 2.5 wide. ${
			style.shape === "badge"
				? "Make it an emblem: the symbol sits inside, or is cut out of, one enclosing shape such as a circle or shield."
				: "Make it a bare symbol without a frame around it."
		} Don't draw a background; it is added behind the symbol.`,
		prompt: prompt || "A simple abstract geometric mark.",
	});
	if (!checkPaths(output.paths)) {
		throw new Error("The favicon couldn't be drawn.");
	}

	const backdrop = background
		? `<rect width="${FAVICON_BOX}" height="${FAVICON_BOX}" rx="${radius}" fill="${background}"/>`
		: "";
	const box = FAVICON_BOX - padding * 2;
	const symbol = placePaths(output.paths, {
		at: padding,
		size: box,
		strokeWidth: (2.5 * box) / LIVE_SIZE,
		color,
	});
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${FAVICON_BOX} ${FAVICON_BOX}" aria-hidden="true">${backdrop}${symbol}</svg>`;

	const pngs = await Promise.all(
		PNG_SIZES.map(async (px) => {
			const png = await sharp(Buffer.from(svg), {
				density: (72 * px * 2) / size,
			})
				.resize(px, px)
				.png()
				.toBuffer();
			return [px, png.toString("base64")] as const;
		}),
	);
	return { svg, pngBySize: Object.fromEntries(pngs) };
}
