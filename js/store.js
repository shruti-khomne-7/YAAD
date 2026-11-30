/*
 * Yaad store: reminders in localStorage. No server, no account, no database.
 * If storage is blocked (private mode), it keeps working in memory and says so.
 *
 * Item shape:
 *   { id, text, title, category, date, time, repeat, amount,
 *     amountDone, status: 'open' | 'partial' | 'done',
 *     progress: [{ at, note, amountDone, fraction, fromDate, toDate }],
 *     createdAt, updatedAt }
 */
(function (root) {
  'use strict';

  const KEY = 'yaad.items.v1';
  let memory = [];
  let persistent = true;

  function load() {
    try {
      const raw = root.localStorage.getItem(KEY);
      const items = raw ? JSON.parse(raw) : [];
      return Array.isArray(items) ? items : [];
    } catch (_) {
      persistent = false;
      return memory;
    }
  }

  function save(items) {
    memory = items;
    try { root.localStorage.setItem(KEY, JSON.stringify(items)); }
    catch (_) { persistent = false; }
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function nowIso() { return new Date().toISOString(); }

  function all() { return load(); }

  function get(id) { return load().find((i) => i.id === id) || null; }

  function add(parsed) {
    const items = load();
    const item = {
      id: uid(),
      text: parsed.text,
      title: parsed.title || parsed.text,
      short: parsed.short || '',
      lang: parsed.lang || 'en',          // the language it was spoken in: mr | hi | en
      category: parsed.category || 'Other',
      date: parsed.date || null,
      time: parsed.time || null,
      repeat: parsed.repeat || null,
      amount: parsed.amount || null,
      amountDone: 0,
      postponeCount: 0,
      status: 'open',
      progress: [],
      createdAt: nowIso(),
      updatedAt: nowIso()
    };
    items.push(item);
    save(items);
    return item;
  }

  function update(id, patch) {
    const items = load();
    const i = items.findIndex((x) => x.id === id);
    if (i < 0) return null;
    items[i] = Object.assign({}, items[i], patch, { updatedAt: nowIso() });
    save(items);
    return items[i];
  }

  function remove(id) {
    save(load().filter((i) => i.id !== id));
  }

  // "Ho gaya". A repeating item with a date rolls forward instead of closing.
  function markDone(id, addDays, addMonths) {
    const item = get(id);
    if (!item) return null;
    if (item.repeat && item.date && addDays && addMonths) {
      const next = item.repeat === 'daily' ? addDays(item.date, 1)
        : item.repeat === 'weekly' ? addDays(item.date, 7)
        : addMonths(item.date, 1);
      return update(id, { date: next, status: 'open', amountDone: 0,
        progress: item.progress.concat([{ at: nowIso(), note: 'done, next: ' + next }]) });
    }
    return update(id, { status: 'done' });
  }

  // Partial progress: record what was done, keep it open, move the rest to the new date.
  function markPartial(id, p) {
    const item = get(id);
    if (!item) return null;
    const done = p.amountDone || 0;
    // Progress is SET to what was said: "30%" -> 30, "half done" -> 50, "one third" -> 33.
    const percentDone = p.percent ? Math.min(100, p.percent) : (item.percentDone || null);
    const patch = {
      status: 'partial',
      amountDone: (item.amountDone || 0) + done,
      percentDone,
      progress: item.progress.concat([{
        at: nowIso(), note: p.note || '', amountDone: done || null, percent: p.percent || null,
        fraction: p.fraction || null, fromDate: item.date, toDate: p.newDate || item.date
      }])
    };
    if (p.newDate) patch.date = p.newDate; // no new date spoken -> keep the old one, never invent
    return update(id, patch);
  }

  // "change progress to 60": set progress; 100 means done.
  function setProgress(id, percent) {
    const item = get(id);
    if (!item) return null;
    const pct = Math.max(0, Math.min(100, Math.round(percent)));
    return update(id, {
      percentDone: pct,
      status: pct >= 100 ? 'done' : (pct > 0 ? 'partial' : 'open'),
      progress: (item.progress || []).concat([{ at: nowIso(), note: 'progress', percent: pct }])
    });
  }

  // POSTPONE: move an existing item to a new date. Never creates anything.
  // Counts how often it was moved, so the app can say "already moved three times".
  function postpone(id, newDate) {
    const item = get(id);
    if (!item || !newDate) return null;
    return update(id, {
      date: newDate,
      postponeCount: (item.postponeCount || 0) + 1,
      progress: (item.progress || []).concat([{ at: nowIso(), note: 'postponed', fromDate: item.date, toDate: newDate }])
    });
  }

  // The item a partial update refers to: the most recent open one,
  // preferring the same category if one was mentioned.
  function mostRecentOpen(category) {
    const open = load().filter((i) => i.status !== 'done')
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    if (category && category !== 'Other') {
      const same = open.find((i) => i.category === category);
      if (same) return same;
    }
    return open[0] || null;
  }

  root.YaadStore = { all, get, add, update, remove, markDone, markPartial, setProgress, postpone, mostRecentOpen,
    isPersistent: () => { load(); return persistent; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
