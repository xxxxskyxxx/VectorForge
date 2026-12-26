# VectorForge Help

[한국어](HELP.md) | **English**

Made by joycg (joycg@naver.com) · https://cafe.naver.com/xxxsky · https://youtube.com/joycg

User guide for VectorForge 1.0. For building from source see the [README](../README.en.md); for changes by version see the [changelog](../CHANGELOG.en.md).

The program starts in Korean. Press **EN** at the top right to switch to English; the choice is remembered. Button names below are the English ones.

## Contents
1. [Starting](#1-starting)
2. [Turning an image into vectors](#2-turning-an-image-into-vectors)
3. [Trace settings](#3-trace-settings)
4. [Preview: anchors, zoom and pan](#4-preview-anchors-zoom-and-pan)
5. [Tidying an .ai file](#5-tidying-an-ai-file)
6. [Saving](#6-saving)
7. [Generating images with Higgsfield](#7-generating-images-with-higgsfield)
8. [Illustrator panel](#8-illustrator-panel)
9. [Conversion rules](#9-conversion-rules)
10. [Troubleshooting](#10-troubleshooting)

## 1. Starting

`VectorForge.exe` is all you need. There is no installer; the app page, the conversion engine and the Illustrator panel are all inside this one file.

1. Put `VectorForge.exe` in any folder and double-click it.
2. If Windows shows "Windows protected your PC" on the first run, click [More info] → [Run anyway]. The warning appears because the program is not code-signed.
3. VectorForge opens as an app window of Microsoft Edge (or Chrome if Edge is missing).
4. Close the window and the program exits by itself within a few seconds.

- Requirements: Windows 10 or 11 (64-bit).
- Images are processed on this computer only. The internet is used only for the Higgsfield features.

## 2. Turning an image into vectors

1. Press [Open image / AI], drop an image on the preview, or paste one (Ctrl+V). PNG, JPG, WebP and GIF are read.
2. It is converted at once into paths, one layer per color. Size, layers, paths and anchors are shown below the preview.
3. The tabs above the preview change the view.
   - **Vector**: the filled result
   - **Outline**: path lines only
   - **Original**: the image or file you opened
4. A layer hidden in the "Layers" list is also left out when you save.

[Sample] loads a built-in example so you can try it right away.

## 3. Trace settings

Three presets (Logo · icon / Illustration / Photo) set the values below in one press. Any change recalculates the result immediately.

| Setting | What it does |
| - | - |
| Keep shapes | Lines stay lines, a circle is four points, a corner is one point. Usually left on. |
| Colors (layers) | The number of layers. Lower is simpler. |
| Curve smoothing | Lower follows the source more closely and gives more anchors. |
| Corner angle | A turn sharper than this becomes a corner point. |
| Speckle removal | Pieces smaller than this area merge into their surroundings. Lower it if small shapes disappear. |
| Smooth small bumps | For .ai files only. See section 5. |
| Noise smoothing | Raise it when gradients or JPEG artifacts trace messily. |
| Working size | Higher is finer but slower. Default 1536 px. |
| Stacked / Cut out | Whether lower layers continue under the ones above, or the pieces never overlap. |

## 4. Preview: anchors, zoom and pan

- **[Show anchors]**: draws the anchors of the current result over its paths. The number drawn equals the "Anchors" figure below, and they are the anchors that get saved.
- **Zoom**: roll the mouse wheel over the preview. It zooms around the cursor, up to 64×. The `−` and `+` buttons do the same.
- **Pan**: drag while zoomed in.
- **Whole picture**: double-click, or press [Fit].

The place you are looking at is kept when you change tabs or settings, so you can zoom into one spot and watch the anchors change as you move a slider.

## 5. Tidying an .ai file

Open an `.ai` file cluttered with anchors and they are laid again by the conversion rules while the shape stays as it is.

1. Open the `.ai` file with [Open image / AI] (or drop it on the preview).
2. The anchors are tidied at once and a message such as "Tidied 1,998 anchors down to 329." appears.
3. See the file as opened in the [Original] tab, and the tidied anchors with [Show anchors].
4. To reduce further:
   - Raising **Curve smoothing** removes anchors everywhere and simplifies the outline accordingly.
   - Raising **Smooth small bumps** irons out only unevenness smaller than that size into a smooth curve. Long straight sides, corners and round stroke ends are left alone. It is off by default.
   - If the shape changes, lower the value.
5. [Save] → `.ai`.

**What is read**
- Filled paths and stroked paths. Strokes keep their color, width and whether they are open or closed.
- `.ai` files saved from Illustrator with "Create PDF Compatible File", PDF files, and legacy (Illustrator 3–8) `.ai` files.

**What is not read**
- Gradients, text, photos, clipping masks, transparency, dashes.
- Text is read once you "Create Outlines" in Illustrator and save again.

**Good to know**
- A path that would end up with more anchors, or that would stray from its shape, is left exactly as it was.
- A file already drawn with few anchors loses only a few at the default settings.
- A very small piece can be removed by "Speckle removal". Set it to 0 to keep it.
- This feature is in the app (VectorForge.exe) only, not yet in the Illustrator panel.

## 6. Saving

Press [Save] at the top right to open the format menu (Ctrl+S).

| Format | Use |
| - | - |
| .ai | Adobe Illustrator. The color layers are kept. |
| .svg | Web, Figma, other vector programs |
| .pdf | Print, sharing |
| .eps | Older programs, print shops |
| .zip | All four at once |

Choosing a format opens the Windows "Save As" dialog. [Copy SVG code] is in the same menu.

## 7. Generating images with Higgsfield

Sign in with your Higgsfield account to generate an image and turn it into vectors in one step. No API key is needed.

1. Open the [Higgsfield] tab and press [Sign in to Higgsfield].
2. The Higgsfield sign-in page opens in your default browser. Sign in and press [Allow]; VectorForge connects by itself.
   - If no browser window appears, copy the address shown in the app into your browser's address bar.
3. Once connected, your remaining credits and plan are shown.
4. Type a prompt and, if you like, add reference images with [Add reference files] (up to 10).
5. Check the cost with [Estimate credits], then press [Generate & vectorize].
6. The generated image becomes color-layered vectors right away.

- A paid Higgsfield subscription is required (Higgsfield's condition for connecting outside programs). Credits are taken from the account you signed in with.
- The sign-in is stored encrypted (Windows DPAPI, readable only by this Windows user) in `%LOCALAPPDATA%\VectorForge\higgsfield.dat`. It is refreshed automatically and removed when you press [Sign out].
- The app connects only to Higgsfield's official MCP server (`mcp.higgsfield.ai`) and Higgsfield's sign-in page.

## 8. Illustrator panel

A panel that converts an image inside Illustrator and places the paths in your document.

1. Close Illustrator.
2. Press [Install plugin] at the top of the VectorForge app.
3. Start Illustrator → Window → Extensions → VectorForge.
4. Sign in once with the panel's own Higgsfield button; it stays signed in (separately from the app).

- Supported: Illustrator 2020 (24) or later.
- For manual installation see [plugin/README.md](../plugin/README.md) (Korean).

## 9. Conversion rules

How VectorForge places anchors.

- A straight line stays a straight line.
- A circle is made of four points.
- Every corner, and every place a line meets a curve, gets an anchor.
- A curve of about a half circle gets its end points plus one or two points on it; a nearly full circle gets four to six.
- No unnecessary points in the middle of a line or a curve.
- Where layers overlap, neighbors share the same points and the same curves.

The `samples/` folder holds the source image, `.ai`, `.svg` and a picture with the anchors marked for each example.

| Folder | Contents |
| - | - |
| 01-logo | JOYCG logo |
| 02-higgsfield-lighthouse | A lighthouse picture generated with Higgsfield |
| 03-shapes | Test shapes: lines, circles, arcs |

## 10. Troubleshooting

- **No window appears.** Check that Edge or Chrome is installed. With neither, the app opens as a tab in your default browser (address `http://127.0.0.1:47310`).
- **Another program is using port 47310.** VectorForge picks a free port. You may have to sign in to Higgsfield once more.
- **The Higgsfield sign-in page shows an error.** Press the sign-in button again. If it keeps happening, send us the text on that page.
- **An .ai file says no paths were found.** Convert text with "Create Outlines", turn on "Create PDF Compatible File" when saving, and open it again.
- **An .ai file will not open, or looks different.** Some file variants may not be read yet. Tell us which program and version saved it.
- **Starting over.** The app's data is in `%LOCALAPPDATA%\VectorForge`. Deleting it also removes the sign-in.

Contact: joycg@naver.com · https://cafe.naver.com/xxxsky
