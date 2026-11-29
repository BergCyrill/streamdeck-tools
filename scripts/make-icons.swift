// Draws the plugin's icons with CoreGraphics only (no SF Symbols or emoji,
// because the plugin is shared publicly). Run: task icons
import AppKit

let root = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "io.github.bergcyrill.streamdeck-tools.sdPlugin"

func png(_ path: String, _ px: Int, _ draw: (CGContext, CGFloat) -> Void) {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8, samplesPerPixel: 4,
                               hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    draw(NSGraphicsContext.current!.cgContext, CGFloat(px))
    NSGraphicsContext.restoreGraphicsState()
    let url = URL(fileURLWithPath: root + "/" + path)
    try! FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try! rep.representation(using: .png, properties: [:])!.write(to: url)
}

// A "picture" glyph: rounded frame, sun and mountain, scaled into rect.
func glyph(_ c: CGContext, _ r: CGRect, _ color: CGColor) {
    let lw = r.width * 0.08
    c.setStrokeColor(color); c.setFillColor(color); c.setLineWidth(lw); c.setLineJoin(.round)
    let frame = r.insetBy(dx: lw / 2, dy: lw / 2)
    c.addPath(CGPath(roundedRect: frame, cornerWidth: r.width * 0.15, cornerHeight: r.width * 0.15, transform: nil))
    c.strokePath()
    let s = r.width * 0.12
    c.fillEllipse(in: CGRect(x: r.minX + r.width * 0.62, y: r.minY + r.height * 0.58, width: s * 1.6, height: s * 1.6))
    c.move(to: CGPoint(x: r.minX + r.width * 0.15, y: r.minY + r.height * 0.2))
    c.addLine(to: CGPoint(x: r.minX + r.width * 0.42, y: r.minY + r.height * 0.55))
    c.addLine(to: CGPoint(x: r.minX + r.width * 0.6, y: r.minY + r.height * 0.35))
    c.addLine(to: CGPoint(x: r.minX + r.width * 0.72, y: r.minY + r.height * 0.45))
    c.addLine(to: CGPoint(x: r.minX + r.width * 0.85, y: r.minY + r.height * 0.2))
    c.closePath(); c.fillPath()
}

let white = CGColor(gray: 1, alpha: 1)

// Monochrome glyph on transparent (category + action list icons).
for (path, px) in [("imgs/plugin/category-icon.png", 28), ("imgs/plugin/category-icon@2x.png", 56),
                   ("imgs/actions/paste-image/icon.png", 20), ("imgs/actions/paste-image/icon@2x.png", 40)] {
    png(path, px) { c, s in glyph(c, CGRect(x: 0, y: 0, width: s, height: s).insetBy(dx: s * 0.06, dy: s * 0.06), white) }
}

// Key and marketplace: dark tile, glyph, "GIF" label.
func tile(_ c: CGContext, _ s: CGFloat) {
    c.setFillColor(CGColor(red: 0.11, green: 0.11, blue: 0.13, alpha: 1)); c.fill(CGRect(x: 0, y: 0, width: s, height: s))
    glyph(c, CGRect(x: s * 0.22, y: s * 0.34, width: s * 0.56, height: s * 0.56), white)
    let font = NSFont.systemFont(ofSize: s * 0.2, weight: .heavy)
    let str = NSAttributedString(string: "GIF", attributes: [.font: font, .foregroundColor: NSColor.white])
    let b = str.size()
    str.draw(at: NSPoint(x: (s - b.width) / 2, y: s * 0.08))
}
for (path, px) in [("imgs/actions/paste-image/key.png", 72), ("imgs/actions/paste-image/key@2x.png", 144),
                   ("imgs/plugin/marketplace.png", 288), ("imgs/plugin/marketplace@2x.png", 576)] {
    png(path, px, tile)
}
print("icons written to \(root)/imgs")
