import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

test('back and retry preserve draft and report id and require fresh verification', async () => {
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
    if (path === '/api/turnstile') return Response.json({ sitekey: 'mock' });
    requests.push({ ...JSON.parse(options.body), token: options.headers['X-Turnstile-Token'] });
    return new Response(null, { status: requests.length === 1 ? 503 : 202 });
  }
  vm.runInNewContext(readFileSync(new URL('./public/form.js', import.meta.url), 'utf8'),
    { document, window, crypto, AbortSignal, fetch, setTimeout, clearTimeout });
  element('description').value = '原稿';
  const review = async () => {
    element('form').onsubmit({ preventDefault() {} });
    await new Promise(resolve => setImmediate(resolve));
  };
  await review();
  const old = widget;
  element('back').onclick();
  assert.equal(element('description').value, '原稿');
  await review();
  old.callback('old');
  assert.equal(element('send').disabled, true);
  widget.callback('first');
  await element('send').onclick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(element('description').value, '原稿');
  assert.equal(element('send').disabled, true);
  widget.callback('second');
  await element('send').onclick();
  assert.equal(requests[0].id, requests[1].id);
  assert.deepEqual(requests.map(r => r.token), ['first', 'second']);
  assert.equal(element('success').hidden, false);
});
