import { createHash } from "node:crypto";
import { access, link, mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { extensionFor, type ImageFormat } from "./format";
import { type FramesInfo, runFrames } from "./helper";
import { sanitizeName } from "./naming";

/** An image kept in the store. */
export type StoredImage = { hash: string; path: string; format: ImageFormat; framesDir: string };

/** Default store location under the user's Application Support folder. */
export function defaultStoreRoot(home = os.homedir()): string {
	return path.join(home, "Library", "Application Support", "io.github.bergcyrill.streamdeck-tools", "images");
}

const exists = (p: string) =>
	access(p).then(
		() => true,
		() => false,
	);

/** Content-addressed image store: <hash>.<ext>, <hash>.frames/, named/<hash>/<name>.<ext>. Never deletes. */
export class ImageStore {
	constructor(
		readonly root: string,
		private readonly helper: { runFrames: typeof runFrames } = { runFrames },
	) {}

	/** Stores the bytes (once per content) and renders their frames (once). */
	async put(bytes: Uint8Array, format: ImageFormat): Promise<StoredImage> {
		const hash = createHash("sha256").update(bytes).digest("hex");
		const img = this.locate(hash, format);
		await mkdir(this.root, { recursive: true });
		if (!(await exists(img.path))) await writeFile(img.path, bytes);
		if (!(await exists(path.join(img.framesDir, "frames.json")))) {
			await this.helper.runFrames(img.path, img.framesDir);
		}
		return img;
	}

	/** Where an image with this hash and format lives (it may not exist). */
	locate(hash: string, format: ImageFormat): StoredImage {
		return {
			hash,
			format,
			path: path.join(this.root, `${hash}.${extensionFor(format)}`),
			framesDir: path.join(this.root, `${hash}.frames`),
		};
	}

	/** True if the stored file is still there. */
	has(img: StoredImage): Promise<boolean> {
		return exists(img.path);
	}

	/** A hard link to the image under a readable name, for pasting. */
	async namedPath(img: StoredImage, name: string): Promise<string> {
		const dir = path.join(this.root, "named", img.hash);
		const target = path.join(dir, `${sanitizeName(name)}.${extensionFor(img.format)}`);
		await mkdir(dir, { recursive: true });
		try {
			await link(img.path, target);
		} catch (err) {
			if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
		}
		return target;
	}

	async framesInfo(img: StoredImage): Promise<FramesInfo> {
		return JSON.parse(await readFile(path.join(img.framesDir, "frames.json"), "utf8")) as FramesInfo;
	}

	async framePaths(img: StoredImage): Promise<string[]> {
		const { count } = await this.framesInfo(img);
		return Array.from({ length: count }, (_, i) => path.join(img.framesDir, `${String(i).padStart(4, "0")}.png`));
	}
}
