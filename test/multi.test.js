// Several reminders in one breath.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/parser.js');
const R = require('../js/readback.js');

const TODAY = '2026-03-12'; // Thursday
const opts = { today: TODAY };
const SENTENCE = 'Kal bijli ka bill bharna hai, aur agle mangalwar bank jaana hai, phir das tareekh ko school ki fees.';

test('three reminders in one breath -> three items, three distinct dates', () => {
  const items = P.parseMany(SENTENCE, opts);
  assert.equal(items.length, 3);
  assert.deepEqual(items.map((i) => i.date), ['2026-03-13', '2026-03-17', '2026-04-10']);
  assert.equal(new Set(items.map((i) => i.date)).size, 3);
  assert.deepEqual(items.map((i) => i.category), ['Bill', 'Other', 'School fee']);
  assert.deepEqual(items.map((i) => i.short), ['bijli ka bill bharna', 'bank jaana', 'school ki fees']);
});

test('every connector splits: aur, phir, uske baad, and, then, ani', () => {
  assert.equal(P.split('kal bill bharna hai uske baad parso doctor ke paas jaana hai', opts).length, 2);
  assert.equal(P.split('pay the gas bill tomorrow and go to the bank next tuesday', opts).length, 2);
  assert.equal(P.split('call the school today then pay the fees on friday', opts).length, 2);
  assert.equal(P.split('udya light bill bharaycha aahe ani pudhchya mangalwari bank', opts).length, 2);
});

test('"do hazar rupaye" is not split off', () => {
  const items = P.parseMany('kal bijli ka bill, do hazar rupaye', opts);
  assert.equal(items.length, 1);
  assert.equal(items[0].amount, 2000);
  assert.equal(items[0].date, '2026-03-13');
});

test('"do hazar aur paanch sau" stays one amount', () => {
  const items = P.parseMany('kisht do hazar aur paanch sau rupaye', opts);
  assert.equal(items.length, 1);
  assert.equal(items[0].amount, 2500);
});

test('things that only look like two clauses stay one', () => {
  assert.equal(P.parseMany('dal aur chawal kal lana', opts).length, 1, 'nouns joined by aur');
  assert.equal(P.parseMany('aadha bhar diya, baaki agle hafte', opts).length, 1, 'partial progress');
  assert.equal(P.parseMany('har subah aath baje sugar ki goli', opts).length, 1);
});

test('a comma splits only between two clauses that each have a verb or a date', () => {
  assert.equal(P.split('kal bill bharna hai, parso doctor', opts).length, 2);
  assert.equal(P.split('bijli ka bill, paani ka bill', opts).length, 1);
});

test('read back as a numbered list with ONE question', () => {
  const items = P.parseMany(SENTENCE, opts);
  assert.equal(R.describeMany(items, TODAY, 'hi'),
    'तीन चीज़ें. एक, bijli ka bill bharna, कल. दो, bank jaana, मंगलवार, १७ मार्च. ' +
    'तीन, school ki fees, शुक्रवार, १० अप्रैल. सही है? हाँ या नहीं बोलिए.');
  assert.equal((R.describeMany(items, TODAY, 'hi').match(/सही है\?/g) || []).length, 1);
  assert.match(R.describeMany(items, TODAY, 'mr'), /^तीन गोष्टी\. एक, .* दोन, .* तीन, .* बरोबर आहे\?/);
});

test('✓ on three says "Teenon yaad rakh liye"', () => {
  assert.equal(R.savedMessage(3, 'hi'), 'तीनों याद रख लिए.');
  assert.equal(R.savedMessage(1, 'hi'), 'याद रख लिया.');
  assert.equal(R.savedMessage(1, 'mr'), 'लक्षात ठेवलं.');
  assert.equal(R.savedMessage(7, 'en'), 'All 7 saved.');
});
