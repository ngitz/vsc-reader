import axios from 'axios';
import { loadBuffer, type CheerioAPI } from 'cheerio';
import type { NovelChapter } from '../models/reader';
import { chapterUrl } from '../utils/url';
import type { NovelSource } from './novel-source';

function navigation($: CheerioAPI, selector: string, url: URL): string | undefined {
  for (const node of $(selector).toArray()) {
    const href = $(node).attr('href')?.trim();
    if (!href || href.startsWith('#')) continue;
    try {
      const target = chapterUrl(href, url.href);
      if (target.pathname !== url.pathname && target.pathname.split('/')[1] === url.pathname.split('/')[1]) {
        return target.href;
      }
    } catch {
      // The source may leave disabled controls or unrelated links in the markup.
    }
  }
}

export function parseChapter(html: Buffer, url: URL): NovelChapter {
  const $ = loadBuffer(html, { encoding: { defaultEncoding: 'UTF-8' } });
  const content = $('#chapter-c, .chapter-c, #chapter-content, .chapter-content').first();
  content.find('script, style, iframe, noscript, template, object, embed, img, svg, nav, form, button, ins, [hidden], [aria-hidden=true], [data-ad], .ads, .adsbygoogle, .advertisement, .ads-holder, .chapter-nav').remove();
  content.find('br').replaceWith('\n');
  content.find('p, div, blockquote, li, h2, h3, pre').each((_index, node) => {
    $(node).before('\n\n').after('\n\n');
  });
  const paragraphs = content.text().replace(/\r\n?/g, '\n').split(/\n[\t ]*\n+/)
    .map(paragraph => paragraph.trim()).filter(Boolean);
  if (!paragraphs.length) {
    throw new Error('Chapter text was unavailable. The site may have changed its layout or restricted access.');
  }
  const [, slug, chapterSlug] = url.pathname.split('/');
  const chapterNumber = chapterSlug.slice('chuong-'.length);
  const novel = $('a.truyen-title, .truyen-title, .novel-title').first();
  return {
    novelTitle: novel.text().trim() || slug.replace(/-/g, ' '),
    novelUrl: new URL('/' + slug + '/', url).href,
    chapterTitle: $('.chapter-title, #chapter-title').first().text().trim() || 'Chương ' + chapterNumber,
    chapterNumber,
    chapterUrl: url.href,
    paragraphs,
    previousUrl: navigation($, '#prev_chap, a[rel~=prev]', url),
    nextUrl: navigation($, '#next_chap, a[rel~=next]', url),
  };
}

export const truyenFull: NovelSource = {
  validate: chapterUrl,
  async fetch(url, signal) {
    let target = chapterUrl(url.href);
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(12_000)]);
    for (let hop = 0; hop <= 4; hop++) {
      const response = await axios.get<Buffer>(target.href, {
        signal: deadline,
        timeout: 12_000,
        maxRedirects: 0,
        maxContentLength: 5 * 1024 * 1024,
        responseType: 'arraybuffer',
        validateStatus: () => true,
        headers: { Accept: 'text/html,application/xhtml+xml' },
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const destination: unknown = response.headers.location;
        if (typeof destination !== 'string' || !destination.trim()) throw new Error('The site returned an incomplete redirect.');
        target = chapterUrl(destination, target.href);
        continue;
      }
      if ([401, 403, 429].includes(response.status)) {
        throw new Error('TruyenFull restricted access (HTTP ' + response.status + '). Try again later or open the chapter in your browser.');
      }
      if (response.status !== 200) throw new Error('TruyenFull returned HTTP ' + response.status + '.');
      if (!/^(text\/html|application\/xhtml\+xml)(?:;|$)/i.test(String(response.headers['content-type'] ?? ''))) {
        throw new Error('TruyenFull did not return an HTML chapter.');
      }
      return parseChapter(response.data, target);
    }
    throw new Error('TruyenFull redirected too many times.');
  },
};
