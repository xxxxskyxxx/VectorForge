# VectorForge

[한국어](README.md) | **English**

**Made by joycg (joycg@naver.com)**
https://cafe.naver.com/xxxsky
https://youtube.com/joycg

A Windows program that turns images into color-layered vector paths and saves them as Adobe Illustrator `.ai` files. Current version **1.0.0**.

![Anchor placement on the converted JOYCG logo](samples/01-logo/JOYCG-anchors.png)

## What it does

- **Image to vector**: PNG, JPG, WebP and GIF become Bézier paths, one layer per color.
- **Clean anchors**: straight lines stay straight, a circle gets four points, and every corner and line-to-curve joint gets an exact anchor.
- **Tidy an existing .ai file**: open an `.ai` cluttered with anchors and they are laid again by the same rules while the shape stays.
- **Show anchors, zoom and pan**: check the result's anchors in the preview; wheel to zoom, drag to move.
- **Export**: Adobe Illustrator (`.ai`), SVG, PDF, EPS, or all four at once (`.zip`).
- **Higgsfield**: sign in with your Higgsfield account to generate an image and vectorize it in one step. No API key.
- An **Illustrator panel** is included, and the UI is in **Korean and English**.

## Download and run

1. Download `VectorForge-v1.0.zip` from [Releases](https://github.com/xxxxskyxxx/VectorForge/releases) and unzip it.
2. Double-click `VectorForge.exe`. There is no installer.
3. If Windows shows "Windows protected your PC", click [More info] → [Run anyway]. The warning appears because the program is not code-signed.

Requirements: Windows 10 or 11 (64-bit), Microsoft Edge or Chrome.

The program starts in Korean. Press **EN** at the top right to switch to English; the choice is remembered.

## Documents

| Document | Contents |
| - | - |
| [Help](docs/HELP.en.md) | User guide: converting, settings, anchors, tidying .ai files, saving, Higgsfield, the panel, troubleshooting |
| [Release notes 1.0.0](docs/RELEASE-v1.0.0.en.md) | Features and known limits of this version |
| [Changelog](CHANGELOG.en.md) | Changes by version |
| [Panel guide](plugin/README.md) | Manual installation of the Illustrator panel (Korean) |

## Conversion rules

- A straight line stays a straight line; a circle is four points.
- Every corner, and every place a line meets a curve, gets an anchor.
- A curve of about a half circle: its end points plus one or two points on it. A nearly full circle: four to six points.
- Where layers overlap, neighbors share the same points and the same curves.

The `samples/` folder holds source images, `.ai`, `.svg` and pictures with the anchors marked.

---

## For developers

### Layout

```
vectorforge/
├─ README.md / README.en.md  this document (Korean / English)
├─ CHANGELOG.md              changes by version
├─ CLAUDE.md                 working notes for Claude Code (Korean)
├─ docs/                     help, release notes, source recovery record
├─ package.json              npm scripts, dev dependencies
├─ build.js                  src/ → dist/, exe/web, panel copies
├─ src/
│  ├─ app.template.html      app page and script
│  ├─ vectorizer.js          engine (quantize → trace → fit lines, circles, curves → .ai/.svg/.pdf/.eps/.zip; reading and tidying .ai files)
│  ├─ i18n.js                Korean/English switch
│  └─ icons.html             icon sprite
├─ exe/                      Windows executable (Go, standard library only)
│  ├─ main.go                local server (127.0.0.1:47310), security checks, upload/download relay, lifetime
│  ├─ higgsfield.go          Higgsfield OAuth sign-in and MCP client
│  ├─ platform_windows.go    Edge app window, default browser, panel install, DPAPI, error dialog
│  ├─ platform_other.go      Linux/macOS (tests only)
│  ├─ web/index.html         (generated) the page built into the exe
│  └─ plugin/                (generated) the panel built into the exe
├─ plugin/                   Illustrator CEP panel and manual installers
├─ tools/                    exe build (exe.mjs), icon and version stamping (stamp.mjs)
├─ icons/                    app icons
├─ samples/                  JOYCG logo, Higgsfield lighthouse, shape tests
├─ test/                     automated checks (run_all.sh runs everything)
├─ dist/                     (generated) Claude artifact page, stand-alone HTML
└─ release/                  distribution folder (samples, readme; the exe is not kept in the repository but attached to Releases)
```

### Build

You need Go 1.24+, Node 18+, and for the tests Python 3 with Playwright and Pillow, plus Google Chrome.

```bash
npm install
node build.js          # generate the pages
npm run exe            # exe/build/VectorForge.exe (Windows, with icon and version info)
npm run exe:test       # the same server for tests (vf-test.exe on Windows, vf-linux elsewhere)
```

The exe cross-compiles for Windows from Linux and macOS without cgo. `tools/stamp.mjs` adds the icon and version info after the Go build (no Wine needed).

`dist/*`, `exe/web/index.html`, `exe/plugin/**` and the panel's `js/vectorizer.js` and `js/i18n.js` are generated by `node build.js`; do not edit them by hand.

### Tests

```bash
bash test/run_all.sh   # 22 checks (Linux, macOS, Windows Git Bash)
```

They cover the engine, `.ai` import, the local server's security checks, the app with Higgsfield sign-in, English mode (no Korean left), the panel, the stand-alone page and the Claude artifact path. Higgsfield is replaced by `test/hfmcp_stub.py`, a stand-in sign-in and MCP server that follows the MCP authorization spec.

### How it works

- **Executable:** opens a local server on 127.0.0.1:47310 and shows Edge (or Chrome) as an `--app` window. Every API request must pass a token check and Host and Origin checks. It exits a few seconds after the window is closed.
- **Higgsfield sign-in:** standard OAuth against the official MCP server (`mcp.higgsfield.ai/mcp`): metadata discovery → dynamic registration → PKCE in the default browser → localhost callback → token exchange. Tokens are encrypted with DPAPI in `%LOCALAPPDATA%\VectorForge\higgsfield.dat` and refreshed automatically.
- **Panel:** the same sign-in written for Node (CEP).
- **.ai import:** `VF.readVector` reads the filled and stroked paths of an `.ai` or PDF and `VF.simplify` lays the anchors again. A path cluttered with points is refitted by the conversion rules; a path already drawn with care only loses the anchors it does not need.
- **Languages:** `src/i18n.js` turns the Korean on screen into English with a dictionary (`EN`) and patterns (`RX`). The app starts in Korean and remembers the language you pick.

### Not yet verified in a real environment

- Sign-in against the real Higgsfield server (the tests use a stand-in built to the spec).
- The panel inside a real Illustrator, and opening a saved `.ai` in Illustrator.
- Reading a current-format `.ai` saved by Illustrator as "PDF compatible" (checked only with test files of the same structure).

## License

Not decided yet. Until it is, all rights are reserved by the author (joycg).
