/*
 * Nagar Mitra — deterministic triage engine.
 *
 * Everything here is pure and has no DOM access, so it can be unit-tested with
 * `node --test`. It is loaded as a classic script by index.html (exposing
 * window.NagarEngine, so the page still works when opened from disk) and as a
 * CommonJS module by the tests.
 *
 * The LLM (Gemini) is optional. Its output is never used directly: it must
 * pass validateModelOutput(), and the department, SLA, duplicate detection and
 * the complaint letter always come from the deterministic code below.
 */
(function (root, factory) {
  const engine = factory();
  if (typeof module === 'object' && module.exports) module.exports = engine;
  else root.NagarEngine = engine;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const LOC=['Vijay Nagar','Palasia','Rajwada','Bhawarkua','Sudama Nagar','Khajrana','Rau','Banganga','Malharganj','Annapurna','MR-10','Scheme 54'];
  const LOC_ALT={'Vijay Nagar':['vijay nagar','vijaynagar','विजय नगर'],'Palasia':['palasia','पलासिया'],'Rajwada':['rajwada','राजवाड़ा'],'Bhawarkua':['bhawarkua','bhanwarkua','bhawarkuan','भंवरकुआं','भंवरकुआ'],'Sudama Nagar':['sudama nagar','सुदामा नगर'],'Khajrana':['khajrana','खजराना'],'Rau':['rau','राऊ'],'Banganga':['banganga','बाणगंगा'],'Malharganj':['malharganj','मल्हारगंज'],'Annapurna':['annapurna','अन्नपूर्णा'],'MR-10':['mr-10','mr 10','mr10'],'Scheme 54':['scheme 54','स्कीम 54']};
  const detectLoc=t=>{t=t.toLowerCase();return LOC.find(l=>LOC_ALT[l].some(a=>/[ऀ-ॿ]/.test(a)?t.includes(a):new RegExp('(^|[^a-z])'+a.replace(/[-]/g,'\\-')+'([^a-z]|$)').test(t)))};
  const DEPTS={
    garbage:{name:'Solid Waste Management',hi:'ठोस अपशिष्ट प्रबंधन',sla:12,kw:['garbage','kachra','kachra','कचरा','कूड़ा','कूड़े','कचरे','kude','kooda','kuda','dustbin','waste','gaadi nahi','गाड़ी नहीं','smell','बदबू','badbu','dump']},
    water:{name:'Water Supply (Narmada)',hi:'जल प्रदाय (नर्मदा)',sla:24,kw:['water','pani','paani','pipe line','line toot','borewell','पानी','nal','नल','pipeline','पाइपलाइन','leak','लीकेज','supply','tanker','गंदा पानी','dirty water']},
    road:{name:'Roads & Potholes',hi:'सड़क एवं गड्ढे',sla:72,kw:['road','sadak','sadkon','tree fell','fallen tree','ped gir','पेड़ गिर','सड़क','pothole','gaddha','गड्ढा','गड्ढे','footpath','speed breaker','डामर']},
    light:{name:'Street Lighting',hi:'स्ट्रीट लाइट',sla:48,kw:['streetlight','street light','light','लाइट','बत्ती','andhera','अंधेरा','pole','खंभा','wire','तार','current','करंट']},
    drain:{name:'Drainage & Sewerage',hi:'नाली एवं सीवरेज',sla:24,kw:['drain','nali','naali','mosquito','machhar','macchar','dengue','stagnant','नाली','sewer','सीवर','gutter','गटर','chamber','चेंबर','overflow','jam','waterlogging','जलभराव','पानी भर']},
    encroach:{name:'Encroachment Removal',hi:'अतिक्रमण निरोधक',sla:96,kw:['encroach','atikraman','अतिक्रमण','thela','ठेला','illegal','kabza','कब्जा','parking','पार्किंग','dukan']},
    general:{name:'General (Ward Office)',hi:'सामान्य (वार्ड कार्यालय)',sla:72,kw:['noise','shor','शोर','loud','music','construction','nirman','निर्माण']},
    animal:{name:'Stray Animal Control',hi:'आवारा पशु नियंत्रण',sla:48,kw:['dead animal','dog','kutta','kutte','कुत्ता','कुत्ते','cow','gaay','गाय','animal','पशु','bandar','monkey']}
  };
  const URG=[['current',2],['करंट',2],['wire',1.5],['तार',1.5],['accident',2],['हादसा',2],['school',1],['स्कूल',1],['hospital',1.5],['अस्पताल',1.5],['bacche','1'],['बच्चे',1],['kaat','2'],['काट',2],['overflow',1],['week',1],['हफ्ते',1],['दिन',0.5],['din',0.5],['days',0.5],['बदबू',0.5],['smell',0.5],['dengue',1.5],['डेंगू',1.5],['मच्छर',1],['flood',1.5],['बुजुर्ग',1],['elderly',1],['रात',0.5],['night',0.5],['गिर',1],['fell',1]];

  // Below this confidence a ticket is flagged for a ward officer to confirm.
  const REVIEW_THRESHOLD = 0.6;
  // Confidence assumed when the model omits or garbles it: deliberately below
  // REVIEW_THRESHOLD, so a missing value can never skip human review.
  const UNKNOWN_CONFIDENCE = 0.5;
  // Minimum token overlap (Jaccard) for two complaints to count as duplicates.
  const DUPLICATE_SIMILARITY = 0.25;
  const LANGS = ['Hindi', 'Hinglish', 'English'];

  // Generic words that should only add a little evidence for a category.
  const WEAK = ['road', 'sadak', 'सड़क', 'water', 'pani', 'paani', 'पानी', 'light', 'लाइट'];

  const DEVANAGARI = /[ऀ-ॿ]/;
  const isHindi = (t) => DEVANAGARI.test(t);

  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Keyword match: Devanagari by substring, Latin at a word start.
  function has(text, word) {
    const w = word.toLowerCase();
    if (DEVANAGARI.test(w)) return text.includes(w);
    return new RegExp('(^|[^a-z])' + escapeRegex(w)).test(text);
  }

  function detectLanguage(text) {
    if (isHindi(text)) return 'Hindi';
    // Several common Roman-script Hindi words are needed, so English text that
    // merely contains "pe" or "ka" is not labelled Hinglish.
    const hits = (text.toLowerCase().match(/\b(hai|hain|nahi|nhi|ka|ki|ke|ko|pe|par|se|wala|wali|bahut|raha|rahi|gaya|gayi|kal|din)\b/g) || []).length;
    return hits >= 2 ? 'Hinglish' : 'English';
  }

  function offline(text) {
    const t = text.toLowerCase();
    let best = 'general';
    let bestScore = 0;
    for (const [key, dept] of Object.entries(DEPTS)) {
      const score = dept.kw
        .filter((w) => has(t, w))
        .reduce((sum, w) => sum + (w.includes(' ') ? 2 : WEAK.includes(w) ? 0.5 : 1), 0);
      if (score > bestScore) {
        bestScore = score;
        best = key;
      }
    }

    let urgency = 2;
    const why = [];
    for (const [w, v] of URG) {
      if (has(t, String(w))) {
        urgency += Number(v);
        why.push(String(w));
      }
    }
    const days = t.match(/(\d+)\s*(din|दिन|days|day)/);
    if (days && +days[1] >= 3) urgency += 0.5;

    return {
      cat: best,
      sev: Math.max(1, Math.min(5, Math.round(urgency))),
      lang: detectLanguage(text),
      signals: [...new Set(why)].slice(0, 4),
      confidence: bestScore ? Math.min(0.95, 0.6 + bestScore * 0.12) : 0.45,
      summary: '',
    };
  }

  /**
   * Validate and normalise an LLM classification. Returns {ok:true, value} or
   * {ok:false, error}. Hallucinated categories and malformed objects are
   * rejected (the caller falls back to the offline engine); optional fields
   * are cleaned rather than trusted.
   */
  function validateModelOutput(raw, text) {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, error: 'model output is not an object' };
    }
    if (typeof raw.cat !== 'string' || !Object.prototype.hasOwnProperty.call(DEPTS, raw.cat)) {
      return { ok: false, error: 'unexpected category' };
    }
    const sev = Number.parseInt(raw.sev, 10);
    if (!Number.isFinite(sev)) return { ok: false, error: 'missing severity' };

    const conf = Number(raw.confidence);
    const confidence = raw.confidence === null || raw.confidence === undefined || raw.confidence === '' || !Number.isFinite(conf)
      ? UNKNOWN_CONFIDENCE
      : Math.max(0, Math.min(1, conf));

    const signals = Array.isArray(raw.signals)
      ? raw.signals.filter((s) => typeof s === 'string' && s.trim()).map((s) => s.trim().slice(0, 80)).slice(0, 4)
      : [];

    return {
      ok: true,
      value: {
        cat: raw.cat,
        sev: Math.max(1, Math.min(5, sev)),
        lang: LANGS.includes(raw.lang) ? raw.lang : detectLanguage(text || ''),
        signals,
        summary: typeof raw.summary === 'string' ? raw.summary.trim().slice(0, 200) : '',
        confidence,
      },
    };
  }

  /** Parse the raw text Gemini returns (may be wrapped in ```json fences). */
  function parseModelText(rawText) {
    try {
      return JSON.parse(String(rawText).replace(/```json|```/g, '').trim());
    } catch (e) {
      return null;
    }
  }

  const needsReview = (classification) => (classification.confidence || 0) < REVIEW_THRESHOLD;

  const STOPWORDS = new Set([
    'the', 'a', 'an', 'is', 'are', 'was', 'of', 'in', 'on', 'at', 'to', 'for', 'and', 'or', 'near', 'from', 'since',
    'hai', 'hain', 'ka', 'ki', 'ke', 'ko', 'se', 'me', 'mein', 'pe', 'par', 'bhi', 'aur', 'ho', 'raha', 'rahi', 'gaya',
    'है', 'हैं', 'का', 'की', 'के', 'को', 'से', 'में', 'पर', 'भी', 'और', 'हो', 'रहा', 'रही', 'गया', 'नहीं', 'nahi',
  ]);

  function tokens(text) {
    return new Set(
      String(text)
        .toLowerCase()
        .split(/[^a-z0-9ऀ-ॿ]+/)
        .filter((w) => w.length > 1 && !STOPWORDS.has(w)),
    );
  }

  function jaccard(a, b) {
    const A = tokens(a);
    const B = tokens(b);
    if (!A.size || !B.size) return 0;
    let inter = 0;
    for (const w of A) if (B.has(w)) inter += 1;
    return inter / (A.size + B.size - inter);
  }

  /**
   * An open ticket is a duplicate only if it is in the same locality AND
   * category AND its text is similar enough. Returns the most similar match.
   */
  function findDuplicate(tickets, ticket, threshold = DUPLICATE_SIMILARITY) {
    let best = null;
    let bestSim = threshold;
    for (const t of tickets) {
      if (t.status === 'Resolved' || t.loc !== ticket.loc || t.cat !== ticket.cat) continue;
      const sim = jaccard(t.text, ticket.text);
      if (sim >= bestSim) {
        bestSim = sim;
        best = t;
      }
    }
    return best;
  }

  return {
    LOC, LOC_ALT, DEPTS, URG, WEAK, LANGS,
    REVIEW_THRESHOLD, UNKNOWN_CONFIDENCE, DUPLICATE_SIMILARITY,
    has, isHindi, detectLoc, detectLanguage, offline,
    validateModelOutput, parseModelText, needsReview,
    tokens, jaccard, findDuplicate,
  };
});
