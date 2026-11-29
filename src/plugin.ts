import { readFile } from "node:fs/promises";

import streamDeck, { action } from "@elgato/streamdeck";

import { PasteImage } from "./actions/paste-image";
import { runPaste } from "./lib/helper";
import { loadSource } from "./lib/source";
import { defaultStoreRoot, ImageStore } from "./lib/store";

// Registration lives here (not on the class) because Vitest cannot parse decorators.
@action({ UUID: "io.github.bergcyrill.streamdeck-tools.paste-image" })
class PasteImageAction extends PasteImage {}

streamDeck.actions.registerAction(
	new PasteImageAction({
		load: (source) => loadSource(source),
		store: new ImageStore(defaultStoreRoot()),
		paste: (file, opts) => runPaste(file, opts),
		readFrame: async (file) => `data:image/png;base64,${(await readFile(file)).toString("base64")}`,
		sendToPI: async (actionId, payload) => {
			if (streamDeck.ui.action?.id === actionId) await streamDeck.ui.sendToPropertyInspector(payload);
		},
	}),
);

streamDeck.connect();
