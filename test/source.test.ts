import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import { loadSource, MAX_BYTES, SourceError } from "../src/lib/source";

const GIF = new TextEncoder().encode("GIF89a-fake-gif-bytes");
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const HTML = readFileSync(new URL("./fixtures/page.html", import.meta.url));
const WEBP = new TextEncoder().encode("RIFF\x10\x00\x00\x00WEBPVP8 ");
const ID = "3o7abKhOpu0NwenH3O";

function response(body: Uint8Array | ReadableStream<Uint8Array>, init: { status?: number; url?: string } = {}) {
	const r = new Response(body, { status: init.status ?? 200 });
	if (init.url) Object.defineProperty(r, "url", { value: init.url });
	return r;
}

function fakeFetch(handler: (url: string) => Response) {
	return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
		void init;
		return handler(String(input));
	});
}

const noFile = async () => {
	throw Object.assign(new Error("nope"), { code: "ENOENT" });
};

describe("loadSource: URLs", () => {
	it("downloads the original GIF for a Giphy page link", async () => {
		const fetch = fakeFetch(() => response(GIF));
		const r = await loadSource(`https://giphy.com/gifs/fish-swimming-${ID}`, { fetch, readFile: noFile });
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(fetch.mock.calls[0][0]).toBe(`https://media.giphy.com/media/${ID}/giphy.gif`);
		expect(r.format).toBe("gif");
		expect(r.defaultName).toBe("fish-swimming");
	});

	it("resolves gph.is short links via redirects first", async () => {
		const fetch = fakeFetch((url) =>
			url.startsWith("https://gph.is")
				? response(HTML, { url: `https://giphy.com/gifs/happy-dance-${ID}` })
				: response(GIF),
		);
		const r = await loadSource("https://gph.is/g/abc", { fetch, readFile: noFile });
		expect(fetch.mock.calls.map((c) => c[0])).toEqual([
			"https://gph.is/g/abc",
			`https://media.giphy.com/media/${ID}/giphy.gif`,
		]);
		expect(r.defaultName).toBe("happy-dance");
	});

	it("downloads plain image URLs and names them after the path", async () => {
		const fetch = fakeFetch(() => response(PNG));
		const r = await loadSource("https://example.com/memes/cat.png?x=1", { fetch, readFile: noFile });
		expect(r.format).toBe("png");
		expect(r.defaultName).toBe("cat");
		expect(r.bytes).toEqual(PNG);
	});

	it("rejects an HTML page", async () => {
		const fetch = fakeFetch(() => response(new Uint8Array(HTML)));
		await expect(loadSource("https://example.com/a.gif", { fetch, readFile: noFile })).rejects.toEqual(
			new SourceError("Not a GIF, PNG or JPEG"),
		);
	});

	it("rejects WebP", async () => {
		const fetch = fakeFetch(() => response(WEBP));
		await expect(loadSource("https://example.com/a.webp", { fetch, readFile: noFile })).rejects.toThrow(
			"Not a GIF, PNG or JPEG",
		);
	});

	it("reports HTTP errors", async () => {
		const fetch = fakeFetch(() => response(new Uint8Array(), { status: 404 }));
		await expect(loadSource("https://example.com/a.gif", { fetch, readFile: noFile })).rejects.toThrow(
			new SourceError("Download failed: HTTP 404"),
		);
	});

	it("aborts downloads larger than 25 MB without reading everything", async () => {
		expect(MAX_BYTES).toBe(25 * 1024 * 1024);
		const chunk = new Uint8Array(1024 * 1024);
		let pulled = 0;
		const stream = new ReadableStream<Uint8Array>({
			pull(controller) {
				pulled++;
				if (pulled > 100) controller.close();
				else controller.enqueue(chunk);
			},
		});
		const fetch = fakeFetch(() => response(stream));
		await expect(loadSource("https://example.com/big.gif", { fetch, readFile: noFile })).rejects.toThrow(
			"Image is larger than 25 MB",
		);
		expect(pulled).toBeLessThan(30);
	});

	it("reports a timeout before the response arrives", async () => {
		const fetch = vi.fn(async () => {
			throw new DOMException("timed out", "TimeoutError");
		});
		await expect(loadSource("https://example.com/a.gif", { fetch, readFile: noFile })).rejects.toThrow(
			new SourceError("Download timed out after 30 s"),
		);
	});

	it("reports a timeout while the body is downloading", async () => {
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(GIF);
				controller.error(new DOMException("timed out", "TimeoutError"));
			},
		});
		const fetch = fakeFetch(() => response(stream));
		await expect(loadSource("https://example.com/a.gif", { fetch, readFile: noFile })).rejects.toThrow(
			new SourceError("Download timed out after 30 s"),
		);
	});

	it("sends an abort signal for the timeout", async () => {
		const fetch = fakeFetch(() => response(GIF));
		await loadSource("https://example.com/a.gif", { fetch, readFile: noFile });
		expect(fetch.mock.calls[0][1]?.signal).toBeDefined();
	});
});

describe("loadSource: local files", () => {
	it("expands ~ and keeps spaces", async () => {
		const readFile = vi.fn(async () => GIF);
		const r = await loadSource("~/memes/My Fish.gif", { readFile, homedir: "/Users/x" });
		expect(readFile).toHaveBeenCalledWith("/Users/x/memes/My Fish.gif");
		expect(r.defaultName).toBe("My-Fish");
	});

	it("accepts file:// URLs", async () => {
		const readFile = vi.fn(async () => GIF);
		await loadSource("file:///Users/x/My%20Fish.gif", { readFile });
		expect(readFile).toHaveBeenCalledWith("/Users/x/My Fish.gif");
	});

	it("reports missing files", async () => {
		await expect(loadSource("/Users/x/missing.gif", { readFile: noFile })).rejects.toThrow(
			new SourceError("File not found: /Users/x/missing.gif"),
		);
	});

	it("rejects local files that are not images", async () => {
		const readFile = vi.fn(async () => new Uint8Array(HTML));
		await expect(loadSource("/Users/x/page.gif", { readFile })).rejects.toThrow("Not a GIF, PNG or JPEG");
	});
});
