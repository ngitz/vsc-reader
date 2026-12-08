import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import axios, { type AxiosResponse } from 'axios';
import { parseChapter, truyenFull } from '../src/sources/truyenfull';
import { chapterUrl } from '../src/utils/url';
import { escapeHtml } from '../src/utils/html';

const base = 'https://truyenfull.live/vi-du/chuong-859/';
const html = readFileSync('tests/fixtures/chapter.html');

test('normalizes valid chapter URLs and resolves relative navigation', () => {
  assert.equal(chapterUrl(' ' + base.slice(0, -1) + '?campaign=1#top ').href, base);
  assert.equal(chapterUrl('../chuong-860-2/', base).pathname, '/vi-du/chuong-860-2/');
  assert.equal(chapterUrl('//www.truyenfull.live/vi-du/chuong-2.1/', base).hostname, 'www.truyenfull.live');
});

test('rejects malformed URLs, non-chapter paths, and unsafe destinations', () => {
  for (const url of ['broken', 'https://truyenfull.live/', 'http://truyenfull.live/vi-du/chuong-1/',
    'https://truyenfull.live:8080/vi-du/chuong-1/', 'https://evil.example/vi-du/chuong-1/',
    'https://truyenfull.live.evil.example/vi-du/chuong-1/', 'https://name@truyenfull.live/vi-du/chuong-1/',
    'file:///vi-du/chuong-1/', 'https://truyenfull.live/vi-du/chuong-1%2Fskip/']) {
    assert.throws(() => chapterUrl(url), /URL/);
  }
});

test('parses chapter metadata, preserves Vietnamese dialogue and paragraphs, removes clutter', () => {
  const chapter = parseChapter(html, chapterUrl(base));
  assert.equal(chapter.novelTitle, 'Tiểu thuyết Việt');
  assert.equal(chapter.novelUrl, 'https://truyenfull.live/vi-du/');
  assert.equal(chapter.chapterTitle, 'Chương 859: Hội ngộ');
  assert.equal(chapter.chapterNumber, '859');
  assert.equal(chapter.chapterUrl, base);
  assert.deepEqual(chapter.paragraphs, [
    '“Chào bạn!” — cô ấy nói.\n“Bạn khỏe không?”',
    'Đoạn thứ hai & dấu câu.', 'Đoạn ba.', 'Đoạn bốn.',
  ]);
  assert.equal(chapter.previousUrl, 'https://truyenfull.live/vi-du/chuong-857/');
  assert.equal(chapter.nextUrl, 'https://truyenfull.live/vi-du/chuong-861/');
});

test('handles missing navigation and rejects missing chapter text', () => {
  const chapter = parseChapter(Buffer.from('<div class="chapter-content">Text</div><a id="next_chap" href="#"></a>'), chapterUrl(base));
  assert.equal(chapter.previousUrl, undefined);
  assert.equal(chapter.nextUrl, undefined);
  assert.throws(() => parseChapter(Buffer.from('<div id="chapter-c"><script>bad()</script></div>'), chapterUrl(base)), /unavailable/);
});

test('escapes untrusted HTML punctuation', () => {
  assert.equal(escapeHtml(`<&"'>ệ`), '&lt;&amp;&quot;&#39;&gt;ệ');
});

test('checks redirects before making another request', async t => {
  const sequence = [
    { status: 302, headers: { location: '../chuong-861/' } },
    { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, data: html },
    { status: 301, headers: { location: '//evil.example/vi-du/chuong-1/' } },
  ];
  const requests: string[] = [];
  t.mock.method(axios, 'get', async (url: string) => {
    requests.push(url);
    return sequence.shift() as AxiosResponse;
  });
  const signal = new AbortController().signal;
  assert.equal((await truyenFull.fetch(chapterUrl(base), signal)).chapterNumber, '861');
  await assert.rejects(truyenFull.fetch(chapterUrl(base), signal), /supports/);
  assert.deepEqual(requests, [base, 'https://truyenfull.live/vi-du/chuong-861/', base]);
});

test('reports blocked requests without retrying', async t => {
  const get = t.mock.method(axios, 'get', async () => ({ status: 429 }));
  await assert.rejects(truyenFull.fetch(chapterUrl(base), new AbortController().signal), /restricted access.*429/);
  assert.equal(get.mock.callCount(), 1);
});
