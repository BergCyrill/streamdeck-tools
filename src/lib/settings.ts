import type { ImageFormat } from "./format";
import type { FramesInfo } from "./helper";
import { sanitizeName } from "./naming";
import type { StoredImage } from "./store";

/** Per-key settings of the Paste Image action (persisted by Stream Deck). */
export type PasteImageSettings = {
	/** What the user entered: a URL or a local path. */
	source?: string;
	/** Set by the settings page's file picker; moved into `source` on setup. */
	pickedFile?: string;
	/** The last source a setup ran for (success or failure). */
	processedSource?: string;
	image?: string;
	hash?: string;
	format?: ImageFormat;
	frameCount?: number;
	display?: "still" | "animated";
	/** What a key press does: paste with ⌘V (default) or only copy to the clipboard. */
	onPress?: "paste" | "copy";
	name?: string;
	defaultName?: string;
	error?: string;
};

/** The source that still needs a setup run, or null. */
export function pendingSource(s: PasteImageSettings): string | null {
	if (s.pickedFile && s.pickedFile !== s.processedSource) return s.pickedFile;
	const source = s.source?.trim();
	return source && source !== s.processedSource ? source : null;
}

/** Settings after a successful setup. */
export function applySetupSuccess(
	s: PasteImageSettings,
	r: { source: string; stored: StoredImage; frames: FramesInfo; defaultName: string },
): PasteImageSettings {
	const nameEdited = !!s.name && s.name !== s.defaultName;
	const next: PasteImageSettings = {
		...s,
		source: r.source,
		processedSource: r.source,
		image: r.stored.path,
		hash: r.stored.hash,
		format: r.stored.format,
		frameCount: r.frames.count,
		display: s.display ?? "still",
		name: nameEdited ? s.name : r.defaultName,
		defaultName: r.defaultName,
	};
	delete next.error;
	delete next.pickedFile;
	return next;
}

/** Settings after a failed setup: the previous image stays, the error is recorded. */
export function applySetupFailure(s: PasteImageSettings, source: string, message: string): PasteImageSettings {
	const next: PasteImageSettings = { ...s, source, processedSource: source, error: message };
	delete next.pickedFile;
	return next;
}

/** True if the key should play its frames. */
export function isAnimated(s: PasteImageSettings): boolean {
	return s.display === "animated" && (s.frameCount ?? 0) > 1;
}

/** File name (without extension) used when pasting. */
export function effectiveName(s: PasteImageSettings): string {
	return sanitizeName(s.name || s.defaultName || "image");
}
