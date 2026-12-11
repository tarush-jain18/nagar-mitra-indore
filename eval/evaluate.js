#!/usr/bin/env node
/*
 * Evaluate the offline engine on a labelled JSONL set.
 *
 *   node eval/evaluate.js                       # eval/holdout.jsonl
 *   node eval/evaluate.js path/to/set.jsonl
 *
 * Each line: {"text": "...", "cat": "<department key>", "sev": 1-5}
 * Reports category accuracy, per-category precision/recall, a confusion
 * matrix, severity exact / within ±1, and the critical-miss rate (sev-5
 * complaints scored 3 or below).
 */
const fs = require('fs');
const path = require('path');
const E = require('../engine.js');

const file = process.argv[2] || path.join(__dirname, 'holdout.jsonl');
const rows = fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));

const cats = Object.keys(E.DEPTS);
const confusion = Object.fromEntries(cats.map((c) => [c, Object.fromEntries(cats.map((p) => [p, 0]))]));
let correct = 0, sevExact = 0, sevWithin1 = 0, critical = 0, criticalMissed = 0;
const misses = [];

for (const row of rows) {
  if (!E.DEPTS[row.cat]) throw new Error(`Unknown label category ${row.cat}`);
  const pred = E.offline(row.text);
  confusion[row.cat][pred.cat] += 1;
  if (pred.cat === row.cat) correct += 1;
  else misses.push({ text: row.text, expected: row.cat, predicted: pred.cat });
  if (pred.sev === row.sev) sevExact += 1;
  if (Math.abs(pred.sev - row.sev) <= 1) sevWithin1 += 1;
  if (row.sev === 5) {
    critical += 1;
    if (pred.sev <= 3) criticalMissed += 1;
  }
}

const perClass = {};
for (const c of cats) {
  const tp = confusion[c][c];
  const support = Object.values(confusion[c]).reduce((a, b) => a + b, 0);
  const predicted = cats.reduce((a, r) => a + confusion[r][c], 0);
  perClass[c] = {
    support,
    precision: predicted ? +(tp / predicted).toFixed(3) : null,
    recall: support ? +(tp / support).toFixed(3) : null,
  };
}

const n = rows.length;
const report = {
  file: path.relative(process.cwd(), file),
  n,
  category_accuracy: +(correct / n).toFixed(3),
  severity_exact: +(sevExact / n).toFixed(3),
  severity_within_1: +(sevWithin1 / n).toFixed(3),
  critical_complaints: critical,
  critical_scored_3_or_lower: criticalMissed,
  per_category: perClass,
  confusion_rows_expected_cols_predicted: confusion,
  misclassified: misses,
};
console.log(JSON.stringify(report, null, 2));
