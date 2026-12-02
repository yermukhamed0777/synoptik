# Plan — execution layer

This folder is the working contract for the project. It is deliberately separate from the README (what the product is) and the code (what exists today).

| File | Purpose | Update rule |
|---|---|---|
| [strategy.md](strategy.md) | Market thesis, ICP, positioning, metrics, risks and session history. The "why" and "what happened". | Change only when the thesis or a milestone changes; append a session-history row each time. |
| [roadmap.md](roadmap.md) | The plan in three horizons (short / mid / long term), split into **Intelligence** (my work) and **Human** (your work), plus expansion options. | Update when a horizon ends, a milestone moves, or a tool choice changes. |
| [backlog.md](backlog.md) | Ordered, concrete next actions with scope and acceptance criteria. The "what next". | Tick, split or add items as work happens. |
| [decisions.md](decisions.md) | Append-only decision log with date and rationale. | Add a row for any choice that changes direction, cost or scope. Never rewrite old rows. |
| [progress.md](progress.md) | Append-only work log: what changed, what was verified, what remains open. | Append one entry per work session. |

## Convention: update the plan after each work session

Do this **in the same commit as the work**, before declaring the task done:

1. Mark the finished item **done** in `backlog.md`, or replace it with smaller follow-ups. Do not leave a completed item unchecked.
2. Append an entry to `progress.md` with: files/surfaces changed, exact verification commands and results, and any new or remaining risk. Map open items back to backlog IDs (e.g. `P0-2`).
3. Append to `decisions.md` if you picked an approach over an alternative, changed scope, or accepted a new risk.
4. Update [roadmap.md](roadmap.md) if the horizon, milestone or work split changed; add a row to the session history in `strategy.md`.
5. Update the status snapshot below if a milestone, score or repo fact changed.
6. Run `npm test`, `node scripts/evaluate.mjs --all --md /tmp/scorecard.md` and `node build.mjs`; record the results in the progress entry.

If a session produces no code (research, interviews, scoping), still append a progress entry — the decision or finding is the output.

## Status snapshot (2026-11-30)

- **Repository:** https://github.com/yermukhamed0777/synoptik (public, source-available; commercial rights retained). Working base: `main` at `4b78d02`.
- **Stage:** v0.1 + M1 measurement layer, pre-pilot. M1 exit gate (real corpora) not met.
- **Authored demo gate:** 83/87 answered-correct (95.4%), 1 wrong, 23/23 refusals, overall 96.4%; Node-only p95 ≈ 5–7 ms. Regression suite, not a generalisation result. `npm test` and `npm run eval` agree on 83/87.
- **Independent gate (separate):** 13 unseen questions over 9 non-demo files — 9/9 parsing, 6/6 supported answers, 7/7 refusals, 6/6 citations. Never merged into the demo number.
- **Tests:** 71 passing across eleven files; CI runs tests, benchmark and build on push/PR. `node scripts/browser-release.mjs --ocr` passes with zero CSP violations. The identifier guard now also rejects a different variant of the same kind within the cited passage (20 L question ≠ 10 L price), while still allowing a heading identifier to support its answer line.
- **Plan shape:** short / mid / long term in `roadmap.md`, split into Intelligence (my work) and Human (your work). Next action: **P1-5** residual strategy-doc cleanup; the P0 release blockers are all closed.
- **Verified P0:** P0-1…P0-10 are checked with acceptance tests/browser assertions, including the RU/KK rendered-UI localization sweep in `scripts/browser-release.mjs`. **Still open:** deferred P1-7 (localized shell metadata / `style-src`), P1-8 (demo-mode framing), P1-9 (dead code), P1-5 residual docs. See `backlog.md`.
