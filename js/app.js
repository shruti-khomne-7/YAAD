/*
 * Yaad app: ONE BUTTON, MANY INTENTS.
 *
 *   press mic -> speak -> best of 3 alternatives -> POST /api/parse
 *     (server: one Gemini call for intent + splitting if a key is set; rules own dates;
 *      rules alone otherwise. If the server is unreachable the same rules run here.)
 *   -> language | count | list | done | partial | plan | add
 *
 * Nothing is ever saved without ✓ or a spoken "haan". Any field on the confirm card
 * can be corrected by tapping it, with ✏️, or by voice ("tareekh galat hai, parso"),
 * after which the whole record is read back again.
 * Every word comes from js/i18n.js; every sentence from js/readback.js.
 */
(function () {
  'use strict';

  const P = window.YaadParser;
  const S = window.YaadStore;
  const V = window.YaadVoice;
  const I = window.YaadI18n;
  const R = window.YaadReadback;
  const ICONS = window.YaadIcons;

  const LANG_KEY = 'yaad.lang';
  let lang = loadLang();               // null on first run
  const L = () => I.t(lang || I.DEFAULT);
  const lookup = (path) => path.split('.').reduce((o, k) => (o ? o[k] : undefined), L());
  const num = (s) => I.digits(s, lang || I.DEFAULT);
  const today = () => P.todayIso();

  const $ = (id) => document.getElementById(id);
  const el = {
    appName: $('app-name'), warn: $('warn'), langBtn: $('btn-lang'),
    langScreen: $('lang-screen'),
    mic: $('mic'), micLabel: $('mic-label'), msg: $('msg'), heard: $('heard'),
    confirm: $('confirm'), cIcon: $('c-icon'), cCat: $('c-cat'), cTitle: $('c-title'),
    cFields: $('c-fields'), cNote: $('c-note'), cQ: $('c-q'),
    yes: $('btn-yes'), edit: $('btn-edit'), no: $('btn-no'), replay: $('btn-replay'),
    groups: $('groups'),
    today: $('btn-today'),
    form: $('type-form'), input: $('type-input'), typeReason: $('type-reason')
  };

  const state = {
    phase: 'idle',        // idle | listening | thinking | speaking | confirm
    proposal: null,       // waits for yes / no: { kind: add|plan|partial|switch|choose, ... }
    tries: 0,
    failures: 0,          // speech-recognition failures in a row
    lowConf: 0,           // "didn't hear clearly" retries in a row
    typingReason: null,   // why the typing box is visible (null = hidden)
    noLangAsk: false,
    status: null,
    editing: null,        // { idx, field } inline editor on the confirm card
    editAll: false,       // pencil button: full edit form open
    editTarget: null,     // item index chosen by voice ("doosra galat hai")
    pendingCorrection: null
  };

  // Every user action bumps this. Async steps that finish after a newer action
  // started simply stop, so a tap on ✓ always wins over a pending listen.
  let flow = 0;

  // ------------------------------------------------------------------ language

  function loadLang() {
    try { const l = localStorage.getItem(LANG_KEY); return I.LANGS.includes(l) ? l : null; }
    catch (_) { return null; }
  }

  function saveLang(l) {
    try { localStorage.setItem(LANG_KEY, l); } catch (_) { /* in-memory only */ }
  }

  function applyLanguage() {
    const cur = lang || I.DEFAULT;
    document.documentElement.lang = cur;
    document.title = L().appName;
    el.appName.textContent = L().appName;
    document.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = lookup(n.dataset.i18n) || ''; });
    document.querySelectorAll('[data-i18n-aria]').forEach((n) => {
      const v = lookup(n.dataset.i18nAria) || '';
      n.setAttribute('aria-label', v);
      n.setAttribute('title', v);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((n) => { n.placeholder = lookup(n.dataset.i18nPlaceholder) || ''; });
    document.querySelectorAll('.lang-btn').forEach((b) => { b.textContent = I.t(b.dataset.lang).langName; });
    if (state.typingReason) el.typeReason.textContent = L().ui[state.typingReason];
    renderStatus();
    setPhase(state.phase);
    render();
    if (state.proposal) renderConfirm(state.proposal);
  }

  const pause = (ms) => new Promise((r) => setTimeout(r, ms));

  /*
   * Spoken language menu. The mic opens AT THE SAME TIME as the first prompt.
   * The moment "hindi" / "marathi" / "english" is heard, speech is cancelled and
   * the language switches. The menu never has to finish.
   */
  async function runLanguageMenu(my) {
    el.langScreen.hidden = false;
    document.body.classList.add('choosing');
    let chosen = false;
    let stream = null;
    let restarts = 0;
    let seq = 0;          // bumps on every transcript, so a stale interim timer does nothing

    const live = () => !chosen && my === flow;
    const accept = (l) => {
      if (!live()) return;
      chosen = true;
      if (stream) stream.stop();
      V.stopSpeaking();
      chooseLanguage(l);
    };
    const onSegment = (text, isFinal) => {
      if (!live()) return;
      const mine = ++seq;
      const l = P.matchLanguageReply(text);
      if (!l) return;
      if (isFinal) return accept(l);
      // An interim "मराठी" is accepted once it has stayed put for a moment, so the
      // menu's own "हिंदी के लिए…" (echo) gets the chance to grow and be rejected.
      setTimeout(() => { if (seq === mine) accept(l); }, 450);
    };
    const startStream = () => {
      if (!live() || !V.canListen()) return;
      stream = V.listenStream(I.DEFAULT, onSegment);
      if (!stream) return;
      stream.onend = (err) => {
        if (!live()) return;
        stream = null;
        if (err === 'not-allowed' || err === 'service-not-allowed') return; // the big buttons remain
        if (restarts++ < 12) startStream();
      };
    };

    startStream();
    for (let round = 0; round < 2; round++) {
      for (const l of I.LANGS) {
        if (!live()) return;
        await V.speak(I.t(l).menuPrompt, l);
        if (!live()) return;
        await pause(350);
      }
    }
    await pause(5000);           // a last chance to answer after the second round
    if (!live()) return;
    if (stream) stream.stop();
    return chooseLanguage(I.DEFAULT); // never get stuck: Hindi
  }

  function openLanguageMenu() {
    const my = ++flow;
    V.stop(); V.stopSpeaking();
    return runLanguageMenu(my);
  }

  async function chooseLanguage(l) {
    const my = ++flow;
    V.stop(); V.stopSpeaking();
    lang = l;
    saveLang(l);
    el.langScreen.hidden = true;
    document.body.classList.remove('choosing');
    applyLanguage();
    await say(L().langChosen);
    if (my !== flow) return;
    show('');
  }

  // ------------------------------------------------------------------ helpers

  function setPhase(p) {
    state.phase = p;
    document.body.dataset.phase = p;
    const U = L().ui;
    const labels = { idle: U.micIdle, listening: U.micListening, thinking: U.micThinking, speaking: U.micSpeaking, confirm: U.micConfirm };
    el.micLabel.textContent = labels[p] || U.micIdle;
    el.mic.setAttribute('aria-pressed', p === 'listening' ? 'true' : 'false');
  }

  function show(text) { el.msg.textContent = num(text || ''); }

  // Each task keeps the language it was spoken in (mr | hi | en).
  function taskLang(item) {
    return (item && item.lang) || P.detectTaskLang((item && (item.title || item.text)) || '', lang || I.DEFAULT);
  }

  // Run fn with `lang` temporarily set to l: every L(), num() and R.*(…, lang) inside
  // then speaks and renders in that one language. say() reads the language
  // synchronously, so a spoken reply started inside stays in that language.
  function inLang(l, fn) {
    const saved = lang;
    lang = l || saved;
    try { return fn(); } finally { lang = saved; }
  }

  // Say it AND show it.
  async function say(text) {
    text = num(text);
    show(text);
    const prev = state.phase;
    if (prev !== 'confirm') setPhase('speaking');
    await V.speak(text, lang || I.DEFAULT);
    if (state.phase === 'speaking') setPhase(prev === 'speaking' ? 'idle' : prev);
  }

  // The raw transcript is always shown under the mic, so a mis-hearing is visible.
  function heard(text) {
    el.heard.textContent = text ? '“' + text + '”' : '';
    el.heard.hidden = !text;
  }

  function clearProposal() {
    state.proposal = null;
    state.editing = null;
    state.editAll = false;
    state.editTarget = null;
    state.pendingCorrection = null;
    el.confirm.hidden = true;
  }

  // The typing box is hidden unless speech is unavailable or failed twice.
  function showTyping(reasonKey) {
    state.typingReason = reasonKey;
    el.typeReason.textContent = L().ui[reasonKey];
    el.form.hidden = false;
    document.body.classList.add('typing');
  }

  function speechFailed(err) {
    if (err === 'aborted') return;
    state.failures++;
    if (err === 'not-allowed' || err === 'service-not-allowed' || state.failures >= 2) showTyping('typeReasonFailed');
  }

  // Every parse is logged, so a demo can be debugged from the console.
  function logParse(transcript, result) {
    console.info('[yaad] parse', {
      transcript,
      engine: result.engine || 'rules',
      source: result.source,
      kind: result.kind,
      scope: result.scope || null,
      items: (result.items || []).map((i) => ({
        text: i.text, date: i.date, time: i.time, category: i.category, repeat: i.repeat,
        amount: i.amount, partial: i.partial, dateRule: i.dateRule
      }))
    });
  }

  // ------------------------------------------------------------------ parsing

  async function parseOnServer(text) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);   // the server itself gives Gemini 8 s
    try {
      const r = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, today: today(), lang: lang || I.DEFAULT }),
        signal: ctrl.signal
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (_) {
      // Server unreachable: the same rules run right here in the browser.
      const local = P.route(text, { today: today() });
      local.engine = 'rules';
      local.source = 'rules (in browser, server unreachable)';
      return local;
    } finally {
      clearTimeout(t);
    }
  }

  // Of up to 3 recognition alternatives, use the first one that parses into something.
  function bestAlternative(res) {
    const alts = res.alternatives && res.alternatives.length ? res.alternatives : [{ text: res.text, confidence: res.confidence }];
    const opts = { today: today() };
    if (P.isUseful(alts[0].text, opts)) return alts[0];
    return alts.slice(1).find((a) => P.isUseful(a.text, opts)) || alts[0];
  }

  // ------------------------------------------------------------------ the loop

  async function onMic() {
    if (state.phase === 'listening') { // second tap = stop listening
      flow++;
      V.stop();
      setPhase(state.proposal ? 'confirm' : 'idle');
      return;
    }
    V.stopSpeaking();
    if (!V.canListen()) {
      showTyping('typeReasonUnsupported');
      await say(L().say.noMicBrowser);
      el.input.focus();
      return;
    }
    if (state.proposal) return listenForAnswer(++flow);
    return listenForNew(++flow);
  }

  async function listenForNew(my) {
    setPhase('listening');
    show(L().ui.speakNow);
    const res = await V.listenOnce((t) => { if (my === flow) heard(t); }, lang);
    if (my !== flow) return;
    setPhase('idle');
    if (res.error) return handleListenError(res.error);
    state.failures = 0;

    // Too short, or the recogniser itself is unsure: do not guess, ask again.
    // (confidence 0 means "not reported" and is not treated as low.)
    const first = (res.alternatives && res.alternatives[0]) || { text: res.text, confidence: res.confidence };
    if (first.text.trim().length < 3 || (first.confidence > 0 && first.confidence < 0.5)) {
      heard(first.text);
      console.info('[yaad] low confidence, not parsed', first);
      if (state.lowConf++ < 2) {
        await say(L().say.lowConfidence);
        if (my !== flow) return;
        return listenForNew(my);
      }
      state.lowConf = 0;
      return say(L().say.lowConfidence);
    }
    state.lowConf = 0;
    const pick = bestAlternative(res);
    if (pick.text !== first.text) console.info('[yaad] used alternative', { heard: first.text, used: pick.text });
    heard(pick.text);
    return handleText(pick.text, my);
  }

  async function handleListenError(err) {
    speechFailed(err);
    if (err === 'aborted') return;
    if (err === 'not-allowed' || err === 'service-not-allowed') return say(L().say.micDenied);
    if (err === 'network') return say(L().say.needInternet);
    return say(L().say.nothingHeard);
  }

  // Every utterance (spoken or typed) comes through here.
  async function handleText(text, my, opts) {
    opts = opts || {};
    my = my || ++flow;
    text = String(text || '').trim();
    if (!text) return;
    heard(text);
    const p = state.proposal;

    // A pending "which one?" accepts "ek" / "doosra" / the item's words.
    if (p && p.kind === 'choose') {
      const yn = P.yesNo(text);
      if (yn === 'no') { clearProposal(); setPhase('idle'); return say(L().say.cancelled); }
      let idx = P.pickOrdinal(text);
      if (idx === null) {
        const m = P.pickItem(text, p.candidates);
        if (m.status === 'one') idx = p.candidates.indexOf(m.item);
      }
      if (idx !== null && p.candidates[idx]) return choose(idx);
    }

    // Corrections come BEFORE yes / no: "das tareekh nahi, barah tareekh" contains a "nahi".
    if (p && ['add', 'plan', 'partial'].includes(p.kind)) {
      if (state.pendingCorrection) {
        const idx = P.pickOrdinal(text);
        if (idx !== null) {
          const corr = Object.assign({}, state.pendingCorrection, { target: idx });
          state.pendingCorrection = null;
          return applyVoiceCorrection(corr, my);
        }
      }
      const corr = P.parseCorrection(text, { today: today() });
      if (corr) return applyVoiceCorrection(corr, my);
      // A bare "doosra" / "pehla" picks that item to correct next.
      const ord = P.pickOrdinal(text);
      if (ord !== null && text.split(/\s+/).length <= 2 && P.yesNo(text) === null) {
        return applyVoiceCorrection({ target: ord, field: null, value: null }, my);
      }
    }

    // While something waits for ✓ / ✗, a plain haan / nahin answers it.
    if (p && p.kind !== 'choose') {
      const yn = P.yesNo(text);
      if (yn) return answer(yn);
    }

    if (P.isLanguageCommand(text)) return openLanguageMenu();

    // While a card is open, something that parses to nothing useful must never
    // replace what is waiting for ✓. Keep the card and ask again.
    if (p && ['add', 'plan', 'partial'].includes(p.kind) && !P.isUseful(text, { today: today() })) {
      await say(L().say.editNotUnderstood);
      if (my === flow && V.canListen()) return listenForAnswer(my);
      return;
    }

    // Safety net: Hindi chosen but clearly Marathi spoken (or the reverse).
    const other = (!opts.skipLang && !state.noLangAsk) ? P.suggestLanguage(text, lang) : null;
    if (other) {
      return propose({ kind: 'switch', target: other, text }, I.fmt(L().askSwitch, { lang: L().langNames[other] }), my);
    }

    // Intent FIRST: the server pipeline decides (Gemini + rules, or rules alone).
    setPhase('thinking');
    show(L().ui.micThinking);
    const routed = await parseOnServer(text);
    if (my !== flow) return;
    logParse(text, routed);
    setPhase(state.proposal ? 'confirm' : 'idle');
    const items = routed.items || [];

    switch (routed.kind) {
      case 'language': return openLanguageMenu();
      // Questions and "done" never create a reminder.
      case 'count':
      case 'list': {
        const ql = P.detectTaskLang(text, lang || I.DEFAULT);
        const own = S.all().filter((i) => taskLang(i) === ql);
        return inLang(ql, () => speakAnswer(routed.kind === 'count'
          ? R.answerCount(own, today(), lang, routed.scope)
          : R.answerQuery(routed.scope || routed.intent || 'today', own, today(), lang)));
      }
      case 'done': return handleDone(routed.matchText || text, my);
      // POSTPONE changes an existing item: applied at once and spoken, no confirm card.
      case 'postpone': return handlePostpone(routed, text, my);
      case 'progress': return handleProgress(routed, text, my);
      case 'partial': return handlePartial(items[0] || P.parse(text, { today: today() }), text, my);
      default:
        // "bijli ka bill kal kar do": a postpone if those words name an existing item.
        {
          const moved = P.confirmPostpone(routed, S.all());
          if (moved.kind === 'postpone') return handlePostpone(moved, text, my);
        }
        if (!items.length) return say(L().say.nothingHeard);
        {
          const tl = taskLang(items[0]);
          items.forEach((it) => { it.lang = tl; });   // one utterance, one language
          if (items.length > 1) return propose({ kind: 'plan', items, lang: tl, source: routed.source }, inLang(tl, () => R.confirmShortMany(items, lang)), my);
          return propose({ kind: 'add', parsed: items[0], lang: tl, source: routed.source }, inLang(tl, () => R.confirmShort(items[0], today(), lang)), my);
        }
    }
  }

  function speakAnswer(text) {
    const my = ++flow;
    V.stop();
    setPhase(state.proposal ? 'confirm' : 'idle');
    return say(text).then(() => { if (my === flow && state.phase === 'speaking') setPhase('idle'); });
  }

  // DONE: "bijli ka bill ho gaya" -> find it by its words, mark it, "हो गया".
  async function handleDone(text, my) {
    const pick = P.pickItem(text, S.all());
    if (pick.status === 'one') return markDone(pick.item);
    if (pick.status === 'many') {
      return propose({ kind: 'choose', action: 'done', candidates: pick.candidates }, R.chooseText(pick.candidates, lang), my);
    }
    setPhase('idle');
    return say(pick.status === 'nowords' ? L().say.doneWhich : L().say.doneNotFound);
  }

  function markDone(item) {
    flow++;
    clearProposal();
    setPhase('idle');
    const updated = S.markDone(item.id, P.addDays, P.addMonths);
    render();
    if (updated && updated.status !== 'done' && updated.date) {
      return inLang(taskLang(item), () => say(I.fmt(L().say.doneNext, { date: R.dateLong(updated.date, today(), lang).text })));
    }
    return inLang(taskLang(item), () => say(L().say.doneWell));
  }

  // POSTPONE: "bijli ka bill kal pe daal do", "aage badha do", "not today".
  // A named date wins; otherwise +1 day from the item's CURRENT due date.
  async function handlePostpone(routed, text, my) {
    const pick = P.pickForPostpone(routed.matchText || text, S.all());
    if (pick.status === 'one') return applyPostpone(pick.item, routed.newDate, routed.shiftDays);
    if (pick.status === 'many') {
      return propose({ kind: 'choose', action: 'postpone', newDate: routed.newDate || null, shiftDays: routed.shiftDays || null, candidates: pick.candidates },
        R.chooseText(pick.candidates, lang), my);
    }
    setPhase('idle');
    return say(L().say.postponeNotFound);
  }

  function applyPostpone(item, newDate, shiftDays) {
    flow++;
    clearProposal();
    setPhase('idle');
    const date = P.postponeDate(item, newDate, today(), shiftDays);
    S.postpone(item.id, date);
    console.info('[yaad] postponed', { title: item.title, from: item.date, to: date });
    render();
    return inLang(taskLang(item), () => say(R.postponedText(item, date, today(), lang)));
  }

  // PARTIAL: "tees pratishat ho gaya, baaki das tareekh ko"
  // PARTIAL: "I've completed 30% of my homework, I'll finish the rest tomorrow".
  // Updates the matching OPEN task at once (progress + new deadline). Never creates a task.
  async function handlePartial(parsed, text, my) {
    const open = S.all().filter((i) => i.status !== 'done');
    if (!open.length) { setPhase('idle'); return say(L().say.doneNotFound); }
    const pick = P.pickItem(text, open);
    if (pick.status === 'one') return applyPartial(pick.item, parsed);
    if (pick.status === 'nowords') return applyPartial(S.mostRecentOpen(parsed.category) || open[0], parsed);
    // two match, or a task was named that is not on the list: ask which one
    const candidates = pick.status === 'many' ? pick.candidates : open.slice(0, 5);
    return propose({ kind: 'choose', action: 'partial', parsed, candidates },
      pick.status === 'many' ? R.chooseText(candidates, lang) : L().say.whichTask, my);
  }

  function applyPartial(item, parsed) {
    flow++;
    clearProposal();
    setPhase('idle');
    const pp = parsed.partial;
    const amountDone = R.describePartial(pp, item, today(), lang).amountDone || null;
    S.markPartial(item.id, { amountDone, fraction: pp.fraction, percent: pp.percent, newDate: pp.newDate, note: parsed.text });
    console.info('[yaad] partial', { title: item.title, percent: pp.percent, newDate: pp.newDate });
    render();
    return inLang(taskLang(item), () => say(pp.percent ? R.partialSetText(pp.percent, pp.newDate, today(), lang) : L().partial.some));
  }

  // PROGRESS: "change progress to 60". Named task, or the one due soonest.
  async function handleProgress(routed, text, my) {
    const pick = P.pickForPostpone(text, S.all());
    if (pick.status === 'one') return applyProgress(pick.item, routed.percent);
    if (pick.status === 'many') {
      return propose({ kind: 'choose', action: 'progress', percent: routed.percent, candidates: pick.candidates }, R.chooseText(pick.candidates, lang), my);
    }
    setPhase('idle');
    return say(L().say.doneNotFound);
  }

  function applyProgress(item, percent) {
    flow++;
    clearProposal();
    setPhase('idle');
    S.setProgress(item.id, percent);
    render();
    return inLang(taskLang(item), () => say(R.progressSetText(percent, lang)));
  }

  // Tick or cross on ONE card of several: save or discard just that task.
  function resolveOne(idx, keep) {
    const p = state.proposal;
    if (!p || p.kind !== 'plan' || !p.items[idx]) return;
    flow++; V.stop(); V.stopSpeaking();
    const [item] = p.items.splice(idx, 1);
    if (keep) { S.add(item); render(); }
    state.editing = null;
    if (!p.items.length) { clearProposal(); setPhase('idle'); }
    else { p.readText = readFor(p); renderConfirm(p); }
    return inLang(p.lang, () => say(keep ? R.savedMessage(1, lang) : L().say.cancelled));
  }

  function choose(idx) {
    const p = state.proposal;
    const item = p.candidates[idx];
    flow++;
    V.stop(); V.stopSpeaking();
    clearProposal();
    if (p.action === 'done') return markDone(item);
    if (p.action === 'postpone') return applyPostpone(item, p.newDate, p.shiftDays);
    if (p.action === 'progress') return applyProgress(item, p.percent);
    return applyPartial(item, p.parsed);
  }

  async function propose(proposal, readText, my) {
    proposal.readText = readText;
    state.proposal = proposal;
    state.tries = 0;
    state.editing = null;
    state.editAll = false;
    state.editTarget = null;
    state.pendingCorrection = null;
    renderConfirm(proposal);
    setPhase('confirm');
    await inLang(proposal.lang, () => say(readText));
    if (my !== flow) return;
    if (V.canListen()) return listenForAnswer(my);
  }

  // One short listen for the answer (or a correction), right after the read-back.
  async function listenForAnswer(my) {
    setPhase('listening');
    const res = await V.listenOnce((t) => { if (my === flow) heard(t); }, lang);
    if (my !== flow) return;
    setPhase('confirm');
    if (res.error) {
      if (res.error === 'aborted') return;
      speechFailed(res.error);
      state.tries++;
      if (state.tries < 2 && res.error === 'no-speech') {
        await say(state.proposal && state.proposal.kind === 'choose' ? L().say.chooseAsk : L().say.sayYesNo);
        if (my !== flow) return;
        return listenForAnswer(my);
      }
      return say(L().say.buttonsHint);
    }
    state.failures = 0;
    heard(res.text);
    const p = state.proposal;
    if (p && p.kind === 'choose') return handleText(res.text, my);
    if (state.pendingCorrection || P.parseCorrection(res.text, { today: today() })) return handleText(res.text, my);
    const yn = P.yesNo(res.text);
    if (yn) return answer(yn);
    // Not a yes/no. A longer sentence is a new request or a question: handle it fresh.
    if (res.text.split(/\s+/).length > 2) {
      const q = P.detectQueryFull(res.text);
      if (!q) clearProposal();
      return handleText(res.text, my);
    }
    state.tries++;
    if (state.tries < 2) {
      await say(L().say.notUnderstood);
      if (my !== flow) return;
      return listenForAnswer(my);
    }
    return say(L().say.buttonsHint);
  }

  async function answer(yn) {
    const my = ++flow;
    V.stop();
    V.stopSpeaking();
    const p = state.proposal;
    if (!p) return;
    clearProposal();
    setPhase('idle');

    if (p.kind === 'choose') return say(L().say.cancelled); // only "no" is offered here

    if (p.kind === 'switch') {
      if (yn === 'yes') {
        lang = p.target;
        saveLang(lang);
        applyLanguage();
        await say(L().langChosen);
      } else {
        state.noLangAsk = true;
        await say(I.fmt(L().say.keepLang, { lang: L().langNames[lang] }));
      }
      if (my !== flow) return;
      return handleText(p.text, my, { skipLang: true });
    }

    if (yn === 'yes') {
      let n = 1;
      if (p.kind === 'partial') {
        S.markPartial(p.target.id, {
          amountDone: p.amountDone || null,
          fraction: p.parsed.partial.fraction,
          percent: p.parsed.partial.percent,
          newDate: p.parsed.partial.newDate,
          note: p.parsed.text
        });
      } else if (p.kind === 'plan') {
        p.items.forEach((it) => S.add(it));
        n = p.items.length;
      } else {
        S.add(p.parsed);
      }
      console.info('[yaad] saved', p.kind, n);
      render();
      heard('');
      return inLang(p.lang, () => say(R.savedMessage(n, lang)));
    }

    await say(L().say.retry);
    if (my !== flow) return;
    if (V.canListen()) return listenForNew(my);
    el.input.focus();
  }

  // ------------------------------------------------------------------ editing

  function proposalItems(p) {
    if (p.kind === 'add') return [p.parsed];
    if (p.kind === 'plan') return p.items;
    return [];
  }

  function setProposalItem(p, idx, item) {
    if (p.kind === 'add') p.parsed = item;
    else if (p.kind === 'plan') p.items[idx] = item;
  }

  function readFor(p) {
    return inLang(p.lang, () => readForIn(p));
  }

  function readForIn(p) {
    if (p.kind === 'add') return R.confirmShort(p.parsed, today(), lang);
    if (p.kind === 'plan') return R.confirmShortMany(p.items, lang);
    if (p.kind === 'partial') {
      const read = R.describePartial(p.parsed.partial, p.target, today(), lang);
      p.amountDone = read.amountDone;
      return read.text;
    }
    return p.readText;
  }

  // Apply one edit, redraw, and speak the corrected record. Spoken corrections then
  // listen for ✓ again; tapped edits wait for a tap.
  async function applyEdit(idx, field, value, my, spoken) {
    const p = state.proposal;
    if (!p) return;
    if (p.kind === 'partial') {
      if (field === 'date') p.parsed.partial.newDate = value || null;
    } else {
      const items = proposalItems(p);
      if (!items[idx]) return;
      setProposalItem(p, idx, P.applyCorrection(items[idx], { field, value }));
    }
    console.info('[yaad] edited', { idx, field, value });
    p.readText = readFor(p);
    renderConfirm(p);
    setPhase('confirm');
    my = my || ++flow;
    await inLang(p.lang, () => say(p.readText));
    if (my !== flow) return;
    if (spoken && V.canListen()) return listenForAnswer(my);
  }

  // "naam galat hai, ..." / "das tareekh nahi, barah tareekh" / "doosra galat hai"
  async function applyVoiceCorrection(corr, my) {
    const p = state.proposal;
    const again = async (key) => {
      await say(L().say[key]);
      if (my === flow && V.canListen()) return listenForAnswer(my);
    };
    if (p.kind === 'partial') {
      if (corr.field === 'date' && corr.value) return applyEdit(0, 'date', corr.value, my, true);
      return again('editNotUnderstood');
    }
    const items = proposalItems(p);
    let target = corr.target !== null && corr.target !== undefined ? corr.target
      : (state.editTarget !== null ? state.editTarget : (items.length === 1 ? 0 : null));
    if (target !== null && target >= items.length) return again('editNotUnderstood');

    if (!corr.field) { // "doosra galat hai": remember which one, ask what to change
      if (target === null) return again('editNotUnderstood');
      state.editTarget = target;
      renderConfirm(p);
      await say(I.fmt(L().say.editWhat, { item: num(target + 1) + ', ' + R.titleOf(items[target], lang) }));
      if (my === flow && V.canListen()) return listenForAnswer(my);
      return;
    }
    if (target === null) { // several items and no target yet
      state.pendingCorrection = corr;
      return again('editWhich');
    }
    if (!corr.value) return again('editNotUnderstood');
    state.editTarget = target;
    return applyEdit(target, corr.field, corr.value, my, true);
  }

  // ------------------------------------------------------------------ rendering

  function node(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  // Icons are inline SVG from js/icons.js (decorative; the button carries the aria-label).
  function iconEl(name, size, cls) {
    const span = node('span', 'ic' + (cls ? ' ' + cls : ''));
    span.innerHTML = ICONS.svg(name, size || 24);
    return span;
  }

  // Categories are marked with a small rose dot (brick when overdue), never an emoji.
  function dot(cls) { const d = node('span', 'dot' + (cls ? ' ' + cls : '')); d.setAttribute('aria-hidden', 'true'); return d; }

  function withIcon(cls, name, text) {
    const n = node('span', cls);
    n.append(iconEl(name, 16), node('span', '', text));
    return n;
  }

  function setCardIcon(name) {
    el.cIcon.innerHTML = '';
    el.cIcon.append(name ? iconEl(name, 22) : dot('dot-lg'));
  }

  // An input for one field of one item: text, native date / time picker, or category list.
  function fieldInput(field, item, onChange) {
    let input;
    if (field === 'category') {
      input = node('select', 'edit-input');
      P.CATEGORIES.forEach((c) => {
        const o = node('option', '', R.catName(c, lang));
        o.value = c;
        if (item.category === c) o.selected = true;
        input.append(o);
      });
    } else {
      input = node('input', 'edit-input');
      input.type = field === 'date' ? 'date' : field === 'time' ? 'time' : 'text';
      input.value = field === 'title' ? (item.title || item.text || '') : (item[field] || '');
      if (field === 'title') input.maxLength = 200;
    }
    input.setAttribute('aria-label', L().ui[{ title: 'fieldTitle', date: 'fieldDate', time: 'fieldTime', category: 'fieldCategory' }[field]]);
    input.addEventListener('change', () => onChange(input.value));
    if (field === 'title') input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
    return input;
  }

  function fieldDisplay(field, item) {
    const U = L().ui;
    if (field === 'title') return item.title || item.text || '';
    if (field === 'date') return item.date ? R.dateLong(item.date, today(), lang).text : U.noDateSaid;
    if (field === 'time') return item.time ? R.timeText(item.time, lang) : '—';
    if (field === 'category') return R.catName(item.category, lang);
    return '';
  }

  const FIELD_LABEL = { title: 'fieldTitle', date: 'fieldDate', time: 'fieldTime', category: 'fieldCategory' };

  // A tappable field row: tap -> inline editor for just that field.
  function fieldRow(idx, field, item, cls) {
    const U = L().ui;
    const editing = state.editing && state.editing.idx === idx && state.editing.field === field;
    const row = node('div', 'field editable' + (cls ? ' ' + cls : '') + (editing ? ' is-editing' : ''));
    row.append(node('span', 'field-label', U[FIELD_LABEL[field]]));
    if (editing) {
      const input = fieldInput(field, item, (v) => { state.editing = null; applyEdit(idx, field, v); });
      row.append(input);
      setTimeout(() => { try { input.focus(); if (input.showPicker && field !== 'title' && field !== 'category') input.showPicker(); } catch (_) { /* not all browsers */ } }, 0);
    } else {
      row.append(node('span', 'field-value', num(fieldDisplay(field, item))), iconEl('pencil', 14, 'field-pen'));
      row.tabIndex = 0;
      row.setAttribute('role', 'button');
      const open = () => { state.editing = { idx, field }; renderConfirm(state.proposal); };
      row.addEventListener('click', open);
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    }
    return row;
  }

  // ✏️: every field of an item as inputs at once.
  function fullForm(idx, item) {
    const box = node('div', 'edit-form');
    ['title', 'date', 'time', 'category'].forEach((f) => {
      const lab = node('label', 'edit-field');
      lab.append(node('span', 'field-label', L().ui[FIELD_LABEL[f]]), fieldInput(f, item, (v) => applyEdit(idx, f, v)));
      box.append(lab);
    });
    return box;
  }

  function listRow(i, it, when, onTap) {
    const row = node(onTap ? 'button' : 'div', 'multi-row' + (onTap ? ' pickable' : '') +
      (state.editTarget === i ? ' targeted' : ''));
    if (onTap) {
      row.type = 'button';
      row.addEventListener('click', onTap);
    }
    row.append(
      node('span', 'multi-num', num(i + 1)),
      dot('multi-dot'),
      node('span', 'multi-title', R.titleOf(it, lang))
    );
    if (when !== null) row.append(node('span', 'multi-when' + (when ? '' : ' missing'), when || L().ui.noDateSaid));
    return row;
  }

  function renderConfirm(p) {
    const cl = p.lang || (p.target && taskLang(p.target)) || lang;
    return inLang(cl, () => {
      // the card's own buttons are named in the card's language too
      el.cQ.textContent = L().ui.confirmQuestion;
      [[el.yes, 'yes'], [el.no, 'no'], [el.edit, 'edit'], [el.replay, 'replay']].forEach(([b, k]) => {
        b.setAttribute('aria-label', L().aria[k]);
        b.setAttribute('title', L().aria[k]);
      });
      renderConfirmIn(p);
    });
  }

  function renderConfirmIn(p) {
    const U = L().ui;
    const t0 = today();
    el.cFields.innerHTML = '';
    el.cNote.textContent = '';
    el.cTitle.textContent = '';      // nothing from the previous card may linger, even hidden
    el.cTitle.hidden = false;
    el.yes.hidden = false;
    el.edit.hidden = false;
    el.cQ.hidden = true;           // the question is spoken; the buttons answer it

    if (p.kind === 'switch') {
      setCardIcon('globe');
      el.cCat.textContent = I.t(p.target).langName;
      el.cTitle.textContent = '“' + p.text + '”';
      el.edit.hidden = true;
    } else if (p.kind === 'choose') {
      // "Which one?" — tap a row, or say "ek" / "do". Only ✗ (cancel) below.
      setCardIcon('help');
      el.cCat.textContent = R.count(p.candidates.length, lang);
      el.cTitle.hidden = true;
      el.yes.hidden = true;
      el.edit.hidden = true;
      el.cQ.hidden = true;
      p.candidates.forEach((it, i) => {
        const row = listRow(i, it, it.date ? R.dateShort(it.date, t0, lang) : '', () => choose(i));
        row.setAttribute('aria-label', L().aria.pick + ' ' + num(i + 1));
        el.cFields.append(row);
      });
    } else if (p.kind === 'plan') {
      setCardIcon('list');
      el.cCat.textContent = R.count(p.items.length, lang);
      el.cTitle.hidden = true;
      p.items.forEach((it, i) => {
        const t = R.timeText(it.time, lang);
        const when = it.date ? R.dateShort(it.date, t0, lang) + (t ? ', ' + t : '') : (t || '');
        const open = state.editAll || (state.editing && state.editing.idx === i);
        const row = listRow(i, it, when, () => {
          state.editing = open ? null : { idx: i, field: 'all' };
          renderConfirm(state.proposal);
        });
        row.setAttribute('aria-label', L().aria.edit + ' ' + num(i + 1));
        const card = node('div', 'plan-card');
        const acts = node('div', 'plan-actions');
        const keep = node('button', 'plan-yes');
        keep.type = 'button';
        keep.setAttribute('aria-label', L().aria.saveOne);
        keep.append(iconEl('check', 20));
        keep.addEventListener('click', () => resolveOne(i, true));
        const drop = node('button', 'plan-no');
        drop.type = 'button';
        drop.setAttribute('aria-label', L().aria.dropOne);
        drop.append(iconEl('close', 20));
        drop.addEventListener('click', () => resolveOne(i, false));
        acts.append(keep, drop);
        card.append(row, acts);
        el.cFields.append(card);
        if (open) el.cFields.append(fullForm(i, it));
      });
    } else if (p.kind === 'partial') {
      const item = p.target;
      const pp = p.parsed.partial;
      setCardIcon(null);
      el.cCat.textContent = R.catName(item.category, lang);
      el.cTitle.textContent = item.title;
      el.edit.hidden = true;
      let upd;
      if (pp.fraction === 'percent') upd = pp.percent + '%';
      else if (p.amountDone) upd = I.money(p.amountDone, lang);
      else upd = pp.fraction === 'half' ? L().partial.half : L().partial.some;
      const updRow = node('div', 'field big');
      updRow.append(node('span', 'field-label', U.fieldUpdate), node('span', 'field-value', num(upd)));
      el.cFields.append(updRow);
      // the rest-due date is editable (tap)
      el.cFields.append(fieldRow(0, 'date', { date: pp.newDate }, pp.newDate ? 'big' : 'missing'));
    } else { // add
      const r = p.parsed;
      setCardIcon(null);
      el.cCat.textContent = R.catName(r.category, lang);
      el.cTitle.hidden = true;
      if (state.editAll) {
        el.cFields.append(fullForm(0, r));
      } else {
        el.cFields.append(fieldRow(0, 'title', r, 'title'));
        el.cFields.append(fieldRow(0, 'date', r, r.date ? 'big' : 'missing'));
        el.cFields.append(fieldRow(0, 'time', r, r.time ? 'big' : 'muted'));
        el.cFields.append(fieldRow(0, 'category', r));
        if (r.repeat) {
          const rep = node('div', 'field');
          rep.append(node('span', 'field-label', U.fieldRepeat), withIcon('field-value', 'repeat', L().readback.repeat[r.repeat]));
          el.cFields.append(rep);
        }
        if (r.amount) {
          const am = node('div', 'field');
          am.append(node('span', 'field-label', U.fieldAmount), node('span', 'field-value', I.money(r.amount, lang)));
          el.cFields.append(am);
        }
      }
    }
    el.edit.classList.toggle('active', state.editAll);
    const wasHidden = el.confirm.hidden;
    el.confirm.hidden = false;
    if (wasHidden) el.confirm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function iconButton(cls, icon, ariaKey, onClick) {
    const b = node('button', 'btn btn-sym ' + cls);
    b.append(iconEl(icon, 22));
    b.type = 'button';
    const label = L().aria[ariaKey];
    b.setAttribute('aria-label', label);
    b.setAttribute('title', label);
    b.addEventListener('click', onClick);
    return b;
  }

  function renderItem(item, t0) {
    return inLang(taskLang(item), () => renderItemIn(item, t0, taskLang(item)));
  }

  function renderItemIn(item, t0, tl) {
    const due = R.dueText(item, t0, lang);
    const li = node('li', 'item ' + due.cls + (item.status === 'partial' ? ' partial' : '') + (item.status === 'done' ? ' done' : ''));
    const mark = node('div', 'item-mark');
    mark.append(dot(due.cls === 'overdue' ? 'dot-overdue' : ''));

    const body = node('div', 'item-body');
    body.append(node('div', 'item-cat', R.catName(item.category, lang)));
    body.append(node('div', 'item-title', item.title));
    body.append(due.cls === 'overdue'
      ? withIcon('item-due overdue', 'alert', due.text)
      : node('div', 'item-due ' + due.cls, due.text));
    if (item.repeat || item.amount) {
      const extra = node('div', 'item-extra');
      if (item.repeat) extra.append(withIcon('', 'repeat', L().readback.repeat[item.repeat]));
      if (item.amount) extra.append(node('span', '', I.money(item.amount, lang)));
      body.append(extra);
    }
    if (item.percentDone) {
      const bar = node('div', 'progress');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-label', L().aria.progress);
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(item.percentDone));
      bar.setAttribute('aria-valuetext', num(item.percentDone + '%'));
      const track = node('div', 'progress-track');
      const fill = node('div', 'progress-fill');
      fill.style.width = Math.min(100, item.percentDone) + '%';
      track.append(fill);
      bar.append(track, node('span', 'progress-pct', num(item.percentDone + '%')));
      body.append(bar);
    } else if (item.status === 'partial' && item.amount && item.amountDone) {
      body.append(withIcon('item-partial', 'half', R.partialBadge(item, lang)));
    }

    const actions = node('div', 'item-actions');
    actions.append(iconButton('listen', 'speaker', 'listen', () => {
      flow++; V.stop();
      inLang(tl, () => say(R.itemSpeech(item, today(), lang)));
    }));
    if (item.status !== 'done') {
      actions.append(iconButton('postpone', 'forward', 'postpone', () => applyPostpone(item, null)));
      actions.append(iconButton('done', 'check', 'done', () => markDone(item)));
    }
    let armed = null;
    const del = iconButton('delete', 'trash', 'del', () => {
      if (armed) {
        clearTimeout(armed);
        S.remove(item.id);
        render();
        inLang(tl, () => say(L().say.deleted));
        return;
      }
      del.classList.add('armed');
      inLang(tl, () => {
        del.setAttribute('aria-label', L().aria.delArmed);
        say(L().say.tapAgainDelete);
      });
      armed = setTimeout(() => { armed = null; render(); }, 5000);
    });
    actions.append(del);

    li.append(mark, body, actions);
    return li;
  }

  function sortKey(i) { return (i.date || '9999-99-99') + 'T' + (i.time || '99:99'); }

  // The list is grouped by language: a मराठी section shows only Marathi tasks, a हिन्दी
  // section only Hindi tasks, an English section only English tasks. The UI's own
  // language comes first. Each section has its own "done" list.
  function render() {
    const t0 = today();
    const items = S.all();
    const order = [lang || I.DEFAULT].concat(I.LANGS.filter((l) => l !== (lang || I.DEFAULT)));
    el.groups.innerHTML = '';
    order.forEach((gl) => {
      const mine = items.filter((i) => taskLang(i) === gl);
      if (!mine.length) return;
      const open = mine.filter((i) => i.status !== 'done').sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
      const done = mine.filter((i) => i.status === 'done').sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 10);
      const sec = node('section', 'lang-group');
      sec.dataset.lang = gl;
      sec.setAttribute('lang', gl);
      sec.append(node('h3', 'group-title', I.t(gl).groupTitle));
      const ul = node('ul', 'list');
      open.forEach((i) => ul.append(renderItem(i, t0)));
      sec.append(ul);
      if (done.length) {
        const det = node('details', 'done-wrap');
        const sum = node('summary');
        sum.append(iconEl('check', 16), node('span', '', I.t(gl).ui.doneSection));
        const dl = node('ul', 'list');
        done.forEach((i) => dl.append(renderItem(i, t0)));
        det.append(sum, dl);
        sec.append(det);
      }
      el.groups.append(sec);
    });
  }



  // ------------------------------------------------------------------ status

  // Whether Gemini is on is never shown: with no key the rules simply do the work.
  function renderStatus() {
    const U = L().ui;
    const warns = [];
    if (!V.canSpeak()) warns.push(U.warnNoTts);
    if (!S.isPersistent()) warns.push(U.warnNoStorage);
    el.warn.textContent = warns.join(' ');
    el.warn.hidden = warns.length === 0;
  }

  function loadStatus() {
    renderStatus();
    // Voices load late in some browsers: check once they have had a moment.
    setTimeout(() => { state.voicesChecked = true; renderStatus(); }, 2500);
  }

  // ------------------------------------------------------------------ wire up

  el.mic.addEventListener('click', onMic);
  el.yes.addEventListener('click', () => answer('yes'));
  el.no.addEventListener('click', () => answer('no'));
  el.edit.addEventListener('click', () => {
    if (!state.proposal) return;
    flow++; V.stop(); V.stopSpeaking();
    state.editAll = !state.editAll;
    state.editing = null;
    renderConfirm(state.proposal);
    setPhase('confirm');
  });
  el.replay.addEventListener('click', () => {
    if (!state.proposal) return;
    flow++; V.stop();
    say(state.proposal.readText);
  });
  el.today.addEventListener('click', () => speakAnswer(R.answerCount(S.all(), today(), lang, 'today')));
  el.langBtn.addEventListener('click', openLanguageMenu);
  // Speech may be blocked until the first touch: a tap on the empty part of the
  // language screen (not on an option) plays the spoken menu again.
  el.langScreen.addEventListener('click', (e) => { if (!e.target.closest('.lang-btn')) openLanguageMenu(); });
  document.querySelectorAll('.lang-btn').forEach((b) => b.addEventListener('click', () => chooseLanguage(b.dataset.lang)));
  el.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = el.input.value.trim();
    if (!t) return;
    el.input.value = '';
    V.stop(); V.stopSpeaking();
    handleText(t);
  });
  // Space on the page (outside inputs) = mic, for keyboard users.
  document.addEventListener('keydown', (e) => {
    if (/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target.tagName) || e.target.getAttribute('role') === 'button' ||
        !el.langScreen.hidden) return;
    if (e.code === 'Space') { e.preventDefault(); onMic(); }
  });

  ICONS.hydrate(document);
  setPhase('idle');
  if (!V.canListen()) showTyping('typeReasonUnsupported');
  applyLanguage();
  loadStatus();
  setInterval(render, 60 * 1000);   // overdue colouring stays right if the day changes

  // First run: ask the language ALOUD before anything else.
  if (!lang) openLanguageMenu();
})();
