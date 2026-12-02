import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, documentAuthority, entities, keyTerms, lineText, parseAmount, search, stem, tokenize } from '../src/domain/engine.js';
import { CHUNKS, DOCS } from '../src/domain/corpus.js';

const index = buildIndex(CHUNKS.map(chunk => ({ ...chunk, docName: DOCS.find(doc => doc.id === chunk.doc)?.name })));

test('tokenizer drops stopwords and keeps numbers', () => {
  const terms = tokenize('How much does the 10 L pack cost?').map(token => token.raw);
  assert.ok(terms.includes('10'));
  assert.ok(terms.includes('cost'));
  assert.ok(!terms.includes('the'));
  assert.ok(!terms.includes('how'));
});

test('stemming canonicalises price concepts across languages', () => {
  assert.equal(stem('prices'), 'price');
  assert.equal(stem('цены'), 'price');
  assert.equal(stem('баға'), 'price');
});

test('units collapse so 10 L and 10 литров are the same quantity', () => {
  const english = tokenize('10 litre pack').map(token => token.s);
  const russian = tokenize('10 литров').map(token => token.s);
  assert.ok(english.includes('l'));
  assert.ok(russian.includes('l'));
  assert.ok(english.includes('10') && russian.includes('10'));
});

test('a price question is answered from the price list with strong evidence', () => {
  const result = search(index, 'How much does TerraShield X5 cost?', { threshold: 0.6 });
  assert.equal(result.status, 'answer');
  assert.ok(result.hits.length >= 1);
  const text = result.hits[0].chunk.lines[result.hits[0].evidenceLines[0]].join(' ');
  assert.match(text, /42,\s?800/);
  assert.equal(result.strength, 'strong');
});

test('a Kazakh question finds the same passage', () => {
  const result = search(index, 'TerraShield X5 қанша тұрады?', { threshold: 0.6 });
  assert.equal(result.status, 'answer');
  const line = result.hits[0].chunk.lines[result.hits[0].evidenceLines[0]];
  assert.match(line.join(' '), /42[\s,]?800/);
});

test('a transliterated brand name still retrieves the price line', () => {
  const result = search(index, 'Цена ТерраШилд X5', { threshold: 0.6 });
  assert.equal(result.status, 'answer');
  assert.equal(result.hits[0].chunk.id, 'price1');
});

test('a typo in a product name is tolerated when the question has context', () => {
  const result = search(index, 'TerraShiled X5 price', { threshold: 0.6 });
  assert.equal(result.status, 'answer');
  assert.equal(result.hits[0].chunk.id, 'price1');
});

test('a unit variant retrieves the same pack price', () => {
  const result = search(index, 'What does a 10 litre can of TerraShield X5 cost?', { threshold: 0.6 });
  assert.equal(result.status, 'answer');
  assert.equal(result.hits[0].chunk.id, 'price1');
});

test('the engine surfaces a price conflict and prefers the price list', () => {
  const named = CHUNKS.map(chunk => ({
    ...chunk,
    docName: { cat: 'Product_Catalog_2025.pdf', price: 'Price_List_2026.xlsx' }[chunk.doc] || chunk.doc,
  }));
  const namedIndex = buildIndex(named);
  const result = search(namedIndex, 'How much does TerraShield X5 cost?', { threshold: 0.6 });
  assert.equal(result.status, 'answer');
  assert.ok(result.conflict, 'expected a conflict');
  assert.equal(result.conflict.used.value, 42800);
  assert.equal(result.conflict.other.value, 40900);
  assert.match(result.conflict.used.docName, /Price_List/);
});

/* P0-4: the old detector only parsed tenge, corrupted decimals and treated
   every uploaded filename as catalog-authoritative. */
test('P0-4 amounts parse every supported currency and preserve decimals', () => {
  assert.deepEqual(parseAmount('Price: $42,800.50'), { value: 42800.5, currency: 'USD' });
  assert.deepEqual(parseAmount('1 250 ₽'), { value: 1250, currency: 'RUB' });
  assert.deepEqual(parseAmount('42 800 ₸'), { value: 42800, currency: 'KZT' });
  assert.deepEqual(parseAmount('€19.99'), { value: 19.99, currency: 'EUR' });
});

test('P0-4 two different products in one query are not reported as a price conflict', () => {
  const chunks = [
    { id: 'a', doc: 'a', docName: 'Price_List_2026.csv', lines: [['Alpha: $100', 'Alpha: $100']] },
    { id: 'b', doc: 'b', docName: 'Price_List_2026.csv', lines: [['Beta: $200', 'Beta: $200']] },
  ];
  const result = search(buildIndex(chunks), 'How much does Alpha cost?', { threshold: 0.6 });
  assert.equal(result.status, 'answer');
  assert.equal(result.conflict, null);
});

test('P0-4 an unknown filename gets no authority boost', () => {
  assert.equal(documentAuthority({ docName: 'random-notes.txt' }), 0);
  assert.equal(documentAuthority({ docName: 'Product_Catalog_2025.pdf' }), 2);
  assert.equal(documentAuthority({ docName: 'Price_List_2026.xlsx' }), 3);
  const chunks = [
    { id: 'u', doc: 'u', docName: 'random-notes.txt', lines: [['Alpha: $100', 'Alpha: $100']] },
    { id: 'p', doc: 'p', docName: 'Price_List_2026.csv', lines: [['Alpha: $120', 'Alpha: $120']] },
  ];
  const result = search(buildIndex(chunks), 'How much does Alpha cost?', { threshold: 0.6 });
  assert.equal(result.status, 'answer');
  /* Authority 0 excludes the unknown document from conflict candidates: an
     arbitrary upload can no longer masquerade as a catalog-level source. */
  assert.equal(result.conflict, null);
});

test('comparison questions are refused rather than answered with one side', () => {
  const result = search(index, 'What is the difference between TerraShield X5 and SilkWall Interior Matt?', { threshold: 0.6 });
  assert.equal(result.status, 'abstain');
  assert.equal(result.reason, 'comparison');
});

test('an unknown topic is refused instead of guessed', () => {
  const result = search(index, 'Do you offer installment payment?', { threshold: 0.6 });
  assert.equal(result.status, 'abstain');
  assert.ok(['no-match', 'low-coverage'].includes(result.reason));
});

test('a different pack size is refused by the identifier guard', () => {
  const result = search(index, 'What is the coverage of MetalGuard 3-in-1 for a 5 kg pack?', { threshold: 0.6 });
  assert.equal(result.status, 'abstain');
  assert.equal(result.reason, 'identifier-mismatch');
  assert.deepEqual(result.missing, ['5']);
});

test('a pack size that does not exist is refused rather than extrapolated', () => {
  const result = search(index, 'How much is a 20 L pack of TerraShield X5?', { threshold: 0.6 });
  assert.equal(result.status, 'abstain');
  assert.ok(result.missing.includes('20'));
});

/* Regression: the identifier guard must scan the whole cited passage. A
   passage commonly names the product on one line and answers on the next;
   narrowing the guard to the winning line alone made four curated questions
   abstain (79/87) even though the cited passage contains every identifier. */
test('the identifier guard accepts a passage that names the product on another line', () => {
  const cases = [
    ['Is MetalGuard 3-in-1 compatible with AquaPrime 100?', 0, ['comp3', 'cat3']],
    ['MetalGuard 3-in-1 совместим с AquaPrime 100?', 1, ['comp3', 'cat3']],
    ['MetalGuard 3-in-1 AquaPrime 100-мен үйлесімді ме?', 2, ['comp3', 'cat3']],
    ['Каков рекомендуемый способ нанесения TerraShield X5?', 1, ['spec1']],
  ];
  for (const [q, lang, expected] of cases) {
    const result = search(index, q, { threshold: 0.6, lang });
    assert.equal(result.status, 'answer', `expected an answer for "${q}" (got ${result.reason})`);
    assert.ok(expected.includes(result.hits[0].chunk.id), `"${q}" cited ${result.hits[0].chunk.id}, expected one of ${expected.join(', ')}`);
  }
});

/* P1-3: fuzzy aliases live in term.keys, so a near-miss code used to satisfy
   the guard. Only the exact stem may satisfy it. */
test('a one-character typo in an alphanumeric code is refused by the identifier guard', () => {
  const synthetic = buildIndex([
    {
      id: 'lot1',
      doc: 'lot',
      docName: 'warehouse-log.csv',
      lines: [['Batch aqc4471 is approved for warehouse use.', 'Партия aqc4471 одобрена для склада.']],
    },
  ]);
  const exact = search(synthetic, 'Is batch aqc4471 approved?', { threshold: 0.4 });
  assert.equal(exact.status, 'answer', 'the exact code must still be answerable');
  const typo = search(synthetic, 'Is batch aqc4472 approved?', { threshold: 0.4 });
  assert.equal(typo.status, 'abstain');
  assert.equal(typo.reason, 'identifier-mismatch');
  assert.deepEqual(typo.missing, ['aqc4472']);
});

/* A passage-scope guard alone is too weak: the 20 L identifier can live on a
   sibling line while the money-bearing line quotes a different variant. */
test('a 20 L price question never quotes the 10 L price in the same passage', () => {
  const mixed = buildIndex([
    {
      id: 'mixed',
      doc: 'mixed',
      docName: 'Price_List_2026.csv',
      lines: [
        ['TerraShield X5 20 L pack — price on request.', 'TerraShield X5 20 л — цена по запросу.'],
        ['The TerraShield X5 10 L pack costs $100.', 'TerraShield X5 10 л стоит $100.'],
      ],
    },
  ]);
  const q = 'How much does the TerraShield X5 20 L pack cost?';
  const result = search(mixed, q, { threshold: 0.6 });
  if (result.status === 'answer') {
    const shown = lineText(result.hits[0].chunk, result.hits[0].best.i, 0);
    assert.match(shown, /20 L/, `cited the wrong variant: ${shown}`);
    assert.ok(!shown.includes('$100'), `must never return $100 for a 20 L question: ${shown}`);
  } else {
    assert.equal(result.status, 'abstain');
    assert.equal(result.reason, 'identifier-mismatch');
    assert.equal(result.hits.length, 0, 'no evidence line may be cited for the wrong variant');
    assert.ok(!('answer' in result), 'an abstention must not expose an answer');
  }
});

/* The exact opposite case: a heading carries the variant identifier, and the
   following line is the answer for that same product and variant. */
test('a variant identifier in a heading supports the answer line below it', () => {
  const headed = buildIndex([
    {
      id: 'spec',
      doc: 'spec',
      docName: 'Technical_Specifications.pdf',
      lines: [
        ['TerraShield X5 20 L pack:', 'TerraShield X5 20 л:'],
        ['Application method: two coats by roller or brush. Do not dilute.', 'Способ нанесения: два слоя валиком или кистью. Не разбавлять.'],
      ],
    },
  ]);
  const result = search(headed, 'What is the application method for TerraShield X5 20 L pack?', { threshold: 0.2 });
  assert.equal(result.status, 'answer', `unexpected ${result.reason}`);
  assert.equal(result.hits[0].chunk.id, 'spec');
  assert.match(lineText(result.hits[0].chunk, result.hits[0].best.i, 0), /two coats/i);
});

test('entities and key terms come from the text, never from a template', () => {
  const values = entities(CHUNKS);
  assert.ok(values.products.length > 0);
  assert.ok(values.amounts.some(amount => amount.includes('₸')));
  const terms = keyTerms(CHUNKS, 6);
  assert.equal(terms.length, 6);
  assert.ok(terms.every(term => typeof term === 'string' && term.length > 0));
});

test('an empty index refuses cleanly', () => {
  const empty = buildIndex([]);
  const result = search(empty, 'anything', {});
  assert.equal(result.status, 'abstain');
});
