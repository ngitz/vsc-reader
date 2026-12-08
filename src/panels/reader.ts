import axios from 'axios';
import * as vscode from 'vscode';
import type { NovelChapter, Position } from '../models/reader';
import type { NovelSource } from '../sources/novel-source';
import { changeSpeed, settings } from '../services/settings';
import type { Library } from '../services/storage';
import { readerHtml } from './template';

const actions = new Set([
  'open', 'previousChapter', 'nextChapter', 'reload', 'toggleAutoScroll',
  'increaseFontSize', 'decreaseFontSize', 'openSettings', 'openOriginal', 'toggleBookmark',
]);

export function reportError(error: unknown): void {
  const message = axios.isAxiosError(error)
    ? error.code === 'ECONNABORTED' || error.code === 'ERR_CANCELED'
      ? 'The chapter request timed out.'
      : 'Could not reach TruyenFull. Check your connection and try again.'
    : error instanceof Error ? error.message : 'An unexpected error occurred.';
  void vscode.window.showErrorMessage('VSC Reader: ' + message);
}

export class Reader implements vscode.Disposable {
  private panel?: vscode.WebviewPanel;
  private chapter?: NovelChapter;
  private request?: { url: string; controller: AbortController };
  private revision = 0;
  private initialized = false;
  private failure = '';
  private continueAuto = false;
  private pendingPosition?: { url: string; position: Position };
  private positionTimer?: NodeJS.Timeout;
  private positionDeadline?: NodeJS.Timeout;
  private writes: Promise<void> = Promise.resolve();

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly library: Library,
    private readonly source: NovelSource,
  ) {}

  get current(): NovelChapter | undefined { return this.chapter; }

  private ensurePanel(): vscode.WebviewPanel {
    if (this.panel) {
      this.panel.reveal(this.panel.viewColumn);
      return this.panel;
    }
    const media = vscode.Uri.joinPath(this.extensionUri, 'media');
    const panel = vscode.window.createWebviewPanel('vscReader.reader', 'VSC Reader', vscode.ViewColumn.Beside, {
      enableScripts: true,
      localResourceRoots: [media],
      retainContextWhenHidden: true,
    });
    this.panel = panel;
    panel.iconPath = vscode.Uri.joinPath(media, 'icons', 'book.svg');
    const listener = panel.webview.onDidReceiveMessage((message: unknown) => {
      void this.receive(message).catch(reportError);
    });
    const viewState = panel.onDidChangeViewState(() => {
      this.send({ type: 'visibility', visible: panel.visible });
      if (!panel.visible) {
        this.continueAuto = false;
        void this.flush();
      }
    });
    panel.onDidDispose(() => {
      listener.dispose();
      viewState.dispose();
      this.request?.controller.abort();
      this.request = undefined;
      this.panel = undefined;
      this.chapter = undefined;
      this.initialized = false;
      void this.flush();
    });
    panel.webview.html = readerHtml(panel.webview, media);
    return panel;
  }

  async open(input: string, continueAuto = false): Promise<void> {
    const url = this.source.validate(input);
    if (this.request?.url === url.href) return;
    this.request?.controller.abort();
    const request = { url: url.href, controller: new AbortController() };
    this.request = request;
    const panel = this.ensurePanel();
    this.failure = '';
    this.continueAuto = continueAuto;
    this.send({ type: 'loading', active: true });
    await this.flush();
    try {
      if (this.request !== request) return;
      const chapter = await this.source.fetch(url, request.controller.signal);
      if (this.request !== request || this.panel !== panel) return;
      await this.flush();
      if (this.request !== request || this.panel !== panel) return;
      this.writes = this.library.record(chapter).catch(reportError);
      this.chapter = chapter;
      this.revision++;
      panel.title = chapter.chapterTitle;
      this.sendChapter();
    } catch (error) {
      if (this.request !== request || request.controller.signal.aborted) return;
      this.failure = 'Chapter could not be loaded.';
      this.send({ type: 'error', text: this.failure });
      reportError(error);
    } finally {
      if (this.request === request) {
        this.request = undefined;
        this.send({ type: 'loading', active: false });
      }
    }
  }

  refreshSettings(): void { this.send({ type: 'settings', settings: settings() }); }

  refreshBookmark(): void {
    if (this.chapter) this.send({ type: 'bookmark', active: this.library.isBookmarked(this.chapter.chapterUrl) });
  }

  toggleAuto(): void { this.send({ type: 'toggleAuto' }); }

  async flush(): Promise<void> {
    clearTimeout(this.positionTimer);
    clearTimeout(this.positionDeadline);
    this.positionDeadline = undefined;
    const pending = this.pendingPosition;
    this.pendingPosition = undefined;
    if (pending) this.writes = this.library.savePosition(pending.url, pending.position).catch(reportError);
    await this.writes;
  }

  dispose(): void { this.panel?.dispose(); }

  private send(message: object): void {
    if (this.initialized) void this.panel?.webview.postMessage(message).then(undefined, reportError);
  }

  private sendChapter(): void {
    if (!this.chapter) return;
    this.send({
      type: 'chapter',
      chapter: this.chapter,
      revision: this.revision,
      position: this.library.position(this.chapter.chapterUrl),
      bookmarked: this.library.isBookmarked(this.chapter.chapterUrl),
      continueAuto: this.continueAuto && this.panel?.visible,
      settings: settings(),
    });
  }

  private async receive(value: unknown): Promise<void> {
    if (!value || typeof value !== 'object') return;
    const message = value as Record<string, unknown>;
    switch (message.type) {
      case 'ready':
        this.initialized = true;
        this.refreshSettings();
        this.sendChapter();
        this.send({ type: 'visibility', visible: this.panel?.visible ?? false });
        this.send({ type: 'loading', active: Boolean(this.request) });
        if (this.failure) this.send({ type: 'error', text: this.failure });
        break;
      case 'action':
        if (typeof message.action === 'string' && actions.has(message.action)) {
          await vscode.commands.executeCommand('vscReader.' + message.action);
        }
        break;
      case 'speed':
        if (typeof message.value === 'number' && Number.isInteger(message.value) && message.value >= 5 && message.value <= 250) {
          await changeSpeed(message.value);
        }
        break;
      case 'position': {
        const { progress, scrollTop, scrollRange } = message;
        if (this.chapter && message.revision === this.revision
          && typeof progress === 'number' && progress >= 0 && progress <= 1
          && typeof scrollTop === 'number' && scrollTop >= 0
          && typeof scrollRange === 'number' && scrollRange >= scrollTop && scrollRange <= 100_000_000) {
          this.pendingPosition = { url: this.chapter.chapterUrl, position: { progress, scrollTop, scrollRange } };
          clearTimeout(this.positionTimer);
          this.positionTimer = setTimeout(() => void this.flush(), 350);
          this.positionDeadline ??= setTimeout(() => void this.flush(), 4000);
        }
        break;
      }
      case 'advance':
        if (message.revision === this.revision && this.panel?.visible && !this.request
          && this.chapter?.nextUrl && settings().autoAdvance) {
          await this.open(this.chapter.nextUrl, true);
        }
        break;
    }
  }
}
