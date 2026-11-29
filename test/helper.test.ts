import { chmodSync, mkdtempSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { ensureExecutable } from "../src/lib/helper";

describe("ensureExecutable", () => {
	it("restores the executable bit that `streamdeck pack` drops", async () => {
		const file = path.join(mkdtempSync(path.join(os.tmpdir(), "exec-")), "deckhelper");
		writeFileSync(file, "#!/bin/sh\n");
		chmodSync(file, 0o644);
		await ensureExecutable(file);
		expect(statSync(file).mode & 0o111).toBe(0o111);
	});

	it("leaves an executable file unchanged", async () => {
		const file = path.join(mkdtempSync(path.join(os.tmpdir(), "exec-")), "deckhelper");
		writeFileSync(file, "#!/bin/sh\n");
		chmodSync(file, 0o750);
		await ensureExecutable(file);
		expect(statSync(file).mode & 0o777).toBe(0o750);
	});
});
