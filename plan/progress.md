# Progress log

Append one entry per work session. Format:

```
### YYYY-MM-DD — short title

- What changed (files / surfaces).
- What was verified (commands and results).
- What is still open, and which backlog item it maps to.
```

---

### 2026-11-25 — M1 measurement layer (historical)

- Built `scripts/evaluate.mjs`: per-question scoring, tag breakdown, calibration, JSON/Markdown scorecards, thresholds that fail CI, real-corpus directory support.
- Added 110 demo-corpus questions across EN/RU/KK, including typos, transliteration, unit variants, identifier traps, unanswerable questions and price conflicts.
- Rewrote tokenisation: cross-language concept mapping (price/delivery/warranty/return), Cyrillic inflection stripping, transliteration, unit/currency normalisation, English light stemming, typo/prefix aliases, stopword expansion.
- Added document-intent routing, money-line selection for price questions, and a comparison refusal guard.
- Added generic price-conflict detection with source links and price-list-over-catalog precedence.
- Fixed the scorecard to grade the displayed answer line; this exposed 12 hidden wrong answers that the previous "any evidence hit" grading had masked.
- Result: 95.4% answered-correct, 1.2% wrong, 100% refusals on the authored demo suite; 33 tests green.
- Remaining known failures: three live comparison questions (refused by design) and one primer question that quotes the wrong compatibility line. Both are on the M1 real-corpus list.

### 2026-11-25 — Repository publication and planning setup

- Created the public GitHub repository `yermukhamed0777/synoptik` and connected `origin`.
- Reorganised planning docs: `PLAN.md` → `plan/strategy.md`; decision and progress logs split into `plan/decisions.md` and `plan/progress.md`; executable work moved to `plan/backlog.md`.
- Fixed `npm test` (explicit test-file list), added `.github/workflows/ci.yml` (tests → benchmark → build), added `LICENSE` and a CI badge, and updated README/SECURITY wording for a public repository.
- Verified locally: 33/33 tests pass, benchmark 95.4% answered-correct / 1.2% wrong / 100% refusals, `node build.mjs` produces `dist/` (2.11 MB, zero dependencies).
- Open: all real-corpus, extraction, comparison-composition, server/audit and workflow items in `backlog.md`; CI has not yet run on GitHub.

### 2026-11-25 — Full inspection folded into the backlog

- Completed a read-only audit of all 33 source modules plus tests, eval, scripts, docs and the two generated HTML shells. `dist/assets/*` is byte-identical to `src/*` — no stale build.
- Added to `backlog.md`: P0-7 (WCAG AA contrast failures on `--muted` and the dark primary button), P0-8 (no focus trap / inert / Escape for drawers, mobile nav and tour; tour timer never ends), P0-9 (English literals outside the dictionaries), P0-10 (false "re-checks the answer" copy, wrong demo document count, artificial loading delay), and P1-6…P1-10 (ARIA completeness, localized shell metadata and CSP tightening, explicit demo-mode framing, dead code and UI tests, small display defects).
- i18n finding: EN/RU/KK dictionaries are at exact structural parity (440 keys each, 0 missing, 0 placeholder mismatches); the gaps are UI strings that bypass them, not missing translations.
- Verified again after the plan edits: 33/33 tests pass; `node build.mjs` produces a 2.11 MB `dist/`; benchmark unchanged at 95.4% / 1.2% / 100%. CI run `45591322698` started on the pushed commit.
- Open: P0-1…P0-10 are all still unchecked; none of the code fixes have been made yet — this session produced the plan only.

### 2026-11-25 — Three-horizon roadmap, work split and expansion options

- Created `plan/roadmap.md`. It divides the plan into **short term** (S1–S11, easy next actions I will take), **midterm** (M1 evidence quality, M2 team workspace and audit, M3 blind-spot workflow, plus GTM proof) and **long term** (the product awaiting: an audit-grade evidence layer for document-heavy multilingual teams, with deployment, vertical and business-shape exit criteria).
- Every milestone is split into **Intelligence** (coding, CLI, plugins/MCP, evals, docs, Vercel/Supabase deployment) and **Human** (friend/colleague demos, design-partner permissions, pricing, legal, integrator conversations, case studies).
- Added an expansion table of alternatives to Vercel and Supabase: Cloudflare Pages/Workers, Netlify, GitHub Pages, Render, Fly.io, AWS Amplify, Neon, PlanetScale, CockroachDB, Turso, Qdrant, Weaviate, Pinecone, Clerk, Auth0, WorkOS, Logto, Cloudflare R2, S3, Backblaze B2, Deno Deploy, Sentry, Better Stack, Grafana Cloud, PostHog, Plausible, Ollama, Langfuse, Braintrust, Stripe, Paddle, Lemon Squeezy, Resend, Postmark, VitePress, Docusaurus, Mintlify, GrowthBook, Unleash, Docker/Coolify/Portainer, Renovate and CodeQL. Selection rule: cheapest boring option that keeps document text under customer control.
- Added a condensed session-history table to `plan/strategy.md` §15; linked the roadmap from README and the plan index; updated the plan convention to require roadmap and session-history updates.
- Verified after the edits: no code changed, so the earlier verification still holds — 33/33 tests, 95.4% / 1.2% / 100%, 2.11 MB build. Both CI runs on `main` completed successfully.
- Open: S1 (P0-1) is the next action; no deployment to Vercel or Supabase scaffold has been executed yet — those are S8 and S9.

### 2026-11-26 — Phase 1 P0 remediation and release verification

- Applied and verified the pre-existing remediation changes in the working tree (uncommitted since `13005d8`):
  - P0-1 `src/app/ask.js` `composeDirect`: distinct, non-empty detail bullets; `plainAnswer()` copy cleaned.
  - P0-2 `src/app/ask.js` `remoteAsk`: `validEndpoint` (https only, localhost http allowed, no creds), 10 s AbortController, 64 KiB stream size cap, full response schema validation, citation `doc`/`location` preserved via `loc.remote`, malformed/hanging responses degrade to refusal.
  - P0-3 `src/app/ask.js` `resolveQuestionAsync`: semantic path returns `related` documents only, never claims an answer or bypasses coverage/identifier/comparison/conflict guards.
  - P0-4 `src/domain/engine.js`: `parseAmount` handles all currencies (`$ € ₽ ₸`) with decimal preservation and product-proximity scoring; `documentAuthority` unknown → 0; conflict requires shared product keys and value/currency divergence.
  - P0-5 `build.mjs`/`src/ai/local.js`/`src/app/parsers.js`: pdf.js and tesseract.js (+worker) vendored locally, `isEvalSupported: false` on both PDF paths, CSP allows wasm-eval + loopback connect, rejected tesseract promise resets on failure.
  - P0-6 `eval/floors.mjs` shared demo (90/5/95) and real (85/2/90) floors; `npm run eval` no longer writes the tracked scorecard; CI writes scorecards to temp.
  - P0-7 `src/styles/base.css`: `--muted #59616F`, `--accent-ink`, accent button uses `var(--accent-ink)`; WCAG AA body text ≥4.5:1, accent button ≥4.5:1 hover included.
  - P0-8 `src/ui/main.js`/`overlays.js`/`shell.js`: focus trap + `inert` + `lastFocus`, scrim, `aria-expanded`/`aria-controls` on menu button, Escape closes nav/tour, tour re-entry guard + ends at 0:00.
  - P0-9 `src/ui/*` + `src/i18n/*.js`: remaining visible strings moved into dictionaries (`ans.evidence`, `common.actions`, abstention reasons), `LANGS` imported, platform-aware `⌘K`/`Ctrl K`, receipt excerpt from translation.
  - P0-10 `src/ui/main.js`/`pages/coverage.js`/`pages/ask.js`/`i18n`: "Mark resolved" copy corrected, coverage counts via `docList()`, staged 4×170 ms loading delay removed.
  - P1-2 `src/app/parsers.js`: single `MAX_BYTES`, decompression ratio/archive limits, ZIP64 method guard, merge budget, `file-limit` pre-check, `loadPdfLibrary` exported.
- Added Phase 2 independent evaluation: `eval/independent/` (9-file corpus across XLSX/DOCX/CSV/TXT/MD/PDF incl. conflicting versions, scanned PDF, malformed ZIP, embedded markup), `eval/independent/truth.json` (13 questions: 6 answerable, 7 refusals, multilingual, comparisons, unsupported, embedded instructions), `scripts/independent.mjs`, `eval/floors.mjs`.
- Verification results:
  - `npm test`: **33/33 pass**, exit 0.
  - `node build.mjs`: **2.31 MB `dist/`, zero dependencies**, exit 0.
  - `node scripts/independent.mjs`: **exit 0** — parsing 9/9, recall@3 6/6, supported answers 6/6, correct refusals 7/7, citations 6/6, p95 ~3.7 ms, RSS peak 53 MiB, zero failures (real floor 85/2/90 met).
  - `node scripts/browser-release.mjs` (Edge headless): **exit 0** — live answer with distinct bullets, refusal, PDF text layer + scanned-PDF error, citation `Audit.pdf p. 4`, EN/RU/KK `<html lang>`, focus restore, mobile 390px, network contract (no external requests; backend receives only `language`/`question`/`threshold`), zero console exceptions and zero CSP violations.
- Open: M1 real corpora, M2/M3 server/workflow, GitHub CI has not yet run on this commit, public deployment not yet established.

### 2026-11-28 — Measurement reconciliation, P0 acceptance tests and P1 hardening

- **Measurement:** `npm test` and `npm run eval` both printed **79/87 (90.8%)** on `4b78d02`, while the tracked `eval/scorecard.md` and README said 83/87 (95.4%). These are **the same evaluator, not two evaluators**. Reproduction: `npm test`; `npm run eval`; and `git worktree add <dir> 13005d8 && node <dir>/scripts/evaluate.mjs --all` → 83/87. The scorecard was last generated at `8895c65` (2026-11-25) and was never regenerated after the P0 commit. Cause of the drop: the P0 remediation changed the identifier guard from "exact stem anywhere in the cited passage" to "exact stem on the winning line only", which abstained on three compatibility questions and one application-method question. Fixed by restoring passage scope while keeping the exact-stem rule; `npm test`, `npm run eval` and a regenerated scorecard all report **83/87 (95.4%)** again. The independent 13-question fixture remains a separate gate and is never merged into this number.
- **Acceptance tests added:** `tests/answer.test.mjs` (P0-1 live bullets/copy with `scripted=false`; P0-2 backend contract + malformed/hanging responses; P0-3 AI-enabled abstentions), `tests/engine.test.mjs` (guard scope, alphanumeric typo, P0-4 currencies/decimals/conflict false positives/unknown authority), `tests/contrast.test.mjs` (P0-7 computed AA ratios in both themes), plus P1 coverage in `tests/state.test.mjs`, `tests/ui.test.mjs`, `tests/parsers.test.mjs` and `tests/eval-harness.test.mjs`.
- **P1 implemented:** P1-1 (versioned state migration, typed normalisation, cloned corpus chunks, clipped persisted text, history pruning, persistent quota warning, shared `STORE_KEY`), P1-2 (multi-line CSV sniff, decompression-bomb/ZIP/PDF/OCR-cap tests), P1-3 identifier guard, P1-4 (set schema + corpus validation, collision-free real-corpus ids, tags in Markdown, traversal-safe preview server), P1-6 (tablist/ARIA, combobox, named groups, arrow-key tabs), P1-10 (accurate sizes, validated strength, image filter, honest missing dates). P1-5 docs sweep partly applied (README/SECURITY/eval README); P1-7, P1-8 and P1-9 are explicitly deferred in `backlog.md`.
- **Docs:** README CDN claim corrected (script/worker vendored; WASM core still remote), README/eval README/SECURITY numbers and commands reconciled, progress question count corrected to 13, backlog P0/P1 statuses and the `plan/README.md` snapshot updated.
- **Verified:** `npm test` **69/69 pass**; `npm run eval` **83/87 (95.4%), 1 wrong, 23/23 refusals, exit 0**; `node scripts/independent.mjs` **exit 0** (9/9 parsing, 6/6 supported, 7/7 refusals, 6/6 citations); `node build.mjs` **2.32 MB, zero dependencies, exit 0**; `node scripts/browser-release.mjs --ocr` **exit 0** (no CSP violations, no external page requests, zero console exceptions).
- **Open:** P1-5 residual stale strategy open questions; P1-7 localized shell metadata and `style-src` tightening; P1-8 demo-mode framing; P1-9 dead-code cleanup; M1 real corpora, M2/M3 server and workflow; CI on this commit not yet observed.

### 2026-11-28 — Identifier variant guard (final regression fix)

- **Problem:** restoring passage scope fixed the four authored cases but let a passage containing both "TerraShield X5 20 L pack — price on request" and "The TerraShield X5 10 L pack costs $100." answer a 20 L price question with $100, because `20` appeared somewhere in the passage while the money-bearing winning line described the 10 L variant.
- **Fix:** `src/domain/engine.js` now derives variant identifiers (numbers bound to a unit, plus alphanumeric codes) from the query and the winning line (new exported `variantIds`). After the exact-stem passage check, a winning line quoting a *different variant of the same kind* abstains with `identifier-mismatch`. Pure label lines ending in `:` are scored as context at 0.2 weight, so a heading carrying the product identifier supports the answer on the following line instead of being quoted itself. Fuzzy aliases still never satisfy the guard.
- **Tests:** `tests/engine.test.mjs` adds the requested mixed-variant passage (must abstain, no answer line, never $100) and a heading/variant case (answer comes from the following line). The four recovered demo questions, the alphanumeric typo case, the 20 L/10 L trap and all 71 tests pass.
- **Measured results:** `npm test` **71/71**, retrieval line **83/87 (95.4%)**, wrong 1, refusals 23/23; `npm run eval` **83/87 (95.4%)**, 1.2% wrong, 100% refusals, exit 0; regenerated `eval/scorecard.md` (p95 67.74 / 74.73 ms, single un-warmed Node run — deliberately not hardcoded in README); `node scripts/independent.mjs` **exit 0** (9/9 parsing, 6/6 supported, 7/7 refusals, 6/6 citations, p95 48.1 ms); `node build.mjs` **2.32 MB, zero dependencies, exit 0**; `node scripts/browser-release.mjs --ocr` **exit 0 on two consecutive runs** (zero CSP violations, zero exceptions). The tour re-entry assertion now checks the underlying `view.tourStarted` timestamp instead of the ticking clock text.
- **Open (unchanged):** P0-9 rendered-UI English-literal scan; deferred P1-5 residual docs, P1-7, P1-8, P1-9; M1 real corpora and M2/M3. These remain visible in the release status in `plan/README.md`.

### 2026-11-30 — Recovery branch cleanup and P0-9 rendered-localization gate

- **What changed:** repaired the preview-server clean-checkout test (it now writes `index.html` into the directory it serves and forwards every request unchanged), reverted the incidental `scripts/serve.mjs` / `scripts/browser-release.mjs` changes made after `1411cad`, and kept the manual CI trigger. Added `lang.name.*`, `shortcut.search.win/mac`, `shortcut.escape` and `stage.ocr` to EN/RU/KK; derived `LANGS` endonyms from the dictionary; wired the shortcut hints, language names and OCR stage through `t()`. Extended `scripts/browser-release.mjs` with a rendered-UI localization sweep. Marked P0-9 done in `backlog.md`.
- **Rendered coverage — RU:** landing (headline, receipt label/index, site nav, CTA, language group label); workspace `/ask`, `/library`, `/spots`, `/coverage`, `/settings` (topbar title, rail link, page heading, chrome labels); dialogs (quick search incl. `Esc` hint and ask group, reset confirmation, tour/coach, source drawer close label); empty states (empty ask, library, spots, coverage); error states (comparison refusal badge/title, interrupted upload error + retry label, storage-warning banner).
- **Rendered coverage — KK:** the same landing, five workspace routes, four dialogs, four empty states and three error states, each with the same expected localized text and accessible-label assertions. Every RU/KK surface also scans app chrome for English literals and raw dictionary keys; brand names, filenames, user input, uploads and source excerpts are excluded.
- **Verified:** `node --test tests/eval-harness.test.mjs` **6/6 pass**; `npm.cmd test` from a fresh detached checkout at `991c337` with no `dist/` and no untracked fixtures **71/71 pass** (83/87 retrieval, 1 wrong, 23/23 refusals); `node scripts/browser-release.mjs` **exit 0** with the new RU/KK sweep; `npm.cmd test` **71/71 pass** after localization; `node --test tests/i18n.test.mjs` **3/3 pass** (450 keys, 0 missing/extra); `git diff --check` clean.
- **Open:** P1-5 residual docs, P1-7 localized shell metadata/`style-src`, P1-8 demo framing, P1-9 dead code; M1 real corpora and M2/M3. The permissioned real-corpus M1 gate remains open.

