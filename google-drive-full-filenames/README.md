# Google Drive Full Filenames

Chrome extension that unwraps truncated Google Drive and Docs filenames **inside the card** so you can read the full name.

It wraps title text and gives cards in the same Docs row a matching information-strip height. The three-dot menu sits beside the visible date in the bottom metadata row. Card width, thumbnails, templates, and the rest of the Docs/Drive layout stay native.

## Modes

Click the extension icon:

- **Always show full name** (default) — names stay wrapped
- **On hover** — wrap only while hovering a file card

## Install (Load unpacked)

1. Open `chrome://extensions`
2. Turn on **Developer mode**
3. Click **Load unpacked**
4. Select this folder (`google-drive-full-filenames`)
5. Reload your Drive/Docs tab after installing or updating

## Files

- `manifest.json` — Manifest V3
- `layout.js` — stable row detection for aligned Docs cards
- `popup.html` / `settings.js` — settings
- `options.html` — same settings via Options
- `content.js` / `content.css` — wrap titles and align each Docs row
