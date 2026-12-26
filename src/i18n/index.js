import en from './en.js';
import ru from './ru.js';
import kk from './kk.js';

export const DICTS = [en, ru, kk];

/* Endonyms come from the dictionaries, never from a second hard-coded list. */
export const LANGS = [
  { code: 'en', short: 'EN', name: en['lang.name.en'], locale: 'en-GB' },
  { code: 'ru', short: 'RU', name: en['lang.name.ru'], locale: 'ru-RU' },
  { code: 'kk', short: 'KK', name: en['lang.name.kk'], locale: 'kk-KZ' },
];

export function missingKeys() {
  const base = Object.keys(en);
  return DICTS.slice(1).flatMap((dict, i) => base.filter(k => !(k in dict)).map(k => `${LANGS[i + 1].code}:${k}`));
}

export function extraKeys() {
  const base = new Set(Object.keys(en));
  return DICTS.slice(1).flatMap((dict, i) => Object.keys(dict).filter(k => !base.has(k)).map(k => `${LANGS[i + 1].code}:${k}`));
}
