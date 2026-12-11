# Changelog

## Unreleased

### Changed
- All triage logic (keywords, urgency rules, classifier, locality and language detection, model-output validation, duplicate detection) moved from inline script into `engine.js`, loaded by `index.html` as a classic script (still works when opened from disk) and testable with Node.
- README no longer describes "five AI agents": the five stages are UI steps around one classification call plus deterministic routing and drafting.

### Fixed
- Duplicate detection merged any open complaint in the same locality and category. It now also requires similar wording (token Jaccard ≥ 0.25).
- A Gemini answer without `confidence` defaulted to 0.8 and skipped human review; missing or invalid confidence is now 0.5 (review). Missing severity, non-JSON and unknown categories are rejected (offline fallback); signals must be strings.
- Hinglish detection no longer fires on a single "pe"/"ka" in English text.

### Added
- 17 unit tests (`node --test`), a held-out evaluation set and script (`eval/`), CI. Held-out results are reported in the README as they came out: 80% category accuracy, 4 of 6 critical complaints under-scored.
