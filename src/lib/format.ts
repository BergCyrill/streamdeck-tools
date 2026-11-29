/** Image formats the plugin accepts. */
export type ImageFormat = "gif" | "png" | "jpeg";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(bytes: Uint8Array, prefix: number[]): boolean {
	return bytes.length >= prefix.length && prefix.every((b, i) => bytes[i] === b);
}

/** Detects the image format from the file's magic bytes; `null` if it is not a GIF, PNG or JPEG. */
export function sniffFormat(bytes: Uint8Array): ImageFormat | null {
	const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
	if (startsWith(bytes, ascii("GIF87a")) || startsWith(bytes, ascii("GIF89a"))) return "gif";
	if (startsWith(bytes, PNG_SIGNATURE)) return "png";
	if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
	return null;
}

/** File extension used when storing an image of the given format. */
export function extensionFor(format: ImageFormat): "gif" | "png" | "jpg" {
	return format === "jpeg" ? "jpg" : format;
}
