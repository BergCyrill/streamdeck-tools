// Generates the image fixtures used by the integration tests. Run: task fixtures
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let dir = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "test/fixtures"

func solid(_ w: Int, _ h: Int, _ r: CGFloat, _ g: CGFloat, _ b: CGFloat) -> CGImage {
    let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.setFillColor(CGColor(red: r, green: g, blue: b, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
    return ctx.makeImage()!
}

func write(_ name: String, _ type: UTType, _ frames: [(CGImage, Double?)]) {
    let url = URL(fileURLWithPath: dir).appendingPathComponent(name) as CFURL
    let dest = CGImageDestinationCreateWithURL(url, type.identifier as CFString, frames.count, nil)!
    if type == .gif {
        CGImageDestinationSetProperties(dest, [kCGImagePropertyGIFDictionary: [kCGImagePropertyGIFLoopCount: 0]] as CFDictionary)
    }
    for (img, delay) in frames {
        let props: [CFString: Any] = delay.map {
            [kCGImagePropertyGIFDictionary: [kCGImagePropertyGIFDelayTime: $0, kCGImagePropertyGIFUnclampedDelayTime: $0]]
        } ?? [:]
        CGImageDestinationAddImage(dest, img, props as CFDictionary)
    }
    precondition(CGImageDestinationFinalize(dest), "failed to write \(name)")
}

try! FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
write("anim.gif", .gif, [(solid(40, 30, 1, 0, 0), 0.1), (solid(40, 30, 0, 1, 0), 0.2), (solid(40, 30, 0, 0, 1), 0.3)])
write("single.gif", .gif, [(solid(40, 30, 1, 1, 0), 0.1)])
write("zero-delay.gif", .gif, [(solid(20, 20, 1, 0, 0), 0), (solid(20, 20, 0, 0, 1), 0)])
write("still.png", .png, [(solid(50, 50, 0, 1, 1), nil)])
write("photo.jpg", .jpeg, [(solid(60, 40, 1, 0, 1), nil)])
print("fixtures written to \(dir)")
