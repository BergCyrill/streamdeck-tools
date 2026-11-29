import { execFile } from "node:child_process";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const HELPER = fileURLToPath(
	new URL("../../io.github.bergcyrill.streamdeck-tools.sdPlugin/bin/deckhelper", import.meta.url),
);
export const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
export const tempDir = () => mkdtempSync(path.join(os.tmpdir(), "deckhelper-test-"));
export const isMac = process.platform === "darwin";

export type Run = { code: number; stdout: string; stderr: string };

export function run(cmd: string, args: string[]): Promise<Run> {
	return new Promise((resolve) => {
		execFile(cmd, args, (err, stdout, stderr) => {
			const code = err ? ((err as { code?: number }).code ?? 1) : 0;
			resolve({ code: typeof code === "number" ? code : 1, stdout, stderr });
		});
	});
}
