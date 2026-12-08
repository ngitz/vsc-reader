const hosts = new Set(['truyenfull.live', 'www.truyenfull.live']);
const chapterPath = /^\/([a-z0-9][a-z0-9-]*)\/chuong-([a-z0-9][a-z0-9-]*|[0-9]+\.[0-9]+)\/?$/i;

export function chapterUrl(input: string, base?: string): URL {
  let url: URL;
  try {
    url = new URL(input.trim(), base);
  } catch {
    throw new Error('Enter a valid TruyenFull chapter URL.');
  }
  if (!hosts.has(url.hostname)) {
    throw new Error('VSC Reader supports truyenfull.live chapter URLs.');
  }
  const match = chapterPath.exec(url.pathname);
  if (url.protocol !== 'https:' || url.port || url.username || url.password || !match) {
    throw new Error('Use an HTTPS TruyenFull URL with a novel and chapter path.');
  }
  return new URL('/' + match[1] + '/chuong-' + match[2] + '/', url.origin);
}
