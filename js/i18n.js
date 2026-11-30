/*
 * Yaad translation layer: every word the app shows or says, in Hindi, Marathi
 * and English. No other file holds user-facing text.
 *
 * Placeholders in {braces} are filled by js/readback.js.
 * test/i18n.test.js checks that all three languages have exactly the same keys.
 */
(function (root) {
  'use strict';

  const strings = {
    // ======================================================================= Hindi
    hi: {
      langName: 'हिंदी',
      speechLang: 'hi-IN',
      menuPrompt: 'हिंदी के लिए, कहिए हिंदी',
      langChosen: 'ठीक है, हिंदी में बात करेंगे.',
      langNames: { hi: 'हिंदी', mr: 'मराठी', en: 'इंग्लिश' },
      askSwitch: 'क्या आप {lang} बोलना चाहते हैं?',

      ui: {
        micIdle: 'दबाइए और बोलिए',
        micListening: 'सुन रहे हैं…',
        micThinking: 'समझ रहे हैं…',
        micSpeaking: 'बोल रहे हैं…',
        micConfirm: '✓ या ✗',
        greeting: 'बड़ा पीला बटन दबाइए और बोलिए.',
        speakNow: 'बोलिए…',
        examplesTitle: 'ऐसे बोलिए',
        listTitle: 'आपके काम',
        empty: 'अभी कुछ नहीं. ऊपर बटन दबाकर बोलिए.',
        doneSection: 'हो चुके',
        typePlaceholder: 'या यहाँ लिखिए',
        statusRules: 'सिर्फ़ नियम · rules only (AI key not set)',
        statusAi: 'नियम + AI',
        statusOffline: 'ऑफ़लाइन · ब्राउज़र में नियम',
        warnNoMic: 'इस ब्राउज़र में आवाज़ से लिखना नहीं चलता — नीचे टाइप करें. (Chrome या Edge चाहिए.)',
        warnNoTts: 'इस ब्राउज़र में बोलकर सुनाना नहीं चलता.',
        warnNoStorage: 'स्टोरेज बंद है: पेज बंद होने पर काम मिट जाएँगे.',
        warnNoVoice: 'इस फ़ोन पर हिंदी आवाज़ नहीं मिली.',
        fieldDate: 'तारीख',
        fieldTime: 'समय',
        fieldRepeat: 'दोहराना',
        fieldAmount: 'रकम',
        fieldUpdate: 'काम',
        fieldRestDue: 'बाकी कब',
        noDateSaid: 'तारीख नहीं बताई',
        sameDate: 'तारीख वही',
        youSaid: 'आपने कहा',
        source: 'स्रोत',
        confirmQuestion: 'सही है?'
      },

      aria: {
        mic: 'माइक: दबाइए और बोलिए',
        yes: 'हाँ, सही है',
        no: 'नहीं, गलत है',
        replay: 'फिर से सुनिए',
        listen: 'सुनिए',
        done: 'हो गया',
        del: 'हटाइए',
        delArmed: 'हटाने के लिए फिर दबाइए',
        language: 'भाषा बदलिए',
        today: 'आज क्या है, सुनिए',
        send: 'भेजिए',
        typeLabel: 'काम लिखिए'
      },

      examples: [
        'das tareekh ko bijli ka bill, do hazar rupaye',
        'har subah aath baje sugar ki goli',
        'kal bijli ka bill bharna hai, aur agle mangalwar bank jaana hai',
        'aadha bhar diya, baaki agle hafte'
      ],

      say: {
        confirmAsk: 'सही है? हाँ या नहीं बोलिए.',
        sayYesNo: 'हाँ या नहीं बोलिए.',
        notUnderstood: 'समझ नहीं आया. हाँ या नहीं बोलिए.',
        buttonsHint: 'हरा ✓ मतलब हाँ. लाल ✗ मतलब नहीं.',
        saved: ['याद रख लिया.', 'दोनों याद रख लिए.', 'तीनों याद रख लिए.', 'चारों याद रख लिए.', 'पाँचों याद रख लिए.'],
        savedMany: 'सब {n} याद रख लिए.',
        retry: 'ठीक है, फिर से बोलिए.',
        nothingHeard: 'कुछ सुनाई नहीं दिया. बटन दबाकर फिर बोलिए.',
        micDenied: 'माइक की इजाज़त दीजिए, या नीचे लिखिए.',
        needInternet: 'आवाज़ पहचानने के लिए इंटरनेट चाहिए. नीचे लिखिए.',
        noMicBrowser: 'इस ब्राउज़र में माइक नहीं चलता. नीचे लिखिए.',
        deleted: 'हटा दिया.',
        tapAgainDelete: 'हटाने के लिए फिर से दबाइए.',
        doneWell: 'शाबाश! हो गया.',
        doneNext: 'शाबाश! अगली बार {date}.',
        keepLang: 'ठीक है, {lang} में ही बात करेंगे.'
      },

      readback: {
        noDate: 'तारीख नहीं बताई.',
        noDateShort: 'तारीख नहीं',
        rupees: '{n} रुपये',
        repeat: { daily: 'रोज़', weekly: 'हर हफ्ते', monthly: 'हर महीने' }
      },

      time: {
        periods: { morning: 'सुबह', afternoon: 'दोपहर', evening: 'शाम', night: 'रात' },
        onHour: '{p} {h} बजे',
        half: '{p} साढ़े {h} बजे',
        quarter: '{p} सवा {h} बजे',
        threeQuarter: '{p} पौने {h1} बजे',
        other: '{p} {h} बजकर {m} मिनट'
      },

      date: {
        months: ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'],
        days: ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'],
        today: 'आज',
        tomorrow: 'कल',
        dayAfter: 'परसों',
        overdue: 'बीत गया',
        long: '{rel}{d} {month}, {day}',
        short: '{day}, {d} {month}'
      },

      categories: {
        'Bill': 'बिल', 'Loan': 'किस्त', 'Medicine': 'दवाई', 'School fee': 'स्कूल फीस',
        'Appointment': 'डॉक्टर', 'Meeting': 'बैठक', 'Other': 'काम'
      },

      partial: {
        prev: 'पिछला काम: {cat}. {title}.',
        amountDone: '{n} रुपये हो गए.',
        amountLeft: '{n} रुपये बाकी.',
        half: 'आधा हो गया.',
        some: 'थोड़ा हो गया.',
        restOn: 'बाकी {date} को.',
        sameDate: 'तारीख वही रहेगी.',
        badgeAmount: '{done} दिए · {left} बाकी',
        badge: 'थोड़ा हुआ, बाकी है'
      },

      count: {
        nums: ['एक', 'दो', 'तीन', 'चार', 'पाँच'],
        one: 'चीज़',
        many: 'चीज़ें',
        phrase: '{num} {thing}'
      },

      query: {
        more: 'और {n} और हैं.',
        overdue: '{count} की तारीख बीत गई है.',
        today: { one: 'आज {count} है', many: 'आज {count} हैं', empty: 'आज कुछ नहीं है.' },
        tomorrow: { one: 'कल {count} है', many: 'कल {count} हैं', empty: 'कल कुछ नहीं है.' },
        pending: { one: '{count} बाकी है', many: '{count} बाकी हैं', empty: 'कुछ बाकी नहीं है.' },
        partial: { one: '{count} आधी हुई है', many: '{count} आधी हुई हैं', empty: 'कोई चीज़ आधी नहीं है.' },
        all: { one: 'कुल {count} है', many: 'कुल {count} हैं', empty: 'अभी कोई रिमाइंडर नहीं है.' }
      }
    },

    // ======================================================================= Marathi
    mr: {
      langName: 'मराठी',
      speechLang: 'mr-IN',
      menuPrompt: 'मराठीसाठी, म्हणा मराठी',
      langChosen: 'ठीक आहे, मराठीत बोलूया.',
      langNames: { hi: 'हिंदी', mr: 'मराठी', en: 'इंग्रजी' },
      askSwitch: 'तुम्हाला {lang} बोलायचं आहे का?',

      ui: {
        micIdle: 'दाबा आणि बोला',
        micListening: 'ऐकतोय…',
        micThinking: 'समजून घेतोय…',
        micSpeaking: 'बोलतोय…',
        micConfirm: '✓ किंवा ✗',
        greeting: 'मोठं पिवळं बटण दाबा आणि बोला.',
        speakNow: 'बोला…',
        examplesTitle: 'असं बोला',
        listTitle: 'तुमची कामं',
        empty: 'अजून काही नाही. वरचं बटण दाबून बोला.',
        doneSection: 'झालेली कामं',
        typePlaceholder: 'किंवा इथे लिहा',
        statusRules: 'फक्त नियम · rules only (AI key not set)',
        statusAi: 'नियम + AI',
        statusOffline: 'ऑफलाइन · ब्राउझरमध्ये नियम',
        warnNoMic: 'या ब्राउझरमध्ये आवाजाने लिहिता येत नाही — खाली टाइप करा. (Chrome किंवा Edge लागेल.)',
        warnNoTts: 'या ब्राउझरमध्ये बोलून ऐकवता येत नाही.',
        warnNoStorage: 'स्टोरेज बंद आहे: पान बंद केल्यावर कामं जातील.',
        warnNoVoice: 'या फोनवर मराठी आवाज नाही; हिंदी आवाज वापरतोय.',
        fieldDate: 'तारीख',
        fieldTime: 'वेळ',
        fieldRepeat: 'पुन्हा',
        fieldAmount: 'रक्कम',
        fieldUpdate: 'काम',
        fieldRestDue: 'उरलेलं कधी',
        noDateSaid: 'तारीख सांगितली नाही',
        sameDate: 'तारीख तीच',
        youSaid: 'तुम्ही म्हणालात',
        source: 'स्रोत',
        confirmQuestion: 'बरोबर आहे?'
      },

      aria: {
        mic: 'माइक: दाबा आणि बोला',
        yes: 'हो, बरोबर आहे',
        no: 'नाही, चूक आहे',
        replay: 'पुन्हा ऐका',
        listen: 'ऐका',
        done: 'झालं',
        del: 'काढा',
        delArmed: 'काढण्यासाठी पुन्हा दाबा',
        language: 'भाषा बदला',
        today: 'आज काय आहे, ऐका',
        send: 'पाठवा',
        typeLabel: 'काम लिहा'
      },

      examples: [
        'daha tarkhela light bill, don hajar rupaye',
        'roj sakali aath vajta sugarchi goli',
        'udya light bill bharaycha aahe, ani pudhchya mangalwari bank',
        'ardha bharla, baaki pudhchya athavdyat'
      ],

      say: {
        confirmAsk: 'बरोबर आहे? हो किंवा नाही म्हणा.',
        sayYesNo: 'हो किंवा नाही म्हणा.',
        notUnderstood: 'समजलं नाही. हो किंवा नाही म्हणा.',
        buttonsHint: 'हिरवं ✓ म्हणजे हो. लाल ✗ म्हणजे नाही.',
        saved: ['लक्षात ठेवलं.', 'दोन्ही लक्षात ठेवले.', 'तिन्ही लक्षात ठेवले.', 'चारही लक्षात ठेवले.', 'पाचही लक्षात ठेवले.'],
        savedMany: 'सगळे {n} लक्षात ठेवले.',
        retry: 'ठीक आहे, पुन्हा सांगा.',
        nothingHeard: 'काही ऐकू आलं नाही. बटण दाबून पुन्हा बोला.',
        micDenied: 'माइकची परवानगी द्या, किंवा खाली लिहा.',
        needInternet: 'आवाज ओळखायला इंटरनेट लागतं. खाली लिहा.',
        noMicBrowser: 'या ब्राउझरमध्ये माइक चालत नाही. खाली लिहा.',
        deleted: 'काढून टाकलं.',
        tapAgainDelete: 'काढण्यासाठी पुन्हा दाबा.',
        doneWell: 'छान! झालं.',
        doneNext: 'छान! पुढच्या वेळी {date}.',
        keepLang: 'ठीक आहे, {lang}मध्येच बोलूया.'
      },

      readback: {
        noDate: 'तारीख सांगितली नाही.',
        noDateShort: 'तारीख नाही',
        rupees: '{n} रुपये',
        repeat: { daily: 'रोज', weekly: 'दर आठवड्याला', monthly: 'दर महिन्याला' }
      },

      time: {
        periods: { morning: 'सकाळी', afternoon: 'दुपारी', evening: 'संध्याकाळी', night: 'रात्री' },
        onHour: '{p} {h} वाजता',
        half: '{p} साडे {h} वाजता',
        quarter: '{p} सव्वा {h} वाजता',
        threeQuarter: '{p} पावणे {h1} वाजता',
        other: '{p} {h} वाजून {m} मिनिटांनी'
      },

      date: {
        months: ['जानेवारी', 'फेब्रुवारी', 'मार्च', 'एप्रिल', 'मे', 'जून', 'जुलै', 'ऑगस्ट', 'सप्टेंबर', 'ऑक्टोबर', 'नोव्हेंबर', 'डिसेंबर'],
        days: ['रविवार', 'सोमवार', 'मंगळवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'],
        today: 'आज',
        tomorrow: 'उद्या',
        dayAfter: 'परवा',
        overdue: 'तारीख गेली',
        long: '{rel}{d} {month}, {day}',
        short: '{day}, {d} {month}'
      },

      categories: {
        'Bill': 'बिल', 'Loan': 'हप्ता', 'Medicine': 'औषध', 'School fee': 'शाळेची फी',
        'Appointment': 'डॉक्टर', 'Meeting': 'बैठक', 'Other': 'काम'
      },

      partial: {
        prev: 'मागचं काम: {cat}. {title}.',
        amountDone: '{n} रुपये भरले.',
        amountLeft: '{n} रुपये उरले.',
        half: 'अर्धं झालं.',
        some: 'थोडं झालं.',
        restOn: 'उरलेलं {date} ला.',
        sameDate: 'तारीख तीच राहील.',
        badgeAmount: '{done} भरले · {left} उरले',
        badge: 'थोडं झालं, बाकी आहे'
      },

      count: {
        nums: ['एक', 'दोन', 'तीन', 'चार', 'पाच'],
        one: 'गोष्ट',
        many: 'गोष्टी',
        phrase: '{num} {thing}'
      },

      query: {
        more: 'आणि अजून {n}.',
        overdue: '{count} ची तारीख गेली आहे.',
        today: { one: 'आज {count} आहे', many: 'आज {count} आहेत', empty: 'आज काही नाही.' },
        tomorrow: { one: 'उद्या {count} आहे', many: 'उद्या {count} आहेत', empty: 'उद्या काही नाही.' },
        pending: { one: '{count} बाकी आहे', many: '{count} बाकी आहेत', empty: 'काही बाकी नाही.' },
        partial: { one: '{count} अर्धी झाली आहे', many: '{count} अर्ध्या झाल्या आहेत', empty: 'काहीही अर्धं झालेलं नाही.' },
        all: { one: 'एकूण {count} आहे', many: 'एकूण {count} आहेत', empty: 'अजून कोणतीही आठवण नाही.' }
      }
    },

    // ======================================================================= English
    en: {
      langName: 'English',
      speechLang: 'en-IN',
      menuPrompt: 'For English, say English',
      langChosen: 'Okay, we will talk in English.',
      langNames: { hi: 'Hindi', mr: 'Marathi', en: 'English' },
      askSwitch: 'Do you want to speak {lang}?',

      ui: {
        micIdle: 'Tap and speak',
        micListening: 'Listening…',
        micThinking: 'Understanding…',
        micSpeaking: 'Speaking…',
        micConfirm: '✓ or ✗',
        greeting: 'Tap the big yellow button and speak.',
        speakNow: 'Speak now…',
        examplesTitle: 'Try saying',
        listTitle: 'Your reminders',
        empty: 'Nothing yet. Tap the button above and speak.',
        doneSection: 'Done',
        typePlaceholder: 'or type here',
        statusRules: 'rules only (AI key not set)',
        statusAi: 'rules first · AI fallback on',
        statusOffline: 'offline · rules in browser',
        warnNoMic: 'Voice input does not work in this browser — please type below. (Use Chrome or Edge.)',
        warnNoTts: 'Speech output does not work in this browser.',
        warnNoStorage: 'Storage is blocked: reminders will be lost when the page closes.',
        warnNoVoice: 'No Indian English voice on this device; using the default voice.',
        fieldDate: 'Date',
        fieldTime: 'Time',
        fieldRepeat: 'Repeat',
        fieldAmount: 'Amount',
        fieldUpdate: 'Update',
        fieldRestDue: 'Rest due',
        noDateSaid: 'No date said',
        sameDate: 'Same date',
        youSaid: 'You said',
        source: 'source',
        confirmQuestion: 'Is this right?'
      },

      aria: {
        mic: 'Microphone: tap and speak',
        yes: 'Yes, this is right',
        no: 'No, this is wrong',
        replay: 'Hear it again',
        listen: 'Hear this reminder',
        done: 'Mark done',
        del: 'Delete',
        delArmed: 'Tap again to delete',
        language: 'Change language',
        today: "Hear what's due today",
        send: 'Send',
        typeLabel: 'Type a reminder'
      },

      examples: [
        'electricity bill on the 10th, 2000 rupees',
        'every morning at 8 sugar tablet',
        'pay the gas bill tomorrow and go to the bank next tuesday',
        'paid half, rest next week'
      ],

      say: {
        confirmAsk: 'Is this right? Say yes or no.',
        sayYesNo: 'Say yes or no.',
        notUnderstood: 'Sorry, I did not get that. Say yes or no.',
        buttonsHint: 'Green ✓ means yes. Red ✗ means no.',
        saved: ['Saved.', 'Both saved.', 'All three saved.', 'All four saved.', 'All five saved.'],
        savedMany: 'All {n} saved.',
        retry: 'Okay, please say it again.',
        nothingHeard: 'I did not hear anything. Tap and speak again.',
        micDenied: 'Please allow the microphone, or type below.',
        needInternet: 'Speech recognition needs internet. Please type below.',
        noMicBrowser: 'The microphone does not work in this browser. Please type below.',
        deleted: 'Deleted.',
        tapAgainDelete: 'Tap again to delete.',
        doneWell: 'Well done!',
        doneNext: 'Well done! Next time: {date}.',
        keepLang: 'Okay, we will keep talking in {lang}.'
      },

      readback: {
        noDate: 'No date was said.',
        noDateShort: 'no date',
        rupees: '{n} rupees',
        repeat: { daily: 'every day', weekly: 'every week', monthly: 'every month' }
      },

      time: {
        periods: { morning: 'AM', afternoon: 'PM', evening: 'PM', night: 'PM' },
        onHour: '{h} {ampm}',
        half: '{h}:30 {ampm}',
        quarter: '{h}:15 {ampm}',
        threeQuarter: '{h}:45 {ampm}',
        other: '{h}:{mm} {ampm}'
      },

      date: {
        months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
        days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
        today: 'today',
        tomorrow: 'tomorrow',
        dayAfter: 'day after tomorrow',
        overdue: 'overdue',
        long: '{rel}{day}, {d} {month}',
        short: '{day} {d} {month}'
      },

      categories: {
        'Bill': 'Bill', 'Loan': 'Loan', 'Medicine': 'Medicine', 'School fee': 'School fee',
        'Appointment': 'Appointment', 'Meeting': 'Meeting', 'Other': 'Reminder'
      },

      partial: {
        prev: 'Earlier reminder: {cat}. {title}.',
        amountDone: '{n} rupees paid.',
        amountLeft: '{n} rupees left.',
        half: 'Half done.',
        some: 'Partly done.',
        restOn: 'The rest on {date}.',
        sameDate: 'The date stays the same.',
        badgeAmount: '{done} paid · {left} left',
        badge: 'Partly done, rest pending'
      },

      count: {
        nums: ['one', 'two', 'three', 'four', 'five'],
        one: 'thing',
        many: 'things',
        phrase: '{num} {thing}'
      },

      query: {
        more: 'And {n} more.',
        overdue: '{count} overdue.',
        today: { one: 'Today there is {count}', many: 'Today there are {count}', empty: 'Nothing today.' },
        tomorrow: { one: 'Tomorrow there is {count}', many: 'Tomorrow there are {count}', empty: 'Nothing tomorrow.' },
        pending: { one: '{count} is pending', many: '{count} are pending', empty: 'Nothing is pending.' },
        partial: { one: '{count} is half done', many: '{count} are half done', empty: 'Nothing is half done.' },
        all: { one: 'You have {count}', many: 'You have {count}', empty: 'You have no reminders yet.' }
      }
    }
  };

  const LANGS = ['hi', 'mr', 'en'];
  const DEFAULT = 'hi';

  function t(lang) { return strings[lang] || strings[DEFAULT]; }

  // "{n} रुपये" + {n: 500} -> "500 रुपये"
  function fmt(str, vars) {
    return String(str).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined ? vars[k] : m));
  }

  const api = { strings, LANGS, DEFAULT, t, fmt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.YaadI18n = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
