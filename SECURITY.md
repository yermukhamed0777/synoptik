# Security

## Posture

Synoptik v0.1 is local-first. Documents are parsed and indexed inside the browser tab. There is no Synoptik upload endpoint, no account, no telemetry and no API key.

The only network requests the product can make are:

1. **Optional local model** — if you enable Settings → Semantic search + OCR, the browser fetches `@huggingface/transformers` from jsDelivr and `multilingual-e5-small` weights from Hugging Face. `pdf.js`, `tesseract.js` and its worker are **vendored** in `vendor/` and shipped from the same origin; the Tesseract WASM core and language data are still fetched from their upstream CDNs by the worker on first use. OCR is capped at 12 PDF pages and reports the cap in the parsed document's `info`. It is off by default and gated by a user action on first enable; once saved in settings, it re-enables automatically on reload.
2. **Optional custom backend** — if you enter a URL in Settings, the page POSTs the question and language to that URL. Only the URL is stored. No key is accepted or transmitted by Synoptik.

The static build contains no secrets and requires no environment variables.

## Data handling

- Uploaded files and extracted passages are stored in `localStorage` (`synoptik.state.v1`), along with history, blind spots and feedback.
- Nothing is replicated to a server. Clearing the workspace or resetting the browser profile deletes the data.
- The demo corpus is fictional (Zhaiyk Coatings, `zhaiyk-coatings.example`). It contains no real customer data.
- Do not use the current browser-local build with confidential documents on a shared machine or shared browser profile. There is no authentication or per-user isolation yet; that is the M2 milestone.

## Content security

- Both HTML shells set a `Content-Security-Policy`: no inline scripts, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`. Generated directives are `default-src 'self'`; `script-src 'self' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net`; `worker-src 'self' blob:`; `style-src 'self' 'unsafe-inline'` (inline styles are still used by a few views — P1-7); `img-src 'self' data: blob:`; `font-src 'self' data:`; `connect-src 'self' https: http://localhost:* http://127.0.0.1:*`. Narrowing `connect-src` to the configured backend at runtime remains future work.
- All document-derived text is HTML-escaped before rendering. Highlighting is applied with `<mark>` around escaped text, never with unescaped HTML.
- The page never evaluates document content.
- Both PDF paths use the vendored pdf.js worker with `isEvalSupported: false`. The OCR script and worker are local; only the Tesseract WASM core and language data are remote. A failed OCR script load clears the cached promise instead of caching the rejection.

## Repository hygiene

- `tests/brand.test.mjs` fails if credential-shaped strings (`sk-…`, `ghp_…`, `AIza…`, private keys, `api_key = …`) or unexpected email addresses enter `src/`.
- `.gitignore` excludes `.env*`, private keys, `node_modules`, `dist` and build artifacts.
- `.github/workflows/ci.yml` runs tests, the evidence benchmark and the build on every push and pull request. No CI secrets are required.

## Known limitations / threat model notes

| Concern | Current state |
|---|---|
| Malicious document causing browser compromise | Parsing uses browser APIs and pdf.js; a browser-level 0-day is out of scope. Zip decompression is bounded by the 30 MB upload cap. |
| XSS through document text | Escaped at render; CSP blocks inline script. |
| Zip bomb | Uploads are capped at 30 MB, with separate per-archive and cumulative decompression budgets (`decompression-limit` / `archive-limit`) and an entry-count limit. ZIP64 methods are rejected. |
| Cross-site data theft | Data stays in the origin's localStorage. A compromise of the hosting origin would expose it. Self-host for sensitive corpora. |
| Custom backend | The operator chooses the endpoint; Synoptik does not validate its trustworthiness. The endpoint receives questions only, not documents. |
| Multi-user access control | Not implemented. Do not deploy the browser-local build as a shared team service. |
| Auditability | Not implemented server-side. Answers are not yet stored with immutable evidence ids outside the browser. |

## Reporting

Please report security issues privately to the maintainer rather than in a public issue, using GitHub's private vulnerability reporting on this repository if available. Include reproduction steps, affected browser, and whether data exposure is involved.

## Pre-release checklist

```bash
npm test                              # all test files, including contract/contrast/state checks
npm run eval                          # authored demo gate (83/87)
node scripts/independent.mjs          # separate 13-question fixture gate
node build.mjs
node scripts/browser-release.mjs --ocr # Edge/Chrome release check; Node 22+
# review dist/, confirm no unexpected origins in CSP
# confirm no .env, keys, tokens, personal data in git status
```
