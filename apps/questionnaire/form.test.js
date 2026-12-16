import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

function setup(mock = false) {
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) elements.set(id, {
      value: '', clientWidth: 320, focus() {}, addEventListener() {},
      querySelector: element, reportValidity: () => true,
      reset() { element('description').value = ''; },
    });
    return elements.get(id);
  }
  const requests = [];
  let widget;
  const window = { addEventListener() {}, turnstile: {
    render(selector, config) { widget = config; return 0; }, remove() {},
  }};
  const document = { getElementById: element, createElement: () => ({}),
    head: { append() { window.feedbackTurnstileReady(); } } };
  async function fetch(path, options) {
    if (path === '/api/turnstile') return Response.json({ sitekey: 'mock', mock });
    requests.push({ ...JSON.parse(options.body), token: options.headers['X-Turnstile-Token'] });
    return new Response(null, { status: requests.length === 1 ? 503 : 202 });
  }
  vm.runInNewContext(readFileSync(new URL('./public/form.js', import.meta.url), 'utf8'),
    { document, window, crypto, TextEncoder, AbortSignal, fetch, setTimeout, clearTimeout });
  element('description').value = '原稿';
  const review = async () => {
    element('form').onsubmit({ preventDefault() {} });
    await new Promise(resolve => setImmediate(resolve));
  };
  return { element, requests, review, getWidget: () => widget };
}

test('back and retry preserve draft and report id and require fresh verification', async () => {
  const { element, requests, review, getWidget } = setup();
  await review();
  const old = getWidget();
  element('back').onclick();
  assert.equal(element('description').value, '原稿');
  await review();
  old.callback('old');
  assert.equal(element('send').disabled, true);
  const first = getWidget();
  first.callback('first');
  await element('send').onclick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(element('description').value, '原稿');
  assert.equal(element('send').disabled, true);
  const second = getWidget();
  second.callback('second');
  await element('send').onclick();
  assert.equal(first.cData, requests[0].id);
  assert.equal(second.cData, requests[1].id);
  assert.equal(requests[0].id, requests[1].id);
  assert.deepEqual(requests.map(r => r.token), ['first', 'second']);
  assert.equal(element('success').hidden, false);
});

test('JSON全体が32 KiBを超えると確認を止め、上限ちょうどなら送信できる', async () => {
  const { element, requests, review, getWidget } = setup();
  const overhead = Buffer.byteLength(JSON.stringify({ id: crypto.randomUUID(), description: '' }));
  const limit = 'あ"'.repeat(6000) + 'x'.repeat(32768 - overhead - 30000);
  element('description').value = limit + 'x';
  await review();
  assert.match(element('status').textContent, /本文を短く/);
  assert.equal(getWidget(), undefined);
  element('description').value = limit;
  await review();
  getWidget().callback('token');
  await element('send').onclick();
  assert.equal(requests[0].description, limit);
});

test('ローカルでは送信IDに対応する模擬トークンで送信する', async () => {
  const { element, requests, review, getWidget } = setup(true);
  await review();
  assert.equal(getWidget(), undefined);
  assert.equal(element('send').disabled, false);
  await element('send').onclick();
  assert.equal(requests[0].token, 'local-' + requests[0].id);
});
