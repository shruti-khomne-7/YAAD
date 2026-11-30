/*
 * Yaad read-back: turns parsed reminders and query results into the sentences
 * the app SPEAKS (and shows), in the chosen language.
 *
 * All words come from js/i18n.js; all dates come from js/parser.js.
 * Works in the browser (window.YaadReadback) and in Node (module.exports).
 */
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const P = isNode ? require('./parser') : root.YaadParser;
  const I = isNode ? require('./i18n') : root.YaadI18n;
  const fmt = I.fmt;
  const T = (lang) => I.t(lang);
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const clean = (s) => s.replace(/\s+/g, ' ').replace(/\s+([.,:])/g, '$1').trim();

  function catName(cat, lang) {
    const c = T(lang).categories;
    return c[cat] || c.Other;
  }

  function icon(cat) {
    return P.CATEGORY_ICONS[cat] || P.CATEGORY_ICONS.Other;
  }

  // "कल, 1 दिसंबर, मंगलवार" — the full date, so a mis-heard day is caught by ear.
  function dateLong(dateIso, today, lang) {
    const p = P.dateParts(dateIso, today);
    if (!p) return null;
    const D = T(lang).date;
    let rel = '';
    if (p.diff === 0) rel = D.today + ', ';
    else if (p.diff === 1) rel = D.tomorrow + ', ';
    else if (p.diff === 2) rel = D.dayAfter + ', ';
    else if (p.diff < 0) rel = D.overdue + ', ';
    return { text: fmt(D.long, { rel, d: p.day, month: D.months[p.month], day: D.days[p.weekday] }), diff: p.diff };
  }

  // "कल" / "मंगलवार, 17 मार्च" — short form for numbered lists.
  function dateShort(dateIso, today, lang) {
    const p = P.dateParts(dateIso, today);
    if (!p) return null;
    const D = T(lang).date;
    if (p.diff === 0) return D.today;
    if (p.diff === 1) return D.tomorrow;
    if (p.diff === 2) return D.dayAfter;
    const s = fmt(D.short, { d: p.day, month: D.months[p.month], day: D.days[p.weekday] });
    return p.diff < 0 ? D.overdue + ', ' + s : s;
  }

  function timeText(hhmm, lang) {
    const m = /^(\d{2}):(\d{2})$/.exec(hhmm || '');
    if (!m) return null;
    const H = +m[1];
    const M = +m[2];
    const h12 = H % 12 === 0 ? 12 : H % 12;
    let key = 'night';
    if (H >= 4 && H < 12) key = 'morning';
    else if (H >= 12 && H < 16) key = 'afternoon';
    else if (H >= 16 && H < 20) key = 'evening';
    const Tm = T(lang).time;
    const vars = { p: Tm.periods[key], h: h12, h1: (h12 % 12) + 1, m: M, mm: String(M).padStart(2, '0'), ampm: H < 12 ? 'AM' : 'PM' };
    const tpl = M === 0 ? Tm.onHour : M === 30 ? Tm.half : M === 15 ? Tm.quarter : M === 45 ? Tm.threeQuarter : Tm.other;
    return clean(fmt(tpl, vars));
  }

  // "तीन चीज़ें" / "दोन गोष्टी" / "three things"
  function count(n, lang) {
    const C = T(lang).count;
    return fmt(C.phrase, { num: n <= 5 ? C.nums[n - 1] : String(n), thing: n === 1 ? C.one : C.many });
  }

  // "एक, ... दो, ... तीन, ..." — after `limit`, "और N और हैं."
  function numbered(phrases, lang, limit) {
    const L = T(lang);
    const max = limit === undefined ? Infinity : limit;
    const out = phrases.slice(0, max).map((p, i) => (i < 5 ? cap(L.count.nums[i]) : String(i + 1)) + ', ' + p + '.');
    if (phrases.length > max) out.push(cap(fmt(L.query.more, { n: phrases.length - max })));
    return out.join(' ');
  }

  function titleOf(item, lang) {
    return item.short || P.shortTitle(item.text || item.title || '') || catName(item.category, lang);
  }

  function rupees(n, lang) {
    return fmt(T(lang).readback.rupees, { n });
  }

  // ---------------------------------------------------------------- read-backs

  // One new reminder.
  function describe(r, today, lang) {
    const L = T(lang);
    const parts = [catName(r.category, lang) + '.', r.text + '.'];
    const d = r.date ? dateLong(r.date, today || r.today, lang) : null;
    parts.push(d ? d.text + '.' : L.readback.noDate);
    const t = timeText(r.time, lang);
    if (t) parts.push(t + '.');
    if (r.repeat) parts.push(cap(L.readback.repeat[r.repeat]) + '.');
    if (r.amount) parts.push(rupees(r.amount, lang) + '.');
    parts.push(L.say.confirmAsk);
    return clean(parts.join(' '));
  }

  // Progress on an existing item ("aadha bhar diya, baaki agle hafte").
  function describePartial(p, item, today, lang) {
    const L = T(lang);
    const parts = [fmt(L.partial.prev, { cat: catName(item.category, lang), title: item.title })];
    const done = p.amountDone ||
      (p.fraction === 'half' && item.amount ? Math.round((item.amount - (item.amountDone || 0)) / 2) : null);
    if (done) {
      parts.push(fmt(L.partial.amountDone, { n: done }));
      if (item.amount) parts.push(fmt(L.partial.amountLeft, { n: Math.max(0, item.amount - (item.amountDone || 0) - done) }));
    } else {
      parts.push(p.fraction === 'half' ? L.partial.half : L.partial.some);
    }
    const d = p.newDate ? dateLong(p.newDate, today, lang) : null;
    parts.push(d ? fmt(L.partial.restOn, { date: d.text }) : L.partial.sameDate);
    parts.push(L.say.confirmAsk);
    return { text: clean(parts.join(' ')), amountDone: done };
  }

  // Several reminders from one breath: numbered, then ONE question.
  function describeMany(items, today, lang) {
    const L = T(lang);
    const phrases = items.map((r) => {
      const bits = [titleOf(r, lang), r.date ? dateShort(r.date, today || r.today, lang) : L.readback.noDateShort];
      const t = timeText(r.time, lang);
      if (t) bits.push(t);
      return bits.join(', ');
    });
    return clean(cap(count(items.length, lang)) + '. ' + numbered(phrases, lang) + ' ' + L.say.confirmAsk);
  }

  function savedMessage(n, lang) {
    const S = T(lang).say;
    return n >= 1 && n <= S.saved.length ? S.saved[n - 1] : fmt(S.savedMany, { n });
  }

  // ---------------------------------------------------------------- queries

  function byDue(a, b) {
    const k = (i) => (i.date || '9999-99-99') + 'T' + (i.time || '99:99');
    return k(a).localeCompare(k(b));
  }

  // Answer "aaj kya hai" & co. from the saved items. Pure: never changes them.
  function answerQuery(intent, items, today, lang) {
    const L = T(lang);
    const Q = L.query;
    today = today || P.todayIso();
    const tomorrow = P.addDays(today, 1);
    const open = (items || []).filter((i) => i.status !== 'done').slice().sort(byDue);
    const lastNote = (i) => {
      const pr = (i.progress || []).filter((x) => x.note);
      return pr.length ? pr[pr.length - 1].note : null;
    };

    let list;
    let withDate = false;
    let extra = '';
    if (intent === 'today' || intent === 'tomorrow') {
      const day = intent === 'today' ? today : tomorrow;
      list = open.filter((i) => i.date === day || (i.repeat === 'daily' && (!i.date || i.date <= day)));
      if (intent === 'today') {
        const od = open.filter((i) => i.date && i.date < today && list.indexOf(i) < 0).length;
        if (od) extra = ' ' + cap(fmt(Q.overdue, { count: count(od, lang) }));
      }
    } else if (intent === 'partial') {
      list = open.filter((i) => i.status === 'partial');
    } else if (intent === 'pending' || intent === 'all') {
      list = open;
      withDate = true;
    } else {
      return '';
    }

    const phrase = (i) => {
      let s = titleOf(i, lang);
      if (intent === 'partial') {
        const note = lastNote(i);
        if (note) s += ', ' + note.replace(/[.।]+$/, '');
      } else if (withDate && i.date) {
        s += ', ' + dateShort(i.date, today, lang);
      }
      return s;
    };

    const n = list.length;
    if (!n) return clean(Q[intent].empty + extra);
    const head = cap(fmt(n === 1 ? Q[intent].one : Q[intent].many, { count: count(n, lang) }));
    if (n === 1) return clean(head + ': ' + phrase(list[0]) + '.' + extra);
    return clean(head + '. ' + numbered(list.map(phrase), lang, 5) + extra);
  }

  // ---------------------------------------------------------------- list items

  function dueText(item, today, lang) {
    const L = T(lang);
    if (!item.date) return { text: L.ui.noDateSaid, cls: 'nodate' };
    const d = dateLong(item.date, today, lang);
    let cls = '';
    if (item.status !== 'done') {
      if (d.diff < 0) cls = 'overdue';
      else if (d.diff === 0) cls = 'today';
    }
    const t = timeText(item.time, lang);
    return { text: d.text + (t ? ', ' + t : ''), cls };
  }

  function partialBadge(item, lang) {
    const L = T(lang);
    if (item.amount && item.amountDone) {
      return fmt(L.partial.badgeAmount, {
        done: '₹' + item.amountDone.toLocaleString('en-IN'),
        left: '₹' + Math.max(0, item.amount - item.amountDone).toLocaleString('en-IN')
      });
    }
    return L.partial.badge;
  }

  // What "🔊" on a list item says.
  function itemSpeech(item, today, lang) {
    const L = T(lang);
    const parts = [catName(item.category, lang) + '.', item.title + '.'];
    parts.push(item.date ? dueText(item, today, lang).text + '.' : L.readback.noDate);
    if (item.repeat) parts.push(cap(L.readback.repeat[item.repeat]) + '.');
    if (item.amount && item.amountDone) {
      parts.push(fmt(L.partial.amountDone, { n: item.amountDone }));
      parts.push(fmt(L.partial.amountLeft, { n: Math.max(0, item.amount - item.amountDone) }));
    } else if (item.amount) {
      parts.push(rupees(item.amount, lang) + '.');
    } else if (item.status === 'partial') {
      parts.push(L.partial.badge + '.');
    }
    return clean(parts.join(' '));
  }

  const api = {
    catName, icon, dateLong, dateShort, timeText, count, numbered, titleOf,
    describe, describePartial, describeMany, savedMessage, answerQuery,
    dueText, partialBadge, itemSpeech
  };
  if (isNode) module.exports = api;
  else root.YaadReadback = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
