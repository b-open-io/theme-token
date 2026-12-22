/**
 * Any CSS colour this browser can read, as the hex an image file needs.
 * "currentColor" stays as it is: it means a colour that suits the background.
 */
export function colorToHex(color: string): string {
	const value = color.trim();
	if (value.toLowerCase() === "currentcolor") return "currentColor";
	const context = document.createElement("canvas").getContext("2d");
	if (!context) throw new Error("This browser can't read colours.");
	// A canvas keeps the colour it had when it can't read the new one.
	const [first, second] = ["#010203", "#fefdfc"].map((before) => {
		context.fillStyle = before;
		context.fillStyle = value;
		return context.fillStyle;
	});
	if (first !== second) {
		throw new Error(`"${color}" isn't a colour. Change it and try again.`);
	}
	context.fillRect(0, 0, 1, 1);
	const [r, g, b, alpha] = context.getImageData(0, 0, 1, 1).data;
	if (alpha === 0) {
		throw new Error(`"${color}" can't be seen. Change it and try again.`);
	}
	return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** A file name for each name, all different, also where case doesn't count. */
export function fileNames(names: string[], extension: string): string[] {
	const used = new Set<string>();
	return names.map((name) => {
		const base = name.replace(/[\\/:*?"<>|\s]+/g, "-");
		let file = `${base}.${extension}`;
		for (let n = 2; used.has(file.toLowerCase()); n++) {
			file = `${base}-${n}.${extension}`;
		}
		used.add(file.toLowerCase());
		return file;
	});
}
