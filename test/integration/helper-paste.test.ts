import { statSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { fixture, HELPER, isMac, run } from "./util";

// Note: these tests overwrite the system clipboard, so they only run with CLIPBOARD_TESTS=1
// (`task test` sets it; the pre-commit hook does not).
// `clipboard info` lists every type with its byte size; macOS adds converted types on demand,
// so we check that the original type carries exactly the file's bytes.
const size = (name: string) => statSync(fixture(name)).size;

async function clipboardInfo(): Promise<string> {
	return (await run("osascript", ["-e", "clipboard info"])).stdout;
}

describe.skipIf(!isMac || process.env.CLIPBOARD_TESTS !== "1")("deckhelper paste --no-keystroke", () => {
	it("puts a GIF on the clipboard as file and GIF data", async () => {
		expect((await run(HELPER, ["paste", fixture("anim.gif"), "--no-keystroke"])).code).toBe(0);
		const info = await clipboardInfo();
		expect(info).toContain(`GIF picture, ${size("anim.gif")}`);
		expect(info).toContain("«class furl»");
	});

	it("puts a PNG on the clipboard as PNG data", async () => {
		expect((await run(HELPER, ["paste", fixture("still.png"), "--no-keystroke"])).code).toBe(0);
		expect(await clipboardInfo()).toContain(`«class PNGf», ${size("still.png")}`);
	});

	it("puts a JPEG on the clipboard as JPEG data", async () => {
		expect((await run(HELPER, ["paste", fixture("photo.jpg"), "--no-keystroke"])).code).toBe(0);
		expect(await clipboardInfo()).toContain(`JPEG picture, ${size("photo.jpg")}`);
	});

	it("exits 2 for a missing file", async () => {
		expect((await run(HELPER, ["paste", "/nonexistent/x.gif", "--no-keystroke"])).code).toBe(2);
	});
});
