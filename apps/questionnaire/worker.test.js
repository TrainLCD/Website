import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';

const origin = 'https://feedback.trainlcd.app';
const id = crypto.randomUUID();
function request(body, headers = {}) {
  return new Request(origin + '/api/feedback', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Turnstile-Token': 'fresh', ...headers }, body
  });
}
const env = { TURNSTILE_SECRET: "test-only", LIMITER: { limit: async () => ({ success: true }) } };
for (const [name, body, expected] of [
  ['invalid JSON', '{', 400],
  ['blank', JSON.stringify({ id, description: '　 ' }), 422],
  ['byte cap', 'x'.repeat(32769), 413],
  ['attachment', JSON.stringify({ id, description: 'x', image: 'x' }), 422],
  ['invalid id', JSON.stringify({ id: 'unknown', description: 'x' }), 422]
]) {
  test(name, async () => assert.equal((await worker.fetch(request(body), env)).status, expected));
}
test('cross-origin and rate limited requests', async () => {
  assert.equal((await worker.fetch(request('{}', { Origin: 'https://example.org' }), env)).status, 403);
  const limited = { LIMITER: { limit: async () => ({ success: false }) } };
  assert.equal((await worker.fetch(request('{}'), limited)).status, 429);
});
test('missing upstream service', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(valid));
  assert.equal((await worker.fetch(request(JSON.stringify({ id, description: 'x' })), env)).status, 503);
});
test('long report is authenticated and queued through the app service', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(valid));
  const description = 'あ'.repeat(5000);
  const calls = [];
  const service = { async fetch(url, init) {
    calls.push(new URL(url).pathname);
    const body = JSON.parse(init.body);
    if (calls.length === 1) {
      assert.match(body.installId, /^questionnaire-/);
      return Response.json({ token: 'test-only' });
    }
    assert.equal(init.headers.Authorization, 'Bearer test-only');
    const { report } = body.data;
    assert.equal(report.id, 'web-' + id);
    assert.equal(report.description, description);
    assert.equal(report.deviceInfo, null);
    assert.equal(report.imageUrl, null);
    return Response.json({ result: { id: report.id, ok: true, queued: true } });
  } };
  assert.equal((await worker.fetch(request(JSON.stringify({ id, description })), { ...env, TRAINLCD: service })).status, 202);
  assert.deepEqual(calls, ['/auth/token', '/postFeedback']);
});

const valid = { success: true, hostname: 'feedback.trainlcd.app', action: 'feedback', cdata: id };
test('verification failures stop before either service call', async t => {
  let forwarded = 0;
  const bindings = { ...env, TRAINLCD: { fetch() { forwarded++; } } };
  const payload = JSON.stringify({ id, description: 'test' });
  for (const result of [
    { ...valid, success: false, 'error-codes': ['timeout-or-duplicate'] },
    { ...valid, success: 'true' }, { ...valid, action: 'other' },
    { ...valid, hostname: 'localhost' }, { ...valid, cdata: crypto.randomUUID() },
  ]) {
    const mock = t.mock.method(globalThis, 'fetch', async () => Response.json(result));
    assert.equal((await worker.fetch(request(payload), bindings)).status, 403);
    mock.mock.restore();
  }
  t.mock.method(globalThis, 'fetch', async () => { throw Error(); });
  assert.equal((await worker.fetch(request(payload), bindings)).status, 503);
  assert.equal((await worker.fetch(request(payload, { 'X-Turnstile-Token': '' }), bindings)).status, 403);
  const alternate = new Request('https://questionnaire.workers.dev/api/feedback', request(payload));
  assert.equal((await worker.fetch(alternate, bindings)).status, 403);
  assert.equal(forwarded, 0);
});

test('header status exposes only the status label and handles upstream failures', async t => {
  const upstream = t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, 'https://status.trainlcd.app/api/status/snapshot');
    return Response.json({ statusLabel: 'maintenance', services: [] });
  });
  const get = () => worker.fetch(new Request(origin + '/api/header-status'), env);
  assert.deepEqual(await (await get()).json(), { statusLabel: 'maintenance' });
  upstream.mock.mockImplementation(() => new Response(null, { status: 500 }));
  assert.equal((await get()).status, 503);
});

test('開発時のループバック限定で認証と受付を模擬する', async t => {
  const external = t.mock.method(globalThis, 'fetch', async () => Response.error());
  const local = 'http://127.0.0.1:8787';
  const dev = { ...env, LOCAL_MOCK: 'enabled', TRAINLCD: { fetch: external } };
  const config = host => new Request(host + '/api/turnstile');
  assert.equal((await worker.fetch(config(local), env)).status, 403);
  assert.equal((await worker.fetch(config('http://localhost.example.org'), dev)).status, 403);
  assert.deepEqual(await (await worker.fetch(config(local), dev)).json(), { mock: true });
  const post = (host, token) => worker.fetch(new Request(host + '/api/feedback',
    request(JSON.stringify({ id, description: '確認' }), { Origin: host, 'X-Turnstile-Token': token })), dev);
  assert.equal((await post(local, 'local-' + id)).status, 202);
  assert.equal((await post(local, 'local-other')).status, 403);
  assert.equal(external.mock.callCount(), 0);
  assert.equal((await post(origin, 'local-' + id)).status, 503);
  assert.equal(external.mock.callCount(), 1);
});
