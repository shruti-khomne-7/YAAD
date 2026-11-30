// POSTPONE / RESCHEDULE: move an existing item by voice (or with the arrow button).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const P = require('../js/parser.js');
const R = require('../js/readback.js');
const { runPipeline } = require('../lib/pipeline.js');

const TODAY = '2026-03-12'; // Thursday
const opts = { today: TODAY };

function freshStore() {
  const mem = {};
  globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  delete require.cache[require.resolve('../js/store.js')];
  require('../js/store.js');
  return globalThis.YaadStore;
}

// ---------------------------------------------------------------- detection
const PHRASES = {
  hi: ['kal pe daal do', 'kal kar do', 'kal kar dena', 'aage badha do', 'postpone kar do', 'abhi nahi, kal',
    'do din baad', 'agle hafte kar do', 'कल पर डाल दो', 'आगे बढ़ा दो'],
  mr: ['udya kar', 'udya var dhakal', 'pudhe dhakal', 'aata nako, udya', 'pudhchya athavdyat kar', 'उद्या वर ढकल'],
  en: ['move it to tomorrow', 'push it to next week', 'do it tomorrow instead', 'postpone this', 'not today']
};

for (const [lang, phrases] of Object.entries(PHRASES)) {
  test(`every ${lang} phrasing is detected as "postpone"`, () => {
    for (const p of phrases) {
      const r = P.route(p, opts);
      assert.equal(r.kind, 'postpone', p);
      assert.deepEqual(r.items, [], p + ': a postpone carries no new item');
    }
  });
}

test('a candidate ("<item> kal kar do") is a postpone only if it names a saved item', () => {
  const saved = [{ id: 'a', short: 'bijli ka bill', title: 'bijli ka bill', category: 'Bill', date: '2026-03-15', status: 'open' }];
  const named = P.route('bijli ka bill agle hafte kar do', opts);
  assert.equal(named.kind, 'add');
  assert.ok(named.postponeCandidate);
  const moved = P.confirmPostpone(named, saved);
  assert.deepEqual([moved.kind, moved.newDate, moved.items.length], ['postpone', '2026-03-19', 0]);
  const fresh = P.confirmPostpone(P.route('kal doctor ko call kar do', opts), saved);
  assert.equal(fresh.kind, 'add', 'names nothing saved -> stays a new reminder');
  assert.equal(fresh.items.length, 1);
});

test('what is NOT a postpone', () => {
  assert.equal(P.route('kal doctor ko call kar do', opts).kind, 'add', 'new content -> a new reminder');
  assert.equal(P.route('kal bijli ka bill bharna hai', opts).kind, 'add');
  assert.equal(P.route('do din baad doctor ke paas jaana hai', opts).kind, 'add');
  assert.equal(P.route('kal kya hai', opts).kind, 'list');
  assert.equal(P.route('bijli ka bill ho gaya', opts).kind, 'done');
  assert.equal(P.route('aadha ho gaya, baaki agle hafte', opts).kind, 'partial');
});

// ---------------------------------------------------------------- the new date
test('a named date wins', () => {
  assert.equal(P.route('agle mangalwar kar do', opts).newDate, '2026-03-17');
  assert.equal(P.route('bijli ka bill das tareekh pe daal do', opts).newDate, '2026-04-10');
  const item = { date: '2026-03-20' };
  assert.equal(P.postponeDate(item, P.route('agle mangalwar kar do', opts).newDate, TODAY), '2026-03-17');
});

test('kal / udya / tomorrow -> +1, do din baad -> +2, agle hafte / pudhchya athavdyat -> +7', () => {
  for (const p of ['kal pe daal do', 'udya kar', 'move it to tomorrow', 'abhi nahi, kal', 'aata nako, udya']) {
    assert.equal(P.route(p, opts).newDate, '2026-03-13', p);
  }
  assert.equal(P.route('do din baad', opts).newDate, '2026-03-14');
  for (const p of ['agle hafte kar do', 'pudhchya athavdyat kar', 'push it to next week']) {
    assert.equal(P.route(p, opts).newDate, '2026-03-19', p);
  }
  assert.equal(P.route('not today', opts).newDate, null, '"not today" names no new date');
});

test('no date given -> +1 day from the item\'s CURRENT due date, not from today', () => {
  for (const p of ['aage badha do', 'postpone this', 'pudhe dhakal', 'not today']) {
    const r = P.route(p, opts);
    assert.equal(r.newDate, null, p);
    assert.equal(P.postponeDate({ date: '2026-03-20' }, r.newDate, TODAY), '2026-03-21', p);
  }
  assert.equal(P.postponeDate({ date: null }, null, TODAY), '2026-03-13', 'an item with no date moves to tomorrow');
});

// ---------------------------------------------------------------- which item
const ITEMS = [
  { id: 'a', short: 'bijli ka bill', title: 'bijli ka bill', category: 'Bill', date: '2026-03-15', status: 'open' },
  { id: 'b', short: 'paani ka bill', title: 'paani ka bill', category: 'Bill', date: '2026-03-14', status: 'open' },
  { id: 'c', short: 'sugar ki goli', title: 'sugar ki goli', category: 'Medicine', date: '2026-03-13', status: 'open' },
  { id: 'd', short: 'bank jaana', title: 'bank jaana', category: 'Other', date: '2026-03-12', status: 'done' }
];

test('matching by item words', () => {
  assert.equal(P.pickForPostpone('bijli ka bill kal pe daal do', ITEMS).item.id, 'a');
  assert.equal(P.pickForPostpone('sugar ki goli aage badha do', ITEMS).item.id, 'c');
  assert.equal(P.pickForPostpone('बिजली का बिल कल पर डाल दो', ITEMS).item.id, 'a', 'Devanagari finds a Roman item');
});

test('nothing named -> the open item due soonest (done items are skipped)', () => {
  const p = P.pickForPostpone('kal pe daal do', ITEMS);
  assert.equal(p.status, 'one');
  assert.equal(p.item.id, 'c', 'bank jaana is due sooner but already done');
});

test('two equal matches -> ask which, reading both', () => {
  const p = P.pickForPostpone('bill kal pe daal do', ITEMS);
  assert.equal(p.status, 'many');
  assert.deepEqual(p.candidates.map((i) => i.id).sort(), ['a', 'b']);
  assert.match(R.chooseText(p.candidates, 'hi'), /^दो चीज़ें मिलीं\. एक, .* दो, .* कौन सा\?/);
});

// ---------------------------------------------------------------- the store
test('a postpone never creates a new item, and postponeCount increments', () => {
  const S = freshStore();
  const item = S.add(P.parse('bijli ka bill 15 tareekh', opts));
  S.add(P.parse('sugar ki goli kal', opts));
  const before = S.all().length;

  for (const utterance of ['bijli ka bill kal pe daal do', 'aage badha do', 'bijli ka bill agle hafte kar do']) {
    // same two steps as the app: route, then confirm a candidate against the saved list
    const r = P.confirmPostpone(P.route(utterance, opts), S.all());
    assert.equal(r.kind, 'postpone');
    assert.deepEqual(r.items, []);
    const pick = P.pickForPostpone(utterance, S.all());
    S.postpone(pick.item.id, P.postponeDate(pick.item, r.newDate, TODAY));
  }
  assert.equal(S.all().length, before, 'no item was created');
  const bijli = S.get(item.id);
  assert.equal(bijli.date, '2026-03-19', 'last postpone: agle hafte');
  assert.ok(bijli.postponeCount >= 2);
  assert.equal(bijli.status, 'open', 'still open');
  delete globalThis.localStorage;
});

test('postponeCount counts every move; at three it is said aloud', () => {
  const S = freshStore();
  const it = S.add(P.parse('bijli ka bill 15 tareekh', opts));
  assert.equal(S.get(it.id).postponeCount, 0);
  for (let i = 1; i <= 3; i++) {
    const cur = S.get(it.id);
    S.postpone(it.id, P.postponeDate(cur, null, TODAY));
    assert.equal(S.get(it.id).postponeCount, i);
  }
  const moved = S.get(it.id);
  assert.equal(moved.date, '2026-03-18', '15 -> 16 -> 17 -> 18: each from the current due date');
  assert.match(R.itemSpeech(moved, TODAY, 'hi'), /यह तीन बार आगे बढ़ा चुके हैं/);
  assert.match(R.itemSpeech(moved, TODAY, 'mr'), /हे तीन वेळा पुढे ढकललं आहे/);
  assert.match(R.answerQuery('pending', [moved], TODAY, 'hi'), /यह तीन बार आगे बढ़ा चुके हैं/);
  assert.doesNotMatch(R.itemSpeech(Object.assign({}, moved, { postponeCount: 2 }), TODAY, 'hi'), /आगे बढ़ा चुके/, 'not before three');
  delete globalThis.localStorage;
});

test('the spoken confirmation: "Bijli ka bill kal pe daal diya"', () => {
  const item = { short: 'bijli ka bill', title: 'bijli ka bill', category: 'Bill' };
  assert.equal(R.postponedText(item, '2026-03-13', TODAY, 'hi'), 'bijli ka bill कल पर डाल दिया.');
  assert.equal(R.postponedText(item, '2026-03-13', TODAY, 'mr'), 'bijli ka bill उद्या वर ढकललं.');
  assert.equal(R.postponedText(item, '2026-03-17', TODAY, 'en'), 'Moved bijli ka bill to Tuesday 17 March.');
});

// ---------------------------------------------------------------- pipeline + server shape
test('the pipeline returns postpone with no items, with or without Gemini; rules own the date', async () => {
  const noKey = await runPipeline({ text: 'bijli ka bill kal pe daal do', today: TODAY, key: '' });
  assert.deepEqual([noKey.kind, noKey.newDate, noKey.items.length], ['postpone', '2026-03-13', 0]);
  const fake = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ intent: 'postpone', items: [{ text: 'bijli ka bill', dateHint: 'parso' }] }) }] } }] }) });
  const ai = await runPipeline({ text: 'bijli wala kal pe daal do', today: TODAY, key: 'k', fetchImpl: fake });
  assert.equal(ai.kind, 'postpone');
  assert.equal(ai.newDate, '2026-03-13', 'the spoken "kal" wins over Gemini\'s hint');
  assert.equal(ai.matchText, 'bijli ka bill');
});

test('every item card has a postpone arrow between the speaker and the tick', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
  const i1 = app.indexOf("iconButton('listen', 'speaker'");
  const i2 = app.indexOf("iconButton('postpone', 'forward', 'postpone'");
  const i3 = app.indexOf("iconButton('done', 'check'");
  assert.ok(i1 > 0 && i2 > i1 && i3 > i2, 'speaker, then arrow, then tick');
  const icons = require('../js/icons.js');
  assert.match(icons.svg('forward'), /stroke="currentColor"/);
});
