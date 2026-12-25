/* 한 수 대국 서버 (v5.3): 친구와 체스를 두는데, 잰 공부 30분마다 한 수를 둘 수 있다. 앱 쪽은 js/match.js
 * 입구는 worker/src/index.js의 /match (로그인 확인 → 사람 번호를 만들어 → 이 파일의 matchOp). 체스 규칙은 앱과 같은 파일(js/chess.js)
 *
 * 저장: 모든 대국을 작은 저장소(Durable Object, Counter 종류) 하나 'match:hub'에 둔다. 한 저장소라 요청이 한 줄로 처리된다
 *   'u:<사람>'  { n 별명, gs [대국 번호] 새것부터, tr { day, n } 틀린 초대 코드 횟수 }
 *   'g:<대국>'  { id, at 만든 시각, code 초대 코드(기다리는 동안만), w 백 사람, b 흑 사람(기다리는 동안 host만), host 만든 사람,
 *                nm { 사람: 별명 }, go 시작 시각, fen, ks 자리 지문들(되풀이 세기), mv [둔 수], ta 지금 차례가 시작된 시각,
 *                m { 사람: 시작한 뒤 잰 공부 분 }, td { 사람: [날짜, 그날 잰 분] }, us { 사람: 둔 수 개수 }, over { r 'w'|'b'|'d', why, at } | 없음 }
 *   'c:<초대 코드>' 대국 번호   ·  'n' 저장해 둔 대국 수
 *
 * 규칙: 둘 수 있는 수 = 1(첫 수는 그냥) + 잰 공부 30분마다 1 − 이미 둔 수. 내 차례이고 둘 수 있는 수가 있어야 둔다.
 *   내 차례에 48시간 동안 안 두면 시간패. 공부 시간은 앱이 보내지만(타이머·스톱워치·잠금으로 잰 것만), 시작한 뒤 실제로 흐른 시간을 넘으면 거기까지만 센다.
 * 개인정보: 사람은 Firebase 사용자 번호를 SHA-256으로 바꾼 값('match:' + 번호)으로만. 상대에게는 별명과 오늘 잰 시간·둘 수 있는 수만 보인다.
 *
 * 앱이 보내는 것 (POST /match { op, m?: { 대국: 분 }, td?: [날짜, 분], ... },  GET /match = op 'get')
 *   get · sync           내 대국들 (m·td가 있으면 공부 시간도 고친다)
 *   new { n? }           대국 만들기 → 초대 코드
 *   peek { code }        누가 만든 대국인지
 *   join { code, n? }    들어가기 → 백·흑은 제비뽑기, 대국 시작
 *   move { g, mv, k }    한 수 두기 (k: 지금까지 둔 수 개수. 다른 기기에서 먼저 둔 뒤면 'old')
 *   resign { g }  cancel { g } (기다리는 대국 지우기)  name { n }
 * 답: { ok, me: { n }, games: [보기], made? | joined? }  못 할 때: { error }
 */
import Chess from '../../js/chess.js';

export const MATCH_STORE = 'match:hub';
export const MIN_PER_MOVE = 30;
export const TURN_MS = 48 * 3600000;
export const LIMITS = Object.freeze({ active: 3, done: 5, all: 3000, wait: 7 * 864e5, tries: 30 });
export const OPS = ['get', 'sync', 'new', 'peek', 'join', 'move', 'resign', 'cancel', 'name'];
const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const ID_CHARS = '0123456789abcdefghijklmnopqrstuvwxyz';
const ID_RE = /^[0-9a-f]{16}$/, GID_RE = /^[0-9a-z]{10}$/;

function randomText(abc, n) {
  const cut = 256 - (256 % abc.length);
  let s = '';
  while (s.length < n) {
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    for (const v of b) if (s.length < n && v < cut) s += abc[v % abc.length];
  }
  return s;
}
export function cleanNick(v) {
  const s = typeof v === 'string' ? v.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
  return s && [...s].length <= 12 && /^[0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ _-]+$/.test(s) ? s : null;
}
export function cleanCode(v) {
  const s = typeof v === 'string' ? v.toUpperCase().replace(/[\s-]/g, '') : '';
  return /^[2-9A-HJKMNP-Z]{6}$/.test(s) ? s : null;
}
// 둘 수 있는 수
export const movesLeft = (g, id) => Math.max(0, 1 + Math.floor(((g.m && g.m[id]) || 0) / MIN_PER_MOVE) - ((g.us && g.us[id]) || 0));

export async function matchOp(st, msg) {
  const op = String((msg && msg.op) || '').replace(/^match-/, '');
  const id = String((msg && msg.id) || ''), now = msg && msg.at;
  const b = msg && msg.b && typeof msg.b === 'object' && !Array.isArray(msg.b) ? msg.b : {};
  if (!ID_RE.test(id) || !Number.isFinite(now) || !OPS.includes(op)) return { error: 'bad' };
  const today = new Date(now).toISOString().slice(0, 10);
  const me = (await st.get('u:' + id)) || { n: null, gs: [] };
  const saveMe = () => st.put('u:' + id, me);
  const seats = (g) => [g.w, g.b].filter(Boolean);
  const mine = (g) => !!g && (g.host === id || seats(g).includes(id));
  const foeOf = (g) => (g.w === id ? g.b : g.w);
  const colorOf = (g, who) => (g.w === who ? 'w' : 'b');
  const turnOf = (g) => (g.fen.split(' ')[1] === 'w' ? g.w : g.b);

  async function dropGame(g) {
    if (g.code && (await st.get('c:' + g.code)) === g.id) await st.delete('c:' + g.code);
    await st.delete('g:' + g.id);
    await st.put('n', Math.max(0, ((await st.get('n')) || 1) - 1));
  }
  // 시간이 지난 것 정리: 시간패
  async function settle(g) {
    if (g.go && !g.over && now - g.ta > TURN_MS) {
      const late = turnOf(g);
      g.over = { r: late === g.w ? 'b' : 'w', why: 'time', at: g.ta + TURN_MS };
      await st.put('g:' + g.id, g);
    }
    return g;
  }
  // 내 대국들을 읽고, 사라진 것·오래 기다린 것·오래된 끝난 대국을 목록에서 뺀다
  async function load() {
    const list = [], keep = [];
    let done = 0, waited = false;
    for (const gid of me.gs) {
      const g = await st.get('g:' + gid);
      if (!g || !mine(g)) continue;
      if (!g.go && now - g.at > LIMITS.wait) { await dropGame(g); waited = true; continue; }
      await settle(g);
      if (g.over && ++done > LIMITS.done) { // 둘 다 목록에서 뺐으면 지운다
        g.off = (g.off || []).concat(id);
        if (seats(g).every((x) => g.off.includes(x))) await dropGame(g); else await st.put('g:' + gid, g);
        continue;
      }
      list.push(g); keep.push(gid);
    }
    if (waited || keep.length !== me.gs.length) { me.gs = keep; await saveMe(); }
    return list;
  }
  // 앱이 보낸 공부 시간. 시작한 뒤 흐른 시간(+5분)을 넘지 못한다
  async function study(list) {
    const m = b.m && typeof b.m === 'object' && !Array.isArray(b.m) ? b.m : {};
    const td = Array.isArray(b.td) && /^\d{4}-\d{2}-\d{2}$/.test(b.td[0]) && Number.isInteger(b.td[1]) && b.td[1] >= 0 && b.td[1] <= 1440 ? [b.td[0], b.td[1]] : null;
    for (const g of list) {
      if (!g.go || g.over) continue;
      let hit = false;
      const v = m[g.id];
      if (Number.isInteger(v) && v >= 0) {
        const n = Math.min(v, Math.floor((now - g.go) / 60000) + 5);
        if (n !== (g.m[id] || 0)) { g.m[id] = n; hit = true; }
      }
      if (td && String(g.td[id]) !== String(td)) { g.td[id] = td; hit = true; }
      if (hit) await st.put('g:' + g.id, g);
    }
  }
  function view(g) {
    if (!g.go) return { id: g.id, at: g.at, code: g.code, wait: true };
    const foe = foeOf(g), c = colorOf(g, id);
    const o = {
      id: g.id, at: g.at, go: g.go, me: c, foe: { n: g.nm[foe] || '친구', left: movesLeft(g, foe), td: g.td[foe] || null },
      fen: g.fen, mv: g.mv, ta: g.ta, end: g.ta + TURN_MS, left: movesLeft(g, id), m: g.m[id] || 0, my: !g.over && turnOf(g) === id,
    };
    if (g.over) o.over = { why: g.over.why, at: g.over.at, r: g.over.r === 'd' ? 'draw' : g.over.r === c ? 'win' : 'lose' };
    return o;
  }
  const answer = (list, extra) => Object.assign({ ok: true, me: { n: me.n }, games: list.map(view), rule: { per: MIN_PER_MOVE, turn: TURN_MS } }, extra || null);
  const nick = () => {
    if (b.n != null && b.n !== '') { const n = cleanNick(b.n); if (!n) return 'badname'; me.n = n; }
    return me.n ? null : 'name';
  };
  const activeN = (list) => list.filter((g) => !g.over).length;
  const tried = () => (me.tr && me.tr.day === today ? me.tr.n : 0);
  async function byCode() {
    if (tried() >= LIMITS.tries) return { error: 'slow' };
    const code = cleanCode(b.code), gid = code ? await st.get('c:' + code) : null;
    const g = gid ? await st.get('g:' + gid) : null;
    if (!g || g.go || now - g.at > LIMITS.wait) { me.tr = { day: today, n: tried() + 1 }; await saveMe(); return { error: 'code' }; }
    return { g };
  }

  const list = await load();
  await study(list);
  const pick = () => (typeof b.g === 'string' && GID_RE.test(b.g) ? list.find((g) => g.id === b.g) || null : null);

  if (op === 'get' || op === 'sync') return answer(list);
  if (op === 'name') { const n = cleanNick(b.n); if (!n) return { error: 'badname' }; me.n = n; await saveMe(); for (const g of list) if (g.nm[id] !== n) { g.nm[id] = n; await st.put('g:' + g.id, g); } return answer(list); }
  if (op === 'new') {
    const e = nick();
    if (e) return { error: e };
    if (activeN(list) >= LIMITS.active) return { error: 'many' };
    const all = (await st.get('n')) || 0;
    if (all >= LIMITS.all) return { error: 'busy' };
    let gid = randomText(ID_CHARS, 10), code = randomText(CODE_CHARS, 6);
    while (await st.get('g:' + gid)) gid = randomText(ID_CHARS, 10);
    while (await st.get('c:' + code)) code = randomText(CODE_CHARS, 6);
    const g = { id: gid, at: now, code, host: id, nm: { [id]: me.n } };
    await st.put('g:' + gid, g);
    await st.put('c:' + code, gid);
    await st.put('n', all + 1);
    me.gs.unshift(gid);
    await saveMe();
    return answer([g].concat(list), { made: gid });
  }
  if (op === 'peek') {
    const r = await byCode();
    if (r.error) return r;
    return { ok: true, peek: { n: r.g.nm[r.g.host] || '친구', own: r.g.host === id } };
  }
  if (op === 'join') {
    const e = nick();
    if (e) return { error: e };
    const r = await byCode();
    if (r.error) return r;
    const g = r.g;
    if (g.host === id) return { error: 'own' };
    if (activeN(list) >= LIMITS.active) return { error: 'many' };
    const first = randomText('01', 1) === '0';
    g.w = first ? g.host : id;
    g.b = first ? id : g.host;
    g.nm[id] = me.n;
    await st.delete('c:' + g.code);
    delete g.code;
    const s = Chess.parse(Chess.START);
    Object.assign(g, { go: now, ta: now, fen: Chess.fen(s), ks: [Chess.key(s)], mv: [], m: {}, td: {}, us: {} });
    await st.put('g:' + g.id, g);
    me.gs.unshift(g.id);
    await saveMe();
    return answer([g].concat(list), { joined: g.id });
  }
  const g = pick();
  if (!g) return { error: 'nogame' };
  if (op === 'cancel') {
    if (g.go) return { error: 'bad' };
    await dropGame(g);
    me.gs = me.gs.filter((x) => x !== g.id);
    await saveMe();
    return answer(list.filter((x) => x !== g));
  }
  if (!g.go) return { error: 'bad' };
  if (g.over) return { error: 'over' };
  if (op === 'resign') {
    g.over = { r: colorOf(g, id) === 'w' ? 'b' : 'w', why: 'resign', at: now };
    await st.put('g:' + g.id, g);
    return answer(list);
  }
  // move
  if (b.k !== g.mv.length) return { error: 'old' };
  if (turnOf(g) !== id) return { error: 'turn' };
  if (movesLeft(g, id) < 1) return { error: 'study' };
  const s = Chess.parse(g.fen), m = Chess.find(s, b.mv);
  if (!m) return { error: 'illegal' };
  const q = Chess.apply(s, m);
  g.fen = Chess.fen(q);
  g.ks = (q.h === 0 ? [] : g.ks).concat(Chess.key(q)); // 폰을 움직이거나 말을 잡으면 앞 자리로 돌아갈 수 없다
  g.mv.push(b.mv);
  g.us[id] = (g.us[id] || 0) + 1;
  g.ta = now;
  const end = Chess.over(q, g.ks);
  if (end) g.over = { r: end === 'mate' ? colorOf(g, id) : 'd', why: end, at: now };
  await st.put('g:' + g.id, g);
  return answer(list);
}
