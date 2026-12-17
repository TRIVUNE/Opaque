# Look

Opaque draws VS Code with Cursor's colours. The default theme, Opaque Classic, has window chrome `#141414` and editor `#191919`.

## Sub-features

- `look-chrome` the window chrome (title bar, activity bar, status bar area) is `#141414`.
- `look-editor` the editor background is `#191919`.
- `look-tokens` `look/tokens.css` sets VS Code's heading sizes and shadows to Cursor's; the command palette draws Cursor's xl shadow.

## How to get to it (user POV)

- Open Opaque with the default theme. Nothing to click.

## Driving it with Playwright

Preconditions:

- A fresh instance from `start.ps1` (default theme: the seed does not set one) with `demo.ts` open.

- **Capture.** `shot(page, 'look')`. The screenshot is at 2x device pixel ratio.
- **Sample.** Read the PNG pixels at a point inside the editor and a point in the title bar (decode it with a small PNG reader already in `node_modules`, for example `pngjs`, if present; otherwise sample with `page.evaluate` on a canvas drawn from the screenshot). Convert the RGB to hex.
- **Proof.** The chrome pixel is `#141414` and the editor pixel is `#191919`.

## Gotchas

- Journey `look.ts` reads computed colours and variables instead of sampling pixels: a 12 % shadow on `#191919` is too faint to sample.
- Sample at 2x coordinates: a point at CSS pixel (x, y) is at (2x, 2y) in the PNG.
- Sample flat areas, away from text, borders and the cursor line highlight.
- Anti-aliasing at edges gives other colours: take the pixel from the middle of an empty region.
