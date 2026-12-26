import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { parseCSV, parseFile, ocrExtract, textChunks } from '../src/app/parsers.js';
import { AI } from '../src/ai/local.js';
import { OCR_MAX_PAGES } from '../src/constants.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixtures = path.join(root, 'tests', 'fixtures');
const fileFrom = (name, type) => new File([fs.readFileSync(path.join(fixtures, name))], name, { type });

/* Minimal single-entry ZIP with a chosen compression method. */
function zipEntry(name, data, method) {
  const nameBytes = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(method, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBytes.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(method, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBytes.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + nameBytes.length, 12);
  end.writeUInt32LE(local.length + nameBytes.length + data.length, 16);
  return Buffer.concat([local, nameBytes, data, central, nameBytes, end]);
}

test('TXT is split into paragraphs with a paragraph locator', async () => {
  const text = 'First paragraph with a price of 42,800.\n\nSecond paragraph about delivery.';
  const parsed = await parseFile(new File([text], 'notes.txt', { type: 'text/plain' }), 'txt');
  assert.ok(parsed.chunks.length > 0);
  assert.match(parsed.chunks[0].loc.para, /\d+–\d+/);
  assert.match(parsed.chunks[0].lines.join(' '), /42,800/);
});

test('CSV headers are attached to each value', async () => {
  const csv = 'Product;Price\nTerraShield X5;42,800\nSilkWall;27,900';
  const parsed = await parseFile(new File([csv], 'prices.csv', { type: 'text/csv' }), 'csv');
  const text = parsed.chunks.map(chunk => chunk.lines.join(' ')).join(' ');
  assert.match(text, /Product: TerraShield X5/);
  assert.match(text, /Price: 42,800/);
  assert.equal(parsed.info.rows, 3);
});

test('CSV parser handles quoted delimiters', () => {
  const rows = parseCSV('name,note\n"A, B","line ""quoted"""');
  assert.deepEqual(rows[1], ['A, B', 'line "quoted"']);
});

test('XLSX parsing reads sheets, headers and row locations', async () => {
  const parsed = await parseFile(fileFrom('sample.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), 'xlsx');
  assert.ok(parsed.chunks.length > 0);
  const all = parsed.chunks.map(chunk => chunk.lines.join(' ')).join(' ');
  assert.match(all, /TerraShield X5/);
  assert.match(all, /42800/);
  assert.match(all, /SilkWall Interior Matt/);
  assert.equal(parsed.info.sheets, 1);
  const first = parsed.chunks[0];
  assert.equal(first.loc.sheet, 'Prices 2026');
  assert.match(first.loc.rows, /^\d+–\d+$/);
});

test('DOCX parsing extracts paragraph text and preserves section locators', async () => {
  const parsed = await parseFile(fileFrom('sample.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'), 'docx');
  assert.ok(parsed.chunks.length > 0);
  const all = parsed.chunks.map(chunk => chunk.lines.join(' ')).join(' ');
  assert.match(all, /International shipping/);
  assert.match(all, /10-14 business days/);
  assert.ok(parsed.chunks[0].loc.para);
});

test('text chunking keeps sentences together and caps size', () => {
  const paragraphs = Array.from({ length: 8 }, (_, i) => `Paragraph ${i}. `.repeat(20));
  const chunks = textChunks(paragraphs, 'para');
  assert.ok(chunks.length > 1);
  chunks.forEach(chunk => {
    assert.ok(chunk.lines.length > 0);
    assert.ok(chunk.lines.join(' ').length <= 900);
  });
});

test('unsupported files are rejected instead of producing empty passages', async () => {
  await assert.rejects(() => parseFile(new File(['x'], 'thing.bin'), 'bin'), /type/);
});

/* P1-2: parser hardening regressions. */
test('P1-2 CSV delimiter is sniffed over the first non-empty lines', () => {
  const rows = parseCSV('Report 2026\n\nProduct;Price\nTerraShield X5;42,800');
  assert.deepEqual(rows[1], ['Product', 'Price']);
  assert.deepEqual(rows[2], ['TerraShield X5', '42,800']);
});

test('P1-2 malformed ZIP archives fail with a clear error', async () => {
  await assert.rejects(
    () => parseFile(new File(['not a zip'], 'broken.docx'), 'docx'),
    /zip/
  );
});

test('P1-2 a decompression bomb is stopped by the archive budget', async () => {
  const content = 'A'.repeat(31 * 1048576);
  const data = zlib.deflateRawSync(Buffer.from(content));
  const archive = zipEntry('word/document.xml', data, 8);
  await assert.rejects(
    () => parseFile(new File([archive], 'bomb.docx'), 'docx'),
    /archive-limit|decompression-limit/
  );
});

test('P1-2 the committed text-layer PDF fixture parses with page locators', async () => {
  const pdf = new File([fs.readFileSync(path.join(root, 'eval', 'independent', 'thermal.pdf'))], 'thermal.pdf');
  const parsed = await parseFile(pdf, 'pdf');
  assert.ok(parsed.chunks.length > 0);
  assert.equal(parsed.chunks[0].loc.page, 1);
});

test('P1-2 OCR reports the page cap instead of silently skipping pages', async () => {
  const original = AI.ocrPDF;
  AI.ocrPDF = async () => ({ texts: ['recognised page'], pageCount: 20 });
  try {
    const parsed = await ocrExtract(new File(['scan'], 'scan.pdf'), 'pdf');
    assert.equal(parsed.info.pages, 20);
    assert.equal(parsed.info.pagesScanned, 1);
    assert.equal(parsed.info.pageCap, OCR_MAX_PAGES);
  } finally {
    AI.ocrPDF = original;
  }
});
