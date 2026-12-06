#!/usr/bin/env node
// Copyright (c) 2026 D&C Capital Holdings 1M LLC. MIT License (see LICENSE).
'use strict';

const { loadLocales, compare, formatReport } = require('../src/index.js');

const HELP = `Usage: locale-parity-check <locales-folder> [options]

Checks that every translation exists, is not empty and keeps the same placeholders in every language.
Exits with code 1 when there is a problem, so it can block a build or a pull request.

Options:
  --source <locale>           Reference language (default: en, or the first one found)
  --forbid <locale>=<regex>   Characters a language must not contain. Repeatable.
                              Example: --forbid "en=[áéíóúñÁÉÍÓÚÑ¿¡]"
  --allow-same <k1,k2,...>    Keys allowed to be identical to the source (brand names, codes)
  --strict                    Treat warnings (untranslated, extra keys) as errors
  --json                      Print the result as JSON
  -h, --help                  Show this help
`;

function parse(argv) {
  const o = { forbid: {}, allowSame: [], strict: false, json: false, dir: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => { if (i + 1 >= argv.length) throw new Error(`${a} needs a value`); return argv[++i]; };
    if (a === '-h' || a === '--help') o.help = true;
    else if (a === '--source') o.source = next();
    else if (a === '--forbid') {
      const v = next(), eq = v.indexOf('=');
      if (eq < 1) throw new Error(`--forbid expects <locale>=<regex>, got "${v}"`);
      o.forbid[v.slice(0, eq)] = new RegExp(v.slice(eq + 1), 'u');
    } else if (a === '--allow-same') o.allowSame.push(...next().split(',').map((s) => s.trim()).filter(Boolean));
    else if (a === '--strict') o.strict = true;
    else if (a === '--json') o.json = true;
    else if (a.startsWith('-')) throw new Error(`unknown option ${a}`);
    else if (!o.dir) o.dir = a;
    else throw new Error(`unexpected argument ${a}`);
  }
  return o;
}

function main(argv, out = process.stdout, err = process.stderr) {
  let o;
  try { o = parse(argv); } catch (e) { err.write(`locale-parity-check: ${e.message}\n\n${HELP}`); return 2; }
  if (o.help || !o.dir) { (o.help ? out : err).write(HELP); return o.help ? 0 : 2; }
  try {
    const r = compare(loadLocales(o.dir), o);
    out.write((o.json ? JSON.stringify(r, null, 2) : formatReport(r, o)) + '\n');
    return r.errors.length + (o.strict ? r.warnings.length : 0) ? 1 : 0;
  } catch (e) { err.write(`locale-parity-check: ${e.message}\n`); return 2; }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { main, parse };
