import { describe, expect, it } from "vitest";

import {
	applySetupFailure,
	applySetupSuccess,
	effectiveName,
	isAnimated,
	type PasteImageSettings,
	pendingSource,
} from "../src/lib/settings";
import type { StoredImage } from "../src/lib/store";

const stored = (hash: string): StoredImage => ({
	hash,
	format: "gif",
	path: `/s/${hash}.gif`,
	framesDir: `/s/${hash}.frames`,
});
const frames = (count: number) => ({ count, delays: Array(count).fill(100), width: 10, height: 10 });

describe("pendingSource", () => {
	it("returns a new source", () => expect(pendingSource({ source: "a" })).toBe("a"));
	it("ignores an already processed source", () =>
		expect(pendingSource({ source: "a", processedSource: "a" })).toBeNull());
	it("prefers a newly picked file", () =>
		expect(pendingSource({ source: "a", processedSource: "a", pickedFile: "/f.gif" })).toBe("/f.gif"));
	it("ignores empty sources", () => expect(pendingSource({ source: "  " })).toBeNull());
});

describe("applySetupSuccess", () => {
	it("fills in image fields with display still and the default name", () => {
		const s = applySetupSuccess(
			{ source: "a" },
			{ source: "a", stored: stored("h1"), frames: frames(3), defaultName: "fish" },
		);
		expect(s).toMatchObject({
			source: "a",
			processedSource: "a",
			image: "/s/h1.gif",
			hash: "h1",
			format: "gif",
			frameCount: 3,
			display: "still",
			name: "fish",
			defaultName: "fish",
		});
		expect(s.error).toBeUndefined();
	});

	it("keeps a name the user edited", () => {
		const prev: PasteImageSettings = { name: "party", defaultName: "fish", source: "b" };
		const s = applySetupSuccess(prev, { source: "b", stored: stored("h2"), frames: frames(1), defaultName: "cat" });
		expect(s.name).toBe("party");
		expect(s.defaultName).toBe("cat");
	});

	it("follows the new default when the name was not edited", () => {
		const prev: PasteImageSettings = { name: "fish", defaultName: "fish", source: "b" };
		const s = applySetupSuccess(prev, { source: "b", stored: stored("h2"), frames: frames(1), defaultName: "cat" });
		expect(s.name).toBe("cat");
	});

	it("keeps the display choice and clears error and picked file", () => {
		const prev: PasteImageSettings = { display: "animated", error: "old", pickedFile: "/f.gif" };
		const s = applySetupSuccess(prev, {
			source: "/f.gif",
			stored: stored("h3"),
			frames: frames(2),
			defaultName: "f",
		});
		expect(s.display).toBe("animated");
		expect(s.error).toBeUndefined();
		expect(s.pickedFile).toBeUndefined();
		expect(s.source).toBe("/f.gif");
	});
});

describe("applySetupFailure", () => {
	it("keeps the previous image and records the error", () => {
		const prev: PasteImageSettings = {
			source: "bad",
			processedSource: "good",
			image: "/s/h1.gif",
			hash: "h1",
			format: "gif",
			frameCount: 3,
			pickedFile: "/x",
		};
		const s = applySetupFailure(prev, "bad", "Not a GIF, PNG or JPEG");
		expect(s).toMatchObject({ image: "/s/h1.gif", hash: "h1", frameCount: 3, processedSource: "bad" });
		expect(s.error).toBe("Not a GIF, PNG or JPEG");
		expect(s.pickedFile).toBeUndefined();
	});
});

describe("failed file pick", () => {
	it("does not fall back to re-downloading the old source", () => {
		const prev: PasteImageSettings = {
			...{ source: "https://old", processedSource: "https://old" },
			pickedFile: "/bad.txt",
		};
		const s = applySetupFailure(prev, "/bad.txt", "Not a GIF, PNG or JPEG");
		expect(s.source).toBe("/bad.txt");
		expect(pendingSource(s)).toBeNull();
	});
});

describe("isAnimated", () => {
	it("needs display animated and more than one frame", () => {
		expect(isAnimated({ display: "animated", frameCount: 1 })).toBe(false);
		expect(isAnimated({ display: "animated", frameCount: 3 })).toBe(true);
		expect(isAnimated({ display: "still", frameCount: 3 })).toBe(false);
	});
});

describe("effectiveName", () => {
	it("prefers the name, then the default, then image", () => {
		expect(effectiveName({ name: "my fish!", defaultName: "x" })).toBe("my-fish");
		expect(effectiveName({ defaultName: "cat" })).toBe("cat");
		expect(effectiveName({})).toBe("image");
	});
});
