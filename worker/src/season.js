/* 겨울 시즌 전체 순위 (v5.0, 앱 쪽은 js/season.js, 등급·과제 계산은 js/winter.js)
 *
 *   GET  /season  (로그인 확인표는 있어도 되고 없어도 된다)
 *   POST /season  Authorization: Bearer <확인표>
 *                 기록 올리기: { d: { 'YYYY-MM-DD': 분, ... }, k: 등급 번호 0~4, name: 별명(처음 참여할 때) }
 *                 별명만 바꾸기: { name, rename: true }   순위에서 빠지기: { leave: true }   주인 계정만: { remove: 줄 번호 }
 *   답:           { ok, top: [{ rank, n 별명, m 분, k 등급, t, me?, id?(주인에게만) }], total, me: {…} | null, owner, season: { start, end } }
 *   못 할 때:     { error: "login" | "name"(처음이라 별명이 필요) | "badname" | "bad" | "owner" | "over"(시즌이 끝남) | "server" }
 *
 * 순위에 들어가는 시간은 타이머·스톱워치·잠금 타이머로 잰 기록만이다 (직접 기록은 앱이 빼고 보낸다, 2026-12-19 사용자 결정).
 * 앱은 시즌 날짜별 분을 통째로 보낸다. 서버는 시즌 안의 날짜, 오늘(한국 시각)까지, 하루 24시간까지만 받아 더한다.
 * 사람은 Firebase 사용자 번호를 SHA-256으로 바꾼 값('season:' + 번호)으로만 가리킨다. 이메일·이름은 받지 않는다.
 * 저장은 벽 튕기기 순위처럼 하나뿐인 작은 저장소(Counter, 이름 SEASON_STORE)에 목록 하나로 둔다.
 */
// 시즌 날짜: 앱(js/winter.js SEASON)과 같아야 한다
export const SEASON = { id: 'w2027', start: '2026-12-28', end: '2027-03-01' };
export const SEASON_STORE = 'season:' + SEASON.id;
export const SEASON_TOP = 30;     // 앱에 보여 주는 줄 수
export const SEASON_KEEP = 2000;  // 남겨 두는 사람 수 (한 줄 70바이트쯤 → 140KB)
const DAY_MAX = 1440;
const KST = 9 * 3600 * 1000;

export const kstDay = (now) => new Date(now + KST).toISOString().slice(0, 10);
const isKey = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);

// 받은 날짜별 분이 말이 되면 { d, m }, 아니면 null. 시즌 밖·내일 이후 날짜는 버린다
export function cleanDays(d, now, S) {
  S = S || SEASON;
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const keys = Object.keys(d);
  if (keys.length > 120) return null;
  const today = kstDay(now);
  const out = {};
  let m = 0;
  for (const k of keys) {
    const v = d[k];
    if (!isKey(k) || !Number.isInteger(v) || v < 0 || v > DAY_MAX) return null;
    if (k < S.start || k > S.end || k > today || v === 0) continue;
    out[k] = v;
    m += v;
  }
  return { d: out, m };
}
// 별명: 한글·영어·숫자·빈칸·_·-만, 1~12글자 (벽 튕기기·그룹과 같은 규칙)
export function cleanName(v) {
  if (typeof v !== 'string') return null;
  const s = v.normalize('NFC').replace(/\s+/g, ' ').trim();
  const n = [...s].length;
  if (!n || n > 12 || !/^[0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ _-]+$/.test(s)) return null;
  return s;
}
// 많이 한 사람 먼저, 같으면 먼저 그 시간에 닿은 사람 먼저
const byTime = (a, b) => b.m - a.m || a.t - b.t;
// 같은 시간이면 같은 등수
export function seasonView(list, id, owner, S) {
  S = S || SEASON;
  const ranks = [];
  list.forEach((e, i) => { ranks.push(i && list[i - 1].m === e.m ? ranks[i - 1] : i + 1); });
  const i = id ? list.findIndex((e) => e.id === id) : -1;
  const row = (e, k) => Object.assign({ rank: ranks[k], n: e.n, m: e.m, k: e.k || 0, t: e.t }, e.id === id ? { me: true } : null, owner ? { id: e.id } : null);
  return {
    ok: true, top: list.slice(0, SEASON_TOP).map(row), total: list.length,
    me: i >= 0 ? row(list[i], i) : null, owner: !!owner, season: { start: S.start, end: S.end },
  };
}
// msg: { op: 'season-get' | 'season-put' | 'season-leave' | 'season-remove', id, owner, at, name, days, k, rename, target }
export async function seasonOp(st, msg) {
  let list = (await st.get('list')) || [];
  const { id, owner, at } = msg;
  let changed = false;
  const e = id ? list.find((x) => x.id === id) : null;
  if (msg.op === 'season-put' && id) {
    if (!e && !msg.name) return { error: 'name' };
    if (e && msg.name && msg.rename && e.n !== msg.name) { e.n = msg.name; changed = true; }
    if (msg.days) {
      // 날짜별 분은 더해서 합만 남긴다 (한 사람 한 줄을 작게: 저장소 값 하나에 목록 전체를 둔다)
      const row = e || { id, n: msg.name, m: 0, k: 0, t: at };
      if (!e || row.m !== msg.days.m || (row.k || 0) !== (msg.k || 0)) {
        if (row.m !== msg.days.m) row.t = at;
        row.m = msg.days.m; row.k = msg.k || 0;
        if (!e) list.push(row);
        changed = true;
      }
    }
  } else if (msg.op === 'season-leave' && e) {
    list = list.filter((x) => x.id !== id);
    changed = true;
  } else if (msg.op === 'season-remove' && owner && msg.target) {
    const n = list.length;
    list = list.filter((x) => x.id !== msg.target);
    changed = list.length !== n;
  }
  if (changed) {
    list.sort(byTime);
    list = list.slice(0, SEASON_KEEP);
    await st.put('list', list);
  }
  return seasonView(list, id, owner);
}
