import * as vscode from 'vscode';
import { Reader, reportError } from './panels/reader';
import { LibraryTree, LibraryItem } from './providers/library-tree';
import { changeFontSize, historyLimit } from './services/settings';
import { Library } from './services/storage';
import { truyenFull } from './sources/truyenfull';

let activeReader: Reader | undefined;

export function activate(context: vscode.ExtensionContext): void {
  const tree = new LibraryTree(() => library);
  const library = new Library(context.globalState, historyLimit, () => tree.refresh());
  const reader = new Reader(context.extensionUri, library, truyenFull);
  activeReader = reader;
  context.subscriptions.push(tree, reader, vscode.window.registerTreeDataProvider('vscReader.library', tree));

  function register(id: string, run: (argument: unknown) => unknown): void {
    context.subscriptions.push(vscode.commands.registerCommand('vscReader.' + id, async (argument: unknown) => {
      try {
        return await run(argument);
      } catch (error) {
        reportError(error);
      }
    }));
  }

  register('open', async argument => {
    const url = typeof argument === 'string' ? argument : await vscode.window.showInputBox({
      title: 'VSC Reader · Open Chapter',
      prompt: 'Enter a TruyenFull chapter URL',
      placeHolder: 'https://truyenfull.live/novel/chuong-1/',
      ignoreFocusOut: true,
      validateInput(value) {
        try {
          truyenFull.validate(value);
          return undefined;
        } catch (error) {
          return error instanceof Error ? error.message : 'Enter a valid chapter URL.';
        }
      },
    });
    if (url) await reader.open(url);
  });
  register('resume', async () => {
    const last = library.history[0];
    if (last) await reader.open(last.chapterUrl);
    else void vscode.window.showInformationMessage('VSC Reader has no saved chapters yet.');
  });
  register('previousChapter', () => {
    if (reader.current?.previousUrl) return reader.open(reader.current.previousUrl);
  });
  register('nextChapter', () => {
    if (reader.current?.nextUrl) return reader.open(reader.current.nextUrl);
  });
  register('reload', () => {
    if (reader.current) return reader.open(reader.current.chapterUrl);
  });
  register('toggleAutoScroll', () => reader.toggleAuto());
  register('increaseFontSize', () => changeFontSize(1));
  register('decreaseFontSize', () => changeFontSize(-1));
  register('openSettings', () => vscode.commands.executeCommand('workbench.action.openSettings', '@ext:' + context.extension.id));
  register('openOriginal', () => {
    if (reader.current) return vscode.env.openExternal(vscode.Uri.parse(truyenFull.validate(reader.current.chapterUrl).href));
  });
  register('toggleBookmark', async () => {
    if (!reader.current) return;
    await library.toggleBookmark(reader.current);
    reader.refreshBookmark();
  });
  register('removeBookmark', async argument => {
    const url = await selectUrl(argument, library.bookmarks, 'Remove a chapter bookmark');
    if (url) await library.removeBookmark(url);
    reader.refreshBookmark();
  });
  register('removeHistory', async argument => {
    const url = await selectUrl(argument, library.history, 'Remove a reading history entry');
    if (url) await library.removeHistory(url);
  });
  register('clearHistory', async () => {
    if (!library.history.length) return;
    const choice = await vscode.window.showWarningMessage('Clear all VSC Reader reading history and saved positions?', { modal: true }, 'Clear History');
    if (choice === 'Clear History') await library.clearHistory();
  });
  register('refreshSidebar', () => tree.refresh());
  context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
    if (event.affectsConfiguration('vscReader')) reader.refreshSettings();
    if (event.affectsConfiguration('vscReader.historyLimit')) void library.trimHistory().catch(reportError);
  }));
}

async function selectUrl(
  argument: unknown,
  chapters: readonly { chapterTitle: string; novelTitle: string; chapterUrl: string }[],
  placeHolder: string,
): Promise<string | undefined> {
  if (argument instanceof LibraryItem) return argument.chapterUrl;
  const choice = await vscode.window.showQuickPick(
    chapters.map(chapter => ({ label: chapter.chapterTitle, description: chapter.novelTitle, url: chapter.chapterUrl })),
    { placeHolder, matchOnDescription: true },
  );
  return choice?.url;
}

export async function deactivate(): Promise<void> {
  activeReader?.dispose();
  await activeReader?.flush();
}
