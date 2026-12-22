import { expect, test } from "bun:test";
import { fileNames } from "./browser-files";

test("every icon gets its own file, whatever it is called", () => {
	expect(
		fileNames(["家", "犬", "arrow left", "arrow-left", "Arrow/Left"], "svg"),
	).toEqual([
		"家.svg",
		"犬.svg",
		"arrow-left.svg",
		"arrow-left-2.svg",
		"Arrow-Left-3.svg",
	]);
});
