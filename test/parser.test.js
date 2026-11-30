// Run with: npm test   (node --test test/*.test.js)
//
// Every date rule is checked against a FIXED "today" so the weekday maths is
// verifiable by hand:
//
//   TODAY = Thursday 12 March 2026
//
//        March 2026
//   Su Mo Tu We Th Fr Sa
//    8  9 10 11 12 13 14
//   15 16 17 18 19 20 21
//   22 23 24 25 26 27 28
//   29 30 31

const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/parser.js');

const TODAY = '2026-03-12';
const parse = (text, today = TODAY) => P.parse(text, { today });
const dateOf = (text, today) => parse(text, today).date;

test('fixed today really is a Thursday', () => {
  assert.equal(new Date(TODAY + 'T00:00:00Z').getUTCDay(), 4);
});

// ---------------------------------------------------------------- dates
test('"das tareekh": 10th is already past this month -> 10th of next month', () => {
  assert.equal(dateOf('das tareekh ko bijli ka bill'), '2026-04-10');
});

test('"15 tareekh": numeric, still ahead this month -> this month', () => {
  assert.equal(dateOf('15 tareekh ko kisht'), '2026-03-15');
});

test('"12 tareekh" said on the 12th is today, not next month', () => {
  assert.equal(dateOf('12 tareekh'), '2026-03-12');
});

test('Hindi number words ek..tees map to 1..30 for tareekh', () => {
  const words = ['ek', 'do', 'teen', 'chaar', 'paanch', 'chhe', 'saat', 'aath', 'nau', 'das',
    'gyarah', 'barah', 'terah', 'chaudah', 'pandrah', 'solah', 'satrah', 'atharah', 'unnis', 'bees',
    'ikkis', 'bais', 'teis', 'chaubis', 'pachis', 'chhabbis', 'sattais', 'atthais', 'untis', 'tees'];
  words.forEach((w, i) => {
    const day = i + 1;
    const expected = day >= 12 ? `2026-03-${String(day).padStart(2, '0')}` : `2026-04-${String(day).padStart(2, '0')}`;
    assert.equal(dateOf(`${w} tareekh`), expected, `${w} tareekh -> day ${day}`);
  });
});

test('"agle mangalwar" -> the next Tuesday (17 Mar)', () => {
  assert.equal(dateOf('agle mangalwar doctor ke paas jaana'), '2026-03-17');
});

test('every weekday word resolves to the next such day', () => {
  assert.equal(dateOf('somvar ko'), '2026-03-16');
  assert.equal(dateOf('mangalvar ko'), '2026-03-17');
  assert.equal(dateOf('budhvar ko'), '2026-03-18');
  assert.equal(dateOf('guruvar ko'), '2026-03-19', 'today is Thursday, so guruvar = next week');
  assert.equal(dateOf('shukravar ko'), '2026-03-13');
  assert.equal(dateOf('shanivar ko'), '2026-03-14');
  assert.equal(dateOf('ravivar ko'), '2026-03-15');
  assert.equal(dateOf('itwar ko'), '2026-03-15');
});

test('"parso" -> day after tomorrow', () => {
  assert.equal(dateOf('parso gas cylinder'), '2026-03-14');
});

test('"kal" -> tomorrow, "aaj" -> today', () => {
  assert.equal(dateOf('kal recharge karna'), '2026-03-13');
  assert.equal(dateOf('aaj panchayat baithak'), '2026-03-12');
});

test('"agle hafte" -> +7 days', () => {
  assert.equal(dateOf('agle hafte school fees'), '2026-03-19');
});

test('"mahine ke end tak" -> last day of the month', () => {
  assert.equal(dateOf('mahine ke end tak kisht bharni hai'), '2026-03-31');
  assert.equal(dateOf('mahine ke end tak', '2026-02-10'), '2026-02-28');
});

test('Devanagari input (what Chrome hi-IN usually returns) parses the same', () => {
  const r = parse('दस तारीख को बिजली का बिल दो हज़ार रुपये');
  assert.equal(r.date, '2026-04-10');
  assert.equal(r.category, 'Bill');
  assert.equal(r.amount, 2000);
  const r2 = parse('अगले मंगलवार शाम पांच बजे पंचायत बैठक');
  assert.equal(r2.date, '2026-03-17');
  assert.equal(r2.time, '17:00');
  assert.equal(r2.category, 'Meeting');
});

// ---------------------------------------------------------------- no invented date
test('no date spoken -> date is null (never invented)', () => {
  assert.equal(dateOf('bijli ka bill bharna hai'), null);
  assert.equal(dateOf('sugar ki goli'), null);
  assert.equal(dateOf('aath baje dawai'), null, 'a time alone is not a date');
  assert.equal(dateOf('do hazar rupaye kisht'), null, 'an amount alone is not a date');
  assert.equal(dateOf('har subah goli'), null, 'a repeat alone is not a date');
  assert.equal(dateOf(''), null);
});

// ---------------------------------------------------------------- English
test('English still parses', () => {
  const r = parse('pay electricity bill on 15th at 5 pm');
  assert.equal(r.date, '2026-03-15');
  assert.equal(r.time, '17:00');
  assert.equal(r.category, 'Bill');
  assert.equal(dateOf('doctor appointment next tuesday'), '2026-03-17');
  assert.equal(dateOf('school fees tomorrow'), '2026-03-13');
  assert.equal(dateOf('meeting day after tomorrow'), '2026-03-14');
  assert.equal(dateOf('loan emi next week'), '2026-03-19');
  assert.equal(dateOf('15 december doctor'), '2026-12-15');
  assert.equal(dateOf('5 january gas', '2026-12-20'), '2027-01-05', 'past month rolls to next year');
});

// ---------------------------------------------------------------- categories
test('categories resolve by keyword', () => {
  const cases = {
    'bijli ka bill': 'Bill', 'paani ka bill': 'Bill', 'gas cylinder': 'Bill', 'phone recharge': 'Bill',
    'bank ki kisht': 'Loan', 'karza chukana': 'Loan', 'bike ki emi': 'Loan',
    'sugar ki goli': 'Medicine', 'bp ki dawai': 'Medicine', 'tablet lena': 'Medicine',
    'bachche ki school fees': 'School fee', 'admission ka form': 'School fee',
    'doctor ke paas jaana': 'Appointment', 'PHC mein checkup': 'Appointment', 'clinic jaana': 'Appointment',
    'panchayat ki meeting': 'Meeting', 'gaon ki baithak': 'Meeting',
    'beej khareedna': 'Other'
  };
  for (const [text, cat] of Object.entries(cases)) assert.equal(parse(text).category, cat, text);
});

// ---------------------------------------------------------------- times
test('times resolve', () => {
  assert.equal(parse('aath baje').time, '08:00');
  assert.equal(parse('shaam paanch baje').time, '17:00');
  assert.equal(parse('subah saat baje').time, '07:00');
  assert.equal(parse('raat nau baje').time, '21:00');
  assert.equal(parse('dopahar do baje').time, '14:00');
  assert.equal(parse('saade aath baje').time, '08:30');
  assert.equal(parse('sava das baje').time, '10:15');
  assert.equal(parse('5:30 pm').time, '17:30');
  assert.equal(parse('subah 6 baje').time, '06:00');
  assert.equal(parse('gyarah baje').time, '11:00');
  assert.equal(parse('bijli ka bill').time, null, 'no time spoken -> null');
});

// ---------------------------------------------------------------- repeats
test('repeats resolve', () => {
  assert.equal(parse('har subah goli').repeat, 'daily');
  assert.equal(parse('roz raat ko dawai').repeat, 'daily');
  assert.equal(parse('har hafte baithak').repeat, 'weekly');
  assert.equal(parse('har mangalwar haat').repeat, 'weekly');
  assert.equal(parse('har mahine 5 tareekh kisht').repeat, 'monthly');
  assert.equal(parse('har mahine 5 tareekh kisht').date, '2026-04-05');
  assert.equal(parse('kal bill').repeat, null);
});

// ---------------------------------------------------------------- amounts
test('amounts resolve', () => {
  assert.equal(parse('do hazar rupaye').amount, 2000);
  assert.equal(parse('1200 rupaye').amount, 1200);
  assert.equal(parse('1,200 rupaye').amount, 1200);
  assert.equal(parse('₹500 recharge').amount, 500);
  assert.equal(parse('dedh hazar ki kisht').amount, 1500);
  assert.equal(parse('do hazar paanch sau rupaye').amount, 2500);
  assert.equal(parse('bill bhar do 500 rupaye').amount, 500, '"do" (verb) next to a number is not added');
  assert.equal(parse('das tareekh ko bijli ka bill').amount, null, 'a date number is not an amount');
  assert.equal(parse('aath baje goli').amount, null);
});

// ---------------------------------------------------------------- partial progress
test('partial progress is detected with the remainder date', () => {
  const r = parse('aadha bhar diya, baaki agle hafte');
  assert.ok(r.partial, 'should be partial');
  assert.equal(r.partial.fraction, 'half');
  assert.equal(r.partial.newDate, '2026-03-19');
  assert.equal(r.partial.amountDone, null);
});

test('partial progress with an amount and a tareekh', () => {
  const r = parse('1000 rupaye bhar diye, baaki 25 tareekh ko');
  assert.ok(r.partial);
  assert.equal(r.partial.amountDone, 1000);
  assert.equal(r.partial.newDate, '2026-03-25');
});

test('partial progress: other wordings', () => {
  assert.equal(parse('thoda de diya baaki kal').partial.fraction, 'some');
  assert.equal(parse('thoda de diya baaki kal').partial.newDate, '2026-03-13');
  assert.equal(parse('half paid, rest next week').partial.fraction, 'half');
  assert.equal(parse('adha ho gaya').partial.newDate, null, 'no new date spoken -> null, not invented');
});

test('a plain reminder is NOT treated as partial', () => {
  assert.equal(parse('das tareekh ko bijli ka bill').partial, null);
  assert.equal(parse('har subah aath baje sugar ki goli').partial, null);
  assert.equal(parse('aadhi goli khani hai har raat').partial, null, 'half a tablet is a dose, not progress');
  assert.equal(parse('bachche ki school fees agle hafte').partial, null);
});

// ---------------------------------------------------------------- read-back + yes/no
test('read-back speaks the date so a mis-heard date is caught by ear', () => {
  const R = require('../js/readback.js');
  const text = R.describe(parse('das tareekh ko bijli ka bill'), TODAY, 'hi');
  assert.match(text, /१० अप्रैल/);
  assert.match(text, /सही है/);
  assert.match(R.describe(parse('bijli ka bill'), TODAY, 'hi'), /तारीख नहीं बताई/);
});

test('spoken yes / no (Hindi, Marathi, English)', () => {
  for (const y of ['haan', 'haan ji', 'ji', 'theek hai', 'sahi hai', 'हाँ', 'हां जी', 'yes', 'theek hai na', 'हो', 'होय', 'बरोबर']) assert.equal(P.yesNo(y), 'yes', y);
  for (const n of ['nahin', 'nahi', 'na', 'galat hai', 'नहीं', 'no', 'नाही', 'नको']) assert.equal(P.yesNo(n), 'no', n);
  assert.equal(P.yesNo('kal bijli ka bill'), null);
  assert.equal(P.yesNo('होगा'), null, 'Marathi "हो" only as a whole word');
});
