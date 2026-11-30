A voice-first, AI-based task manager.

# याद · Yaad

**A reminder book you never have to read.** Tap **Speak up** and say what needs doing.

Yaad is built so it can be used **without reading**. There are no menus, no words on buttons and no typing. You press one button, say what you need to remember in Hindi, Marathi or English, hear it read back, and confirm with the green tick button. That serves people who cannot read, and anyone whose hands and eyes are busy: cooking, driving, holding a child, standing at a shop counter.

Built for the Scaler × Wispr Flow **"India Runs on Voice"** hackathon, Round 2, theme *Everyday access for all*.

---

## The problem

Everything that keeps a household solvent has a date on it:

- the **loan instalment** (*kisht*): miss it and there is a penalty, or worse
- the **electricity bill**, before the connection is cut
- the **school fee** deadline
- the **time to take a tablet**, every day

Miss one and it costs money. Reminder apps assume you can read the screen and type. For many people the list lives in their head, or in a family member's head, and that is where things slip. Yaad keeps the list for them, and it talks.

---

## Quick start

**No `.env` file and no API key needed.**

```bash
docker compose up
```

Open <http://localhost:3000>. With no key the app quietly runs on its rule engine; nothing about a key is ever shown on screen. `GET /api/status` returns only `{ "aiEnabled": true | false }`.
If port 3000 is busy: `YAAD_PORT=3001 docker compose up`.

Without Docker (Node 18+):

```bash
npm install
npm start        # http://localhost:3000
npm test         # node --test test/*.test.js
```

Optional Gemini: a `.env` file is already in the project with an empty key (it is git-ignored and never copied into the Docker image).

Open .env and paste your key after GEMINI_API_KEY=.

Then restart (`docker compose up -d` or `npm start`). Leave it empty to run on rules only.

> **Browser:** voice input uses the Web Speech API: Chrome or Edge, desktop or Android. The microphone needs `localhost` or HTTPS, and Chrome's recogniser needs internet. If speech is unavailable, or fails twice, a typing box appears with a line saying why. Otherwise there is none. No mic? The typing box appears and runs through the same flow.

---

## Try these

Assume today is **Thursday 12 March 2026** (the date the tests use).

| Language | Say | Yaad does |
|---|---|---|
| Hindi | `das tareekh ko bijli ka bill, do hazar rupaye` | Bill · Fri 10 Apr (the 10th has passed) · ₹2000 → tick |
| Hindi | `Aaj bijli ka bill bharna hai, phir bank jaana hai, aur sham ko dawai leni hai` | **three** reminders, all today, one tick for all |
| Hindi | `Kal bijli ka bill bharna hai, aur agle mangalwar bank jaana hai, phir das tareekh ko school ki fees` | three reminders: Fri 13 Mar · Tue 17 Mar · Fri 10 Apr |
| Hindi | `kal kitne kaam hain` | "कल … काम हैं. एक, … कुल … काम बाकी हैं." Nothing saved. |
| Hindi | `bijli ka bill ho gaya` | finds that reminder by its words, marks it done, "हो गया." |
| Hindi | `tees pratishat ho gaya, baaki das tareekh ko` | 30% done (₹600 of ₹2000), the rest moved to Fri 10 Apr |
| Hindi | `har subah aath baje sugar ki goli` | Medicine · 08:00 · every day · *no date said* |
| Marathi | `udya kiti kaam aahet` | counts tomorrow's tasks aloud. Nothing saved. |
| Marathi | `udya sakali aath vajta goli, ani parva banket jaycha aahe` | two reminders: Fri 13 Mar 08:00 · Sat 14 Mar |
| Marathi | `daha tarkhela light bill, don hajar rupaye` | Bill · Fri 10 Apr · ₹2000 |
| Marathi | `ardha bharla, baaki pudhchya athavdyat` | half done, the rest moved to Thu 19 Mar |
| English | `pay the gas bill tomorrow and go to the bank next tuesday` | two reminders: Fri 13 Mar · Tue 17 Mar |
| English | `what is left` | lists everything still open. Nothing saved. |
| any | `bijli ka bill bharna hai` | Bill · **no date said**. Yaad says so instead of guessing. |

Answer **haan / ji / हाँ / हो / yes**, or tap the green **tick**, to save. Answer **nahin / नहीं / नाही / no**, or tap the **cross**, to discard and say it again.

---

## One button, many intents

Every sentence goes through intent detection **before** anything else happens:

| Intent | Examples | What happens |
|---|---|---|
| **add** (default) | anything else | read back → tick / cross |
| **plan** | several reminders in one breath | numbered read-back → one tick / cross for all |
| **count** | `kitne kaam baaki hain`, `aaj kitne hain`, `udya kiti kaam aahet` | "आज तीन काम हैं. एक, … कुल पाँच काम बाकी हैं." It gives both: that day, and the total still open. |
| **list** | `aaj kya hai`, `kal kya hai`, `kya baaki hai`, `sab batao` | the items, numbered aloud (*ek, do, teen…*). After five: "और ३ और हैं". |
| **done** | `ho gaya`, `kar liya`, `hata do`, `jhaala`, `zaala` | the item is matched by its words and marked done: "हो गया." If two match, Yaad reads both and asks which. |
| **partial** | `tees pratishat ho gaya, baaki das tareekh ko`, `aadha ho gaya` | progress recorded, item kept open, remainder moved |
| **progress** | `change progress to 60`, `set homework progress to 45`, `प्रगति ६० कर दो` | sets that task's progress bar; nothing new is created |
| **postpone** | `kal pe daal do`, `aage badha do`, `udya var dhakal`, `push it to next week`, `not today` | the item is MOVED at once and the new date spoken: "बिजली का बिल कल पर डाल दिया." |
| **language** | `bhasha badlo`, `bhasha badla`, `change language` | the spoken language menu |

**Questions match any phrasing.** A query is a *question* word (kitne, kiti, kya, kay, what, batao, sanga, list…) plus an optional *scope* word, in any order:
- today: aaj, aajche, today
- tomorrow: kal, udya, tomorrow
- pending: baaki, pending, uralele, shillak, reh gaya
- partial: aadha, ardha, half
- all: sab, sagle, saglya, all

With no scope it means today. Devanagari and Latin spellings count as the same word, so "उद्या किती काम आहेत" and "kaam kitne hain kal" both work.

**A question, a count, a "done" or a language change can never create a reminder.** They carry no items at all, and if Gemini ever classifies a question as "add", the rules overrule it.

## Several reminders in one breath

> "Kal bijli ka bill bharna hai, aur agle mangalwar bank jaana hai, phir das tareekh ko school ki fees."

That is **three reminders with three different dates**. Alexa, Siri and Google Assistant take one item per utterance. Yaad reads them back as a numbered list with a single question:

> "तीन चीज़ें. एक, bijli ka bill bharna, कल. दो, bank jaana, मंगलवार, १७ मार्च. तीन, school ki fees, शुक्रवार, १० अप्रैल. सही है?"

The tick saves all three ("तीनों याद रख लिए"), the cross discards all, and each card also has its **own** tick and cross to keep or drop just that task. "Tomorrow, call Rahul, pay my electricity bill, and complete 30% of my assignment" gives three cards, all for tomorrow.
- **Who splits:** with a Gemini key, Gemini splits the sentence, so even "kal bijli ka bill parso doctor ke paas" with no connector becomes two items. Without a key the rules split on *aur, phir, uske baad, and, then, ani, nantar*, and on commas between two clauses that each have content.
- **What stays together:** a number phrase such as "do hazar aur paanch sau" is never split.
- **Planning a day:** in "*Aaj* bijli ka bill bharna hai, phir bank jaana hai…", parts without their own date take the date spoken earlier in the same breath, never one spoken after.

## Postpone: move it, don't just tick or delete it

Other apps can only tick a task off or delete it. Real life often needs a third option: *not today*. Say it in any of the three languages ("kal pe daal do", "abhi nahi, kal", "udya var dhakal", "pudhe dhakal", "move it to tomorrow", "not today"), or tap the small arrow on any reminder card.

- **The new date:** a date in the sentence wins ("agle mangalwar kar do" → next Tuesday). *kal / udya / tomorrow* is +1 day, *do din baad* is +2, *agle hafte / pudhchya athavdyat* is +7. With no date it moves **one day from the item's current due date**, not from today.
- **Which item:** the one whose words were named ("bijli ka bill kal pe daal do"). If nothing is named, the open item due soonest. If two match equally, Yaad reads both and asks which.
- **No confirm card:** a postpone changes an existing item, so it is applied at once and spoken back. It never creates a reminder.
- **Counted:** each move adds to `postponeCount`. From the third move, listing the item says "यह तीन बार आगे बढ़ा चुके हैं".
- **Not a postpone:** "kal doctor ko call kar do" names something new, so it stays a new reminder. "bijli ka bill kal kar do" counts as a postpone only if that item already exists.

## Partial progress

> "aadha bhar diya, baaki agle hafte" · "tees pratishat ho gaya, baaki das tareekh ko"

Real life with money is rarely all-or-nothing. Yaad finds the item (by its words, otherwise the most recent open one), records the fraction, percentage or amount (30% of ₹2000 is ₹600), keeps it open and moves the remainder to the new date. Other assistants can only add a reminder or tick it off.

## Catching mistakes before they are saved

- **The read-back is the whole point.** On rural, dialectal Hindi, speech recognition gets roughly one word in four wrong. Yaad says the *resolved* date aloud ("कल, १३ मार्च, शुक्रवार"), not just the words it heard, so a mis-heard day is caught by ear.
- **The raw transcript is always shown** under the mic in small text, so a mis-hearing is visible, not silent.
- **Best of three:** the recogniser returns up to 3 alternatives. If the first parses to nothing useful but another does, that one is used.
- **Not sure? Ask again.** Under 3 characters, or recogniser confidence below 0.5, Yaad says "ठीक से सुनाई नहीं दिया, फिर से बोलिए" and reopens the mic.
- **Correct by voice** while the card is open, and Yaad reads the whole record again:
  - `naam galat hai, paani ka bill` replaces the name
  - `tareekh galat hai, parso` replaces the date
  - `das tareekh nahi, barah tareekh` replaces the date
  - `samay galat hai, shaam chhe baje` replaces the time
  - `doosra galat hai` / `dusra chukla` picks item 2 of several, then corrects that one
- **Correct by touch:** every field on the card (name, date, time, category) opens a small editor when tapped: a text box, the phone's own date and time pickers, a category list. The small pencil between the tick and the cross opens all fields at once.
- **Debuggable:** every parse is logged to the browser console and the server log with the transcript, which engine answered, and the final fields.

## Why words on buttons fail the premise

A button that says "हाँ · Haan" still has to be *read*. So Yaad has no words on any button:
- **Confirm card:** a big sage-green **tick**, a **cross** in muted brick red, and a small **pencil** between them.
- **Each reminder:** a **speaker** (hear it), an **arrow** (move to the next day), a **tick** (done) and a **bin** (delete, tap twice).
- **Header:** a **globe** for language.
- **Icons, not emoji:** every icon is a 24px inline SVG stroke icon drawn in `js/icons.js` (no icon library, no CDN, works offline). It inherits its colour from CSS, and every icon button has an `aria-label`.

Every button has an `aria-label` for screen readers. Everything the app *says* is also *shown*, and everything shown is also said, for a noisy room or a quiet one.

**The language is chosen by voice, not from a menu.** On first launch Yaad speaks "हिंदी के लिए, कहिए हिंदी · मराठीसाठी, म्हणा मराठी · For English, say English". The mic is already open while it speaks, so saying "मराठी" one second in switches at once. The screen shows only हिंदी · मराठी · English, each in its own script, as a fallback.

Once Hindi or Marathi is chosen, the interface is entirely in Devanagari, numerals included (*१० दिसंबर*, *₹२,०००*). There are no written example sentences to read; the globe button is labelled "भाषा बदलें / भाषा बदला / Change language" in the chosen language, and the first screen shows only the Yaad logo and the three language names. The typing box is hidden unless speech cannot work.

---

## Deploy (Render or Vercel)

- **Render:** a Node web service. Build `npm install`, start `npm start`. Render sets `PORT`.
- **Vercel:** `vercel.json` runs `server.js` as a Node function and bundles `index.html`, `css/`, `js/` and `lib/`.
- **The key:** add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`) as an environment variable in the dashboard. `.env` is never committed, so the deployed app does not see your local key. Without it, the deployed app runs on rules only.

## Architecture: rules own the dates

```
 browser                                               server (Express)
 ───────                                               ────────────────
 (mic) one button
   │ Web Speech API (hi-IN / mr-IN / en-IN), 3 alternatives
   │ low confidence → "phir se boliye"
   ▼
 transcript ── POST /api/parse {text, today, lang} ──▶ lib/pipeline.js
                                                        │
                       GEMINI_API_KEY set? ──yes──▶ ONE Gemini call (8 s timeout)
                                                    → { intent, scope, items[ {text, dateHint, timeHint, category, percentDone} ] }
                                                    Gemini owns: intent, splitting, varied phrasing
                                                        │
                                                        ▼
                                                    js/parser.js rules resolve date + time on EVERY item
                                                    and always win. dateHint is used only if its words
                                                    were actually spoken. Ungrounded items are dropped.
                       no key / error / timeout ───▶ js/parser.js rules do everything
                                                        │
 ◀──────────── { kind, scope, items, engine, source } ─┘
   │
   ├─ count / list → answered aloud (js/readback.js + js/i18n.js), nothing saved
   ├─ done         → item matched by its words, marked done
   └─ add / plan / partial → read back → tick / pencil / cross → js/store.js (localStorage)
```

**Why rules own the dates:**
1. **A wrong date costs money.** A model asked "when is it due?" will produce a plausible date when none was spoken. Gemini is never asked for a calendar date: it copies the spoken date words into `dateHint`, and the deterministic rules turn those words into a day. A rule-resolved date always wins.
2. **No date is better than an invented one.** If nothing date-like was said, the date is `null`, and the read-back says "तारीख नहीं बताई".
3. **Deterministic means testable.** Every rule ("das tareekh", "agle mangalwar", "udya", "mahine ke end tak"…) is tested against a fixed date.
4. **It works with no key, offline and free.** If the server is unreachable, the same `parser.js` runs in the browser.

| File | Role |
|---|---|
| `lib/pipeline.js` | The pipeline: the Gemini prompt and call, merging Gemini's structure with rule-owned dates, fallback to rules. |
| `js/parser.js` | Deterministic rules for Hindi, Marathi and English: dates, times, amounts, categories, repeats, partial progress, splitting, keyword-set query detection, DONE matching across scripts, voice corrections. Runs in the browser and Node. |
| `js/i18n.js` | Every word shown or spoken, in `hi` / `mr` / `en`, plus Devanagari numerals. A jsdom test renders the real page in Hindi and Marathi and fails if any Latin letter or ASCII digit is visible. |
| `js/icons.js` | Every icon, as inline SVG strings (24px, stroke 1.75, `currentColor`). |
| `js/readback.js` | Builds every spoken sentence: read-backs, counts, lists, "which one?". |
| `js/voice.js` | Speech in and out; push-to-talk; up to 3 alternatives; listens while the language menu speaks. |
| `js/store.js` | localStorage persistence, partial progress (amount and percent). |
| `js/app.js` | Intent handling, confirm card, tap / pencil / voice editing, language menu, UI. |
| `server.js` | Static files, `GET /api/status`, `POST /api/parse`. The key never leaves the server. Serves only `/`, `/css`, `/js`. |
| `test/*.test.js` | `node:test` suites: dates, languages, intents, queries, splitting, corrections, pipeline (with a fake Gemini), i18n parity, the no-key server gate. |

---

## Honest scope: what is not built yet

- **No alarms when the app is closed.** Reminders are stored, shown (overdue in red) and read out on request, but nothing rings by itself yet. Next: a PWA with notifications, or a missed-call / IVR reminder for basic phones.
- **Speech recognition is the browser's.** Chrome or Edge only, needs internet. Accuracy on rural dialects is the weakness the read-back, the visible transcript and the corrections exist to catch, not something this app fixes.
- **The Gemini path is tested against a fake Gemini, not live.** The tests prove the merge rules (rules beat Gemini on dates; timeouts and bad JSON fall back). Real Gemini output quality on dialect speech has not been measured.
- **Three languages, uneven depth.** Hindi has the fullest rule vocabulary; Marathi covers dates, times, categories, queries and partial progress; English covers common phrasing. Marathi voices are rare on phones, so Marathi may be spoken with a Hindi voice (the screen says so).
- **The language menu listens while it speaks,** so a device without echo cancellation can hear the menu itself. Transcripts containing the prompt's own words are ignored, and a half-heard word must hold still for about half a second. That narrows the risk without removing it.
- **Confidence is only as good as the browser's.** Some browsers report confidence 0 for everything. Yaad treats 0 as "not reported" rather than "low", so on those browsers the 0.5 threshold never fires.
- **DONE matching is by shared words and category, not meaning.** When unsure it asks "which one?" rather than guessing, and when nothing matches it changes nothing.
- **One device, no backup.** Data lives in the browser's localStorage, with no sync or family sharing yet.
- **Not yet tested with real users.** Field testing with people who do not read is the next real step.
