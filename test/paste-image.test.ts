import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type KeyLike, PasteImage, type PasteImageDeps } from "../src/actions/paste-image";
import type { PasteImageSettings } from "../src/lib/settings";
import { SourceError } from "../src/lib/source";
import type { StoredImage } from "../src/lib/store";

const img: StoredImage = { hash: "h1", format: "gif", path: "/s/h1.gif", framesDir: "/s/h1.frames" };
const info = { count: 3, delays: [100, 100, 100], width: 10, height: 10 };

function key(id = "k1"): KeyLike & { setImage: ReturnType<typeof vi.fn> } {
	return {
		id,
		setImage: vi.fn(async () => {}),
		setSettings: vi.fn(async () => {}),
		showAlert: vi.fn(async () => {}),
		showOk: vi.fn(async () => {}),
	};
}

function deps(overrides: Partial<PasteImageDeps> = {}): PasteImageDeps {
	return {
		load: vi.fn(async () => ({ bytes: new Uint8Array([1]), format: "gif" as const, defaultName: "fish" })),
		store: {
			put: vi.fn(async () => img),
			framesInfo: vi.fn(async () => info),
			framePaths: vi.fn(async () => ["/s/h1.frames/0000.png", "/s/h1.frames/0001.png", "/s/h1.frames/0002.png"]),
			locate: vi.fn(() => img),
			has: vi.fn(async () => true),
			namedPath: vi.fn(async (_i: StoredImage, name: string) => `/s/named/h1/${name}.gif`),
		},
		paste: vi.fn(async () => {}),
		readFrame: vi.fn(async (p: string) => `data:${p}`),
		sendToPI: vi.fn(async () => {}),
		...overrides,
	};
}

const configured: PasteImageSettings = {
	source: "src",
	processedSource: "src",
	image: "/s/h1.gif",
	hash: "h1",
	format: "gif",
	frameCount: 3,
	display: "still",
	name: "fish",
	defaultName: "fish",
};

describe("PasteImage setup", () => {
	it("sets up a new source, saves settings and shows frame 0", async () => {
		const d = deps();
		const a = new PasteImage(d);
		const k = key();
		await a.handleSettings(k, { source: "https://giphy.com/gifs/fish-abc" });
		expect(k.setSettings).toHaveBeenCalledWith(
			expect.objectContaining({ hash: "h1", frameCount: 3, display: "still", name: "fish" }),
		);
		expect(k.setImage).toHaveBeenLastCalledWith("data:/s/h1.frames/0000.png");
	});

	it("keeps the previous image and alerts when setup fails", async () => {
		const d = deps({
			load: vi.fn(async () => {
				throw new SourceError("Not a GIF, PNG or JPEG");
			}),
		});
		const k = key();
		await new PasteImage(d).handleSettings(k, { ...configured, source: "https://example.com/page" });
		expect(k.setSettings).toHaveBeenCalledWith(
			expect.objectContaining({
				hash: "h1",
				error: "Not a GIF, PNG or JPEG",
				processedSource: "https://example.com/page",
			}),
		);
		expect(k.showAlert).toHaveBeenCalled();
	});

	it("only applies the latest of overlapping setups", async () => {
		let release!: () => void;
		const slow = new Promise<void>((r) => (release = r));
		const load = vi
			.fn()
			.mockImplementationOnce(async () => {
				await slow;
				return { bytes: new Uint8Array([1]), format: "gif" as const, defaultName: "old" };
			})
			.mockImplementationOnce(async () => ({ bytes: new Uint8Array([2]), format: "gif" as const, defaultName: "new" }));
		const k = key();
		const a = new PasteImage(deps({ load }));
		const first = a.handleSettings(k, { source: "old" });
		await a.handleSettings(k, { source: "new" });
		release();
		await first;
		const saved = vi.mocked(k.setSettings).mock.calls.map((c) => (c[0] as PasteImageSettings).source);
		expect(saved).toEqual(["new"]);
	});
});

describe("PasteImage animation", () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it("animates on appear when display is animated and stops on disappear", async () => {
		const a = new PasteImage(deps());
		const k = key();
		await a.handleAppear(k, { ...configured, display: "animated" });
		expect(a.isAnimating("k1")).toBe(true);
		a.handleDisappear(k);
		expect(a.isAnimating("k1")).toBe(false);
	});

	it("stops animating and shows frame 0 when switched to still", async () => {
		const a = new PasteImage(deps());
		const k = key();
		await a.handleAppear(k, { ...configured, display: "animated" });
		await a.handleSettings(k, { ...configured, display: "still" });
		expect(a.isAnimating("k1")).toBe(false);
		expect(k.setImage).toHaveBeenLastCalledWith("data:/s/h1.frames/0000.png");
	});

	it("animates two keys independently", async () => {
		const a = new PasteImage(deps());
		await a.handleAppear(key("k1"), { ...configured, display: "animated" });
		await a.handleAppear(key("k2"), { ...configured, display: "animated" });
		a.handleDisappear(key("k1"));
		expect(a.isAnimating("k1")).toBe(false);
		expect(a.isAnimating("k2")).toBe(true);
		a.handleDisappear(key("k2"));
	});
});

describe("PasteImage animation races", () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it("does not start an animation for a key that disappeared while frames were loading", async () => {
		let release!: () => void;
		const gate = new Promise<void>((r) => (release = r));
		const d = deps({
			readFrame: vi.fn(async (p: string) => {
				await gate;
				return `data:${p}`;
			}),
		});
		const a = new PasteImage(d);
		const k = key();
		const appearing = a.handleAppear(k, { ...configured, display: "animated" });
		a.handleDisappear(k);
		release();
		await appearing;
		k.setImage.mockClear();
		vi.advanceTimersByTime(2000);
		expect(a.isAnimating("k1")).toBe(false);
		expect(k.setImage).not.toHaveBeenCalled();
	});

	it("leaves no animation running after overlapping renders and a disappear", async () => {
		const a = new PasteImage(deps());
		const k = key();
		await Promise.all([
			a.handleAppear(k, { ...configured, display: "animated" }),
			a.handleSettings(k, { ...configured, display: "animated" }),
		]);
		a.handleDisappear(k);
		k.setImage.mockClear();
		vi.advanceTimersByTime(2000);
		expect(k.setImage).not.toHaveBeenCalled();
	});
});

describe("PasteImage missing stored image", () => {
	it("re-runs setup from the source when the key appears", async () => {
		const d = deps();
		vi.mocked(d.store.has).mockResolvedValueOnce(false);
		const k = key();
		await new PasteImage(d).handleAppear(k, configured);
		expect(d.load).toHaveBeenCalledWith("src");
		expect(k.setSettings).toHaveBeenCalledWith(expect.objectContaining({ hash: "h1", source: "src" }));
	});

	it("re-runs setup and pastes when the key is pressed", async () => {
		const d = deps();
		vi.mocked(d.store.has).mockResolvedValueOnce(false);
		const k = key();
		await new PasteImage(d).handleKeyDown(k, configured);
		expect(d.load).toHaveBeenCalledWith("src");
		expect(d.paste).toHaveBeenCalledWith("/s/named/h1/fish.gif", { keystroke: true });
	});
});

describe("PasteImage key press", () => {
	it("pastes the readable-named copy", async () => {
		const d = deps();
		const k = key();
		await new PasteImage(d).handleKeyDown(k, { ...configured, name: "my fish" });
		expect(d.store.namedPath).toHaveBeenCalledWith(img, "my-fish");
		expect(d.paste).toHaveBeenCalledWith("/s/named/h1/my-fish.gif", { keystroke: true });
		expect(k.showAlert).not.toHaveBeenCalled();
		expect(k.showOk).not.toHaveBeenCalled();
	});

	it("only copies to the clipboard and confirms when set to copy only", async () => {
		const d = deps();
		const k = key();
		await new PasteImage(d).handleKeyDown(k, { ...configured, onPress: "copy" });
		expect(d.paste).toHaveBeenCalledWith("/s/named/h1/fish.gif", { keystroke: false });
		expect(k.showOk).toHaveBeenCalled();
		expect(k.showAlert).not.toHaveBeenCalled();
	});

	it("presses ⌘V when set to paste", async () => {
		const d = deps();
		await new PasteImage(d).handleKeyDown(key(), { ...configured, onPress: "paste" });
		expect(d.paste).toHaveBeenCalledWith("/s/named/h1/fish.gif", { keystroke: true });
	});

	it("alerts without pasting when no image is configured", async () => {
		const d = deps();
		const k = key();
		await new PasteImage(d).handleKeyDown(k, {});
		expect(d.paste).not.toHaveBeenCalled();
		expect(k.showAlert).toHaveBeenCalled();
	});

	it("alerts and records the reason when pasting fails", async () => {
		const reason = "Accessibility permission needed for Stream Deck";
		const d = deps({ paste: vi.fn(async () => Promise.reject(new Error(reason))) });
		const k = key();
		await new PasteImage(d).handleKeyDown(k, configured);
		expect(k.showAlert).toHaveBeenCalled();
		expect(k.setSettings).toHaveBeenCalledWith(expect.objectContaining({ error: reason }));
	});

	it("alerts and records an error when the stored file is missing and there is no source", async () => {
		const d = deps();
		vi.mocked(d.store.has).mockResolvedValue(false);
		const k = key();
		await new PasteImage(d).handleKeyDown(k, { ...configured, source: undefined });
		expect(d.paste).not.toHaveBeenCalled();
		expect(k.showAlert).toHaveBeenCalled();
		expect(k.setSettings).toHaveBeenCalledWith(
			expect.objectContaining({ error: "Stored image missing — set the source again" }),
		);
	});
});
