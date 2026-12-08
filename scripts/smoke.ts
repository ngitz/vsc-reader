import { truyenFull } from '../src/sources/truyenfull';

async function smoke(): Promise<void> {
  const input = process.argv[2];
  if (!input) throw new Error('Pass a chapter URL to npm run smoke -- <url>.');
  const result = await truyenFull.fetch(truyenFull.validate(input), new AbortController().signal);
  console.log(JSON.stringify({
    novel: result.novelTitle,
    chapter: result.chapterTitle,
    number: result.chapterNumber,
    paragraphs: result.paragraphs.length,
    previous: result.previousUrl,
    next: result.nextUrl,
  }, null, 2));
}

smoke().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
