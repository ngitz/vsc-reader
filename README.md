# VSC Reader

Read TruyenFull novels in a VS Code editor group. Chapters open beside the active editor by default, with independent scrolling and the active VS Code theme.

## Install and read

Requires VS Code Desktop 1.103 or later.

```powershell
code --install-extension .\vsc-reader-1.0.0.vsix
```

1. Open the Command Palette with **Ctrl+Shift+P** and choose **VSC Reader: Open Chapter**.
2. Paste an HTTPS chapter URL from [TruyenFull](https://truyenfull.live/), such as [chapter 859 of Vạn Cổ Chí Tôn](https://truyenfull.live/van-co-chi-ton/chuong-859/).
3. Use the toolbar or bottom controls to navigate. **Auto** scrolls from the current position and pauses when the reader is hidden.
4. Use **VSC Reader: Resume Reading** or the Activity Bar book icon to continue a chapter. The Library view groups history by novel and lists bookmarked chapters. Right-click entries to remove them.

History, saved positions, and bookmarks use VS Code's local extension storage. Preferences live in VS Code user settings.

## Commands

All commands appear under **VSC Reader** in the Command Palette.

| Action | Commands |
| --- | --- |
| Start or continue | Open Chapter, Resume Reading |
| Navigate | Previous Chapter, Next Chapter, Reload Chapter, Open Original Chapter |
| Adjust reading | Toggle Auto Scroll, Increase Font Size, Decrease Font Size, Open Settings |
| Manage the library | Toggle Bookmark, Remove Bookmark, Remove History Item, Clear History, Refresh Sidebar |

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| Alt+Shift+Left / Right | Previous / next chapter |
| Alt+Shift+S | Toggle auto scroll |
| Alt+Shift+= / - | Increase / decrease reader font size |
| Ctrl+K, Ctrl+Alt+R | Resume reading outside the terminal |
| Cmd+K, Cmd+Option+R | Resume reading on macOS outside the terminal |

The first four rows apply while the reader has focus. The toolbar and Command Palette are available if the operating system intercepts a shortcut.

## Settings

Search for **VSC Reader** in VS Code Settings. Setting keys use the prefix `vscReader.`.

| Name | Default | Effect |
| --- | --- | --- |
| `fontFamily` | Editor font | Custom reading font stack |
| `fontSize` | 0 | Font size in pixels, with 0 inheriting the editor size |
| `lineHeight` | 1.8 | Line-height multiplier |
| `paragraphSpacing` | 12 | Space between paragraphs in pixels |
| `maxContentWidth` | 800 | Maximum reading width in pixels |
| `paragraphNumbers` | true | Show logical paragraph numbers |
| `progressBar` | true | Show progress bar |
| `autoScrollSpeed` | 36 | Auto scroll speed in pixels per second, also adjustable in the toolbar |
| `restorePosition` | true | Restore the saved reading position |
| `autoAdvance` | false | Continue to the linked next chapter at the end of auto scroll |
| `historyLimit` | 100 | Number of recent chapters and positions retained |

## Development

Use Node.js 22.13 or later and npm. The production bundle targets the Node 22 extension host. Press **F5** to build and launch an Extension Development Host. No server is required.

```powershell
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm run package
```

The installed VSIX contains the esbuild bundle in `dist/extension.js` and local resources under `media/`. Source adapters in `src/sources/` validate URLs, fetch chapter pages through Axios, and extract text through Cheerio. The webview renders chapter text through the DOM text API. `src/services/` handles preferences and reading state, and `src/providers/` implements the native Library view.

Fixture tests run offline. A live smoke test makes a request to TruyenFull and prints chapter metadata and navigation links.

```powershell
npm run smoke -- https://truyenfull.live/van-co-chi-ton/chuong-859/
```

## Limitations and troubleshooting

- TruyenFull is the only source. Use a direct HTTPS chapter URL containing the novel slug and chapter path.
- Chapters are fetched as needed. A connection is required to reopen an entry.
- If TruyenFull returns a rate limit or access restriction, wait and try again later, or open the chapter in a browser. A layout change can also cause text or navigation to be unavailable.
- If the reader is narrow, widen its editor group or reduce the reader font size. VS Code controls editor-group placement and resizing.
- History removal clears the corresponding saved position. Bookmarks remain available in the Library.
