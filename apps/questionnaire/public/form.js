const byId = id => document.getElementById(id);
const form = byId('form');
const input = byId('description');
const status = byId('status');
const confirmation = byId('confirmation');
let id;
let body;
let sending = false;

let widget;
let proof;
let generation = 0;
let library;

function loadWidget() {
  if (!library) {
    library = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timeout = setTimeout(() => script.onerror(), 12000);
      window.feedbackTurnstileReady = () => { clearTimeout(timeout); resolve(); };
      script.onerror = () => {
        clearTimeout(timeout);
        script.remove();
        library = undefined;
        reject(new Error());
      };
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=feedbackTurnstileReady';
      document.head.append(script);
    });
  }
  return library;
}

function clearChallenge() {
  generation++;
  proof = undefined;
  byId('send').disabled = true;
  byId('retry').hidden = true;
  if (widget !== undefined) window.turnstile.remove(widget);
  widget = undefined;
}

async function challenge() {
  clearChallenge();
  const current = generation;
  const failed = () => {
    if (current !== generation) return;
    clearChallenge();
    byId('retry').hidden = false;
    status.textContent = '送信前の確認ができませんでした。確認をやり直してください。';
  };
  try {
    const response = await fetch('/api/turnstile', { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error();
    const { sitekey, mock } = await response.json();
    if (current !== generation) return;
    if (mock === true) {
      proof = 'local-' + id;
      byId('send').disabled = false;
      return;
    }
    await loadWidget();
    if (current !== generation) return;
    widget = window.turnstile.render('#challenge', {
      sitekey, action: 'feedback', cData: id, appearance: 'interaction-only',
      size: byId('challenge').clientWidth < 300 ? 'compact' : 'flexible',
      callback(token) {
        if (current !== generation) return;
        proof = token;
        byId('send').disabled = false;
      },
      'expired-callback': failed, 'error-callback': failed, 'timeout-callback': failed,
    });
  } catch { failed(); }
}
byId('retry').onclick = () => { status.textContent = ''; challenge(); };

function refresh() {
  byId('count').textContent = input.value.length.toLocaleString('ja-JP');
  byId('review').disabled = sending || !input.value.trim();
  byId('clear').disabled = sending || !input.value;
  input.readOnly = sending;
}

input.addEventListener('input', () => {
  id = undefined;
  status.textContent = '';
  refresh();
});
byId('clear').onclick = () => {
  if (confirm('入力した内容を破棄しますか？')) {
    form.reset();
    input.dispatchEvent(new Event('input'));
    input.focus();
  }
};
form.onsubmit = event => {
  event.preventDefault();
  if (sending || !input.reportValidity() || !input.value.trim()) return;
  id ??= crypto.randomUUID();
  const description = input.value.trim();
  body = JSON.stringify({ id, description });
  if (new TextEncoder().encode(body).byteLength > 32768) {
    status.textContent = '送信データが32 KiBを超えています。本文を短くしてください。';
    input.focus();
    return;
  }
  status.textContent = '';
  byId('preview').textContent = description;
  form.hidden = true;
  confirmation.hidden = false;
  byId('help').hidden = true;
  challenge();
  confirmation.querySelector('h2').focus();
};
byId('back').onclick = () => {
  clearChallenge();
  confirmation.hidden = true;
  byId('help').hidden = false;
  form.hidden = false;
  status.textContent = '';
  input.focus();
};
byId('send').onclick = async () => {
  if (sending || !proof) return;
  const token = proof;
  clearChallenge();
  byId('send').disabled = byId('back').disabled = true;
  sending = true;
  refresh();
  status.textContent = '送信中です…';
  try {
    const response = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Turnstile-Token': token },
      body,
      signal: AbortSignal.timeout(20000)
    });
    if (response.status === 429) {
      status.textContent = '送信が集中しています。1分ほど待ってから再度お試しください。';
      return;
    }
    if (!response.ok) throw new Error();
    form.reset();
    body = undefined;
    id = undefined;
    confirmation.hidden = true;
    byId('help').hidden = false;
    byId('success').hidden = false;
    byId('success').querySelector('h2').focus();
    status.textContent = '';
  } catch {
    status.textContent = '送信を確認できませんでした。通信状況を確認して、もう一度お試しください。';
  } finally {
    byId('back').disabled = false;
    if (!confirmation.hidden) challenge();
    sending = false;
    refresh();
  }
};
window.addEventListener('beforeunload', event => {
  if (input.value.trim()) { event.preventDefault(); event.returnValue = ''; }
});
refresh();
