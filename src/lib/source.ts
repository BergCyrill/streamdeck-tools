import { readFile as fsReadFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { type ImageFormat, sniffFormat } from "./format";
import { giphyDownloadUrl, isGiphyShortLink, parseGiphyUrl } from "./giphy";
import { defaultNameFor } from "./naming";

/** Largest image accepted, for downloads and local files. */
export const MAX_BYTES = 25 * 1024 * 1024;
/** Download timeout. */
export const TIMEOUT_MS = 30_000;

/** An image read from its source, not yet stored. */
export type LoadedSource = { bytes: Uint8Array; format: ImageFormat; defaultName: string };

/** A problem with the source that is shown to the user as-is. */
export class SourceError extends Error {
	override name = "SourceError";
}

type Deps = {
	fetch?: typeof fetch;
	readFile?: (p: string) => Promise<Uint8Array>;
	homedir?: string;
};

/** Reads an image from a Giphy link, any http(s) image URL, a file:// URL or a local path. */
export async function loadSource(source: string, deps: Deps = {}): Promise<LoadedSource> {
	const doFetch = deps.fetch ?? fetch;
	const readFile = deps.readFile ?? ((p: string) => fsReadFile(p));
	const trimmed = source.trim();

	const url = asUrl(trimmed);
	if (url && (url.protocol === "http:" || url.protocol === "https:")) {
		let pageUrl = url.href;
		if (isGiphyShortLink(pageUrl)) {
			const res = await doFetch(pageUrl, { redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS) });
			await res.body?.cancel();
			pageUrl = res.url || pageUrl;
		}
		const giphy = parseGiphyUrl(pageUrl);
		const bytes = await download(giphy ? giphyDownloadUrl(giphy.id) : pageUrl, doFetch);
		return { bytes, format: requireImage(bytes), defaultName: defaultNameFor(pageUrl, giphy) };
	}

	const file = url?.protocol === "file:" ? fileURLToPath(url) : expandHome(trimmed, deps.homedir ?? os.homedir());
	let bytes: Uint8Array;
	try {
		bytes = await readFile(file);
	} catch (err) {
		if ((err as NodeJS.ErrnoException).code === "ENOENT") throw new SourceError(`File not found: ${file}`);
		throw new SourceError(`Cannot read file: ${file}`);
	}
	if (bytes.length > MAX_BYTES) throw new SourceError("Image is larger than 25 MB");
	return { bytes, format: requireImage(bytes), defaultName: defaultNameFor(file) };
}

function asUrl(s: string): URL | null {
	if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return null;
	try {
		return new URL(s);
	} catch {
		return null;
	}
}

function expandHome(p: string, home: string): string {
	return p === "~" || p.startsWith("~/") ? path.join(home, p.slice(1)) : p;
}

function requireImage(bytes: Uint8Array): ImageFormat {
	const format = sniffFormat(bytes);
	if (!format) throw new SourceError("Not a GIF, PNG or JPEG");
	return format;
}

async function download(url: string, doFetch: typeof fetch): Promise<Uint8Array> {
	try {
		return await fetchBody(url, doFetch);
	} catch (err) {
		if (err instanceof SourceError) throw err;
		const timedOut = (err as Error).name === "TimeoutError";
		throw new SourceError(timedOut ? "Download timed out after 30 s" : `Download failed: ${(err as Error).message}`);
	}
}

async function fetchBody(url: string, doFetch: typeof fetch): Promise<Uint8Array> {
	const res = await doFetch(url, { redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS) });
	if (!res.ok) {
		await res.body?.cancel();
		throw new SourceError(`Download failed: HTTP ${res.status}`);
	}
	if (!res.body) return new Uint8Array();

	const chunks: Uint8Array[] = [];
	let total = 0;
	const reader = res.body.getReader();
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.length;
		if (total > MAX_BYTES) {
			await reader.cancel();
			throw new SourceError("Image is larger than 25 MB");
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(total);
	let offset = 0;
	for (const c of chunks) {
		bytes.set(c, offset);
		offset += c.length;
	}
	return bytes;
}
