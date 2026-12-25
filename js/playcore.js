/* 겨울 활동 계산 (v5.3) — 순수 함수. 화면은 js/play.js(겨울학교·체스 시계)와 js/match.js(한 수 대국), 시험은 tests/playcore.test.js
 *
 * 겨울학교: 모두 같은 교시 시간표(PERIODS). 출석 = 그 교시의 절반 넘게 타이머·스톱워치·잠금으로 잰 시간이 있음 (저장하지 않고 기록에서 계산)
 *   settings.school = { plan: { p1: 과목 id, … } }  교시마다 할 과목. 한 번 정하면 날마다 그대로
 * 체스 시계: 하루를 시작하면 공부 시계와 쉬는 시계 중 하나가 늘 간다. 공부 시계 = 잰 기록, 쉬는 시계 = 나머지, 세운 시간은 둘 다 안 센다
 *   settings.clock = { 'YYYY-MM-DD': { s 시작, e? 끝, p? [[세운 때, 다시 간 때 | 0]] } } 최근 21일
 */
(function (root) {
  const MIN = 60000;
  // k: 'class' 수업 | 'rest' 쉬는 때(밥). 시각은 하루의 분
  const PERIODS = [
    { id: 'p1', name: '1교시', from: 490, to: 570, k: 'class' },   // 8:10 ~ 9:30
    { id: 'p2', name: '2교시', from: 580, to: 660, k: 'class' },   // 9:40 ~ 11:00
    { id: 'p3', name: '3교시', from: 670, to: 750, k: 'class' },   // 11:10 ~ 12:30
    { id: 'lunch', name: '점심', from: 750, to: 810, k: 'rest' },  // 12:30 ~ 13:30
    { id: 'p4', name: '4교시', from: 810, to: 890, k: 'class' },   // 13:30 ~ 14:50
    { id: 'p5', name: '5교시', from: 900, to: 980, k: 'class' },   // 15:00 ~ 16:20
    { id: 'p6', name: '6교시', from: 990, to: 1070, k: 'class' },  // 16:30 ~ 17:50
    { id: 'dinner', name: '저녁', from: 1070, to: 1140, k: 'rest' }, // 17:50 ~ 19:00
    { id: 'n1', name: '야자1', from: 1140, to: 1220, k: 'class' }, // 19:00 ~ 20:20
    { id: 'n2', name: '야자2', from: 1230, to: 1310, k: 'class' }, // 20:30 ~ 21:50
  ];
  const CLASSES = PERIODS.filter((p) => p.k === 'class');
  const hm = (m) => Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
  // 달력 날짜 0시 (겨울학교는 하루 시작 시각 설정과 상관없이 벽시계로 간다)
  const midnight = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const spanOf = (p, t) => { const d = new Date(midnight(t)); return [new Date(d).setHours(0, p.from), new Date(d).setHours(0, p.to)]; };

  // 지금 어디쯤: { cur 지금 교시(수업·밥) | null, next 다음 수업 | null, left cur이 끝날 때까지 ms, till 다음 수업까지 ms, phase }
  function schoolNow(t) {
    const m = (t - midnight(t)) / MIN;
    const cur = PERIODS.find((p) => m >= p.from && m < p.to) || null;
    const next = CLASSES.find((p) => p.from > m) || null;
    return {
      cur, next,
      left: cur ? spanOf(cur, t)[1] - t : 0,
      till: next ? spanOf(next, t)[0] - t : 0,
      phase: cur ? (cur.k === 'class' ? 'class' : 'meal') : !next ? 'after' : m < CLASSES[0].from ? 'before' : 'break',
    };
  }

  // 타이머·스톱워치·잠금으로 잰 구간들 (직접 기록·끝낸 할 일은 빼고). live: 지금 재고 있는 구간 { from, to }
  function spans(sessions, live) {
    const out = [];
    for (const s of sessions || []) {
      if (!s || s.manual || !(s.minutes > 0) || !(s.endedAt > 0)) continue;
      out.push([s.endedAt - (s.sec > 0 ? s.sec * 1000 : s.minutes * MIN), s.endedAt]);
    }
    if (live && live.to > live.from) out.push([live.from, live.to]);
    return out;
  }
  // 구간들이 [a, b] 안에서 겹치지 않게 덮는 부분들
  function within(list, a, b) {
    const l = list.map(([x, y]) => [Math.max(x, a), Math.min(y, b)]).filter(([x, y]) => y > x).sort((x, y) => x[0] - y[0]);
    const out = [];
    for (const x of l) { const p = out[out.length - 1]; if (p && x[0] <= p[1]) p[1] = Math.max(p[1], x[1]); else out.push(x.slice()); }
    return out;
  }
  const total = (l) => l.reduce((n, [x, y]) => n + y - x, 0);

  // t가 든 날의 출석 [{ id, name, from, to, min 잰 분, state: 'ok' 출석 | 'miss' 결석 | 'now' | 'ahead' }]
  function attendance(sessions, live, t) {
    const sp = spans(sessions, live);
    return CLASSES.map((p) => {
      const [a, b] = spanOf(p, t);
      const ms = total(within(sp, a, b));
      const ok = ms >= (b - a) / 2;
      return { id: p.id, name: p.name, from: p.from, to: p.to, min: Math.floor(ms / MIN), state: ok ? 'ok' : t >= b ? 'miss' : t >= a ? 'now' : 'ahead' };
    });
  }

  /* ---------- 체스 시계 ---------- */
  const LEAST = 10 * MIN; // 둘을 합쳐 이보다 짧으면 승패를 정하지 않는다
  const readClock = (settings) => { const c = settings && settings.clock; return c && typeof c === 'object' && !Array.isArray(c) ? c : {}; };
  const dayOf = (settings, key) => { const d = readClock(settings)[key]; return d && d.s > 0 ? d : null; };
  // 하루 셈. day: { s, e, p }, now: 지금(지난 날이면 dayEnd = 그날이 끝나는 시각을 같이 준다)
  //  지난 날에 '끝내기'를 안 눌렀으면 그날 마지막으로 공부를 마친 때까지만 센다 (자는 시간이 쉬는 시계에 들어가지 않게)
  function clockDay(day, sessions, live, now, dayEnd) {
    if (!day) return null;
    const sp = spans(sessions, live);
    let end = day.e || now;
    const past = dayEnd && now >= dayEnd;
    if (!day.e && past) { const l = within(sp, day.s, dayEnd); end = l.length ? l[l.length - 1][1] : day.s; }
    end = Math.max(day.s, end);
    const st = within(sp, day.s, end);
    const study = total(st);
    // 세운 시간 가운데 공부와 겹치는 부분은 공부로 본다
    const ps = (day.p || []).map(([a, b]) => [a, b || end]);
    const pause = total(within(ps.concat(st), day.s, end)) - study;
    const rest = Math.max(0, end - day.s - study - pause);
    const over = !!day.e || !!past;
    const paused = !over && !live && (day.p || []).some((x) => !x[1]);
    const res = study + rest < LEAST ? null : study > rest ? 'win' : study < rest ? 'lose' : 'draw';
    return { study, rest, pause, end, over, paused, side: over ? null : live ? 'study' : paused ? null : 'rest', res };
  }
  // 최근 21일만 남긴다
  function trimClock(c) { const keys = Object.keys(c).sort().slice(-21), o = {}; keys.forEach((k) => { o[k] = c[k]; }); return o; }

  /* ---------- 한 수 대국 ---------- */
  // 대국을 시작한 뒤 잰 분 (겹친 기록은 한 번만)
  const measuredSince = (sessions, from, now) => Math.floor(total(within(spans(sessions), from, now)) / MIN + 1e-6);

  const api = { PERIODS, CLASSES, hm, spanOf, schoolNow, spans, within, total, attendance, readClock, dayOf, clockDay, trimClock, measuredSince };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PlayCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
