import path from "node:path";

import type { GiphyRef } from "./giphy";

const MAX_LENGTH = 64;
const FALLBACK = "image";

/** Makes a name safe for use as a file name: [A-Za-z0-9._-], max 64 chars, fallback "image". */
export function sanitizeName(raw: string): string {
	const cleaned = raw
		.replace(/[^A-Za-z0-9._-]+/g, "-")
		.replace(/-{2,}/g, "-")
		.replace(/^[-.]+|[-.]+$/g, "")
		.slice(0, MAX_LENGTH)
		.replace(/[-.]+$/g, "");
	return cleaned || FALLBACK;
}

/** The default readable name for a source: Giphy slug, file name or last URL path segment. */
export function defaultNameFor(source: string, giphy?: GiphyRef | null): string {
	if (giphy) return sanitizeName(giphy.slug ?? `giphy-${giphy.id}`);
	let base = source;
	try {
		const u = new URL(source);
		if (u.protocol === "http:" || u.protocol === "https:" || u.protocol === "file:") {
			base = decodeURIComponent(u.pathname);
		}
	} catch {
		// not a URL: a local path
	}
	const name = path.basename(base, path.extname(base));
	return sanitizeName(name);
}
