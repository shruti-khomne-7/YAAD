# याद · Yaad

**A voice-first reminder app for people who cannot read or write.**
Speak a reminder in Hindi, Marathi or English, hear it read back, say *haan* (or tap a big green ✓), and it is saved.

Built for the Scaler × Wispr Flow **"India Runs on Voice"** hackathon, Round 2, theme *Everyday access for all*.

---

## The problem

Millions of adults in India cannot read or write. They cannot keep a list, yet they have a lot to remember, and every slip costs money:

- the **loan instalment** date (a missed kisht means a penalty, or worse)
- the **time to take a tablet**
- the **school fee** deadline
- the **electricity bill** before the connection is cut

Today all of it lives in the person's head, or in a family member's head. Phone reminder apps assume you can read the screen and type. For this user, voice is not a faster input. **It is the only input, and the output has to be spoken too.**

## What Yaad does

```
press mic → speak → a question? ─── yes → ANSWER IT ALOUD (nothing is saved)
                       │
                       no → parse one or more reminders → SPEAK THEM BACK and show them
                              → "haan" / ✓ → save, and say "याद रख लिया" (Yaad rakh liya)
                              → "nahin" / ✗ → say "ठीक है, फिर से बोलिए" and listen again
```

**Nothing is ever saved without a spoken or tapped confirmation.**

**No step of the main loop needs reading.** Everything is spoken. The confirm buttons are a big green **✓** and a big red **✗** with no words on them, and the list buttons are **🔊** (hear it), **✓** (done) and **🗑** (delete). Each has an `aria-label` for screen readers. The language is chosen by voice too: on first launch Yaad *asks* in Hindi, Marathi and English and listens for the answer.

The read-back is the whole point. On rural, dialectal Hindi, speech recognition gets roughly one word in four wrong. If "das tareekh" (the 10th) is heard as "dus" or "do", the person needs to catch it by ear before it is stored. So Yaad always says the resolved date out loud, as a weekday and date ("कल, 1 दिसंबर, मंगलवार"), not just the words it heard.

### Partial progress: something other assistants don't do

> "aadha bhar diya, baaki agle hafte" (I paid half, the rest next week)

Yaad marks the most recent open item as **partial**, records what was done (for example ₹1000 of ₹2000), keeps it open, and moves the remainder to the new date. Alexa, Siri and Google Assistant can only add a reminder or tick it off. Real life with money is rarely all-or-nothing.

### Several reminders in one breath: also something other assistants don't do

> "Kal bijli ka bill bharna hai, aur agle mangalwar bank jaana hai, phir das tareekh ko school ki fees."

That is **three reminders with three different dates**. Alexa, Siri and Google Assistant take one item per utterance. Yaad splits on *aur, phir, uske baad, and, then* (and Marathi *ani*), parses each part on its own, and reads them back as a numbered list with **one** question:

> "तीन चीज़ें. एक, bijli ka bill bharna, कल. दो, bank jaana, मंगलवार, 17 मार्च. तीन, school ki fees, शुक्रवार, 10 अप्रैल. सही है?"

✓ saves all three ("तीनों याद रख लिए"). ✗ discards all of them. It only splits where *both* sides carry content (a date, a verb or a category), so "do hazar aur paanch sau rupaye" stays one amount of ₹2500. A comma splits only between two clauses that each have a verb or a date, so "bijli ka bill, do hazar rupaye" stays one reminder.

### Asking what is pending

A question is answered aloud from the list and is **never** saved as a reminder. It never opens the confirm card either.

| Ask | Yaad answers (Hindi voice) |
|---|---|
| `aaj kya hai` · `aaj ke kya reminders hain` · `aaj kya karna hai` | "आज दो चीज़ें हैं. एक, bijli ka bill. दो, sugar ki goli." or "आज कुछ नहीं है." |
| `kal kya hai` · `kal kya karna hai` | the same for tomorrow |
| `kya baaki hai` · `kya pending hai` · `kya reh gaya` | "तीन चीज़ें बाकी हैं. एक, …, दो, …, तीन, …" |
| `aadha kya hai` · `kaun sa aadha hai` | "एक चीज़ आधी हुई है: school ki fees, aadha bhar diya, baaki agle hafte." |
| `sab kuch batao` · `mere reminders batao` | everything open, numbered |

Items are numbered out loud (*ek, do, teen, chaar, paanch*). After five it says "और 3 और हैं" (*aur 3 aur*) instead of reading everything.

### Hindi, Marathi, English, chosen without reading

- **First run:** before anything else, Yaad speaks "हिंदी के लिए, कहिए हिंदी", "मराठीसाठी, म्हणा मराठी", "For English, say English", each in its own voice, then listens. It understands *hindi/हिंदी*, *marathi/मराठी*, *english/इंग्लिश/angrezi*, saves the choice and confirms aloud. If nothing matches after two tries it carries on in Hindi, so the user never gets stuck. Three big tap targets (हिंदी · मराठी · English) are the fallback.
- **Later:** the 🌐 button replays the spoken menu, and saying "भाषा बदलो", "भाषा बदला" or "change language" does the same.
- **Safety net:** if Hindi is set but the speech has two or more distinct Marathi marker words (*aahe, udya, sakali, ani…*), or the reverse, Yaad asks "क्या आप मराठी बोलना चाहते हैं?" and offers ✓ / ✗. A single shared word never triggers it.
- Recognition and speech both switch to `hi-IN`, `mr-IN` or `en-IN`. Every word the app shows or says lives in `js/i18n.js`, and a test checks that all three languages have exactly the same keys.

---

## Quick start

**No `.env` file and no API key needed.**

```bash
docker compose up
```

Open <http://localhost:3000>. The header shows **"rules only (AI key not set)"**: the app is fully working on its rule engine.
If port 3000 is busy, run `YAAD_PORT=3001 docker compose up` and open port 3001.

Without Docker (Node 18+):

```bash
npm install
npm start        # http://localhost:3000
npm test         # node --test test/*.test.js
```

Optional AI fallback: copy `.env.example` to `.env` and set `GEMINI_API_KEY`, or run `GEMINI_API_KEY=... docker compose up`.

> **Browser:** voice input uses the Web Speech API, so use **Chrome or Edge** (desktop or Android). Microphone access needs `localhost` or HTTPS. In other browsers, use the typing box at the bottom; read-back still works wherever `speechSynthesis` exists. Speech recognition in Chrome is processed by the browser vendor's servers, so it needs internet.

**No mic? Tap any of the four example sentences on screen.** They run through exactly the same read-back → confirm flow.

---

## Sentences to try

Assume today is **Thursday 12 March 2026** (the same fixed date the tests use).

| Say this | Yaad understands |
|---|---|
| `das tareekh ko bijli ka bill, do hazar rupaye` | 💡 Bill · **Fri 10 Apr** (10th already passed this month) · ₹2000 |
| `15 tareekh ko kisht` | 🏦 Loan · **Sun 15 Mar** |
| `har subah aath baje sugar ki goli` | 💊 Medicine · **08:00** · every day · *no date* |
| `agle mangalwar shaam paanch baje panchayat baithak` | 👥 Meeting · **Tue 17 Mar · 17:00** |
| `parso gas cylinder` | 💡 Bill · **Sat 14 Mar** |
| `kal doctor ke paas` | 🩺 Appointment · **Fri 13 Mar** |
| `agle hafte school fees` | 🎒 School fee · **Thu 19 Mar** |
| `mahine ke end tak kisht bharni hai` | 🏦 Loan · **Tue 31 Mar** |
| `har mahine 5 tareekh ko emi 1200 rupaye` | 🏦 Loan · **Sun 5 Apr** · monthly · ₹1200 |
| `दस तारीख को बिजली का बिल दो हज़ार रुपये` | Devanagari works too: 💡 Bill · Fri 10 Apr · ₹2000 |
| `pay electricity bill on 15th at 5 pm` | English works: 💡 Bill · Sun 15 Mar · 17:00 |
| `bijli ka bill bharna hai` | 💡 Bill · **no date said**. Yaad says so instead of guessing. |
| `aadha bhar diya, baaki agle hafte` | ◐ updates the latest open item: half done, rest moved to Thu 19 Mar |
| `1000 rupaye bhar diye, baaki 25 tareekh ko` | ◐ ₹1000 done, the rest moved to Wed 25 Mar |

| `Kal bijli ka bill bharna hai, aur agle mangalwar bank jaana hai, phir das tareekh ko school ki fees` | 🗂 **three** reminders: Fri 13 Mar · Tue 17 Mar · Fri 10 Apr, one ✓ for all |
| `aaj kya hai` · `kya baaki hai` | a spoken answer, nothing saved |
| `udya sakali aath vajta goli` (Marathi) | 💊 Medicine · **Fri 13 Mar · 08:00** |
| `pudhchya athavdyat hapta` (Marathi) | 🏦 Loan · **Thu 19 Mar** |
| `10 tarkhela light bill, don hajar rupaye` (Marathi) | 💡 Bill · **Fri 10 Apr** · ₹2000 |

Then answer **haan** / **ji** / **theek hai** / **हाँ** / **हो** / **yes** (or tap ✓) to save, or **nahin** / **galat** / **नहीं** / **नाही** / **no** (or tap ✗) to try again.

On the list, each reminder has big **🔊** (hear it), **✓** (done) and **🗑** (delete, tap twice) buttons, with no words on them. Overdue items turn red. **🔊 📅** reads out what is due today. A repeating reminder that is marked done rolls forward to its next date.

---

## Architecture

```
┌──────────────────────────── browser ─────────────────────────────┐
│ index.html + css/styles.css   dark, high contrast, 150px mic      │
│                                                                   │
│ js/voice.js   Web Speech API in · speechSynthesis out (hi/mr/en)  │
│               push-to-talk: one utterance per press               │
│ js/app.js     listen → parse → read back → haan/nahin → save      │
│ js/store.js   localStorage (no account, no database)              │
│ js/parser.js  rule engine (also used offline if server is down)   │
└──────────────────────────────┬────────────────────────────────────┘
                               │ POST /api/parse { text, today }
┌──────────────────────────────▼──────────── server.js (Express) ──┐
│ 1. js/parser.js rules        → always produce an answer           │
│ 2. only if date === null AND GEMINI_API_KEY is set:               │
│       ask gemini-2.5-flash for date/time/category only,           │
│       told "if no date was spoken return null, never guess"       │
│ 3. any AI error/timeout → rule result, "source" says so           │
│ GET /api/status → { aiEnabled, mode }                             │
└───────────────────────────────────────────────────────────────────┘
```

| File | Role |
|---|---|
| `js/parser.js` | Deterministic regex rule engine (Hindi, Marathi, English words). Query detection, splitting several reminders, language matching and marker detection. UMD: runs in the browser (`window.YaadParser`) and Node (`module.exports`). |
| `js/i18n.js` | Every UI string and spoken phrase, keyed `hi` / `mr` / `en`. No text is hard-coded anywhere else. |
| `js/readback.js` | Builds the spoken sentences (read-backs, numbered lists, query answers) from `i18n.js` and the parser's dates. |
| `js/voice.js` | Recognition and synthesis in `hi-IN` / `mr-IN` / `en-IN`. Push-to-talk only. Falls back to a Hindi voice for Marathi if the device has none. |
| `js/store.js` | localStorage persistence, partial-progress bookkeeping. |
| `js/app.js` | The confirm loop, the spoken language menu and the UI. |
| `server.js` | Static files, `GET /api/status`, `POST /api/parse` (returns `{kind: "query"}` or `{kind: "reminders", items: [...]}`). Serves only `/`, `/css`, `/js`, never the project root. |
| `test/parser.test.js` | Every date rule against a fixed "today", plus categories, times, repeats, amounts, partial progress. |
| `test/query.test.js` | Each query intent, that a query never creates an item, and the spoken answers. |
| `test/multi.test.js` | Three reminders → three dates, connectors, what must *not* split ("do hazar rupaye"). |
| `test/language.test.js` | Marathi dates, Hindi still working, the spoken language selector, the marker safety net. |
| `test/i18n.test.js` | No missing keys or placeholders in any language. |
| `test/server.test.js` | The no-key submission gate: status, parse, queries, no file leaks. |

**The API key stays on the server.** It is read from the environment in `server.js`, used only in the server-to-Gemini request, and never returned in any response. The browser only ever talks to `/api/*`.

**Why the browser sends `today`:** containers usually run in UTC, but "kal" means *the user's* tomorrow. The browser sends its local date and the server resolves against that.

---

## Why rules own the dates

1. **A wrong date costs money.** A language model asked "when is the bill due?" will happily produce a plausible date when none was spoken. For this user a confident wrong date is worse than no date. The rule engine returns `null` when no date was said, and the read-back says "तारीख नहीं बताई" (no date given).
2. **Deterministic means testable.** Every rule ("das tareekh", "agle mangalwar", "mahine ke end tak"…) has a test against a fixed date. You can't write that guarantee for a model.
3. **Works offline, free, instantly.** No key, no quota, no latency, no data leaving the device for parsing. If the server is unreachable, the same `parser.js` runs in the browser.
4. **AI only fills gaps.** Gemini is asked only when the rules found *no* date, only for date/time/category, and is told not to invent. Its answer is still read back and still needs a "haan".

### What the rules understand

- **Dates:** `N tareekh` (digits or Hindi words *ek…tees*), `10th`, `15 december`, `aaj`, `kal`, `parso`, `somvar…ravivar/itwar` (with or without `agle`), `agle hafte`, `agle mahine`, `mahine ke end tak`, `3 din baad`, English equivalents. A day of the month that has already passed rolls to next month.
- **Times:** `aath baje` → 08:00, `shaam paanch baje` → 17:00, `subah/dopahar/shaam/raat`, `saade/sava/paune`, `5:30 pm`. With no period word, 1–6 o'clock is read as afternoon/evening ("do baje" = 2 PM), the everyday meaning. The read-back lets the person correct it.
- **Repeats:** `har subah / roz` → daily, `har hafte / har mangalwar` → weekly, `har mahine` → monthly.
- **Amounts:** `do hazar rupaye` → 2000, `1200 rupaye`, `₹500`, `dedh hazar` → 1500, `do hazar paanch sau` → 2500.
- **Categories:** Bill (bijli, paani, gas, recharge) · Loan (kisht, karza, emi) · Medicine (goli, dawai, tablet) · School fee (fees, admission) · Appointment (doctor, PHC, clinic) · Meeting (panchayat, baithak) · else Other.
- **Partial progress:** `aadha / adha / half / thoda` together with a done-verb (*diya, bhar diya, paid, ho gaya*), or `baaki`, plus an optional amount and new date. "aadhi goli khani hai" (take half a tablet) is a dose, **not** progress, and is left alone.
- **Marathi:** *udya* (tomorrow), *parva* (day after), *pudhchya athavdyat* (+7 days), *sakali / sandhyakali* (morning / evening), *vajta* (o'clock), *sombar…ravivar* and the *-i* forms (*mangalwari*), *tarkhela*, *mahinyachya shevti*, *dar roj / dar mahinyala*, *don, daha, vees*, *ardha bharla, baaki…*.
- **Script:** romanised Hinglish *and* Devanagari (which is what Chrome's hi-IN and mr-IN recognisers usually return), including Devanagari digits and nukta variants.

---

## Honest scope: what is not built yet

- **No alarms when the app is closed.** Reminders are stored and shown (overdue in red, "आज क्या है?" reads them out), but nothing rings on its own yet. Next step: a PWA with service-worker notifications, or a missed-call/IVR reminder for basic phones.
- **Speech recognition is the browser's.** Chrome/Edge only, needs internet, and accuracy on rural dialects is exactly the weakness the read-back exists to catch. It isn't fixed here.
- **Three languages, uneven depth.** Hindi has the fullest vocabulary. Marathi covers the date, time, category and partial-progress words above, but only part of the Marathi number words (*don, daha, saha, akra, vees*). English covers common phrasings. Bhojpuri, Tamil and others need their own words and voices.
- **Marathi voices are rare on phones.** If the device has no `mr-IN` voice, Yaad reads Marathi text with a Hindi voice (same script), and the screen says so.
- **The first-run question may wait for one tap.** Browsers often block speech until the page has been touched once. If the menu is silent, tapping the big 🔊 on the language screen plays it.
- **Splitting is rule-based.** "bijli ka bill aur paani ka bill kal" becomes two reminders, and only the second gets "kal". The read-back says "no date" for the first, so it is caught by ear. Yaad does not copy a date across.
- **One device, no backup.** Data lives in that browser's localStorage. Clearing the browser loses it; there is no sync or family sharing yet.
- **Partial progress targets the most recent open item** (or the most recent of the same category if one is mentioned, e.g. "bijli ka aadha bhar diya"). It can't yet pick a specific older item by voice.
- **Ambiguous words** such as "kal" (tomorrow *or* yesterday in Hindi) always resolve to the future. This is the right default for reminders, and the read-back covers the rest.
- **Not tested with real users yet.** The design follows the constraints above; field testing with people who cannot read is the next real step.

---

## Project layout

```
index.html            main screen
css/styles.css
js/i18n.js            every word, in hi / mr / en
js/parser.js          rule engine (browser + Node)
js/readback.js        spoken sentences
js/voice.js           speech in / out
js/store.js           localStorage
js/app.js             confirm loop + UI
server.js             Express API + static files
test/                 node:test suites
Dockerfile  docker-compose.yml  .dockerignore  .env.example
```
