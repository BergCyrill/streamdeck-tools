import { describe, expect, it } from "vitest";

import { giphyDownloadUrl, isGiphyShortLink, parseGiphyUrl } from "../src/lib/giphy";

const ID = "3o7abKhOpu0NwenH3O";

describe("parseGiphyUrl", () => {
	it("parses a page URL with slug", () => {
		expect(parseGiphyUrl(`https://giphy.com/gifs/fish-swimming-${ID}`)).toEqual({ id: ID, slug: "fish-swimming" });
	});
	it("ignores query, fragment and trailing slash", () => {
		expect(parseGiphyUrl(`https://giphy.com/gifs/fish-swimming-${ID}/?utm_source=x#y`)).toEqual({
			id: ID,
			slug: "fish-swimming",
		});
	});
	it("parses a page URL without slug on www", () => {
		expect(parseGiphyUrl(`https://www.giphy.com/gifs/${ID}`)).toEqual({ id: ID, slug: null });
	});
	it("parses sticker URLs", () => {
		expect(parseGiphyUrl("https://giphy.com/stickers/happy-dance-l0HlBO7eyXzSZkJri")).toEqual({
			id: "l0HlBO7eyXzSZkJri",
			slug: "happy-dance",
		});
	});
	it("parses media URLs", () => {
		expect(parseGiphyUrl(`https://media.giphy.com/media/${ID}/giphy.gif`)).toEqual({ id: ID, slug: null });
	});
	it("parses media URLs with a v1 path and query", () => {
		expect(parseGiphyUrl(`https://media2.giphy.com/media/v1.Y2lkPTc5/${ID}/giphy.gif?cid=1`)).toEqual({
			id: ID,
			slug: null,
		});
	});
	it("parses i.giphy.com URLs", () => {
		expect(parseGiphyUrl(`https://i.giphy.com/${ID}.gif`)).toEqual({ id: ID, slug: null });
		expect(parseGiphyUrl(`https://i.giphy.com/media/${ID}/giphy.gif`)).toEqual({ id: ID, slug: null });
	});
	it("parses copied media links with any file name", () => {
		expect(parseGiphyUrl(`https://media3.giphy.com/media/v1.Y2lkPTc5/${ID}/giphy.webp`)).toEqual({
			id: ID,
			slug: null,
		});
		expect(parseGiphyUrl(`https://media.giphy.com/media/${ID}/200w.gif`)).toEqual({ id: ID, slug: null });
		expect(parseGiphyUrl(`https://media.giphy.com/media/${ID}/giphy.mp4`)).toEqual({ id: ID, slug: null });
	});
	it("parses i.giphy.com links with any extension", () => {
		expect(parseGiphyUrl(`https://i.giphy.com/${ID}.webp`)).toEqual({ id: ID, slug: null });
	});
	it("parses embed links", () => {
		expect(parseGiphyUrl(`https://giphy.com/embed/${ID}`)).toEqual({ id: ID, slug: null });
	});
	it("returns null for other hosts and non-URLs", () => {
		expect(parseGiphyUrl("https://example.com/gifs/a-b")).toBeNull();
		expect(parseGiphyUrl("not a url")).toBeNull();
	});
});

describe("isGiphyShortLink", () => {
	it("recognizes gph.is", () => {
		expect(isGiphyShortLink("https://gph.is/g/abc")).toBe(true);
		expect(isGiphyShortLink("https://giphy.com/gifs/x-1")).toBe(false);
	});
});

describe("giphyDownloadUrl", () => {
	it("builds the media URL", () => {
		expect(giphyDownloadUrl(ID)).toBe(`https://media.giphy.com/media/${ID}/giphy.gif`);
	});
});
