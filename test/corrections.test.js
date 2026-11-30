// Single-field voice corrections while the confirm card is open, and the
// accuracy helpers (alternatives, usefulness).
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/parser.js');
const R = require('../js/readback.js');

const TODAY = '2026-03-12'; // Thursday
const opts = { today: TODAY };
const corr = (t) => P.parseCorrection(t, opts);

test('"naam galat hai, <new text>" replaces the title', () => {
  const c = corr('naam galat hai, paani ka bill');
  assert.deepEqual([c.field, c.value, c.target], ['title', 'paani ka bill', null]);
  const item = P.applyCorrection(P.parse('kal bijli ka bill', opts), c);
  assert.equal(item.title, 'paani ka bill');
  assert.equal(item.short, 'paani ka bill');
  assert.equal(item.date, '2026-03-13', 'the date is untouched');
  assert.equal(corr('नाम गलत है, पानी का बिल').value, 'पानी का बिल');
  assert.equal(corr('naav chukla, light bill').field, 'title', 'Marathi');
});

test('"tareekh galat hai, <new date>" replaces the date', () => {
  assert.deepEqual([corr('tareekh galat hai, parso').field, corr('tareekh galat hai, parso').value], ['date', '2026-03-14']);
  assert.equal(corr('तारीख गलत है, परसों').value, '2026-03-14');
  assert.equal(corr('tareekh chukli, pandhra').value, '2026-03-15', 'a bare number is a day of the month');
  assert.equal(corr('date is wrong, next tuesday').value, '2026-03-17');
});

test('"das tareekh nahi, barah tareekh" replaces the date', () => {
  const c = corr('das tareekh nahi, barah tareekh');
  assert.deepEqual([c.field, c.value], ['date', '2026-03-12']);
  const item = P.applyCorrection(P.parse('das tareekh ko bijli ka bill', opts), c);
  assert.equal(item.date, '2026-03-12');
  assert.equal(corr('15 tareekh nahi, 20 tareekh').value, '2026-03-20');
});

test('"samay galat hai, <new time>" replaces the time', () => {
  assert.equal(corr('samay galat hai, shaam chhe baje').value, '18:00');
  assert.equal(corr('time galat hai, subah saat').value, '07:00');
  assert.equal(corr('aath baje nahi, nau baje').value, '09:00');
  assert.equal(corr('vel chukli, sandhyakali saha vajta').value, '18:00', 'Marathi');
});

test('category corrections', () => {
  assert.equal(corr('category galat hai, dawai').value, 'Medicine');
});

test('"doosra galat hai" / "dusra chukla" targets item 2', () => {
  assert.deepEqual([corr('doosra galat hai').target, corr('doosra galat hai').field], [1, null]);
  assert.equal(corr('dusra chukla').target, 1);
  assert.equal(corr('teesra galat hai').target, 2);
  const c = corr('doosra galat hai, tareekh parso');
  assert.deepEqual([c.target, c.field, c.value], [1, 'date', '2026-03-14']);
});

test('then that item is corrected and the whole record is read back', () => {
  const items = P.parseMany('Kal bijli ka bill bharna hai, aur agle mangalwar bank jaana hai, phir das tareekh ko school ki fees.', opts);
  const c = corr('doosra galat hai, tareekh parso');
  items[c.target] = P.applyCorrection(items[c.target], c);
  assert.deepEqual(items.map((i) => i.date), ['2026-03-13', '2026-03-14', '2026-04-10']);
  const read = R.describeMany(items, TODAY, 'hi');
  assert.match(read, /दो, bank jaana, परसों\./);
  assert.match(read, /सही है\?/);
});

test('a plain yes / no is not mistaken for a correction', () => {
  for (const t of ['haan', 'nahin', 'galat hai', 'nahi', 'theek hai', 'kal bijli ka bill']) assert.equal(corr(t), null, t);
});

test('alternatives: a transcript that parses to nothing useful is skipped', () => {
  assert.equal(P.isUseful('kal bijli ka bill', opts), true);
  assert.equal(P.isUseful('aaj kya hai', opts), true, 'a query is useful');
  assert.equal(P.isUseful('ki the', opts), false);
  assert.equal(P.isUseful('hmm ok so', opts), false);
});
