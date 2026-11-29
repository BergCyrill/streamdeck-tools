# streamdeck-tools: Paste Image action — design

Date: 2026-11-29
Status: approved 2026-11-29

## Intent

Cyrill wants Stream Deck keys that paste a meme (animated GIF, or a still
PNG/JPEG) into whatever app has focus (mostly Slack), configured from a Giphy
link or a local file. The image must be stored locally when the key is set up,
so the key keeps working when the original disappears online.

Today this is done with a workaround: one tiny `.app` per GIF (created by
`~/.local/bin/make-gif-key`) plus a Multi Action per key (Open app → Delay →
⌘V). It works (verified in Slack, animation preserved) but every key needs
manual wiring. The plugin replaces that with a single action and a settings
field.

The plugin is also meant to become the home for future custom actions
("one plugin for all actions"), so its structure should make adding a second
action straightforward. Only the Paste Image action is in scope now.

## Goals

- One action, **Paste Image**: press → the image is pasted into the focused
  app, as if copied in Finder and pasted with ⌘V.
- Sources: a Giphy link (short `gph.is/…`, page `giphy.com/gifs/<slug>-<id>`,
  media `media.giphy.com/media/<id>/…`, `i.giphy.com/<id>.gif`), any direct
  image URL, or a local file.
- Formats: GIF (animated or not), PNG, JPEG. Format is detected from the file
  contents (magic bytes), not the extension or Content-Type.
- The plugin keeps its own copy of every image; keys never depend on the
  source still existing.
- Key shows the image. Per key toggle **Animated / Still** for animated GIFs;
  default **Still**. PNG/JPEG and single-frame GIFs are always still and the
  toggle is hidden for them.
- Animated keys play at the GIF's own speed, capped at **12 fps**, only while
  the key is visible.
- Pasted files have a readable name (Slack shows it as the upload's file
  name). Per key **Name** setting, filled automatically from the source and
  editable.
- Shareable: other people can install the plugin from a GitHub release
  (`.streamDeckPlugin` file) on Apple Silicon Macs.

## Non-goals

- Giphy search or browsing inside the plugin.
- Windows support and Intel Macs.
- Publishing on the Elgato Marketplace (needs Elgato review).
- Apple notarization (no paid Apple Developer account).
- WebP, HEIC, APNG, animated WebP.
- Resolving non-Giphy share pages (Tenor pages, Imgur pages, …). Direct image
  URLs from those sites work like any other URL.
- Automatic cleanup of stored images no longer used by any key.
- Migrating existing `GIF Keys` apps; Cyrill re-creates those keys by hand.

## Anti-goals (failure even if it "works")

- A key that silently stops working because the source vanished or the
  download was a web page instead of an image.
- Pasting a still frame where an animated GIF was intended.
- Noticeable CPU use when nothing is animating, or animations that keep running
  on pages that are not visible.

## Constraints and findings (verified 2026-11-29)

- **Plugins cannot animate a key with a GIF.** Tested with a spike plugin on the
  MK.2: `setImage` with a `data:image/gif;base64,…` URL and with a GIF file path
  both showed only the first frame. This matches the SDK docs ("setImage does
  not support animated image formats, such as GIF").
- **Flip-book animation works.** The spike cycled pre-rendered 144×144 PNG
  frames via `setImage`: 7 keys at 19.6 fps each, smooth, no stutter.
  Cost with the Stream Deck window closed: app ~26 % CPU for 7 keys (≈3.5 % per
  key at ~20 fps), baseline 0–2 %. Plugin process ~3 % CPU. `willDisappear`
  fires when a key leaves the visible page, so animations can stop there.
- A user-set custom key image overrides anything the plugin sets. Keys using
  this action must not have a custom image (document in README).
- Node.js (the plugin runtime) cannot write images to the macOS pasteboard or
  post keystrokes → a native helper is needed.
- Clipboard format that works in Slack (verified with the workaround): one
  pasteboard item with `public.file-url` pointing at the stored file **plus**
  the raw data (`com.compuserve.gif` for GIF). For PNG/JPEG use `public.png` /
  `public.jpeg`.
- The Stream Deck app ships Node 24; SDK docs require Stream Deck ≥ 7.1 for
  Node 24 plugins (installed: 7.6.1). Recommended SDK: `@elgato/streamdeck`
  (SDK version 3), scaffolded with `@elgato/cli` (`streamdeck create`).
- The deck-dimmer agent quits the Stream Deck app on lock; the plugin simply
  stops with it. No special handling needed.
- No paid Apple Developer account: the helper can only be ad-hoc signed, not
  notarized. Gatekeeper only blocks files carrying the quarantine attribute.
  Whether files the Stream Deck app unpacks from a downloaded
  `.streamDeckPlugin` inherit quarantine is **unknown** and must be tested with
  a real browser download from a GitHub release. If they do, the README gets a
  documented workaround (`xattr -dr com.apple.quarantine <plugin dir>`).

## Approaches considered

1. **Flip-book with frames pre-rendered by a Swift helper** — *chosen.*
   On setup, the helper (ImageIO) decodes the image once into 144×144 PNG
   frames + timings; the plugin cycles them with `setImage`. ImageIO handles
   GIF disposal/partial-frame compositing correctly; no npm image libraries;
   the helper is needed anyway for the clipboard. Cost: a few hundred KB to a
   few MB of frames per GIF on disk.
2. **Decode and encode in JavaScript** (e.g. gif decoder + PNG encoder npm
   packages). One language, but two extra dependencies, manual handling of
   frame disposal, slower setup. Rejected.
3. **Plugin sets the GIF directly via `setImage`.** Would be simplest, but the
   spike proved it shows only the first frame. Rejected.

Language: TypeScript with Elgato's official SDK, an exception to the Go
default because there is no official Go SDK. Native helper in Swift.

## Design

### Repository

`~/Documents/Repos/github-com/personal/streamdeck-tools`, GitHub
`BergCyrill/streamdeck-tools`. Set up like deck-dimmer: `flake.nix` dev shell
(Node 24, TypeScript language server, go-task, pre-commit and hook tools),
`.envrc` (`use flake`), `Taskfile.yml` (`test`, `lint`, `run`, plus `build`,
`link`, `package`), `.pre-commit-config.yaml` based on the personal template,
README with Getting started. Tests: Vitest. Lint: ESLint + Prettier.

The Swift helper is compiled with the system `swiftc` (Xcode Command Line
Tools); the flake does not provide Swift.

Distribution: `task package` builds a `.streamDeckPlugin` (via
`streamdeck pack`) containing the arm64 helper; releases are published
manually as GitHub release assets. Install = download + double-click.

Plugin UUID: `io.github.bergcyrill.streamdeck-tools`.
Action UUID: `io.github.bergcyrill.streamdeck-tools.paste-image`.

### Components

- **Plugin (TypeScript)** — action logic, settings, downloads, animation
  scheduling, calling the helper.
- **Property inspector (HTML)** — key settings UI.
- **`deckhelper` (Swift CLI, bundled in the plugin)** with two subcommands:
  - `deckhelper frames <image> <outdir>` — decode any GIF/PNG/JPEG with
    ImageIO, render each frame to a 144×144 PNG (aspect-fill, centered, black
    background), write `NNNN.png` files and `frames.json`
    (`{ "count", "delays": [ms…], "width", "height" }`). PNG/JPEG → 1 frame.
  - `deckhelper paste <image>` — sniff the format, write one pasteboard item
    (`public.file-url` + raw data of the matching type), then post ⌘V via
    CGEvent. `--no-keystroke` skips ⌘V (for tests). Exit code ≠ 0 on
    failure. The plugin passes the readable-named path (see Storage), so
    the file URL on the pasteboard carries the readable name.

### Storage

`~/Library/Application Support/io.github.bergcyrill.streamdeck-tools/images/`

- `<sha256>.<gif|png|jpg>` — the stored image, content-addressed (same image on
  two keys is stored once).
- `<sha256>.frames/` — output of `deckhelper frames`.
- `named/<sha256>/<name>.<ext>` — hard link to the stored image under the key's
  readable name, (re)created when the name changes. Keyed by hash so two keys
  with the same name but different images don't collide.

Nothing is ever deleted automatically (non-goal).

### Key settings (persisted per key by Stream Deck)

- `source` — what the user entered (URL or local path).
- `image` — absolute path of the stored copy.
- `format` — `gif` | `png` | `jpeg`.
- `animated` — true if the stored image has more than one frame.
- `display` — `still` | `animated` (default `still`; ignored if not animated).
- `name` — readable file name without extension. Default: Giphy slug
  without the trailing id (`giphy.com/gifs/fish-swimming-abc123` →
  `fish-swimming`), local file name without extension, or the URL's last path
  segment; fallback `image`. Sanitized to `[A-Za-z0-9._-]`, max 64 chars.
  Editable; when the source changes, the name is reset to the new default
  unless the user edited it.
- `error` — last setup error message, shown in the settings UI.

### Settings UI

- Text field **Image link** + a **Choose file…** button (either one sets
  `source`).
- Text field **Name** (prefilled with the default).
- Status line: "Downloading…", "Saved (GIF, 21 frames)", or the error.
- **Animated / Still** toggle, shown only when `animated` is true.
- Small preview of the first frame.

### Flows

#### Set up a key (source changed)

1. If the source is a URL:
   - Giphy URL → extract the GIF id; `gph.is` short links are resolved by
     following redirects first. Download `https://i.giphy.com/<id>.gif`.
   - Any other URL → download as-is.
   - Limits: 30 s timeout, 25 MB max.
2. If the source is a local file → read it.
3. Sniff magic bytes (`GIF87a`/`GIF89a`, PNG signature, JPEG `FF D8 FF`).
   Anything else (e.g. an HTML page) → error "Not a GIF, PNG or JPEG".
4. Store as `<sha256>.<ext>`, run `deckhelper frames` once (skip if the frames
   folder already exists).
5. Update settings, show first frame on the key.
6. On any failure: keep the previous working image and settings, set `error`,
   show the alert on the key.

#### Key appears (`willAppear`) / settings change

- `display = animated` and image animated → start the flip-book for this key.
- Otherwise → show frame 0.

#### Flip-book

- One timer per visible animated key. Tick interval =
  `max(frame delay, 1000/12 ms)`.
- The frame to show is chosen from the elapsed time modulo the total GIF
  duration, so a capped GIF keeps its real speed (frames are skipped, not
  slowed down).
- Frames are loaded into memory as base64 data URLs when the animation starts.
- `willDisappear` → stop the timer and release the frames.

#### Key press (`keyDown`)

- Ensure the `named/` hard link exists, run `deckhelper paste <named path>`. Success → nothing visible (or `showOk`);
  failure → `showAlert`. A key with no image configured → `showAlert`.

### Error handling summary

| Situation | Result |
|---|---|
| Download fails / times out / too large | previous image kept, error in settings UI, alert on key |
| URL returns a web page or unknown format | same, "Not a GIF, PNG or JPEG" |
| Stored file missing at press time | alert on key, error in settings UI |
| Helper fails (pasteboard, ⌘V) | alert on key |

### Testing

- Vitest unit tests: Giphy URL parsing (all forms), default-name derivation
  and sanitizing, magic-byte sniffing,
  frame-index-from-elapsed-time scheduling with the 12 fps cap, settings
  transitions (still/animated, error keeps previous image).
- Integration tests (macOS only, real helper): `deckhelper frames` on a small
  animated GIF fixture, a PNG and a JPEG (frame count, `frames.json`,
  144×144 output); `deckhelper paste` writes the expected pasteboard types
  (⌘V posting not asserted in tests).
- Manual check on the real deck: set up keys from a Giphy link, a local GIF,
  a PNG; toggle animated/still; paste into Slack and check the file name;
  switch pages and confirm animations stop (CPU back to baseline).
- Release check: download the packaged plugin from a GitHub release with a
  browser, install it by double-click, confirm the helper runs (quarantine
  question above) and document the result.

## Open items left to the builder

- Exact UI components for the settings page (Elgato's `sdpi-components` or
  plain HTML).
- Whether to call `showOk` after a successful paste.
- Accessibility permission: posting ⌘V may need it. The helper runs as a child
  of the Stream Deck app, which already sends hotkeys, so it may inherit it;
  verify during the build and document what's needed in the README (also for
  other users installing the release).
