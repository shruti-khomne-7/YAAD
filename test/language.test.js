// Hindi, Marathi, English: dates, the spoken language menu, and the marker safety net.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/parser.js');

const TODAY = '2026-03-12'; // Thursday
const dateOf = (t) => P.parse(t, { today: TODAY }).date;
const timeOf = (t) => P.parse(t, { today: TODAY }).time;

// ---------------------------------------------------------------- Marathi dates
test('Marathi: udya -> tomorrow, parva -> day after, aaj -> today', () => {
  assert.equal(dateOf('udya light bill bharaycha aahe'), '2026-03-13');
  assert.equal(dateOf('उद्या लाईट बिल भरायचं आहे'), '2026-03-13');
  assert.equal(dateOf('parva doctor'), '2026-03-14');
  assert.equal(dateOf('परवा डॉक्टर'), '2026-03-14');
  assert.equal(dateOf('aaj gram sabha aahe'), '2026-03-12');
});

test('Marathi: pudhchya athavdyat -> +7 days', () => {
  assert.equal(dateOf('pudhchya athavdyat hapta bharaycha'), '2026-03-19');
  assert.equal(dateOf('पुढच्या आठवड्यात हप्ता'), '2026-03-19');
});

test('Marathi: sakali / sandhyakali set the time of day', () => {
  assert.equal(timeOf('sakali aath vajta goli'), '08:00');
  assert.equal(timeOf('sandhyakali pach vajta baithak'), '17:00');
  assert.equal(timeOf('सकाळी आठ वाजता गोळी'), '08:00');
  assert.equal(timeOf('संध्याकाळी पाच वाजता बैठक'), '17:00');
});

test('Marathi weekdays', () => {
  assert.equal(dateOf('sombar'), '2026-03-16');
  assert.equal(dateOf('mangalwar'), '2026-03-17');
  assert.equal(dateOf('budhwar'), '2026-03-18');
  assert.equal(dateOf('guruwar'), '2026-03-19');
  assert.equal(dateOf('shukrawar'), '2026-03-13');
  assert.equal(dateOf('shanivar'), '2026-03-14');
  assert.equal(dateOf('ravivar'), '2026-03-15');
  assert.equal(dateOf('pudhchya mangalwari bank'), '2026-03-17');
  assert.equal(dateOf('मंगळवारी बँक'), '2026-03-17');
});

test('Marathi: tarkhela / tarikh alongside tareekh', () => {
  assert.equal(dateOf('10 tarkhela light bill'), '2026-04-10');
  assert.equal(dateOf('15 tarikh la fee'), '2026-03-15');
  assert.equal(dateOf('१५ तारखेला फी'), '2026-03-15');
  assert.equal(dateOf('daha tarkhela'), '2026-04-10');
});

test('Marathi categories and amounts', () => {
  const r = P.parse('udya vij bill don hajar rupaye', { today: TODAY });
  assert.equal(r.category, 'Bill');
  assert.equal(r.amount, 2000);
  assert.equal(P.parse('roj sakali goli', { today: TODAY }).category, 'Medicine');
  assert.equal(P.parse('roj sakali goli', { today: TODAY }).repeat, 'daily');
  assert.equal(P.parse('bankecha hapta', { today: TODAY }).category, 'Loan');
});

test('Marathi partial progress', () => {
  const r = P.parse('ardha bharla, baaki pudhchya athavdyat', { today: TODAY });
  assert.ok(r.partial);
  assert.equal(r.partial.fraction, 'half');
  assert.equal(r.partial.newDate, '2026-03-19');
});

test('Hindi rules still work alongside Marathi', () => {
  assert.equal(dateOf('kal bijli ka bill'), '2026-03-13');
  assert.equal(dateOf('parso gas'), '2026-03-14');
  assert.equal(dateOf('agle hafte fees'), '2026-03-19');
  assert.equal(dateOf('agle mangalwar baithak'), '2026-03-17');
  assert.equal(dateOf('das tareekh'), '2026-04-10');
  assert.equal(timeOf('shaam paanch baje'), '17:00');
  assert.equal(timeOf('subah aath baje'), '08:00');
  assert.equal(dateOf('bijli ka bill'), null, 'still never invents a date');
});

// ---------------------------------------------------------------- language selector
test('language selector matches all three spoken replies', () => {
  for (const t of ['hindi', 'Hindi', 'हिंदी', 'हिन्दी', 'hindi mein']) assert.equal(P.matchLanguage(t), 'hi', t);
  for (const t of ['marathi', 'मराठी', 'marathee', 'Marathi please']) assert.equal(P.matchLanguage(t), 'mr', t);
  for (const t of ['english', 'English', 'इंग्लिश', 'angrezi', 'अंग्रेज़ी']) assert.equal(P.matchLanguage(t), 'en', t);
  for (const t of ['haan', 'kal bill', '']) assert.equal(P.matchLanguage(t), null, t);
});

test('"change language" commands in any language', () => {
  for (const t of ['भाषा बदलो', 'भाषा बदला', 'change language', 'bhasha badlo', 'Change the language']) {
    assert.equal(P.isLanguageCommand(t), true, t);
  }
  assert.equal(P.isLanguageCommand('kal bijli ka bill'), false);
});

// ---------------------------------------------------------------- marker safety net
test('two Marathi markers while set to Hindi -> offer Marathi', () => {
  assert.equal(P.suggestLanguage('udya sakali goli ghyaychi aahe', 'hi'), 'mr');
  assert.equal(P.suggestLanguage('उद्या सकाळी गोळी घ्यायची आहे', 'hi'), 'mr');
});

test('two Hindi markers while set to Marathi -> offer Hindi', () => {
  assert.equal(P.suggestLanguage('kal subah goli leni hai', 'mr'), 'hi');
});

test('one shared word never triggers the prompt', () => {
  assert.equal(P.suggestLanguage('aaj bill bharaycha aahe', 'hi'), null, 'one Marathi marker only');
  assert.equal(P.suggestLanguage('kal light bill', 'mr'), null, 'one Hindi marker only');
  assert.equal(P.suggestLanguage('kal subah goli leni hai', 'hi'), null, 'Hindi user speaking Hindi');
  assert.equal(P.suggestLanguage('pay the bill tomorrow', 'en'), null, 'English speech in English: no prompt');
});

test('English UI but Marathi or Hindi speech -> offer that language (the "English UI, Marathi content" bug)', () => {
  assert.equal(P.suggestLanguage('udya sakali goli', 'en'), 'mr');
  assert.equal(P.suggestLanguage('उद्या लाईट बिल भरायचं आहे', 'en'), 'mr');
  assert.equal(P.suggestLanguage('kal subah goli leni hai', 'en'), 'hi');
  assert.equal(P.suggestLanguage('बिजली का बिल', 'en'), 'hi', 'mostly Devanagari, no Marathi markers -> Hindi');
  assert.equal(P.suggestLanguage('kal bill', 'en'), null, 'one shared word is not enough');
});
