# locale-parity-check

Fail the build when your translations drift apart.

`locale-parity-check` reads your locale files and checks, for every language:

- **missing keys** — a key exists in the source language but not in another one;
- **empty texts** — a value that is empty or only spaces;
- **placeholders** — `{name}`, `{{count}}`, `${x}`, `%s`, `%d`, `%1$s`, `%(user)s`, `:id` and ICU messages (`{count, plural, …}`) must be the same in every language;
- **forbidden characters** — for example, Spanish accents that slipped into the English text (`--forbid "en=[áéíóúñ¿¡]"`);
- **untranslated texts** (warning) — a value identical to the source language;
- **extra keys** (warning) — a key that only exists in a translation.

It exits with code `1` when there is a problem, so it can block a CI job or a pull request. Zero dependencies, Node 18+.

## Use

```sh
npx github:DesdinCuba/locale-parity-check locales/ --forbid "en=[áéíóúñÁÉÍÓÚÑ¿¡]"
```

Supported layouts:

```
locales/en.json            locales/en/common.json
locales/es.json      or    locales/es/common.json
locales/pt-BR.json         locales/es/errors.json
```

Nested objects are flattened to dotted keys (`menu.file.open`). Folder layouts use `namespace:key` (`common:ok`).

### Options

| Option | What it does |
|---|---|
| `--source <locale>` | Reference language (default: `en`, or the first one found) |
| `--forbid <locale>=<regex>` | Characters a language must not contain (repeatable) |
| `--allow-same <k1,k2>` | Keys that may be identical to the source (brand names, codes) |
| `--strict` | Treat warnings as errors |
| `--json` | Print the result as JSON |

### Example output

```
locale-parity-check · source: en · locales: en, es, pt-BR

Errors (3):
  [es] empty_ok — empty: empty text
  [es] greeting — placeholders: placeholders differ: en [{name}] vs es [{nombre}]
  [pt-BR] menu.save — missing: missing (exists in en)

Warnings (2):
  [es] brand — untranslated: same text as en: "Acme Cloud"
  [es] old_key — extra: not in en

✗ 3 problem(s)
```

### In GitHub Actions

```yaml
- run: npx github:DesdinCuba/locale-parity-check locales/ --forbid "en=[áéíóúñÁÉÍÓÚÑ¿¡]"
```

### From code

```js
const { loadLocales, compare, formatReport } = require('locale-parity-check');
const result = compare(loadLocales('locales'), { source: 'en', forbid: { en: /[áéíóúñ¿¡]/u } });
console.log(formatReport(result));
```

## En español

`locale-parity-check` revisa que cada texto de su app exista en todos los idiomas, que no esté vacío, que lleve los mismos
marcadores (`{nombre}`, `%d`…) y que un idioma no traiga letras de otro (por ejemplo, acentos del español en el texto en inglés).
Si encuentra un problema, termina con código 1 y frena la compilación o el pull request. No necesita ninguna dependencia.

## License

MIT © 2026 D&C Capital Holdings 1M LLC
