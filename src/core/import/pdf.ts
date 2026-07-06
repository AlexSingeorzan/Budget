/**
 * PDF text extraction (browser-only — kept separate so the rest of the core
 * stays runnable in Node tests). Reconstructs visual lines from the PDF text
 * layer by grouping glyph runs with similar Y coordinates, so statement
 * tables flatten into "date description amounts" lines that parse.ts reads.
 */
import * as pdfjs from 'pdfjs-dist';
// Vite resolves ?url to the bundled worker asset.
// @ts-expect-error — Vite asset import has no type declaration
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export async function extractPdfText(data: ArrayBuffer): Promise<string> {
  const doc = await pdfjs.getDocument({ data }).promise;
  const pages: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    type Run = { x: number; y: number; str: string };
    const runs: Run[] = [];
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const [, , , , x, y] = item.transform as number[];
      runs.push({ x, y, str: item.str });
    }
    // Group into lines: same line if Y within 3 units.
    runs.sort((a, b) => b.y - a.y || a.x - b.x);
    const lines: Run[][] = [];
    for (const run of runs) {
      const line = lines[lines.length - 1];
      if (line && Math.abs(line[0].y - run.y) <= 3) line.push(run);
      else lines.push([run]);
    }
    pages.push(
      lines
        .map((line) =>
          line
            .sort((a, b) => a.x - b.x)
            .map((r) => r.str)
            .join('  '),
        )
        .join('\n'),
    );
    page.cleanup();
  }
  await doc.destroy();
  return pages.join('\n');
}
