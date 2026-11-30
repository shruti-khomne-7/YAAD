/*
 * Yaad rule engine.
 *
 * Turns a spoken Hindi / Hinglish / English sentence into a reminder:
 *   { date, time, repeat, amount, category, partial, ... }
 *
 * Pure, deterministic regex. No model call, no network. The same file runs in
 * the browser (window.YaadParser) and in Node (module.exports), so the server,
 * the browser fallback and the tests all use exactly the same rules.
 *
 * Golden rule: if no date was spoken, date is null. We never invent a date.
 */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------------------
  // Vocabulary
  // ---------------------------------------------------------------------------

  // Hindi number words 1..30 (romanised, with common spellings from speech-to-text).
  const NUMBER_WORDS = {
    1: ['ek', 'ik'],
    2: ['do', 'doo', 'don'],
    3: ['teen', 'tin'],
    4: ['char', 'chaar', 'chaar'],
    5: ['panch', 'paanch', 'pach', 'paach'],
    6: ['chhe', 'che', 'chah', 'chhah', 'chha', 'chhey', 'cheh', 'saha'],
    7: ['saat', 'sat'],
    8: ['aath', 'ath', 'aat'],
    9: ['nau', 'nao'],
    10: ['das', 'dus', 'dass', 'daha'],
    11: ['gyarah', 'gyara', 'gyaarah', 'igyarah', 'gyarha', 'akra'],
    12: ['barah', 'baarah', 'bara', 'baara'],
    13: ['terah', 'tera', 'tehra'],
    14: ['chaudah', 'chauda', 'chodah', 'choudah'],
    15: ['pandrah', 'pandra', 'pandhrah', 'pandhra'],
    16: ['solah', 'sola'],
    17: ['satrah', 'satra', 'sattrah'],
    18: ['atharah', 'athara', 'attharah', 'athaarah'],
    19: ['unnis', 'unees', 'unnees', 'unis'],
    20: ['bees', 'bis', 'vees'],
    21: ['ikkis', 'ikkees', 'ekkis'],
    22: ['bais', 'baees', 'baaees', 'baais'],
    23: ['teis', 'teyees', 'teees', 'teyis'],
    24: ['chaubis', 'chaubees', 'chobis', 'choubis'],
    25: ['pachis', 'pachees', 'pachchis', 'pachchees', 'pacchis'],
    26: ['chhabbis', 'chabbis', 'chhabbees', 'chhabis'],
    27: ['sattais', 'sattaees', 'sattaes', 'sataees'],
    28: ['atthais', 'athais', 'atthaees', 'athaees', 'atthaais'],
    29: ['untis', 'unattis', 'untees', 'unatis'],
    30: ['tees', 'tis', 'tiis']
  };

  const ROMAN_NUMBER = {};
  Object.keys(NUMBER_WORDS).forEach((n) => {
    NUMBER_WORDS[n].forEach((w) => { ROMAN_NUMBER[w] = String(n); });
  });

  // Devanagari words -> romanised tokens the rules understand.
  // Chrome's hi-IN recogniser usually returns Devanagari, so this matters.
  // Keys are stored WITHOUT nukta (the normaliser strips it).
  const DEVANAGARI = {
    // numbers
    'एक': '1', 'दो': '2', 'तीन': '3', 'चार': '4', 'पांच': '5', 'पाँच': '5',
    'छह': '6', 'छः': '6', 'छे': '6', 'छै': '6', 'सात': '7', 'आठ': '8', 'नौ': '9',
    'दस': '10', 'ग्यारह': '11', 'बारह': '12', 'तेरह': '13', 'चौदह': '14',
    'पंद्रह': '15', 'पन्द्रह': '15', 'सोलह': '16', 'सत्रह': '17', 'अठारह': '18',
    'उन्नीस': '19', 'बीस': '20', 'इक्कीस': '21', 'बाईस': '22', 'तेईस': '23',
    'चौबीस': '24', 'पच्चीस': '25', 'छब्बीस': '26', 'सत्ताईस': '27',
    'अट्ठाईस': '28', 'अठाईस': '28', 'उनतीस': '29', 'तीस': '30',
    'डेढ़': 'dedh', 'डेढ': 'dedh', 'ढाई': 'dhai', 'साढ़े': 'saade', 'साढे': 'saade',
    'सवा': 'sava', 'पौने': 'paune',
    'सौ': 'sau', 'हजार': 'hazar', 'लाख': 'lakh',
    'रुपये': 'rupaye', 'रुपए': 'rupaye', 'रुपया': 'rupaye', 'रूपये': 'rupaye', 'रूपए': 'rupaye', 'रु': 'rs',
    // dates
    'तारीख': 'tareekh', 'तारिख': 'tareekh', 'तारीक': 'tareekh', 'डेट': 'date',
    'आज': 'aaj', 'कल': 'kal', 'परसों': 'parso', 'परसो': 'parso',
    'अगले': 'agle', 'अगला': 'agla', 'अगली': 'agli',
    'हफ्ते': 'hafte', 'हफ्ता': 'hafta', 'हफ़्ते': 'hafte', 'सप्ताह': 'saptah',
    'महीने': 'mahine', 'महीना': 'mahina', 'महिने': 'mahine',
    'के': 'ke', 'की': 'ki', 'का': 'ka', 'को': 'ko', 'तक': 'tak', 'एंड': 'end',
    'अंत': 'ant', 'आखिर': 'aakhir', 'आखिरी': 'aakhiri', 'दिन': 'din', 'बाद': 'baad',
    'सोमवार': 'somvar', 'मंगलवार': 'mangalvar', 'बुधवार': 'budhvar',
    'गुरुवार': 'guruvar', 'बृहस्पतिवार': 'guruvar', 'वीरवार': 'guruvar',
    'शुक्रवार': 'shukravar', 'शनिवार': 'shanivar', 'रविवार': 'ravivar', 'इतवार': 'itwar',
    'जनवरी': 'january', 'फरवरी': 'february', 'मार्च': 'march', 'अप्रैल': 'april',
    'मई': 'may', 'जून': 'june', 'जुलाई': 'july', 'अगस्त': 'august',
    'सितंबर': 'september', 'सितम्बर': 'september', 'अक्टूबर': 'october',
    'नवंबर': 'november', 'नवम्बर': 'november', 'दिसंबर': 'december', 'दिसम्बर': 'december',
    // time
    'बजे': 'baje', 'बज': 'baje', 'बजकर': 'bajkar', 'मिनट': 'minute',
    'सुबह': 'subah', 'सवेरे': 'savere', 'दोपहर': 'dopahar', 'शाम': 'shaam', 'रात': 'raat',
    // repeat
    'हर': 'har', 'रोज': 'roz', 'रोजाना': 'rozana', 'प्रतिदिन': 'pratidin',
    // categories
    'बिजली': 'bijli', 'पानी': 'paani', 'गैस': 'gas', 'सिलेंडर': 'cylinder', 'रिचार्ज': 'recharge',
    'बिल': 'bill', 'किश्त': 'kisht', 'किस्त': 'kisht', 'कर्ज': 'karza', 'कर्जा': 'karza',
    'लोन': 'loan', 'ईएमआई': 'emi', 'उधार': 'udhaar', 'ब्याज': 'byaaj',
    'गोली': 'goli', 'दवाई': 'dawai', 'दवा': 'dawa', 'टैबलेट': 'tablet', 'इंजेक्शन': 'injection',
    'फीस': 'fees', 'फी': 'fee', 'एडमिशन': 'admission', 'स्कूल': 'school',
    'डॉक्टर': 'doctor', 'डाक्टर': 'doctor', 'क्लीनिक': 'clinic', 'क्लिनिक': 'clinic',
    'अस्पताल': 'aspatal', 'हॉस्पिटल': 'hospital', 'पीएचसी': 'phc',
    'पंचायत': 'panchayat', 'बैठक': 'baithak', 'मीटिंग': 'meeting', 'सभा': 'sabha',
    // partial progress
    'आधा': 'aadha', 'आधी': 'aadhi', 'आधे': 'aadhe', 'थोड़ा': 'thoda', 'थोडा': 'thoda',
    'थोड़ी': 'thodi', 'थोडी': 'thodi', 'थोड़े': 'thode', 'थोडे': 'thode',
    'बाकी': 'baaki', 'बकाया': 'bakaya',
    'दिया': 'diya', 'दिए': 'diye', 'दिये': 'diye', 'दी': 'di', 'किया': 'kiya', 'किए': 'kiye',
    'भरा': 'bhara', 'भरी': 'bhari', 'भरे': 'bhare', 'भर': 'bhar', 'जमा': 'jama',
    'चुकाया': 'chukaya', 'चुका': 'chuka', 'हो': 'ho', 'गया': 'gaya', 'गई': 'gayi', 'गयी': 'gayi', 'दे': 'de', 'कर': 'kar',
    // questions ("aaj kya hai") and connectors ("aur", "phir")
    'क्या': 'kya', 'है': 'hai', 'हैं': 'hain', 'करना': 'karna', 'बताओ': 'batao', 'बताइए': 'bataiye',
    'बताइये': 'bataiye', 'बता': 'bata', 'सुनाओ': 'sunao', 'सुनाइए': 'sunaiye', 'सब': 'sab', 'सभी': 'sabhi',
    'सारे': 'saare', 'मेरे': 'mere', 'कौन': 'kaun', 'कौनसा': 'kaunsa', 'सा': 'sa', 'रह': 'reh', 'रहा': 'raha',
    'पेंडिंग': 'pending', 'रिमाइंडर': 'reminder', 'रिमाइंडर्स': 'reminders', 'कुछ': 'kuch', 'काम': 'kaam',
    'और': 'aur', 'फिर': 'phir', 'उसके': 'uske', 'चाहिए': 'chahiye', 'करनी': 'karni', 'में': 'mein',
    // Marathi
    'दोन': '2', 'दहा': '10', 'सहा': '6', 'अकरा': '11', 'वीस': '20', 'पाच': '5', 'नऊ': '9', 'बारा': '12', 'पंधरा': '15',
    'उद्या': 'udya', 'परवा': 'parva', 'सकाळी': 'sakali', 'संध्याकाळी': 'sandhyakali', 'दुपारी': 'dupari',
    'रात्री': 'ratri', 'वाजता': 'vajta', 'वाजून': 'vajun', 'तारखेला': 'tarkhela', 'तारखेस': 'tarkhela',
    'पुढच्या': 'pudhchya', 'पुढील': 'pudhil', 'आठवड्यात': 'athavdyat', 'आठवडा': 'athavda', 'आठवड्याला': 'athavdyala',
    'महिन्याच्या': 'mahinyachya', 'महिन्याला': 'mahinyala', 'शेवटी': 'shevti', 'दर': 'dar', 'दररोज': 'darroj',
    'आहे': 'aahe', 'करा': 'kara', 'करायचा': 'karaycha', 'करायचं': 'karaycha', 'करायचे': 'karaycha',
    'पाहिजे': 'pahije', 'नंतर': 'nantar', 'आणि': 'ani', 'काय': 'kay', 'सांगा': 'sanga',
    'राहिलं': 'rahila', 'राहिले': 'rahila', 'राहिला': 'rahila', 'सगळं': 'sagla', 'सगळे': 'sagle', 'माझे': 'majhe',
    'अर्धा': 'ardha', 'अर्धे': 'ardhe', 'अर्धी': 'ardhi', 'भरला': 'bharla', 'भरले': 'bharle', 'दिले': 'dile',
    'दिला': 'dila', 'केले': 'kele', 'केला': 'kela', 'झाले': 'zale', 'झाला': 'zala', 'उरलेले': 'urlele',
    'वीज': 'vij', 'लाईट': 'light', 'गोळी': 'goli', 'गोळ्या': 'goli', 'औषध': 'aushadh', 'हप्ता': 'hapta',
    'सोमवारी': 'somvari', 'मंगळवार': 'mangalvar', 'मंगळवारी': 'mangalvari', 'बुधवारी': 'budhwari',
    'गुरुवारी': 'guruwari', 'शुक्रवारी': 'shukrawari', 'शनिवारी': 'shaniwari', 'रविवारी': 'raviwari',
    'होय': 'hoy', 'बरोबर': 'barobar', 'नाही': 'nahi', 'नको': 'nako', 'चूक': 'chuk',
    // language names and the "change language" command
    'भाषा': 'bhasha', 'बदलो': 'badlo', 'बदला': 'badla', 'बदल': 'badal', 'बदलिए': 'badliye',
    'हिंदी': 'hindi', 'हिन्दी': 'hindi', 'मराठी': 'marathi', 'इंग्लिश': 'english', 'अंग्रेजी': 'angrezi', 'इंग्रजी': 'ingraji'
  };

  const WEEKDAYS = [
    { day: 0, words: ['ravivar', 'raviwar', 'ravivaar', 'itwar', 'itvar', 'itwaar', 'etwar', 'etvar', 'raviwari', 'ravivari', 'sunday'] },
    { day: 1, words: ['somvar', 'somwar', 'somvaar', 'somwaar', 'sombar', 'somvari', 'somwari', 'sombari', 'monday'] },
    { day: 2, words: ['mangalvar', 'mangalwar', 'mangalvaar', 'mangalwaar', 'mangal', 'mangalvari', 'mangalwari', 'tuesday'] },
    { day: 3, words: ['budhvar', 'budhwar', 'budhvaar', 'budhwaar', 'budh', 'budhwari', 'budhvari', 'wednesday'] },
    { day: 4, words: ['guruvar', 'guruwar', 'guruvaar', 'veervar', 'veerwar', 'brihaspativar', 'guruwari', 'guruvari', 'thursday'] },
    { day: 5, words: ['shukravar', 'shukrawar', 'shukravaar', 'shukrwar', 'sukravar', 'shukrawari', 'shukravari', 'friday'] },
    { day: 6, words: ['shanivar', 'shaniwar', 'shanivaar', 'saniwar', 'shaniwari', 'shanivari', 'saturday'] }
  ];
  const WEEKDAY_RE = new RegExp('\\b(' + WEEKDAYS.map((w) => w.words.join('|')).join('|') + ')\\b');
  function weekdayOf(word) {
    const hit = WEEKDAYS.find((w) => w.words.includes(word));
    return hit ? hit.day : null;
  }

  const MONTHS = [
    ['january', 'jan', 'janvari', 'janwari'],
    ['february', 'feb', 'farvari', 'farwari', 'faravari'],
    ['march', 'mar'],
    ['april', 'apr', 'aprail'],
    ['may'],
    ['june', 'jun', 'joon'],
    ['july', 'jul', 'julai'],
    ['august', 'aug', 'agast'],
    ['september', 'sep', 'sept', 'sitambar', 'sitamber'],
    ['october', 'oct', 'aktubar', 'aktoobar'],
    ['november', 'nov', 'navambar', 'navamber'],
    ['december', 'dec', 'disambar', 'disamber']
  ];
  const MONTH_RE_PART = MONTHS.map((m) => m.join('|')).join('|');
  function monthOf(word) {
    return MONTHS.findIndex((m) => m.includes(word));
  }

  const CATEGORIES = [
    // Order matters: the first match wins.
    { id: 'Medicine', re: /\b(goli|golee|goliyan|dawai|davai|dawa|dava|tablet|tablets|medicine|injection|capsule|syrup|insulin|aushadh|aushadha)\b/ },
    { id: 'Appointment', re: /\b(doctor|doctorji|daktar|dactor|phc|clinic|hospital|aspatal|checkup|appointment|dentist)\b/ },
    { id: 'Loan', re: /\b(kisht|kist|kishth|kishtein|karza|karz|karja|karzaa|emi|loan|udhaar|udhar|byaaj|byaj|sood|hapta)\b/ },
    { id: 'School fee', re: /\b(fees|fee|admission|school)\b/ },
    { id: 'Bill', re: /\b(bijli|bijlee|vij|veej|light|electricity|paani|pani|water|gas|cylinder|recharge|bill)\b/ },
    { id: 'Meeting', re: /\b(panchayat|baithak|meeting|sabha|shg|samuh)\b/ }
  ];

  // Icons only: every word the app shows or says lives in js/i18n.js.
  const CATEGORY_ICONS = {
    'Bill': '💡', 'Loan': '🏦', 'Medicine': '💊', 'School fee': '🎒',
    'Appointment': '🩺', 'Meeting': '👥', 'Other': '📌'
  };

  // ---------------------------------------------------------------------------
  // Calendar helpers. All dates are pure calendar days (UTC midnight), so the
  // maths never depends on the machine's time zone.
  // ---------------------------------------------------------------------------

  function ymd(y, m, d) { return new Date(Date.UTC(y, m, d)); }
  function iso(date) { return date.toISOString().slice(0, 10); }
  function fromIso(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    return m ? ymd(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function addDays(date, n) { return ymd(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + n); }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); }
  function addMonths(date, n) {
    const y = date.getUTCFullYear();
    const m = date.getUTCMonth() + n;
    const target = ymd(y, m, 1);
    const dim = daysInMonth(target.getUTCFullYear(), target.getUTCMonth());
    return ymd(target.getUTCFullYear(), target.getUTCMonth(), Math.min(date.getUTCDate(), dim));
  }

  // Resolve "today" from options: { today: 'YYYY-MM-DD' } or { now: Date }.
  function resolveToday(opts) {
    opts = opts || {};
    if (typeof opts.today === 'string') {
      const d = fromIso(opts.today);
      if (d) return d;
    }
    const now = opts.now instanceof Date ? opts.now : new Date();
    return ymd(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function todayIso(now) {
    return iso(resolveToday({ now: now || new Date() }));
  }

  // ---------------------------------------------------------------------------
  // Normalisation
  // ---------------------------------------------------------------------------

  function normalize(text) {
    let s = String(text || '').normalize('NFC').replace(/़/g, ''); // strip nukta
    s = s.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x0966));     // Devanagari digits
    s = s.toLowerCase();
    s = s.replace(/₹\s*/g, ' rs ');
    s = s.replace(/(\d),(?=\d{2,3}\b)/g, '$1');                              // 1,200 -> 1200
    s = s.replace(/(\d)\.(\d{2})\b/g, '$1:$2');                              // 8.30 -> 8:30
    s = s.replace(/\b(a|p)\s*\.\s*m\s*\.?/g, '$1m');                          // a.m. -> am
    s = s.replace(/(\d)(st|nd|rd|th)\b/g, '$1 th');                           // 10th -> 10 th
    s = s.replace(/(\d)(am|pm)\b/g, '$1 $2');
    s = s.replace(/(\d)(rs|rupaye|rupees)\b/g, '$1 $2');
    s = s.replace(/[।|,!?;"“”'‘’()\[\]{}\-–—_/\\.]+/g, ' ');
    const tokens = s.split(/\s+/).filter(Boolean).map((t) => {
      if (Object.prototype.hasOwnProperty.call(DEVANAGARI, t)) return DEVANAGARI[t];
      if (Object.prototype.hasOwnProperty.call(ROMAN_NUMBER, t)) return ROMAN_NUMBER[t];
      return t;
    });
    return ' ' + tokens.join(' ') + ' ';
  }

  // ---------------------------------------------------------------------------
  // Dates
  // ---------------------------------------------------------------------------

  const TAREEKH = '(?:tareekh|tarikh|tareek|tarik|taarikh|taareekh|tarikhh|tarich|tarkhela|tarkhes|tarkhe|date|th)';

  function nextDayOfMonth(today, day) {
    const y = today.getUTCFullYear();
    const m = today.getUTCMonth();
    if (day >= today.getUTCDate() && day <= daysInMonth(y, m)) return ymd(y, m, day);
    const next = ymd(y, m + 1, 1);
    const dim = daysInMonth(next.getUTCFullYear(), next.getUTCMonth());
    return ymd(next.getUTCFullYear(), next.getUTCMonth(), Math.min(day, dim));
  }

  function nextWeekday(today, wd) {
    let diff = (wd - today.getUTCDay() + 7) % 7;
    if (diff === 0) diff = 7; // "mangalwar" said on a Tuesday means next Tuesday
    return addDays(today, diff);
  }

  function parseDate(n, today) {
    let m;

    // "15 december", "15 tareekh december", "december 15"
    m = new RegExp('\\b(\\d{1,2})\\s+(?:' + TAREEKH + '\\s+)?(?:ko\\s+)?(' + MONTH_RE_PART + ')\\b').exec(n) ||
        new RegExp('\\b(' + MONTH_RE_PART + ')\\s+(\\d{1,2})\\b').exec(n);
    if (m) {
      const dayStr = /\d/.test(m[1]) ? m[1] : m[2];
      const monStr = /\d/.test(m[1]) ? m[2] : m[1];
      const day = +dayStr;
      const mon = monthOf(monStr);
      if (day >= 1 && day <= 31 && mon >= 0) {
        let y = today.getUTCFullYear();
        let d = ymd(y, mon, Math.min(day, daysInMonth(y, mon)));
        if (d < today) { y += 1; d = ymd(y, mon, Math.min(day, daysInMonth(y, mon))); }
        return { date: d, rule: 'day-month' };
      }
    }

    // "das tareekh", "15 tareekh", "10th"
    m = new RegExp('\\b(\\d{1,2})\\s*' + TAREEKH + '\\b').exec(n);
    if (m) {
      const day = +m[1];
      if (day >= 1 && day <= 31) return { date: nextDayOfMonth(today, day), rule: 'tareekh' };
    }

    // "mahine ke end tak", "mahine ke aakhir mein", "month end"
    if (/\b(mahine|mahina|month)\s+(ke|ka|ki|of)?\s*(end|ant|aakhir|aakhiri|akhir|akhiri|last)\b/.test(n) ||
        /\b(end|last\s+day)\s+of\s+(the\s+)?month\b/.test(n) ||
        /\b(mahinyachya|mahinyacha|mahinya)\s+(shevti|shevati|akheris|akherila|end)\b/.test(n) || /\bmonth\s+end\b/.test(n)) {
      const y = today.getUTCFullYear();
      const mo = today.getUTCMonth();
      return { date: ymd(y, mo, daysInMonth(y, mo)), rule: 'month-end' };
    }

    // "agle mangalwar", "somvar ko", "next tuesday"
    m = WEEKDAY_RE.exec(n);
    if (m) return { date: nextWeekday(today, weekdayOf(m[1])), rule: 'weekday' };

    // "parso" (day after tomorrow) — check before "kal"
    if (/\b(parso|parson|parsoon|parsun|parva|parwa)\b/.test(n) || /\bday\s+after\s+tomorrow\b/.test(n)) {
      return { date: addDays(today, 2), rule: 'parso' };
    }
    if (/\b(kal|kall|udya|udyaa|tomorrow)\b/.test(n)) return { date: addDays(today, 1), rule: 'kal' };
    if (/\b(aaj|aj|today|tonight)\b/.test(n)) return { date: today, rule: 'aaj' };

    // "agle hafte", "next week"
    if (/\b(agle|agla|agli|next)\s+(hafte|hafta|haftay|hafte|saptah|week)\b/.test(n) ||
        /\b(1\s+)?(hafte|hafta)\s+(baad|mein|me)\b/.test(n) ||
        /\b(pudhchya|pudhcha|pudhchi|pudhil)\s+(athavdyat|athavda|athavdya|athavdyala|aathavdyat|athvadyat|aathavda)\b/.test(n)) {
      return { date: addDays(today, 7), rule: 'next-week' };
    }
    // "agle mahine", "next month" -> same day next month
    if (/\b(agle|agla|agli|next)\s+(mahine|mahina|month)\b/.test(n)) {
      return { date: addMonths(today, 1), rule: 'next-month' };
    }
    // "3 din baad", "in 3 days"
    m = /\b(\d{1,2})\s+din\s+(baad|mein|me)\b/.exec(n) || /\bin\s+(\d{1,2})\s+days?\b/.exec(n);
    if (m) return { date: addDays(today, +m[1]), rule: 'n-days' };

    return null; // nothing spoken -> no date. Never invent one.
  }

  // ---------------------------------------------------------------------------
  // Time
  // ---------------------------------------------------------------------------

  const PERIOD = '(subah|subha|savere|sawere|sakali|sakaali|morning|dopahar|dopaher|dupari|afternoon|shaam|sham|sandhyakali|sandhyakaali|evening|raat|ratri|night)';
  function periodKind(w) {
    if (!w) return null;
    if (/^(subah|subha|savere|sawere|sakali|sakaali|morning)$/.test(w)) return 'morning';
    if (/^(dopahar|dopaher|dupari|afternoon)$/.test(w)) return 'afternoon';
    if (/^(shaam|sham|sandhyakali|sandhyakaali|evening)$/.test(w)) return 'evening';
    if (/^(raat|ratri|night)$/.test(w)) return 'night';
    return null;
  }

  function to24(h, period, ampm) {
    if (ampm === 'am') return h === 12 ? 0 : h;
    if (ampm === 'pm') return h === 12 ? 12 : h + 12;
    switch (period) {
      case 'morning': return h === 12 ? 0 : h;
      case 'afternoon': return h === 12 ? 12 : (h <= 6 ? h + 12 : h);
      case 'evening': return h < 12 ? h + 12 : h;
      case 'night': if (h === 12) return 0; return h >= 6 && h < 12 ? h + 12 : h;
      default:
        // No period spoken: 1-6 almost always means afternoon/evening in everyday
        // speech ("do baje" = 2 PM). The read-back lets the user correct it.
        return h >= 1 && h <= 6 ? h + 12 : h;
    }
  }

  function parseTime(n) {
    let m;
    let h = null;
    let min = 0;
    let localPeriod = null;
    let ampm = null;

    m = new RegExp('(?:\\b' + PERIOD + '\\s+(?:ke\\s+|ko\\s+|mein\\s+)?)?(?:\\b(saade|sadhe|saadhe|sade|sava|sawa|paune|pone)\\s+)?\\b(\\d{1,2})(?::(\\d{2}))?\\s*(?:baje|bje|bajey|bajkar|bajke|vajta|vajata|wajta|vajun|vajle|o\\s*clock|oclock)\\b(?:\\s+(\\d{1,2})\\s*(?:minute|minat|min)\\b)?').exec(n);
    if (m) {
      localPeriod = periodKind(m[1]);
      h = +m[3];
      min = m[4] ? +m[4] : (m[5] ? +m[5] : 0);
      const frac = m[2];
      if (frac && /^(saade|sadhe|saadhe|sade)$/.test(frac)) min = 30;
      else if (frac && /^(sava|sawa)$/.test(frac)) min = 15;
      else if (frac && /^(paune|pone)$/.test(frac)) { min = 45; h = h - 1; }
    }
    if (h === null) {
      m = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/.exec(n);
      if (m) { h = +m[1]; min = m[2] ? +m[2] : 0; ampm = m[3]; }
    }
    if (h === null) {
      m = new RegExp('\\b' + PERIOD + '\\s+(?:at\\s+|ko\\s+)?(\\d{1,2})(?::(\\d{2}))?\\b(?!\\s*(?:th|tareekh|tarikh|date|rs|rupaye|rupees|hazar|sau|din|lakh))').exec(n);
      if (m) { localPeriod = periodKind(m[1]); h = +m[2]; min = m[3] ? +m[3] : 0; }
    }
    if (h === null) return null;
    if (h === 0 && !ampm && !localPeriod) h = 12;

    let period = localPeriod;
    if (!period && !ampm) {
      const g = new RegExp('\\b' + PERIOD + '\\b').exec(n);
      period = g ? periodKind(g[1]) : null;
    }
    const H = to24(h, period, ampm);
    if (H < 0 || H > 23 || min < 0 || min > 59) return null;
    return String(H).padStart(2, '0') + ':' + String(min).padStart(2, '0');
  }

  // ---------------------------------------------------------------------------
  // Repeat
  // ---------------------------------------------------------------------------

  function parseRepeat(n) {
    if (/\b(har|every|each)\s+(mahine|mahina|month)\b/.test(n) || /\b(monthly|pratimah)\b/.test(n) ||
        /\bdar\s+(mahinyala|mahina|mahinyat)\b/.test(n)) return 'monthly';
    if (/\b(har|every|each)\s+(hafte|hafta|haftay|saptah|week)\b/.test(n) || /\bweekly\b/.test(n) ||
        /\bdar\s+(athavdyala|athavda|athavdyat)\b/.test(n)) return 'weekly';
    if (new RegExp('\\b(har|every|each)\\s+' + WEEKDAY_RE.source.slice(2)).test(n)) return 'weekly';
    if (/\b(har|every|each)\s+(roz|din|day|subah|subha|shaam|sham|raat|dopahar|morning|evening|night)\b/.test(n) ||
        /\b(rozana|roz|roj|darroj|daily|everyday|pratidin)\b/.test(n) || /\bdar\s+(roj|divashi)\b/.test(n)) return 'daily';
    return null;
  }

  // ---------------------------------------------------------------------------
  // Amount
  // ---------------------------------------------------------------------------

  const MULT = { lakh: 100000, lac: 100000, hazar: 1000, hazaar: 1000, hajar: 1000, hajaar: 1000, thousand: 1000, k: 1000, sau: 100, hundred: 100 };
  const MULT_WORDS = Object.keys(MULT).join('|');
  const NUM = '(?:\\d+|dedh|dhai|dhaai|saade)';
  const AMOUNT_GROUP = NUM + '(?:\\s+(?:' + MULT_WORDS + '))?';
  // "do hazar aur paanch sau rupaye": "aur" may join the parts of one amount.
  const AMOUNT_SEQ = '((?:' + AMOUNT_GROUP + '\\s+(?:aur\\s+)?)*' + AMOUNT_GROUP + ')';
  const CURRENCY = '(?:rupaye|rupaiye|rupay|rupaya|rupiya|rupiye|rupees|rupee|rs|inr)';

  function evalAmount(seq) {
    const toks = seq.trim().split(/\s+/);
    let total = 0;
    let pending = null;
    let saade = false;
    for (const t of toks) {
      if (t === 'aur') continue;
      if (MULT[t]) {
        let v = pending === null ? 1 : pending;
        if (saade) v += 0.5;
        total += v * MULT[t];
        pending = null; saade = false;
      } else if (t === 'dedh') pending = 1.5;
      else if (t === 'dhai' || t === 'dhaai') pending = 2.5;
      else if (t === 'saade') saade = true;
      else if (/^\d+$/.test(t)) {
        // "bhar do 500" -> "bhar 2 500": two bare numbers in a row, keep the last.
        pending = +t;
      }
      else return null;
    }
    if (pending !== null) total += pending;
    return total > 0 ? Math.round(total) : null;
  }

  function parseAmount(n) {
    let m = new RegExp('\\b' + AMOUNT_SEQ + '\\s+' + CURRENCY + '\\b').exec(n);
    if (m) {
      // keep only the tail that is a clean number phrase (drop leading dates etc.)
      const v = evalAmount(m[1]);
      if (v) return v;
    }
    m = new RegExp('\\b' + CURRENCY + '\\s+(\\d+)\\b').exec(n);
    if (m) return +m[1];
    m = new RegExp('\\b((?:(?:\\d+|dedh|dhai|dhaai)\\s+)?(?:saade\\s+)?(?:\\d+|dedh|dhai|dhaai)\\s+(?:lakh|lac|hazar|hazaar|hajar|hajaar|thousand)(?:\\s+(?:aur\\s+)?\\d+\\s+(?:sau|hundred))?)\\b').exec(n);
    if (m) return evalAmount(m[1]);
    return null;
  }

  // ---------------------------------------------------------------------------
  // Category
  // ---------------------------------------------------------------------------

  function parseCategory(n) {
    for (const c of CATEGORIES) if (c.re.test(n)) return c.id;
    return 'Other';
  }

  // ---------------------------------------------------------------------------
  // Partial progress: "aadha bhar diya, baaki agle hafte"
  // ---------------------------------------------------------------------------

  const HALF_RE = /\b(aadha|aadhi|aadhe|adha|adhi|adhe|aadhaa|ardha|ardhe|ardhi|ardhaa|half)\b/;
  const SOME_RE = /\b(thoda|thodi|thode|thora|thori|partly|partial|some)\b/;
  const REST_RE = /\b(baaki|baki|baaqi|baqi|bakaya|baakee|urlele|urle|remaining|balance|rest)\b/;
  const DONE_RE = /\b(diya|diye|dia|diyaa|kiya|kiye|bhara|bhari|bhare|jama|paid|payed|chukaya|chukayi|chuka|done|bharla|bharle|bharli|dila|dile|dili|kela|kele|keli|zala|zale|zali|jhala|jhale|(?:ho)\s+(?:gaya|gayi|gaye)|(?:de|bhar|kar)\s+(?:di|diya|diye|dia))\b/;

  function parsePartial(n, date, amount) {
    const half = HALF_RE.test(n);
    const some = SOME_RE.test(n);
    const rest = REST_RE.test(n);
    const done = DONE_RE.test(n);
    // "aadhi goli khani hai" is a plain reminder: half-words need a "done" verb,
    // or an explicit "baaki" (the rest), to count as progress on an old item.
    if (!rest && !((half || some) && done)) return null;
    return {
      fraction: half ? 'half' : (some ? 'some' : null),
      amountDone: amount,
      newDate: date
    };
  }

  // ---------------------------------------------------------------------------
  // Main entry
  // ---------------------------------------------------------------------------

  function parse(text, opts) {
    const original = String(text || '').trim();
    const n = normalize(original);
    const today = resolveToday(opts);

    const dateHit = parseDate(n, today);
    const date = dateHit ? iso(dateHit.date) : null;
    const time = parseTime(n);
    const repeat = parseRepeat(n);
    const amount = parseAmount(n);
    const category = parseCategory(n);
    const partial = parsePartial(n, date, amount);

    return {
      text: original,
      title: original,
      short: shortTitle(original),
      normalized: n.trim(),
      today: iso(today),
      date,
      dateRule: dateHit ? dateHit.rule : null,
      time,
      repeat,
      amount,
      category,
      partial
    };
  }

  // ---------------------------------------------------------------------------
  // Short title: "das tareekh ko bijli ka bill, do hazar rupaye" -> "bijli ka bill"
  // Used when several items or a query answer are read out, so each stays short.
  // ---------------------------------------------------------------------------

  const DROP_WORDS = new Set((
    'tareekh tarikh tareek tarik taarikh taareekh tarich tarkhela tarkhes tarkhe date th ko hai hain aahe tak ' +
    'baje bje bajey bajkar bajke vajta vajata wajta vajun vajle minute min oclock am pm ' +
    'rupaye rupaiye rupay rupaya rupiya rupiye rupees rupee rs inr ' +
    'lakh lac hazar hazaar hajar hajaar thousand sau hundred dedh dhai dhaai saade sadhe saadhe sade sava sawa paune pone ' +
    'aaj aj kal kall parso parson parsoon parva parwa udya udyaa today tomorrow tonight ' +
    'agle agla agli next pudhchya pudhcha pudhchi pudhil hafte hafta haftay saptah week athavdyat athavda athavdyala ' +
    'mahine mahina month mahinyachya mahinyala shevti end ant aakhir aakhiri akhir har dar roz roj darroj rozana daily every everyday pratidin ' +
    'subah subha savere sawere sakali shaam sham sandhyakali raat ratri dopahar dopaher dupari morning evening night afternoon ' +
    'yaad dilana dilao dila dilaana remind reminder please plz din baad nantar').split(' '));
  WEEKDAYS.forEach((w) => w.words.forEach((x) => DROP_WORDS.add(x)));
  MONTHS.forEach((m) => m.forEach((x) => DROP_WORDS.add(x)));
  const EDGE_WORDS = new Set('ke ki ka ko se aur ani phir fir on at by the to in of mein me tak hai hain and then uske la'.split(' '));

  function shortTitle(text) {
    const toks = String(text || '').split(/[\s,।.!?;:]+/).filter(Boolean);
    const normTok = (t) => normalize(t).trim();
    const kept = toks.filter((tok) => {
      const parts = normTok(tok).split(/\s+/).filter(Boolean);
      if (!parts.length) return false;
      return !parts.every((p) => DROP_WORDS.has(p) || /^\d+(:\d+)?$/.test(p));
    });
    const isEdge = (t) => EDGE_WORDS.has(normTok(t));
    while (kept.length && isEdge(kept[0])) kept.shift();
    while (kept.length && isEdge(kept[kept.length - 1])) kept.pop();
    return kept.join(' ');
  }

  // ---------------------------------------------------------------------------
  // Queries: "aaj kya hai", "kya baaki hai"... answered aloud, never saved.
  // Runs BEFORE reminder parsing.
  // ---------------------------------------------------------------------------

  const Q_RE = /\b(kya|kyaa|kaun|kaunsa|konsa|kon|kay|kaay|batao|bataao|bataiye|batayiye|bata|sunao|sunaiye|sanga|saanga|what|whats|which|tell|list|show)\b/;

  function detectQuery(text) {
    const n = normalize(text);
    const words = n.trim().split(/\s+/).filter(Boolean);
    if (!words.length || words.length > 8) return null;   // queries are short
    if (!Q_RE.test(n)) return null;                        // and contain a question word
    if (HALF_RE.test(n) || /\bpartial\b/.test(n)) return 'partial';
    if (/\b(kal|kall|udya|udyaa|tomorrow)\b/.test(n)) return 'tomorrow';
    if (/\b(aaj|aj|today)\b/.test(n)) return 'today';
    if (REST_RE.test(n) || /\b(pending|reh|rah|rahe|raha|rahila|rahile|bacha|bache|left|remaining)\b/.test(n)) return 'pending';
    if (/\b(sab|sabhi|saare|sare|saara|mere|meri|sagla|sagle|sagala|sagale|majhe|maze|all|my|everything|reminders?)\b/.test(n)) return 'all';
    return null;
  }

  // ---------------------------------------------------------------------------
  // Several reminders in one breath:
  //   "kal bijli ka bill bharna hai, aur agle mangalwar bank jaana hai,
  //    phir das tareekh ko school ki fees"  -> three reminders, three dates.
  // Split only where BOTH sides carry content, so "do hazar aur paanch sau" stays one.
  // ---------------------------------------------------------------------------

  const CONNECTOR = '(?:aur|ani|phir|fir|uske\\s+baad|us\\s+ke\\s+baad|iske\\s+baad|and|then|और|आणि|फिर|उसके\\s+बाद)';
  const SEP_SRC = '\\s*[,।;]?\\s+' + CONNECTOR + '\\s+|\\s*[,।;]\\s*';
  const NOT_VERBS = new Set(['paani', 'pani', 'apna', 'apne', 'apni', 'kitna', 'kitne', 'kitni', 'rani', 'kahani',
    'phone', 'line', 'fine', 'machine', 'zone', 'done', 'none']);
  const VERB_RE = /\b(hai|hain|aahe|ho|karo|kar|kara|lao|lo|le|jao|ja|bharo|bhar|diya|diye|kiya|kiye|bhara|jama|pay|paid|go|take|buy|call|meet|visit|get|bring|give|book|collect|submit|renew|ghya|ja)\b/;

  function hasVerb(n, raw) {
    if (VERB_RE.test(n)) return true;
    const infinitive = n.trim().split(/\s+/).some((w) => /^[a-z]{2,}(na|ni|ne|naa|ycha|ychi|yche)$/.test(w) && !NOT_VERBS.has(w));
    if (infinitive) return true;
    return /[ऀ-ॿ]+(ना|नी|ने|णे|यचं|यचा)(?=$|[\s,।])/.test(raw);
  }

  function signals(frag, today) {
    const n = normalize(frag);
    const date = Boolean(parseDate(n, today));
    const verb = hasVerb(n, frag);
    const cat = parseCategory(n) !== 'Other';
    return { date, verb, content: date || verb || cat };
  }

  function split(text, opts) {
    const s = String(text || '').trim();
    const today = resolveToday(opts);
    const re = new RegExp(SEP_SRC, 'gi');
    const pieces = [];
    const seps = [];
    let last = 0;
    let m;
    while ((m = re.exec(s))) {
      if (!m[0].length) { re.lastIndex++; continue; }
      pieces.push(s.slice(last, m.index));
      seps.push(m[0]);
      last = m.index + m[0].length;
    }
    pieces.push(s.slice(last));

    const frags = [];
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i].trim();
      if (!piece) continue;
      if (!frags.length) { frags.push(piece); continue; }
      const sep = seps[i - 1];
      const isConnector = /[^\s,।;]/.test(sep);
      const left = frags[frags.length - 1];
      const L = signals(left, today);
      const R = signals(piece, today);
      // "..., baaki agle hafte" refers back to the left side: never split it off.
      const refersBack = REST_RE.test(normalize(piece));
      const ok = !refersBack && (isConnector
        ? (L.content && R.content)
        : ((L.date || L.verb) && (R.date || R.verb)));
      if (ok) frags.push(piece);
      else frags[frags.length - 1] = left + sep + piece;
    }
    return frags.length ? frags : (s ? [s] : []);
  }

  function parseMany(text, opts) {
    const whole = parse(text, opts);
    if (whole.partial) return [whole];        // progress on one old item: never split
    const frags = split(text, opts);
    if (frags.length < 2) return [whole];
    return frags.map((f) => parse(f, opts));
  }

  // One entry point for the app and the server: a question, or reminders.
  function route(text, opts) {
    const intent = detectQuery(text);
    if (intent) return { kind: 'query', intent, items: [] };
    return { kind: 'reminders', items: parseMany(text, opts) };
  }

  // ---------------------------------------------------------------------------
  // Spoken yes / no for the confirmation step (Hindi, Marathi, English).
  // ---------------------------------------------------------------------------

  const DEV_EDGE = '(?:^|[\\s,.!?।])';
  const DEV_END = '(?=$|[\\s,.!?।])';
  function yesNo(text) {
    const n = normalize(text).trim();
    const raw = String(text || '');
    // \b does not work on Devanagari, so Devanagari forms are checked on the raw text.
    if (/\b(nahin|nahi|nai|nahee|nahii|naahi|nako|no|nope|galat|chuk|cancel)\b/.test(n) ||
        /(नहीं|नहि|नही|नाही|नको|गलत|चूक)/.test(raw)) return 'no';
    if (/\b(haan|han|haa|ha|haanji|hanji|ji|jee|sahi|theek|thik|ok|okay|yes|yeah|yep|bilkul|correct|right|save|rakh|rakho|rakhlo|ho|hoy|barobar|chalel)\b/.test(n) ||
        /(हाँ|हां|जी|सही|ठीक|बिल्कुल|रख|बरोबर)/.test(raw) ||
        new RegExp(DEV_EDGE + '(हो|होय)' + DEV_END).test(raw)) return 'yes';
    if (/^(na|naa|ना|मत|mat)$/.test(n)) return 'no'; // a bare "na" only: "theek hai na" is a yes
    return null;
  }

  // ---------------------------------------------------------------------------
  // Language: choosing it by voice, changing it, and noticing the other one.
  // ---------------------------------------------------------------------------

  function matchLanguage(text) {
    const toks = normalize(text).trim().split(/\s+/);
    for (const t of toks) {
      if (/^(hindi|hindee|hindhi)$/.test(t)) return 'hi';
      if (/^(marathi|marathee|marati|maraathi|marathi)$/.test(t)) return 'mr';
      if (/^(english|inglish|angrezi|angreji|ingraji|ingreji|engrezi)$/.test(t)) return 'en';
    }
    return null;
  }

  function isLanguageCommand(text) {
    const n = normalize(text);
    return /\b(bhasha|bhaasha|language|lang)\b/.test(n) && /\b(badlo|badla|badal|badliye|badla|change|switch)\b/.test(n);
  }

  const MARKERS = {
    mr: ['aahe', 'ahe', 'kara', 'karaycha', 'pahije', 'udya', 'parva', 'sakali', 'sandhyakali', 'nantar', 'ani'],
    hi: ['hai', 'hain', 'karna', 'karni', 'chahiye', 'kal', 'parso', 'subah', 'shaam', 'baad mein', 'aur']
  };

  // Counts DISTINCT marker words of each language, so one shared word never decides.
  function detectMarkers(text) {
    const n = normalize(text);
    const count = (list) => list.filter((w) => new RegExp('\\b' + w.replace(' ', '\\s+') + '\\b').test(n)).length;
    return { hi: count(MARKERS.hi), mr: count(MARKERS.mr) };
  }

  // Which language to offer, if the speech clearly belongs to the other one.
  function suggestLanguage(text, current) {
    const m = detectMarkers(text);
    if (current === 'hi' && m.mr >= 2) return 'mr';
    if (current === 'mr' && m.hi >= 2) return 'hi';
    return null;
  }

  // ---------------------------------------------------------------------------
  // Exported date helpers for the read-back layer.
  // ---------------------------------------------------------------------------

  function dateParts(dateIso, todayIsoStr) {
    const d = fromIso(dateIso);
    if (!d) return null;
    const t = fromIso(todayIsoStr) || resolveToday();
    return {
      day: d.getUTCDate(),
      month: d.getUTCMonth(),
      weekday: d.getUTCDay(),
      diff: Math.round((d - t) / 86400000)
    };
  }

  const api = {
    parse,
    parseMany,
    split,
    route,
    detectQuery,
    shortTitle,
    normalize,
    yesNo,
    matchLanguage,
    isLanguageCommand,
    detectMarkers,
    suggestLanguage,
    dateParts,
    todayIso,
    addDays: (isoStr, n) => iso(addDays(fromIso(isoStr), n)),
    addMonths: (isoStr, n) => iso(addMonths(fromIso(isoStr), n)),
    CATEGORY_ICONS,
    CATEGORIES: Object.keys(CATEGORY_ICONS),
    LANGUAGES: ['hi', 'mr', 'en']
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.YaadParser = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
