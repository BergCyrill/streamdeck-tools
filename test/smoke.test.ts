import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const manifest = JSON.parse(
	readFileSync(new URL("../io.github.bergcyrill.streamdeck-tools.sdPlugin/manifest.json", import.meta.url), "utf8"),
);

describe("manifest", () => {
	it("manifest action UUID matches the plugin UUID prefix", () => {
		expect(manifest.Actions[0].UUID).toBe(manifest.UUID + ".paste-image");
	});
});
