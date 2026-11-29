# Paste Image Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Stream Deck plugin (`streamdeck-tools`) whose first action, **Paste Image**, pastes a locally stored GIF/PNG/JPEG (from a Giphy link, any image URL, or a local file) into the focused app, and shows the image on the key (still, or flip-book animated).

**Architecture:** TypeScript plugin on Elgato's SDK v3 (Node 24, bundled with Rollup) for settings, downloads, storage and animation scheduling. A small Swift CLI (`deckhelper`) bundled into the plugin decodes images into 144×144 PNG frames (ImageIO) and writes the pasteboard + posts ⌘V (AppKit/CGEvent). Pure logic lives in small `src/lib/*` modules with injected dependencies so it is unit-testable; the action class is thin glue.

**Tech Stack:** `@elgato/streamdeck` 3.0.6, `@elgato/cli` 1.10.5, TypeScript ~5.9.3, Rollup 4 (official template plugins), Vitest 5, ESLint 10 + typescript-eslint 8, Prettier 3, Swift (system `swiftc`, Xcode CLT), Nix flake dev shell, go-task, pre-commit.

**Spec:** `docs/superpowers/specs/2026-11-29-paste-image-design.md`

## Global Constraints

- Plugin UUID `io.github.bergcyrill.streamdeck-tools`; action UUID `io.github.bergcyrill.streamdeck-tools.paste-image`; plugin folder `io.github.bergcyrill.streamdeck-tools.sdPlugin/`.
- Manifest: `SDKVersion: 3`, `Software.MinimumVersion: "7.1"`, `Nodejs.Version: "24"`, `OS: [{ Platform: "mac", MinimumVersion: "13" }]` only (Apple Silicon, no Windows, no Intel).
- Helper compiled with `swiftc -O -target arm64-apple-macos13` (must run on macOS 13+, not just the build host). Ad-hoc signed (`codesign -s - --force`).
- Formats: GIF, PNG, JPEG only, detected by magic bytes. Anything else → error text exactly `Not a GIF, PNG or JPEG`.
- Downloads: 30 s timeout, max 25 MB (`25 * 1024 * 1024` bytes). Same size limit for local files.
- Frames: 144×144 PNG, aspect-fill, centered, black background.
- Animation: cap 12 fps → minimum tick interval `Math.ceil(1000 / 12)` = 84 ms; frames chosen by elapsed time (skip, never slow down). Only while key is visible.
- Default `display` is `still`. Toggle only meaningful when the image has > 1 frame.
- Storage root: `~/Library/Application Support/io.github.bergcyrill.streamdeck-tools/images/`; files `<sha256>.<gif|png|jpg>`, `<sha256>.frames/`, `named/<sha256>/<name>.<ext>` (hard link). Never auto-delete.
- Names: sanitize to `[A-Za-z0-9._-]` (other chars → `-`, collapse repeats, trim `-`/`.`), max 64 chars, fallback `image`.
- On any setup failure the previous working image and settings are kept; the error goes to `settings.error` and the key shows `showAlert()`.
- No icons from SF Symbols or Apple Color Emoji (the plugin is shared publicly): icons are drawn by our own script.
- Git: work on branch `feature/no-ref/paste-image`. **Never run `git commit`.** Each task ends by staging its files and proposing a Conventional Commit message; Cyrill commits with `gitcs '<message>'`. No AI attribution anywhere.
- Verification before claiming a task done: `task test`, `task lint`, `task build` must pass.

## Review Focus

1. Giphy links with query strings, fragments, trailing slashes, `www.`/`media2.` hosts, `/stickers/` paths, or `v1.<hash>` media paths → the id is still extracted correctly. (Test: Task 2.)
2. A URL that returns an HTML page (consent page, error page) or a WebP instead of an image → `Not a GIF, PNG or JPEG`, previous image kept. (Tests: Task 3 sniff-after-download, Task 7 keeps-previous.)
3. GIFs with frame delays of 0–10 ms (common) → normalized to 100 ms, so animations neither spin nor divide by zero. (Tests: Task 4 helper, Task 6 scheduler.)
4. Local paths with `~`, spaces, `file://` URLs, or a missing file → read correctly or a clear `File not found: <path>` error. (Test: Task 3.)
5. Names with `/`, spaces, emoji, only-invalid characters, or > 64 chars; two keys with the same name but different images → sanitized, fallback `image`, no collision. (Tests: Task 2 naming, Task 5 store.)

---

## File Structure

```text
flake.nix, flake.lock, .envrc, .gitignore, .pre-commit-config.yaml,
.talismanrc, .yamllint.yml, .markdownlint.json, .prettierrc.json,
eslint.config.mjs, vitest.config.ts, tsconfig.json, rollup.config.mjs,
package.json, package-lock.json, Taskfile.yml, README.md
scripts/make-icons.swift            # draws plugin/category/action/key icons
scripts/make-fixtures.swift         # generates test image fixtures
helper/main.swift                   # deckhelper CLI entry: argument parsing
helper/Format.swift                 # magic-byte sniffing (Swift side)
helper/Frames.swift                 # `frames` subcommand
helper/Paste.swift                  # `paste` subcommand
src/plugin.ts                       # registers actions, connects
src/actions/paste-image.ts          # SingletonAction glue
src/lib/format.ts                   # sniffFormat
src/lib/naming.ts                   # sanitizeName, defaultNameFor
src/lib/giphy.ts                    # parseGiphyUrl
src/lib/source.ts                   # loadSource (download / local read)
src/lib/helper.ts                   # runFrames, runPaste (execFile wrapper)
src/lib/store.ts                    # ImageStore
src/lib/flipbook.ts                 # frameIndexAt, tickIntervalMs, Flipbook
src/lib/settings.ts                 # settings type + pure transitions
src/lib/setup.ts                    # setupImage orchestration
io.github.bergcyrill.streamdeck-tools.sdPlugin/manifest.json
io.github.bergcyrill.streamdeck-tools.sdPlugin/imgs/...   # generated icons (committed)
io.github.bergcyrill.streamdeck-tools.sdPlugin/ui/paste-image.html
io.github.bergcyrill.streamdeck-tools.sdPlugin/ui/vendor/sdpi-components.js
test/fixtures/{anim.gif,single.gif,zero-delay.gif,still.png,photo.jpg,page.html}
test/*.test.ts, test/integration/*.test.ts
```

`<sdPlugin>/bin/` (bundled `plugin.js` and `deckhelper`) is build output, gitignored.

---

### Task 1: Repository, tooling and plugin skeleton

**Files:**

- Create: everything in the first block of the File Structure, plus `scripts/make-icons.swift`, `src/plugin.ts`, `src/actions/paste-image.ts` (skeleton), `<sdPlugin>/manifest.json`, `<sdPlugin>/imgs/**`
- Test: `test/smoke.test.ts`

**Interfaces:**

- Produces: `task build` → `<sdPlugin>/bin/plugin.js` + `<sdPlugin>/bin/deckhelper` (Task 4 fills the helper; until then `task build:helper` compiles `helper/*.swift` containing only `main.swift`); `task test`, `task lint`, `task run`, `task link`, `task package`; class `PasteImage extends SingletonAction<PasteImageSettings>` exported from `src/actions/paste-image.ts` (settings type is a placeholder `JsonObject` until Task 7).

- [ ] **Step 1: Dev shell.** `flake.nix` (nixos-unstable + flake-utils, `devShells.default`) with: `nodejs_24`, `typescript-language-server`, `vscode-langservers-extracted`, `go-task`, `pre-commit`, `yamllint`, `markdownlint-cli`, `commitizen`. `.envrc` = `use flake`. Note in a comment that Swift/`sourcekit-lsp` come from Xcode CLT. `git add flake.nix && nix flake lock`.
- [ ] **Step 2: Node project.** `package.json` (`"type": "module"`, `"private": true`) with devDependencies pinned: `@elgato/cli@1.10.5`, `@rollup/plugin-commonjs@^29`, `@rollup/plugin-node-resolve@^16`, `@rollup/plugin-terser@^1`, `@rollup/plugin-typescript@^12`, `@tsconfig/node20@^20`, `@types/node@~24`, `rollup@^4`, `tslib@^2`, `typescript@~5.9.3`, `vitest@^5`, `eslint@^10`, `typescript-eslint@^8`, `prettier@^3`; dependency `@elgato/streamdeck@3.0.6`. `tsconfig.json` and `rollup.config.mjs` copied from the official template (`@elgato/cli` package, `template/`) with `sdPlugin` set to our folder and the `isPreBuild` block removed. `npm install` to create `package-lock.json`.
- [ ] **Step 3: Lint/format/test config.** `eslint.config.mjs` (typescript-eslint `recommended`, ignore `**/bin/**`, `ui/vendor/**`), `.prettierrc.json` (`{ "useTabs": true, "printWidth": 120 }`), `vitest.config.ts` (include `test/**/*.test.ts`).
- [ ] **Step 4: Icons.** `scripts/make-icons.swift` draws, with CoreGraphics + system font text only: plugin icon (`imgs/plugin/marketplace.png` 288², `@2x` 576²), category icon (`imgs/plugin/category-icon.png` 28², `@2x` 56², white glyph on transparent), action icon (`imgs/actions/paste-image/icon.png` 20², `@2x` 40²), key default (`imgs/actions/paste-image/key.png` 72², `@2x` 144²: dark background, rounded "picture frame" outline, text `GIF`). Run it once; commit the PNGs.
- [ ] **Step 5: Manifest + skeleton.** `manifest.json` per Global Constraints: `Name: "Deck Tools"`, `Category: "Deck Tools"`, `Author: "Cyrill Berg"`, `Version: "0.1.0.0"`, `CodePath: "bin/plugin.js"`, one action `Name: "Paste Image"`, `PropertyInspectorPath: "ui/paste-image.html"` (placeholder page for now), `Controllers: ["Keypad"]`, `States: [{ Image: "imgs/actions/paste-image/key" }]`, `Nodejs: { Version: "24", Debug: "disabled" }`. `src/plugin.ts` registers `PasteImage` and calls `streamDeck.connect()`. Skeleton `onKeyDown` → `ev.action.showAlert()`. `helper/main.swift` prints usage and exits 64.
- [ ] **Step 6: Taskfile.** Targets: `install` (`npm ci`), `build:helper` (`swiftc -O -target arm64-apple-macos13 helper/*.swift -o <sdPlugin>/bin/deckhelper && codesign -s - --force <sdPlugin>/bin/deckhelper`), `build` (deps `build:helper`; `npx rollup -c`), `test` (deps `build:helper`; `npx vitest run`), `lint` (`npx eslint .`, `npx prettier --check .`, `npx tsc --noEmit`, `npx streamdeck validate <sdPlugin>`, `swiftc -typecheck helper/*.swift`), `link` (`npx streamdeck link <sdPlugin>`), `run` (deps `build`, `link`; `npx streamdeck restart io.github.bergcyrill.streamdeck-tools`), `package` (deps `build`; `npx streamdeck pack <sdPlugin> --output dist/ --force`), `icons` (`swift scripts/make-icons.swift`).
- [ ] **Step 7: Repo hygiene.** `.gitignore` (`node_modules/`, `*.sdPlugin/bin`, `*.sdPlugin/logs`, `dist/`, `.task/`, `.direnv/`, `.env`, `.env.*`, `.DS_Store`, `coverage/`). `.pre-commit-config.yaml` from `~/Documents/Repos/template` minus hadolint/Go hooks, plus local hooks: `prettier --check`, `eslint`, `tsc --noEmit`, `vitest run` (all `language: system`, `pass_filenames: false`). `.talismanrc`, `.yamllint.yml`, `.markdownlint.json` from the template; talisman `fileignoreconfig` for `package-lock.json` and `flake.lock` (`filecontent`) and `.envrc` (`filename`). README with "Getting started" (direnv/nix develop, `task install`, `task test`, `task run`), layout overview.
- [ ] **Step 8: Smoke test.** `test/smoke.test.ts`: `it("manifest action UUID matches the plugin UUID prefix")` — read manifest JSON, `expect(m.Actions[0].UUID).toBe(m.UUID + ".paste-image")`.
- [ ] **Step 9: Verify.** `task install && task build && task test && task lint` all pass; `pre-commit run --all-files` passes; `<sdPlugin>/bin/plugin.js` and `bin/deckhelper` exist.
- [ ] **Step 10: Stage and propose commit.** `git add -A`; propose `gitcs 'chore: scaffold Deck Tools plugin with dev shell and tooling'`.

---

### Task 2: Format sniffing, naming, Giphy URL parsing

**Files:**

- Create: `src/lib/format.ts`, `src/lib/naming.ts`, `src/lib/giphy.ts`
- Test: `test/format.test.ts`, `test/naming.test.ts`, `test/giphy.test.ts`

**Interfaces:**

- Produces:
  - `type ImageFormat = "gif" | "png" | "jpeg"`; `sniffFormat(bytes: Uint8Array): ImageFormat | null`; `extensionFor(f: ImageFormat): "gif" | "png" | "jpg"`.
  - `sanitizeName(raw: string): string`; `defaultNameFor(source: string, giphy?: GiphyRef | null): string`.
  - `type GiphyRef = { id: string; slug: string | null }`; `parseGiphyUrl(url: string): GiphyRef | null`; `isGiphyShortLink(url: string): boolean` (host `gph.is`); `giphyDownloadUrl(id: string): string` → `https://media.giphy.com/media/${id}/giphy.gif`.

- [ ] **Step 1: Failing tests.**
  - format: `GIF89a…` and `GIF87a…` → `"gif"`; `89 50 4E 47 0D 0A 1A 0A` → `"png"`; `FF D8 FF` → `"jpeg"`; `"<!doctype html>"` → `null`; `RIFF….WEBP` → `null`; empty → `null`; `extensionFor("jpeg") === "jpg"`.
  - naming: `sanitizeName("fish swimming")` → `"fish-swimming"`; `"a/b\\c"` → `"a-b-c"`; `"🐟🐟"` → `"image"`; `"--x--"` → `"x"`; 100×`"a"` → length 64; `defaultNameFor("/Users/c/My Fish.gif")` → `"My-Fish"`; `defaultNameFor("https://example.com/memes/cat.png?x=1")` → `"cat"`; `defaultNameFor("https://giphy.com/gifs/fish-swimming-abc123", {id:"abc123", slug:"fish-swimming"})` → `"fish-swimming"`; slug `null` → `"giphy-abc123"`.
  - giphy (Review Focus 1), each `expect(parseGiphyUrl(u)).toEqual(...)`:
    - `https://giphy.com/gifs/fish-swimming-3o7abKhOpu0NwenH3O` → `{id:"3o7abKhOpu0NwenH3O", slug:"fish-swimming"}`
    - same with `?utm_source=x#y` and trailing `/` → same result
    - `https://www.giphy.com/gifs/3o7abKhOpu0NwenH3O` → `{id:"3o7abKhOpu0NwenH3O", slug:null}`
    - `https://giphy.com/stickers/happy-dance-l0HlBO7eyXzSZkJri` → `{id:"l0HlBO7eyXzSZkJri", slug:"happy-dance"}`
    - `https://media.giphy.com/media/3o7abKhOpu0NwenH3O/giphy.gif` → `{id:"3o7abKhOpu0NwenH3O", slug:null}`
    - `https://media2.giphy.com/media/v1.Y2lkPTc5/3o7abKhOpu0NwenH3O/giphy.gif?cid=1` → `{id:"3o7abKhOpu0NwenH3O", slug:null}`
    - `https://i.giphy.com/3o7abKhOpu0NwenH3O.gif` and `https://i.giphy.com/media/3o7abKhOpu0NwenH3O/giphy.gif` → `{id:"3o7abKhOpu0NwenH3O", slug:null}`
    - `https://example.com/gifs/a-b` → `null`; `not a url` → `null`
    - `isGiphyShortLink("https://gph.is/g/abc")` → `true`
- [ ] **Step 2: Run** `npx vitest run test/format.test.ts test/naming.test.ts test/giphy.test.ts` → FAIL (modules missing).
- [ ] **Step 3: Implement** the three modules with the signatures above. Giphy: parse with `URL`, host must end with `giphy.com`; for `/gifs/` and `/stickers/` take the last path segment, id = text after the last `-` (whole segment if no `-`), slug = text before it; for `media`/`i` hosts take the path segment before `giphy.gif` (or the `<id>.gif` file name). Ids match `^[A-Za-z0-9]+$`, otherwise `null`.
- [ ] **Step 4: Run** the same command → PASS. `task lint` passes.
- [ ] **Step 5: Stage and propose** `gitcs 'feat: add image format sniffing, name sanitizing and Giphy URL parsing'`.

---

### Task 3: Loading a source (download or local file)

**Files:**

- Create: `src/lib/source.ts`
- Test: `test/source.test.ts`, fixture `test/fixtures/page.html` (hand-written HTML); WebP bytes are inlined in the test (`RIFF` + size + `WEBP` header)

**Interfaces:**

- Consumes: Task 2 (`sniffFormat`, `parseGiphyUrl`, `isGiphyShortLink`, `giphyDownloadUrl`, `defaultNameFor`).
- Produces: `type LoadedSource = { bytes: Uint8Array; format: ImageFormat; defaultName: string }`; `class SourceError extends Error`; `loadSource(source: string, deps?: { fetch?: typeof fetch; readFile?: (p: string) => Promise<Uint8Array>; homedir?: string }): Promise<LoadedSource>`; constants `MAX_BYTES = 25 * 1024 * 1024`, `TIMEOUT_MS = 30_000`.

- [ ] **Step 1: Failing tests** (fake `fetch` returning `Response` objects, fake `readFile`):
  - Giphy page URL → fetches exactly `https://media.giphy.com/media/<id>/giphy.gif`; returns `format: "gif"`, `defaultName` = slug.
  - `gph.is` link → first fetch follows redirects (fake returns `Response` whose `url` is a `giphy.com/gifs/…` page), second fetch is the media URL; `defaultName` = slug from the redirected URL.
  - Plain URL returning PNG bytes → `format: "png"`, `defaultName` from the URL path.
  - URL returning `page.html` → rejects `SourceError("Not a GIF, PNG or JPEG")` (Review Focus 2); WebP bytes → same.
  - HTTP 404 → rejects `SourceError` with message `Download failed: HTTP 404`.
  - Body larger than `MAX_BYTES` (stream of chunks) → rejects `SourceError("Image is larger than 25 MB")` without reading the whole body.
  - Fetch is called with `signal` (AbortSignal) — assert `init.signal` is defined.
  - Local (Review Focus 4): `~/memes/My Fish.gif` with `homedir: "/Users/x"` reads `/Users/x/memes/My Fish.gif`; `file:///Users/x/My%20Fish.gif` reads `/Users/x/My Fish.gif`; missing file (`readFile` throws `ENOENT`) → `SourceError("File not found: <path>")`.
- [ ] **Step 2: Run** `npx vitest run test/source.test.ts` → FAIL.
- [ ] **Step 3: Implement** `loadSource`. URL if it parses with protocol `http:`/`https:`; `file:` → `fileURLToPath`; else local path (`~` expanded). Downloads use `AbortSignal.timeout(TIMEOUT_MS)` and read `response.body` incrementally, aborting once the byte count exceeds `MAX_BYTES`. Format from `sniffFormat`, never from headers or extension.
- [ ] **Step 4: Run** → PASS; `task lint` passes.
- [ ] **Step 5: Stage and propose** `gitcs 'feat: load images from Giphy links, URLs and local files'`.

---

### Task 4: Swift helper — `frames` subcommand and test fixtures

**Files:**

- Create: `helper/Format.swift`, `helper/Frames.swift`, `scripts/make-fixtures.swift`, `test/fixtures/{anim.gif,single.gif,zero-delay.gif,still.png,photo.jpg}`
- Modify: `helper/main.swift`
- Test: `test/integration/helper-frames.test.ts`

**Interfaces:**

- Produces: `deckhelper frames <image> <outdir> [--size 144]` → writes `<outdir>/0000.png…` and `<outdir>/frames.json` = `{ "count": n, "delays": [ms…], "width": w, "height": h }` (source dimensions), prints the same JSON to stdout, exit 0. Unknown/undecodable input → stderr message, exit 2. Usage error → exit 64.

- [ ] **Step 1: Fixtures.** `scripts/make-fixtures.swift` writes with ImageIO (`CGImageDestination`): `anim.gif` 3 frames 40×30 (red/green/blue), delays 100/200/300 ms; `single.gif` 1 frame; `zero-delay.gif` 2 frames with delay 0; `still.png` 50×50; `photo.jpg` 60×40. Run it; commit fixtures. Add `task fixtures` target.
- [ ] **Step 2: Failing tests** (`describe.skipIf(process.platform !== "darwin")`, helper path `<sdPlugin>/bin/deckhelper`, temp outdir per test):
  - `anim.gif` → exit 0, `count 3`, `delays [100,200,300]`, files `0000.png`–`0002.png` exist, each PNG is 144×144 (read IHDR bytes 16–23).
  - `zero-delay.gif` → `delays [100,100]` (Review Focus 3: delays ≤ 10 ms become 100 ms).
  - `single.gif`, `still.png`, `photo.jpg` → `count 1`.
  - `page.html` → exit 2.
  - no args → exit 64.
- [ ] **Step 3: Run** `task build:helper && npx vitest run test/integration/helper-frames.test.ts` → FAIL.
- [ ] **Step 4: Implement** `Frames.swift`: `CGImageSourceCreateWithURL`, iterate `CGImageSourceGetCount`; delay from GIF dictionary (`UnclampedDelayTime`, fallback `DelayTime`, fallback 0.1 s), ms, `≤ 10 → 100`; non-GIF → one frame, delay 0. Render each `CGImageSourceCreateImageAtIndex` (ImageIO returns composited frames) aspect-fill into a 144×144 black RGBA context, write PNG via `CGImageDestination`. `main.swift` dispatches subcommands.
- [ ] **Step 5: Run** → PASS; `task lint` passes.
- [ ] **Step 6: Stage and propose** `gitcs 'feat(helper): render image frames for key animation'`.

---

### Task 5: Swift `paste` subcommand, TS helper wrapper and image store

**Files:**

- Create: `helper/Paste.swift`, `src/lib/helper.ts`, `src/lib/store.ts`
- Modify: `helper/main.swift`
- Test: `test/integration/helper-paste.test.ts`, `test/integration/store.test.ts`

**Interfaces:**

- Consumes: Task 2 (`ImageFormat`, `extensionFor`, `sanitizeName`), Task 4 (`frames` CLI).
- Produces:
  - CLI `deckhelper paste <image> [--no-keystroke]`: one pasteboard item with `public.file-url` (the given path) + raw bytes as `com.compuserve.gif` / `public.png` / `public.jpeg` (format sniffed); unless `--no-keystroke`, post ⌘V (key code 9 with `.maskCommand`, key down + up, `CGEventTapLocation.cghidEventTap`). Exit 0; missing file → exit 2.
  - `helperPath(): string` (resolves `./deckhelper` next to the bundled `plugin.js` via `import.meta.url`; overridable by env `DECKHELPER`).
  - `runFrames(image: string, outDir: string): Promise<FramesInfo>` with `type FramesInfo = { count: number; delays: number[]; width: number; height: number }`; `runPaste(image: string, opts?: { keystroke?: boolean }): Promise<void>`. Both reject with `Error` carrying the helper's stderr.
  - `class ImageStore { constructor(root: string, helper?: { runFrames: typeof runFrames }); put(bytes: Uint8Array, format: ImageFormat): Promise<StoredImage>; namedPath(img: StoredImage, name: string): Promise<string>; framesInfo(img: StoredImage): Promise<FramesInfo>; framePaths(img: StoredImage): Promise<string[]> }` with `type StoredImage = { hash: string; path: string; format: ImageFormat; framesDir: string }`; `defaultStoreRoot(home = os.homedir())` → `<home>/Library/Application Support/io.github.bergcyrill.streamdeck-tools/images`.

- [ ] **Step 1: Failing tests.**
  - paste (darwin only; note: overwrites the clipboard): `paste anim.gif --no-keystroke` → exit 0 and `osascript -e 'clipboard info'` output contains `GIFf` and `furl`; `still.png` → contains `PNGf`; `photo.jpg` → contains `JPEG`; missing file → exit 2.
  - store (temp root, real helper): `put` same bytes twice → same `hash`/`path`, file written once (mtime unchanged); `path` ends with `<sha256>.gif`; `framesDir` contains `frames.json` after `put`; `framePaths` length = `count`; `namedPath(img, "fish")` → `<root>/named/<hash>/fish.gif`, is a hard link (`stat.ino` equal to stored file); two different images both named `fish` → two different paths (Review Focus 5); `namedPath` with a name containing `/` uses the sanitized name.
- [ ] **Step 2: Run** `task build:helper && npx vitest run test/integration` → FAIL.
- [ ] **Step 3: Implement** `Paste.swift` (as in the spec; reuse `Format.swift`), `helper.ts` (`execFile` with 15 s timeout, parse stdout JSON for frames), `store.ts` (`sha256` via `node:crypto`; write `<hash>.<ext>` only if absent; run `runFrames` only if `frames.json` absent; `namedPath` creates `named/<hash>/` and `fs.link`s, ignoring `EEXIST`).
- [ ] **Step 4: Run** → PASS; `task lint` passes.
- [ ] **Step 5: Stage and propose** `gitcs 'feat: store images locally and paste them via the helper'`.

---

### Task 6: Flip-book scheduling

**Files:**

- Create: `src/lib/flipbook.ts`
- Test: `test/flipbook.test.ts`

**Interfaces:**

- Produces: `MAX_FPS = 12`; `frameIndexAt(elapsedMs: number, delays: number[]): number`; `tickIntervalMs(delays: number[]): number` = `max(Math.ceil(1000 / MAX_FPS), min(delays))`; `class Flipbook { constructor(frames: string[] /* data URLs */, delays: number[], show: (image: string) => Promise<void> | void, clock?: { now(): number; setInterval: typeof setInterval; clearInterval: typeof clearInterval }); start(): void; stop(): void; readonly running: boolean }`.

- [ ] **Step 1: Failing tests** (Vitest fake timers):
  - `frameIndexAt(0, [100,200,300]) === 0`, `(99) === 0`, `(100) === 1`, `(299) === 1`, `(300) === 2`, `(600) === 0` (wraps), `(650) === 0`.
  - `frameIndexAt(x, [0,0])` never throws and returns 0 or 1 (Review Focus 3, defensive even though helper normalizes).
  - `tickIntervalMs([50,50]) === 84`; `tickIntervalMs([100,200]) === 100`.
  - Flipbook with delays `[50,50,50,50]`: after `start()` + 1000 ms, `show` was called at most 13 times (≤ 12 fps + initial), and frames shown follow elapsed time (frames skipped, not slowed).
  - `show` not called again with the same frame consecutively.
  - `stop()` → no further `show` calls; `running === false`; `start()` twice does not create two intervals.
- [ ] **Step 2: Run** `npx vitest run test/flipbook.test.ts` → FAIL.
- [ ] **Step 3: Implement.** `frameIndexAt`: treat delays `< 1` as 1 for the sum; walk cumulative sums of `elapsed % total`.
- [ ] **Step 4: Run** → PASS; `task lint` passes.
- [ ] **Step 5: Stage and propose** `gitcs 'feat: add frame-rate-capped flip-book animation'`.

---

### Task 7: Settings transitions and setup orchestration

**Files:**

- Create: `src/lib/settings.ts`, `src/lib/setup.ts`
- Test: `test/settings.test.ts`, `test/setup.test.ts`

**Interfaces:**

- Consumes: Task 3 `loadSource`/`SourceError`, Task 5 `ImageStore`/`StoredImage`/`FramesInfo`, Task 2 `sanitizeName`.
- Produces:
  - `type PasteImageSettings = { source?: string; pickedFile?: string; processedSource?: string; image?: string; hash?: string; format?: ImageFormat; frameCount?: number; display?: "still" | "animated"; name?: string; defaultName?: string; error?: string }`.
  - `pendingSource(s: PasteImageSettings): string | null` — returns `pickedFile` if set and ≠ `processedSource`, else `source` if set, non-empty and ≠ `processedSource`, else `null`.
  - `applySetupSuccess(s, r: { source: string; stored: StoredImage; frames: FramesInfo; defaultName: string }): PasteImageSettings` — sets `source`, `processedSource`, `image`, `hash`, `format`, `frameCount`, `defaultName`, clears `pickedFile` and `error`; `name` becomes the new `defaultName` if `name` was empty or equal to the old `defaultName`, otherwise kept; `display` defaults to `"still"`.
  - `applySetupFailure(s, source: string, message: string): PasteImageSettings` — keeps every image field, sets `processedSource = source` (so it is not retried in a loop) and `error = message`, clears `pickedFile`.
  - `isAnimated(s): boolean` = `display === "animated" && (frameCount ?? 0) > 1`.
  - `effectiveName(s): string` = `sanitizeName(s.name || s.defaultName || "image")`.
  - `setupImage(source: string, deps: { load: typeof loadSource; store: ImageStore }): Promise<{ stored: StoredImage; frames: FramesInfo; defaultName: string }>`.

- [ ] **Step 1: Failing tests.**
  - `pendingSource`: new `source` → returned; `source === processedSource` → `null`; `pickedFile` set → wins over `source`; empty string → `null`.
  - `applySetupSuccess`: fresh settings → `display "still"`, `name === defaultName`; user-edited name (`name "party"`, old `defaultName "fish"`) survives a source change; un-edited name follows the new default; `error`/`pickedFile` cleared.
  - `applySetupFailure` (Review Focus 2): previous `image`/`hash`/`frameCount` unchanged, `error` set, `processedSource` = failed source.
  - `isAnimated`: `display "animated"` + `frameCount 1` → false; + `frameCount 3` → true; `display "still"` → false.
  - `setupImage` with fake `load`/`store`: returns stored + frames; a `SourceError` from `load` propagates unchanged.
- [ ] **Step 2: Run** `npx vitest run test/settings.test.ts test/setup.test.ts` → FAIL.
- [ ] **Step 3: Implement** both modules (pure functions; `setupImage` = `load` → `store.put` → `store.framesInfo`).
- [ ] **Step 4: Run** → PASS; `task lint` passes.
- [ ] **Step 5: Stage and propose** `gitcs 'feat: add Paste Image settings handling and setup flow'`.

---

### Task 8: Action wiring and settings page

**Files:**

- Modify: `src/actions/paste-image.ts`, `src/plugin.ts`, `<sdPlugin>/ui/paste-image.html`, `README.md`
- Create: `<sdPlugin>/ui/vendor/sdpi-components.js`
- Test: `test/paste-image.test.ts`

**Interfaces:**

- Consumes: Tasks 5–7 (`ImageStore`, `runPaste`, `Flipbook`, settings functions, `setupImage`, `loadSource`).
- Produces: the working action. Messages to the settings page via `streamDeck.ui.sendToPropertyInspector(payload)` with `payload = { status: string; preview?: string /* data URL of frame 0 */; animated: boolean }`.

- [ ] **Step 1: Failing tests** for the action with a fake action object (`setImage`, `setSettings`, `showAlert`, `showOk` spies), fake store/helper and fake clock, constructing `PasteImage` with injected deps (constructor `new PasteImage(deps?: { store; paste: typeof runPaste; load: typeof loadSource; clock? })`):
  - `onDidReceiveSettings` with a new `source` → `setSettings` called with success settings; `setImage` called with frame 0 data URL.
  - setup failure → `setSettings` with `error`, `showAlert` called, previous image kept.
  - `onWillAppear` with `display "animated"` and `frameCount 3` → flip-book running for that action id; `onWillDisappear` → stopped.
  - switching `display` to `"still"` via `onDidReceiveSettings` → flip-book stopped, frame 0 shown.
  - `onKeyDown` → `paste` called with `store.namedPath(img, effectiveName(s))`; no image configured → `showAlert`, no paste; paste rejects → `showAlert`; stored file missing at press time → `showAlert` and `setSettings` with `error: "Stored image missing — set the source again"`.
  - two keys animate independently (separate action ids).
- [ ] **Step 2: Run** `npx vitest run test/paste-image.test.ts` → FAIL.
- [ ] **Step 3: Implement** the action: per-action-id `Map<string, Flipbook>`; frames loaded as `data:image/png;base64,…` only when an animation starts; guard against overlapping setups per action id (latest source wins). `src/plugin.ts` builds the real deps (`new ImageStore(defaultStoreRoot())`, `runPaste`, `loadSource`).
- [ ] **Step 4: Settings page.** Vendor sdpi-components v4 (`curl -fsSL https://sdpi-components.dev/releases/v4/sdpi-components.js -o <sdPlugin>/ui/vendor/sdpi-components.js`, record the version in a comment in the HTML; add a talisman ignore for the file). `paste-image.html`: `sdpi-textfield setting="source"` (label "Image link"), `sdpi-file setting="pickedFile" accept="image/gif,image/png,image/jpeg"` (label "…or file"), `sdpi-textfield setting="name"` (label "Name"), `sdpi-radio setting="display"` with options `still`/`animated` (label "Display", default `still`, hidden unless the last message had `animated: true`), a status line and a 72×72 preview `<img>` fed from `sendToPropertyInspector` messages. The plugin sends a message on `onPropertyInspectorDidAppear` and after each setup.
- [ ] **Step 5: Run** `task test`, `task lint`, `task build` → all pass.
- [ ] **Step 6: Manual check on the deck** (`task run`): (a) Giphy page link → key shows frame 0, settings show "Saved (GIF, N frames)"; (b) local GIF via file picker; (c) PNG link; (d) HTML page link → alert, error text, old image kept; (e) toggle Animated → animates; switch page and back; (f) press in Slack → animated GIF uploaded as `<name>.gif`; (g) rename → next paste uses the new name; (h) with 5 animated keys visible, Stream Deck CPU (`ps -o %cpu= -p $(pgrep -x "Stream Deck")`, window closed) stays ≤ ~12 %, and returns to ≤ 2 % after switching to a page without animated keys. Record whether macOS asked for Accessibility permission on first paste.
- [ ] **Step 7: README.** Usage section (adding a key, sources, Animated/Still, Name, "don't set a custom key image on these keys"), Accessibility note from Step 6.
- [ ] **Step 8: Stage and propose** `gitcs 'feat: wire up Paste Image action and settings page'`.

---

### Task 9: Packaging and release check

**Files:**

- Modify: `README.md`, `Taskfile.yml` (if needed)

**Interfaces:**

- Consumes: `task package` from Task 1.
- Produces: `dist/io.github.bergcyrill.streamdeck-tools.streamDeckPlugin`; README "Install" section.

- [ ] **Step 1: Package.** Bump `Version` to `0.1.0.0` if changed; `task package` → file exists; `unzip -l` lists `bin/plugin.js`, `bin/deckhelper`, `manifest.json`, `ui/vendor/sdpi-components.js`. `file <unzipped>/bin/deckhelper` → `Mach-O 64-bit executable arm64`; `otool -l` shows `minos 13.0`.
- [ ] **Step 2: Quarantine check (needs Cyrill).** Ask Cyrill to create a GitHub pre-release `v0.1.0-rc.1` with the package attached (or approve doing it with `gh release create --prerelease`). Uninstall the dev link (`npx streamdeck unlink`/remove symlink), download the asset **with a browser**, double-click to install. Check `xattr -l` on the installed `bin/deckhelper` for `com.apple.quarantine`, and whether pasting works.
- [ ] **Step 3: Document the result** in README "Install": download + double-click, Apple Silicon + macOS 13+ + Stream Deck 7.1+ requirement, Accessibility permission (from Task 8), and — only if quarantine blocked the helper — the exact `xattr -dr com.apple.quarantine "<path>"` command with the real installed path.
- [ ] **Step 4: Verify** `task test`, `task lint`, `task build`, `pre-commit run --all-files` pass.
- [ ] **Step 5: Stage and propose** `gitcs 'docs: add install instructions and release packaging notes'`.
