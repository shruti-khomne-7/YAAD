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
  assert.equal(j.aiEnabled, false);
  assert.equal(j.mode, 'rules only (AI key not set)');
  assert.ok(!JSON.stringify(j).toLowerCase().includes('key='), 'no key material in the response');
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
  assert.equal(j.kind, 'reminders');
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

test('POST /api/parse: a question comes back as a query with no items', async () => {
  const r = await fetch(base + '/api/parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'aaj kya hai', today: '2026-03-12' })
  });
  const j = await r.json();
  assert.equal(j.kind, 'query');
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
  assert.equal(j.kind, 'reminders');
  assert.deepEqual(j.items.map((i) => i.date), ['2026-03-13', '2026-03-17', '2026-04-10']);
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
