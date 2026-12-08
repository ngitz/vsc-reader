import * as vscode from 'vscode';
import type { ChapterInfo } from '../models/reader';
import type { Library } from '../services/storage';

const command = (id: string, title: string, ...args: unknown[]): vscode.Command => ({
  command: 'vscReader.' + id, title, arguments: args,
});

export class LibraryItem extends vscode.TreeItem {
  constructor(
    label: string,
    icon: string,
    readonly children?: LibraryItem[],
    readonly chapterUrl?: string,
  ) {
    super(label, children?.length ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None);
    this.iconPath = new vscode.ThemeIcon(icon);
  }
}

function chapterItem(chapter: ChapterInfo, kind: 'history' | 'bookmark'): LibraryItem {
  const item = new LibraryItem(chapter.chapterTitle, kind === 'history' ? 'book' : 'bookmark', undefined, chapter.chapterUrl);
  item.contextValue = kind;
  item.description = chapter.novelTitle;
  item.tooltip = chapter.novelTitle + ' · ' + chapter.chapterTitle;
  item.command = command('open', 'Open Chapter', chapter.chapterUrl);
  return item;
}

export class LibraryTree implements vscode.TreeDataProvider<LibraryItem>, vscode.Disposable {
  private readonly changes = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changes.event;

  constructor(private readonly library: () => Library) {}

  refresh(): void { this.changes.fire(); }
  dispose(): void { this.changes.dispose(); }
  getTreeItem(item: LibraryItem): vscode.TreeItem { return item; }

  getChildren(item?: LibraryItem): LibraryItem[] {
    if (item) return item.children ?? [];
    const library = this.library();
    const open = new LibraryItem('Open Chapter', 'link-external');
    open.command = command('open', 'Open Chapter');
    const resume = new LibraryItem('Continue Reading', 'play');
    resume.command = command('resume', 'Resume Reading');
    resume.description = library.history[0]?.chapterTitle;
    const novels = new Map<string, { title: string; items: LibraryItem[] }>();
    for (const chapter of library.history) {
      const novel = novels.get(chapter.novelUrl) ?? { title: chapter.novelTitle, items: [] };
      novel.items.push(chapterItem(chapter, 'history'));
      novels.set(chapter.novelUrl, novel);
    }
    const history = new LibraryItem('Reading History', 'history',
      [...novels.values()].map(novel => new LibraryItem(novel.title, 'library', novel.items)));
    history.contextValue = 'historyGroup';
    const bookmarks = new LibraryItem('Bookmarks', 'bookmark', library.bookmarks.map(chapter => chapterItem(chapter, 'bookmark')));
    const settings = new LibraryItem('Reader Settings', 'settings-gear');
    settings.command = command('openSettings', 'Reader Settings');
    return [open, resume, history, bookmarks, settings];
  }
}
