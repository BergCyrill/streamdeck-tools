# streamdeck-tools

**Deck Tools** — custom actions for the Elgato Stream Deck (macOS, Apple Silicon).

| Action | What it does |
|---|---|
| Paste Image | Pastes a stored GIF, PNG or JPEG (from a Giphy link, any image URL or a local file) into the focused app. |

## Install

Requirements: a Mac with Apple Silicon, macOS 13 or later, Stream Deck app 7.1 or later.

1. Download `io.github.bergcyrill.streamdeck-tools.streamDeckPlugin` from the
   [latest release](https://github.com/BergCyrill/streamdeck-tools/releases).
2. Double-click it; the Stream Deck app installs the plugin.

The plugin is not notarized (no paid Apple Developer account), but macOS does not block it: the Stream Deck app
unpacks it without the "downloaded from the internet" marker (checked with a Safari download of `v0.1.0-rc.1`).

To paste, the plugin presses ⌘V for you, which needs **Accessibility** permission for the Stream Deck app
(System Settings → Privacy & Security → Accessibility). Many setups already have it, because Stream Deck's own
hotkey actions need it too. Without it, macOS asks once on the first paste; until it is allowed, the image is only
put on the clipboard, the key shows an alert and you can paste with ⌘V yourself.

## Using Paste Image

1. Drag **Deck Tools → Paste Image** onto a key.
2. In the key settings, paste a link into **Image link** or pick a file with **…or file**:
   - Giphy links of any form (`giphy.com/gifs/…`, `gph.is/…`, `media.giphy.com/…`, `i.giphy.com/…`),
   - any direct GIF, PNG or JPEG URL,
   - a local GIF, PNG or JPEG file.

   The plugin keeps its own copy under
   `~/Library/Application Support/io.github.bergcyrill.streamdeck-tools/images/`, so the key keeps working when
   the original disappears.
3. **Name** is the file name the paste shows up with (e.g. in Slack). It is filled in from the link or file name
   and can be changed.
4. For animated GIFs, **Display** switches the key between **Still** (default, no CPU cost) and **Animated**
   (played at up to 12 frames per second while the key is visible).
5. Press the key with a text field focused: the image is pasted as if copied in Finder and pasted with ⌘V.
   With **On press → Copy only**, the key only puts the image on the clipboard (the key shows a checkmark) and you
   paste it yourself.

Do not set a custom image on Paste Image keys in the Stream Deck app: a custom image always wins over the image
the plugin shows.

## Getting started

Prerequisites: [Nix](https://nixos.org) with flakes, [direnv](https://direnv.net), the Xcode Command Line Tools
(for the Swift helper) and the Stream Deck app 7.1+.

```sh
direnv allow        # or: nix develop
task install        # npm dependencies
pre-commit install --install-hooks
pre-commit install --hook-type pre-push
```

Common tasks:

```sh
task test      # Vitest suite (builds the Swift helper first)
task lint      # eslint, prettier, tsc, manifest validation, swift typecheck
task run       # build, link into the Stream Deck app and restart the plugin
task package   # build dist/io.github.bergcyrill.streamdeck-tools.streamDeckPlugin
```

## Project layout

```text
src/plugin.ts                 plugin entry: registers actions, connects
src/actions/                  one file per Stream Deck action
src/lib/                      pure, unit-tested logic
helper/                       deckhelper (Swift): image frames, clipboard + ⌘V
scripts/                      icon and test-fixture generators (Swift)
io.github.bergcyrill.streamdeck-tools.sdPlugin/
  manifest.json, imgs/, ui/   plugin bundle; bin/ is build output
test/                         Vitest unit tests; test/integration/ runs the real helper
docs/superpowers/             design and implementation plan
```
