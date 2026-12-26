# VectorForge 1.0.0

[한국어](RELEASE-v1.0.0.md) | **English**

Made by joycg (joycg@naver.com) · https://cafe.naver.com/xxxsky · https://youtube.com/joycg

First public release on GitHub. VectorForge is a Windows program that turns images into color-layered vector paths and saves them as Adobe Illustrator `.ai` files.

## Download

| File | Contents |
| - | - |
| `VectorForge-v1.0.zip` | `VectorForge.exe`, samples, readme (Korean) |

Unzip and double-click `VectorForge.exe`. There is no installer. If Windows shows "Windows protected your PC" on the first run, click [More info] → [Run anyway]; the warning appears because the program is not code-signed.

Requirements: Windows 10 or 11 (64-bit), Microsoft Edge or Chrome. The program starts in Korean; press **EN** at the top right for English.

## Features

- **Image to vector**: PNG, JPG, WebP and GIF become Bézier paths, one layer per color.
- **Clean anchors**: straight lines stay straight, a circle gets four points, a corner gets one. Neighboring colors share the same points and curves along their border.
- **Tidy an existing .ai file**: open an `.ai` file and its cluttered anchors are laid again by the same rules while the shape stays. Fills and strokes are both read.
- **Smooth small bumps**: irons out only the small unevenness in hand-drawn lines.
- **Show anchors, zoom and pan**: see the result's anchors in the preview; wheel to zoom, drag to move.
- **Export**: `.ai`, `.svg`, `.pdf`, `.eps`, or all four in a `.zip`.
- **Higgsfield**: sign in with your Higgsfield account to generate an image and vectorize it in one step. No API key.
- **Illustrator panel**: installed with one press of [Install plugin] in the app (Illustrator 2020 or later).
- **Korean and English** UI.

See the [help](HELP.en.md) for how to use it.

## Known limits

- Tidying `.ai` files does not read gradients, text, photos, clipping masks, transparency or dashes. Text is read after "Create Outlines".
- Tidying `.ai` files is in the app only, not yet in the Illustrator panel.
- A current-format `.ai` saved by Illustrator as "PDF compatible" was checked only with test files of the same structure. The legacy (Illustrator 3) format was checked with a real file.
- Sign-in against the real Higgsfield server and the panel inside a real Illustrator were checked only in the simulated environment of the automated tests.
- The executable is not code-signed, so Windows shows a warning on first run.

## Verification

- 25 automated checks pass (`bash test/run_all.sh`).
- Reference logo conversion: 2 layers · 37 paths · 334 anchors.
