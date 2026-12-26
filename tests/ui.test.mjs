import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { docList, state, t } from '../src/app/state.js';
import { coveragePage } from '../src/ui/pages/coverage.js';
import { fmtSize, knownStrength, strengthMeter } from '../src/ui/format.js';
import { metaRows, quickModal } from '../src/ui/overlays.js';
import { libraryRows } from '../src/ui/pages/library.js';
import { settingsPage } from '../src/ui/pages/settings.js';
import { spotsPage } from '../src/ui/pages/spots.js';
import { view } from '../src/ui/view-state.js';

/* P1-6: no orphaned ARIA roles in quick search, blind-spot tabs or settings. */
test('P1-6 blind-spot tabs are linked to a labelled tabpanel', () => {
  const html = spotsPage();
  assert.match(html, /<div class="tabs" role="tablist" aria-label="[^"]+">/);
  for (const tab of ['open', 'resolved', 'all']) {
    assert.match(html, new RegExp(`id="spots-tab-${tab}"[^>]*role="tab"[^>]*aria-selected="[^"]*"[^>]*aria-controls="spots-panel"`));
  }
  assert.match(html, /id="spots-panel" role="tabpanel" aria-labelledby="spots-tab-(open|resolved|all)"/);
});

test('P1-6 every settings group has an accessible name', () => {
  const html = settingsPage();
  const groups = [...html.matchAll(/role="group"[^>]*>/g)].map(match => match[0]);
  assert.ok(groups.length >= 3);
  assert.ok(groups.every(group => group.includes('aria-label=')), groups.join('\n'));
});

test('P1-6 quick search combobox controls its listbox and active option', () => {
  view.quick = { q: '', sel: 0 };
  const html = quickModal();
  assert.match(html, /role="combobox"[^>]*aria-autocomplete="list"[^>]*aria-expanded="true"[^>]*aria-controls="quick-results"[^>]*aria-activedescendant="quick-option-0"/);
  assert.match(html, /id="quick-results" role="listbox" aria-label="[^"]+"/);
  assert.match(html, /role="option" aria-selected="true"/);
  view.quick = null;
});

/* P1-10: small data and display defects. */
test('P1-10 file sizes are accurate and invalid sizes are honest', () => {
  assert.equal(fmtSize(1023), '1023 B');
  assert.equal(fmtSize(1024), '1.0 KB');
  assert.equal(fmtSize(1025), '1.0 KB');
  assert.equal(fmtSize(1536), '1.5 KB');
  assert.equal(fmtSize(1048576), '1.0 MB');
  assert.equal(fmtSize(NaN), '—');
});

test('P1-10 unknown strength labels never render as raw translation keys', () => {
  assert.equal(knownStrength('strong'), 'strong');
  assert.equal(knownStrength('nonsense'), 'limited');
  assert.equal(strengthMeter('nonsense'), strengthMeter('limited'));
  assert.ok(!strengthMeter('nonsense').includes('strength.nonsense'));
});

test('P1-10 uploaded images are filterable in the library', () => {
  const uploads = state.uploads;
  const previousType = view.libType;
  try {
    state.uploads = [{ id: 'u-img', name: 'scan.png', type: 'img', status: 'processed', chunks: [] }];
    view.libType = 'img';
    assert.ok(libraryRows().some(doc => doc.id === 'u-img'));
    view.libType = 'pdf';
    assert.ok(!libraryRows().some(doc => doc.id === 'u-img'));
  } finally {
    state.uploads = uploads;
    view.libType = previousType;
  }
});

/* P0-10: copy must match behaviour, and counts must agree. */
test('P0-10 coverage and library agree on the document count', () => {
  const count = docList().length;
  assert.ok(count > 0);
  assert.ok(coveragePage().includes(`>${count}<`), 'coverage should report the same docList() count as the library');
});

test('P0-10 live answers have no staged artificial delay', () => {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const source = fs.readFileSync(path.join(root, 'src', 'ui', 'main.js'), 'utf8');
  assert.ok(!/170/.test(source), 'the 4 x 170 ms staged delay must be gone');
});

test('P1-10 a document without a timestamp renders an em dash, not today', () => {
  const rows = metaRows({ type: 'txt', size: 10 });
  assert.match(rows, new RegExp(`<dt>${t('meta.added')}</dt><dd>—</dd>`));
  assert.ok(!rows.includes(new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })));
});
