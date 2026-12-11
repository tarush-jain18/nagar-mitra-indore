const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');

// ------------------------------------------------------------ offline engine

test('classifies the four bundled examples', () => {
  const cases = [
    ['विजय नगर में 3 दिन से कचरा नहीं उठा, बहुत बदबू आ रही है', 'garbage'],
    ['Palasia main road pe bada gaddha hai, kal ek scooty wala gir gaya', 'road'],
    ['Khajrana school ke paas street light ka wire latak raha hai, current ka dar hai', 'light'],
    ['सुदामा नगर में नाली ओवरफ्लो हो रही है, मच्छर बढ़ गए हैं', 'drain'],
  ];
  for (const [text, cat] of cases) assert.equal(E.offline(text).cat, cat, text);
});

test('live wire near a school is critical', () => {
  const r = E.offline('Khajrana school ke paas street light ka wire latak raha hai, current ka dar hai');
  assert.equal(r.sev, 5);
  assert.ok(r.signals.includes('current'));
});

test('severity is always 1-5 and signals at most 4', () => {
  const r = E.offline('current wire accident school hospital dengue flood night elderly fell');
  assert.equal(r.sev, 5);
  assert.ok(r.signals.length <= 4);
  assert.ok(E.offline('').sev >= 1);
});

test('unrecognised complaint goes to General with low confidence (human review)', () => {
  const r = E.offline('something is wrong');
  assert.equal(r.cat, 'general');
  assert.ok(E.needsReview(r));
});

test('language detection', () => {
  assert.equal(E.detectLanguage('नाली ओवरफ्लो हो रही है'), 'Hindi');
  assert.equal(E.detectLanguage('road pe gaddha hai kal se'), 'Hinglish');
  assert.equal(E.detectLanguage('There is a pothole near the bus stop'), 'English');
  // A single "pe"/"ka" in English text is not enough (old heuristic said Hinglish)
  assert.equal(E.detectLanguage('Water leak on the main pipe at ka-12 block'), 'English');
});

test('locality detection in English and Hindi', () => {
  assert.equal(E.detectLoc('Garbage near Vijay Nagar square'), 'Vijay Nagar');
  assert.equal(E.detectLoc('राजवाड़ा के पास पानी'), 'Rajwada');
  assert.equal(E.detectLoc('MR-10 service road'), 'MR-10');
  assert.equal(E.detectLoc('nowhere in particular'), undefined);
});

// ------------------------------------------------------------ model output validation

const ok = (raw) => E.validateModelOutput(raw, 'pani nahi aa raha');

test('accepts a well-formed model answer', () => {
  const v = ok({ cat: 'water', sev: 4, lang: 'Hinglish', signals: ['no supply'], summary: 'No water', confidence: 0.9 });
  assert.equal(v.ok, true);
  assert.deepEqual(v.value, { cat: 'water', sev: 4, lang: 'Hinglish', signals: ['no supply'], summary: 'No water', confidence: 0.9 });
});

test('rejects hallucinated categories and non-objects', () => {
  for (const raw of [null, 'water', [], { cat: 'police', sev: 3 }, { cat: 'constructor', sev: 3 }, { sev: 3 }]) {
    assert.equal(ok(raw).ok, false, JSON.stringify(raw));
  }
});

test('rejects a missing severity instead of inventing one', () => {
  assert.equal(ok({ cat: 'water' }).ok, false);
  assert.equal(ok({ cat: 'water', sev: 'high' }).ok, false);
});

test('missing or garbled confidence forces human review', () => {
  // Regression (NM-3): a missing confidence used to default to 0.8 and skip review.
  for (const confidence of [undefined, null, '', 'very', NaN]) {
    const v = ok({ cat: 'water', sev: 3, confidence });
    assert.equal(v.ok, true);
    assert.equal(v.value.confidence, E.UNKNOWN_CONFIDENCE);
    assert.ok(E.needsReview(v.value));
  }
});

test('clamps severity and confidence, cleans signals, summary and language', () => {
  const v = ok({
    cat: 'road', sev: 99, confidence: 7, lang: 'Klingon',
    signals: ['a', 42, { x: 1 }, '  b  ', '', 'c', 'd', 'e'], summary: 'x'.repeat(500),
  }).value;
  assert.equal(v.sev, 5);
  assert.equal(v.confidence, 1);
  assert.deepEqual(v.signals, ['a', 'b', 'c', 'd']);
  assert.equal(v.summary.length, 200);
  assert.equal(v.lang, 'Hinglish'); // falls back to detection on the complaint text
  assert.equal(ok({ cat: 'road', sev: -3, confidence: -1 }).value.sev, 1);
});

test('parses fenced JSON and survives garbage', () => {
  assert.deepEqual(E.parseModelText('```json\n{"cat":"water","sev":2}\n```'), { cat: 'water', sev: 2 });
  assert.equal(E.parseModelText('Sure! Here you go: {cat: water}'), null);
  assert.equal(E.parseModelText(undefined), null);
});

// ------------------------------------------------------------ duplicates

const open = (id, text, loc = 'Rajwada', cat = 'garbage', status = 'Open') => ({ id, text, loc, cat, status });

test('similar complaint in the same locality and category is a duplicate', () => {
  const tickets = [open('NM-1', 'Garbage not collected for 4 days near Rajwada temple, bad smell')];
  const dup = E.findDuplicate(tickets, { loc: 'Rajwada', cat: 'garbage', text: 'garbage not collected near Rajwada temple' });
  assert.equal(dup && dup.id, 'NM-1');
});

test('unrelated complaint in the same locality and category is NOT merged', () => {
  // Regression (NM-2): any open ticket with the same locality + category was merged.
  const tickets = [open('NM-1', 'Garbage not collected for 4 days near Rajwada temple, bad smell')];
  const dup = E.findDuplicate(tickets, { loc: 'Rajwada', cat: 'garbage', text: 'dead dog lying in the dustbin at the bus stand' });
  assert.equal(dup, null);
});

test('resolved tickets and other localities/categories are ignored', () => {
  const text = 'Garbage not collected near Rajwada temple';
  const tickets = [open('A', text, 'Rajwada', 'garbage', 'Resolved'), open('B', text, 'Palasia'), open('C', text, 'Rajwada', 'water')];
  assert.equal(E.findDuplicate(tickets, { loc: 'Rajwada', cat: 'garbage', text }), null);
});

test('picks the most similar of several candidates', () => {
  const tickets = [open('A', 'garbage pile near temple'), open('B', 'garbage pile near temple gate since monday')];
  const dup = E.findDuplicate(tickets, { loc: 'Rajwada', cat: 'garbage', text: 'garbage pile near temple gate since monday morning' });
  assert.equal(dup.id, 'B');
});

test('jaccard handles Hindi and empty text', () => {
  assert.ok(E.jaccard('कचरा नहीं उठा बदबू', 'कचरा उठा नहीं बदबू आ रही') > 0.5);
  assert.equal(E.jaccard('', 'anything'), 0);
});
