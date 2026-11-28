import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/* P0-7: compute WCAG 2.1 contrast from the shipped tokens. Screenshots prove
   the rendered pages; this test stops a token edit from silently regressing
   the ratios in either theme. */

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = fs.readFileSync(path.join(root, 'src', 'styles', 'base.css'), 'utf8');

const tokens = selector => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const block = css.match(new RegExp(escaped + '\\s*\\{([^}]*)\\}'));
  assert.ok(block, `missing CSS block for ${selector}`);
  return Object.fromEntries(
    [...block[1].matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/g)].map(match => [match[1], match[2]])
  );
};

const luminance = hex => {
  let value = hex.slice(1);
  if (value.length === 3) value = value.split('').map(char => char + char).join('');
  const channels = value.match(/../g).map(pair => parseInt(pair, 16) / 255)
    .map(channel => channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
};

const ratio = (foreground, background) => {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

const pairs = [
  ['--ink', '--paper'],
  ['--ink-2', '--paper'],
  ['--muted', '--paper'],
  ['--accent-ink', '--accent'],        // accent button
  ['--accent-ink', '--accent-2'],      // accent button hover
  ['--marker', '--marker-bg'],         // highlighted evidence text
  ['--teal', '--teal-soft'],
  ['--warn', '--warn-soft'],
  ['--danger', '--danger-soft'],
  ['--ok', '--ok-soft'],
];

for (const [selector, name] of [[':root', 'light'], [':root[data-theme="dark"]', 'dark']]) {
  test(`P0-7 ${name} theme text and accent pairs meet WCAG AA (>= 4.5:1)`, () => {
    const theme = tokens(selector);
    const resolved = {
      ...theme,
      '--marker': theme['--mark-ink'],
      '--marker-bg': theme['--mark'],
    };
    for (const [foreground, background] of pairs) {
      const value = ratio(resolved[foreground], resolved[background]);
      assert.ok(
        value >= 4.5,
        `${foreground} (${resolved[foreground]}) on ${background} (${resolved[background]}) is ${value.toFixed(2)}:1`
      );
    }
  });
}
