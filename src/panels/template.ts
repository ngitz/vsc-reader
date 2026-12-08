import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import { escapeHtml } from '../utils/html';

export function readerHtml(webview: vscode.Webview, media: vscode.Uri): string {
  const nonce = randomBytes(24).toString('base64');
  const resource = (name: string) => escapeHtml(webview.asWebviewUri(vscode.Uri.joinPath(media, name)).toString());
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${escapeHtml(webview.cspSource)}; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none';">
  <link rel="stylesheet" href="${resource('reader.css')}">
  <title>VSC Reader</title>
</head>
<body>
  <header>
    <nav aria-label="Reader toolbar">
      <button data-action="previousChapter" title="Previous chapter (Alt+Shift+Left)" aria-label="Previous chapter" disabled>← <span>Prev</span></button>
      <button data-action="nextChapter" title="Next chapter (Alt+Shift+Right)" aria-label="Next chapter" disabled><span>Next</span> →</button>
      <button id="auto" data-action="toggleAutoScroll" title="Toggle auto scroll (Alt+Shift+S)" aria-pressed="false" disabled>▶ Auto</button>
      <button id="bookmark" data-action="toggleBookmark" title="Toggle chapter bookmark" aria-label="Bookmark chapter" aria-pressed="false" disabled>☆</button>
      <button data-action="reload" title="Reload chapter" aria-label="Reload chapter" disabled>↻</button>
      <button data-action="open" title="Open another chapter" aria-label="Open another chapter">＋</button>
      <button data-action="openOriginal" title="Open original chapter in browser" aria-label="Open original chapter in browser" disabled>↗</button>
      <button data-action="openSettings" title="Reader settings" aria-label="Reader settings">⚙</button>
      <label class="speed">Speed <input id="speed" aria-label="Auto scroll speed in pixels per second" type="number" min="5" max="250" step="1"></label>
    </nav>
    <progress id="bar" aria-label="Reading progress" value="0" max="100"></progress>
    <div id="status" role="status"></div>
  </header>
  <main id="viewport" tabindex="0" aria-label="Chapter reading area">
    <div id="content">
      <article id="chapter" hidden>
        <p id="novel"></p>
        <h1 id="title"></h1>
        <div id="paragraphs" lang="vi"></div>
        <nav class="bottom" aria-label="Chapter navigation">
          <button data-action="previousChapter" disabled>← Previous</button>
          <button data-action="nextChapter" disabled>Next →</button>
        </nav>
      </article>
    </div>
  </main>
  <footer><span id="chapter-label"></span><span id="percentage">0%</span></footer>
  <script nonce="${nonce}" src="${resource('reader.js')}" defer></script>
</body>
</html>`;
}
