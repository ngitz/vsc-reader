import type { ChapterInfo, HistoryEntry, Position } from '../models/reader';
import { chapterUrl } from '../utils/url';

interface State {
  version: 1;
  history: HistoryEntry[];
  bookmarks: ChapterInfo[];
}

interface StateStore {
  get(key: string): unknown;
  update(key: string, value: unknown): Thenable<void>;
}

const key = 'vscReader.library.v1';
const emptyPosition: Position = { progress: 0, scrollTop: 0, scrollRange: 0 };
const chapterFields = ['novelTitle', 'novelUrl', 'chapterTitle', 'chapterNumber', 'chapterUrl'] as const;

function isChapter(value: unknown): value is ChapterInfo {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  if (!chapterFields.every(field => typeof row[field] === 'string')) return false;
  try {
    return chapterUrl(row.chapterUrl as string).href === row.chapterUrl;
  } catch {
    return false;
  }
}

function info({ novelTitle, novelUrl, chapterTitle, chapterNumber, chapterUrl }: ChapterInfo): ChapterInfo {
  return { novelTitle, novelUrl, chapterTitle, chapterNumber, chapterUrl };
}

function bounded(value: unknown, max = Number.MAX_SAFE_INTEGER): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;
}

export class Library {
  private state: State;
  private pending: Promise<void> = Promise.resolve();

  constructor(
    private readonly store: StateStore,
    private readonly limit: () => number,
    private readonly changed: () => void,
  ) {
    const raw = store.get(key) as Partial<State> | undefined;
    const history = raw?.version === 1 && Array.isArray(raw.history) ? raw.history.filter(isChapter) : [];
    const bookmarks = raw?.version === 1 && Array.isArray(raw.bookmarks) ? raw.bookmarks.filter(isChapter) : [];
    this.state = {
      version: 1,
      history: history.map(row => ({
        ...info(row),
        lastRead: bounded(row.lastRead),
        progress: bounded(row.progress, 1),
        scrollTop: bounded(row.scrollTop),
        scrollRange: bounded(row.scrollRange),
      })).sort((a, b) => b.lastRead - a.lastRead),
      bookmarks: bookmarks.map(info),
    };
    this.state.history = [...new Map(this.state.history.slice().reverse().map(row => [row.chapterUrl, row])).values()]
      .sort((a, b) => b.lastRead - a.lastRead)
      .slice(0, this.limit());
    this.state.bookmarks = [...new Map(this.state.bookmarks.map(row => [row.chapterUrl, row])).values()];
  }

  get history(): readonly HistoryEntry[] { return this.state.history; }
  get bookmarks(): readonly ChapterInfo[] { return this.state.bookmarks; }

  position(url: string): Position {
    return this.history.find(row => row.chapterUrl === url) ?? emptyPosition;
  }

  record(chapter: ChapterInfo): Promise<void> {
    const { progress, scrollTop, scrollRange } = this.position(chapter.chapterUrl);
    const row = { ...info(chapter), progress, scrollTop, scrollRange, lastRead: Date.now() };
    return this.save({
      ...this.state,
      history: [row, ...this.history.filter(item => item.chapterUrl !== row.chapterUrl)].slice(0, this.limit()),
    });
  }

  savePosition(url: string, position: Position): Promise<void> {
    if (!this.history.some(row => row.chapterUrl === url)) return this.pending;
    return this.save({
      ...this.state,
      history: this.history.map(row => row.chapterUrl === url ? { ...row, ...position } : row),
    }, false);
  }

  trimHistory(): Promise<void> {
    return this.save({ ...this.state, history: this.state.history.slice(0, this.limit()) });
  }

  removeHistory(url: string): Promise<void> {
    return this.save({ ...this.state, history: this.history.filter(row => row.chapterUrl !== url) });
  }

  clearHistory(): Promise<void> { return this.save({ ...this.state, history: [] }); }

  isBookmarked(url: string): boolean { return this.bookmarks.some(row => row.chapterUrl === url); }

  toggleBookmark(chapter: ChapterInfo): Promise<void> {
    if (this.isBookmarked(chapter.chapterUrl)) return this.removeBookmark(chapter.chapterUrl);
    return this.save({ ...this.state, bookmarks: [info(chapter), ...this.bookmarks] });
  }

  removeBookmark(url: string): Promise<void> {
    return this.save({ ...this.state, bookmarks: this.bookmarks.filter(row => row.chapterUrl !== url) });
  }

  private save(state: State, refresh = true): Promise<void> {
    this.state = state;
    if (refresh) this.changed();
    const write = () => this.store.update(key, state);
    this.pending = this.pending.then(write, write);
    return this.pending;
  }
}
