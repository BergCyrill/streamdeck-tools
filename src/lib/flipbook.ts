/** Highest frame rate used for animated keys. */
export const MAX_FPS = 12;

/** Index of the frame visible `elapsedMs` after the start, looping over the delays. */
export function frameIndexAt(elapsedMs: number, delays: number[]): number {
	const safe = delays.map((d) => Math.max(d, 1));
	const total = safe.reduce((a, b) => a + b, 0);
	let t = ((elapsedMs % total) + total) % total;
	for (let i = 0; i < safe.length; i++) {
		if (t < safe[i]) return i;
		t -= safe[i];
	}
	return 0;
}

/** Timer interval: the shortest frame delay, but never faster than MAX_FPS. */
export function tickIntervalMs(delays: number[]): number {
	return Math.max(Math.ceil(1000 / MAX_FPS), Math.min(...delays));
}

type Clock = {
	now(): number;
	setInterval(fn: () => void, ms: number): ReturnType<typeof setInterval>;
	clearInterval(id: ReturnType<typeof setInterval>): void;
};

const systemClock: Clock = {
	now: () => Date.now(),
	setInterval: (fn, ms) => setInterval(fn, ms),
	clearInterval: (id) => clearInterval(id),
};

/** Plays frames by calling `show` with the frame for the current time; skips frames to keep real speed. */
export class Flipbook {
	private timer: ReturnType<typeof setInterval> | null = null;
	private startedAt = 0;
	private current = -1;

	constructor(
		private readonly frames: string[],
		private readonly delays: number[],
		private readonly show: (image: string) => Promise<void> | void,
		private readonly clock: Clock = systemClock,
	) {}

	get running(): boolean {
		return this.timer !== null;
	}

	start(): void {
		if (this.timer) return;
		this.startedAt = this.clock.now();
		this.current = -1;
		this.tick();
		this.timer = this.clock.setInterval(() => this.tick(), tickIntervalMs(this.delays));
	}

	stop(): void {
		if (this.timer) this.clock.clearInterval(this.timer);
		this.timer = null;
	}

	private tick(): void {
		const index = frameIndexAt(this.clock.now() - this.startedAt, this.delays);
		if (index === this.current) return;
		this.current = index;
		void Promise.resolve(this.show(this.frames[index])).catch(() => {});
	}
}
