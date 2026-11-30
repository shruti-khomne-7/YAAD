// Questions ("aaj kya hai") are answered aloud and must NEVER become reminders.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/parser.js');
const R = require('../js/readback.js');

const TODAY = '2026-03-12'; // Thursday
const opts = { today: TODAY };

const INTENTS = {
  today: ['aaj kya hai', 'aaj ke kya reminders hain', 'aaj kya karna hai', 'आज क्या है', 'what is due today'],
  tomorrow: ['kal kya hai', 'kal ke kya reminders hain', 'kal kya karna hai', 'कल क्या है', 'udya kay aahe'],
  pending: ['kya baaki hai', 'kya pending hai', 'kya reh gaya', 'क्या बाकी है', 'what is pending'],
  partial: ['aadha kya hai', 'kaun sa aadha hai', 'आधा क्या है'],
  all: ['sab kuch batao', 'sab reminders batao', 'mere reminders batao', 'सब कुछ बताओ', 'sagla sanga']
};

for (const [intent, phrases] of Object.entries(INTENTS)) {
  test(`query intent "${intent}" is detected`, () => {
    for (const p of phrases) assert.equal(P.detectQuery(p), intent, p);
  });
}

test('reminders are NOT queries', () => {
  for (const t of [
    'aaj bijli ka bill bharna hai',
    'kal doctor ke paas jaana hai',
    'das tareekh ko bijli ka bill, do hazar rupaye',
    'aadha bhar diya, baaki agle hafte',
    'har subah aath baje sugar ki goli',
    'Kal bijli ka bill bharna hai, aur agle mangalwar bank jaana hai'
  ]) assert.equal(P.detectQuery(t), null, t);
});

test('a query routes to an answer with zero items, so nothing can be saved', () => {
  for (const phrases of Object.values(INTENTS)) {
    for (const p of phrases) {
      const r = P.route(p, opts);
      assert.equal(r.kind, 'list', p);
      assert.deepEqual(r.items, [], p);
    }
  }
});

test('a query creates no item in the store', () => {
  // The browser store, run in Node against an in-memory localStorage.
  const mem = {};
  globalThis.localStorage = {
    getItem: (k) => (k in mem ? mem[k] : null),
    setItem: (k, v) => { mem[k] = String(v); },
    removeItem: (k) => { delete mem[k]; }
  };
  require('../js/store.js');
  const S = globalThis.YaadStore;
  S.add(P.parse('aaj bijli ka bill', opts));
  const before = JSON.stringify(S.all());

  // Same decision the app makes: only kind === 'reminders' ever reaches S.add.
  for (const q of ['aaj kya hai', 'kya baaki hai', 'sab kuch batao', 'kal kya karna hai', 'aadha kya hai']) {
    const routed = P.route(q, opts);
    if (routed.kind === 'add' || routed.kind === 'plan') routed.items.forEach((i) => S.add(i));
    R.answerQuery(routed.intent, S.all(), TODAY, 'hi');
  }
  assert.equal(JSON.stringify(S.all()), before, 'store unchanged after queries');
  assert.equal(S.all().length, 1);
  delete globalThis.localStorage;
});

// ---------------------------------------------------------------- spoken answers

const ITEMS = [
  { text: 'aaj bijli ka bill', short: 'bijli ka bill', category: 'Bill', date: TODAY, status: 'open' },
  { text: 'har subah sugar ki goli', short: 'sugar ki goli', category: 'Medicine', date: null, repeat: 'daily', status: 'open' },
  { text: 'school ki fees', short: 'school ki fees', category: 'School fee', date: '2026-03-19', status: 'partial',
    progress: [{ note: 'aadha bhar diya, baaki agle hafte' }] },
  { text: 'gas', short: 'gas', category: 'Bill', date: '2026-03-01', status: 'done' }
];

test('today, with items: numbered in Hindi', () => {
  assert.equal(R.answerQuery('today', ITEMS, TODAY, 'hi'), 'आज दो चीज़ें हैं. एक, bijli ka bill. दो, sugar ki goli.');
});

test('today, nothing: "Aaj kuch nahi hai"', () => {
  assert.equal(R.answerQuery('today', [], TODAY, 'hi'), 'आज कुछ नहीं है.');
  assert.equal(R.answerQuery('today', [], TODAY, 'mr'), 'आज काही नाही.');
  assert.equal(R.answerQuery('today', [], TODAY, 'en'), 'Nothing today.');
});

test('pending lists every open item, with dates, numbered', () => {
  const a = R.answerQuery('pending', ITEMS, TODAY, 'hi');
  assert.match(a, /^तीन चीज़ें बाकी हैं\. एक, bijli ka bill, आज\. दो, school ki fees, .*तीन, sugar ki goli\.$/);
  assert.ok(!a.includes('gas'), 'done items are not pending');
});

test('partial: what was done and what is left', () => {
  assert.equal(R.answerQuery('partial', ITEMS, TODAY, 'hi'),
    'एक चीज़ आधी हुई है: school ki fees, aadha bhar diya, baaki agle hafte.');
});

test('after five, say "aur N aur" instead of listing everything', () => {
  const many = Array.from({ length: 8 }, (_, i) => ({ short: 'kaam ' + (i + 1), category: 'Other', status: 'open' }));
  const a = R.answerQuery('pending', many, TODAY, 'hi');
  assert.match(a, /पाँच, kaam ५\. और ३ और हैं\.$/);
  assert.ok(!a.includes('kaam ६'));
  assert.match(R.answerQuery('pending', many, TODAY, 'mr'), /पाच, kaam ५\. आणि अजून ३\.$/);
});
