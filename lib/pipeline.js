/*
 * Yaad parsing pipeline (server side).
 *
 *   transcript
 *     -> GEMINI_API_KEY set?  ONE Gemini call -> { intent, scope, items[] }
 *          Gemini owns: intent, splitting one sentence into items, varied phrasing.
 *     -> rules then resolve date/time on EVERY item and win over Gemini.
 *          Gemini never returns a calendar date: only `dateHint` words, and a hint
 *          is used only if those words were really spoken.
 *     -> no key, Gemini error, bad JSON or 8 s timeout: rules do everything.
 *
 * Pure apart from `fetch`, which is injectable so tests can fake Gemini.
 */
'use strict';

const P = require('../js/parser');

const INTENTS = ['add', 'count', 'list', 'done', 'partial', 'postpone', 'language'];
const SCOPES = ['today', 'tomorrow', 'pending', 'partial', 'all'];
const LANG_NAMES = { hi: 'Hindi', mr: 'Marathi', en: 'English' };

function buildPrompt(text, today, lang) {
  return [
    'You turn one spoken sentence into reminder instructions for "Yaad", a voice-only reminder app in India.',
    'The speaker may use Hindi, Marathi, English or a mix, in Devanagari or Latin script. Their chosen app language is ' +
      (LANG_NAMES[lang] || 'Hindi') + '. Today is ' + today + '.',
    '',
    'Return ONLY this JSON, nothing else:',
    '{',
    '  "intent": "add" | "count" | "list" | "done" | "partial" | "postpone" | "language",',
    '  "scope":  "today" | "tomorrow" | "pending" | "partial" | "all" | null,',
    '  "items": [ { "text": "...", "dateHint": "...", "timeHint": "...", "category": "...", "percentDone": null } ]',
    '}',
    '',
    'Intents:',
    '- add: the speaker wants something remembered. One sentence may contain SEVERAL separate items',
    '  ("kal bill bharna hai, aur mangalwar bank jaana hai") - return ONE object per item, in spoken order.',
    '- count: asks HOW MANY ("kitne kaam hain", "udya kiti kaam aahet"). Set scope.',
    '- list: asks WHAT is due or pending ("aaj kya hai", "sab batao"). Set scope.',
    '- done: says something is finished ("bijli ka bill ho gaya", "jhaala"). items[0].text = the thing that is done.',
    '- partial: part of something is done ("tees pratishat ho gaya, baaki das tareekh ko"). percentDone = number or null.',
    '- postpone: move an EXISTING reminder to later ("kal pe daal do", "udya var dhakal", "push it to next week",',
    '  "not today"). items[0].text = the thing being moved ("" if not named), dateHint = the new date words or "".',
    '- language: wants to change the app language ("bhasha badlo", "change language").',
    'scope is null unless intent is count or list. If a question has no time word, scope is "today".',
    '',
    'Item fields:',
    '- text: the item in the speaker\'s own words, copied from the sentence (keep their script). Do not translate.',
    '- dateHint: the date words EXACTLY as spoken, copied verbatim ("das tareekh", "agle mangalwar", "udya").',
    '  Do NOT convert them to a calendar date. Use "" if no date was said.',
    '- timeHint: the time words exactly as spoken ("shaam paanch baje"), or "".',
    '- category: one of Bill, Loan, Medicine, School fee, Appointment, Meeting, Other.',
    '- percentDone: only for partial, a number 1-100, else null.',
    'Never invent an item, a date or a time that was not spoken. If unsure, return fewer items.',
    '',
    'Sentence: ' + JSON.stringify(text)
  ].join('\n');
}

// Models change: gemini-2.5-flash is closed to new keys, and a "latest" alias can be
// busy (503). gemini-flash-lite-latest answered the real prompt in ~1.6 s; the others
// are fallbacks. (Measured 30 Nov 2026.) 
// busy (503). Try the configured model first, then these, within ONE time budget.
const FALLBACK_MODELS = ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-3-flash-preview'];
const RETRYABLE = /HTTP (404|429|500|502|503)/;

async function callGemini({ text, today, lang, key, model, fetchImpl, timeoutMs }) {
  const deadline = Date.now() + (timeoutMs || 8000);
  const models = [model || FALLBACK_MODELS[0]].concat(FALLBACK_MODELS).filter((m, i, a) => m && a.indexOf(m) === i);
  let lastErr = null;
  for (const m of models) {
    const left = deadline - Date.now();
    if (left <= 50) throw lastErr || new Error('timeout');
    try {
      return await callOnce({ text, today, lang, key, model: m, fetchImpl, timeoutMs: left });
    } catch (err) {
      lastErr = err;
      if (!RETRYABLE.test(err.message)) throw err;   // bad JSON, timeout: no point trying another model
    }
  }
  throw lastErr;
}

async function callOnce({ text, today, lang, key, model, fetchImpl, timeoutMs }) {
  const doFetch = fetchImpl || fetch;
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error('timeout')); }, timeoutMs || 8000);
  });
  try {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model || 'gemini-flash-lite-latest') + ':generateContent';
    const request = doFetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: buildPrompt(text, today, lang) }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0 }
      }),
      signal: controller.signal
    }).then(async (resp) => {
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const data = await resp.json();
      const out = data && data.candidates && data.candidates[0] && data.candidates[0].content &&
        data.candidates[0].content.parts && data.candidates[0].content.parts[0] &&
        data.candidates[0].content.parts[0].text;
      if (!out) throw new Error('empty response');
      return JSON.parse(String(out).replace(/```json|```/gi, '').trim());
    });
    return await Promise.race([request, timeout]);
  } catch (err) {
    throw new Error(err.name === 'AbortError' ? 'timeout' : (err.message || 'error'));
  } finally {
    clearTimeout(timer);
  }
}

// Were these words really in the transcript? (Guards dateHint / timeHint / items.)
function spoken(words, transcript) {
  const said = P.normalize(transcript).trim().split(/\s+/).filter(Boolean);
  const hint = P.normalize(words).trim().split(/\s+/).filter(Boolean);
  return hint.length > 0 && hint.every((w) => said.includes(w));
}

// An item must share at least one content word with what was said.
function grounded(itemText, transcript) {
  const words = P.contentWords(itemText);
  const said = P.normalize(transcript).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return spoken(itemText, transcript);
  return words.some((w) => said.some((s) => P.sameWord(w, s)));
}

// Rules resolve the date and time of ONE Gemini item. A rule date always wins.
function resolveItem(it, transcript, opts) {
  const text = String(it.text || '').trim();
  const r = P.parse(text, opts);
  if (!r.date && it.dateHint && spoken(it.dateHint, transcript)) {
    const d = P.parse(String(it.dateHint), opts).date;
    if (d) { r.date = d; r.dateRule = 'hint'; }
  }
  if (!r.time && it.timeHint && spoken(it.timeHint, transcript)) {
    const t = P.parse(String(it.timeHint), opts).time;
    if (t) r.time = t;
  }
  if (r.category === 'Other' && P.CATEGORIES.includes(it.category)) r.category = it.category;
  r.lang = P.detectTaskLang(transcript, opts && opts.lang);   // the language that was SPOKEN, not Gemini's
  r.source = 'gemini+rules';
  return r;
}

function rulesResult(text, opts, source) {
  const r = P.route(text, opts);
  return {
    kind: r.kind,
    scope: r.scope || null,
    intent: r.scope || null,
    items: r.items.map((i) => Object.assign(i, { source })),
    words: r.words,
    newDate: r.newDate,
    matchText: r.matchText,
    postponeCandidate: r.postponeCandidate,
    engine: 'rules',
    source
  };
}

// Combine Gemini's structure with the rules' dates.
function mergeAi(ai, text, opts) {
  if (!ai || typeof ai !== 'object' || !INTENTS.includes(ai.intent)) throw new Error('bad intent');
  const rules = P.route(text, opts);
  const out = (o) => Object.assign({ scope: null, intent: null, items: [], engine: 'gemini+rules', source: 'gemini+rules' }, o);

  // Safety: if the rules see a question, a count or a language change, it is never turned into items.
  if (['count', 'list', 'language', 'postpone'].includes(rules.kind) && ['add', 'partial'].includes(ai.intent)) {
    return Object.assign(rulesResult(text, opts, 'rules (overrode ai: ' + ai.intent + ')'), { engine: 'rules' });
  }

  switch (ai.intent) {
    case 'language':
      return out({ kind: 'language' });
    case 'count':
    case 'list': {
      const scope = SCOPES.includes(ai.scope) ? ai.scope : (rules.scope || 'today');
      return out({ kind: ai.intent, scope, intent: scope });
    }
    case 'postpone': {
      // Rules own the new date; Gemini only tells us WHAT is being moved.
      const p = P.postponeInfo(text, opts);
      const what = (Array.isArray(ai.items) && ai.items[0] && ai.items[0].text) || '';
      return out({ kind: 'postpone', newDate: p.newDate, words: what ? P.contentWords(what) : p.words, matchText: what || text });
    }
    case 'done': {
      const what = (Array.isArray(ai.items) && ai.items[0] && ai.items[0].text) || text;
      return out({ kind: 'done', words: P.contentWords(what), matchText: what });
    }
    case 'partial': {
      const base = P.parse(text, opts);                    // rules own the new date
      const pctAi = ai.items && ai.items[0] && Number(ai.items[0].percentDone);
      const pct = (base.partial && base.partial.percent) || (pctAi > 0 && pctAi <= 100 ? Math.round(pctAi) : null);
      base.partial = Object.assign({ fraction: null, amountDone: base.amount, newDate: base.date }, base.partial || {});
      if (pct && !base.partial.percent) { base.partial.percent = pct; base.partial.fraction = 'percent'; }
      if (!base.partial.fraction) base.partial.fraction = 'some';
      base.source = 'gemini+rules';
      return out({ kind: 'partial', items: [base] });
    }
    default: { // add
      const raw = Array.isArray(ai.items) ? ai.items : [];
      const items = P.inheritDates(raw
        .filter((it) => it && typeof it.text === 'string' && it.text.trim() && grounded(it.text, text))
        .map((it) => resolveItem(it, text, opts)));
      if (!items.length) throw new Error('no grounded items');
      // A Devanagari sentence must keep Devanagari task text: if Gemini translated it,
      // use the rules instead, so a Marathi or Hindi card never shows English.
      const DEV = /[ऀ-ॿ]/;
      if (DEV.test(text) && raw.some((it) => it && it.text && !DEV.test(it.text))) throw new Error('ai translated the task text');
      return out({ kind: items.length > 1 ? 'plan' : 'add', items });
    }
  }
}

/*
 * The whole pipeline. Never throws; always answers.
 * -> { kind, scope, items, words?, engine, source }
 */
async function runPipeline({ text, today, lang, key, model, fetchImpl, timeoutMs }) {
  const opts = { today, lang };
  if (!key) return rulesResult(text, opts, 'rules');
  try {
    const ai = await callGemini({ text, today, lang, key, model, fetchImpl, timeoutMs });
    return mergeAi(ai, text, opts);
  } catch (err) {
    return rulesResult(text, opts, 'rules (ai failed: ' + err.message + ')');
  }
}

module.exports = { runPipeline, mergeAi, buildPrompt, callGemini, spoken };
