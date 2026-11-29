import AppKit
import CoreGraphics
import Foundation

/// `deckhelper paste <image> [--no-keystroke]`: puts the image on the clipboard the way
/// Finder's Copy does (file URL) plus its raw data, then presses ⌘V in the focused app.
func pasteCommand(_ args: [String]) throws {
    let keystroke = !args.contains("--no-keystroke")
    let rest = args.filter { $0 != "--no-keystroke" }
    guard rest.count == 1 else { throw HelperError(code: 64, message: "usage: deckhelper paste <image> [--no-keystroke]") }
    let path = (rest[0] as NSString).standardizingPath
    let (data, format) = try readImage(path)

    let item = NSPasteboardItem()
    item.setString(URL(fileURLWithPath: path).absoluteString, forType: .fileURL)
    item.setData(data, forType: NSPasteboard.PasteboardType(format.pasteboardType))
    let pasteboard = NSPasteboard.general
    pasteboard.clearContents()
    guard pasteboard.writeObjects([item]) else { throw HelperError(code: 1, message: "Cannot write to the clipboard") }

    if keystroke { try pressCommandV() }
}

/// Posts ⌘V (virtual key 9 = "V" on ANSI/ISO layouts). Fails with a readable message when macOS
/// does not allow posting key events (Accessibility permission), instead of silently doing nothing.
func pressCommandV() throws {
    if !CGPreflightPostEventAccess() {
        _ = CGRequestPostEventAccess() // shows the system prompt once
        throw HelperError(code: 3, message: "Accessibility permission needed: allow Elgato Stream Deck in System Settings → Privacy & Security → Accessibility. The image is on the clipboard; press ⌘V to paste it.")
    }
    let source = CGEventSource(stateID: .combinedSessionState)
    guard let down = CGEvent(keyboardEventSource: source, virtualKey: 9, keyDown: true),
          let up = CGEvent(keyboardEventSource: source, virtualKey: 9, keyDown: false) else {
        throw HelperError(code: 1, message: "Cannot create the ⌘V key event")
    }
    down.flags = .maskCommand
    up.flags = .maskCommand
    down.post(tap: .cghidEventTap)
    up.post(tap: .cghidEventTap)
    // WindowServer checks the poster's permission by process ID after receiving the events. If we exit
    // right away, that check finds no process and the keystroke is silently dropped (clipboard only).
    usleep(300_000)
}
