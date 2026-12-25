/* 한 수 대국 서버 (worker/src/match.js, /match, v5.3) 테스트
 * worker.test.mjs와 같은 방법: 여기서 만든 열쇠로 서명한 가짜 로그인 확인표, 가짜 저장소
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, Counter, forgetKeys } from '../worker/src/index.js';
import { MATCH_STORE, TURN_MS, LIMITS } from '../worker/src/match.js';

const PROJECT = 'demo-project';
const ORIGIN = 'https://app.example';
const NOW = Date.UTC(2027, 0, 10, 3, 0, 0); // 한국 시각 2027-01-10 12:00 (시즌 중)
const b64 = (bytes) => Buffer.from(bytes).toString('base64url');
const b64json = (o) => b64(Buffer.from(JSON.stringify(o)));
const ALG = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
const pair = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
const PUB = { kty: jwk.kty, n: jwk.n, e: jwk.e, kid: 'k1', alg: 'RS256', use: 'sig' };

async function token(over, now) {
  const t = Math.floor((now || NOW) / 1000);
  const body = Object.assign({
    iss: 'https://securetoken.google.com/' + PROJECT, aud: PROJECT, sub: 'user-1', iat: t - 60, exp: t + 3000, auth_time: t - 600,
    email: 'someone@example.com', email_verified: true, firebase: { sign_in_provider: 'google.com' },
  }, over);
  const first = b64json({ alg: 'RS256', kid: 'k1', typ: 'JWT' }) + '.' + b64json(body);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(first));
  return first + '.' + b64(new Uint8Array(sig));
}
function world(now) {
  forgetKeys();
  const stores = new Map();
  const storage = (id) => {
    if (!stores.has(id)) stores.set(id, new Map());
    const m = stores.get(id);
    return { get: async (k) => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, list: async () => new Map(m), delete: async (ks) => { for (const k of [].concat(ks)) m.delete(k); } };
  };
  const env = {
    FIREBASE_PROJECT_ID: PROJECT, ALLOWED_ORIGINS: ORIGIN, OWNER_EMAILS: 'owner@example.com', OPEN_TO: 'owner',
    COUNTER: { idFromName: (n) => n, get: (id) => ({ fetch: (url, init) => new Counter({ storage: storage(id) }).fetch(new Request(url, init)) }) },
  };
  const w = { stores, now: now || NOW };
  w.call = async (tok, body, method) => {
    const headers = { 'Content-Type': 'application/json', Origin: ORIGIN };
    if (tok) headers.Authorization = 'Bearer ' + tok;
    const res = await handle(new Request('https://ai.example/match', { method: method || (body ? 'POST' : 'GET'), headers, body: body ? JSON.stringify(body) : undefined }), env,
      { now: w.now, fetch: async () => new Response(JSON.stringify({ keys: [PUB] }), { headers: { 'cache-control': 'max-age=3600' } }) });
    return { status: res.status, json: await res.json() };
  };
  return w;
}

const H = 3600000;
// 두 사람이 대국을 시작한 세상. { w, a, b(확인표 묶음), white, black }
async function begun() {
  const w = world();
  const tok = async (u) => token({ sub: u }, w.now);
  const as = (u) => async (body) => (await w.call(await tok(u), body)).json;
  const A = as('ua'), B = as('ub');
  const made = await A({ op: 'new', n: '민재' });
  const joined = await B({ op: 'join', code: made.games[0].code, n: '지우' });
  const g = joined.joined;
  const white = joined.games[0].me === 'w' ? B : A, black = white === A ? B : A;
  return { w, A, B, white, black, g };
}

test('로그인이 있어야 하고, 별명이 있어야 만든다', async () => {
  const w = world();
  assert.equal((await w.call(null)).json.error, 'login');
  const t = await token();
  assert.equal((await w.call(t, { op: 'new' })).json.error, 'name');
  assert.equal((await w.call(t, { op: 'new', n: 'www.x.com' })).json.error, 'badname');
  assert.equal((await w.call(t, { op: 'zzz' })).json.error, 'bad');
  const r = (await w.call(t, { op: 'new', n: '민재' })).json;
  assert.match(r.games[0].code, /^[2-9A-Z]{6}$/);
  assert.equal(r.games[0].wait, true);
});

test('초대 코드로 들어가면 시작, 코드는 한 번만', async () => {
  const w = world();
  const a = await token({ sub: 'a' }), b = await token({ sub: 'b' }), c = await token({ sub: 'c' });
  const code = (await w.call(a, { op: 'new', n: '민재' })).json.games[0].code;
  assert.deepEqual((await w.call(b, { op: 'peek', code })).json.peek, { n: '민재', own: false });
  assert.equal((await w.call(a, { op: 'join', code })).json.error, 'own');
  assert.equal((await w.call(b, { op: 'join', code: 'ZZZZZZ', n: '지우' })).json.error, 'code');
  const r = (await w.call(b, { op: 'join', code: code.toLowerCase(), n: '지우' })).json;
  assert.equal(r.games[0].foe.n, '민재');
  assert.equal(r.games[0].left, 1);
  assert.equal((await w.call(c, { op: 'join', code, n: '하준' })).json.error, 'code');
  assert.equal((await w.call(c, { op: 'sync' })).json.games.length, 0);
});

test('첫 수는 그냥, 다음 수부터는 잰 공부 30분마다 하나', async () => {
  const { w, white, black, g } = await begun();
  assert.equal((await black({ op: 'move', g, mv: 'e7e5', k: 0 })).error, 'turn');
  assert.equal((await white({ op: 'move', g, mv: 'e2e5', k: 0 })).error, 'illegal');
  let r = await white({ op: 'move', g, mv: 'e2e4', k: 0 });
  assert.deepEqual([r.games[0].my, r.games[0].left, r.games[0].mv], [false, 0, ['e2e4']]);
  assert.equal((await black({ op: 'move', g, mv: 'e7e5', k: 0 })).error, 'old');
  await black({ op: 'move', g, mv: 'e7e5', k: 1 });
  assert.equal((await white({ op: 'move', g, mv: 'g1f3', k: 2 })).error, 'study');
  w.now += H;
  assert.equal((await white({ op: 'move', g, mv: 'g1f3', k: 2, m: { [g]: 29 } })).error, 'study');
  r = await white({ op: 'move', g, mv: 'g1f3', k: 2, m: { [g]: 60 }, td: ['2027-01-10', 60] });
  assert.equal(r.games[0].left, 1); // 60분 = 2수, 하나 씀
  const seen = await black({ op: 'sync' });
  assert.deepEqual(seen.games[0].foe.td, ['2027-01-10', 60]);
});

test('시작한 뒤 흐른 시간보다 많은 공부는 세지 않는다', async () => {
  const { w, white, g } = await begun();
  w.now += H;
  const r = await white({ op: 'sync', m: { [g]: 100000 } });
  assert.equal(r.games[0].m, 65);
  assert.equal(r.games[0].left, 3);
});

test('이틀 동안 안 두면 시간패', async () => {
  const { w, white, black } = await begun();
  w.now += TURN_MS - 1000;
  assert.equal((await white({ op: 'sync' })).games[0].over, undefined);
  w.now += 2000;
  assert.deepEqual((await black({ op: 'sync' })).games[0].over.r, 'win');
  const o = (await white({ op: 'sync' })).games[0];
  assert.deepEqual([o.over.r, o.over.why, o.my], ['lose', 'time', false]);
});

test('체크메이트와 기권, 끝난 대국에는 못 둔다', async () => {
  const { w, white, black, g } = await begun();
  w.now += 5 * H;
  const m = { [g]: 300 };
  await white({ op: 'move', g, mv: 'f2f3', k: 0, m });
  await black({ op: 'move', g, mv: 'e7e5', k: 1, m });
  await white({ op: 'move', g, mv: 'g2g4', k: 2, m });
  const r = await black({ op: 'move', g, mv: 'd8h4', k: 3, m });
  assert.deepEqual([r.games[0].over.r, r.games[0].over.why], ['win', 'mate']);
  assert.equal((await white({ op: 'move', g, mv: 'a2a3', k: 4, m })).error, 'over');
  const y = await begun();
  assert.equal((await y.white({ op: 'resign', g: y.g })).games[0].over.r, 'lose');
});

test('기다리는 대국: 지우기, 7일 지나면 사라짐, 한 번에 3개까지. 저장소가 비워진다', async () => {
  const w = world();
  const A = async (b) => (await w.call(await token({ sub: 'a' }, w.now), b)).json;
  for (let i = 0; i < LIMITS.active; i++) await A({ op: 'new', n: '민재' });
  assert.equal((await A({ op: 'new' })).error, 'many');
  let r = await A({ op: 'sync' });
  r = await A({ op: 'cancel', g: r.games[0].id });
  assert.equal(r.games.length, 2);
  w.now += LIMITS.wait + 1000;
  assert.equal((await A({ op: 'sync' })).games.length, 0);
  assert.deepEqual([...w.stores.get(MATCH_STORE).keys()].sort((x, y) => (x < y ? -1 : 1)).map((k) => k.slice(0, 2)), ['n', 'u:']);
});

test('저장소에 이메일·사용자 번호가 남지 않는다', async () => {
  const { w } = await begun();
  const all = JSON.stringify([...w.stores.get(MATCH_STORE)]);
  assert.ok(!/example\.com|"ua"|"ub"/.test(all));
});
