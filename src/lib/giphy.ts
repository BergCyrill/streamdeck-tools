/** A Giphy GIF reference extracted from a link. */
export type GiphyRef = { id: string; slug: string | null };

const ID_PATTERN = /^[A-Za-z0-9]+$/;

function parseUrl(url: string): URL | null {
	try {
		return new URL(url);
	} catch {
		return null;
	}
}

/** Extracts the GIF id (and slug, for page links) from any known Giphy link form; `null` otherwise. */
export function parseGiphyUrl(url: string): GiphyRef | null {
	const u = parseUrl(url);
	if (!u || !(u.hostname === "giphy.com" || u.hostname.endsWith(".giphy.com"))) return null;
	const parts = u.pathname.split("/").filter(Boolean);
	let ref: GiphyRef | null = null;

	if ((parts[0] === "gifs" || parts[0] === "stickers") && parts.length >= 2) {
		const last = parts[parts.length - 1];
		const dash = last.lastIndexOf("-");
		ref = dash === -1 ? { id: last, slug: null } : { id: last.slice(dash + 1), slug: last.slice(0, dash) };
	} else if (parts[0] === "embed" && parts.length === 2) {
		ref = { id: parts[1], slug: null };
	} else if (parts[0] === "media" && parts.length >= 3) {
		// /media/[v1.<hash>/]<id>/<any file>, e.g. giphy.gif, giphy.webp, 200w.gif, giphy.mp4
		ref = { id: parts[parts.length - 2], slug: null };
	} else if (parts.length === 1 && /\.[A-Za-z0-9]+$/.test(parts[0])) {
		// i.giphy.com/<id>.<ext>
		ref = { id: parts[0].replace(/\.[A-Za-z0-9]+$/, ""), slug: null };
	}

	return ref && ID_PATTERN.test(ref.id) ? ref : null;
}

/** True for Giphy's short links (gph.is), which must be resolved by following redirects. */
export function isGiphyShortLink(url: string): boolean {
	return parseUrl(url)?.hostname === "gph.is";
}

/** URL of the original GIF file for a Giphy id. */
export function giphyDownloadUrl(id: string): string {
	return `https://media.giphy.com/media/${id}/giphy.gif`;
}
