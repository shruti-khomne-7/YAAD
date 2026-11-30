/*
 * Yaad translation layer: every word the app shows or says, in Hindi, Marathi
 * and English. No other file holds user-facing text.
 *
 * Hindi and Marathi are 100% Devanagari: no Latin letters, and numbers are shown
 * and spoken with Devanagari digits (०१२३४५६७८९), applied by js/readback.js.
 *
 * Placeholders in {braces} are filled by js/readback.js.
 * test/i18n.test.js checks that all three languages have exactly the same keys.
 */
(function (root) {
  'use strict';

  const strings = {
    // ======================================================================= Hindi
    hi: {
      appName: 'याद',
      langName: 'हिंदी',
      groupTitle: 'हिन्दी',
      speechLang: 'hi-IN',
      nativeDigits: true,
      menuPrompt: 'हिंदी के लिए, कहिए हिंदी',
      langChosen: 'ठीक है, हिंदी में बात करेंगे.',
      langNames: { hi: 'हिंदी', mr: 'मराठी', en: 'अंग्रेज़ी' },
      askSwitch: 'क्या आप {lang} बोलना चाहते हैं?',

      ui: {
        micIdle: 'बोलिए',
        micListening: 'सुन रहे हैं…',
        micThinking: 'समझ रहे हैं…',
        micSpeaking: 'बोल रहे हैं…',
        micConfirm: 'हाँ या नहीं',
        greeting: 'बड़ा पीला बटन दबाइए और बोलिए.',
        speakNow: 'बोलिए…',
        changeLanguage: 'भाषा बदलें',
        listTitle: 'आपके काम',
        empty: 'अभी कुछ नहीं. ऊपर बटन दबाकर बोलिए.',
        doneSection: 'हो चुके',
        typePlaceholder: 'यहाँ लिखिए',
        typeReasonUnsupported: 'इस ब्राउज़र में आवाज़ से लिखना नहीं चलता, इसलिए यहाँ लिखिए.',
        typeReasonFailed: 'दो बार आवाज़ पहचान नहीं हुई, इसलिए यहाँ लिख भी सकते हैं.',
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
        confirmQuestion: 'सही है?',
        fieldTitle: 'नाम',
        fieldCategory: 'किस्म',
        postponedBadge: '{n} बार आगे बढ़ाया'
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
        typeLabel: 'काम लिखिए',
        pick: 'यह वाला',
        edit: 'बदलिए',
        postpone: 'एक दिन आगे बढ़ाइए',
        saveOne: 'यह रखिए',
        dropOne: 'यह हटाइए',
        progress: 'प्रगति'
      },


      say: {
        confirmAsk: 'सही है? हाँ या नहीं बोलिए.',
        sayYesNo: 'हाँ या नहीं बोलिए.',
        notUnderstood: 'समझ नहीं आया. हाँ या नहीं बोलिए.',
        buttonsHint: 'हरा बटन मतलब हाँ. लाल निशान वाला बटन मतलब नहीं.',
        saved: ['याद रख लिया.', 'दोनों याद रख लिए.', 'तीनों याद रख लिए.', 'चारों याद रख लिए.', 'पाँचों याद रख लिए.'],
        savedMany: 'सब {n} याद रख लिए.',
        retry: 'ठीक है, फिर से बोलिए.',
        nothingHeard: 'कुछ सुनाई नहीं दिया. बटन दबाकर फिर बोलिए.',
        micDenied: 'माइक की इजाज़त दीजिए.',
        needInternet: 'आवाज़ पहचानने के लिए इंटरनेट चाहिए.',
        noMicBrowser: 'इस ब्राउज़र में माइक नहीं चलता. नीचे लिखिए.',
        deleted: 'हटा दिया.',
        tapAgainDelete: 'हटाने के लिए फिर से दबाइए.',
        doneWell: 'हो गया.',
        doneNext: 'हो गया. अगली बार {date}.',
        doneNotFound: 'यह काम सूची में नहीं मिला.',
        doneWhich: 'कौन सा काम हो गया? उसका नाम बोलिए.',
        chooseHead: '{count} मिलीं.',
        chooseAsk: 'कौन सा? एक या दो बोलिए.',
        cancelled: 'ठीक है.',
        keepLang: 'ठीक है, {lang} में ही बात करेंगे.',
        lowConfidence: 'ठीक से सुनाई नहीं दिया, फिर से बोलिए.',
        editWhich: 'किसमें बदलाव? पहला, दूसरा या तीसरा बोलिए.',
        editWhat: '{item}. क्या बदलें? नया नाम, तारीख या समय बोलिए.',
        editNotUnderstood: 'यह बदलाव समझ नहीं आया. फिर से बोलिए.',
        postponed: '{item} {date} पर डाल दिया.',
        confirmShort: 'सही है?',
        partialSet: '{n} प्रतिशत हुआ, बाकी {date}.',
        partialSetNoDate: '{n} प्रतिशत हुआ.',
        progressSet: 'प्रगति {n} प्रतिशत.',
        whichTask: 'कौन सा काम? चुनिए.',
        postponeNotFound: 'कौन सा काम आगे बढ़ाना है? सूची में नहीं मिला.'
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
        other: '{p} {h} बजकर {m} मिनट',
        shortHour: '{p} {h}',
        shortOther: '{p} {h}:{mm}'
      },

      date: {
        months: ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'],
        days: ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'],
        today: 'आज',
        tomorrow: 'कल',
        dayAfter: 'परसों',
        overdue: 'बीत गया',
        long: '{rel}{day}, {d} {month}',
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
        percentDone: '{n} प्रतिशत हो गया.',
        half: 'आधा हो गया.',
        some: 'थोड़ा हो गया.',
        restOn: 'बाकी {date} को.',
        sameDate: 'तारीख वही रहेगी.',
        badgeAmount: '{done} दिए · {left} बाकी',
        badgePercent: '{n}% हुआ, बाकी है',
        badge: 'थोड़ा हुआ, बाकी है'
      },

      count: {
        nums: ['एक', 'दो', 'तीन', 'चार', 'पाँच'],
        one: 'चीज़',
        many: 'चीज़ें',
        taskOne: 'काम',
        taskMany: 'काम',
        phrase: '{num} {thing}'
      },

      query: {
        more: 'और {n} और हैं.',
        postponedMany: 'यह {n} बार आगे बढ़ा चुके हैं',
        overdue: '{count} की तारीख बीत गई है.',
        today: { one: 'आज {count} है', many: 'आज {count} हैं', empty: 'आज कुछ नहीं है.' },
        tomorrow: { one: 'कल {count} है', many: 'कल {count} हैं', empty: 'कल कुछ नहीं है.' },
        pending: { one: '{count} बाकी है', many: '{count} बाकी हैं', empty: 'कुछ बाकी नहीं है.' },
        partial: { one: '{count} आधी हुई है', many: '{count} आधी हुई हैं', empty: 'कोई चीज़ आधी नहीं है.' },
        all: { one: 'कुल {count} है', many: 'कुल {count} हैं', empty: 'अभी कोई रिमाइंडर नहीं है.' },
        countToday: { one: 'आज {count} है', many: 'आज {count} हैं', empty: 'आज कोई काम नहीं है.' },
        countTotal: { one: 'कुल {count} बाकी है.', many: 'कुल {count} बाकी हैं.', empty: 'कुल कुछ भी बाकी नहीं है.' }
      }
    },

    // ======================================================================= Marathi
    mr: {
      appName: 'याद',
      langName: 'मराठी',
      groupTitle: 'मराठी',
      speechLang: 'mr-IN',
      nativeDigits: true,
      menuPrompt: 'मराठीसाठी, म्हणा मराठी',
      langChosen: 'ठीक आहे, मराठीत बोलूया.',
      langNames: { hi: 'हिंदी', mr: 'मराठी', en: 'इंग्रजी' },
      askSwitch: 'तुम्हाला {lang} बोलायचं आहे का?',

      ui: {
        micIdle: 'बोला',
        micListening: 'ऐकतोय…',
        micThinking: 'समजून घेतोय…',
        micSpeaking: 'बोलतोय…',
        micConfirm: 'हो किंवा नाही',
        greeting: 'मोठं पिवळं बटण दाबा आणि बोला.',
        speakNow: 'बोला…',
        changeLanguage: 'भाषा बदला',
        listTitle: 'तुमची कामं',
        empty: 'अजून काही नाही. वरचं बटण दाबून बोला.',
        doneSection: 'झालेली कामं',
        typePlaceholder: 'इथे लिहा',
        typeReasonUnsupported: 'या ब्राउझरमध्ये आवाजाने लिहिता येत नाही, म्हणून इथे लिहा.',
        typeReasonFailed: 'दोनदा आवाज ओळखला गेला नाही, म्हणून इथे लिहूही शकता.',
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
        confirmQuestion: 'बरोबर आहे?',
        fieldTitle: 'नाव',
        fieldCategory: 'प्रकार',
        postponedBadge: '{n} वेळा पुढे ढकललं'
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
        typeLabel: 'काम लिहा',
        pick: 'हे',
        edit: 'बदला',
        postpone: 'एक दिवस पुढे ढकला',
        saveOne: 'हे ठेवा',
        dropOne: 'हे काढा',
        progress: 'प्रगती'
      },


      say: {
        confirmAsk: 'बरोबर आहे? हो किंवा नाही म्हणा.',
        sayYesNo: 'हो किंवा नाही म्हणा.',
        notUnderstood: 'समजलं नाही. हो किंवा नाही म्हणा.',
        buttonsHint: 'हिरवं बटण म्हणजे हो. लाल खुणेचं बटण म्हणजे नाही.',
        saved: ['लक्षात ठेवलं.', 'दोन्ही लक्षात ठेवले.', 'तिन्ही लक्षात ठेवले.', 'चारही लक्षात ठेवले.', 'पाचही लक्षात ठेवले.'],
        savedMany: 'सगळे {n} लक्षात ठेवले.',
        retry: 'ठीक आहे, पुन्हा सांगा.',
        nothingHeard: 'काही ऐकू आलं नाही. बटण दाबून पुन्हा बोला.',
        micDenied: 'माइकची परवानगी द्या.',
        needInternet: 'आवाज ओळखायला इंटरनेट लागतं.',
        noMicBrowser: 'या ब्राउझरमध्ये माइक चालत नाही. खाली लिहा.',
        deleted: 'काढून टाकलं.',
        tapAgainDelete: 'काढण्यासाठी पुन्हा दाबा.',
        doneWell: 'झालं.',
        doneNext: 'झालं. पुढच्या वेळी {date}.',
        doneNotFound: 'हे काम यादीत सापडलं नाही.',
        doneWhich: 'कोणतं काम झालं? त्याचं नाव सांगा.',
        chooseHead: '{count} सापडल्या.',
        chooseAsk: 'कोणतं? एक किंवा दोन म्हणा.',
        cancelled: 'ठीक आहे.',
        keepLang: 'ठीक आहे, {lang}मध्येच बोलूया.',
        lowConfidence: 'नीट ऐकू आलं नाही, पुन्हा सांगा.',
        editWhich: 'कशात बदल? पहिलं, दुसरं की तिसरं सांगा.',
        editWhat: '{item}. काय बदलायचं? नवीन नाव, तारीख किंवा वेळ सांगा.',
        editNotUnderstood: 'हा बदल समजला नाही. पुन्हा सांगा.',
        postponed: '{item} {date} वर ढकललं.',
        confirmShort: 'बरोबर?',
        partialSet: '{n} टक्के झालं, बाकी {date}.',
        partialSetNoDate: '{n} टक्के झालं.',
        progressSet: 'प्रगती {n} टक्के.',
        whichTask: 'कोणतं काम? निवडा.',
        postponeNotFound: 'कोणतं काम पुढे ढकलायचं? यादीत सापडलं नाही.'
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
        other: '{p} {h} वाजून {m} मिनिटांनी',
        shortHour: '{p} {h}',
        shortOther: '{p} {h}:{mm}'
      },

      date: {
        months: ['जानेवारी', 'फेब्रुवारी', 'मार्च', 'एप्रिल', 'मे', 'जून', 'जुलै', 'ऑगस्ट', 'सप्टेंबर', 'ऑक्टोबर', 'नोव्हेंबर', 'डिसेंबर'],
        days: ['रविवार', 'सोमवार', 'मंगळवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'],
        today: 'आज',
        tomorrow: 'उद्या',
        dayAfter: 'परवा',
        overdue: 'तारीख गेली',
        long: '{rel}{day}, {d} {month}',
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
        percentDone: '{n} टक्के झालं.',
        half: 'अर्धं झालं.',
        some: 'थोडं झालं.',
        restOn: 'उरलेलं {date} ला.',
        sameDate: 'तारीख तीच राहील.',
        badgeAmount: '{done} भरले · {left} उरले',
        badgePercent: '{n}% झालं, बाकी आहे',
        badge: 'थोडं झालं, बाकी आहे'
      },

      count: {
        nums: ['एक', 'दोन', 'तीन', 'चार', 'पाच'],
        one: 'गोष्ट',
        many: 'गोष्टी',
        taskOne: 'काम',
        taskMany: 'कामं',
        phrase: '{num} {thing}'
      },

      query: {
        more: 'आणि अजून {n}.',
        postponedMany: 'हे {n} वेळा पुढे ढकललं आहे',
        overdue: '{count} ची तारीख गेली आहे.',
        today: { one: 'आज {count} आहे', many: 'आज {count} आहेत', empty: 'आज काही नाही.' },
        tomorrow: { one: 'उद्या {count} आहे', many: 'उद्या {count} आहेत', empty: 'उद्या काही नाही.' },
        pending: { one: '{count} बाकी आहे', many: '{count} बाकी आहेत', empty: 'काही बाकी नाही.' },
        partial: { one: '{count} अर्धी झाली आहे', many: '{count} अर्ध्या झाल्या आहेत', empty: 'काहीही अर्धं झालेलं नाही.' },
        all: { one: 'एकूण {count} आहे', many: 'एकूण {count} आहेत', empty: 'अजून कोणतीही आठवण नाही.' },
        countToday: { one: 'आज {count} आहे', many: 'आज {count} आहेत', empty: 'आज कोणतंही काम नाही.' },
        countTotal: { one: 'एकूण {count} बाकी आहे.', many: 'एकूण {count} बाकी आहेत.', empty: 'एकूण काहीही बाकी नाही.' }
      }
    },

    // ======================================================================= English
    en: {
      appName: 'Yaad',
      langName: 'English',
      groupTitle: 'English',
      speechLang: 'en-IN',
      nativeDigits: false,
      menuPrompt: 'For English, say English',
      langChosen: 'Okay, we will talk in English.',
      langNames: { hi: 'Hindi', mr: 'Marathi', en: 'English' },
      askSwitch: 'Do you want to speak {lang}?',

      ui: {
        micIdle: 'Speak up',
        micListening: 'Listening…',
        micThinking: 'Understanding…',
        micSpeaking: 'Speaking…',
        micConfirm: 'Yes or no',
        greeting: 'Tap the big yellow button and speak.',
        speakNow: 'Speak now…',
        changeLanguage: 'Change language',
        listTitle: 'Your reminders',
        empty: 'Nothing yet. Tap the button above and speak.',
        doneSection: 'Done',
        typePlaceholder: 'Type here',
        typeReasonUnsupported: 'Voice input does not work in this browser, so you can type here.',
        typeReasonFailed: 'Speech was not recognised twice, so you can also type here.',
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
        confirmQuestion: 'Is this right?',
        fieldTitle: 'Name',
        fieldCategory: 'Category',
        postponedBadge: 'moved {n} times'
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
        typeLabel: 'Type a reminder',
        pick: 'This one',
        edit: 'Edit',
        postpone: 'Move to the next day',
        saveOne: 'Save this one',
        dropOne: 'Discard this one',
        progress: 'Progress'
      },


      say: {
        confirmAsk: 'Is this right? Say yes or no.',
        sayYesNo: 'Say yes or no.',
        notUnderstood: 'Sorry, I did not get that. Say yes or no.',
        buttonsHint: 'The green button means yes. The button with the red cross means no.',
        saved: ['Saved.', 'Both saved.', 'All three saved.', 'All four saved.', 'All five saved.'],
        savedMany: 'All {n} saved.',
        retry: 'Okay, please say it again.',
        nothingHeard: 'I did not hear anything. Tap and speak again.',
        micDenied: 'Please allow the microphone.',
        needInternet: 'Speech recognition needs internet.',
        noMicBrowser: 'The microphone does not work in this browser. Please type below.',
        deleted: 'Deleted.',
        tapAgainDelete: 'Tap again to delete.',
        doneWell: 'Done.',
        doneNext: 'Done. Next time: {date}.',
        doneNotFound: 'I could not find that in your list.',
        doneWhich: 'Which one is done? Say its name.',
        chooseHead: 'I found {count}.',
        chooseAsk: 'Which one? Say one or two.',
        cancelled: 'Okay.',
        keepLang: 'Okay, we will keep talking in {lang}.',
        lowConfidence: "I didn't hear that clearly, please say it again.",
        editWhich: 'Which one should I change? Say first, second or third.',
        editWhat: '{item}. What should change? Say the new name, date or time.',
        editNotUnderstood: 'I did not understand that change. Please say it again.',
        postponed: 'Moved {item} to {date}.',
        confirmShort: 'Right?',
        partialSet: '{n}% done, rest {date}.',
        partialSetNoDate: '{n}% done.',
        progressSet: 'Progress set to {n}%.',
        whichTask: 'Which task? Pick one.',
        postponeNotFound: 'Which one should I move? I could not find it in your list.'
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
        other: '{h}:{mm} {ampm}',
        shortHour: '{h} {ampm}',
        shortOther: '{h}:{mm} {ampm}'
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
        percentDone: '{n} percent done.',
        half: 'Half done.',
        some: 'Partly done.',
        restOn: 'The rest on {date}.',
        sameDate: 'The date stays the same.',
        badgeAmount: '{done} paid · {left} left',
        badgePercent: '{n}% done, rest pending',
        badge: 'Partly done, rest pending'
      },

      count: {
        nums: ['one', 'two', 'three', 'four', 'five'],
        one: 'thing',
        many: 'things',
        taskOne: 'task',
        taskMany: 'tasks',
        phrase: '{num} {thing}'
      },

      query: {
        more: 'And {n} more.',
        postponedMany: 'already moved {n} times',
        overdue: '{count} overdue.',
        today: { one: 'Today there is {count}', many: 'Today there are {count}', empty: 'Nothing today.' },
        tomorrow: { one: 'Tomorrow there is {count}', many: 'Tomorrow there are {count}', empty: 'Nothing tomorrow.' },
        pending: { one: '{count} is pending', many: '{count} are pending', empty: 'Nothing is pending.' },
        partial: { one: '{count} is half done', many: '{count} are half done', empty: 'Nothing is half done.' },
        all: { one: 'You have {count}', many: 'You have {count}', empty: 'You have no reminders yet.' },
        countToday: { one: 'Today there is {count}', many: 'Today there are {count}', empty: 'Nothing today.' },
        countTotal: { one: '{count} is still open in total.', many: '{count} are still open in total.', empty: 'Nothing is open at all.' }
      }
    }
  };

  const LANGS = ['hi', 'mr', 'en'];
  const DEFAULT = 'hi';
  const DEV = '०१२३४५६७८९';

  function t(lang) { return strings[lang] || strings[DEFAULT]; }

  // "{n} रुपये" + {n: 500} -> "500 रुपये"
  function fmt(str, vars) {
    return String(str).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined ? vars[k] : m));
  }

  // ASCII digits -> Devanagari digits for Hindi and Marathi; unchanged for English.
  function digits(str, lang) {
    if (str === null || str === undefined) return str;
    if (!t(lang).nativeDigits) return String(str);
    return String(str).replace(/[0-9]/g, (d) => DEV[+d]);
  }

  // ₹2,000 / ₹२,००० (Indian grouping)
  function money(n, lang) {
    return digits('₹' + Number(n).toLocaleString('en-IN'), lang);
  }

  const api = { strings, LANGS, DEFAULT, t, fmt, digits, money };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.YaadI18n = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
