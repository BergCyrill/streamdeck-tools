import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

/// `deckhelper frames <image> <outdir> [--size 144]`: renders every frame as a square PNG
/// (aspect-fill, centered, black background) and writes frames.json with the delays in ms.
func framesCommand(_ args: [String]) throws {
    var rest = args
    var size = 144
    if let i = rest.firstIndex(of: "--size"), i + 1 < rest.count, let n = Int(rest[i + 1]), n > 0 {
        size = n
        rest.removeSubrange(i...(i + 1))
    }
    guard rest.count == 2 else { throw HelperError(code: 64, message: "usage: deckhelper frames <image> <outdir> [--size N]") }
    let (data, _) = try readImage(rest[0])
    let outDir = URL(fileURLWithPath: rest[1], isDirectory: true)

    guard let source = CGImageSourceCreateWithData(data as CFData, nil), CGImageSourceGetCount(source) > 0 else {
        throw HelperError(code: 2, message: notAnImage)
    }
    try FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)

    let count = CGImageSourceGetCount(source)
    var delays: [Int] = []
    var width = 0, height = 0
    for i in 0..<count {
        guard let image = CGImageSourceCreateImageAtIndex(source, i, nil) else {
            throw HelperError(code: 2, message: "Cannot decode frame \(i)")
        }
        if i == 0 { width = image.width; height = image.height }
        delays.append(count > 1 ? frameDelayMs(source, i) : 0)
        let name = String(format: "%04d.png", i)
        try writePNG(render(image, size: size), to: outDir.appendingPathComponent(name))
    }

    let info: [String: Any] = ["count": count, "delays": delays, "width": width, "height": height]
    let json = try JSONSerialization.data(withJSONObject: info, options: [.sortedKeys])
    try json.write(to: outDir.appendingPathComponent("frames.json"))
    FileHandle.standardOutput.write(json)
    FileHandle.standardOutput.write("\n".data(using: .utf8)!)
}

/// Frame delay in ms; delays of 10 ms or less are treated as 100 ms, like browsers do.
func frameDelayMs(_ source: CGImageSource, _ index: Int) -> Int {
    let props = CGImageSourceCopyPropertiesAtIndex(source, index, nil) as? [CFString: Any]
    let gif = props?[kCGImagePropertyGIFDictionary] as? [CFString: Any]
    let seconds = (gif?[kCGImagePropertyGIFUnclampedDelayTime] as? Double)
        ?? (gif?[kCGImagePropertyGIFDelayTime] as? Double) ?? 0.1
    let ms = Int((seconds * 1000).rounded())
    return ms <= 10 ? 100 : ms
}

func render(_ image: CGImage, size: Int) -> CGImage {
    let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.setFillColor(CGColor(gray: 0, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: size, height: size))
    let scale = max(Double(size) / Double(image.width), Double(size) / Double(image.height))
    let w = Double(image.width) * scale, h = Double(image.height) * scale
    ctx.interpolationQuality = .high
    ctx.draw(image, in: CGRect(x: (Double(size) - w) / 2, y: (Double(size) - h) / 2, width: w, height: h))
    return ctx.makeImage()!
}

func writePNG(_ image: CGImage, to url: URL) throws {
    guard let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else {
        throw HelperError(code: 1, message: "Cannot write \(url.path)")
    }
    CGImageDestinationAddImage(dest, image, nil)
    guard CGImageDestinationFinalize(dest) else { throw HelperError(code: 1, message: "Cannot write \(url.path)") }
}
