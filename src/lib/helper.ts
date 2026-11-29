import { execFile } from "node:child_process";
import { chmod, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

/** Contents of frames.json written by `deckhelper frames`. */
export type FramesInfo = { count: number; delays: number[]; width: number; height: number };

const TIMEOUT_MS = 15_000;

/** Path of the bundled helper (next to the bundled plugin.js); overridable with DECKHELPER. */
export function helperPath(): string {
	return process.env.DECKHELPER || fileURLToPath(new URL("./deckhelper", import.meta.url));
}

/** Adds the executable bits if missing (`streamdeck pack` does not keep file modes). */
export async function ensureExecutable(file: string): Promise<void> {
	const { mode } = await stat(file);
	if ((mode & 0o100) === 0) await chmod(file, mode | 0o111);
}

let checked: Promise<void> | null = null;

async function runHelper(args: string[]): Promise<string> {
	const file = helperPath();
	checked ??= ensureExecutable(file).catch(() => {
		checked = null;
	});
	await checked;
	return new Promise((resolve, reject) => {
		execFile(file, args, { timeout: TIMEOUT_MS }, (err, stdout, stderr) => {
			if (err) reject(new Error(stderr.trim() || err.message));
			else resolve(stdout);
		});
	});
}

/** Renders the image's frames into outDir (see `deckhelper frames`). */
export async function runFrames(image: string, outDir: string): Promise<FramesInfo> {
	return JSON.parse(await runHelper(["frames", image, outDir])) as FramesInfo;
}

/** Puts the image on the clipboard and (unless disabled) presses ⌘V. */
export async function runPaste(image: string, opts: { keystroke?: boolean } = {}): Promise<void> {
	await runHelper(["paste", image, ...(opts.keystroke === false ? ["--no-keystroke"] : [])]);
}
