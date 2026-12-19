/* 겨울 시즌 전체 순위 서버 (worker/src/season.js, /season) 테스트
 * worker.test.mjs와 같은 방법: 여기서 만든 열쇠로 서명한 가짜 로그인 확인표, 가짜 저장소
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, Counter, forgetKeys } from '../worker/src/index.js';
import { SEASON, SEASON_STORE, cleanDays, seasonView, kstDay } from '../worker/src/season.js';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Winter = require('../js/winter.js');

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
    return { get: async (k) => m.get(k), put: async (k, v) => { m.set(k, v); }, list: async () => new Map(m), delete: async (ks) => { for (const k of [].concat(ks)) m.delete(k); } };
  };
  const env = {
    FIREBASE_PROJECT_ID: PROJECT, ALLOWED_ORIGINS: ORIGIN, OWNER_EMAILS: 'owner@example.com', OPEN_TO: 'owner',
    COUNTER: { idFromName: (n) => n, get: (id) => ({ fetch: (url, init) => new Counter({ storage: storage(id) }).fetch(new Request(url, init)) }) },
  };
  const w = { stores, now: now || NOW };
  w.call = async (tok, body, method) => {
    const headers = { 'Content-Type': 'application/json', Origin: ORIGIN };
    if (tok) headers.Authorization = 'Bearer ' + tok;
    const res = await handle(new Request('https://ai.example/season', { method: method || (body ? 'POST' : 'GET'), headers, body: body ? JSON.stringify(body) : undefined }), env,
      { now: w.now, fetch: async () => new Response(JSON.stringify({ keys: [PUB] }), { headers: { 'cache-control': 'max-age=3600' } }) });
    return { status: res.status, json: await res.json() };
  };
  return w;
}

test('앱과 서버의 시즌 날짜가 같다', () => {
  assert.equal(SEASON.start, Winter.SEASON.start);
  assert.equal(SEASON.end, Winter.SEASON.end);
  assert.equal(SEASON_STORE, 'season:' + SEASON.id);
});

test('날짜별 분 검사: 시즌 밖·내일 이후는 버리고, 틀린 값은 거절', () => {
  assert.deepEqual(cleanDays({ '2027-01-09': 120, '2027-01-10': 30, '2027-01-11': 60, '2026-12-01': 50, '2027-01-08': 0 }, NOW), { d: { '2027-01-09': 120, '2027-01-10': 30 }, m: 150 });
  for (const bad of [null, [], 'x', { '2027-01-09': 1441 }, { '2027-01-09': -1 }, { '2027-01-09': 1.5 }, { '2027-01-09': '60' }, { '2027/01/09': 60 }]) assert.equal(cleanDays(bad, NOW), null, JSON.stringify(bad));
  assert.equal(kstDay(Date.UTC(2027, 0, 9, 15, 30)), '2027-01-10'); // 한국 시각 자정이 지나면 다음 날
});

test('순위: 보기는 로그인 없이, 참여는 로그인과 별명', async () => {
  const w = world();
  const empty = await w.call(null);
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.json, { signedIn: false, ok: true, top: [], total: 0, me: null, owner: false, season: { start: SEASON.start, end: SEASON.end } });
  assert.equal((await w.call(null, { d: { '2027-01-09': 60 }, name: '민재' })).json.error, 'login');
  const me = await token();
  assert.equal((await w.call(me, { d: { '2027-01-09': 60 } })).json.error, 'name');
  assert.equal((await w.call(me, { d: { '2027-01-09': 60 }, name: 'www.x.com' })).json.error, 'badname');
  assert.equal((await w.call(me, { d: { '2027-01-09': 2000 }, name: '민재' })).json.error, 'bad');
  assert.equal((await w.call(me, { name: '민재' })).json.error, 'bad', '기록도 별명 바꾸기도 아님');
  const r = await w.call(me, { d: { '2027-01-09': 300, '2027-01-10': 60 }, k: 1, name: '민재' });
  assert.equal(r.status, 200);
  assert.equal(r.json.me.m, 360);
  assert.equal(r.json.me.k, 1);
  assert.equal(r.json.me.rank, 1);
  assert.equal(r.json.top[0].n, '민재');
  assert.equal(r.json.top[0].id, undefined, '다른 사람 번호는 주인에게만');
  const stored = [...w.stores.get(SEASON_STORE).get('list')];
  assert.equal(stored[0].d, undefined, '날짜별 분은 저장하지 않는다');
  assert.ok(!JSON.stringify(stored).includes('someone@example.com'));
});

test('순위: 많이 한 순서, 같은 시간은 같은 등수, 별명 바꾸기·빠지기·주인 지우기', async () => {
  const w = world();
  const a = await token({ sub: 'a' }), b = await token({ sub: 'b' }), c = await token({ sub: 'c' }), owner = await token({ sub: 'o', email: 'owner@example.com' });
  await w.call(a, { d: { '2027-01-09': 100 }, name: '가' });
  await w.call(b, { d: { '2027-01-09': 300 }, name: '나' });
  const r = await w.call(c, { d: { '2027-01-10': 100 }, name: '다' });
  assert.deepEqual(r.json.top.map((x) => [x.n, x.rank]), [['나', 1], ['가', 2], ['다', 2]]);
  assert.equal(r.json.me.n, '다');
  // 다시 올리면 바꾼다 (줄어든 기록도 그대로: 지운 기록)
  const r2 = await w.call(b, { d: { '2027-01-09': 50 } });
  assert.deepEqual(r2.json.top.map((x) => x.n), ['가', '다', '나']);
  const rn = await w.call(a, { name: '가나', rename: true });
  assert.equal(rn.json.me.n, '가나');
  const lv = await w.call(c, { leave: true });
  assert.equal(lv.json.me, null);
  assert.equal(lv.json.total, 2);
  assert.equal((await w.call(a, { remove: 'x' })).status, 403);
  const ov = await w.call(owner, null, 'GET');
  assert.equal(ov.json.owner, true);
  const target = ov.json.top.find((x) => x.n === '나').id;
  const rm = await w.call(owner, { remove: target });
  assert.deepEqual(rm.json.top.map((x) => x.n), ['가나']);
});

test('시즌이 끝나고 두 주가 지나면 기록을 받지 않는다', async () => {
  const LATE = Date.UTC(2027, 2, 20, 3, 0, 0), SOON = Date.UTC(2027, 2, 5, 3, 0, 0);
  const late = world(LATE);
  const r = await late.call(await token(null, LATE), { d: { '2027-03-01': 60 }, name: '민재' });
  assert.equal(r.json.error, 'over');
  const ok = world(SOON);
  assert.equal((await ok.call(await token(null, SOON), { d: { '2027-03-01': 60 }, name: '민재' })).json.me.m, 60);
});

test('seasonView: 앱에 보내는 줄 수', () => {
  const list = Array.from({ length: 40 }, (_, i) => ({ id: 'p' + i, n: 'n' + i, m: 1000 - i, k: 0, t: i }));
  const v = seasonView(list, 'p35', false);
  assert.equal(v.top.length, 30);
  assert.equal(v.me.rank, 36);
  assert.equal(v.total, 40);
});
