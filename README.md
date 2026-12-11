# Nagar Mitra Indore

**Track 06 — The Rise of New India (Indore & MP · Civic governance · Clean urban infrastructure)**

**Live demo:** https://tarush-jain18.github.io/nagar-mitra-indore/ · **Video:** [90-second walkthrough](demo/nagar-mitra-demo.mp4)

Nagar Mitra is a civic grievance assistant for Indore. Citizens report a problem in **Hindi, Hinglish or English** (text, photo or voice). It classifies the complaint, scores its urgency, routes it to the right Indore Municipal Corporation (IMC) department with a resolution SLA, detects duplicate complaints, and drafts the official complaint letter in Hindi and English.

## Problem
Municipal grievance desks receive large volumes of unstructured, multilingual complaints. Manual sorting is slow, urgent hazards (a hanging live wire near a school) wait behind minor ones, and the same issue gets reported many times without being linked.

## Solution — the triage pipeline
The UI shows five pipeline stages. Classification and urgency come from **one** step (the offline rule engine, or Gemini when a key is set); routing, duplicate detection and drafting are deterministic code.

| Stage | Job |
|---|---|
| Listener | Detects language (Hindi / Hinglish / English) and intent |
| Classifier | Issue type: garbage, water, roads, streetlights, drainage, encroachment, stray animals |
| Prioritiser | Urgency score 1–5 from risk signals (live wire, accident, school, hospital, days pending, disease risk) |
| Router | Assigns the IMC department + SLA; links a duplicate (same locality and category **and** similar wording) and raises its priority; flags low-confidence cases for human review |
| Drafter | Writes the formal complaint in Hindi and English |

Plus a **ward officer dashboard**: open complaints, high/critical count, average SLA, merged duplicates, issues by locality and department, and a priority queue with search, department/status filters and status tracking.

### More features
- **Locality auto-detection** from the complaint text (English and Hindi names of Indore localities)
- **Human-review flag**: low-confidence classifications are routed to a ward officer to confirm
- **Citizen tracking**: look up any ticket ID to see its status timeline (filed, duplicates linked, in progress, resolved)
- **WhatsApp share** of the drafted complaint
- **General (Ward Office)** department for issues outside the seven core categories
- Tickets saved in the browser, with a one-click **Reset demo data**
- Clear fallback notice if Gemini fails (bad key, timeout), so the demo never breaks

## AI engine
- **Offline bilingual rule engine** (default) — `engine.js`; works with no key and no internet, so demos never fail.
- **Gemini** (optional) — paste a Gemini API key under *AI engine settings*; the complaint text and photo are sent to Gemini. Its answer is **validated before use** (`validateModelOutput` in `engine.js`): unknown categories, non-JSON and missing severity are rejected and the offline engine takes over; a missing or invalid confidence is treated as low, so the ticket goes to human review. Use a personal, restricted key: it is kept in your browser's localStorage and sent in the request URL as Google's REST API requires.

## Run
It is a single static file — no build step.
```bash
# open directly
open index.html
# or serve locally
python3 -m http.server 8000
```
Deploy by uploading `index.html` to any static host (Embarko, Netlify, Vercel, GitHub Pages).

## Demo video
[Watch the 90-second demo with voiceover](demo/nagar-mitra-demo.mp4)

Live site: https://tarush-jain18.github.io/nagar-mitra-indore/

## Demo script
1. Click **Example 3** → Run agents → flagged High/Critical for a live-wire risk near a school.
2. Click **Example 1** and run it twice → the second is detected as a duplicate and clustered.
3. Toggle the complaint draft between हिंदी and English.
4. Scroll to the dashboard and move a ticket from Open → In progress → Resolved.

## Roadmap
WhatsApp intake, ward-level heatmap on a real map, public response-time scorecard per department, integration with the city's existing grievance system, rollout to Bhopal, Jabalpur and Gwalior.

## Tech
HTML, CSS, vanilla JavaScript (`engine.js` holds all triage logic), Web Speech API (hi-IN voice input), Google Gemini API. Tests use Node's built-in test runner (Node 18+); no dependencies.

Dashboard sample complaints are illustrative demo data.

## Evaluation (offline engine)

```bash
node --test                  # 17 unit tests for engine.js
node eval/evaluate.js        # held-out evaluation → JSON report
```

**Held-out set** (`eval/holdout.jsonl`, results in `eval/holdout_results.json`): 40 complaints across all 8 departments (Hindi, Hinglish, English), written on 2026-12-11 *after* the rules were frozen, and not used to change them. They were written and labelled by an AI assistant (Claude), so they are synthetic, single-annotator and not IMC data.

| Metric | Result |
|---|---|
| Category accuracy | **32/40 (80%)** |
| Severity exact / within ±1 | 17/40 (42.5%) / 32/40 (80%) |
| Critical (5/5) complaints scored 3 or lower | **4 of 6** |

Weakest areas: encroachment (recall 2/5) and drainage (3/5). Misses include an open manhole routed to Roads, a fallen tree to General, and a leaning wall scored below critical. The critical-miss rate matters most: urgency rules key on a fixed word list ("current", "wire", "accident", …) and miss danger described in other words.

An earlier team-written set of 40 complaints gave 40/40, but the rules were tuned on that same set and it is not in the repository, so it measures fit, not accuracy.

**Limitations:** 40 examples give wide uncertainty (±~12 percentage points); the labels are one annotator's judgement; real citizen complaints will be noisier. Validate on real, anonymised IMC complaints before any deployment.
