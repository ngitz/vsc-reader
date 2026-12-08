import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Library } from '../src/services/storage';

function chapter(number: number) {
  return {
    novelTitle: 'Tiểu thuyết Việt',
    novelUrl: 'https://truyenfull.live/vi-du/',
    chapterTitle: 'Chương ' + number,
    chapterNumber: String(number),
    chapterUrl: 'https://truyenfull.live/vi-du/chuong-' + number + '/',
  };
}

function fixture() {
  let value: unknown;
  let changes = 0;
  const store = {
    get: () => value,
    async update(_key: string, next: unknown) { value = structuredClone(next); },
  };
  return {
    store,
    library: new Library(store, () => 2, () => changes++),
    changes: () => changes,
  };
}

test('deduplicates chapters, enforces history limit and resumes the latest entry', async () => {
  const { library } = fixture();
  await library.record(chapter(1));
  await library.record(chapter(2));
  await library.record(chapter(1));
  await library.record(chapter(3));
  assert.deepEqual(library.history.map(row => row.chapterNumber), ['3', '1']);
  await library.removeHistory(chapter(3).chapterUrl);
  assert.equal(library.history[0].chapterNumber, '1');
  await library.clearHistory();
  assert.equal(library.history.length, 0);
});

test('serializes progress, history and bookmark writes and reloads saved position', async () => {
  const { library, store, changes } = fixture();
  const first = chapter(1);
  const position = { progress: 0.6, scrollTop: 420, scrollRange: 700 };
  await Promise.all([library.record(first), library.savePosition(first.chapterUrl, position), library.toggleBookmark(first)]);
  assert.equal(changes(), 2);
  const reopened = new Library(store, () => 2, () => {});
  assert.equal(reopened.history[0].progress, position.progress);
  assert.equal(reopened.position(first.chapterUrl).scrollTop, 420);
  assert.equal(reopened.isBookmarked(first.chapterUrl), true);
  await reopened.toggleBookmark(first);
  assert.equal(reopened.isBookmarked(first.chapterUrl), false);
  await reopened.toggleBookmark(first);
  await reopened.clearHistory();
  await reopened.savePosition(first.chapterUrl, position);
  assert.equal(reopened.history.length, 0);
  assert.equal(reopened.bookmarks.length, 1);
  await reopened.removeBookmark(first.chapterUrl);
  assert.equal(reopened.bookmarks.length, 0);
});

test('recovers from malformed saved state', async () => {
  const { store } = fixture();
  await store.update('', { version: 1, history: [null, {}, { ...chapter(2), progress: -1, lastRead: 'bad' }], bookmarks: {} });
  const library = new Library(store, () => 2, () => {});
  assert.equal(library.history.length, 1);
  assert.equal(library.history[0].progress, 0);
  assert.equal(library.history[0].lastRead, 0);
  assert.equal(library.bookmarks.length, 0);
});
