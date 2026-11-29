import type { FramesInfo } from "./helper";
import type { loadSource } from "./source";
import type { ImageStore, StoredImage } from "./store";

/** Loads a source, stores it and renders its frames. Errors propagate unchanged. */
export async function setupImage(
	source: string,
	deps: { load: (source: string) => ReturnType<typeof loadSource>; store: Pick<ImageStore, "put" | "framesInfo"> },
): Promise<{ stored: StoredImage; frames: FramesInfo; defaultName: string }> {
	const loaded = await deps.load(source);
	const stored = await deps.store.put(loaded.bytes, loaded.format);
	const frames = await deps.store.framesInfo(stored);
	return { stored, frames, defaultName: loaded.defaultName };
}
