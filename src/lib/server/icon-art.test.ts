import { beforeEach, describe, expect, mock, test } from "bun:test";
import * as actualAI from "ai";

type Icon = { name: string; paths: { d: string; filled: boolean }[] };
const answers: unknown[] = [];
const generateText = mock(async () => ({ output: answers.shift() }));
mock.module("ai", () => ({ ...actualAI, generateText }));

const { drawFavicon, drawIconSet } = await import("./icon-art");

const line = [{ d: "M2 12H22", filled: false }];
const outline = { style: "outline", strokeWidth: 2, padding: 2 } as const;
const signal = new AbortController().signal;
const icons = (...list: Icon[]) => answers.push({ icons: list });

beforeEach(() => {
	answers.length = 0;
	generateText.mockClear();
});

describe("icon sets", () => {
	test("draws an SVG for every name", async () => {
		icons({ name: "minus", paths: line }, { name: "dash", paths: line });
		const set = await drawIconSet(["minus", "dash"], "", outline, signal);
		expect(Object.keys(set)).toEqual(["minus", "dash"]);
		expect(set.minus).toContain('<path d="M2 12H22" fill="none"');
		expect(set.minus).toContain('stroke-width="2"');
	});

	test("asks again for an icon the model left out, then gives up", async () => {
		icons({ name: "minus", paths: line });
		icons({ name: "dash", paths: line });
		const set = await drawIconSet(["minus", "dash"], "", outline, signal);
		expect(Object.keys(set)).toHaveLength(2);

		icons();
		icons();
		expect(drawIconSet(["minus"], "", outline, signal)).rejects.toThrow(
			'"minus"',
		);
	});

	test("nothing but path data gets into the page", async () => {
		const bad = [{ d: 'M0 0"/><script>alert(1)</script>', filled: true }];
		icons({ name: "x", paths: bad });
		icons({ name: "x", paths: bad });
		expect(drawIconSet(["x"], "", outline, signal)).rejects.toThrow('"x"');
	});

	test("padding moves the drawing and keeps the stroke width", async () => {
		icons({ name: "minus", paths: line });
		const { minus } = await drawIconSet(
			["minus"],
			"",
			{ ...outline, padding: 7 },
			signal,
		);
		expect(minus).toContain("translate(6 6) scale(0.5)");
		expect(minus).toContain('stroke-width="4"');
	});
});

describe("favicons", () => {
	const style = {
		shape: "glyph",
		background: "theme",
		foreground: "currentColor",
		backgroundColor: "#000000",
		themeColor: "oklch(1 0 0)",
		size: 32,
		padding: 24,
		radius: 12,
	} as const;

	test("PNGs are real pictures in each size", async () => {
		answers.push({ paths: [{ d: "M2 2H22V22H2Z", filled: true }] });
		const { svg, pngBySize } = await drawFavicon("", style, signal);
		expect(svg).toContain('width="32"');
		expect(svg).toContain('fill="#111111"');
		const { default: sharp } = await import("sharp");
		for (const size of [16, 32, 64, 128]) {
			const png = sharp(Buffer.from(pngBySize[size], "base64"));
			expect((await png.metadata()).width).toBe(size);
			// Dark symbol on the light background.
			expect((await png.stats()).channels[0].min).toBeLessThan(40);
			expect((await png.stats()).channels[0].max).toBeGreaterThan(250);
		}
	});

	test("refuses a colour that isn't one before it asks for a drawing", async () => {
		for (const foreground of [
			'"/><script>',
			"notacolor",
			"transparent",
			"var(--primary)",
		]) {
			await expect(
				drawFavicon("", { ...style, foreground }, signal),
			).rejects.toThrow("isn't a colour");
		}
		expect(generateText).not.toHaveBeenCalled();
	});

	test("keeps the colour that was asked for", async () => {
		answers.push({ paths: [{ d: "M2 2H22V22H2Z", filled: true }] });
		const { svg } = await drawFavicon(
			"",
			{ ...style, foreground: "rebeccapurple" },
			signal,
		);
		expect(svg).toContain('fill="#663399"');
	});
});
