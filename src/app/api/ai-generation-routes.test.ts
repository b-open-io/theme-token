import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	mock,
	test,
} from "bun:test";
import * as actualAI from "ai";
import { AI_MODELS } from "@/lib/ai-models";
import {
	fakeNetwork,
	kvStore,
	makePayment,
	restoreNetwork,
} from "@/lib/test-support";

const style = {
	background: "oklch(0.98 0.01 250)",
	foreground: "oklch(0.2 0.02 250)",
	card: "oklch(0.96 0.01 250)",
	"card-foreground": "oklch(0.2 0.02 250)",
	popover: "oklch(0.98 0.01 250)",
	"popover-foreground": "oklch(0.2 0.02 250)",
	primary: "oklch(0.6 0.2 250)",
	"primary-foreground": "oklch(0.98 0.01 250)",
	secondary: "oklch(0.9 0.05 250)",
	"secondary-foreground": "oklch(0.2 0.02 250)",
	muted: "oklch(0.92 0.02 250)",
	"muted-foreground": "oklch(0.5 0.03 250)",
	accent: "oklch(0.85 0.1 300)",
	"accent-foreground": "oklch(0.2 0.02 250)",
	destructive: "oklch(0.6 0.2 25)",
	"destructive-foreground": "oklch(0.98 0.01 25)",
	border: "oklch(0.88 0.02 250)",
	input: "oklch(0.88 0.02 250)",
	ring: "oklch(0.6 0.2 250)",
	radius: "0.5rem",
	"chart-1": "oklch(0.6 0.2 250)",
	"chart-2": "oklch(0.65 0.18 180)",
	"chart-3": "oklch(0.65 0.18 310)",
	"chart-4": "oklch(0.7 0.16 80)",
	"chart-5": "oklch(0.65 0.16 140)",
};

const generateTextMock = mock(async () => ({
	output: { name: "Night Ride", light: { ...style }, dark: { ...style } },
}));
const generateImageMock = mock(async () => ({
	image: {
		base64: "aGVsbG8=",
		mediaType: "image/png",
	},
}));

mock.module("ai", () => ({
	...actualAI,
	generateImage: generateImageMock,
	generateText: generateTextMock,
}));

const background: Promise<unknown>[] = [];
mock.module("@vercel/functions", () => ({
	waitUntil: (task: Promise<unknown>) => background.push(task),
}));

const { kv } = await import("@vercel/kv");
const fontRoute = await import("./generate-font/route");
const themeRoute = await import("./generate-theme/route");
const wallpaperRoute = await import("./generate-wallpaper/route");

describe("AI generation routes", () => {
	beforeAll(fakeNetwork);
	afterAll(restoreNetwork);
	beforeEach(() => {
		generateTextMock.mockClear();
		generateImageMock.mockClear();
	});

	test("parses schema output from Luna for a theme", async () => {
		const response = await themeRoute.POST(
			new Request("http://localhost/api/generate-theme", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					prompt: "A neon night theme",
					payment: makePayment(1_000_000),
				}),
			}) as never,
		);

		expect(response.status).toBe(200);
		const body = await response.json();
		expect(body.theme).toMatchObject({
			name: "Night Ride",
			provider: "openai",
			model: AI_MODELS.theme,
		});

		const options = generateTextMock.mock.calls[0]?.[0] as {
			model: string;
			reasoning: string;
			output: { name: string };
		};
		expect(options.model).toBe(AI_MODELS.theme);
		expect(options.reasoning).toBe("medium");
		expect(options.output.name).toBe("object");
	});

	test("routes premium theme requests to Grok", async () => {
		await themeRoute.POST(
			new Request("http://localhost/api/generate-theme", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					prompt: "Editorial",
					model: "grok-4.6",
					payment: makePayment(1_000_000),
				}),
			}) as never,
		);

		const options = generateTextMock.mock.calls[0]?.[0] as {
			model: string;
			reasoning: string;
		};
		expect(options).toMatchObject({
			model: AI_MODELS.premium,
			reasoning: "low",
		});
	});

	test("passes an inspiration image to the theme model", async () => {
		const inspirationImage = "data:image/png;base64,aGVsbG8=";
		const response = await themeRoute.POST(
			new Request("http://localhost/api/generate-theme", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					prompt: "Use this neon mood",
					inspirationImage,
					payment: makePayment(1_000_000),
				}),
			}) as never,
		);

		expect(response.status).toBe(200);
		const options = generateTextMock.mock.calls[0]?.[0] as {
			messages: Array<{
				content: Array<{ type: string; text?: string; image?: string }>;
			}>;
		};
		expect(options.messages[0].content).toEqual([
			expect.objectContaining({
				type: "text",
				text: expect.stringContaining("visual inspiration"),
			}),
			{ type: "image", image: inspirationImage },
		]);
	});

	test("rejects an invalid inspiration image", async () => {
		const response = await themeRoute.POST(
			new Request("http://localhost/api/generate-theme", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					prompt: "Use this",
					inspirationImage: "https://example.com/image.png",
					payment: makePayment(1_000_000),
				}),
			}) as never,
		);

		expect(response.status).toBe(400);
		expect(generateTextMock).not.toHaveBeenCalled();
	});

	test("uses the typed image result from GPT-Image-2", async () => {
		const response = await wallpaperRoute.POST(
			new Request("http://localhost/api/generate-wallpaper", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					prompt: "A quiet neon skyline",
					aspectRatio: "9:16",
					sourceImage: "aW1hZ2U=",
					payment: makePayment(1_000_000),
				}),
			}) as never,
		);

		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({
			image: "aGVsbG8=",
			mimeType: "image/png",
			provider: "openai",
			model: AI_MODELS.wallpaper,
		});

		const options = generateImageMock.mock.calls[0]?.[0] as {
			model: string;
			aspectRatio: string;
			prompt: { images: string[]; text: string };
		};
		expect(options.model).toBe("openai/gpt-image-2");
		expect(options.aspectRatio).toBe("9:16");
		expect(options.prompt.images[0]).toBe("data:image/png;base64,aW1hZ2U=");
	});

	test("a delivered font keeps its payment when a later step fails", async () => {
		const payment = makePayment(10_000_000);
		const post = () =>
			fontRoute.POST(
				new Request("http://localhost/api/generate-font", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ prompt: "A bold sans", payment }),
				}) as never,
			);
		const set = kv.set;
		kv.set = (async (key: string, value: { status?: string }, options) => {
			if (value.status === "complete") throw new Error("KV is down");
			return set(key, value, options);
		}) as typeof kv.set;
		try {
			const response = await post();
			const { jobId } = await response.json();
			await Promise.all(background);

			expect(kvStore.get(`font:${jobId}`)).toMatchObject({
				status: "compiling",
				font: { name: "Night Ride" },
			});
			expect((await post()).status).toBe(409);
		} finally {
			kv.set = set;
		}
	});
});
