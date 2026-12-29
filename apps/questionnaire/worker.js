const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const reply = status => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const local = env.LOCAL_MOCK === 'enabled' && url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (!local && url.origin !== 'https://feedback.trainlcd.app') return reply(403);
    if (url.pathname === '/api/header-status' && request.method === 'GET') {
      try {
        const snapshot = await fetch('https://status.trainlcd.app/api/status/snapshot', {
          signal: AbortSignal.timeout(8000),
        });
        if (!snapshot.ok) return reply(503);
        const { statusLabel } = await snapshot.json();
        return Response.json({ statusLabel }, { headers: { 'Cache-Control': 'no-store' } });
      } catch {
        return reply(503);
      }
    }
    if (url.pathname === '/api/turnstile' && request.method === 'GET') {
      if (local) return Response.json({ mock: true }, { headers: { 'Cache-Control': 'no-store' } });
      if (!env.TURNSTILE_SITEKEY || !env.TURNSTILE_SECRET) return reply(503);
      return Response.json({ sitekey: env.TURNSTILE_SITEKEY }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (url.pathname !== '/api/feedback') return reply(404);
    if (request.method !== 'POST') return reply(405);
    if (request.headers.get('Origin') !== url.origin) return reply(403);
    if (request.headers.get('Content-Type') !== 'application/json') return reply(415);
    try {
      const { success } = await env.LIMITER.limit({ key: request.headers.get('CF-Connecting-IP') || 'local' });
      if (!success) return reply(429);
      const reader = request.body?.getReader();
      if (!reader) return reply(400);
      const decoder = new TextDecoder();
      let bytes = 0;
      let body = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.length;
        if (bytes > 32768) {
          await reader.cancel();
          return reply(413);
        }
        body += decoder.decode(value, { stream: true });
      }
      let data;
      try { data = JSON.parse(body + decoder.decode()); } catch { return reply(400); }
      if (!data || typeof data.id !== 'string' || !uuid.test(data.id) ||
          typeof data.description !== 'string' ||
          !data.description.trim() || Object.keys(data).length !== 2) return reply(422);
      const description = data.description.trim();
      const proof = request.headers.get('X-Turnstile-Token');
      if (!proof || proof.length > 2048) return reply(403);
      if (local) return reply(proof === 'local-' + data.id ? 202 : 403);
      if (!env.TURNSTILE_SECRET) return reply(503);
      const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: proof }),
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });
      if (!verification.ok) return reply(503);
      const verified = await verification.json();
      if (verified?.success !== true || verified.action !== 'feedback' ||
          verified.hostname !== 'feedback.trainlcd.app' || verified.cdata !== data.id) return reply(403);
      const auth = await env.TRAINLCD.fetch('https://trainlcd.internal/auth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ installId: 'questionnaire-' + crypto.randomUUID() }),
      });
      if (!auth.ok) return reply(503);
      const { token } = await auth.json();
      if (typeof token !== 'string' || !token) return reply(503);
      const now = Date.now();
      const report = {
        id: 'web-' + data.id.toLowerCase(), description, reportType: 'feedback',
        language: 'ja-JP', appVersion: 'Webフォーム', deviceInfo: null,
        imageUrl: null, createdAt: now, updatedAt: now,
      };
      const upstream = await env.TRAINLCD.fetch('https://trainlcd.internal/postFeedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ data: { report } }),
      });
      if (!upstream.ok) return reply(upstream.status === 429 ? 429 : 503);
      const { result } = await upstream.json();
      return reply(result?.queued === true && result.ok === true && result.id === report.id ? 202 : 503);
    } catch {
      return reply(503);
    }
  }
};
