/*
 * Yaad app: the listen -> read-back -> confirm -> save loop.
 *
 *   press mic -> speak -> (language command? question? other language?)
 *     -> question            : answer ALOUD from the list, never save, no confirm card
 *     -> one or more reminders: SPEAK IT BACK + show it
 *          -> ✓ / "haan" -> save all, "याद रख लिया" / "तीनों याद रख लिए"
 *          -> ✗ / "nahin" -> "ठीक है, फिर से बोलिए", listen again
 *
 * Nothing is ever saved without a spoken or tapped confirmation.
 * Every word comes from js/i18n.js; every sentence from js/readback.js.
 */
(function () {
  'use strict';

  const P = window.YaadParser;
  const S = window.YaadStore;
  const V = window.YaadVoice;
  const I = window.YaadI18n;
  const R = window.YaadReadback;

  const LANG_KEY = 'yaad.lang';
  let lang = loadLang();               // null on first run
  const L = () => I.t(lang || I.DEFAULT);
  const lookup = (path) => path.split('.').reduce((o, k) => (o ? o[k] : undefined), L());

  const $ = (id) => document.getElementById(id);
  const el = {
    status: $('status'), warn: $('warn'), langBtn: $('btn-lang'),
    langScreen: $('lang-screen'), langReplay: $('lang-replay'), langHeard: $('lang-heard'),
    mic: $('mic'), micLabel: $('mic-label'), msg: $('msg'), heard: $('heard'),
    confirm: $('confirm'), cIcon: $('c-icon'), cCat: $('c-cat'), cTitle: $('c-title'),
    cFields: $('c-fields'), cNote: $('c-note'), yes: $('btn-yes'), no: $('btn-no'), replay: $('btn-replay'),
    list: $('list'), empty: $('empty'), doneList: $('done-list'), doneWrap: $('done-wrap'),
    today: $('btn-today'), examples: $('examples'), form: $('type-form'), input: $('type-input')
  };

  const state = {
    phase: 'idle',      // idle | listening | thinking | speaking | confirm
    proposal: null,     // what waits for ✓ / ✗: { kind: new|partial|multi|switch, ... }
    tries: 0,
    noLangAsk: false,   // the user already said "no" to switching language this session
    status: null        // last /api/status answer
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
    document.documentElement.lang = lang || I.DEFAULT;
    document.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = lookup(n.dataset.i18n) || ''; });
    document.querySelectorAll('[data-i18n-aria]').forEach((n) => {
      const v = lookup(n.dataset.i18nAria) || '';
      n.setAttribute('aria-label', v);
      n.setAttribute('title', v);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((n) => { n.placeholder = lookup(n.dataset.i18nPlaceholder) || ''; });
    document.querySelectorAll('.lang-btn').forEach((b) => { b.textContent = I.t(b.dataset.lang).langName; });
    renderExamples();
    renderStatus();
    setPhase(state.phase);
    render();
  }

  const pause = (ms) => new Promise((r) => setTimeout(r, ms));

  // Spoken menu: each language asks in its own voice, then one listen.
  async function runLanguageMenu(my) {
    el.langScreen.hidden = false;
    document.body.classList.add('choosing');
    for (let attempt = 0; attempt < 2; attempt++) {
      for (const l of I.LANGS) {
        el.langHeard.textContent = I.t(l).menuPrompt;
        await V.speak(I.t(l).menuPrompt, l);
        if (my !== flow) return;
        await pause(500);
        if (my !== flow) return;
      }
      if (!V.canListen()) { el.langHeard.textContent = ''; return; } // the three big buttons remain
      el.langScreen.classList.add('listening');
      el.langHeard.textContent = '🎙 …';
      const res = await V.listenOnce((t) => { if (my === flow) el.langHeard.textContent = '“' + t + '”'; }, 'hi');
      el.langScreen.classList.remove('listening');
      if (my !== flow) return;
      const choice = res.text ? P.matchLanguage(res.text) : null;
      if (choice) return chooseLanguage(choice);
      if (res.error === 'not-allowed' || res.error === 'service-not-allowed') break;
    }
    // Never get stuck: nothing matched twice -> Hindi.
    return chooseLanguage(I.DEFAULT);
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
    el.langScreen.classList.remove('listening');
    el.langHeard.textContent = '';
    document.body.classList.remove('choosing');
    applyLanguage();
    await say(L().langChosen);
    if (my !== flow) return;
    show(L().ui.greeting);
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

  function show(text) { el.msg.textContent = text || ''; }

  // Say it AND show it.
  async function say(text) {
    show(text);
    const prev = state.phase;
    if (prev !== 'confirm') setPhase('speaking');
    await V.speak(text, lang || I.DEFAULT);
    if (state.phase === 'speaking') setPhase(prev === 'speaking' ? 'idle' : prev);
  }

  function heard(text) {
    el.heard.textContent = text ? '“' + text + '”' : '';
    el.heard.hidden = !text;
  }

  // ------------------------------------------------------------------ parsing

  async function parse(text) {
    const today = P.todayIso();
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    try {
      const r = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, today }),
        signal: ctrl.signal
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (_) {
      // Server unreachable: the same rules run right here in the browser.
      const local = P.route(text, { today });
      local.source = 'rules (in browser, server unreachable)';
      return local;
    } finally {
      clearTimeout(t);
    }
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
    heard('');
    const res = await V.listenOnce((t) => { if (my === flow) heard(t); }, lang);
    if (my !== flow) return;
    setPhase('idle');
    if (res.error) return handleListenError(res.error);
    heard(res.text);
    return handleText(res.text, my);
  }

  async function handleListenError(err) {
    if (err === 'aborted') return;
    if (err === 'not-allowed' || err === 'service-not-allowed') return say(L().say.micDenied);
    if (err === 'network') return say(L().say.needInternet);
    return say(L().say.nothingHeard);
  }

  // Used by: speech, typed input, and the example sentences.
  async function handleText(text, my, opts) {
    opts = opts || {};
    my = my || ++flow;
    text = String(text || '').trim();
    if (!text) return;
    heard(text);

    // "भाषा बदलो" / "change language" works in any language, at any time.
    if (P.isLanguageCommand(text)) return openLanguageMenu();

    // While something waits for ✓ / ✗, a plain haan / nahin answers it.
    if (state.proposal) {
      const yn = P.yesNo(text);
      if (yn) return answer(yn);
    }

    // Safety net: Hindi chosen but clearly Marathi spoken (or the reverse).
    const other = (!opts.skipLang && !state.noLangAsk) ? P.suggestLanguage(text, lang) : null;
    if (other) {
      const proposal = { kind: 'switch', target: other, text };
      return propose(proposal, I.fmt(L().askSwitch, { lang: L().langNames[other] }), my);
    }

    // A question is answered aloud and NEVER becomes a reminder.
    const intent = P.detectQuery(text);
    if (intent) return answerQuery(intent);

    setPhase('thinking');
    show(L().ui.micThinking);
    const routed = await parse(text);
    if (my !== flow) return;
    if (routed.kind === 'query') return answerQuery(routed.intent);

    const items = routed.items || [];
    if (!items.length) { setPhase('idle'); return say(L().say.nothingHeard); }
    const today = P.todayIso();
    const source = routed.source;

    if (items.length > 1) {
      return propose({ kind: 'multi', items, source }, R.describeMany(items, today, lang), my);
    }
    const parsed = items[0];
    if (parsed.partial) {
      const target = S.mostRecentOpen(parsed.category);
      if (target) {
        const read = R.describePartial(parsed.partial, target, today, lang);
        return propose({ kind: 'partial', parsed, target, amountDone: read.amountDone, source }, read.text, my);
      }
    }
    return propose({ kind: 'new', parsed, source }, R.describe(parsed, today, lang), my);
  }

  async function propose(proposal, readText, my) {
    proposal.readText = readText;
    state.proposal = proposal;
    state.tries = 0;
    renderConfirm(proposal);
    setPhase('confirm');
    await say(readText);
    if (my !== flow) return;
    if (V.canListen()) return listenForAnswer(my);
  }

  function answerQuery(intent) {
    const my = ++flow;
    V.stop();
    setPhase(state.proposal ? 'confirm' : 'idle');
    const text = R.answerQuery(intent, S.all(), P.todayIso(), lang);
    return say(text).then(() => { if (my === flow && state.phase === 'speaking') setPhase('idle'); });
  }

  // One short listen for haan / nahin, right after the read-back.
  async function listenForAnswer(my) {
    setPhase('listening');
    const res = await V.listenOnce((t) => { if (my === flow) heard(t); }, lang);
    if (my !== flow) return;
    setPhase('confirm');
    if (res.error) {
      if (res.error === 'aborted') return;
      state.tries++;
      if (state.tries < 2 && res.error === 'no-speech') {
        await say(L().say.sayYesNo);
        if (my !== flow) return;
        return listenForAnswer(my);
      }
      return say(L().say.buttonsHint);
    }
    heard(res.text);
    const yn = P.yesNo(res.text);
    if (yn) return answer(yn);
    // Not a yes/no. A longer sentence is a correction or a question: handle it fresh.
    if (res.text.split(/\s+/).length > 2) {
      if (!P.detectQuery(res.text)) { state.proposal = null; el.confirm.hidden = true; }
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
    state.proposal = null;
    el.confirm.hidden = true;
    setPhase('idle');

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
          newDate: p.parsed.partial.newDate,
          note: p.parsed.text
        });
      } else if (p.kind === 'multi') {
        p.items.forEach((it) => S.add(it));
        n = p.items.length;
      } else {
        S.add(p.parsed);
      }
      render();
      heard('');
      return say(R.savedMessage(n, lang));
    }

    await say(L().say.retry);
    if (my !== flow) return;
    if (V.canListen()) return listenForNew(my);
    el.input.focus();
  }

  // ------------------------------------------------------------------ rendering

  function node(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function field(label, value, cls) {
    const row = node('div', 'field' + (cls ? ' ' + cls : ''));
    row.append(node('span', 'field-label', label), node('span', 'field-value', value));
    return row;
  }

  function renderConfirm(p) {
    const today = P.todayIso();
    const U = L().ui;
    el.cFields.innerHTML = '';
    el.cNote.textContent = '';
    el.cTitle.hidden = false;

    if (p.kind === 'switch') {
      el.cIcon.textContent = '🌐';
      el.cCat.textContent = I.t(p.target).langName;
      el.cTitle.textContent = '“' + p.text + '”';
    } else if (p.kind === 'multi') {
      el.cIcon.textContent = '🗂';
      el.cCat.textContent = R.count(p.items.length, lang);
      el.cTitle.hidden = true;
      p.items.forEach((it, i) => {
        const row = node('div', 'multi-row');
        const when = it.date ? R.dateShort(it.date, today, lang) : U.noDateSaid;
        const t = R.timeText(it.time, lang);
        row.append(
          node('span', 'multi-num', String(i + 1)),
          node('span', 'multi-icon', R.icon(it.category)),
          node('span', 'multi-title', R.titleOf(it, lang)),
          node('span', 'multi-when' + (it.date ? '' : ' missing'), when + (t ? ', ' + t : ''))
        );
        el.cFields.append(row);
      });
    } else if (p.kind === 'partial') {
      const item = p.target;
      el.cIcon.textContent = R.icon(item.category);
      el.cCat.textContent = R.catName(item.category, lang);
      el.cTitle.textContent = item.title;
      const P2 = L().partial;
      let upd;
      if (p.amountDone) upd = '₹' + p.amountDone.toLocaleString('en-IN');
      else upd = p.parsed.partial.fraction === 'half' ? P2.half : P2.some;
      el.cFields.append(field(U.fieldUpdate, upd));
      const d = p.parsed.partial.newDate ? R.dateLong(p.parsed.partial.newDate, today, lang) : null;
      el.cFields.append(field(U.fieldRestDue, d ? d.text : U.sameDate, d ? 'big' : 'missing'));
      el.cNote.textContent = U.youSaid + ': “' + p.parsed.text + '”';
    } else {
      const r = p.parsed;
      el.cIcon.textContent = R.icon(r.category);
      el.cCat.textContent = R.catName(r.category, lang);
      el.cTitle.textContent = r.text;
      const d = r.date ? R.dateLong(r.date, today, lang) : null;
      el.cFields.append(field(U.fieldDate, d ? d.text : U.noDateSaid, d ? 'big' : 'missing'));
      const t = R.timeText(r.time, lang);
      if (t) el.cFields.append(field(U.fieldTime, t, 'big'));
      if (r.repeat) el.cFields.append(field(U.fieldRepeat, '🔁 ' + L().readback.repeat[r.repeat]));
      if (r.amount) el.cFields.append(field(U.fieldAmount, '₹' + r.amount.toLocaleString('en-IN')));
    }
    if (p.source && p.source !== 'rules') {
      el.cNote.textContent += (el.cNote.textContent ? ' · ' : '') + U.source + ': ' + p.source;
    }
    el.confirm.hidden = false;
    el.confirm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function iconButton(cls, symbol, ariaKey, onClick) {
    const b = node('button', 'btn btn-sym ' + cls, symbol);
    b.type = 'button';
    const label = L().aria[ariaKey];
    b.setAttribute('aria-label', label);
    b.setAttribute('title', label);
    b.addEventListener('click', onClick);
    return b;
  }

  function renderItem(item, today) {
    const due = R.dueText(item, today, lang);
    const li = node('li', 'item ' + due.cls + (item.status === 'partial' ? ' partial' : '') + (item.status === 'done' ? ' done' : ''));
    const iconEl = node('div', 'item-icon', R.icon(item.category));
    iconEl.setAttribute('aria-hidden', 'true');

    const body = node('div', 'item-body');
    body.append(node('div', 'item-cat', R.catName(item.category, lang)));
    body.append(node('div', 'item-title', item.title));
    body.append(node('div', 'item-due ' + due.cls, (due.cls === 'overdue' ? '⚠ ' : due.cls === 'today' ? '● ' : '') + due.text));
    const extra = [];
    if (item.repeat) extra.push('🔁 ' + L().readback.repeat[item.repeat]);
    if (item.amount) extra.push('₹' + item.amount.toLocaleString('en-IN'));
    if (extra.length) body.append(node('div', 'item-extra', extra.join(' · ')));
    if (item.status === 'partial') body.append(node('div', 'item-partial', '◐ ' + R.partialBadge(item, lang)));

    const actions = node('div', 'item-actions');
    actions.append(iconButton('listen', '🔊', 'listen', () => {
      flow++; V.stop();
      say(R.itemSpeech(item, P.todayIso(), lang));
    }));
    if (item.status !== 'done') {
      actions.append(iconButton('done', '✓', 'done', () => {
        flow++;
        const updated = S.markDone(item.id, P.addDays, P.addMonths);
        render();
        if (updated && updated.status !== 'done' && updated.date) {
          say(I.fmt(L().say.doneNext, { date: R.dateLong(updated.date, P.todayIso(), lang).text }));
        } else {
          say(L().say.doneWell);
        }
      }));
    }
    let armed = null;
    const del = iconButton('delete', '🗑', 'del', () => {
      if (armed) {
        clearTimeout(armed);
        S.remove(item.id);
        render();
        say(L().say.deleted);
        return;
      }
      del.classList.add('armed');
      del.setAttribute('aria-label', L().aria.delArmed);
      say(L().say.tapAgainDelete);
      armed = setTimeout(() => { armed = null; render(); }, 5000);
    });
    actions.append(del);

    li.append(iconEl, body, actions);
    return li;
  }

  function sortKey(i) { return (i.date || '9999-99-99') + 'T' + (i.time || '99:99'); }

  function render() {
    const today = P.todayIso();
    const items = S.all();
    const open = items.filter((i) => i.status !== 'done').sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    const done = items.filter((i) => i.status === 'done').sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 10);
    el.list.innerHTML = '';
    open.forEach((i) => el.list.append(renderItem(i, today)));
    el.empty.hidden = open.length > 0;
    el.doneList.innerHTML = '';
    done.forEach((i) => el.doneList.append(renderItem(i, today)));
    el.doneWrap.hidden = done.length === 0;
  }

  function renderExamples() {
    el.examples.innerHTML = '';
    L().examples.forEach((ex, i) => {
      const b = node('button', 'example');
      b.type = 'button';
      b.dataset.example = ex;
      b.append(node('span', 'ex-icon', ['💡', '💊', '🗂', '◐'][i] || '•'), document.createTextNode('“' + ex + '”'));
      el.examples.append(b);
    });
  }

  // ------------------------------------------------------------------ status

  function renderStatus() {
    const U = L().ui;
    if (state.status === 'offline') {
      el.status.textContent = U.statusOffline;
      el.status.className = 'status offline';
    } else if (state.status) {
      el.status.textContent = state.status.aiEnabled ? U.statusAi : U.statusRules;
      el.status.className = 'status ' + (state.status.aiEnabled ? 'ai' : 'rules');
    }
    const warns = [];
    if (!V.canListen()) warns.push(U.warnNoMic);
    if (!V.canSpeak()) warns.push(U.warnNoTts);
    else if (state.voicesChecked && !V.hasVoice(lang || I.DEFAULT)) warns.push(U.warnNoVoice);
    if (!S.isPersistent()) warns.push(U.warnNoStorage);
    el.warn.textContent = warns.join(' ');
    el.warn.hidden = warns.length === 0;
  }

  async function loadStatus() {
    try {
      const r = await fetch('/api/status');
      state.status = await r.json();
    } catch (_) {
      state.status = 'offline';
    }
    renderStatus();
    // Voices load late in some browsers: check once they have had a moment.
    setTimeout(() => { state.voicesChecked = true; renderStatus(); }, 2500);
  }

  // ------------------------------------------------------------------ wire up

  el.mic.addEventListener('click', onMic);
  el.yes.addEventListener('click', () => answer('yes'));
  el.no.addEventListener('click', () => answer('no'));
  el.replay.addEventListener('click', () => {
    if (!state.proposal) return;
    flow++; V.stop();
    say(state.proposal.readText);
  });
  el.today.addEventListener('click', () => answerQuery('today'));
  el.langBtn.addEventListener('click', openLanguageMenu);
  el.langReplay.addEventListener('click', openLanguageMenu);
  document.querySelectorAll('.lang-btn').forEach((b) => b.addEventListener('click', () => chooseLanguage(b.dataset.lang)));
  el.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = el.input.value.trim();
    if (!t) return;
    el.input.value = '';
    V.stop(); V.stopSpeaking();
    handleText(t);
  });
  el.examples.addEventListener('click', (e) => {
    const b = e.target.closest('[data-example]');
    if (!b) return;
    V.stop(); V.stopSpeaking();
    if (state.proposal) { state.proposal = null; el.confirm.hidden = true; }
    handleText(b.dataset.example, null, { skipLang: true });
  });
  // Space on the page (outside the text box) = mic, for keyboard users.
  document.addEventListener('keydown', (e) => {
    if (e.target === el.input || e.target.tagName === 'BUTTON' || !el.langScreen.hidden) return;
    if (e.code === 'Space') { e.preventDefault(); onMic(); }
  });

  setPhase('idle');
  applyLanguage();
  show(L().ui.greeting);
  loadStatus();
  setInterval(render, 60 * 1000);   // overdue colouring stays right if the day changes

  // First run: ask the language ALOUD before anything else. (Browsers may hold
  // speech until the first tap; the 🔊 on that screen replays the question.)
  if (!lang) openLanguageMenu();
})();
