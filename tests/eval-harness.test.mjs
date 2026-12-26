import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { createServer, safePath } from '../scripts/serve.mjs';

const run = promisify(execFile);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'synoptik-eval-'));

function writeSet(name, content) {
  const file = path.join(temp, name);
  fs.writeFileSync(file, JSON.stringify(content));
  return file;
}

async function evalResult(...args) {
  try {
    const result = await run(process.execPath, [path.join(root, 'scripts', 'evaluate.mjs'), ...args], { cwd: root });
    return { code: 0, ...result };
  } catch (error) {
    return { code: error.code, stdout: error.stdout || '', stderr: error.stderr || '' };
  }
}

/* P1-4: a broken set must fail loudly instead of quietly changing the score. */
test('P1-4 a set with duplicate ids fails eval with a clear message', async () => {
  const file = writeSet('broken.json', {
    corpus: 'demo',
    questions: [
      { id: 'same', q: 'How much does TerraShield X5 cost?', lang: 0, expect: { chunks: ['price1'] } },
      { id: 'same', q: 'Another question', lang: 0, answerable: false },
    ],
  });
  const result = await evalResult('--set', file);
  assert.equal(result.code, 2);
  assert.match(result.stderr, /duplicate id "same"/);
});

test('P1-4 a set cannot be graded against a corpus it does not declare', async () => {
  const file = writeSet('wrong-corpus.json', {
    corpus: 'acme',
    questions: [{ id: 'x', q: 'How much?', lang: 0, answerable: false }],
  });
  const result = await evalResult('--set', file);
  assert.equal(result.code, 2);
  assert.match(result.stderr, /declares corpus "acme"/);
});

test('P1-4 --all with --corpus is rejected instead of silently mixing sets', async () => {
  const result = await evalResult('--all', '--corpus', 'eval/independent');
  assert.equal(result.code, 2);
  assert.match(result.stderr, /--all with --corpus/);
});

test('P1-4 the generated Markdown publishes tag breakdowns', async () => {
  const md = path.join(temp, 'scorecard.md');
  const result = await evalResult('--all', '--md', md);
  assert.equal(result.code, 0, result.stderr);
  assert.match(fs.readFileSync(md, 'utf8'), /## By tag[\s\S]*\| Tag \| Total \| Correct/);
});

test('P1-4 the preview server rejects path traversal', async () => {
  fs.writeFileSync(path.join(temp, 'index.html'), '<!doctype html><title>preview</title>');
  const server = createServer(temp)
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  const request = target => new Promise(resolve => {
    http.get({ host: '127.0.0.1', port, path: target }, response => {
      response.resume();
      response.on('end', () => resolve(response.statusCode));
    });
  });
  try {
    assert.equal(await request('/..%2f..%2fpackage.json'), 403);
    assert.equal(await request('/%2e%2e%2f%2e%2e%2fpackage.json'), 403);
    assert.equal(await request('/does-not-exist'), 404);
    assert.equal(await request('/index.html'), 200);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test('P1-4 corpus chunk ids use relative paths, so same-named files cannot collide', async () => {
  const corpus = path.join(temp, 'corp');
  fs.mkdirSync(path.join(corpus, 'a'), { recursive: true });
  fs.mkdirSync(path.join(corpus, 'b'), { recursive: true });
  fs.writeFileSync(path.join(corpus, 'a', 'notes.txt'), 'Alpha widget price is 100 USD.');
  fs.writeFileSync(path.join(corpus, 'b', 'notes.txt'), 'Beta widget price is 200 USD.');
  const set = writeSet('collision.json', {
    corpus: 'corp',
    questions: [
      { id: 'alpha', q: 'What is the price of Alpha widget?', lang: 0, expect: { chunks: ['a/notes.txt#1'] } },
      { id: 'beta', q: 'What is the price of Beta widget?', lang: 0, expect: { chunks: ['b/notes.txt#1'] } },
    ],
  });
  const json = path.join(temp, 'collision.json.report.json');
  const result = await evalResult('--corpus', corpus, '--set', set, '--json', json,
    '--min-answered', '0', '--max-wrong', '1', '--min-refusal', '0');
  const report = JSON.parse(fs.readFileSync(json, 'utf8'));
  const ids = report.results.flatMap(item => item.hits);
  assert.ok(ids.includes('a/notes.txt#1'), `missing alpha id in ${JSON.stringify(ids)}`);
  assert.ok(ids.includes('b/notes.txt#1'), `missing beta id in ${JSON.stringify(ids)}`);
  assert.equal(result.code, 0, result.stderr);
});
