/* 겨울방학 모드·겨울 시즌 (v5.0) — 계산만 하는 순수 함수 (화면은 js/season.js, 시험은 tests/winter.test.js)
 *
 * 겨울방학 모드 (각자): 기록의 settings.vac = { start, end, school: ['YYYY-MM-DD', ...], goal, schoolGoal, morning }
 *   start~end = 방학(둘 다 포함, 개학은 end 다음 날), school = 방학 중 등교일, goal/schoolGoal = 방학 하루 목표·등교일 하루 목표(분),
 *   morning = 아침 도장 시각(하루의 분, 기본 9시). 날짜는 각자 넣고, 추천으로 대일외고 방학 기간(SCHOOL)을 보여 준다.
 *   방학 목표는 시험 범위의 시험 하나({ vac: true, date: 방학 마지막 날 })로 둔다 → 범위 화면·폰 진행·프로모션 효과를 그대로 쓴다.
 *
 * 겨울 시즌 (모두 같음): SEASON.start(5.0 나온 날) ~ SEASON.end(2027-03-01)
 *   등급: 시즌 동안 쌓은 공부 시간(직접 기록 포함, 하루 24시간까지). '하루 2·4·6·8시간 꼴'을 시즌 날 수의 90% 동안 채우면
 *         나이트·비숍·룩·퀸 (2026-12-19 사용자: 하루 순공 8시간씩 거의 빠지지 않고 참여한 사람이 가장 높은 등급)
 *   전체 순위: 타이머·스톱워치·잠금 타이머로 잰 기록만 (직접 기록·끝낸 할 일·세컨드로 넣은 기록은 빼고). 서버는 worker/src/season.js
 *   주간 도전 과제: 월요일마다 3개 (모두 같은 과제). 기록에서 계산하므로 따로 저장하지 않는다. 깨면 눈송이 도장
 */
(function (root) {
  const Stats = root.Stats || (typeof require !== 'undefined' ? require('./stats.js') : null);

  // 시즌 날짜: 서버(worker/src/season.js SEASON)와 같아야 한다. start는 5.0을 배포하는 날로 맞춘다
  const SEASON = { id: 'w2027', name: '겨울 시즌', start: '2026-12-20', end: '2027-03-01' };
  // 추천 방학 기간: 대일외고 2026학년도 겨울방학 (2026-12-19 사용자가 학사 일정으로 알려 줌). 방학식 12/31, 개학 3/2
  const SCHOOL = {
    name: '대일외고', start: '2027-01-01', end: '2027-03-01',
    school: ['2027-01-18', '2027-01-19', '2027-02-16', '2027-02-17', '2027-02-18'],
  };
  // 등급: h = '하루 몇 시간 꼴' (시즌 날 수의 SHARE 동안)
  const TIERS = [
    { id: 'pawn', name: '폰', h: 0 },
    { id: 'knight', name: '나이트', h: 2 },
    { id: 'bishop', name: '비숍', h: 4 },
    { id: 'rook', name: '룩', h: 6 },
    { id: 'queen', name: '퀸', h: 8 },
  ];
  // 등급 말 그림 (20×20, 칸마다 따로 칠한다. 구멍은 evenodd). 폰·퀸은 js/app.js PAWN_SVG·QUEEN_SVG와 같은 모양
  //  scarf: 겨울 꾸밈 목도리 (html.winter일 때만 보인다). 나이트는 몸통 아래(5.1~14.9)의 가운데가 받침 가운데(10)에 오게 둔다
  const BASE = 'M4.2 16.6a1 1 0 0 1 1-1h9.6a1 1 0 0 1 1 1v.8a1 1 0 0 1-1 1H5.2a1 1 0 0 1-1-1z';
  const PIECES = {
    pawn: {
      parts: ['M7 5.2a3 3 0 1 0 6 0a3 3 0 1 0-6 0z', 'M7.6 8.6h4.8l-.6 1.3c1.4 1.6 2.4 3.6 2.6 6H5.6c.2-2.4 1.2-4.4 2.6-6z', BASE],
      scarf: 'M6.7 8.1h6.6a.7.7 0 0 1 .7.7v.9a.7.7 0 0 1-.7.7H6.7a.7.7 0 0 1-.7-.7v-.9a.7.7 0 0 1 .7-.7zM11.3 10.2l2.1 3.3-1.4.6-1.7-3.7z',
    },
    knight: {
      parts: ['M5.1 15c-.2-2.6.7-4.4 2.6-5.7-1.2.1-2.3.6-3.3 1.4-.9.7-2.1.2-2.1-.9 0-.4.2-.8.5-1.1l3.1-3.4c.5-1.5 1.5-2.6 2.8-3.1l.4-1.5 1.2 1.2c3 .7 4.6 3.4 4.6 7.6V15zM6.6 5.9a.7.7 0 1 0 1.4 0a.7.7 0 1 0-1.4 0z', BASE],
      scarf: 'M7 9.5l7.9-.8.2 2-7.8.9zM13 10.9l1.6 3.4-1.4.5-1.4-3.6z',
    },
    bishop: {
      parts: ['M8.7 2.5a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0z', 'M10 4.2c2.5 1.5 3.9 3.7 3.9 5.9 0 1.5-.8 2.6-1.9 3.1l.9 1.8H7.1l.9-1.8c-1.1-.5-1.9-1.6-1.9-3.1 0-2.2 1.4-4.4 3.9-5.9zM11.3 6.9l.8.7-2.5 2.8-.8-.7z', BASE],
      scarf: 'M7.2 12.1h5.6a.7.7 0 0 1 .7.7v.8a.7.7 0 0 1-.7.7H7.2a.7.7 0 0 1-.7-.7v-.8a.7.7 0 0 1 .7-.7zM11.2 14l1.9 1.9-1.1.9-1.6-2z',
    },
    rook: {
      parts: ['M5.2 2.8h2.2v1.9h1.5V2.8h2.2v1.9h1.5V2.8h2.2v4.1l-1.5 1.3.5 5.4 1 1.4H5.2l1-1.4.5-5.4-1.5-1.3z', BASE],
      scarf: 'M6.1 7.5h7.8a.6.6 0 0 1 .6.6v1a.6.6 0 0 1-.6.6H6.1a.6.6 0 0 1-.6-.6v-1a.6.6 0 0 1 .6-.6zM11.6 9.6l1.8 3.4-1.4.6-1.6-3.6z',
    },
    queen: {
      parts: ['M3.4 14.8 2.6 6.4l4.2 4L10 3.6l3.2 6.8 4.2-4-.8 8.4z', 'M1.2 5.6a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0z', 'M8.6 2.8a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0z', 'M16 5.6a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0z', 'M4.2 15.4h11.6a1 1 0 0 1 1 1v1a1 1 0 0 1-1 1H4.2a1 1 0 0 1-1-1v-1a1 1 0 0 1 1-1z'],
      scarf: '',
    },
  };
  const SHARE = 0.9;
  const DAY_MAX = 24 * 60;
  const MORNING = 9 * 60; // 아침 도장 기본 시각 (9시 전에 시작)
  const EARLY = 5 * 60;   // 이보다 이른 시각(새벽)에 시작한 것은 아침으로 치지 않는다 (밤샘 공부)

  /* ---------- 날짜 ('YYYY-MM-DD') ---------- */
  const isKey = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && !isNaN(Date.parse(k + 'T00:00:00Z'));
  const utc = (k) => Date.parse(k + 'T00:00:00Z');
  const keyOfUTC = (t) => new Date(t).toISOString().slice(0, 10);
  const addDay = (k, n) => keyOfUTC(utc(k) + n * 864e5);
  const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5); // b - a (날 수)
  const weekday = (k) => new Date(utc(k)).getUTCDay(); // 0 = 일요일
  const mondayOf = (k) => addDay(k, -((weekday(k) + 6) % 7));
  function dayList(a, b) {
    const out = [];
    if (!isKey(a) || !isKey(b)) return out;
    for (let k = a; k <= b && out.length < 400; k = addDay(k, 1)) out.push(k);
    return out;
  }
  // 'M월 D일'
  const md = (k) => `${+k.slice(5, 7)}월 ${+k.slice(8, 10)}일`;
  // 'M/D'
  const mdShort = (k) => `${+k.slice(5, 7)}/${+k.slice(8, 10)}`;

  /* ---------- 기록 ---------- */
  const dayKey = (ts) => (Stats ? Stats.dayKey(ts) : keyOfUTC(ts));
  const counted = (s) => s && typeof s === 'object' && +s.endedAt > 0 && +s.minutes > 0;
  // 타이머·스톱워치·잠금 타이머로 잰 기록 (전체 순위에 들어가는 기록)
  const measured = (s) => counted(s) && !s.manual;
  // 날짜별 분 { key: 분 } (from~to만, 하루 24시간까지). only: 기록 고르기
  function minutesByDay(sessions, from, to, only) {
    const out = {};
    for (const s of sessions || []) {
      if (!counted(s) || (only && !only(s))) continue;
      const k = dayKey(s.endedAt);
      if ((from && k < from) || (to && k > to)) continue;
      out[k] = (out[k] || 0) + +s.minutes;
    }
    Object.keys(out).forEach((k) => { out[k] = Math.min(DAY_MAX, Math.round(out[k])); });
    return out;
  }
  const sum = (m) => Object.keys(m).reduce((a, k) => a + m[k], 0);
  // 그날 처음 공부를 시작한 시각 (하루의 분). 시각을 모르는 직접 기록은 빼고. 없으면 null
  function firstStart(sessions, key) {
    let best = null;
    for (const s of sessions || []) {
      if (!counted(s)) continue;
      const span = Stats ? Stats.sessionSpan(s) : null;
      if (!span || dayKey(s.endedAt) !== key) continue;
      if (best === null || span[0] < best) best = span[0];
    }
    if (best === null) return null;
    const d = new Date(best);
    return d.getHours() * 60 + d.getMinutes();
  }
  // 아침 도장: 아침 5시부터 정한 시각 전에 공부를 시작한 날
  const morningOk = (start, until) => start !== null && start >= EARLY && start < (until || MORNING);

  /* ---------- 겨울방학 모드 ---------- */
  const clampMin = (v, lo, hi) => { const n = Math.round(+v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
  // 기록의 방학 설정을 고른 모양으로. 날짜가 없거나 틀리면 null
  function vacOf(settings) {
    const v = settings && settings.vac;
    if (!v || typeof v !== 'object' || !isKey(v.start) || !isKey(v.end) || v.end < v.start || daysBetween(v.start, v.end) > 200) return null;
    const school = (Array.isArray(v.school) ? v.school : []).filter((k) => isKey(k) && k >= v.start && k <= v.end);
    const goal = clampMin(v.goal, 10, DAY_MAX);
    return {
      start: v.start, end: v.end, back: addDay(v.end, 1),
      school: [...new Set(school)].sort(),
      goal, schoolGoal: clampMin(v.schoolGoal, 0, DAY_MAX),
      morning: clampMin(v.morning, 6 * 60, 12 * 60) || MORNING,
      days: daysBetween(v.start, v.end) + 1,
    };
  }
  const inVac = (vac, k) => !!vac && k >= vac.start && k <= vac.end;
  const isSchoolDay = (vac, k) => inVac(vac, k) && vac.school.includes(k);
  // 방학 하루 목표 (정하지 않았으면 평소 하루 목표). 등교일은 따로 정한 값(없으면 방학 목표의 3분의 2, 2026-12-19 사용자 결정)
  function vacGoal(settings, vac) {
    const base = +((settings || {}).dailyGoalMin) || 120;
    return vac && vac.goal ? vac.goal : base;
  }
  function schoolGoal(settings, vac) {
    if (vac && vac.schoolGoal !== null && vac.schoolGoal !== undefined) return vac.schoolGoal;
    return Math.round((vacGoal(settings, vac) * 2) / 3 / 10) * 10;
  }
  // 그날의 하루 목표 (분): 방학이면 방학 목표, 등교일이면 등교일 목표, 아니면 평소 하루 목표
  function goalFor(settings, key) {
    const base = +((settings || {}).dailyGoalMin) || 0;
    const vac = vacOf(settings);
    if (!inVac(vac, key)) return base;
    return isSchoolDay(vac, key) ? schoolGoal(settings, vac) : vacGoal(settings, vac);
  }
  // 오늘 방학의 어디쯤인가
  //  phase: 'before' | 'on' | 'after', dLeft: 방학까지 / 개학까지 남은 날, day: 방학 며칠째, pct: 지난 비율
  function vacPhase(vac, today) {
    if (!vac || !isKey(today)) return null;
    if (today < vac.start) return { phase: 'before', dLeft: daysBetween(today, vac.start), day: 0, pct: 0 };
    if (today > vac.end) return { phase: 'after', dLeft: 0, day: vac.days, pct: 100, since: daysBetween(vac.back, today) };
    const day = daysBetween(vac.start, today) + 1;
    return { phase: 'on', dLeft: daysBetween(today, vac.back), day, pct: Math.round(((day - 1) / vac.days) * 100) };
  }
  // 방학 목표 시험 (가장 최근에 만든 것)
  function vacExam(state) {
    const list = ((state && state.exams) || []).filter((e) => e && e.vac);
    return list.length ? list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0] : null;
  }
  // 방학 기간(또는 from~to)을 돌아본 요약
  //  { from, to, total, days(공부한 날), goalDays, morningDays, schoolDays, avg, best: { key, min }, streak, subjects: [{ id, min }] }
  function review(state, settings, from, to) {
    const sessions = (state && state.sessions) || [];
    const vac = vacOf(settings);
    const byDay = minutesByDay(sessions, from, to);
    const keys = dayList(from, to);
    let goalDays = 0, morningDays = 0, run = 0, streak = 0, best = null;
    keys.forEach((k) => {
      const m = byDay[k] || 0;
      const g = goalFor(settings, k);
      if (m > 0 && g > 0 && m >= g) goalDays++;
      if (m > 0 && morningOk(firstStart(sessions, k), vac ? vac.morning : MORNING)) morningDays++;
      run = m > 0 ? run + 1 : 0;
      streak = Math.max(streak, run);
      if (m > 0 && (!best || m > best.min)) best = { key: k, min: m };
    });
    const bySub = {};
    for (const s of sessions) {
      if (!counted(s)) continue;
      const k = dayKey(s.endedAt);
      if (k < from || k > to) continue;
      const id = s.subjectId || 'none';
      bySub[id] = (bySub[id] || 0) + +s.minutes;
    }
    const total = sum(byDay);
    const studied = Object.keys(byDay).filter((k) => byDay[k] > 0).length;
    return {
      from, to, total, days: studied, span: keys.length, goalDays, morningDays, streak, best,
      avg: keys.length ? Math.round(total / keys.length) : 0,
      subjects: Object.keys(bySub).sort((a, b) => bySub[b] - bySub[a]).map((id) => ({ id: id === 'none' ? null : id, min: Math.round(bySub[id]) })),
    };
  }

  /* ---------- 겨울 시즌 ---------- */
  const seasonDays = (S) => daysBetween((S || SEASON).start, (S || SEASON).end) + 1;
  // 등급 표 [{ id, name, h, min(필요한 분) }]
  function tierTable(S) {
    const n = seasonDays(S);
    return TIERS.map((t) => Object.assign({}, t, { min: Math.round(t.h * n * SHARE) * 60 }));
  }
  // 분 → { tier, index, next, toNext(분), pct(다음 등급까지 0~100) }
  function tierOf(minutes, S) {
    const table = tierTable(S);
    let i = 0;
    for (let k = 0; k < table.length; k++) if (minutes >= table[k].min) i = k;
    const next = table[i + 1] || null;
    const from = table[i].min;
    return {
      tier: table[i], index: i, next,
      toNext: next ? Math.max(0, next.min - minutes) : 0,
      pct: next ? Math.max(0, Math.min(100, Math.floor(((minutes - from) / (next.min - from)) * 100))) : 100,
    };
  }
  // 오늘 시즌의 어디쯤인가: phase 'before' | 'on' | 'after'
  function seasonPhase(today, S) {
    S = S || SEASON;
    if (today < S.start) return { phase: 'before', dLeft: daysBetween(today, S.start), day: 0 };
    if (today > S.end) return { phase: 'after', dLeft: 0, day: seasonDays(S) };
    return { phase: 'on', dLeft: daysBetween(today, S.end), day: daysBetween(S.start, today) + 1 };
  }
  // 시즌 기록: total(등급에 쓰는 모든 기록), ranked(순위에 쓰는 잰 기록), rankDays({ 날짜: 분 }, 서버에 보냄)
  function seasonStats(state, today, S) {
    S = S || SEASON;
    const to = today < S.end ? today : S.end;
    const sessions = (state && state.sessions) || [];
    const all = minutesByDay(sessions, S.start, to);
    const rankDays = minutesByDay(sessions, S.start, to, measured);
    const total = sum(all), ranked = sum(rankDays);
    return Object.assign({ total, ranked, byDay: all, rankDays, phase: seasonPhase(today, S) }, tierOf(total, S));
  }

  /* ---------- 주간 도전 과제 ---------- */
  // w: { days: [그 주의 시즌 날짜], n: 날 수, byDay, rankDays, sessions, reviews, settings }
  const scale = (base, n, lo) => Math.max(lo || 1, Math.min(base, Math.round((base * n) / 7)));
  const CHALLENGES = {
    days7: { name: '날마다 30분 넘게 공부하기', unit: 'day', target: (n) => n, value: (w) => w.days.filter((k) => (w.byDay[k] || 0) >= 30).length },
    big3: { name: '3시간 넘게 공부한 날 3번', unit: 'day', target: (n) => scale(3, n), value: (w) => w.days.filter((k) => (w.byDay[k] || 0) >= 180).length },
    goal5: { name: '하루 목표 채운 날 5번', unit: 'day', target: (n) => scale(5, n), value: (w) => w.days.filter((k) => { const g = goalFor(w.settings, k); return g > 0 && (w.byDay[k] || 0) >= g; }).length },
    timer15: { name: '타이머·스톱워치로 15시간', unit: 'min', target: (n) => Math.max(60, Math.round((900 * n) / 7 / 30) * 30), value: (w) => w.days.reduce((a, k) => a + (w.rankDays[k] || 0), 0) },
    morning2: { name: '아침 9시 전에 공부 시작 2번', unit: 'day', target: (n) => (n <= 3 ? 1 : 2), value: (w) => w.days.filter((k) => morningOk(firstStart(w.sessions, k), MORNING)).length },
    cards300: { name: '플래시카드 300장 복습', unit: 'card', target: (n) => Math.max(30, Math.round((300 * n) / 7 / 10) * 10), value: (w) => w.reviews.filter((r) => r && w.days.includes(dayKey(r.at))).length },
    subj4: { name: '4과목 넘게 공부하기', unit: 'subj', target: (n) => (n >= 4 ? 4 : Math.max(1, n)), value: (w) => new Set(w.sessions.filter((s) => counted(s) && s.subjectId && w.days.includes(dayKey(s.endedAt))).map((s) => s.subjectId)).size },
    long2: { name: '한 번에 2시간 넘게 집중 2번', unit: 'time', target: (n) => (n <= 3 ? 1 : 2), value: (w) => w.sessions.filter((s) => measured(s) && +s.minutes >= 120 && w.days.includes(dayKey(s.endedAt))).length },
  };
  // 주마다 시간 하나 + 습관 하나 + 그 밖의 것 하나 (모두 같은 과제)
  const SETS = { time: ['big3', 'timer15', 'goal5'], habit: ['days7', 'morning2'], other: ['cards300', 'subj4', 'long2'] };
  const weekCount = (S) => { S = S || SEASON; return Math.floor(daysBetween(mondayOf(S.start), mondayOf(S.end)) / 7) + 1; };
  function weekIndexOf(key, S) {
    S = S || SEASON;
    if (key < S.start) return -1;
    return Math.floor(daysBetween(mondayOf(S.start), mondayOf(key < S.end ? key : S.end)) / 7);
  }
  const challengeIds = (w) => [SETS.time[w % 3], SETS.habit[w % 2], SETS.other[w % 3]];
  // 그 주 (w번째, 0부터)의 도전 과제와 진행
  function week(state, w, today, S) {
    S = S || SEASON;
    const mon = addDay(mondayOf(S.start), w * 7);
    const days = dayList(mon, addDay(mon, 6)).filter((k) => k >= S.start && k <= S.end);
    const upto = days.filter((k) => k <= today);
    const sessions = (state && state.sessions) || [];
    const settings = (state && state.settings) || {};
    const ctx = {
      days: upto, n: days.length, sessions, settings,
      byDay: minutesByDay(sessions, days[0], days[days.length - 1]),
      rankDays: minutesByDay(sessions, days[0], days[days.length - 1], measured),
      reviews: (state && state.reviewLog) || [],
    };
    const list = challengeIds(w).map((id) => {
      const c = CHALLENGES[id];
      const target = c.target(days.length);
      const value = Math.min(target, c.value(ctx));
      return { id, name: c.name, unit: c.unit, target, value, done: value >= target };
    });
    return {
      index: w, from: days[0], to: days[days.length - 1], days, list,
      open: today >= days[0] && today <= days[days.length - 1], over: today > days[days.length - 1], ahead: today < days[0],
      stamps: list.filter((c) => c.done).length,
    };
  }
  // 지금까지 모은 눈송이 도장 수 (지난주들 + 이번 주)
  function stamps(state, today, S) {
    S = S || SEASON;
    const last = weekIndexOf(today, S);
    let n = 0;
    for (let w = 0; w <= last && w < weekCount(S); w++) n += week(state, w, today, S).stamps;
    return { got: n, max: weekCount(S) * 3 };
  }

  const api = {
    SEASON, SCHOOL, TIERS, PIECES, SHARE, CHALLENGES, MORNING,
    isKey, addDay, daysBetween, weekday, mondayOf, dayList, md, mdShort,
    measured, minutesByDay, firstStart, morningOk,
    vacOf, inVac, isSchoolDay, vacGoal, schoolGoal, goalFor, vacPhase, vacExam, review,
    seasonDays, tierTable, tierOf, seasonPhase, seasonStats,
    weekCount, weekIndexOf, challengeIds, week, stamps,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Winter = api;
})(typeof window !== 'undefined' ? window : globalThis);
