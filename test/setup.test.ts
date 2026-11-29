import { describe, expect, it, vi } from "vitest";

import { setupImage } from "../src/lib/setup";
import { SourceError } from "../src/lib/source";
import type { ImageStore } from "../src/lib/store";

const img = { hash: "h", format: "gif" as const, path: "/s/h.gif", framesDir: "/s/h.frames" };
const info = { count: 2, delays: [100, 100], width: 1, height: 1 };

function fakeStore() {
	return { put: vi.fn(async () => img), framesInfo: vi.fn(async () => info) } as unknown as ImageStore;
}

describe("setupImage", () => {
	it("loads, stores and reads frame info", async () => {
		const bytes = new Uint8Array([1]);
		const load = vi.fn(async () => ({ bytes, format: "gif" as const, defaultName: "fish" }));
		const store = fakeStore();
		const r = await setupImage("src", { load, store });
		expect(load).toHaveBeenCalledWith("src");
		expect(store.put).toHaveBeenCalledWith(bytes, "gif");
		expect(r).toEqual({ stored: img, frames: info, defaultName: "fish" });
	});

	it("forwards source errors unchanged", async () => {
		const err = new SourceError("Not a GIF, PNG or JPEG");
		const load = vi.fn(async () => {
			throw err;
		});
		await expect(setupImage("src", { load, store: fakeStore() })).rejects.toBe(err);
	});
});
