// deckhelper: native helper for the Deck Tools plugin.
//   deckhelper frames <image> <outdir> [--size 144]
//   deckhelper paste <image> [--no-keystroke]
import Foundation

let usage = "usage: deckhelper frames <image> <outdir> [--size N] | deckhelper paste <image> [--no-keystroke]"

func fail(_ code: Int32, _ message: String) -> Never {
    FileHandle.standardError.write((message + "\n").data(using: .utf8)!)
    exit(code)
}

let args = Array(CommandLine.arguments.dropFirst())
do {
    switch args.first {
    case "frames": try framesCommand(Array(args.dropFirst()))
    case "paste": try pasteCommand(Array(args.dropFirst()))
    default: fail(64, usage)
    }
} catch let e as HelperError {
    fail(e.code, e.message)
} catch {
    fail(1, "\(error)")
}
