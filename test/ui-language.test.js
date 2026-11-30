// The real page, rendered in jsdom, driven through its main flows with Hindi or
// Marathi chosen. Fails if ANY Latin letter or ASCII digit is visible anywhere:
// text, aria-labels, titles, placeholders or dropdown options.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const { runPipeline } = require('../lib/pipeline.js');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SCRIPTS = ['i18n', 'icons', 'parser', 'readback', 'store', 'voice', 'app'];

function boot(lang) {
  const html = read('index.html').replace(/<script\b[^>]*><\/script>/g, '').replace(/<link\b[^>]*>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.localStorage.setItem('yaad.lang', lang);
  w.HTMLElement.prototype.scrollIntoView = () => {};
  // The browser talks to the real server pipeline (rules only, no key).
  w.fetch = async (url, init) => {
    if (url === '/api/status') return { ok: true, json: async () => ({ aiEnabled: false }) };
    const body = JSON.parse(init.body);
    const r = await runPipeline({ text: body.text, today: body.today, lang: body.lang, key: '' });
    return { ok: true, json: async () => JSON.parse(JSON.stringify(r)) };
  };
  w.console.info = () => {};
  for (const f of SCRIPTS) w.eval(read('js/' + f + '.js'));
  return w;
}

// Everything a person could see or hear announced, except the language screen
// (which deliberately shows "English" as the name of that option).
function visibleText(w) {
  const doc = w.document;
  const out = [doc.title];
  const skip = doc.getElementById('lang-screen');
  const walker = doc.createTreeWalker(doc.body, w.NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (skip.contains(n)) continue;
    if (n.parentElement && /^(SCRIPT|STYLE)$/.test(n.parentElement.tagName)) continue;
    if (n.textContent.trim()) out.push(n.textContent.trim());
  }
  doc.querySelectorAll('[aria-label], [title], [placeholder]').forEach((e) => {
    if (skip.contains(e)) return;
    ['aria-label', 'title', 'placeholder'].forEach((a) => { if (e.getAttribute(a)) out.push(e.getAttribute(a)); });
  });
  return out;
}

const OPENERS = {
  hi: ['दस तारीख को बिजली का बिल, दो हज़ार रुपये', 'आज बिजली का बिल भरना है, फिर बैंक जाना है, और शाम को दवाई लेनी है'],
  mr: ['दहा तारखेला लाईट बिल, दोन हजार रुपये', 'उद्या सकाळी आठ वाजता गोळी, आणि परवा बँकेत जायचं आहे'],
  en: ['electricity bill on the 10th, 2000 rupees', 'pay the gas bill today, then go to the bank, and take medicine in the evening']
};

async function drive(w, sentences) {
  const doc = w.document;
  const $ = (id) => doc.getElementById(id);
  const seen = [];
  const snap = () => seen.push(...visibleText(w));
  const type = async (t) => { $('type-input').value = t; $('type-form').requestSubmit(); await sleep(60); snap(); };
  const lang = w.localStorage.getItem('yaad.lang');

  await sleep(30); snap();                                           // first screen + status chip
  await type(OPENERS[lang][0]);                                      // one reminder -> confirm card
  $('btn-edit').click(); await sleep(20); snap();                    // full edit form (dropdown etc.)
  $('btn-yes').click(); await sleep(40); snap();                     // saved -> list item
  await type(OPENERS[lang][1]);                                      // whole-day plan
  doc.querySelector('#c-fields .multi-row').click(); await sleep(20); snap();   // row editor
  $('btn-yes').click(); await sleep(40); snap();
  for (const s of sentences) await type(s);                          // count, list, partial, done...
  const partialYes = $('btn-yes');
  if (!$('confirm').hidden) { partialYes.click(); await sleep(40); snap(); }
  const moveBtn = doc.querySelector('.item-actions .postpone');
  if (moveBtn) { moveBtn.click(); await sleep(40); snap(); }
  const doneBtn = doc.querySelector('.item-actions .done');
  if (doneBtn) { doneBtn.click(); await sleep(40); snap(); }
  const del = doc.querySelector('.item-actions .delete');
  if (del) { del.click(); await sleep(20); snap(); }
  return seen;
}

const FLOWS = {
  hi: ['कल कितने काम हैं', 'आज क्या है', 'सब बताओ', 'कल पर डाल दो', 'आगे बढ़ा दो', 'तीस प्रतिशत हो गया, बाकी दस तारीख को'],
  mr: ['उद्या किती काम आहेत', 'आज काय आहे', 'सगळे सांगा', 'उद्या वर ढकल', 'पुढे ढकल', 'अर्धा भरला, बाकी पुढच्या आठवड्यात']
};

for (const lang of ['hi', 'mr']) {
  test(`no Latin letters or ASCII digits anywhere in the ${lang} UI`, async () => {
    const w = boot(lang);
    try {
      const seen = await drive(w, FLOWS[lang]);
      assert.ok(seen.length > 40, 'the flows rendered plenty of UI');
      const leaks = [...new Set(seen.filter((s) => /[A-Za-z0-9]/.test(s)))];
      assert.deepEqual(leaks, [], `hard-coded Latin / ASCII text visible in ${lang}: ${JSON.stringify(leaks)}`);
      assert.ok(!seen.some((s) => /एआई|एआय|चाबी|चावी/.test(s)), 'nothing on screen about AI or a key');
      // and the flows really ran: a saved reminder card and Devanagari numerals are on screen
      assert.ok(w.document.querySelectorAll('.lang-group .item').length >= 1);
      assert.match(seen.join(' '), /[०-९]/);
    } finally { w.close(); }
  });
}

test('control: the English UI does show English (so the scan above is meaningful)', async () => {
  const w = boot('en');
  try {
    const seen = await drive(w, ['how many tasks tomorrow']);
    assert.ok(seen.includes('Your reminders'));
    assert.ok(!seen.some((s) => /gemini|api key|ai key|rules only/i.test(s)), 'nothing on screen about Gemini or a key');
  } finally { w.close(); }
});

test('dates and times on reminder cards are in the active language', async () => {
  const w = boot('mr');
  try {
    const R = w.YaadReadback;
    const item = { title: 'लाईट बिल', date: '2026-11-30', time: '17:00', status: 'open', category: 'Bill' };
    assert.equal(R.dueText(item, '2026-11-30', 'mr').text, 'आज, सोमवार, ३० नोव्हेंबर, संध्याकाळी ५');
    assert.equal(R.dueText(item, '2026-11-30', 'hi').text, 'आज, सोमवार, ३० नवंबर, शाम ५');
    assert.equal(R.dueText(item, '2026-11-30', 'en').text, 'today, Monday, 30 November, 5 PM');
    assert.equal(R.dueText(Object.assign({}, item, { time: '08:30' }), '2026-11-30', 'mr').text, 'आज, सोमवार, ३० नोव्हेंबर, सकाळी ८:३०');
    assert.equal(R.itemSpeech(item, '2026-11-30', 'mr'), 'बिल. लाईट बिल. आज, सोमवार, ३० नोव्हेंबर, संध्याकाळी ५ वाजता.');
  } finally { w.close(); }
});

// ---------------------------------------------------------------- no emojis, icons only
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{25A0}-\u{25FF}\u{2713}\u{2717}\u{270E}\u{FE0F}]/u;
const stripComments = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');

test('no emoji or symbol characters in the interface code', () => {
  for (const f of ['index.html', 'js/app.js', 'js/readback.js', 'js/i18n.js', 'js/parser.js', 'js/icons.js']) {
    const lines = stripComments(read(f)).split('\n').filter((l) => EMOJI.test(l));
    assert.deepEqual(lines.map((l) => l.trim().slice(0, 80)), [], f);
  }
});

test('icons are inline SVG from js/icons.js: 24px stroke icons that inherit colour', () => {
  const I = require('../js/icons.js');
  for (const n of ['mic', 'speaker', 'check', 'close', 'trash', 'pencil', 'globe']) {
    const s = I.svg(n);
    assert.match(s, /^<svg /, n);
    assert.match(s, /viewBox="0 0 24 24"/);
    assert.match(s, /stroke="currentColor"/);
    assert.match(s, /stroke-width="1.75"/);
    assert.match(s, /fill="none"/);
    assert.match(s, /stroke-linecap="round"/);
    assert.match(s, /aria-hidden="true"/);
  }
  assert.doesNotMatch(read('index.html'), /cdn|unpkg|jsdelivr|font-?awesome|material-?icons/i, 'no icon library or CDN');
});

test('every icon button keeps an aria-label in hi and mr', async () => {
  for (const lang of ['hi', 'mr']) {
    const w = boot(lang);
    try {
      await sleep(30);
      const inp = w.document.getElementById('type-input'); inp.value = OPENERS[lang][0]; w.document.getElementById('type-form').requestSubmit(); await sleep(60);
      w.document.getElementById('btn-yes').click(); await sleep(40);
      const buttons = [...w.document.querySelectorAll('button')].filter((b) => b.querySelector('svg') && !b.textContent.trim());
      assert.ok(buttons.length >= 8, 'icon-only buttons exist');
      for (const b of buttons) assert.ok((b.getAttribute('aria-label') || '').trim(), `${lang}: ${b.id || b.className} needs an aria-label`);
    } finally { w.close(); }
  }
});

// ---------------------------------------------------------------- palette
test('palette: grey and white, every colour a CSS variable, no rose or pink, text pairs meet 4.5:1', () => {
  const css = read('css/styles.css');
  const rootBlock = css.match(/:root\s*\{[\s\S]*?\n\}/)[0];
  const rest = css.replace(rootBlock, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.deepEqual(rest.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/g) || [], [], 'no raw colours outside :root');
  assert.doesNotMatch(css, /rose|pink/i, 'no rose or pink anywhere in the CSS');
  assert.doesNotMatch(read('index.html'), /B9797F|9C5F66|F0DEDF/i, 'no old rose colour in the page either');

  const v = {};
  rootBlock.replace(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g, (m, k, c) => { v[k] = c; });
  for (const [k, c] of Object.entries({ bg: '#ECEBEA', surface: '#FFFFFF', text: '#2F3133', accent: '#4A535C', red: '#C0392B' })) {
    assert.equal((v[k] || '').toUpperCase(), c, '--' + k);
  }
  // every colour in :root is a grey / neutral, except the meaningful green (tick) and reds
  const meaningful = new Set(['sage', 'red', 'red-deep', 'brick', 'brick-ink']);
  for (const [k, c] of Object.entries(v)) {
    if (meaningful.has(k)) continue;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    assert.ok(Math.max(r, g, b) - Math.min(r, g, b) <= 24, `--${k} ${c} should be a grey`);
  }
  const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const x = lum(v[a]); const y = lum(v[b]); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const TEXT_PAIRS = [['text', 'bg'], ['text', 'bg-2'], ['text', 'surface'], ['text', 'surface-2'], ['text', 'accent-soft'],
    ['muted', 'bg'], ['muted', 'bg-2'], ['muted', 'surface'], ['muted', 'surface-2'],
    ['accent-ink', 'surface'], ['accent-ink', 'surface-2'], ['accent-ink', 'accent-soft'], ['accent-ink', 'bg'],
    ['brick-ink', 'surface'], ['brick-ink', 'surface-2']];
  for (const [a, b] of TEXT_PAIRS) assert.ok(ratio(a, b) >= 4.5, `--${a} on --${b} is ${ratio(a, b).toFixed(2)}:1`);
  for (const [a, b] of [['white', 'accent'], ['white', 'accent-deep'], ['white', 'sage'], ['white', 'red'], ['white', 'red-deep']]) {
    assert.ok(ratio(a, b) >= 4.5, `icon --${a} on --${b} is ${ratio(a, b).toFixed(2)}:1`);
  }
  assert.match(css, /body \{[\s\S]*?font-size: 15px;/, 'base font 15px');
  assert.match(css, /body \{[\s\S]*?background: linear-gradient\(180deg, var\(--bg\) 0%, var\(--bg-2\) 100%\)/, 'subtle grey gradient on the page');
  assert.match(css, /\.progress-fill \{[^}]*var\(--accent\)/, 'slate progress bars');
  assert.match(css, /data-phase="listening"\] \.mic \{\s*background: linear-gradient\(160deg, var\(--red\)/, 'red while recording');
  assert.match(css, /\.btn-no \{ background: var\(--red\)/, 'red cancel cross');
});
