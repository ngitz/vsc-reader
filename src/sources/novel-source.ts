import type { NovelChapter } from '../models/reader';

export interface NovelSource {
  validate(input: string, base?: string): URL;
  fetch(url: URL, signal: AbortSignal): Promise<NovelChapter>;
}
