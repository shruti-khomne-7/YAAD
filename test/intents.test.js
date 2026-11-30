// ONE BUTTON, MANY INTENTS: every utterance is routed before anything is parsed or saved.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/parser.js');
const R = require('../js/readback.js');

const TODAY = '2026-03-12'; // Thursday
const opts = { today: TODAY };
const kind = (t) => P.route(t, opts).kind;

// ---------------------------------------------------------------- routing
const CASES = {
  count: ['kitne kaam baaki hain', 'aaj kitne hain', 'kiti kaam aahet', 'कितने काम बाकी हैं', 'how many tasks are left'],
  list: ['aaj kya hai', 'kal kya hai', 'kya baaki hai', 'sab batao', 'आज क्या है'],
  done: ['ho gaya', 'kar liya', 'hata do', 'jhaala', 'zaala', 'bijli ka bill ho gaya', 'dawai le li', 'बिजली का बिल हो गया', 'bill jhala'],
  partial: ['tees pratishat ho gaya, baaki das tareekh ko', 'aadha ho gaya, baaki agle hafte', '30 percent ho gaya', 'thoda ho gaya, baaki kal'],
  plan: ['Aaj bijli ka bill bharna hai, phir bank jaana hai, aur sham ko dawai leni hai.',
    'kal bill bharna hai uske baad parso doctor ke paas jaana hai',
    'udya light bill bharaycha aahe nantar parva bankat jaycha aahe'],
  language: ['bhasha badlo', 'bhasha badla', 'change language', 'भाषा बदलो'],
  add: ['das tareekh ko bijli ka bill', 'har subah aath baje sugar ki goli', 'kal doctor ke paas jaana hai', 'kisht do hazar aur paanch sau rupaye']
};

for (const [k, phrases] of Object.entries(CASES)) {
  test(`intent "${k}" routes correctly`, () => {
    for (const p of phrases) assert.equal(kind(p), k, p);
  });
}

test('only add / plan / partial carry items; queries, count, done and language carry none', () => {
  for (const k of ['count', 'list', 'done', 'language']) {
    for (const p of CASES[k]) assert.deepEqual(P.route(p, opts).items, [], p);
  }
});

test('a query, a count or a DONE creates no item in the store', () => {
  const mem = {};
  globalThis.localStorage = {
    getItem: (k) => (k in mem ? mem[k] : null),
    setItem: (k, v) => { mem[k] = String(v); },
    removeItem: (k) => { delete mem[k]; }
  };
  delete require.cache[require.resolve('../js/store.js')];
  require('../js/store.js');
  const S = globalThis.YaadStore;
  S.add(P.parse('aaj bijli ka bill', opts));
  S.add(P.parse('kal bank jaana', opts));
  const before = S.all().length;

  // The app's rule: only "add" and "plan" call S.add (and only after ✓).
  for (const p of [...CASES.count, ...CASES.list, ...CASES.done]) {
    const r = P.route(p, opts);
    if (r.kind === 'add' || r.kind === 'plan') r.items.forEach((i) => S.add(i));
  }
  assert.equal(S.all().length, before);
  delete globalThis.localStorage;
});

// ---------------------------------------------------------------- COUNT
test('COUNT gives BOTH: how many today, and the total still open', () => {
  const items = [
    { short: 'bijli ka bill', category: 'Bill', date: TODAY, status: 'open' },
    { short: 'bank jaana', category: 'Other', date: TODAY, status: 'open' },
    { short: 'dawai leni', category: 'Medicine', date: TODAY, status: 'open' },
    { short: 'school fees', category: 'School fee', date: '2026-03-20', status: 'partial' },
    { short: 'kisht', category: 'Loan', date: '2026-03-25', status: 'open' },
    { short: 'gas', category: 'Bill', date: TODAY, status: 'done' }
  ];
  assert.equal(R.answerCount(items, TODAY, 'hi'),
    'आज तीन काम हैं. एक, bijli ka bill. दो, bank jaana. तीन, dawai leni. कुल पाँच काम बाकी हैं.');
  assert.equal(R.answerCount([], TODAY, 'hi'), 'आज कोई काम नहीं है. कुल कुछ भी बाकी नहीं है.');
  assert.match(R.answerCount(items, TODAY, 'mr'), /^आज तीन कामं आहेत\..*एकूण पाच कामं बाकी आहेत\.$/);
});

// ---------------------------------------------------------------- DONE
const LIST = [
  { id: 'a', short: 'bijli ka bill bharna', title: 'kal bijli ka bill bharna hai', category: 'Bill', status: 'open' },
  { id: 'b', short: 'paani ka bill', title: 'paani ka bill', category: 'Bill', status: 'open' },
  { id: 'c', short: 'sugar ki goli', title: 'har subah sugar ki goli', category: 'Medicine', status: 'open' },
  { id: 'd', short: 'bank jaana', title: 'agle mangalwar bank jaana', category: 'Other', status: 'open' },
  { id: 'e', short: 'gas cylinder', title: 'gas cylinder', category: 'Bill', status: 'done' }
];

test('DONE matches an existing item by its words', () => {
  assert.equal(P.pickItem('bijli ka bill ho gaya', LIST).item.id, 'a');
  assert.equal(P.pickItem('bank ho gaya', LIST).item.id, 'd');
  assert.equal(P.pickItem('बिजली का बिल हो गया', LIST).item.id, 'a', 'Devanagari words match too');
  assert.equal(P.pickItem('dawai le li', LIST).item.id, 'c', 'dawai matches by category (Medicine)');
});

test('DONE matches across scripts: Roman words find a Devanagari item and back', () => {
  const dev = [
    { id: 'x', short: 'बैंक जाना', category: 'Other', status: 'open' },
    { id: 'y', short: 'बिजली का बिल भरना', category: 'Bill', status: 'open' },
    { id: 'z', short: 'sugar ki goli', category: 'Medicine', status: 'open' }
  ];
  assert.equal(P.pickItem('bank ho gaya', dev).item.id, 'x');
  assert.equal(P.pickItem('बैंक हो गया', dev).item.id, 'x');
  assert.equal(P.pickItem('shugar ki goli ho gayi', dev).item.id, 'z');
  assert.equal(P.pickItem('शुगर की गोली हो गई', dev).item.id, 'z');
  assert.equal(P.pickItem('doodh ho gaya', dev).status, 'none', 'no false match');
});

test('DONE: two matches -> ask which, reading both out', () => {
  const p = P.pickItem('bill bhar diya', LIST);
  assert.equal(p.status, 'many');
  assert.deepEqual(p.candidates.map((i) => i.id), ['a', 'b']);
  assert.equal(R.chooseText(p.candidates, 'hi'),
    'दो चीज़ें मिलीं. एक, bijli ka bill bharna. दो, paani ka bill. कौन सा? एक या दो बोलिए.');
  assert.equal(P.pickOrdinal('doosra'), 1);
  assert.equal(P.pickOrdinal('ek'), 0);
  assert.equal(P.pickOrdinal('do'), 1);
  assert.equal(P.pickOrdinal('पहला'), 0);
  assert.equal(P.pickOrdinal('दूसरा वाला'), 1);
  assert.equal(P.pickOrdinal('दुसरा'), 1, 'Marathi');
});

test('DONE: no words or no match never touches anything', () => {
  assert.equal(P.pickItem('ho gaya', LIST).status, 'nowords');
  assert.equal(P.pickItem('doodh ho gaya', LIST).status, 'none');
  assert.equal(P.pickItem('gas cylinder ho gaya', LIST).status !== 'one' || P.pickItem('gas cylinder ho gaya', LIST).item.id !== 'e', true,
    'items already done are never matched');
});

// ---------------------------------------------------------------- PARTIAL
test('PARTIAL parses "tees pratishat" and moves the remainder to the new date', () => {
  const r = P.route('tees pratishat ho gaya, baaki das tareekh ko', opts);
  assert.equal(r.kind, 'partial');
  const p = r.items[0].partial;
  assert.equal(p.fraction, 'percent');
  assert.equal(p.percent, 30);
  assert.equal(p.newDate, '2026-04-10');
});

test('PARTIAL: "30 percent", "aadha", "thoda"', () => {
  assert.equal(P.route('30 percent ho gaya', opts).items[0].partial.percent, 30);
  assert.equal(P.route('30% ho gaya baaki kal', opts).items[0].partial.percent, 30);
  assert.equal(P.route('pachas pratishat bhar diya', opts).items[0].partial.percent, 50);
  const half = P.route('aadha ho gaya, baaki agle hafte', opts).items[0].partial;
  assert.equal(half.fraction, 'half');
  assert.equal(half.percent, 50);
  assert.equal(half.newDate, '2026-03-19');
  assert.equal(P.route('thoda ho gaya, baaki kal', opts).items[0].partial.fraction, 'some');
});

test('PARTIAL keeps the item open, records the percentage, moves the rest', () => {
  const mem = {};
  globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  delete require.cache[require.resolve('../js/store.js')];
  require('../js/store.js');
  const S = globalThis.YaadStore;
  const item = S.add(P.parse('school ki fees 2000 rupaye 5 tareekh', { today: '2026-03-01' }));
  const p = P.route('tees pratishat ho gaya, baaki das tareekh ko', opts).items[0].partial;
  const read = R.describePartial(p, item, TODAY, 'hi');
  assert.match(read.text, /३० प्रतिशत हो गया/);
  assert.match(read.text, /६०० रुपये हो गए/);
  assert.match(read.text, /१४०० रुपये बाकी/);
  S.markPartial(item.id, { fraction: p.fraction, percent: p.percent, newDate: p.newDate, amountDone: read.amountDone });
  const after = S.get(item.id);
  assert.equal(after.status, 'partial', 'still open');
  assert.equal(after.percentDone, 30);
  assert.equal(after.amountDone, 600);
  assert.equal(after.date, '2026-04-10', 'remainder moved to the new date');
  delete globalThis.localStorage;
});

// ---------------------------------------------------------------- PLAN
test('PLAN: three reminders with three distinct dates', () => {
  const items = P.parseMany('Kal bijli ka bill bharna hai, aur agle mangalwar bank jaana hai, phir das tareekh ko school ki fees.', opts);
  assert.deepEqual(items.map((i) => i.date), ['2026-03-13', '2026-03-17', '2026-04-10']);
});

test('PLAN: the whole day in one breath, each part with its own category', () => {
  const items = P.parseMany('Aaj bijli ka bill bharna hai, phir bank jaana hai, aur sham ko dawai leni hai.', opts);
  assert.equal(items.length, 3);
  assert.deepEqual(items.map((i) => i.category), ['Bill', 'Other', 'Medicine']);
  assert.deepEqual(items.map((i) => i.date), [TODAY, TODAY, TODAY], '"aaj" was spoken once for the whole day');
  assert.equal(items[1].dateRule, 'same-breath');
  assert.equal(R.savedMessage(3, 'hi'), 'तीनों याद रख लिए.');
});

test('PLAN: "nantar" and "ani" split Marathi too', () => {
  assert.equal(P.split('udya light bill bharaycha aahe nantar parva bankat jaycha aahe', opts).length, 2);
});

test('"do hazar aur paanch sau" is NOT split', () => {
  const items = P.parseMany('kisht do hazar aur paanch sau rupaye', opts);
  assert.equal(items.length, 1);
  assert.equal(items[0].amount, 2500);
  assert.equal(P.parseMany('kal bijli ka bill, do hazar rupaye', opts).length, 1);
});

test('a plan never copies a date backwards, and a lone "no date" stays null', () => {
  const items = P.parseMany('bijli ka bill bharna hai, aur kal bank jaana hai', opts);
  assert.equal(items[0].date, null);
  assert.equal(items[1].date, '2026-03-13');
});

// ---------------------------------------------------------------- numerals
test('Devanagari numerals in Hindi and Marathi output, ASCII in English', () => {
  assert.equal(P.toDevanagariDigits('10 दिसंबर 2026'), '१० दिसंबर २०२६');
  assert.equal(R.dateShort('2026-03-17', TODAY, 'hi'), 'मंगलवार, १७ मार्च');
  assert.equal(R.dateShort('2026-03-17', TODAY, 'mr'), 'मंगळवार, १७ मार्च');
  assert.equal(R.dateShort('2026-03-17', TODAY, 'en'), 'Tuesday 17 March');
  assert.equal(R.timeText('17:30', 'hi'), 'शाम साढ़े ५ बजे');
  assert.equal(R.timeText('08:00', 'mr'), 'सकाळी ८ वाजता');
  assert.equal(R.timeText('17:30', 'en'), '5:30 PM');
  assert.doesNotMatch(R.describe(P.parse('das tareekh ko 1200 rupaye', opts), TODAY, 'hi'), /[0-9]/);
  // and the parser reads Devanagari numerals back
  assert.equal(P.parse('१५ तारीख', opts).date, '2026-03-15');
});
