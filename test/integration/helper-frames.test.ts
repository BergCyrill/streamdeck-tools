import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { fixture, HELPER, isMac, run, tempDir } from "./util";

function pngSize(file: string): { width: number; height: number } {
	const b = readFileSync(file);
	return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

describe.skipIf(!isMac)("deckhelper frames", () => {
	it("renders every GIF frame as a 144x144 PNG with its delay", async () => {
		const out = tempDir();
		const r = await run(HELPER, ["frames", fixture("anim.gif"), out]);
		expect(r.code).toBe(0);
		const info = JSON.parse(readFileSync(path.join(out, "frames.json"), "utf8"));
		expect(info).toEqual({ count: 3, delays: [100, 200, 300], width: 40, height: 30 });
		expect(JSON.parse(r.stdout)).toEqual(info);
		for (const f of ["0000.png", "0001.png", "0002.png"]) {
			expect(pngSize(path.join(out, f))).toEqual({ width: 144, height: 144 });
		}
		expect(existsSync(path.join(out, "0003.png"))).toBe(false);
	});

	it("normalizes delays of 10 ms or less to 100 ms", async () => {
		const out = tempDir();
		await run(HELPER, ["frames", fixture("zero-delay.gif"), out]);
		expect(JSON.parse(readFileSync(path.join(out, "frames.json"), "utf8")).delays).toEqual([100, 100]);
	});

	it.each(["single.gif", "still.png", "photo.jpg"])("renders %s as a single frame", async (name) => {
		const out = tempDir();
		const r = await run(HELPER, ["frames", fixture(name), out]);
		expect(r.code).toBe(0);
		expect(JSON.parse(readFileSync(path.join(out, "frames.json"), "utf8")).count).toBe(1);
		expect(pngSize(path.join(out, "0000.png"))).toEqual({ width: 144, height: 144 });
	});

	it("fails with exit code 2 for files that are not images", async () => {
		const r = await run(HELPER, ["frames", fixture("page.html"), tempDir()]);
		expect(r.code).toBe(2);
		expect(r.stderr).toContain("Not a GIF, PNG or JPEG");
	});

	it("prints usage and exits 64 without arguments", async () => {
		const r = await run(HELPER, []);
		expect(r.code).toBe(64);
	});
});
