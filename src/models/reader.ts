export interface ChapterInfo {
  novelTitle: string;
  novelUrl: string;
  chapterTitle: string;
  chapterNumber: string;
  chapterUrl: string;
}

export interface NovelChapter extends ChapterInfo {
  paragraphs: string[];
  previousUrl?: string;
  nextUrl?: string;
}

export interface Position {
  progress: number;
  scrollTop: number;
  scrollRange: number;
}

export interface HistoryEntry extends ChapterInfo, Position {
  lastRead: number;
}

export interface ReaderSettings {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  paragraphSpacing: number;
  maxContentWidth: number;
  paragraphNumbers: boolean;
  progressBar: boolean;
  autoScrollSpeed: number;
  restorePosition: boolean;
  autoAdvance: boolean;
}
