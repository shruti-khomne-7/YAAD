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
    30: ['tees', 'tis', 'tiis'],
    40: ['chalis', 'chaalis', 'chalees'],
    50: ['pachas', 'pachaas', 'pachaas', 'pannas'],
    70: ['sattar'],
    75: ['pachattar', 'pachhattar'],
    80: ['assi', 'aishi'],
    90: ['nabbe', 'navvad']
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
    'कितने': 'kitne', 'कितनी': 'kitni', 'कितना': 'kitna', 'किती': 'kiti', 'आहेत': 'aahet',
    'प्रतिशत': 'pratishat', 'टक्के': 'takke', 'परसेंट': 'percent', 'लिया': 'liya', 'ली': 'li', 'लिए': 'liye',
    'प्रगति': 'pragati', 'प्रगती': 'pragati', 'प्रोग्रेस': 'progress', 'तिहाई': 'tihai', 'चौथाई': 'chauthai',
    'डाल': 'daal', 'डालो': 'daalo', 'डाल्दो': 'daaldo', 'पे': 'pe', 'पर': 'par', 'आगे': 'aage', 'बढा': 'badha',
    'बढाओ': 'badhao', 'बढाइए': 'badhaiye', 'अभी': 'abhi', 'ढकल': 'dhakal', 'ढकला': 'dhakla', 'ढकलून': 'dhaklun',
    'पुढे': 'pudhe', 'वर': 'var', 'आता': 'aata', 'पोस्टपोन': 'postpone', 'करो': 'karo', 'दो': '2',
    'पहला': 'pehla', 'पहली': 'pehli', 'पहिला': 'pahila', 'दूसरा': 'doosra', 'दूसरी': 'dusri', 'दुसरा': 'dusara',
    'तीसरा': 'teesra', 'तीसरी': 'tisri', 'तिसरा': 'tisara',
    'आजचे': 'aajche', 'आजचा': 'aajcha', 'उद्याचे': 'udyache', 'सांग': 'sang', 'शिल्लक': 'shillak', 'सगळ्या': 'saglya',
    'उरलेली': 'urlele', 'गलत': 'galat', 'ग़लत': 'galat', 'चुकलं': 'chukla', 'चुकला': 'chukla', 'चुकली': 'chukli',
    'चुकले': 'chukle', 'नाम': 'naam', 'नाव': 'naav', 'समय': 'samay', 'वेळ': 'vel', 'वक्त': 'waqt', 'नहीं': 'nahi',
    'नही': 'nahi', 'कौनसा': 'kaunsa', 'कोणतं': 'konta', 'कोणते': 'konta',
    'हटा': 'hata', 'हटाओ': 'hatao', 'हटाइए': 'hataiye', 'झालं': 'zala', 'झाली': 'zali',
    'चालीस': '40', 'पचास': '50', 'पन्नास': '50', 'सत्तर': '70', 'पचहत्तर': '75', 'अस्सी': '80', 'ऐंशी': '80',
    'नब्बे': '90', 'नव्वद': '90', 'पंचवीस': '25', 'नंतर': 'nantar', 'त्यानंतर': 'tyanantar',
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

  // Category ids. Their names live in js/i18n.js; the UI marks them with a rose dot, not an emoji.
  const CATEGORY_LIST = ['Bill', 'Loan', 'Medicine', 'School fee', 'Appointment', 'Meeting', 'Other'];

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
  const DONE_RE = /\b(diya|diye|dia|diyaa|kiya|kiye|bhara|bhari|bhare|jama|paid|payed|chukaya|chukayi|chuka|done|completed|finished|did|bharla|bharle|bharli|dila|dile|dili|kela|kele|keli|zala|zale|zali|jhala|jhale|(?:ho)\s+(?:gaya|gayi|gaye)|(?:de|bhar|kar)\s+(?:di|diya|diye|dia))\b/;

  const PCT_RE = /\b(\d{1,3})\s*(?:pratishat|pratisat|percent|per\s+cent|takke|%)/;

  const FRACTIONS = [
    [/\b(?:one|1|ek)\s+(?:third|tihai|tihaai)\b|\btihai\b/, 33],
    [/\b(?:two|2|do)\s+(?:thirds?|tihai)\b/, 67],
    [/\b(?:one|1|a|ek)\s+(?:quarter|fourth|chauthai)\b|\bchauthai\b/, 25],
    [/\b(?:three|3|teen)\s+(?:quarters?|fourths?)\b|\bpaun\b/, 75]
  ];

  function parsePartial(n, date, amount) {
    const pm = PCT_RE.exec(n);
    let pct = pm && +pm[1] > 0 && +pm[1] <= 100 ? +pm[1] : null;
    if (!pct) { const f = FRACTIONS.find(([re]) => re.test(n)); if (f) pct = f[1]; }
    const half = HALF_RE.test(n);
    const some = SOME_RE.test(n);
    const rest = REST_RE.test(n);
    const done = DONE_RE.test(n);
    // "aadhi goli khani hai" is a plain reminder: half-words need a "done" verb,
    // or an explicit "baaki" (the rest), to count as progress on an old item.
    if (!rest && !((half || some || pct) && done)) return null;
    return {
      fraction: pct ? 'percent' : (half ? 'half' : (some ? 'some' : null)),
      percent: pct || (half ? 50 : null),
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
      lang: detectTaskLang(original, opts && opts.lang),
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

  // Keyword SETS, not phrases: word order does not matter. A query is a QUESTION
  // marker plus (optionally) a SCOPE marker; no scope means "today".
  // Matching runs on normalize()d text, so Devanagari and Latin spellings are equal.
  const COUNT_MARKERS = ['kitne', 'kitna', 'kitni', 'kiti', 'kitee', 'how many'];
  const STRONG_QUESTION = COUNT_MARKERS.concat(['kya', 'kyaa', 'kay', 'kaay', 'what', 'whats', 'which',
    'kaun', 'kaunsa', 'konsa', 'kon', 'konta']);
  // Weak markers ("bata", "sang") also appear in reminders ("kal doctor ko bata dena"),
  // so they only count when the sentence has no "to do" verb of its own.
  const WEAK_QUESTION = ['batao', 'bataao', 'bataiye', 'batayiye', 'bata', 'sang', 'sanga', 'saanga',
    'list', 'tell', 'show', 'sunao', 'sunaiye'];
  const SCOPE_MARKERS = [
    ['partial', ['aadha', 'aadhi', 'aadhe', 'adha', 'adhi', 'ardha', 'ardhi', 'ardhe', 'half', 'partial']],
    ['tomorrow', ['kal', 'kall', 'udya', 'udyaa', 'udhya', 'udyache', 'tomorrow']],
    ['today', ['aaj', 'aj', 'aajche', 'aaj che', 'aajcha', 'today']],
    ['pending', ['baaki', 'baki', 'baaqi', 'pending', 'remaining', 'uralele', 'urlele', 'urle', 'reh gaya', 'reh gaye',
      'rah gaya', 'reh', 'rahila', 'rahile', 'shillak', 'left', 'bacha', 'bache']],
    ['all', ['sab', 'sabhi', 'saare', 'sare', 'saara', 'sagle', 'saglya', 'sagla', 'sagala', 'sagale', 'all',
      'everything', 'mere', 'meri', 'majhe', 'maze', 'reminders']]
  ];
  const hasAny = (n, list) => list.some((w) => new RegExp('\\b' + w.replace(/ /g, '\\s+') + '\\b').test(n));
  const TODO_VERB = /\b[a-z]{2,}(?:na|ni|ne|ycha|ychi|yche)\b/;

  // -> { kind: 'count' | 'list', scope } or null
  function detectQueryFull(text) {
    const n = normalize(text);
    const words = n.trim().split(/\s+/).filter(Boolean);
    if (!words.length || words.length > 10) return null;              // questions are short
    const strong = hasAny(n, STRONG_QUESTION);
    const weak = hasAny(n, WEAK_QUESTION) && !TODO_VERB.test(n.replace(/\b(batana|sangna)\b/g, ''));
    if (!strong && !weak) return null;
    const hit = SCOPE_MARKERS.find(([, list]) => hasAny(n, list));
    return { kind: hasAny(n, COUNT_MARKERS) ? 'count' : 'list', scope: hit ? hit[0] : 'today' };
  }

  // Back-compatible: the scope of a question, or null.
  function detectQuery(text) {
    const q = detectQueryFull(text);
    return q ? q.scope : null;
  }

  // ---------------------------------------------------------------------------
  // Several reminders in one breath:
  //   "kal bijli ka bill bharna hai, aur agle mangalwar bank jaana hai,
  //    phir das tareekh ko school ki fees"  -> three reminders, three dates.
  // Split only where BOTH sides carry content, so "do hazar aur paanch sau" stays one.
  // ---------------------------------------------------------------------------

  const CONNECTOR = '(?:aur|ani|phir|fir|nantar|tyanantar|uske\\s+baad|us\\s+ke\\s+baad|iske\\s+baad|and|then|और|आणि|फिर|नंतर|त्यानंतर|उसके\\s+बाद)';
  const SEP_SRC = '\\s*[,।;]?\\s+' + CONNECTOR + '\\s+|\\s*[,।;]\\s*';
  const NOT_VERBS = new Set(['paani', 'pani', 'apna', 'apne', 'apni', 'kitna', 'kitne', 'kitni', 'rani', 'kahani',
    'phone', 'line', 'fine', 'machine', 'zone', 'done', 'none']);
  const VERB_RE = /\b(hai|hain|aahe|ho|karo|kar|kara|lao|lo|le|jao|ja|bharo|bhar|diya|diye|kiya|kiye|bhara|jama|pay|paid|go|take|buy|call|meet|visit|get|bring|give|book|collect|submit|renew|ghya|ja|complete|finish|send|pick|clean|study|write|read|fix|check|visit|attend)\b/;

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
    // "Tomorrow, call Rahul, pay the bill": "Tomorrow" alone is not a task. Glue any
    // fragment with a date but no content of its own onto the one after it.
    for (let i = 0; i < frags.length - 1; i++) {
      const sig = signals(frags[i], today);
      if (sig.date && !contentWords(frags[i]).length && !sig.verb) {
        frags[i + 1] = frags[i] + ', ' + frags[i + 1];
        frags.splice(i, 1);
        i--;
      }
    }
    return frags.length ? frags : (s ? [s] : []);
  }

  function parseMany(text, opts) {
    const whole = parse(text, opts);
    if (whole.partial) return [whole];        // progress on one old item: never split
    const frags = split(text, opts);
    if (frags.length < 2) return [whole];
    const out = frags.map((f) => parse(f, opts));
    return inheritDates(out);
  }

  // "Aaj bill bharna hai, phir bank jaana hai": "phir bank" belongs to "aaj".
  // The date was SPOKEN (earlier in this breath), not invented, and it is read back.
  // Never copied backwards.
  function inheritDates(items) {
    let spoken = null;
    items.forEach((r) => {
      if (r.date) spoken = r.date;
      else if (spoken) { r.date = spoken; r.dateRule = 'same-breath'; }
    });
    return items;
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
  // The language a task was SPOKEN in: 'mr', 'hi' or 'en'. The script decides first
  // (Devanagari -> Hindi or Marathi, Latin -> English), so one card never mixes
  // scripts; between Hindi and Marathi the marker words decide, then the UI language.
  function detectTaskLang(text, uiLang) {
    const letters = String(text || '').replace(/[\s\d०-९.,!?।:;"'“”()\-–—₹%]/g, '');
    if (!letters.length) return ['hi', 'mr', 'en'].includes(uiLang) ? uiLang : 'en';
    const dev = (letters.match(/[ऀ-ॿ]/g) || []).length;
    if (dev / letters.length <= 0.5) return 'en';
    const m = detectMarkers(text);
    if (m.mr > m.hi) return 'mr';
    if (m.hi > m.mr) return 'hi';
    return uiLang === 'mr' ? 'mr' : 'hi';
  }

  // With English chosen, two markers of Hindi or Marathi (or a sentence that is mostly
  // Devanagari) also offer a switch: otherwise the UI stays English while the person
  // speaks Marathi, which is exactly the bug this guards against.
  function suggestLanguage(text, current) {
    const m = detectMarkers(text);
    if (current === 'hi' && m.mr >= 2) return 'mr';
    if (current === 'mr' && m.hi >= 2) return 'hi';
    if (current === 'en') {
      if (m.mr >= 2 && m.mr >= m.hi) return 'mr';
      if (m.hi >= 2) return 'hi';
      const letters = String(text || '').replace(/[\s\d.,!?।]/g, '');
      const dev = (letters.match(/[ऀ-ॿ]/g) || []).length;
      if (letters.length >= 4 && dev / letters.length > 0.6) return m.mr > m.hi ? 'mr' : 'hi';
    }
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

  // A reply on the language screen. The mic is open WHILE the menu speaks, so it
  // may hear the menu itself ("हिंदी के लिए, कहिए हिंदी"). A real reply is short and
  // has none of the prompt's own words; anything else is treated as echo.
  const PROMPT_WORDS = new Set(['ke', 'liye', 'lie', 'kahiye', 'kahie', 'कहिए', 'कहिये', 'sathi', 'साठी', 'mhana', 'म्हणा',
    'for', 'say', 'मराठीसाठी', 'marathisathi']);
  const REPLY_FILLER = new Set(['mein', 'me', 'madhe', 'madhye', 'please', 'plz', 'mujhe', 'mala', 'hai', 'chahiye', 'pahije',
    'bolo', 'boliye', 'ji', 'haan', 'ok', 'okay', 'in', 'i', 'want', 'bhasha', 'language', 'mi', 'main']);
  function matchLanguageReply(text) {
    const toks = normalize(text).trim().split(/\s+/).filter(Boolean);
    if (!toks.length || toks.some((t) => PROMPT_WORDS.has(t))) return null;
    const core = toks.filter((t) => !REPLY_FILLER.has(t));
    if (core.length < 1 || core.length > 2) return null;
    const langs = core.map((t) => matchLanguage(t)).filter(Boolean);
    return langs.length === 1 ? langs[0] : null;
  }

  // ---------------------------------------------------------------------------
  // ONE BUTTON, MANY INTENTS. Every utterance is routed here first:
  //   language | count | list | partial | done | plan | add (default)
  // Only "add", "plan" and "partial" can ever lead to a save, and only after ✓.
  // ---------------------------------------------------------------------------

  const DONE_INTENT_RE = new RegExp('\\b(' + [
    'ho\\s+(?:gaya|gayi|gaye|gya|gyi)',
    'kar\\s+(?:liya|li|liye|diya|di|diye)',
    '(?:hata|hatao|hataiye)(?:\\s+(?:2|do|diya|di|dijiye|de))?',
    '(?:bhar|de|le|kha|chuka|jama\\s+kar)\\s+(?:diya|di|diye|liya|li|liye)',
    'jhaala|jhala|zaala|zala|zali|zale|jhale|zhala',
    'done|finished|completed|paid'
  ].join('|') + ')\\b');

  // ---------------------------------------------------------------------------
  // POSTPONE: move an existing item, by voice.
  //   "kal pe daal do", "aage badha do", "udya var dhakal", "push it to next week",
  //   "abhi nahi, kal", "not today", "do din baad"
  // ---------------------------------------------------------------------------

  // Always a postpone, wherever they appear.
  const POSTPONE_STRONG = new RegExp('\\b(' + [
    'postpone', 'postponed', 'reschedule', 'move', 'push', 'shift', 'instead', 'delay',
    '(?:pe|par|pr)\\s+(?:daal|dal|daalo|dalo|daaldo)',
    '(?:daal|dal)\\s+(?:2|do|dena|diya|dijiye|de|dalo)',
    'aage\\s+(?:badha|badhao|badhaa|badhaiye|badhado|kar|karo|khiska)',
    'dhakal', 'dhakla', 'dhakala', 'dhaklun',
    'pudhe\\s+(?:kar|kara|ne|nya|dhakal)',
    'not\\s+today', 'abhi\\s+(?:nahi|nahin)', 'aaj\\s+(?:nahi|nahin)', 'aata\\s+nako', 'aaj\\s+nako'
  ].join('|') + ')\\b');
  // "kal kar do", "udya kar": a postpone only when no NEW content is named
  // ("kal doctor ko call kar do" is a new reminder).
  const POSTPONE_WEAK = /\b(kar\s+(?:2|do|dena|dijiye|de)|kar|kara|karo|karna)\b/;
  const NEGATED_DAY = /\b(not\s+today|abhi\s+(?:nahi|nahin)|aaj\s+(?:nahi|nahin)|aata\s+nako|aaj\s+nako)\b/g;
  const POSTPONE_WORDS = new Set(('daal dal daalo dalo daaldo pe par pr aage badha badhao badhaa badhaiye badhado khiska ' +
    'dhakal dhakla dhakala dhaklun pudhe var postpone postponed reschedule move push shift instead delay it this ' +
    'not abhi aata nako nahi nahin kar kara karo karna dena dijiye de do din baad').split(' '));

  // The date the speaker asked for ("abhi nahi, kal" -> kal; "not today" -> none).
  const EN_NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, a: 1 };
  // "postpone by two days", "2 din aage", "don divas pudhe": a shift from the item's CURRENT date
  const SHIFT_RE = /\b(?:by\s+)?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|a)\s+(?:days?|din|divas)\s+(?:aage|pudhe|later)?\b/;

  function postponeInfo(text, opts) {
    const today = resolveToday(opts);
    let n = normalize(text).replace(NEGATED_DAY, ' ');
    let shiftDays = null;
    const sm = /\bby\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|a)\s+days?\b/.exec(n) ||
      /\b(\d{1,2})\s+(?:din|divas)\s+(?:aage|pudhe)\b/.exec(n);
    if (sm) { shiftDays = /^\d+$/.test(sm[1]) ? +sm[1] : EN_NUM[sm[1]]; n = n.replace(sm[0], ' '); }
    const d = parseDate(n, today);
    const words = contentWords(text).filter((w) => !POSTPONE_WORDS.has(w));
    return { newDate: d ? iso(d.date) : null, shiftDays, words };
  }

  // New due date: the named date wins, else +1 day from the item's CURRENT due date
  // (or from today if it had none).
  function postponeDate(item, newDate, todayStr, shiftDays) {
    if (newDate) return newDate;
    const base = (item && item.date) || todayStr || iso(resolveToday());
    return iso(addDays(fromIso(base), shiftDays || 1));
  }

  // Which item: by its words; nothing named -> the open item due soonest.
  function pickForPostpone(text, items) {
    const open = (items || []).filter((i) => i.status !== 'done');
    if (!open.length) return { status: 'none', candidates: [] };
    const words = contentWords(text).filter((w) => !POSTPONE_WORDS.has(w));
    if (!words.length) {
      const key = (i) => (i.date || '9999-99-99') + 'T' + (i.time || '99:99');
      const soonest = open.slice().sort((a, b) => key(a).localeCompare(key(b)))[0];
      return { status: 'one', item: soonest, candidates: [soonest], bySoonest: true };
    }
    return pickItem(words.join(' '), open);
  }

  // "bijli ka bill kal kar do" routes as a CANDIDATE: it is a postpone only if its
  // words name an existing open item. Called with the saved items (the app has them).
  // Returns a postpone route, or the original route unchanged.
  function confirmPostpone(routed, items) {
    const c = routed && routed.postponeCandidate;
    if (!c || !c.words.length) return routed;
    const m = matchItems(c.words.join(' '), items);
    if (!m.length || m[0].score < 1) return routed;
    return { kind: 'postpone', items: [], newDate: c.newDate, words: c.words, matchText: c.words.join(' ') };
  }

  const PROGRESS_RE = /\b(?:(?:change|set|update|make)\s+(?:the\s+|my\s+)?(?:progress|pragati)(?:\s+of\s+[a-zऀ-ॿ ]+?)?\s+(?:to\s+)?|(?:progress|pragati)\s+(?:to\s+|ko\s+)?)(\d{1,3})\s*(?:%|percent|pratishat|takke)?/;

  // -> { percent, words } or null
  function progressInfo(text) {
    const n = normalize(text);
    const m = PROGRESS_RE.exec(n);
    if (!m || +m[1] > 100) return null;
    const words = contentWords(text).filter((w) => !POSTPONE_WORDS.has(w) && !/^(pragati|progress)$/.test(w));
    return { percent: +m[1], words };
  }

  function route(text, opts) {
    if (isLanguageCommand(text)) return { kind: 'language', items: [] };
    const n = normalize(text);
    const q = detectQueryFull(text);
    if (q) return { kind: q.kind, scope: q.scope, intent: q.scope, items: [] };
    const prog = progressInfo(text);
    if (prog) return { kind: 'progress', items: [], percent: prog.percent, words: prog.words, matchText: text };
    if (POSTPONE_STRONG.test(n)) {
      const p = postponeInfo(text, opts);
      return { kind: 'postpone', items: [], newDate: p.newDate, shiftDays: p.shiftDays, words: p.words, matchText: text };
    }
    const whole = parse(text, opts);
    if (whole.partial) return { kind: 'partial', items: [whole] };
    if (DONE_INTENT_RE.test(n)) return { kind: 'done', items: [], words: contentWords(text) };
    if (whole.date) {
      const p = postponeInfo(text, opts);
      const short = n.trim().split(/\s+/).length <= 5;
      // "kal kar do", "do din baad", "agle hafte": a date and nothing new -> postpone
      if (!p.words.length && (POSTPONE_WEAK.test(n) || short)) {
        return { kind: 'postpone', items: [], newDate: p.newDate, words: [], matchText: text };
      }
      // "bijli ka bill kal kar do": a postpone only if those words name an existing item;
      // the app (which holds the list) decides.
      if (POSTPONE_WEAK.test(n)) {
        const items = parseMany(text, opts);
        return { kind: items.length > 1 ? 'plan' : 'add', items, postponeCandidate: { newDate: p.newDate, words: p.words } };
      }
    }
    const items = parseMany(text, opts);
    return { kind: items.length > 1 ? 'plan' : 'add', items };
  }

  // ---------------------------------------------------------------------------
  // Finding an existing item by its words: "bijli ka bill ho gaya".
  // ---------------------------------------------------------------------------

  const MATCH_STOP = new Set(('ka ki ke ko se ne hai hain ho gaya gayi gaye gya gyi kar liya li liye diya di diye ' +
    'hata hatao hataiye dijiye 2 de do bhar bhara bhari bhare le lo kha chuka chukaya jama mera meri mere wala wali vala ' +
    'aur ani and the a to is was done paid finished completed zala zale zali jhala jhaala zaala jhale zhala aahe cha chi che ' +
    'la tak wo vo woh yeh ye aadha aadhi adha adhi half thoda thodi baaki baki pratishat percent takke rest kaam ' +
    'i ive ve ll my of an it this that have has will finish finished complete completed did rest progress change set ' +
    'update move postpone by days day third quarter one two three').split(' '));

  function contentWords(text) {
    return normalize(shortTitle(text)).trim().split(/\s+/)
      .filter((w) => w && !MATCH_STOP.has(w) && !DROP_WORDS.has(w) && !/^\d/.test(w));
  }

  // A rough consonant skeleton that is the same in both scripts, so a word typed
  // in Roman finds the same word saved in Devanagari: बैंक ~ bank ~ "bnk".
  const DEV_SKELETON = {
    'क': 'k', 'ख': 'k', 'ग': 'g', 'घ': 'g', 'ङ': 'n', 'च': 'c', 'छ': 'c', 'ज': 'j', 'झ': 'j', 'ञ': 'n',
    'ट': 't', 'ठ': 't', 'ड': 'd', 'ढ': 'd', 'ण': 'n', 'त': 't', 'थ': 't', 'द': 'd', 'ध': 'd', 'न': 'n',
    'प': 'p', 'फ': 'p', 'ब': 'b', 'भ': 'b', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'l', 'व': 'v',
    'श': 's', 'ष': 's', 'स': 's', 'ं': 'n'
  };
  function skeleton(w) {
    let s;
    if (/[ऀ-ॿ]/.test(w)) s = Array.from(w).map((c) => DEV_SKELETON[c] || '').join('');
    else s = w.toLowerCase().replace(/[aeiouh]/g, '').replace(/w/g, 'v').replace(/z/g, 'j').replace(/q/g, 'k').replace(/f/g, 'p');
    return s.replace(/(.)\1+/g, '$1');
  }

  function sameWord(a, b) {
    if (a === b) return true;
    if (a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4)) return true; // dawai ~ dawa
    const sa = skeleton(a);
    return sa.length >= 2 && sa === skeleton(b);                                       // bank ~ बैंक
  }

  function matchItems(text, items) {
    const W = contentWords(text);
    const cat = parseCategory(normalize(text));
    return (items || []).filter((i) => i.status !== 'done').map((item) => {
      const iw = Array.from(new Set(contentWords(item.short || item.title || item.text || '')));
      let score = iw.filter((w) => W.some((u) => sameWord(u, w))).length;
      if (cat !== 'Other' && item.category === cat) score += 0.5;
      return { item, score };
    }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  }

  // -> { status: 'one' | 'many' | 'none' | 'nowords', item?, candidates }
  function pickItem(text, items) {
    if (!contentWords(text).length && parseCategory(normalize(text)) === 'Other') return { status: 'nowords', candidates: [] };
    const m = matchItems(text, items);
    if (!m.length) return { status: 'none', candidates: [] };
    const tied = m.filter((x) => x.score === m[0].score);
    if (tied.length === 1) return { status: 'one', item: tied[0].item, candidates: [tied[0].item] };
    return { status: 'many', candidates: tied.slice(0, 3).map((x) => x.item) };
  }

  // "ek" / "pehla" / "doosra" / "2" -> 0-based index, for "which one?"
  function pickOrdinal(text) {
    const n = normalize(text);
    if (/\b(1|pehla|pahla|pehle|pahila|pehli|first|one)\b/.test(n)) return 0;
    if (/\b(2|doosra|dusra|dusre|doosre|dusri|dusara|second|two)\b/.test(n)) return 1;
    if (/\b(3|teesra|tisra|tisre|tisara|third|three)\b/.test(n)) return 2;
    return null;
  }

  // ---------------------------------------------------------------------------
  // Devanagari numerals for the Hindi and Marathi UI: "10 दिसंबर" -> "१० दिसंबर".
  // ---------------------------------------------------------------------------
  const DEV_DIGITS = '०१२३४५६७८९';
  function toDevanagariDigits(s) {
    return String(s).replace(/[0-9]/g, (d) => DEV_DIGITS[+d]);
  }

  // ---------------------------------------------------------------------------
  // Voice corrections while the confirm card is open:
  //   "naam galat hai, paani ka bill"     -> title
  //   "tareekh galat hai, parso"          -> date
  //   "das tareekh nahi, barah tareekh"   -> date
  //   "samay galat hai, shaam chhe baje"  -> time
  //   "doosra galat hai" / "dusra chukla" -> target item 2 (then correct it)
  // -> { target: index|null, field: 'title'|'date'|'time'|'category'|null, value } or null
  // ---------------------------------------------------------------------------

  const WRONG_RE = /^(galat|galath|chukla|chukli|chukle|chuklay|chukala|chuk|wrong|incorrect|badlo|badla|badal|badliye)$/;
  const NOT_RE = /^(nahi|nahin|naahi|not|nako|na)$/;
  const FIELD_WORDS = {
    title: ['naam', 'naav', 'nav', 'name', 'title', 'kaam'],
    date: ['tareekh', 'tarikh', 'taarikh', 'tarkh', 'tarkhela', 'date', 'din', 'divas', 'day'],
    time: ['samay', 'time', 'vel', 'waqt', 'vakt', 'baje', 'vajta'],
    category: ['category', 'prakar', 'kism', 'type']
  };
  const CORRECTION_FILLER = /^(hai|hain|aahe|ahe|is|ki|ke|ka|ko|to|it|should|be|chahiye|pahije)$/;

  function fieldOf(words) {
    for (const [field, list] of Object.entries(FIELD_WORDS)) {
      if (words.some((w) => list.includes(w))) return field;
    }
    return null;
  }

  function correctionValue(field, raw, today) {
    if (!raw) return null;
    const n = normalize(raw);
    if (field === 'title') return raw;
    if (field === 'date') {
      const d = parseDate(n, today) || parseDate(normalize(raw + ' tareekh'), today);
      return d ? iso(d.date) : null;
    }
    if (field === 'time') return parseTime(n) || parseTime(normalize(raw + ' baje'));
    if (field === 'category') { const c = parseCategory(n); return c === 'Other' ? null : c; }
    return null;
  }

  function parseCorrection(text, opts) {
    const today = resolveToday(opts);
    const toks = String(text || '').split(/\s+/).filter(Boolean);
    const norm = toks.map((t) => normalize(t).trim().split(/\s+/)[0] || '');
    const clean = (arr) => arr.join(' ').replace(/^[\s,।.:;-]+|[\s,।.!?;]+$/g, '');

    // A: "<prefix> galat hai, <new value>"
    const w = norm.findIndex((x) => WRONG_RE.test(x));
    if (w >= 0) {
      const prefix = toks.slice(0, w);
      const prefixN = norm.slice(0, w);
      let r = w + 1;
      while (r < toks.length && CORRECTION_FILLER.test(norm[r])) r++;
      const rest = clean(toks.slice(r));
      const ordinal = prefix.length ? pickOrdinal(prefix.join(' ')) : null;
      let field = fieldOf(prefixN);
      if (!field && rest) {
        const n = normalize(rest);
        field = parseDate(n, today) ? 'date' : parseTime(n) ? 'time' : 'title';
      }
      if (!field && ordinal === null) return null;  // a bare "galat hai" is just a "no"
      return { target: ordinal, field, value: field ? correctionValue(field, rest, today) : null, raw: rest };
    }

    // B: "das tareekh nahi, barah tareekh" / "aath baje nahi, nau baje"
    const k = norm.findIndex((x) => NOT_RE.test(x));
    if (k > 0 && k < toks.length - 1) {
      const left = normalize(toks.slice(0, k).join(' '));
      const rightRaw = clean(toks.slice(k + 1));
      const right = normalize(rightRaw);
      const ld = parseDate(left, today);
      const rd = parseDate(right, today);
      if (ld && rd) return { target: null, field: 'date', value: iso(rd.date), raw: rightRaw };
      if (parseTime(left) && parseTime(right)) return { target: null, field: 'time', value: parseTime(right), raw: rightRaw };
    }
    return null;
  }

  // Apply a correction to one reminder; returns a NEW object.
  function applyCorrection(item, corr) {
    const out = Object.assign({}, item);
    if (corr.field === 'title' && corr.value) {
      out.text = corr.value;
      out.title = corr.value;
      out.short = shortTitle(corr.value) || corr.value;
    } else if (corr.field === 'date' && corr.value) {
      out.date = corr.value;
      out.dateRule = 'corrected';
    } else if (corr.field === 'time' && corr.value) {
      out.time = corr.value;
    } else if (corr.field === 'category' && corr.value) {
      out.category = corr.value;
    }
    return out;
  }

  // Did this transcript parse into anything worth acting on? Used to choose
  // between the recogniser's alternatives.
  function isUseful(text, opts) {
    const r = route(text, opts);
    if (r.kind !== 'add') return true;
    return r.items.some((i) => i.date || i.time || i.amount || i.repeat || i.category !== 'Other' ||
      hasVerb(normalize(i.text), i.text));
  }

  const api = {
    parse,
    parseMany,
    inheritDates,
    detectQueryFull,
    postponeInfo,
    progressInfo,
    confirmPostpone,
    postponeDate,
    pickForPostpone,
    parseCorrection,
    applyCorrection,
    isUseful,
    split,
    route,
    detectQuery,
    shortTitle,
    contentWords,
    sameWord,
    matchItems,
    pickItem,
    pickOrdinal,
    toDevanagariDigits,
    normalize,
    yesNo,
    matchLanguage,
    matchLanguageReply,
    isLanguageCommand,
    detectMarkers,
    suggestLanguage,
    detectTaskLang,
    dateParts,
    todayIso,
    addDays: (isoStr, n) => iso(addDays(fromIso(isoStr), n)),
    addMonths: (isoStr, n) => iso(addMonths(fromIso(isoStr), n)),
    CATEGORIES: CATEGORY_LIST,
    LANGUAGES: ['hi', 'mr', 'en']
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.YaadParser = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
