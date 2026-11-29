import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Flipbook, frameIndexAt, MAX_FPS, tickIntervalMs } from "../src/lib/flipbook";

describe("frameIndexAt", () => {
	const delays = [100, 200, 300];
	it.each([
		[0, 0],
		[99, 0],
		[100, 1],
		[299, 1],
		[300, 2],
		[600, 0],
		[650, 0],
	])("at %i ms shows frame %i", (elapsed, frame) => {
		expect(frameIndexAt(elapsed, delays)).toBe(frame);
	});

	it("handles zero delays without throwing", () => {
		for (const t of [0, 1, 5, 1000]) expect([0, 1]).toContain(frameIndexAt(t, [0, 0]));
	});
});

describe("tickIntervalMs", () => {
	it("caps at 12 fps", () => {
		expect(MAX_FPS).toBe(12);
		expect(tickIntervalMs([50, 50])).toBe(84);
	});
	it("uses the shortest delay when slower than the cap", () => {
		expect(tickIntervalMs([100, 200])).toBe(100);
	});
});

describe("Flipbook", () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	const frames = ["f0", "f1", "f2", "f3"];

	it("shows at most 12 frames per second plus the first, following elapsed time", () => {
		const shown: string[] = [];
		const fb = new Flipbook(frames, [50, 50, 50, 50], (f) => void shown.push(f));
		fb.start();
		vi.advanceTimersByTime(1000);
		expect(shown.length).toBeLessThanOrEqual(13);
		expect(shown[0]).toBe("f0");
		// at 84 ms, elapsed time says frame 1 (50..100 ms)
		expect(shown[1]).toBe("f1");
		// at 168 ms: frame 3 (150..200 ms) — frame 2 was skipped, not slowed down
		expect(shown[2]).toBe("f3");
		fb.stop();
	});

	it("never shows the same frame twice in a row", () => {
		const shown: string[] = [];
		const fb = new Flipbook(["a", "b"], [1000, 1000], (f) => void shown.push(f));
		fb.start();
		vi.advanceTimersByTime(3000);
		for (let i = 1; i < shown.length; i++) expect(shown[i]).not.toBe(shown[i - 1]);
		fb.stop();
	});

	it("stops showing frames after stop()", () => {
		const show = vi.fn();
		const fb = new Flipbook(frames, [100, 100, 100, 100], show);
		fb.start();
		vi.advanceTimersByTime(250);
		fb.stop();
		const calls = show.mock.calls.length;
		vi.advanceTimersByTime(1000);
		expect(show.mock.calls.length).toBe(calls);
		expect(fb.running).toBe(false);
	});

	it("does not start twice", () => {
		const show = vi.fn();
		const fb = new Flipbook(frames, [100, 100, 100, 100], show);
		fb.start();
		fb.start();
		vi.advanceTimersByTime(1000);
		expect(show.mock.calls.length).toBeLessThanOrEqual(11);
		fb.stop();
	});
});
