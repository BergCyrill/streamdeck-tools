import { describe, expect, it } from "vitest";

import { defaultNameFor, sanitizeName } from "../src/lib/naming";

describe("sanitizeName", () => {
	it("replaces spaces", () => expect(sanitizeName("fish swimming")).toBe("fish-swimming"));
	it("replaces path separators", () => expect(sanitizeName("a/b\\c")).toBe("a-b-c"));
	it("falls back to image when nothing valid is left", () => expect(sanitizeName("🐟🐟")).toBe("image"));
	it("trims leading and trailing dashes", () => expect(sanitizeName("--x--")).toBe("x"));
	it("collapses repeated dashes", () => expect(sanitizeName("a  -  b")).toBe("a-b"));
	it("limits the length to 64", () => expect(sanitizeName("a".repeat(100))).toHaveLength(64));
	it("falls back for empty input", () => expect(sanitizeName("")).toBe("image"));
});

describe("defaultNameFor", () => {
	it("uses the local file name without extension", () => {
		expect(defaultNameFor("/Users/c/My Fish.gif")).toBe("My-Fish");
	});
	it("uses the last URL path segment without query", () => {
		expect(defaultNameFor("https://example.com/memes/cat.png?x=1")).toBe("cat");
	});
	it("uses the Giphy slug", () => {
		expect(defaultNameFor("https://giphy.com/gifs/fish-swimming-abc123", { id: "abc123", slug: "fish-swimming" })).toBe(
			"fish-swimming",
		);
	});
	it("uses giphy-<id> when there is no slug", () => {
		expect(defaultNameFor("https://i.giphy.com/abc123.gif", { id: "abc123", slug: null })).toBe("giphy-abc123");
	});
});
