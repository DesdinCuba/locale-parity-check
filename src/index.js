// Copyright (c) 2026 D&C Capital Holdings 1M LLC. MIT License (see LICENSE).
//
// locale-parity-check: makes sure every translation in an app exists, is filled in and keeps the same placeholders in every
// language, and that a language does not carry characters it should not have (for example Spanish accents in the English text).
// No dependencies. Works with:
//   - a folder of <locale>.json files            (locales/en.json, locales/es.json, locales/pt-BR.json)
//   - a folder of <locale>/<namespace>.json files (locales/en/common.json, locales/es/common.json)
// Nested JSON objects are flattened to dotted keys ("menu.file.open").
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const LOCALE_RE = /^[a-z]{2,3}(?:[-_][A-Za-z0-9]{2,8})*$/;

/** {"a": {"b": "x"}} -> {"a.b": "x"}. Arrays keep their index ("list.0"). Non-string leaves are kept as they are. */
function flatten(obj, prefix = '', out = {}) {
  if (obj === null || typeof obj !== 'object') { out[prefix] = obj; return out; }
  const entries = Array.isArray(obj) ? obj.map((v, i) => [String(i), v]) : Object.entries(obj);
  if (!entries.length && prefix) out[prefix] = obj;
  for (const [k, v] of entries) flatten(v, prefix ? prefix + '.' + k : k, out);
  return out;
}

function readJson(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  try { return JSON.parse(text); } catch (e) { throw new Error(`${file}: invalid JSON (${e.message})`); }
}

/** Reads a folder and returns { locale: { key: value } }. Throws if it finds no locales. */
function loadLocales(dir) {
  const locales = {};
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name.endsWith('.json') && LOCALE_RE.test(entry.name.slice(0, -5))) {
      locales[entry.name.slice(0, -5)] = flatten(readJson(full));
    } else if (entry.isDirectory() && LOCALE_RE.test(entry.name)) {
      const merged = {};
      for (const f of fs.readdirSync(full).filter((n) => n.endsWith('.json')).sort()) {
        const ns = f.slice(0, -5);
        for (const [k, v] of Object.entries(flatten(readJson(path.join(full, f))))) merged[ns + ':' + k] = v;
      }
      locales[entry.name] = merged;
    }
  }
  if (!Object.keys(locales).length) throw new Error(`${dir}: no locale files found (expected en.json, es.json… or en/, es/ folders)`);
  return locales;
}

// {name}, {{name}}, ${name}, %s, %d, %1$s, %(name)s, :name (Laravel style) are placeholders. They must match across languages.
// ICU messages ({count, plural, one {# item} other {# items}}) count as their variable: {count}.
const PLACEHOLDER_RE = /\{\{\s*[\w.]+\s*\}\}|\$\{\s*[\w.]+\s*\}|\{\s*[\w.]+\s*,\s*(?:plural|select|selectordinal|number|date|time)\b|\{\s*[\w.]+(?:\s*,[^{}]*)?\}|%(?:\d+\$)?[sdif]|%\([\w]+\)[sdif]|(?<![\w:]):[a-zA-Z_]\w*/g;
function placeholders(text) {
  if (typeof text !== 'string') return [];
  return (text.match(PLACEHOLDER_RE) || []).map((p) => { const icu = /^\{\s*([\w.]+)\s*,/.exec(p); return icu ? '{' + icu[1] + '}' : p.replace(/\s+/g, ''); }).sort();
}

/**
 * Compares every locale against the source locale.
 * options: { source: 'en', forbid: { en: /[áéíóúñ¿¡]/ }, allowSame: ['brand.name'], minSameLength: 4 }
 * Returns { source, locales, errors: [...], warnings: [...] }; each item is { type, locale, key, detail }.
 */
function compare(locales, options = {}) {
  const names = Object.keys(locales);
  const source = options.source || (names.includes('en') ? 'en' : names[0]);
  if (!locales[source]) throw new Error(`source locale "${source}" not found (have: ${names.join(', ')})`);
  const forbid = options.forbid || {};
  const allowSame = new Set(options.allowSame || []);
  const minSame = options.minSameLength ?? 4;
  const errors = [], warnings = [];
  const src = locales[source];

  for (const loc of names) {
    const cur = locales[loc];
    for (const [key, value] of Object.entries(cur)) {
      if (typeof value === 'string' && !value.trim()) errors.push({ type: 'empty', locale: loc, key, detail: 'empty text' });
      else if (value === null || (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean' && !(typeof value === 'object')))
        errors.push({ type: 'empty', locale: loc, key, detail: 'no text' });
      const re = forbid[loc];
      if (re && typeof value === 'string') { const m = value.match(re); if (m) errors.push({ type: 'forbidden', locale: loc, key, detail: `has "${m[0]}"` }); }
    }
    if (loc === source) continue;
    for (const key of Object.keys(src)) {
      if (!(key in cur)) { errors.push({ type: 'missing', locale: loc, key, detail: `missing (exists in ${source})` }); continue; }
      const a = placeholders(src[key]).join(' '), b = placeholders(cur[key]).join(' ');
      if (a !== b) errors.push({ type: 'placeholders', locale: loc, key, detail: `placeholders differ: ${source} [${a}] vs ${loc} [${b}]` });
      if (typeof cur[key] === 'string' && cur[key] === src[key] && cur[key].trim().length >= minSame && !allowSame.has(key) && /[A-Za-zÀ-ÿ]/.test(cur[key]))
        warnings.push({ type: 'untranslated', locale: loc, key, detail: `same text as ${source}: "${cur[key].slice(0, 60)}"` });
    }
    for (const key of Object.keys(cur)) if (!(key in src)) warnings.push({ type: 'extra', locale: loc, key, detail: `not in ${source}` });
  }
  return { source, locales: names, errors, warnings };
}

/** A plain-text report. */
function formatReport(r, { strict = false } = {}) {
  const lines = [`locale-parity-check · source: ${r.source} · locales: ${r.locales.join(', ')}`];
  const show = (list, label) => {
    if (!list.length) return;
    lines.push('', `${label} (${list.length}):`);
    for (const x of list) lines.push(`  [${x.locale}] ${x.key} — ${x.type}: ${x.detail}`);
  };
  show(r.errors, 'Errors');
  show(r.warnings, strict ? 'Warnings (treated as errors with --strict)' : 'Warnings');
  const failed = r.errors.length + (strict ? r.warnings.length : 0);
  lines.push('', failed ? `✗ ${failed} problem(s)` : '✓ all locales match');
  return lines.join('\n');
}

module.exports = { flatten, loadLocales, placeholders, compare, formatReport, LOCALE_RE };
