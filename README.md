# Synoptik

**Every answer, on the record.**

[![CI](https://github.com/yermukhamed0777/synoptik/actions/workflows/ci.yml/badge.svg)](https://github.com/yermukhamed0777/synoptik/actions/workflows/ci.yml)

Synoptik is an evidence-first retrieval workspace for business documents. Ask a question in plain language; get a short answer, the exact passage it came from, and the file and location — or an explicit refusal when the documents do not support an answer.

English · Русский · Қазақша. Runs entirely in the browser. No account, no API key, no upload endpoint.

![The Synoptik landing page](docs/landing.png)

| A cited answer | A refusal |
| --- | --- |
| ![Answer with evidence](docs/answer.png) | ![Refusal with a blind spot](docs/refusal.png) |

The refusal does not disappear — it becomes a ledger of what the documents do not cover:

![Blind spots](docs/blind-spots.png)

When two documents disagree, the answer shows both values and says which one it used:

![Price conflict between a price list and a catalog](docs/conflict.png)

---

## Why this exists

General-purpose assistants are optimized to sound helpful. In a price list, a delivery policy or a technical specification, sounding helpful is the failure mode: a fluent sentence that cannot be checked against a line in a file is a liability.

Synoptik inverts the contract:

| A typical assistant | Synoptik |
|---|---|
| Generates a plausible answer | Extracts a verbatim passage |
| Cites rarely, often a link | Cites file, page, sheet/rows, exact text |
| Improvises when evidence is missing | Refuses and logs the question |
| Sends documents to a vendor | Keeps them in the browser tab |
| Requires an account and an API key | One static build, zero credentials |

The refusal is the product. Every refusal becomes a **blind spot** — grouped by topic, counted, and turned into a content backlog for the team that owns the documents.

## Status: what is real

This is a working v0.1, not a mockup. It is also deliberately honest about its edges.

| Part | Status |
|---|---|
| TXT, Markdown, CSV, DOCX, XLSX parsing | **Real**, client-side, with page / sheet + rows / paragraph / line locators |
| PDF parsing with layout and table reconstruction | **Real** (pdf.js bundled locally), with a stream-parser fallback |
| Scanned PDFs and images | Optional local OCR via Tesseract.js — the script and worker are **vendored locally**; the WASM core and language data still come from their upstream CDNs on first use |
| Retrieval | **Real**: BM25 with RU/KK stemming, cross-script transliteration, unit normalisation, typo tolerance and document-intent routing. Lexical, not embeddings. |
| Evidence validation and abstention | **Real**: IDF-weighted coverage; identifier traps (20 L vs 10 L), conflicting prices and comparison questions are handled explicitly |
| Answers | **Extractive**: the sentence shown is copied from a retrieved line, never generated |
| Conflicting documents | **Real** for prices: when a price list and a catalog disagree, the price list wins and both values are shown |
| Comparison questions | **Refused** in live retrieval until comparison composition exists; one curated demo comparison still answers |
| Demo corpus (7 documents, 28 passages, 27 questions) | Pre-written, fictional company, curated demo answers labelled *pre-verified* |
| Optional local semantic search | multilingual-e5-small via Transformers.js, on-device, off by default; proposes related documents but never certifies an answer |
| Accounts, roles, audit log, server-side index | **Not implemented** |
| Telemetry / analytics | None. Counts live in this browser only. |

### Measured on the demo corpus

`npm run eval` grades retrieval only, against the line the user would actually see. The suite is a regression instrument, not a generalisation benchmark: the questions were written against this corpus, and the paraphrase set was used while tuning this milestone.

| Set | Answerable correct | Wrong | Refusals | p95 |
|---|---|---|---|---|
| Curated (81 questions, 3 languages) | 95.5% | 0 | 100% | in scorecard |
| Paraphrase / traps (29 questions) | 95.2% | 1 | 100% | in scorecard |
| **Combined** | **83/87 = 95.4%** | **1.2% of answers** | **100%** | — |

Full scorecard, per-tag breakdown and failure list: [eval/scorecard.md](eval/scorecard.md). p95 is recorded there only: it is a single un-warmed **Node** measurement, not browser latency, and it varies with machine load. The remaining failures are three live comparison questions (refused by design) and one primer question that quotes the wrong compatibility line. Real-corpus scorecards from design partners are the number that matters next.

**Separate gate — independent fixture.** `node scripts/independent.mjs` scores a different, previously unseen 13-question fixture (6 supported, 7 refusals) across 9 non-demo files: 9/9 parsing, 6/6 supported answers, 7/7 correct refusals, 6/6 citations. It is reported separately and never merged into the 83/87 authored-demo figure above.

## Run it

Requires Node.js 20+.

```bash
node build.mjs        # writes dist/ — landing page + workspace + vendor files
node scripts/serve.mjs
# http://127.0.0.1:4173/          marketing site
# http://127.0.0.1:4173/app.html  workspace
```

There is no dependency install step. The build copies native ES modules and two HTML shells; `dist/` is a plain static site that can be hosted on any static host. No environment variables are required.

### Tests

```bash
npm test                 # 71 tests across eleven files, node --test, no dependencies
```

`npm test` runs all eleven test files with Node's built-in test runner. To run a subset, invoke the files directly, e.g. `node tests/engine.test.mjs`.

The suite covers tokenisation and BM25 behaviour, the identifier guard (including the passage-scope regression), refusals, price conflicts, corpus integrity, translation parity, parser fixtures (DOCX/XLSX/PDF/CSV/TXT), the remote-backend contract, WCAG AA token contrast, state-schema recovery, ARIA markup, manifest validation and a scan for credential-shaped strings.

### Evaluate

```bash
npm run eval                 # prints the scorecard; does not rewrite the tracked file
npm run eval:verbose         # prints every failure
node scripts/evaluate.mjs --all --md eval/scorecard.md   # explicit scorecard regen
node scripts/independent.mjs                             # separate 13-question gate
node scripts/evaluate.mjs --corpus ./eval/corpora/acme --set ./eval/sets/acme.json
```

Both `npm test` and `npm run eval` print **83/87 (95.4%)**; they use the same shared floor from `eval/floors.mjs`. The committed scorecard was stale at 4b78d02 (it reported 83/87 while the code scored 79/87) because the identifier guard had been narrowed to the winning line; passage scope was restored, then tightened with a variant-conflict check so a 20 L question in a passage that also quotes a 10 L price abstains instead of citing $100. The scorecard was regenerated.

See [eval/README.md](eval/README.md) for the set format and how to score a real corpus.

### Visual QA

Headless Chrome is driven over the DevTools protocol. With the preview server running and Chrome started with `--remote-debugging-port=9222`:

```bash
node scripts/cdp-verify.mjs   # landing, workspace pages, evidence drawer
node scripts/cdp-flows.mjs    # refusal → blind spot → add document → resolved answer
node scripts/cdp-evidence.mjs # live price conflict and comparison refusal
node scripts/cdp-pdf.mjs      # generate a PDF, upload it, verify extraction
node scripts/cdp-ui.mjs       # onboarding, guided demo, dark theme, mobile
```

The release gate is `node scripts/browser-release.mjs` (add `--ocr` to exercise the OCR path). It asserts real bullets, a refusal, PDF extraction, citations, all three locales, focus restore, mobile layout, a no-external-request network contract and zero CSP violations. It requires Node 22+ (global `WebSocket`) and a local Edge/Chrome binary; set `CHROME_BIN` if needed. Screenshots are written to `artifacts/` (ignored by git).

## Architecture

```
src/
  brand.js                  product identity constants
  theme-init.js             pre-paint theme (keeps CSP strict, no inline script)
  domain/
    engine.js               morphology, transliteration, BM25, intent routing, evidence, conflicts, abstention
    corpus.js               fictional demo corpus (documents, passages, curated Q&A)
  app/
    state.js                localStorage state, document list, upload pipeline
    ask.js                  curated + live answer pipeline, custom backend client
    parsers.js              ZIP, XLSX, DOCX, CSV, TXT, PDF layout + stream fallback
  ai/
    local.js                optional Transformers.js embeddings and Tesseract OCR
  ui/
    main.js                 router, events, ask flow, quick search, guided demo
    landing.js              marketing page (separate, lightweight entry)
    pages/                  ask, library, blind spots, coverage, settings
    overlays.js             evidence drawer, document drawer, quick search, onboarding
    format.js, icons.js     formatting and the inline icon set
  styles/                   base tokens, landing, workspace
eval/                       question sets, scorecard format, ignored real corpora
tests/                      engine, corpus, parser, i18n, retrieval-floor tests
build.mjs                   static build (no bundler, no dependencies)
scripts/                    preview server, evidence evaluator, CDP QA harnesses
vendor/                     pdf.js, tesseract.js + worker (licences retained)
```

### The answer pipeline

1. **Parse** the file in the browser. Every passage keeps a locator taken from the file itself.
2. **Index** passages with BM25. Russian and Kazakh are stemmed, Cyrillic is transliterated for cross-script brand names, units collapse (`10 л` = `10 L`), and a concept map bridges prices/costs/стоимость/баға.
3. **Route** the question by intent (price, delivery, warranty, compatibility, specification) so the document that owns the answer ranks first.
4. **Score lines** inside each candidate passage, preferring money-bearing lines for price questions.
5. **Verify** IDF-weighted coverage of the question. Below the configured threshold, return an abstention with the missing terms.
6. **Compose** the answer from the winning line. Citations are indices into the evidence array, so an answer without evidence cannot be rendered.

Guards that matter in practice:

- **Identifier guard** — exact stems only, checked over the cited passage. A product/variant named on a heading line can support the answer line below it, but a different variant of the same kind on the winning line forces a refusal: a 20 L question cannot quote a 10 L price from the same passage.
- **Price conflict** — if a price list and a catalog quote different amounts for the same product, the price list is used and both values are shown with their sources.
- **Comparison refusal** — a single extracted line cannot honestly answer "what is the difference between A and B", so live retrieval refuses instead of quoting one side.
- **Price/date/address boosts** — money, dates and addresses count more when the question is about them, without allowing them to override coverage.

### Custom backend (optional)

Settings accepts a URL, never a key. The page POSTs:

```json
{ "question": "…", "language": "en|ru|kk", "threshold": 0.6 }
```

and expects:

```json
{
  "status": "answer|abstain",
  "answer": "…",
  "details": ["…"],
  "strength": "strong|moderate|limited",
  "citations": [{ "doc": "file.pdf", "location": "p. 4", "excerpt": "…" }],
  "ms": 120,
  "scanned": 4210,
  "coverage": 0.82
}
```

An answer without citations is rendered as a refusal.

## Privacy and security

- Documents are parsed and indexed in the tab. There is no upload endpoint.
- State is stored in `localStorage` under `synoptik.state.v1`. Settings → Reset clears it.
- No API keys are required, shipped or stored. The optional backend field accepts a URL only.
- Both HTML shells set a Content-Security-Policy: scripts execute from `self` plus jsDelivr for the optional Transformers.js model, workers from `self`/blob, and `connect-src` permits `self`, loopback for local development and operator-chosen HTTPS endpoints. The OCR script and worker are vendored; its WASM core and language data are fetched from their upstream CDNs on first use. Model weights come from Hugging Face when the local model is enabled. See [SECURITY.md](SECURITY.md) for the exact posture.
- The demo corpus is fictional: Zhaiyk Coatings, `support@zhaiyk-coatings.example`, synthetic prices and policies. No real customer data is included.
- `tests/brand.test.mjs` fails `npm test` if credential-shaped strings or unexpected emails enter `src/`; CI runs it on every push.

See [SECURITY.md](SECURITY.md) for the disclosure policy and known limits.

## Known limitations

- Lexical retrieval misses pure synonyms. The optional local embedding model can suggest related documents for refused questions, but it does not override an abstention; it is off by default.
- Comparison questions ("difference between A and B") are refused in live retrieval. One curated demo answer covers a comparison, but composition is an M1/M2 item.
- Price-conflict detection is a conservative heuristic: it needs an explicit currency, a shared product key on both lines and a recognisable price-list/catalog filename. Unknown documents get no authority boost. It still does not reconcile units, tiers or dated price lists.
- The 95.4% scorecard is a regression suite written against the demo corpus, not evidence of real-world accuracy. The independent 13-question fixture is a separate gate, not part of that number. Design-partner corpora are the next measurement.
- The lightweight PDF stream parser handles simple text streams only. Use the bundled pdf.js path for normal PDFs; scans need OCR.
- XLSX parsing covers sheets, merged cells, dates and header detection, not formulas or charts.
- `localStorage` is roughly 5 MB. Persisted passage text is clipped, history is pruned and a visible warning is raised on quota failure; large corpora belong on the server-side roadmap.
- The marketing page is client-rendered. Static generation is a planned milestone.
- No authentication, access control or audit log yet. Do not put confidential documents into a shared browser profile.

## Roadmap

The three-horizon roadmap (short / mid / long term, split into my work and yours) lives in [plan/roadmap.md](plan/roadmap.md). The market thesis and session history live in [plan/strategy.md](plan/strategy.md). The executable backlog, decision log and progress log are indexed in [plan/README.md](plan/README.md). The short version: harden real-corpus accuracy, add a server-side index with accounts and an audit trail, then sell the evidence workflow to multilingual industrial distributors and compliance teams — not another general chatbot.

---

Source is published for evaluation and review; commercial use requires permission — see [LICENSE](LICENSE). Demo data is fictional. Third-party components retain their own licences (`vendor/pdf.js` — Apache-2.0).
