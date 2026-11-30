/*
 * Yaad server.
 *
 *   GET  /api/status  -> { ok, aiEnabled, mode }
 *   POST /api/parse   -> { kind, scope, items, engine, source }   (see lib/pipeline.js)
 *
 * With a key: ONE Gemini call classifies the intent and splits the sentence into
 * items; the rules then resolve every date and time and always win. Without a key,
 * or on any AI error / 8 s timeout, the rules do everything. "source" says which.
 *
 * The API key is read here and never sent to the browser.
 */
'use strict';

const path = require('path');
const express = require('express');
const YaadParser = require('./js/parser');
const { runPipeline } = require('./lib/pipeline');

// Load .env (GEMINI_API_KEY, GEMINI_MODEL, PORT) for `npm start`, like dotenv does,
// with no dependency. Real environment variables (Docker, Render, Vercel) always win.
// No .env, or an empty key: the rule parser does everything, and nothing is shown.
const ENV_FILE = path.join(__dirname, '.env');
try {
  if (typeof process.loadEnvFile === 'function') process.loadEnvFile(ENV_FILE);
  else if (require('fs').existsSync(ENV_FILE)) {
    for (const line of require('fs').readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
} catch (_) { /* no .env file */ }

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = (process.env.GEMINI_MODEL || '').trim() || 'gemini-flash-lite-latest';
const GEMINI_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 8000;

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
  res.json({ aiEnabled });   // only true / false: never the key, any part of it, or the model
});

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function validIsoDate(s) {
  if (!ISO_DATE.test(s || '')) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/*
 * POST /api/parse { text, today, lang }
 *   key set -> ONE Gemini call (intent + splitting), then rules resolve and OWN every date
 *   no key / Gemini fails / 8 s timeout -> rules do everything
 * -> { kind: add|plan|partial|postpone|count|list|done|language, scope, items, engine, source }
 * count / list / done / postpone / language always come back with items: [] (they never create anything).
 */
app.post('/api/parse', async (req, res) => {
  const body = req.body || {};
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 500) : '';
  if (!text) return res.status(400).json({ error: 'text is required' });

  // The browser sends its own local date so "kal" means the user's tomorrow,
  // not the server's (containers usually run in UTC).
  const today = validIsoDate(body.today) ? body.today : YaadParser.todayIso();
  const lang = ['hi', 'mr', 'en'].includes(body.lang) ? body.lang : 'hi';

  const result = await runPipeline({ text, today, lang, key: apiKey(), model: GEMINI_MODEL, timeoutMs: GEMINI_TIMEOUT_MS });
  if (['count', 'list', 'done', 'postpone', 'language'].includes(result.kind)) result.items = [];

  console.log('[yaad] parse', JSON.stringify({
    transcript: text,
    engine: result.engine,
    source: result.source,
    kind: result.kind,
    scope: result.scope,
    items: result.items.map((i) => ({ text: i.text, date: i.date, time: i.time, category: i.category, partial: i.partial }))
  }));
  res.json(result);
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
