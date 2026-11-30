// Every language must have every string: a missing key means silence or a blank
// button for someone who cannot read the fallback.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const I = require('../js/i18n.js');

function shape(obj, prefix = '') {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix + k;
    if (Array.isArray(v)) out[key] = 'array:' + v.length;
    else if (v && typeof v === 'object') Object.assign(out, shape(v, key + '.'));
    else out[key] = typeof v;
  }
  return out;
}

function leaves(obj, prefix = '') {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    if (Array.isArray(v)) v.forEach((x, i) => out.push([prefix + k + '[' + i + ']', x]));
    else if (v && typeof v === 'object') out.push(...leaves(v, prefix + k + '.'));
    else out.push([prefix + k, v]);
  }
  return out;
}

test('hi, mr and en exist', () => {
  assert.deepEqual(Object.keys(I.strings).sort(), ['en', 'hi', 'mr']);
  assert.deepEqual(I.LANGS, ['hi', 'mr', 'en']);
});

test('no missing keys in any language (same keys, same array lengths)', () => {
  const ref = shape(I.strings.hi);
  for (const lang of ['mr', 'en']) {
    const s = shape(I.strings[lang]);
    const missing = Object.keys(ref).filter((k) => !(k in s));
    const extra = Object.keys(s).filter((k) => !(k in ref));
    const mismatched = Object.keys(ref).filter((k) => k in s && s[k] !== ref[k]);
    assert.deepEqual(missing, [], lang + ' is missing keys');
    assert.deepEqual(extra, [], lang + ' has extra keys');
    assert.deepEqual(mismatched, [], lang + ' has keys of a different shape');
  }
});

test('no empty strings, and the same {placeholders} in every language', () => {
  const ph = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join(',');
  const ref = Object.fromEntries(leaves(I.strings.hi));
  for (const lang of I.LANGS) {
    for (const [k, v] of leaves(I.strings[lang])) {
      assert.ok(String(v).trim().length > 0, `${lang}.${k} is empty`);
      if (k in ref && !/^time\./.test(k)) assert.equal(ph(v), ph(ref[k]), `${lang}.${k} placeholders`);
    }
  }
});

test('the required Marathi phrases', () => {
  const mr = I.strings.mr;
  assert.equal(mr.ui.confirmQuestion, 'बरोबर आहे?');
  assert.equal(mr.say.saved[0], 'लक्षात ठेवलं.');
  assert.equal(mr.say.retry, 'ठीक आहे, पुन्हा सांगा.');
  assert.deepEqual(mr.count.nums, ['एक', 'दोन', 'तीन', 'चार', 'पाच']);
  assert.equal(mr.query.today.empty, 'आज काही नाही.');
  assert.equal(mr.menuPrompt, 'मराठीसाठी, म्हणा मराठी');
  assert.equal(I.strings.hi.menuPrompt, 'हिंदी के लिए, कहिए हिंदी');
  assert.equal(I.strings.en.menuPrompt, 'For English, say English');
});

test('speech language codes', () => {
  assert.equal(I.strings.hi.speechLang, 'hi-IN');
  assert.equal(I.strings.mr.speechLang, 'mr-IN');
  assert.equal(I.strings.en.speechLang, 'en-IN');
});

test('every data-i18n key used in index.html exists', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const keys = [...html.matchAll(/data-i18n(?:-aria|-placeholder)?="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(keys.length > 5);
  for (const lang of I.LANGS) {
    for (const k of keys) {
      const v = k.split('.').reduce((o, p) => (o ? o[p] : undefined), I.strings[lang]);
      assert.equal(typeof v, 'string', `${lang}: ${k}`);
    }
  }
});

test('every on-screen example parses to something with content', () => {
  const P = require('../js/parser.js');
  for (const lang of I.LANGS) {
    for (const ex of I.strings[lang].examples) {
      const r = P.route(ex, { today: '2026-03-12' });
      assert.equal(r.kind, 'reminders', ex);
      assert.ok(r.items.every((i) => i.date || i.repeat || i.partial || i.amount), `${lang}: ${ex}`);
    }
  }
});
