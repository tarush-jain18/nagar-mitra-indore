# Audit Report — Nagar Mitra Indore

Audit date: 2026-12-11 · Commit audited: `e32d387`

**Verified** = confirmed by reading the code. **Potential** = not reproduced.

## 1. Project overview

Nagar Mitra is a civic-complaint triage demo for Indore, built as a single static `index.html` (about 30 KB of HTML, CSS and JS). A complaint written in Hindi, Hinglish or English (optionally with a photo or voice input) is classified into an IMC department, given an urgency score from 1 to 5, checked for duplicates, routed with an SLA, and turned into a bilingual complaint letter. Classification uses either an offline keyword and rule engine or Gemini, when the user pastes an API key.

## 2. Existing architecture

```
form submit ─► gemini(text, loc)  ── fails/no key ──► offline(text)   (keyword scoring + urgency rules)
            ─► UI "agents" 1–5 animate with fixed delays (wait 350–450 ms)
            ─► duplicate check: same locality AND same category AND not resolved
            ─► draft(): template letter (Hindi + English)
            ─► tickets saved to localStorage, dashboard re-rendered
```

All logic lives inline in `index.html`, so none of it can be imported or tested on its own.

## 3. Current strengths

- **Model output is validated before use.** The category must be a known department; severity is clamped to 1–5 and confidence to 0–1; signals are truncated to four; requests time out after 12 seconds; and any Gemini failure falls back to the offline engine with a visible notice.
- **XSS hygiene is consistent.** Every user- or model-controlled string passes through `esc()` before it reaches `innerHTML`.
- The offline engine means the demo never depends on network access or a key.
- The README already admits the benchmark was tuned on its own test set, which is honest.

## 4. Critical bugs

| ID | Priority | Status | Finding |
|---|---|---|---|
| NM-1 | **P1** | Verified | **The "five AI agents" claim is overstated.** Classification is a single call (Gemini *or* the rules). The five "agents" are UI stages animated with fixed `wait()` delays. The README describes "five AI agents" that understand, classify, score, route and draft. |
| NM-2 | **P1** | Verified | **Duplicate detection is too broad.** Any open complaint in the same locality *and category* is treated as a duplicate, regardless of content. Two unrelated garbage complaints in Rajwada are merged, and the older one's priority is raised. |
| NM-3 | **P1** | Verified | **Missing model confidence bypasses human review.** If Gemini omits `confidence`, it defaults to 0.8, above the 0.6 review threshold. A missing field should not count as high confidence. |
| NM-4 | **P1** | Verified | **The benchmark can't be reproduced.** The README reports 40/40 on 40 team-written complaints, but that dataset and the evaluation script are not in the repo. Because the rules were tuned on the same set, the number measures fit, not accuracy. |
| NM-5 | P1 | Verified | **The logic can't be tested.** The engine, duplicate logic and validation are inline in the HTML, with no module boundary. |

## 5. Code quality issues

- The code is minified-style: long single lines, one-letter names (`T`, `r`, `g`, `u`), all in one file.
- The language heuristic in the offline engine (`hai|nahi|ka|ke|pe|wala`) mislabels English text that contains "pe" or "ka".
- Gemini's `lang` and `summary` fields are used without type checks (they are escaped, so this is not a security issue).

## 6. Testing gaps

There are no tests, no evaluation harness, and no held-out data.

## 7. Security concerns

- The Gemini API key is stored in `localStorage` and sent as a URL query parameter, as Google's REST API requires. This is acceptable for a personal demo key, but users should be told not to paste a production key. The README mentions it only implicitly.
- No server is involved, so there are no server-side risks.

## 8. Performance

Not a concern at this scale. The artificial delays add about 2.1 seconds of perceived latency, purely for animation.

## 9. Reproducibility problems

There is no evaluation data and no script (NM-4). Gemini results are non-deterministic (temperature 0.2).

## 10. Prioritized improvement plan

| Priority | Item |
|---|---|
| P1 | Extract the deterministic logic (offline classifier, urgency rules, model-output validation, duplicate detection) into `engine.js`, a dependency-free ES module used by `index.html` and tested with `node --test` (NM-5) |
| P1 | Validate model output strictly: missing confidence is treated as low; reject non-string signals and bad types; add tests for malformed, hallucinated and empty outputs (NM-3) |
| P1 | Make duplicate detection content-aware: require token overlap (Jaccard) above a threshold, not just the same locality and category (NM-2) |
| P1 | Add an evaluation harness with a **dev set** (for tuning rules) and a separate **held-out set** written after the rules were frozen. Report accuracy, per-class results and severity within ±1, and document the limitations (NM-4) |
| P1 | Correct the README wording about agents (NM-1) |
| P2 | GitHub Actions (`node --test`), a key-handling note in the README |

## Status after fixes

NM-1, NM-2, NM-3 and NM-5 are fixed (17 tests). For NM-4 there is now a reproducible evaluation on a 40-item held-out set: 80% category accuracy, and 4 of 6 critical complaints scored 3 or lower. That second number is the most important next problem to fix (P1: urgency detection), but it should be fixed using a separate dev set, not by tuning on the held-out set.
