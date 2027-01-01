/* 근무표 로그인 문 (2027-01-01) — 플리쉬 로그인 문과 같은 방식.
   Cloudflare Pages의 모든 주소 앞에서 돈다. GitHub Pages에서는 쓰이지 않는다.
   원칙: 확인되지 않으면 닫는다(Fail closed). 설정이 빠졌거나 오류가 나면 503으로 닫는다.
   누가 열 수 있는지는 근무표 서버(appWtReviewLogin)가 정한다. 명단을 여기에 또 적지 않는다.
   서버가 준 열쇠는 화면에 그대로 넘겨 한 번만 로그인하게 한다. 서버의 로그인 확인은 따로 그대로 있다.

   Cloudflare Pages 설정 (Production에만)
   - GOOGLE_CLIENT_ID : 구글 로그인 클라이언트 ID
   - GATE (KV 연결)   : 쿠키 서명 열쇠 보관. session-key를 지우면 모두 로그아웃된다
   고치면 node --test gate/gate.test.mjs 를 돌린다. */

const COOKIE = '__Host-gate';
const NONCE = '__Host-gate-nonce';
const SESSION_SEC = 7 * 24 * 3600;   // 늘리지 않는다: 명단에서 빠진 사람은 길어도 7일 안에 화면도 닫힌다(자료는 서버가 바로 막는다)
const CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
/* index.html의 worktimeApi와 같은 주소. 시험이 둘이 같은지 본다 */
const API = 'https://script.google.com/macros/s/AKfycbzpvNlxuCa95ZxGvg8N4SiPqmsPzyYx_n9ikhmdRlIng7VzWzks_WS6DDyviPXsfoaO/exec';

const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const jsonPart = (s) => JSON.parse(new TextDecoder().decode(unb64u(s)));
const random = () => b64u(crypto.getRandomValues(new Uint8Array(32)));

export async function onRequest(context) {
  try {
    return await gate(context);
  } catch (e) {
    console.error('gate', e && e.message);
    return closed();
  }
}

async function gate({ request, env, next }) {
  const url = new URL(request.url);
  const conf = readConfig(env);
  if (!conf || url.protocol !== 'https:') return closed();

  if (url.pathname === '/__auth/login') return request.method === 'POST' ? login(request, url, conf) : deny(405);
  if (url.pathname === '/__auth/logout') {
    if (request.method !== 'POST' || request.headers.get('Origin') !== url.origin) return deny(405);
    return reply({ ok: true }, 200, [setCookie(COOKIE, '', 0)]);
  }

  const me = await readSession(request, conf);
  if (!me) return wantsPage(request) ? loginPage(conf) : deny(401);

  const res = await next();
  const html = /text\/html|json/.test(res.headers.get('Content-Type') || '');
  return pass(res, html || !res.ok ? 'private, no-cache' : 'private, max-age=600');
}
function pass(res, cache) {
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', cache);
  secure(out.headers);
  return out;
}

/* ── 설정 ── */
function readConfig(env) {
  if (!env.GOOGLE_CLIENT_ID || !env.GATE) return null;
  return { clientId: env.GOOGLE_CLIENT_ID, kv: env.GATE };
}

/* ── 로그인 ── */
async function login(request, url, conf) {
  if (request.headers.get('Origin') !== url.origin) return deny(403);
  const body = await request.text();
  if (body.length > 8192) return deny(413);
  let credential = '';
  try { credential = String(JSON.parse(body).credential || ''); } catch (e) { return deny(400); }
  const email = await verifyGoogle(credential, readCookie(request, NONCE), conf.clientId);
  if (!email) return reply({ ok: false, error: '로그인을 확인하지 못했어요. 다시 눌러 주세요.', retry: true }, 401);
  const member = await askServer(credential);
  if (!member.token) return reply({ ok: false, error: member.error }, 403);
  return reply({ ok: true, token: member.token }, 200, [setCookie(COOKIE, await seal('web', email, SESSION_SEC, conf), SESSION_SEC), setCookie(NONCE, '', 0)]);
}
/* 근무표 서버에 이 계정을 들여보내도 되는지 묻는다. 분명한 허락(열쇠)이 없으면 모두 거절 */
async function askServer(credential) {
  const no = { error: '근무표 서버에 연결하지 못했어요. 잠시 뒤 새로고침해 주세요.' };
  try {
    const r = await fetch(API, { method: 'POST', body: JSON.stringify({ api: 'appWtReviewLogin', args: [credential] }) });
    if (!r.ok) return no;
    const d = await r.json();
    const token = d && d.ok === true && d.data && d.data.token;
    if (typeof token === 'string' && token.length >= 20) return { token };
    return { error: d && typeof d.error === 'string' && d.error ? d.error.slice(0, 200) : '허용되지 않은 계정이에요. 실장님께 말씀해 주세요.' };
  } catch (e) { return no; }
}
/* 구글 ID 토큰 검증: 서명 · 발급자 · 대상 앱 · 만료 · nonce · 이메일 소유 확인 */
export async function verifyGoogle(token, nonce, clientId) {
  const p = token.split('.');
  if (p.length !== 3 || !nonce) return '';
  let head, c, sig;
  try { head = jsonPart(p[0]); c = jsonPart(p[1]); sig = unb64u(p[2]); } catch (e) { return ''; }
  if (head.alg !== 'RS256' || !head.kid) return '';
  const jwk = await googleKey(head.kid);
  if (!jwk) return '';
  const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, enc.encode(p[0] + '.' + p[1])))) return '';
  const now = Date.now() / 1000;
  if (c.iss !== 'https://accounts.google.com' && c.iss !== 'accounts.google.com') return '';
  if (c.aud !== clientId || c.nonce !== nonce) return '';
  if (typeof c.exp !== 'number' || c.exp <= now || typeof c.iat !== 'number' || c.iat > now + 300) return '';
  const email = String(c.email || '').toLowerCase();
  /* 회사 계정인지 지메일인지는 가리지 않는다. 명단 확인은 근무표 서버가 지금까지와 똑같이 한다 */
  if (c.email_verified !== true || !email.includes('@')) return '';
  return email;
}

let certs = { until: 0, keys: [] };
async function googleKey(kid) {
  const hit = () => certs.keys.find((k) => k.kid === kid);
  if (Date.now() < certs.until && hit()) return hit();
  const r = await fetch(CERTS);
  if (!r.ok) throw new Error('certs ' + r.status);
  const age = /max-age=(\d+)/.exec(r.headers.get('Cache-Control') || '');
  certs = { keys: (await r.json()).keys || [], until: Date.now() + Math.min(age ? +age[1] : 300, 86400) * 1000 };
  return hit();
}

/* ── 세션 쿠키 (HMAC 서명) ── */
let keyCache = { until: 0, raw: '', key: null };
async function sessionKey(conf) {
  if (keyCache.key && Date.now() < keyCache.until) return keyCache.key;
  let raw = await conf.kv.get('session-key');
  if (!raw) { raw = random(); await conf.kv.put('session-key', raw); }
  if (raw.length < 40) throw new Error('session key');
  const key = raw === keyCache.raw ? keyCache.key : await crypto.subtle.importKey('raw', enc.encode(raw), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  keyCache = { raw, key, until: Date.now() + 300000 };
  return key;
}
/* kind(web 쿠키 · app 표)를 서명에 넣어 서로 바꿔 쓸 수 없게 한다 */
async function seal(kind, email, sec, conf) {
  const body = b64u(enc.encode(JSON.stringify({ e: email, x: Math.floor(Date.now() / 1000) + sec })));
  return body + '.' + b64u(await crypto.subtle.sign('HMAC', await sessionKey(conf), enc.encode(kind + '.' + body)));
}
async function unseal(kind, value, conf) {
  const [body, sig, extra] = value.split('.');
  if (!body || !sig || extra !== undefined) return null;
  let bytes;
  try { bytes = unb64u(sig); } catch (e) { return null; }
  if (!(await crypto.subtle.verify('HMAC', await sessionKey(conf), bytes, enc.encode(kind + '.' + body)))) return null;
  const s = jsonPart(body);
  return typeof s.x === 'number' && s.x > Date.now() / 1000 && s.e ? s : null;
}
const readSession = (request, conf) => unseal('web', readCookie(request, COOKIE), conf);

/* ── 응답 ── */
function readCookie(request, name) {
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}
const setCookie = (name, value, age) => `${name}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
const wantsPage = (r) => r.method === 'GET' && (r.headers.get('Accept') || '').includes('text/html');
function secure(h) {
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'SAMEORIGIN');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('X-Robots-Tag', 'noindex, nofollow');
}
function text(body, status, type = 'text/plain') {
  const r = new Response(body, { status, headers: { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' } });
  secure(r.headers);
  return r;
}
const closed = () => text('지금은 열 수 없어요.', 503);
const deny = (status) => text('로그인이 필요해요.', status);
function reply(data, status, cookies = []) {
  const r = text(JSON.stringify(data), status, 'application/json');
  cookies.forEach((c) => r.headers.append('Set-Cookie', c));
  return r;
}

function loginPage(conf) {
  const nonce = random();
  const script = random();
  const r = text(`<!DOCTYPE html>
<html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>근무표 · 디자인본부</title><meta name="theme-color" content="#f2f4f6"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="근무표">
<style>*{box-sizing:border-box;margin:0}body{min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px 16px;background:#f2f4f6;color:#191f28;font-family:"Pretendard Variable",Pretendard,-apple-system,"Apple SD Gothic Neo",sans-serif;text-align:center}main{width:100%;max-width:360px;margin:auto}h1{font-size:26px;font-weight:700}h1+p{margin-top:10px;font-size:14px;line-height:1.5;color:#4e5968;word-break:keep-all}#b{display:flex;justify-content:center;min-height:44px;margin-top:28px}#b button{height:44px;padding:0 24px;border:1px solid #dadce0;border-radius:22px;background:#fff;color:#191f28;font:500 15px/1 inherit;font-family:inherit;cursor:pointer}#m{min-height:20px;margin-top:14px;font-size:13px;line-height:1.5;color:#4e5968;word-break:keep-all}footer{font-size:12px;color:#8b95a1}</style></head>
<body><main><h1>디자인본부 근무표</h1><p>팀장 · 본부장 · 인사팀 Google 계정으로 로그인해 주세요.</p><div id="b"></div><p id="m" role="status"></p></main><footer>© ${Math.max(2027, new Date().getFullYear())} PARK HYONA. All rights reserved.</footer>
<script nonce="${script}">
var m = document.getElementById('m'), box = document.getElementById('b');
function send(path, data) { return fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).then(function (x) { return x.json(); }); }
function done(r) {
  m.textContent = '확인하고 있어요';
  send('/__auth/login', { credential: r.credential }).then(function (d) {
    if (!d.ok) { m.textContent = d.error; if (d.retry) setTimeout(function () { location.reload(); }, 1500); return; }
    try { sessionStorage.setItem('wt:review', d.token); } catch (e) {}
    location.reload();
  }).catch(function () { m.textContent = '연결하지 못했어요. 잠시 뒤 다시 눌러 주세요.'; });
}
function start() {
  google.accounts.id.initialize({ client_id: ${JSON.stringify(conf.clientId)}, callback: done, nonce: '${nonce}', ux_mode: 'popup', auto_select: false });
  google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: 'ko', width: 240 });
}
{
  var g = document.createElement('script'); g.src = 'https://accounts.google.com/gsi/client'; g.nonce = '${script}'; g.onload = start;
  g.onerror = function () { m.textContent = '구글 로그인을 불러오지 못했어요. 새로고침해 주세요.'; };
  document.head.appendChild(g);
}
</script></body></html>`, 401, 'text/html');
  r.headers.set('Content-Security-Policy', `default-src 'none'; script-src 'nonce-${script}' https://accounts.google.com/gsi/client; style-src 'unsafe-inline' https://accounts.google.com/gsi/style; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/; img-src 'self' data: https:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`);
  r.headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  r.headers.append('Set-Cookie', setCookie(NONCE, nonce, 3600));
  return r;
}
