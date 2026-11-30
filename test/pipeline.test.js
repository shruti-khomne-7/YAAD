// The parsing pipeline: one Gemini call for intent + splitting, rules own every date.
// Gemini is faked here, so these tests need no key and no network.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/parser.js');
const { runPipeline, buildPrompt } = require('../lib/pipeline.js');

const TODAY = '2026-03-12'; // Thursday

// A fake fetch that answers like Gemini with the given JSON (optionally after a delay).
function fakeGemini(obj, delayMs = 0) {
  return async () => {
    await new Promise((r) => setTimeout(r, delayMs));
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: typeof obj === 'string' ? obj : JSON.stringify(obj) }] } }] }) };
  };
}
const run = (text, ai, extra = {}) => runPipeline(Object.assign({ text, today: TODAY, lang: 'hi', key: 'test-key', fetchImpl: fakeGemini(ai) }, extra));

// ---------------------------------------------------------------- queries: any phrasing
const QUERIES = [
  ['udya kiti kaam aahet', 'count', 'tomorrow'],
  ['kal kitne kaam hain', 'count', 'tomorrow'],
  ['aaj kya hai', 'list', 'today'],
  ['sab batao', 'list', 'all'],
  ['kaam kitne hain kal', 'count', 'tomorrow'],      // word order does not matter
  ['kitne kaam hain', 'count', 'today'],             // no scope -> today
  ['kya hai', 'list', 'today'],
  ['उद्या किती काम आहेत', 'count', 'tomorrow'],       // Devanagari = Latin
  ['कल कितने काम हैं', 'count', 'tomorrow'],
  ['aajche kaam sanga', 'list', 'today'],
  ['shillak kay aahe', 'list', 'pending'],
  ['kitne kaam baaki hain', 'count', 'pending'],
  ['ardha kay aahe', 'list', 'partial'],
  ['saglya goshti sanga', 'list', 'all'],
  ['what is left', 'list', 'pending'],
  ['how many today', 'count', 'today']
];

test('queries match any phrasing: question marker + scope marker, in any order', () => {
  for (const [text, kind, scope] of QUERIES) {
    const r = P.route(text, { today: TODAY });
    assert.equal(r.kind, kind, text);
    assert.equal(r.scope, scope, text);
    assert.deepEqual(r.items, [], text + ' must create no item');
  }
});

test('reminders that merely contain "bata" / "kal" are not queries', () => {
  assert.equal(P.route('kal doctor ko bata dena', { today: TODAY }).kind, 'add');
  assert.equal(P.route('kal bijli ka bill bharna hai', { today: TODAY }).kind, 'add');
  assert.equal(P.route('aadha bhar diya, baaki agle hafte', { today: TODAY }).kind, 'partial');
});

test('a query creates no item, with or without Gemini (even if Gemini says "add")', async () => {
  for (const [text] of QUERIES.slice(0, 4)) {
    const noKey = await runPipeline({ text, today: TODAY, key: '' });
    assert.deepEqual(noKey.items, [], text);
    const lying = await run(text, { intent: 'add', scope: null, items: [{ text: 'kaam', dateHint: '' }] });
    assert.ok(['count', 'list'].includes(lying.kind), text + ' stayed a query');
    assert.deepEqual(lying.items, [], text);
  }
});

// ---------------------------------------------------------------- splitting
test('a three-item sentence splits into three with three distinct dates (rules only and Gemini)', async () => {
  const text = 'Kal bijli ka bill bharna hai, aur agle mangalwar bank jaana hai, phir das tareekh ko school ki fees.';
  const rules = await runPipeline({ text, today: TODAY, key: '' });
  assert.equal(rules.kind, 'plan');
  assert.deepEqual(rules.items.map((i) => i.date), ['2026-03-13', '2026-03-17', '2026-04-10']);

  const ai = await run(text, {
    intent: 'add', scope: null, items: [
      { text: 'bijli ka bill bharna hai', dateHint: 'kal', timeHint: '', category: 'Bill', percentDone: null },
      { text: 'bank jaana hai', dateHint: 'agle mangalwar', timeHint: '', category: 'Other', percentDone: null },
      { text: 'school ki fees', dateHint: 'das tareekh', timeHint: '', category: 'School fee', percentDone: null }
    ]
  });
  assert.equal(ai.kind, 'plan');
  assert.equal(ai.engine, 'gemini+rules');
  assert.deepEqual(ai.items.map((i) => i.date), ['2026-03-13', '2026-03-17', '2026-04-10']);
  assert.equal(new Set(ai.items.map((i) => i.date)).size, 3);
});

test('Gemini can split what the rules cannot (no connector at all)', async () => {
  const text = 'kal bijli ka bill parso doctor ke paas';
  assert.equal(P.parseMany(text, { today: TODAY }).length, 1, 'the rules see one item');
  const ai = await run(text, { intent: 'add', items: [{ text: 'bijli ka bill', dateHint: 'kal' }, { text: 'doctor ke paas', dateHint: 'parso' }] });
  assert.deepEqual(ai.items.map((i) => [i.category, i.date]), [['Bill', '2026-03-13'], ['Appointment', '2026-03-14']]);
});

test('"do hazar aur paanch sau" is NOT split', async () => {
  const r = await runPipeline({ text: 'kisht do hazar aur paanch sau rupaye', today: TODAY, key: '' });
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].amount, 2500);
});

// ---------------------------------------------------------------- rules beat Gemini on dates
test('rules beat Gemini on dates', async () => {
  // Gemini's hint says "kal", but the item's own words say "das tareekh": the rule date wins.
  const a = await run('das tareekh ko bijli ka bill', { intent: 'add', items: [{ text: 'das tareekh ko bijli ka bill', dateHint: 'kal' }] });
  assert.equal(a.items[0].date, '2026-04-10');

  // Gemini slips in a calendar date: it is ignored. Only spoken words are resolved, by the rules.
  const b = await run('das tareekh ko bijli ka bill', { intent: 'add', items: [{ text: 'bijli ka bill', dateHint: 'das tareekh', date: '2026-12-25' }] });
  assert.equal(b.items[0].date, '2026-04-10');

  // A hint whose words were never spoken is ignored: no invented date.
  const c = await run('bijli ka bill', { intent: 'add', items: [{ text: 'bijli ka bill', dateHint: '15 december' }] });
  assert.equal(c.items[0].date, null);

  // A hint that converts to a calendar date string is not a spoken date either.
  const d = await run('kal bijli ka bill', { intent: 'add', items: [{ text: 'bijli ka bill', dateHint: '2026-03-20' }] });
  assert.equal(d.items[0].date, null, 'only words that were said become dates');
});

test('rules resolve the time; an unspoken time hint is ignored', async () => {
  const a = await run('kal shaam paanch baje doctor', { intent: 'add', items: [{ text: 'doctor', dateHint: 'kal', timeHint: 'shaam paanch baje' }] });
  assert.equal(a.items[0].time, '17:00');
  const b = await run('kal doctor', { intent: 'add', items: [{ text: 'doctor', dateHint: 'kal', timeHint: 'subah das baje' }] });
  assert.equal(b.items[0].time, null);
});

test('Gemini may never invent an item', async () => {
  const r = await run('kal bijli ka bill', { intent: 'add', items: [{ text: 'bijli ka bill', dateHint: 'kal' }, { text: 'doodh lana', dateHint: 'kal' }] });
  assert.deepEqual(r.items.map((i) => i.text), ['bijli ka bill']);
});

test('Gemini intents: done, partial (with percentDone), language, count with scope', async () => {
  const done = await run('bijli wala ho gaya', { intent: 'done', items: [{ text: 'bijli ka bill' }] });
  assert.equal(done.kind, 'done');
  assert.deepEqual(done.items, []);
  const part = await run('tees pratishat ho gaya, baaki das tareekh ko', { intent: 'partial', items: [{ text: 'school fees', percentDone: 30, dateHint: 'das tareekh' }] });
  assert.equal(part.kind, 'partial');
  assert.equal(part.items[0].partial.percent, 30);
  assert.equal(part.items[0].partial.newDate, '2026-04-10');
  const lang = await run('mujhe marathi mein baat karni hai', { intent: 'language', items: [] });
  assert.equal(lang.kind, 'language');
  const cnt = await run('kal ke liye kitna kaam pada hai', { intent: 'count', scope: 'tomorrow', items: [] });
  assert.deepEqual([cnt.kind, cnt.scope], ['count', 'tomorrow']);
});

// ---------------------------------------------------------------- fallback
test('no key, a timeout, bad JSON or an HTTP error: the rules do everything', async () => {
  const text = 'kal bijli ka bill';
  const noKey = await runPipeline({ text, today: TODAY, key: '' });
  assert.equal(noKey.source, 'rules');
  assert.equal(noKey.items[0].date, '2026-03-13');

  const slow = await runPipeline({ text, today: TODAY, key: 'k', fetchImpl: fakeGemini({ intent: 'add', items: [] }, 200), timeoutMs: 30 });
  assert.match(slow.source, /ai failed: timeout/);
  assert.equal(slow.items[0].date, '2026-03-13');

  const junk = await runPipeline({ text, today: TODAY, key: 'k', fetchImpl: fakeGemini('this is not json') });
  assert.match(junk.source, /ai failed/);
  assert.equal(junk.items[0].date, '2026-03-13');

  const http = await runPipeline({ text, today: TODAY, key: 'k', fetchImpl: async () => ({ ok: false, status: 429 }) });
  assert.match(http.source, /ai failed: HTTP 429/);

  const weird = await run(text, { intent: 'explode', items: [] });
  assert.match(weird.source, /ai failed: bad intent/);
});

test('the Gemini prompt asks for the exact JSON, verbatim date words and no invented items', () => {
  const p = buildPrompt('kal bill', TODAY, 'mr');
  assert.match(p, /"intent": "add" \| "count" \| "list" \| "done" \| "partial" \| "postpone" \| "language"/);
  assert.match(p, /"scope":  "today" \| "tomorrow" \| "pending" \| "partial" \| "all" \| null/);
  assert.match(p, /dateHint/);
  assert.match(p, /Do NOT convert them to a calendar date/);
  assert.match(p, /SEVERAL separate items/);
  assert.match(p, /Never invent an item/);
  assert.match(p, /Hindi, Marathi, English or a mix/);
  assert.match(p, /Marathi\. Today is 2026-03-12/);
});

// ---------------------------------------------------------------- live-model problems, faked
test('a retired or busy model (404 / 503) falls through to the next current Flash model', async () => {
  const tried = [];
  const fetchImpl = async (url) => {
    const model = /models\/([^:]+):/.exec(url)[1];
    tried.push(model);
    if (model === 'gemini-2.5-flash') return { ok: false, status: 404 };      // closed to new keys
    if (model === 'gemini-flash-lite-latest' || model === 'gemini-flash-latest') return { ok: false, status: 503 };   // busy
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ intent: 'add', items: [{ text: 'bijli ka bill', dateHint: 'kal' }] }) }] } }] }) };
  };
  const r = await runPipeline({ text: 'kal bijli ka bill', today: TODAY, key: 'k', model: 'gemini-2.5-flash', fetchImpl });
  assert.deepEqual(tried, ['gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-3-flash-preview']);
  assert.equal(r.engine, 'gemini+rules');
  assert.equal(r.items[0].date, '2026-03-13');
});

test('Gemini never decides a task\'s language, and translated task text is refused', async () => {
  const MR = 'उद्या संध्याकाळी पाच वाजता लाईट बिल भरायचं आहे';
  const ok = await run(MR, { intent: 'add', items: [{ text: 'लाईट बिल भरायचं', dateHint: 'उद्या', timeHint: 'संध्याकाळी पाच वाजता' }] });
  assert.equal(ok.engine, 'gemini+rules');
  assert.deepEqual([ok.items[0].lang, ok.items[0].date, ok.items[0].time], ['mr', '2026-03-13', '17:00']);
  const translated = await run(MR, { intent: 'add', items: [{ text: 'pay light bill', dateHint: 'tomorrow' }] });
  assert.match(translated.source, /ai failed: ai translated the task text/);
  assert.deepEqual([translated.items[0].lang, translated.items[0].date, translated.items[0].time], ['mr', '2026-03-13', '17:00'], 'the rules keep it Marathi');
});
