# Nagar Mitra Indore

**Track 06 — The Rise of New India (Indore & MP · Civic governance · Clean urban infrastructure)**

**Live demo:** https://tarush-jain18.github.io/nagar-mitra-indore/ · **Video:** [90-second walkthrough](demo/nagar-mitra-demo.mp4)

Nagar Mitra is a multi-agent civic grievance assistant for Indore. Citizens report a problem in **Hindi, Hinglish or English** (text, photo or voice). Five AI agents understand it, classify it, score its urgency, route it to the right Indore Municipal Corporation (IMC) department with a resolution SLA, detect duplicate complaints, and draft the official complaint letter in Hindi and English.

## Problem
Municipal grievance desks receive large volumes of unstructured, multilingual complaints. Manual sorting is slow, urgent hazards (a hanging live wire near a school) wait behind minor ones, and the same issue gets reported many times without being linked.

## Solution — the agent pipeline
| Agent | Job |
|---|---|
| Listener | Detects language (Hindi / Hinglish / English) and intent |
| Classifier | Issue type: garbage, water, roads, streetlights, drainage, encroachment, stray animals |
| Prioritiser | Urgency score 1–5 from risk signals (live wire, accident, school, hospital, days pending, disease risk) |
| Router | Assigns the IMC department + SLA; merges duplicates in the same locality and raises their priority; flags low-confidence cases for human review |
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
- **Offline bilingual rule engine** (default) — works with no key and no internet, so demos never fail.
- **Gemini** (optional) — paste a Gemini API key under *AI engine settings* on the deployed site; the complaint text and photo are sent to Gemini for classification and scoring, with automatic fallback to the offline engine on any error.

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
HTML, CSS, vanilla JavaScript, Web Speech API (hi-IN voice input), Google Gemini API.

Dashboard sample complaints are illustrative demo data.

## Benchmark (offline engine)
On 40 sample complaints written by the team (Hindi, Hinglish, English; 7 departments) the offline engine classifies the issue type correctly in 40/40 cases and scores urgency within ±1 level in 40/40. The keyword rules were tuned on this same set, so real-world accuracy will be lower until validated on IMC data.

## Authors

- [Tarush Jain](https://github.com/tarush-jain18)
- [Tanishka Singh](https://github.com/Tanscode24)

## License

[MIT](LICENSE)
