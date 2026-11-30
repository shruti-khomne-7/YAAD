// API tests with NO key: the submission gate must hold.
const test = require('node:test');
const assert = require('node:assert/strict');

// Empty (not deleted) so a local .env cannot fill it in: existing vars are never overridden.
process.env.GEMINI_API_KEY = '';
const app = require('../server.js');

let server;
let base;

test.before(async () => {
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => server.close());

test('GET /api/status reports aiEnabled:false with no key', async () => {
  const r = await fetch(base + '/api/status');
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.deepEqual(j, { aiEnabled: false }, 'only aiEnabled, nothing else');
  assert.ok(!JSON.stringify(j).toLowerCase().includes('key='), 'no key material in the response');
});

test('with a key in the environment, Gemini is enabled, and the key never appears in a response', async () => {
  const fake = 'test-key-' + Date.now();          // not a real key; nothing is called with it here
  process.env.GEMINI_API_KEY = fake;
  try {
    const r = await fetch(base + '/api/status');
    const body = await r.text();
    const j = JSON.parse(body);
    assert.deepEqual(j, { aiEnabled: true }, 'only aiEnabled: no key, no part of it, no model name');
    assert.ok(!body.includes(fake), 'the key is never sent to the browser');
  } finally {
    process.env.GEMINI_API_KEY = '';
  }
  const off = await (await fetch(base + '/api/status')).json();
  assert.equal(off.aiEnabled, false, 'back to rules only with an empty key');
});

test('GET / serves the main screen', async () => {
  const r = await fetch(base + '/');
  assert.equal(r.status, 200);
  assert.match(await r.text(), /Yaad/);
});

test('the project root is not served (no .env / server.js leak)', async () => {
  for (const p of ['/server.js', '/.env', '/package.json']) {
    const r = await fetch(base + p);
    assert.ok(!(await r.text()).includes('require('), p + ' must not be served');
  }
});

test('POST /api/parse answers from the rules', async () => {
  const r = await fetch(base + '/api/parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'das tareekh ko bijli ka bill do hazar rupaye', today: '2026-03-12' })
  });
  const j = await r.json();
  assert.equal(j.kind, 'add');
  assert.equal(j.items.length, 1);
  assert.equal(j.items[0].date, '2026-04-10');
  assert.equal(j.items[0].amount, 2000);
  assert.equal(j.items[0].category, 'Bill');
  assert.equal(j.source, 'rules');
});

test('POST /api/parse with no date and no key returns null date, source rules', async () => {
  const r = await fetch(base + '/api/parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'bijli ka bill', today: '2026-03-12' })
  });
  const j = await r.json();
  assert.equal(j.items[0].date, null);
  assert.equal(j.source, 'rules');
});

test('POST /api/parse: a question comes back as a list intent with no items', async () => {
  const r = await fetch(base + '/api/parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'aaj kya hai', today: '2026-03-12' })
  });
  const j = await r.json();
  assert.equal(j.kind, 'list');
  assert.equal(j.intent, 'today');
  assert.deepEqual(j.items, []);
});

test('POST /api/parse: several reminders in one breath come back separately', async () => {
  const r = await fetch(base + '/api/parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'Kal bijli ka bill bharna hai, aur agle mangalwar bank jaana hai, phir das tareekh ko school ki fees.', today: '2026-03-12' })
  });
  const j = await r.json();
  assert.equal(j.kind, 'plan');
  assert.deepEqual(j.items.map((i) => i.date), ['2026-03-13', '2026-03-17', '2026-04-10']);
});

test('POST /api/parse: "done" and "count" come back with no items, so nothing can be created', async () => {
  for (const text of ['bijli ka bill ho gaya', 'kitne kaam baaki hain']) {
    const r = await fetch(base + '/api/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, today: '2026-03-12' })
    });
    const j = await r.json();
    assert.ok(['done', 'count'].includes(j.kind), text);
    assert.deepEqual(j.items, [], text);
  }
});

test('POST /api/parse rejects empty text without crashing', async () => {
  const r = await fetch(base + '/api/parse', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
  });
  assert.equal(r.status, 400);
  const bad = await fetch(base + '/api/parse', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{not json'
  });
  assert.equal(bad.status, 400);
});

test('with a key set, a failing or garbled Gemini falls back to the rule parser silently', async () => {
  // Mock Gemini: every call to Google fails in a different way; the server must still answer.
  const realFetch = globalThis.fetch;
  let call = 0;
  globalThis.fetch = async (url, init) => {
    if (!String(url).includes('generativelanguage.googleapis.com')) return realFetch(url, init);
    call++;
    if (call === 1) return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'not json at all' }] } }] }) };
    if (call === 2) return { ok: false, status: 503, json: async () => ({}) };
    throw new Error('network down');
  };
  process.env.GEMINI_API_KEY = 'test-key-for-mock';
  try {
    for (let i = 0; i < 2; i++) {
      const r = await realFetch(base + '/api/parse', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'kal bijli ka bill bharna hai', today: '2026-03-12', lang: 'hi' })
      });
      assert.equal(r.status, 200);
      const j = await r.json();
      assert.equal(j.kind, 'add');
      assert.equal(j.engine, 'rules', 'fell back to the rules');
      assert.equal(j.items[0].date, '2026-03-13', 'the rules still resolve the date');
      assert.equal(j.items[0].category, 'Bill');
    }
    assert.ok(call >= 2, 'Gemini really was called (and failed)');
  } finally {
    globalThis.fetch = realFetch;
    process.env.GEMINI_API_KEY = '';
  }
});
