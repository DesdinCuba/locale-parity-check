// Copyright (c) 2026 D&C Capital Holdings 1M LLC. MIT License (see LICENSE).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { flatten, loadLocales, placeholders, compare, formatReport } = require('../src/index.js');
const { main } = require('../bin/locale-parity-check.js');

const FIX = (n) => path.join(__dirname, 'fixtures', n);
const types = (list, loc) => list.filter((x) => !loc || x.locale === loc).map((x) => `${x.type}:${x.key}`).sort();
const sink = () => { const s = { text: '', write(t) { s.text += t; } }; return s; };

test('flatten turns nested objects into dotted keys', () => {
  assert.deepEqual(flatten({ a: { b: 'x', c: { d: 'y' } }, list: ['p', 'q'] }), { 'a.b': 'x', 'a.c.d': 'y', 'list.0': 'p', 'list.1': 'q' });
});

test('placeholders are found and normalized', () => {
  assert.deepEqual(placeholders('Hi {name}, you have %d new and {{ count }} old, ${x} %1$s %(user)s :id'),
    ['${x}', '%(user)s', '%1$s', '%d', ':id', '{name}', '{{count}}'].sort());
  assert.deepEqual(placeholders('{count, plural, one {# item} other {# items}}'), ['{count}']);
  assert.deepEqual(placeholders('{n, number} done'), ['{n}']);
  assert.deepEqual(placeholders('No placeholders here. Time 10:30'), []);
});

test('loads a folder of <locale>.json files and a folder of <locale>/ subfolders', () => {
  assert.deepEqual(Object.keys(loadLocales(FIX('basic'))), ['en', 'es', 'pt-BR']);
  assert.deepEqual(loadLocales(FIX('nested')), { en: { 'common:ok': 'OK button', 'common:cancel': 'Cancel' }, es: { 'common:ok': 'Botón Aceptar', 'common:cancel': 'Cancelar' } });
  assert.throws(() => loadLocales(path.join(__dirname)), /no locale files/);
});

test('finds missing, empty, placeholder, forbidden, untranslated and extra keys', () => {
  const r = compare(loadLocales(FIX('basic')), { forbid: { en: /[áéíóúñ¿¡]/u } });
  assert.equal(r.source, 'en');
  assert.deepEqual(types(r.errors, 'es'), ['empty:empty_ok', 'placeholders:greeting']);
  assert.deepEqual(types(r.errors, 'pt-BR'), ['missing:menu.save']);
  assert.deepEqual(types(r.warnings, 'es'), ['extra:old_key', 'untranslated:brand']);
  const ok = compare(loadLocales(FIX('basic')), { allowSame: ['brand'] });
  assert.deepEqual(types(ok.warnings, 'es'), ['extra:old_key']);
});

test('the forbid rule catches letters that do not belong to a language', () => {
  const r = compare({ en: { a: 'Señal de compra' }, es: { a: 'Señal de compra' } }, { forbid: { en: /[áéíóúñ¿¡]/u } });
  assert.deepEqual(types(r.errors), ['forbidden:a']);
});

test('a clean folder passes', () => {
  const r = compare(loadLocales(path.join(__dirname, '..', 'examples', 'locales')), { forbid: { en: /[áéíóúñ¿¡]/u } });
  assert.equal(r.errors.length + r.warnings.length, 0);
  assert.match(formatReport(r), /all locales match/);
});

test('the CLI exits 1 on problems, 0 when clean, 2 on bad usage, and --strict turns warnings into failures', () => {
  assert.equal(main([FIX('basic')], sink(), sink()), 1);
  assert.equal(main([path.join(__dirname, '..', 'examples', 'locales'), '--forbid', 'en=[áéíóúñ¿¡]'], sink(), sink()), 0);
  assert.equal(main([FIX('nested'), '--strict'], sink(), sink()), 0);
  assert.equal(main(['--nope'], sink(), sink()), 2);
  assert.equal(main([], sink(), sink()), 2);
  const out = sink(); assert.equal(main([FIX('basic'), '--json', '--source', 'es'], out, sink()), 1);
  assert.equal(JSON.parse(out.text).source, 'es');
  const strictOut = sink(); main([FIX('basic'), '--allow-same', 'brand', '--strict'], strictOut, sink());
  assert.match(strictOut.text, /treated as errors/);
});
