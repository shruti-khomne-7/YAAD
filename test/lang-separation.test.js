// Each task stays in the language it was spoken in: saved with `lang`, rendered,
// read back and grouped in that language only, never mixed inside one card.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const P = require('../js/parser.js');
const { runPipeline } = require('../lib/pipeline.js');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MR = 'उद्या संध्याकाळी पाच वाजता लाईट बिल भरायचं आहे';
const HI = 'कल शाम पांच बजे बिजली का बिल भरना है';
const EN = 'call Rahul tomorrow at 5 pm';

// Words that exist only in Marathi (never in a Hindi card).
const MARATHI_ONLY = ['उद्या', 'परवा', 'सकाळी', 'दुपारी', 'संध्याकाळी', 'रात्री', 'वाजता', 'औषध', 'हप्ता', 'शाळेची',
  'नोव्हेंबर', 'डिसेंबर', 'ऑक्टोबर', 'जानेवारी', 'फेब्रुवारी', 'मंगळवार', 'बरोबर', 'कामं', 'झालं', 'ढकला',
  'ऐका', 'काढा', 'पुढे', 'आहे'];
const PROPER_NAMES = ['Rahul'];

test('the spoken language is detected and stored on the task', () => {
  const o = { today: '2026-11-30' };
  assert.equal(P.parse(MR, Object.assign({ lang: 'hi' }, o)).lang, 'mr', 'Marathi, even with the UI in Hindi');
  assert.equal(P.parse(HI, Object.assign({ lang: 'mr' }, o)).lang, 'hi', 'Hindi, even with the UI in Marathi');
  assert.equal(P.parse(EN, Object.assign({ lang: 'mr' }, o)).lang, 'en');
  assert.equal(P.parse('बिजली का बिल', Object.assign({ lang: 'mr' }, o)).lang, 'mr', 'no markers: the UI language decides');
});

test('the server pipeline keeps the task language too', async () => {
  const r = await runPipeline({ text: MR, today: '2026-11-30', lang: 'en', key: '' });
  assert.equal(r.items[0].lang, 'mr');
});

function boot(uiLang) {
  const html = read('index.html').replace(/<script\b[^>]*><\/script>/g, '').replace(/<link\b[^>]*>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.localStorage.setItem('yaad.lang', uiLang);
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.console.info = () => {};
  w.fetch = async (url, init) => {
    if (url === '/api/status') return { ok: true, json: async () => ({ ok: true, aiEnabled: false }) };
    const b = JSON.parse(init.body);
    const r = await runPipeline({ text: b.text, today: b.today, lang: b.lang, key: '' });
    return { ok: true, json: async () => JSON.parse(JSON.stringify(r)) };
  };
  for (const f of ['i18n', 'icons', 'parser', 'readback', 'store', 'voice', 'app']) w.eval(read('js/' + f + '.js'));
  return w;
}

// All words in an element, including the names on its buttons.
function cardText(el) {
  const out = [el.textContent];
  el.querySelectorAll('[aria-label], [title]').forEach((e) => out.push(e.getAttribute('aria-label') || '', e.getAttribute('title') || ''));
  return out.join(' ');
}

async function say(w, text) {
  const $ = (id) => w.document.getElementById(id);
  $('type-input').value = text;
  $('type-form').requestSubmit();
  await sleep(70);
  // the "do you want to switch language?" card: keep the UI language
  if (!$('confirm').hidden && w.document.querySelector('#c-icon .icon-globe')) { $('btn-no').click(); await sleep(70); }
}

test('each language shows only its own tasks: no group headings, no done heading', async () => {
  const w = boot('mr');
  const $ = (id) => w.document.getElementById(id);
  try {
    await sleep(30);
    const cards = {};

    await say(w, MR);
    cards.confirmMr = cardText($('confirm'));
    $('btn-yes').click(); await sleep(40);

    await say(w, HI);
    cards.confirmHi = cardText($('confirm'));
    $('btn-yes').click(); await sleep(40);

    await say(w, EN);
    cards.confirmEn = cardText($('confirm'));
    $('btn-yes').click(); await sleep(40);

    const saved = JSON.parse(w.localStorage.getItem('yaad.items.v1'));
    assert.deepEqual(saved.map((i) => i.lang), ['mr', 'hi', 'en'], 'each task is saved with the language it was spoken in');

    // The screen shows ONLY the chosen language's tasks: no group headings, no "done" heading.
    const listText = () => w.document.getElementById('groups').textContent;
    const onlyGroup = () => [...w.document.querySelectorAll('.lang-group')].map((g) => g.dataset.lang);
    const switchTo = async (l) => { w.document.querySelector(`.lang-btn[data-lang="${l}"]`).click(); await sleep(40); };
    const card = () => cardText(w.document.querySelector('#groups .item'));
    const noHeadings = () => {
      assert.equal(w.document.querySelectorAll('.group-title, .done-wrap').length, 0, 'no language or "done" headings');
      for (const h of ['मराठी', 'हिन्दी', 'English', 'झालेली कामं', 'हो चुके']) assert.ok(!listText().includes(h), `"${h}" must not appear`);
    };

    assert.deepEqual(onlyGroup(), ['mr'], 'Marathi screen: only Marathi tasks');
    assert.equal(w.document.querySelectorAll('#groups .item').length, 1);
    noHeadings();
    const mr = card();

    await switchTo('hi');
    assert.deepEqual(onlyGroup(), ['hi'], 'Hindi screen: only Hindi tasks');
    assert.equal(w.document.querySelectorAll('#groups .item').length, 1);
    noHeadings();
    const hi = card();

    await switchTo('en');
    assert.deepEqual(onlyGroup(), ['en'], 'English screen: only English tasks');
    assert.equal(w.document.querySelectorAll('#groups .item').length, 1);
    noHeadings();
    const en = card();

    // a Marathi task renders no Latin words (except proper names) and Devanagari numerals
    const latin = (s) => (s.match(/[A-Za-z]{2,}/g) || []).filter((x) => !PROPER_NAMES.includes(x));
    assert.deepEqual(latin(mr), [], 'Latin words in the Marathi card: ' + mr);
    assert.deepEqual(latin(cards.confirmMr), [], 'Latin words in the Marathi confirm card');
    assert.doesNotMatch(mr, /[0-9]/, 'Marathi card uses Devanagari numerals');
    assert.match(mr, /संध्याकाळी ५/, 'Marathi time words');

    // a Hindi task renders no Marathi-only words
    for (const word of MARATHI_ONLY) {
      assert.ok(!hi.includes(word), `Marathi word "${word}" in the Hindi card: ${hi}`);
      assert.ok(!cards.confirmHi.includes(word), `Marathi word "${word}" in the Hindi confirm card`);
    }
    assert.match(hi, /शाम ५/, 'Hindi time words');
    assert.doesNotMatch(hi, /[0-9]/);

    // an English task renders no Devanagari
    assert.doesNotMatch(en, /[ऀ-ॿ]/, 'Devanagari in the English card: ' + en);
    assert.doesNotMatch(cards.confirmEn, /[ऀ-ॿ]/, 'Devanagari in the English confirm card');
    assert.match(en, /5 PM/);

    // spoken replies stay in the task's language too
    w.document.querySelector('#groups .item .listen').click(); await sleep(20);
    assert.doesNotMatch($('msg').textContent, /[ऀ-ॿ]/, 'English task read back in English');
    await switchTo('hi');
    w.document.querySelector('#groups .item .postpone').click(); await sleep(20);
    const hiReply = $('msg').textContent;
    for (const word of MARATHI_ONLY) assert.ok(!hiReply.includes(word), 'Hindi reply has no Marathi: ' + hiReply);
    assert.match(hiReply, /डाल दिया/);
    await switchTo('mr');
    w.document.querySelector('#groups .item .postpone').click(); await sleep(20);
    assert.match($('msg').textContent, /ढकललं/, 'Marathi reply in Marathi');
    assert.deepEqual(latin($('msg').textContent), []);

    // a finished task stays in its language's list, without any "done" heading
    w.document.querySelector('#groups .item .done').click(); await sleep(20);
    assert.equal(w.document.querySelectorAll('#groups .item.done').length, 1);
    noHeadings();
  } finally { w.close(); }
});

test('a question is answered in its own language, from that language\'s tasks only', async () => {
  const w = boot('mr');
  const $ = (id) => w.document.getElementById(id);
  try {
    await sleep(30);
    for (const s of [MR, HI, EN]) { await say(w, s); $('btn-yes').click(); await sleep(40); }
    await say(w, 'उद्या किती काम आहेत');
    const answer = $('msg').textContent;
    assert.match(answer, /उद्या/);
    assert.deepEqual((answer.match(/[A-Za-z]{2,}/g) || []), [], 'no English task titles in a Marathi answer');
    assert.ok(!answer.includes('बिजली'), 'no Hindi task in a Marathi answer');
  } finally { w.close(); }
});
