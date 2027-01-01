import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequest } from '../functions/_middleware.js';

const O = 'https://app.test', CID = 'cid', KEY = 'wtr1.server-issued-key-000';
const b = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
let asked = [], server = () => Response.json({ ok: true, data: { token: KEY } });
globalThis.fetch = async (u, init) => {
  if (String(u).includes('script.google.com')) { asked.push({ u: String(u), ...JSON.parse(init.body) }); return server(); }
  return new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'Cache-Control': 'max-age=100' } });
};
console.error = () => {};
const kv = () => { const m = new Map(); return { get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v) }; };
const store = kv();
const env = (o = {}) => ({ GOOGLE_CLIENT_ID: CID, GATE: store, ...o });
const go = async (path, { e = env(), ...init } = {}) => {
  let passed = false;
  const res = await onRequest({ request: new Request(O + path, init), env: e, next: async () => { passed = true; return new Response('SECRET'); } });
  return { res, passed };
};
const html = { Accept: 'text/html' };
const sign = async (over = {}, head = {}) => {
  const now = Math.floor(Date.now() / 1000);
  const s = b({ alg: 'RS256', kid: 'k1', ...head }) + '.' + b({ iss: 'https://accounts.google.com', aud: CID, nonce: 'N', exp: now + 3600, iat: now, email: 'a@gmail.com', email_verified: true, ...over });
  return s + '.' + Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, Buffer.from(s))).toString('base64url');
};
const login = async (token, { origin = O, nonce = 'N', e } = {}) => (await go('/__auth/login', { e, method: 'POST', headers: { Origin: origin, Cookie: '__Host-gate-nonce=' + nonce }, body: JSON.stringify({ credential: token }) })).res;
const cookieOf = (r) => r.headers.getSetCookie().find((c) => c.startsWith('__Host-gate=')).split(';')[0];

test('로그인 전에는 어떤 파일도 넘기지 않는다', async () => {
  for (const p of ['/', '/index.html', '/worktime.js', '/wtstats.js', '/review/', '/__auth/x', '/_routes.json', '/%69ndex.html', '//index.html', '/nope'])
    for (const headers of [html, {}]) { const { res, passed } = await go(p, { headers }); assert.equal(passed, false, p); assert.equal(res.status, 401, p); assert.ok(!(await res.text()).includes('SECRET')); }
});
test('설정이 빠지거나 오류가 나면 닫힌다', async () => {
  const good = cookieOf(await login(await sign()));
  for (const o of [{ GOOGLE_CLIENT_ID: '' }, { GATE: undefined }]) { const r = await go('/', { e: env(o), headers: { ...html, Cookie: good } }); assert.equal(r.passed, false); assert.equal(r.res.status, 503); }
  const fresh = await import('../functions/_middleware.js?fresh');
  const res = await fresh.onRequest({ request: new Request(O + '/', { headers: { Cookie: good } }), env: env({ GATE: { get: async () => { throw new Error('x'); } } }), next: async () => assert.fail('열림') });
  assert.equal(res.status, 503);
});
test('서버가 허락한 계정만 열리고, 서버 열쇠를 화면에 넘긴다', async () => {
  asked = [];
  const token = await sign({ email: 'lead@corp.kr' });
  const r = await login(token); assert.equal(r.status, 200);
  assert.deepEqual(await r.clone().json(), { ok: true, token: KEY });
  assert.equal(asked.length, 1); assert.equal(asked[0].api, 'appWtReviewLogin'); assert.deepEqual(asked[0].args, [token]);
  const Cookie = cookieOf(r); assert.ok(!Cookie.includes(KEY));
  const ok = await go('/', { headers: { ...html, Cookie } }); assert.equal(ok.passed, true); assert.match(ok.res.headers.get('Cache-Control'), /private/);
  assert.equal((await go('/', { headers: { Cookie: Cookie.slice(0, -4) + 'AAAA' } })).passed, false);
  assert.equal((await go('/', { headers: { Cookie: '__Host-gate=' + b({ e: 'a@gmail.com', x: 9e9 }) + '.' + Cookie.split('.')[1] } })).passed, false);
});
test('서버가 거절하거나 이상한 답을 주면 열리지 않는다', async () => {
  const keep = server;
  const bad = [() => Response.json({ ok: false, error: '권한 없음' }), () => Response.json({ ok: true }), () => Response.json({ ok: true, data: { token: '' } }), () => Response.json({ ok: true, data: { token: true } }), () => Response.json(null), () => new Response('<html>로그인</html>'), () => new Response('x', { status: 500 }), () => { throw new Error('끊김'); }];
  try { for (const f of bad) { server = f; const r = await login(await sign()); assert.equal(r.status, 403); assert.equal(r.headers.getSetCookie().length, 0); assert.ok((await r.json()).error); } } finally { server = keep; }
});
test('잘못된 구글 토큰은 서버에 묻기 전에 거절한다', async () => {
  asked = [];
  const now = Math.floor(Date.now() / 1000);
  for (const [n, o] of Object.entries({ 만료: { exp: now - 1 }, 다른앱: { aud: 'x' }, 발급자: { iss: 'evil' }, nonce: { nonce: 'Z' }, 미확인: { email_verified: false } })) { const r = await login(await sign(o)); assert.equal(r.status, 401, n); assert.equal(r.headers.getSetCookie().length, 0, n); }
  const t = await sign(), p = t.split('.');
  for (const x of ['', 'a.b.c', p[0] + '.' + b({ ...JSON.parse(Buffer.from(p[1], 'base64url')), email: 'z@corp.kr' }) + '.' + p[2], b({ alg: 'none', kid: 'k1' }) + '.' + p[1] + '.', await sign({}, { kid: 'other' })]) assert.equal((await login(x)).status, 401);
  assert.equal((await login(t, { origin: 'https://evil.test' })).status, 403);
  assert.equal((await login(t, { nonce: '' })).status, 401);
  assert.equal(asked.length, 0);
});
test('7일이 지나면 다시 로그인해야 한다', async () => {
  const Cookie = cookieOf(await login(await sign())), real = Date.now;
  try { Date.now = () => real() + 6 * 864e5; assert.equal((await go('/', { headers: { Cookie } })).passed, true); Date.now = () => real() + 8 * 864e5; assert.equal((await go('/', { headers: { Cookie } })).passed, false); } finally { Date.now = real; }
});
test('로그아웃은 같은 주소에서만 된다', async () => {
  const r = await go('/__auth/logout', { method: 'POST', headers: { Origin: O } }); assert.match(r.res.headers.getSetCookie()[0], /^__Host-gate=;.*Max-Age=0/);
  assert.equal((await go('/__auth/logout', { method: 'POST', headers: { Origin: 'https://evil.test' } })).res.status, 405);
});
test('로그인 화면 스크립트가 맞고, 서버 주소가 화면과 같다', async () => {
  const t = await (await go('/', { headers: html })).res.text();
  for (const m of t.matchAll(/<script nonce[^>]*>([^]*?)<\/script>/g)) new Function(m[1]);
  assert.equal(asked[0]?.u ?? (await login(await sign()), asked[0].u), /worktimeApi = '([^']+)'/.exec(readFileSync(new URL('../index.html', import.meta.url), 'utf8'))[1]);
});
