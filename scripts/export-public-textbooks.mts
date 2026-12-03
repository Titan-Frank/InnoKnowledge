#!/usr/bin/env node
// node scripts/export-public-textbooks.mts <artifact> <verified-mapping.json>
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import type { PublicTextbookIndex, PublicTextbookPdfPart } from '../packages/types/src/public-textbooks.ts';

const [artifactArg, mappingArg] = process.argv.slice(2);
if (!artifactArg || !mappingArg) throw new Error('Usage: export-public-textbooks.mts <artifact> <verified-mapping.json>');
const artifact = resolve(artifactArg);
const manifestPath = join(artifact, 'manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const learning = JSON.parse(await readFile(join(artifact, manifest.files.learning), 'utf8'));
const books = new Set(learning.catalog.books.map((book: { book_id: string }) => book.book_id));
const mappings: { book_id: string; pdf: string; pdf_pages: number; pdf_sha256: string }[] = JSON.parse(await readFile(resolve(mappingArg), 'utf8'));
const limit = 24 * 1024 * 1024;
const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const index: PublicTextbookIndex = { version: 1, books: {} };

for (const mapping of mappings) {
  if (!books.has(mapping.book_id)) throw new Error(`Book is not in public catalog: ${mapping.book_id}`);
  const original = await readFile(resolve(mapping.pdf));
  const hash = digest(original);
  if (hash !== mapping.pdf_sha256) throw new Error(`Source checksum mismatch: ${mapping.book_id}`);
  const source = await PDFDocument.load(original);
  const pageCount = source.getPageCount();
  if (pageCount !== mapping.pdf_pages) throw new Error(`Source page count mismatch: ${mapping.book_id}`);
  const directory = `data/textbooks/${hash.slice(0, 16)}`;
  await mkdir(join(artifact, directory), { recursive: true });
  const parts: PublicTextbookPdfPart[] = [];
  async function savePart(start: number, end: number, bytes?: Uint8Array): Promise<void> {
    if (!bytes) {
      const doc = await PDFDocument.create();
      const pages = await doc.copyPages(source, Array.from({ length: end - start + 1 }, (_, i) => start - 1 + i));
      for (const page of pages) doc.addPage(page);
      bytes = await doc.save();
    }
    if (bytes.length > limit) {
      if (start === end) throw new Error(`Single page exceeds Pages limit: ${mapping.book_id} page ${start}`);
      const middle = Math.floor((start + end) / 2);
      await savePart(start, middle);
      await savePart(middle + 1, end);
      return;
    }
    const file = `${directory}/${start}-${end}.pdf`;
    await writeFile(join(artifact, file), bytes);
    parts.push({ file, startPage: start, endPage: end, sha256: digest(bytes) });
  }
  await savePart(1, pageCount, original);
  index.books[mapping.book_id] = { pageCount, sourceSha256: hash, parts };
  console.log(`${mapping.book_id}: ${pageCount} pages, ${parts.length} file(s)`);
}

const indexFile = 'data/textbooks/index.json';
await mkdir(join(artifact, 'data/textbooks'), { recursive: true });
await writeFile(join(artifact, indexFile), JSON.stringify(index, null, 2) + '\n');
manifest.files.textbooks = indexFile;
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log('Exported PDF sources. Run sync-public-viewer.mjs to build the reader and refresh SHA256SUMS.');
