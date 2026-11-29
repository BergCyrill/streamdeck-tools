import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

import { ImageStore } from "../../src/lib/store";
import { fixture, HELPER, isMac, tempDir } from "./util";

beforeAll(() => {
	process.env.DECKHELPER = HELPER;
});

const gif = () => new Uint8Array(readFileSync(fixture("anim.gif")));
const png = () => new Uint8Array(readFileSync(fixture("still.png")));

describe.skipIf(!isMac)("ImageStore", () => {
	it("stores an image under its sha256 with frames", async () => {
		const root = tempDir();
		const store = new ImageStore(root);
		const img = await store.put(gif(), "gif");
		expect(img.path).toBe(path.join(root, `${img.hash}.gif`));
		expect(img.hash).toMatch(/^[0-9a-f]{64}$/);
		expect(existsSync(path.join(img.framesDir, "frames.json"))).toBe(true);
		expect((await store.framesInfo(img)).count).toBe(3);
		expect(await store.framePaths(img)).toHaveLength(3);
	});

	it("stores the same bytes only once", async () => {
		const store = new ImageStore(tempDir());
		const a = await store.put(gif(), "gif");
		const mtime = statSync(a.path).mtimeMs;
		const b = await store.put(gif(), "gif");
		expect(b).toEqual(a);
		expect(statSync(a.path).mtimeMs).toBe(mtime);
	});

	it("creates a readable hard link under named/<hash>/", async () => {
		const root = tempDir();
		const store = new ImageStore(root);
		const img = await store.put(gif(), "gif");
		const named = await store.namedPath(img, "fish");
		expect(named).toBe(path.join(root, "named", img.hash, "fish.gif"));
		expect(statSync(named).ino).toBe(statSync(img.path).ino);
		expect(await store.namedPath(img, "fish")).toBe(named);
	});

	it("keeps same-named images apart", async () => {
		const store = new ImageStore(tempDir());
		const a = await store.namedPath(await store.put(gif(), "gif"), "fish");
		const b = await store.namedPath(await store.put(png(), "png"), "fish");
		expect(a).not.toBe(b);
		expect(path.basename(b)).toBe("fish.png");
	});

	it("sanitizes names before using them as file names", async () => {
		const store = new ImageStore(tempDir());
		const named = await store.namedPath(await store.put(gif(), "gif"), "../evil/name");
		expect(path.basename(named)).toBe("evil-name.gif");
	});
});
