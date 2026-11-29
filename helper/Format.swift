import Foundation

/// Image formats the plugin accepts, detected from magic bytes.
enum ImageFormat: String {
    case gif, png, jpeg

    /// Pasteboard data type for the raw image bytes.
    var pasteboardType: String {
        switch self {
        case .gif: return "com.compuserve.gif"
        case .png: return "public.png"
        case .jpeg: return "public.jpeg"
        }
    }

    static func sniff(_ data: Data) -> ImageFormat? {
        let b = [UInt8](data.prefix(8))
        if b.starts(with: Array("GIF87a".utf8)) || b.starts(with: Array("GIF89a".utf8)) { return .gif }
        if b.starts(with: [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]) { return .png }
        if b.starts(with: [0xFF, 0xD8, 0xFF]) { return .jpeg }
        return nil
    }
}

/// An error with an exit code and a message for stderr.
struct HelperError: Error {
    let code: Int32
    let message: String
}

let notAnImage = "Not a GIF, PNG or JPEG"

/// Reads a file and checks that it is a supported image.
func readImage(_ path: String) throws -> (Data, ImageFormat) {
    guard let data = FileManager.default.contents(atPath: path) else {
        throw HelperError(code: 2, message: "File not found: \(path)")
    }
    guard let format = ImageFormat.sniff(data) else { throw HelperError(code: 2, message: notAnImage) }
    return (data, format)
}
