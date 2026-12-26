import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { composeDirect, plainAnswer, remoteAsk, resolveQuestion, resolveQuestionAsync, validEndpoint } from '../src/app/ask.js';
import { citeStr, state, t } from '../src/app/state.js';
import { AI } from '../src/ai/local.js';

/* P0-1: the scripted demo used to hide empty live detail bullets. */
test('P0-1 live answers have non-empty, distinct detail bullets and a clean copy', () => {
  state.settings.scripted = false;
  const q = 'How much does TerraShield X5 cost?';
  const result = resolveQuestion(q);
  assert.equal(result.kind, 'extractive');
  const { direct, details } = composeDirect(result);
  assert.ok(direct.trim().length > 0);
  assert.ok(details.length > 0, 'expected at least one detail bullet');
  assert.ok(details.every(text => typeof text === 'string' && text.trim().length > 0));
  assert.equal(new Set(details).size, details.length, 'detail bullets must be distinct');
  assert.ok(!details.includes(direct), 'the direct line must not be repeated as a bullet');
  const copy = plainAnswer({ q, result }, t, citeStr);
  assert.ok(!copy.includes('undefined'));
  assert.ok(copy.includes('• ' + details[0]));
});

/* P0-2: the README backend contract and its failure modes. */
test('P0-2 the remote contract renders backend doc/location and refuses bad payloads', async () => {
  const received = [];
  const valid = {
    status: 'answer',
    answer: 'Audited excerpt',
    details: ['First detail', 'Second detail'],
    strength: 'moderate',
    citations: [{ doc: 'Audit.pdf', location: 'p. 4', excerpt: 'Audited excerpt' }],
    ms: 120,
    scanned: 4210,
    coverage: 0.82,
  };
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    received.push(JSON.parse(body));
    res.setHeader('content-type', 'application/json');
    if (req.url === '/hang') return; // never respond: exercises the abort path
    const payload =
      req.url === '/valid' ? valid :
      req.url === '/no-citations' ? { ...valid, citations: [] } :
      req.url === '/string-details' ? { ...valid, details: 'not an array' } :
      { ...valid, status: 'error' };
    res.end(JSON.stringify(payload));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    state.settings.endpoint = base + '/valid';
    const result = await remoteAsk('contract test');
    assert.equal(result.kind, 'remote');
    assert.equal(composeDirect(result).direct, valid.answer);
    assert.deepEqual(composeDirect(result).details, valid.details);
    assert.match(citeStr(result.evidence[0].chunk), /Audit\.pdf.*p\. 4/);
    assert.deepEqual(Object.keys(received[0]).sort(), ['language', 'question', 'threshold']);
    assert.equal(received[0].question, 'contract test');

    for (const path of ['/no-citations', '/string-details', '/bad-status']) {
      state.settings.endpoint = base + path;
      const refused = await remoteAsk('contract test', 500);
      assert.equal(refused.kind, 'abstain', path);
      assert.equal(refused.reason, 'remote', path);
    }
    state.settings.endpoint = base + '/hang';
    const hung = await remoteAsk('contract test', 80);
    assert.equal(hung.kind, 'abstain');
    assert.equal(hung.reason, 'remote');
  } finally {
    state.settings.endpoint = '';
    server.closeAllConnections();
    server.close();
  }
});

test('P0-2 only https or a loopback http endpoint is accepted', () => {
  assert.equal(validEndpoint('https://api.example.com/ask'), true);
  assert.equal(validEndpoint('http://127.0.0.1:4173/contract'), true);
  assert.equal(validEndpoint('http://localhost:4173/contract'), true);
  assert.equal(validEndpoint('http://api.example.com/ask'), false);
  assert.equal(validEndpoint('https://user:pass@api.example.com/ask'), false);
  assert.equal(validEndpoint('not a url'), false);
});

/* P0-3: semantic neighbours may suggest documents, never certify an answer. */
test('P0-3 AI-enabled semantic fallback keeps every abstention guard', async () => {
  const previous = { ai: state.settings.ai, status: AI.runtime.status, embedder: AI.runtime.embedder };
  state.settings.ai = true;
  AI.runtime.status = 'ready';
  AI.runtime.embedder = async texts => texts.map(() => Float32Array.from([1, 0, 0]));
  try {
    const cases = [
      ['What is the coverage of MetalGuard 3-in-1 for a 5 kg pack?', 'identifier-mismatch'],
      ['What is the difference between TerraShield X5 and SilkWall Interior Matt?', 'comparison'],
      ['Do you offer installment payment?', null], // no-match or low-coverage
    ];
    for (const [q, reason] of cases) {
      const result = await resolveQuestionAsync(q);
      assert.equal(result.kind, 'abstain', q);
      if (reason) assert.equal(result.reason, reason, q);
      else assert.ok(['no-match', 'low-coverage'].includes(result.reason), q);
      assert.ok(result.sem, `expected semantic evidence to be consulted for "${q}"`);
      assert.equal(result.evidence.length, 0, q);
    }
  } finally {
    state.settings.ai = previous.ai;
    AI.runtime.status = previous.status;
    AI.runtime.embedder = previous.embedder;
  }
});
