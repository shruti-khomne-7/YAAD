// Voice edits to EXISTING tasks (partial progress, postpone, progress) and several
// tasks in one sentence, each with its own tick and cross.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const P = require('../js/parser.js');
const R = require('../js/readback.js');
const { runPipeline } = require('../lib/pipeline.js');

const TODAY = '2026-03-12'; // Thursday
const opts = { today: TODAY };
const ROOT = path.join(__dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function freshStore() {
  const mem = {};
  globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  delete require.cache[require.resolve('../js/store.js')];
  require('../js/store.js');
  return globalThis.YaadStore;
}

// ---------------------------------------------------------------- 3 tasks in one sentence
const THREE = 'Tomorrow, call Rahul, pay my electricity bill, and complete 30% of my assignment';

test('the 3-task sentence makes three tasks, all for tomorrow', async () => {
  const r = P.route(THREE, opts);
  assert.equal(r.kind, 'plan');
  assert.equal(r.items.length, 3);
  assert.deepEqual(r.items.map((i) => i.short), ['call Rahul', 'pay my electricity bill', 'complete 30% of my assignment']);
  assert.deepEqual(r.items.map((i) => i.date), ['2026-03-13', '2026-03-13', '2026-03-13']);
  assert.equal(r.items[1].category, 'Bill');
  const viaServer = await runPipeline({ text: THREE, today: TODAY, key: '' });
  assert.equal(viaServer.items.length, 3);
});

test('in the app: three cards, each with its own tick and cross', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/<script\b[^>]*><\/script>/g, '').replace(/<link\b[^>]*>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.localStorage.setItem('yaad.lang', 'en');
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.console.info = () => {};
  w.fetch = async (url, init) => {
    if (url === '/api/status') return { ok: true, json: async () => ({ ok: true, aiEnabled: false }) };
    const b = JSON.parse(init.body);
    const r = await runPipeline({ text: b.text, today: b.today, lang: b.lang, key: '' });
    return { ok: true, json: async () => JSON.parse(JSON.stringify(r)) };
  };
  for (const f of ['i18n', 'icons', 'parser', 'readback', 'store', 'voice', 'app']) w.eval(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'));
  try {
    const $ = (id) => w.document.getElementById(id);
    await sleep(30);
    $('type-input').value = THREE; $('type-form').requestSubmit(); await sleep(80);
    const cards = w.document.querySelectorAll('#c-fields .plan-card');
    assert.equal(cards.length, 3, 'three cards in the confirm step');
    for (const c of cards) {
      assert.equal(c.querySelector('.plan-yes').getAttribute('aria-label'), 'Save this one');
      assert.equal(c.querySelector('.plan-no').getAttribute('aria-label'), 'Discard this one');
    }
    cards[1].querySelector('.plan-yes').click(); await sleep(30);          // save the bill only
    assert.equal(w.document.querySelectorAll('#c-fields .plan-card').length, 2);
    w.document.querySelector('#c-fields .plan-card .plan-no').click(); await sleep(30);  // discard "call Rahul"
    assert.equal(w.document.querySelectorAll('#c-fields .plan-card').length, 1);
    const saved = JSON.parse(w.localStorage.getItem('yaad.items.v1'));
    assert.deepEqual(saved.map((i) => i.short), ['pay my electricity bill']);
  } finally { w.close(); }
});

// ---------------------------------------------------------------- 30% update, no duplicate
const HOMEWORK = "I've completed 30% of my homework, I'll finish the rest tomorrow";

test('the 30% update changes the matching task: progress 30, deadline tomorrow, no duplicate', () => {
  const S = freshStore();
  S.add(P.parse('homework on friday', { today: '2026-03-10' }));
  S.add(P.parse('pay electricity bill today', opts));
  const before = S.all().length;

  const r = P.route(HOMEWORK, opts);
  assert.equal(r.kind, 'partial');
  assert.deepEqual([r.items[0].partial.percent, r.items[0].partial.newDate], [30, '2026-03-13']);
  const pick = P.pickItem(HOMEWORK, S.all().filter((i) => i.status !== 'done'));
  assert.equal(pick.status, 'one');
  assert.equal(pick.item.short, 'homework');

  S.markPartial(pick.item.id, { fraction: 'percent', percent: 30, newDate: r.items[0].partial.newDate });
  const hw = S.get(pick.item.id);
  assert.equal(S.all().length, before, 'no new task was created');
  assert.equal(hw.percentDone, 30);
  assert.equal(hw.date, '2026-03-13');
  assert.equal(hw.status, 'partial', 'still open');
  delete globalThis.localStorage;
});

test('"half done" = 50%, "one third done" = 33%', () => {
  assert.equal(P.route('homework half done', opts).items[0].partial.percent, 50);
  assert.equal(P.route('homework one third done', opts).items[0].partial.percent, 33);
  assert.equal(P.route('one third done, rest on friday', opts).items[0].partial.newDate, '2026-03-13');
});

test('a task that is not on the list is never created: the app asks which task', () => {
  const open = [{ id: 'a', short: 'pay electricity bill', title: 'pay electricity bill', category: 'Bill', status: 'open' }];
  assert.equal(P.pickItem("I've completed 30% of my essay", open).status, 'none', '-> "which task?" card');
});

// ---------------------------------------------------------------- postpone and edit by voice
test('"Move my electricity bill to Friday" changes only that task\'s deadline', () => {
  const S = freshStore();
  const bill = S.add(P.parse('pay electricity bill today', opts));
  const hw = S.add(P.parse('homework today', opts));
  const r = P.route('Move my electricity bill to Friday', opts);
  assert.equal(r.kind, 'postpone');
  assert.equal(r.newDate, '2026-03-13');
  const pick = P.pickForPostpone('Move my electricity bill to Friday', S.all());
  assert.equal(pick.item.id, bill.id);
  S.postpone(pick.item.id, P.postponeDate(pick.item, r.newDate, TODAY, r.shiftDays));
  assert.equal(S.get(bill.id).date, '2026-03-13');
  assert.equal(S.get(bill.id).title, bill.title, 'nothing else changed');
  assert.equal(S.get(hw.id).date, TODAY, 'the other task is untouched');
  assert.equal(S.all().length, 2);
  delete globalThis.localStorage;
});

test('"postpone by two days" moves it two days from its current deadline', () => {
  const r = P.route('postpone by two days', opts);
  assert.deepEqual([r.kind, r.newDate, r.shiftDays], ['postpone', null, 2]);
  assert.equal(P.postponeDate({ date: '2026-03-20' }, r.newDate, TODAY, r.shiftDays), '2026-03-22');
  assert.equal(P.route('postpone the homework by 3 days', opts).shiftDays, 3);
});

test('"change progress to 60" sets progress on an existing task', () => {
  const S = freshStore();
  const hw = S.add(P.parse('homework on friday', opts));
  const r = P.route('change progress to 60', opts);
  assert.deepEqual([r.kind, r.percent, r.items.length], ['progress', 60, 0]);
  const pick = P.pickForPostpone('change progress to 60', S.all());
  S.setProgress(pick.item.id, r.percent);
  assert.equal(S.get(hw.id).percentDone, 60);
  assert.equal(S.all().length, 1);
  assert.equal(P.route('set homework progress to 45', opts).words[0], 'homework');
  assert.equal(P.route('प्रगति ६० कर दो', opts).percent, 60);
  delete globalThis.localStorage;
});

// ---------------------------------------------------------------- short spoken lines
test('every spoken confirmation is a short line, under 8 words, in the chosen language', () => {
  const item = { short: 'pay my electricity bill', title: 'pay my electricity bill', category: 'Bill', date: '2026-03-13', time: '17:00' };
  const lines = [];
  for (const lang of ['hi', 'mr', 'en']) {
    lines.push(R.confirmShort(item, TODAY, lang), R.confirmShortMany([item, item, item], lang),
      R.partialSetText(30, '2026-03-13', TODAY, lang), R.progressSetText(60, lang),
      R.postponedText(item, '2026-03-13', TODAY, lang), R.savedMessage(1, lang));
  }
  for (const l of lines) assert.ok(l.split(/\s+/).length < 8, `"${l}" has ${l.split(/\s+/).length} words`);
  assert.equal(R.partialSetText(30, '2026-03-13', TODAY, 'en'), '30% done, rest tomorrow.');
  assert.equal(R.partialSetText(30, '2026-03-13', TODAY, 'hi'), '३० प्रतिशत हुआ, बाकी कल.');
  assert.equal(R.progressSetText(60, 'mr'), 'प्रगती ६० टक्के.');
});

test('the mic button says "Speak up" (and the Hindi / Marathi equivalents)', () => {
  const I = require('../js/i18n.js');
  assert.equal(I.strings.en.ui.micIdle, 'Speak up');
  assert.equal(I.strings.hi.ui.micIdle, 'बोलिए');
  assert.equal(I.strings.mr.ui.micIdle, 'बोला');
});
