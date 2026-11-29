import { describe, expect, it } from "vitest";

import { extensionFor, sniffFormat } from "../src/lib/format";

const bytes = (...b: number[]) => new Uint8Array(b);
const ascii = (s: string) => new TextEncoder().encode(s);

describe("sniffFormat", () => {
	it("detects GIF89a and GIF87a", () => {
		expect(sniffFormat(ascii("GIF89a....."))).toBe("gif");
		expect(sniffFormat(ascii("GIF87a....."))).toBe("gif");
	});
	it("detects PNG by its 8-byte signature", () => {
		expect(sniffFormat(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0))).toBe("png");
	});
	it("detects JPEG by FF D8 FF", () => {
		expect(sniffFormat(bytes(0xff, 0xd8, 0xff, 0xe0, 0))).toBe("jpeg");
	});
	it("rejects HTML", () => {
		expect(sniffFormat(ascii("<!doctype html><html>"))).toBeNull();
	});
	it("rejects WebP", () => {
		expect(sniffFormat(ascii("RIFF\x10\x00\x00\x00WEBPVP8 "))).toBeNull();
	});
	it("rejects empty input", () => {
		expect(sniffFormat(new Uint8Array())).toBeNull();
	});
});

describe("extensionFor", () => {
	it("maps jpeg to jpg", () => {
		expect(extensionFor("jpeg")).toBe("jpg");
		expect(extensionFor("gif")).toBe("gif");
		expect(extensionFor("png")).toBe("png");
	});
});
