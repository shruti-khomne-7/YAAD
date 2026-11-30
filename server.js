/*
 * Yaad server.
 *
 *   GET  /api/status  -> { ok, aiEnabled, mode }
 *   POST /api/parse   -> rule result, optionally enriched by Gemini
 *
 * Rules own the answer. Gemini is consulted ONLY when the rules found no date
 * AND a key is configured, and only to fill date/time/category. Any AI error or
 * timeout falls back to the rule result, and the response says so in "source".
 *
 * The API key is read here and never sent to the browser.
 */
'use strict';

const path = require('path');
const express = require('express');
const YaadParser = require('./js/parser');

// Optional local .env support without a dependency. The app runs fine without it.
try {
  if (typeof process.loadEnvFile === 'function') process.loadEnvFile(path.join(__dirname, '.env'));
} catch (_) { /* no .env file: that's the default, keep going */ }

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const GEMINI_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 6000;

function apiKey() {
  const k = (process.env.GEMINI_API_KEY || '').trim();
  return k && k !== 'your_gemini_api_key_here' ? k : '';
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10kb' }));

// Serve ONLY the frontend. Never the project root (that would expose .env / server code).
const root = __dirname;
app.get('/', (req, res) => res.sendFile(path.join(root, 'index.html')));
app.use('/css', express.static(path.join(root, 'css')));
app.use('/js', express.static(path.join(root, 'js')));

app.get('/api/status', (req, res) => {
  const aiEnabled = Boolean(apiKey());
  res.json({
    ok: true,
    aiEnabled,
    mode: aiEnabled ? 'rules + AI fallback (' + GEMINI_MODEL + ')' : 'rules only (AI key not set)'
  });
});

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

function validIsoDate(s) {
  if (!ISO_DATE.test(s || '')) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

async function askGemini(text, today, key) {
  const prompt = [
    'You extract reminder details from a short sentence spoken in Hindi, Hinglish or English by a person in India.',
    'Today is ' + today + ' (YYYY-MM-DD).',
    'Return ONLY JSON: {"date": "YYYY-MM-DD" or null, "time": "HH:MM" (24h) or null, "category": one of ' +
      JSON.stringify(YaadParser.CATEGORIES) + '}.',
    'IMPORTANT: Only return a date if the sentence clearly states or implies a specific day.',
    'If no date was spoken, return "date": null. Never guess, never default to today, never invent a date.',
    'If no time was spoken, return "time": null.',
    'Sentence: ' + JSON.stringify(text)
  ].join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
  try {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(GEMINI_MODEL) + ':generateContent';
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0 }
      }),
      signal: controller.signal
    });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const data = await resp.json();
    const out = data && data.candidates && data.candidates[0] && data.candidates[0].content &&
      data.candidates[0].content.parts && data.candidates[0].content.parts[0] &&
      data.candidates[0].content.parts[0].text;
    if (!out) throw new Error('empty response');
    const parsed = JSON.parse(String(out).replace(/```json|```/gi, '').trim());
    if (!parsed || typeof parsed !== 'object') throw new Error('not an object');
    return parsed;
  } catch (err) {
    throw new Error(err.name === 'AbortError' ? 'timeout' : (err.message || 'error'));
  } finally {
    clearTimeout(timer);
  }
}

app.post('/api/parse', async (req, res) => {
  const body = req.body || {};
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 500) : '';
  if (!text) return res.status(400).json({ error: 'text is required' });

  // The browser sends its own local date so "kal" means the user's tomorrow,
  // not the server's (containers usually run in UTC).
  const today = validIsoDate(body.today) ? body.today : YaadParser.todayIso();

  // 1. A question ("aaj kya hai") is answered by the app, never parsed into a reminder.
  // 2. Otherwise the rules split and parse it. This always produces an answer.
  const routed = YaadParser.route(text, { today });
  if (routed.kind === 'query') return res.json({ kind: 'query', intent: routed.intent, items: [], source: 'rules' });

  const items = routed.items;
  items.forEach((r) => { r.source = 'rules'; });

  // 3. Only for items where the rules found NO date, and only if a key exists, ask Gemini.
  const key = apiKey();
  if (key) {
    await Promise.all(items.filter((r) => r.date === null).map(async (result) => {
      try {
        const ai = await askGemini(result.text, today, key);
        const aiDate = ai.date && validIsoDate(ai.date) ? ai.date : null;
        if (aiDate) {
          result.date = aiDate;
          result.dateRule = 'ai';
          if (!result.time && typeof ai.time === 'string' && HHMM.test(ai.time)) result.time = ai.time;
          if (result.category === 'Other' && YaadParser.CATEGORIES.includes(ai.category)) result.category = ai.category;
          if (result.partial && !result.partial.newDate) result.partial.newDate = aiDate;
          result.source = 'rules+ai';
        } else {
          result.source = 'rules+ai (ai found no date either)';
        }
      } catch (err) {
        console.warn('[yaad] AI fallback failed, using rules:', err.message);
        result.source = 'rules (ai failed: ' + err.message + ')';
      }
    }));
  }

  const source = items.some((r) => r.source !== 'rules') ? items.map((r) => r.source).join('; ') : 'rules';
  res.json({ kind: 'reminders', items, source });
});

// Unknown routes -> 404 JSON for /api, main screen otherwise.
app.use('/api', (req, res) => res.status(404).json({ error: 'not found' }));
app.use((req, res) => res.status(404).sendFile(path.join(root, 'index.html')));

// Never crash on an unexpected error.
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error('[yaad] error:', err.message);
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid JSON' });
  res.status(500).json({ error: 'internal error' });
});

if (require.main === module) {
  const server = app.listen(PORT, () => {
    console.log('[yaad] listening on http://localhost:' + PORT);
    console.log('[yaad] ' + (apiKey() ? 'AI fallback enabled (' + GEMINI_MODEL + ')' : 'rules only (AI key not set)'));
  });
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error('[yaad] port ' + PORT + ' is already in use. Stop the other app or run with PORT=3001.');
    } else {
      console.error('[yaad] server error:', err.message);
    }
    process.exit(1);
  });
}

module.exports = app;
