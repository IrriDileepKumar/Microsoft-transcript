# Transcript Extractor for Microsoft Stream

A Chrome extension that adds one-click transcript extraction to Microsoft Stream (SharePoint `stream.aspx`) video pages. Grab the full transcript, copy it to your clipboard, or download it as a `.txt` file — handy for feeding meeting recordings into an LLM for summarization.

## Features

- **One click, no manual scrolling** — automatically opens the transcript panel if it isn't already open, then scrolls through the entire (often virtualized) transcript list to collect every entry, even on long recordings.
- **Copy to clipboard** — formatted with speaker names and turns, ready to paste anywhere.
- **Download as text** — saved as `transcript-<video title>.txt`.
- **Zero configuration** — the extension injects a small floating control panel on any matching Stream page; no setup or accounts required.

## Installation

This extension isn't published to the Chrome Web Store — install it unpacked:

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome (or any Chromium-based browser).
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the project folder.

The extension will activate automatically on any page matching `https://*/*stream.aspx*`.

## Usage

1. Open a Microsoft Stream video that has a transcript.
2. Look for the floating **Copy Transcript** / **Download Transcript** buttons in the top-right corner of the page.
3. Click one:
   - **Copy Transcript** copies the full transcript to your clipboard.
   - **Download Transcript** saves it as a `.txt` file.
4. Click the **X** button to dismiss the control panel.

If the transcript panel isn't open yet, the extension will open it for you before extracting.

## How it works

`content.js` is injected into matching Stream pages, where it:

1. Locates (or opens) the transcript panel (`#OneTranscript`).
2. Scrolls through the panel's virtualized list, collecting each visible entry (`listItem-*` / `sub-entry-*`) until it reaches the bottom, so long transcripts are captured in full even though only a portion is rendered in the DOM at any time.
3. Deduplicates and sorts entries, then formats them by speaker turn.
4. Copies the result to the clipboard or triggers a file download, depending on which button was clicked.

Because it relies on Stream's current DOM structure, the extension may need updates if Microsoft changes the transcript panel's markup.

## Building a release

```sh
./build.sh
```

This zips the extension (excluding dev files like `package.json` and `README.md`) into `build/release-<commit-sha>.zip`, ready to be side-loaded or submitted to a web store.

## Contributing

Issues and pull requests are welcome. If Microsoft changes the Stream UI and the extension stops finding transcript entries, check the selectors in `content.js` (`#OneTranscript`, `listItem-*`, `sub-entry-*`) first — that's the most common point of breakage.

## License

Licensed under the GNU Lesser General Public License v3.0 — see [LICENSE.md](LICENSE.md).
