import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHUNKS } from '../src/domain/corpus.js';

/* P1-1: persisted state is untrusted input. Each case gets a fresh module
   instance so the store is read at import time with the seeded payload. */
const KEY = 'synoptik.state.v1';
class MemoryStorage {
  constructor(seed = {}) {
    this.data = new Map(Object.entries(seed));
  }
  getItem(key) {
    return this.data.has(key) ? this.data.get(key) : null;
  }
  setItem(key, value) {
    this.data.set(key, String(value));
  }
  removeItem(key) {
    this.data.delete(key);
  }
  clear() {
    this.data.clear();
  }
}

globalThis.localStorage = new MemoryStorage();
globalThis.sessionStorage = new MemoryStorage();
const fresh = suffix => import(`../src/app/state.js?case=${suffix}`);

test('P1-1 corrupt stores recover with typed defaults', async () => {
  localStorage.setItem(KEY, JSON.stringify({
    version: 1,
    lang: 9,
    theme: 'unknown',
    history: 42,
    gaps: [null, {}],
    feedback: 'nope',
    removed: [1, 'cat'],
    uploads: 'broken',
    liveTop: [],
    settings: { threshold: 99, maxSources: 'x', details: 'no', ai: 1, endpoint: 7 },
  }));
  const { state } = await fresh('corrupt');
  assert.equal(state.version, 2);
  assert.equal(state.lang, 0);
  assert.equal(state.theme, 'system');
  assert.deepEqual(state.history, []);
  assert.deepEqual(state.uploads, []);
  assert.deepEqual(state.removed, ['cat']);
  assert.deepEqual(state.feedback, {});
  assert.equal(state.settings.threshold, 0.6);
  assert.equal(state.settings.maxSources, 3);
  assert.equal(state.settings.details, true);
  assert.equal(state.settings.ai, false);
  assert.equal(state.settings.endpoint, '');
});

test('P1-1 legacy v1 stores migrate without losing valid fields', async () => {
  localStorage.setItem(KEY, JSON.stringify({
    lang: 1,
    theme: 'dark',
    history: [{ q: 'old question', ts: 1 }],
    settings: { threshold: 0.75, scripted: false },
  }));
  const { state } = await fresh('legacy');
  assert.equal(state.version, 2);
  assert.equal(state.lang, 1);
  assert.equal(state.theme, 'dark');
  assert.equal(state.history[0].q, 'old question');
  assert.equal(state.settings.threshold, 0.75);
  assert.equal(state.settings.scripted, false);
});

test('P1-1 allChunks never mutates the shared corpus', async () => {
  localStorage.clear();
  const { allChunks } = await fresh('clone');
  const before = JSON.stringify(CHUNKS.map(chunk => chunk.lines));
  const chunks = allChunks();
  assert.ok(chunks.length > 0);
  for (const chunk of chunks) {
    if (Array.isArray(chunk.lines[0])) chunk.lines[0][0] = 'MUTATED';
    else chunk.lines[0] = 'MUTATED';
  }
  assert.equal(JSON.stringify(CHUNKS.map(chunk => chunk.lines)), before);
});

test('P1-1 full spreadsheet rows survive a successful save and reload', async () => {
  sessionStorage.clear();
  const row = 'Column: ' + 'x'.repeat(580) + ' | Final cell: retained';
  localStorage.setItem(KEY, JSON.stringify({ uploads: [{ id: 'sheet', chunks: [{ lines: [[row]] }] }] }));
  const { save } = await fresh('long-row');
  assert.equal(save(), true);
  const { state } = await fresh('long-row-reload');
  assert.equal(state.uploads[0].chunks[0].lines[0][0], row);
  assert.equal(state.storageWarning, false);
});

test('P1-1 quota recovery saves a compact copy without clipping the live uploads', async () => {
  sessionStorage.clear();
  localStorage.setItem(KEY, JSON.stringify({
    version: 2,
    history: Array.from({ length: 100 }, (_, index) => ({ q: `q${index}`, ts: index })),
    uploads: [{
      id: 'u1',
      name: 'big.txt',
      status: 'processed',
      chunks: [{ id: 'u1-1', lines: [['x'.repeat(4000)]] }],
    }],
  }));
  const originalSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = (key, value) => {
    if (value.length > 3000) throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
    originalSetItem(key, value);
  };
  try {
    const { state, save } = await fresh('quota');
    assert.equal(save(), true);
    assert.equal(state.storageWarning, true);
    assert.equal(state.history.length, 100);
    assert.equal(state.uploads[0].chunks[0].lines[0][0].length, 4000);
    const saved = JSON.parse(localStorage.getItem(KEY));
    assert.equal(saved.storageWarning, true);
    assert.equal(saved.history.length, 20);
    assert.equal(saved.uploads[0].chunks[0].lines[0][0].length, 500);
  } finally {
    localStorage.setItem = originalSetItem;
  }
});

test('P1-1 the theme bootstrap and the runtime share one storage key', () => {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const shell = fs.readFileSync(path.join(root, 'build.mjs'), 'utf8');
  const theme = fs.readFileSync(path.join(root, 'src', 'theme-init.js'), 'utf8');
  const source = fs.readFileSync(path.join(root, 'src', 'app', 'state.js'), 'utf8');
  assert.match(shell, /data-store-key="\$\{STORE_KEY\}"/);
  assert.match(theme, /dataset\.storeKey/);
  assert.match(source, /from '\.\.\/constants\.js'/);
});
