import {
	type DidReceiveSettingsEvent,
	type KeyDownEvent,
	type PropertyInspectorDidAppearEvent,
	SingletonAction,
	type WillAppearEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";
import type { JsonValue } from "@elgato/utils";

import { Flipbook } from "../lib/flipbook";
import {
	applySetupFailure,
	applySetupSuccess,
	effectiveName,
	isAnimated,
	type PasteImageSettings,
	pendingSource,
} from "../lib/settings";
import { setupImage } from "../lib/setup";
import { type loadSource, SourceError } from "../lib/source";
import type { ImageStore } from "../lib/store";

/** The parts of a Stream Deck key action this action uses. */
export type KeyLike = {
	readonly id: string;
	setImage(image?: string): Promise<void>;
	setSettings(settings: PasteImageSettings): Promise<void>;
	showAlert(): Promise<void>;
	showOk(): Promise<void>;
};

/** Everything with side effects, injected so the action can be tested. */
export type PasteImageDeps = {
	load: (source: string) => ReturnType<typeof loadSource>;
	store: Pick<ImageStore, "put" | "framesInfo" | "framePaths" | "locate" | "has" | "namedPath">;
	/** Puts the file on the clipboard; with `keystroke`, also presses ⌘V. */
	paste: (file: string, opts: { keystroke: boolean }) => Promise<void>;
	/** Reads a PNG frame and returns it as a data URL. */
	readFrame: (file: string) => Promise<string>;
	/** Sends a message to the settings page, if it is open for this key. */
	sendToPI: (actionId: string, payload: JsonValue) => Promise<void>;
};

export const MISSING_IMAGE = "Stored image missing — set the source again";

/** Pastes a stored image into the focused app; shows it on the key, still or animated. */
export class PasteImage extends SingletonAction<PasteImageSettings> {
	private readonly flipbooks = new Map<string, Flipbook>();
	private readonly setupRuns = new Map<string, number>();
	/** Render generation per key: a render whose generation is outdated after its awaits does nothing. */
	private readonly renders = new Map<string, number>();
	/** Keys currently visible on the device; only these may animate. */
	private readonly visible = new Set<string>();

	constructor(private readonly deps: PasteImageDeps) {
		super();
	}

	override async onWillAppear(ev: WillAppearEvent<PasteImageSettings>): Promise<void> {
		if (ev.action.isKey()) await this.handleAppear(ev.action, ev.payload.settings);
	}

	override onWillDisappear(ev: WillDisappearEvent<PasteImageSettings>): void {
		this.handleDisappear(ev.action);
	}

	override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<PasteImageSettings>): Promise<void> {
		if (ev.action.isKey()) await this.handleSettings(ev.action, ev.payload.settings);
	}

	override async onKeyDown(ev: KeyDownEvent<PasteImageSettings>): Promise<void> {
		await this.handleKeyDown(ev.action, ev.payload.settings);
	}

	override async onPropertyInspectorDidAppear(ev: PropertyInspectorDidAppearEvent<PasteImageSettings>): Promise<void> {
		await this.sendStatus(ev.action.id, await ev.action.getSettings());
	}

	isAnimating(actionId: string): boolean {
		return this.flipbooks.get(actionId)?.running ?? false;
	}

	async handleAppear(key: KeyLike, settings: PasteImageSettings): Promise<void> {
		this.visible.add(key.id);
		if (pendingSource(settings)) await this.handleSettings(key, settings);
		else if (settings.source && (await this.storedImageMissing(settings))) {
			await this.handleSettings(key, settings, { force: true });
		} else await this.render(key, settings);
	}

	handleDisappear(key: Pick<KeyLike, "id">): void {
		this.visible.delete(key.id);
		this.stopAnimation(key.id);
	}

	/**
	 * Applies settings; runs a setup if the source changed (or `force` is set, e.g. to re-create a
	 * missing stored image). Returns the resulting settings, or null if a newer setup superseded it.
	 */
	async handleSettings(
		key: KeyLike,
		settings: PasteImageSettings,
		opts: { force?: boolean } = {},
	): Promise<PasteImageSettings | null> {
		const source = opts.force ? settings.source?.trim() || null : pendingSource(settings);
		if (!source) {
			await this.render(key, settings);
			await this.sendStatus(key.id, settings);
			return settings;
		}

		const run = (this.setupRuns.get(key.id) ?? 0) + 1;
		this.setupRuns.set(key.id, run);
		await this.deps.sendToPI(key.id, { status: "Loading…", animated: false, settings });

		let next: PasteImageSettings;
		let failed = false;
		try {
			const result = await setupImage(source, this.deps);
			next = applySetupSuccess(settings, { source, ...result });
		} catch (err) {
			failed = true;
			const message = err instanceof SourceError ? err.message : `Setup failed: ${(err as Error).message}`;
			next = applySetupFailure(settings, source, message);
		}
		if (this.setupRuns.get(key.id) !== run) return null; // a newer source was entered meanwhile

		await key.setSettings(next);
		if (failed) await key.showAlert();
		await this.render(key, next);
		await this.sendStatus(key.id, next);
		return failed ? null : next;
	}

	async handleKeyDown(key: KeyLike, settings: PasteImageSettings): Promise<void> {
		if (!settings.hash || !settings.format) {
			await key.showAlert();
			return;
		}
		if (await this.storedImageMissing(settings)) {
			// e.g. a profile restored on another Mac: re-create the image from its source, then paste.
			const repaired = settings.source ? await this.handleSettings(key, settings, { force: true }) : null;
			if (!repaired) {
				if (!settings.source) await this.fail(key, settings, MISSING_IMAGE);
				return;
			}
			settings = repaired;
		}
		const img = this.deps.store.locate(settings.hash!, settings.format!);
		const copyOnly = settings.onPress === "copy";
		try {
			await this.deps.paste(await this.deps.store.namedPath(img, effectiveName(settings)), { keystroke: !copyOnly });
			if (copyOnly) await key.showOk(); // nothing else shows that the copy happened
		} catch (err) {
			await this.fail(key, settings, (err as Error).message || "Paste failed");
		}
	}

	private async fail(key: KeyLike, settings: PasteImageSettings, error: string): Promise<void> {
		const next = { ...settings, error };
		await key.setSettings(next);
		await key.showAlert();
		await this.sendStatus(key.id, next);
	}

	private async storedImageMissing(settings: PasteImageSettings): Promise<boolean> {
		if (!settings.hash || !settings.format) return false;
		return !(await this.deps.store.has(this.deps.store.locate(settings.hash, settings.format)));
	}

	private stopAnimation(actionId: string): void {
		this.renders.set(actionId, (this.renders.get(actionId) ?? 0) + 1);
		this.flipbooks.get(actionId)?.stop();
		this.flipbooks.delete(actionId);
	}

	private async render(key: KeyLike, settings: PasteImageSettings): Promise<void> {
		this.stopAnimation(key.id);
		const generation = this.renders.get(key.id);
		const current = () => this.renders.get(key.id) === generation;

		if (!settings.hash || !settings.format) {
			await key.setImage(undefined);
			return;
		}
		const img = this.deps.store.locate(settings.hash, settings.format);
		if (!(await this.deps.store.has(img))) {
			if (current()) await key.setImage(undefined);
			return;
		}
		const paths = await this.deps.store.framePaths(img);
		if (isAnimated(settings)) {
			const [frames, info] = await Promise.all([
				Promise.all(paths.map((p) => this.deps.readFrame(p))),
				this.deps.store.framesInfo(img),
			]);
			if (!current() || !this.visible.has(key.id)) return;
			const flipbook = new Flipbook(frames, info.delays, (frame) => key.setImage(frame));
			this.flipbooks.set(key.id, flipbook);
			flipbook.start();
		} else {
			const frame = await this.deps.readFrame(paths[0]);
			if (current()) await key.setImage(frame);
		}
	}

	private async sendStatus(actionId: string, settings: PasteImageSettings): Promise<void> {
		const count = settings.frameCount ?? 0;
		let status = "No image yet — paste a link or choose a file.";
		if (settings.error) status = settings.error;
		else if (settings.hash && settings.format) {
			status = `Saved (${settings.format.toUpperCase()}, ${count} frame${count === 1 ? "" : "s"})`;
		}
		let preview: string | undefined;
		if (settings.hash && settings.format) {
			const img = this.deps.store.locate(settings.hash, settings.format);
			if (await this.deps.store.has(img))
				preview = await this.deps.readFrame((await this.deps.store.framePaths(img))[0]);
		}
		await this.deps.sendToPI(actionId, { status, preview, animated: count > 1, settings });
	}
}
