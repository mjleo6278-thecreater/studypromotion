/* 방학 하루 일과표 계산 (v5.5) — 순수 함수. 화면은 js/routine.js, 시험은 tests/routine.test.js
 *
 * settings.routine = {
 *   sets: [{ id, days: [0~6 (0=일)], blocks }],   요일 일과표. 모든 요일은 꼭 한 일과표에만 들어 있다 (같은 일과를 쓰는 요일끼리 묶음)
 *   school: { blocks } | null,                    방학 중 등교일(settings.vac.school) 일과표. 없으면 그 요일 일과표를 그대로 쓴다
 *   fill: { … }                                   '하루 채우기' 창에 마지막으로 고른 값
 * }
 * 칸 { id, s, e, k: 'study'|'life', sid 과목 id | null, t 이름 }  s·e는 하루의 분(0~1439, e는 1440도 됨). e <= s면 자정을 넘긴 칸 (잠 23:30 ~ 7:30)
 * 한 일과표 안의 칸은 서로 겹치지 않는다 (새로 넣은 칸이 이기고, 겹친 칸은 줄거나 나뉜다)
 * 공부 칸은 방학 동안 타임테이블·‘공부 시작하기’에 그날 일정처럼 나온다. 저장된 일정(events)에는 넣지 않고 볼 때마다 만든다 (id 'rt|일과표|칸')
 */
(function (root) {
  const Schedule = root.Schedule || (typeof require !== 'undefined' ? require('./schedule.js') : null);
  const Winter = root.Winter || (typeof require !== 'undefined' ? require('./winter.js') : null);
  const DAY = 1440;
  const ORDER = [1, 2, 3, 4, 5, 6, 0]; // 월요일부터
  const WD = '일월화수목금토';
  const SCHOOL = 'school';
  let seq = 0;
  const uid = () => 'r' + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 5);
  const mod = (m) => ((m % DAY) + DAY) % DAY;
  const len = (b) => (b.e > b.s ? b.e - b.s : b.e + DAY - b.s);
  const copyBlocks = (list) => (list || []).map((b) => Object.assign({}, b, { id: uid() }));

  /* ---------- 읽기 ---------- */
  const isMin = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
  function cleanBlock(b) {
    if (!b || typeof b !== 'object' || !isMin(b.s, DAY - 1) || !isMin(b.e, DAY) || b.s === b.e) return null;
    const k = b.k === 'study' ? 'study' : 'life';
    return { id: typeof b.id === 'string' && b.id ? b.id : uid(), s: b.s, e: b.e, k, sid: k === 'study' && b.sid ? String(b.sid) : null, t: String(b.t == null ? '' : b.t).trim().slice(0, 20) };
  }
  // 겹친 칸이 있으면(다른 기기의 이상한 기록 등) 뒤의 것이 이긴다
  const cleanBlocks = (list) => (Array.isArray(list) ? list : []).slice(0, 60).map(cleanBlock).filter(Boolean).reduce((a, b) => put(a, b), []);
  // 저장된 값 → 바른 모양. 일과표가 없으면 null
  function read(settings) {
    const r = settings && settings.routine;
    if (!r || typeof r !== 'object' || !Array.isArray(r.sets) || !r.sets.length) return null;
    const seen = new Set();
    let sets = r.sets.filter((x) => x && typeof x === 'object').map((x) => ({
      id: typeof x.id === 'string' && x.id && x.id !== SCHOOL ? x.id : uid(),
      days: (Array.isArray(x.days) ? x.days : []).filter((d) => ORDER.includes(d) && !seen.has(d) && seen.add(d)),
      blocks: cleanBlocks(x.blocks),
    })).filter((x) => x.days.length);
    if (!sets.length) return null;
    ORDER.forEach((d) => { if (!seen.has(d)) sets[0].days.push(d); });
    sets = tidy(sets);
    return { sets, school: r.school && typeof r.school === 'object' ? { blocks: cleanBlocks(r.school.blocks) } : null, fill: r.fill && typeof r.fill === 'object' ? r.fill : null };
  }
  const rank = (d) => ORDER.indexOf(d);
  function tidy(sets) {
    sets.forEach((x) => x.days.sort((a, b) => rank(a) - rank(b)));
    return sets.filter((x) => x.days.length).sort((a, b) => rank(a.days[0]) - rank(b.days[0]));
  }

  /* ---------- 요일 묶기 ---------- */
  function dayName(days) {
    const k = days.slice().sort((a, b) => rank(a) - rank(b)).join('');
    if (k === '1234560') return '매일';
    if (k === '12345') return '평일';
    if (k === '60') return '주말';
    if (days.length === 1) return WD[days[0]] + '요일';
    const r = days.map(rank).sort((a, b) => a - b);
    if (r.length >= 3 && r[r.length - 1] - r[0] === r.length - 1) return WD[ORDER[r[0]]] + '~' + WD[ORDER[r[r.length - 1]]];
    return r.map((i) => WD[ORDER[i]]).join('·');
  }
  // 요일 하나를 다른 일과표로 옮긴다. to: 일과표 id | 'new'(지금 일과를 복사해 따로). 요일이 하나도 안 남은 일과표는 없어진다
  function moveDay(r, day, to) {
    const from = r.sets.find((x) => x.days.includes(day));
    if (!from || from.id === to || (to === 'new' && from.days.length === 1)) return r;
    let target = r.sets.find((x) => x.id === to);
    if (to !== 'new' && !target) return r;
    const sets = r.sets.map((x) => ({ id: x.id, days: x.days.filter((d) => d !== day), blocks: x.blocks }));
    if (to === 'new') sets.push({ id: uid(), days: [day], blocks: copyBlocks(from.blocks) });
    else { target = sets.find((x) => x.id === to); target.days.push(day); }
    return Object.assign({}, r, { sets: tidy(sets) });
  }
  const PRESETS = [
    { id: 'all', name: '매일 같게', groups: [[1, 2, 3, 4, 5, 6, 0]] },
    { id: 'week', name: '평일 / 주말', groups: [[1, 2, 3, 4, 5], [6, 0]] },
    { id: 'mwf', name: '월·수·금 / 화·목 / 주말', groups: [[1, 3, 5], [2, 4], [6, 0]] },
    { id: 'each', name: '요일마다 다르게', groups: ORDER.map((d) => [d]) },
  ];
  const presetOf = (r) => { const key = (g) => g.map((x) => x.slice().sort().join('')).sort().join('/'); const k = key(r.sets.map((x) => x.days)); const p = PRESETS.find((x) => key(x.groups) === k); return p ? p.id : ''; };
  // 묶음을 한꺼번에 바꾼다. 묶음마다 그 첫 요일이 쓰던 일과를 물려받는다
  function regroup(r, presetId) {
    const p = PRESETS.find((x) => x.id === presetId);
    if (!p) return r;
    const used = new Set();
    const sets = p.groups.map((g) => {
      const src = r.sets.find((x) => x.days.includes(g[0]));
      const keep = !used.has(src.id);
      used.add(src.id);
      return { id: keep ? src.id : uid(), days: g.slice(), blocks: keep ? src.blocks : copyBlocks(src.blocks) };
    });
    return Object.assign({}, r, { sets: tidy(sets) });
  }

  // 그날 쓰는 일과표 { id, blocks, days? }. 방학이 아니면 null
  function setFor(r, vac, key) {
    if (!r || !Winter.inVac(vac, key)) return null;
    if (r.school && Winter.isSchoolDay(vac, key)) return { id: SCHOOL, blocks: r.school.blocks };
    return r.sets.find((x) => x.days.includes(Schedule.weekday(key))) || null;
  }
  const byId = (r, id) => (id === SCHOOL ? (r.school ? { id: SCHOOL, blocks: r.school.blocks } : null) : r.sets.find((x) => x.id === id) || null);
  function withBlocks(r, id, blocks) {
    if (id === SCHOOL) return Object.assign({}, r, { school: { blocks } });
    return Object.assign({}, r, { sets: r.sets.map((x) => (x.id === id ? Object.assign({}, x, { blocks }) : x)) });
  }

  /* ---------- 칸 넣기·빼기 ---------- */
  const sortBlocks = (l) => l.sort((a, b) => a.s - b.s);
  const mk = (b, s, l, id) => { const e = s + l; return Object.assign({}, b, { id, s: mod(s), e: e % DAY === 0 ? (mod(s) === 0 ? DAY : 0) : mod(e) }); };
  // 칸 하나를 넣는다(같은 id가 있으면 바꾼다). 겹친 다른 칸은 겹치는 만큼 줄고, 가운데가 겹치면 둘로 나뉘고, 다 덮이면 없어진다
  function put(blocks, nb) {
    const out = [], L = len(nb);
    blocks.forEach((b) => {
      if (b.id === nb.id) return;
      // nb가 시작하는 때를 0으로 보고 b의 자리를 잰다. b에서 [0, L)를 뺀 나머지를 남긴다
      const a = mod(b.s - nb.s), z = a + len(b);
      const parts = [];
      const add = (x, y) => { if (y > x) parts.push([x, y]); };
      if (a >= L) { add(a, Math.min(z, DAY)); if (z > DAY + L) add(DAY + L, z); }
      else { add(L, Math.min(z, DAY)); if (z > DAY + L) add(DAY + L, z); }
      // 한 바퀴를 넘어 이어진 두 조각이 맞닿으면 하나로 (겹치지 않은 칸은 그대로 남는다)
      if (parts.length === 1 && parts[0][0] === a && parts[0][1] === z) { out.push(b); return; }
      parts.forEach(([x, y], i) => out.push(mk(b, nb.s + x, y - x, i ? uid() : b.id)));
    });
    out.push(Object.assign({}, nb));
    return sortBlocks(out);
  }
  const remove = (blocks, id) => blocks.filter((b) => b.id !== id);
  // 넣으면 줄거나 없어지는 다른 칸들 (창에서 미리 알려 줄 때)
  const hits = (blocks, nb) => blocks.filter((b) => { if (b.id === nb.id) return false; return mod(b.s - nb.s) < len(nb) || mod(nb.s - b.s) < len(b); });
  // 빈 시간 [{ s, e }]
  function gaps(blocks) {
    if (!blocks.length) return [{ s: 0, e: DAY }];
    const l = sortBlocks(blocks.slice()), out = [];
    l.forEach((b, i) => { const n = l[(i + 1) % l.length], g = mod(n.s - b.e); if (l.length > 1 ? g > 0 : len(b) < DAY) out.push({ s: mod(b.e), e: n.s === 0 ? DAY : n.s }); });
    return out;
  }
  const studyMin = (blocks) => (blocks || []).reduce((a, b) => a + (b.k === 'study' ? len(b) : 0), 0);
  // 그 시각(하루의 분)이 든 칸
  const at = (blocks, m) => blocks.find((b) => mod(m - b.s) < len(b)) || null;

  /* ---------- 하루 채우기 ---------- */
  // o: { wake, sleep, meals: [아침, 점심, 저녁] (분 | null), study 분, chunk 한 번에 분, subs: [과목 id] }
  // 밥 1시간, 공부와 공부 사이 30분 쉬기. 공부는 앞에서부터 채우고 남은 때는 '자유'. 반환 { blocks, study 넣은 공부 분 }
  const REST = 30, MEAL = 60, MEALS = ['아침', '점심', '저녁'];
  function fill(o) {
    const W = o.wake, awake = mod(o.sleep - W) || DAY;
    const blocks = [];
    const life = (t, a, l) => blocks.push(mk({ k: 'life', sid: null, t }, W + a, l, uid()));
    if (awake < DAY) life('잠', awake, DAY - awake);
    // 일어난 때부터 잰 밥 자리 (자는 때와 겹치거나 앞 밥과 겹치면 뺀다)
    const meals = [];
    (o.meals || []).forEach((m, i) => {
      if (m == null) return;
      const a = mod(m - W), last = meals[meals.length - 1];
      if (a + MEAL > awake || (last && a < last.a + MEAL)) return;
      meals.push({ a, t: MEALS[i] });
      life(MEALS[i], a, MEAL);
    });
    const frees = [];
    let p = 0;
    meals.concat([{ a: awake, end: true }]).forEach((m) => { if (m.a > p) frees.push([p, m.a]); p = m.a + MEAL; });
    const subs = (o.subs || []).filter(Boolean), chunk = Math.max(10, o.chunk || 90), least = Math.min(30, chunk);
    let left = Math.max(0, o.study || 0), n = 0, put0 = 0;
    frees.forEach(([a, z]) => {
      let t = a;
      while (left > 0 && z - t >= least) {
        let l = Math.min(chunk, left, Math.floor((z - t) / 5) * 5);
        if (left - l < 15 && t + left <= z) l = left; // 몇 분만 남으면 새 칸 대신 이 칸을 늘린다
        blocks.push(mk({ k: 'study', sid: subs.length ? subs[n++ % subs.length] : null, t: '' }, W + t, l, uid()));
        t += l; left -= l; put0 += l;
        if (left > 0 && z - t >= REST + least) { life('쉬기', t, REST); t += REST; } else break;
      }
      if (z > t) life(z - t > 60 ? '자유' : '쉬기', t, z - t);
    });
    return { blocks: sortBlocks(blocks), study: put0 };
  }

  /* ---------- 그날의 일과 ---------- */
  const evOf = (set, b, key) => ({
    id: ['rt', set.id, b.id].join('|'), kind: b.k === 'study' ? 'study' : 'other', title: b.t, subjectId: b.sid, taskId: null,
    date: key, start: Schedule.fmtHM(b.s), end: Schedule.fmtHM(b.e), repeat: null, skip: [], routine: true,
  });
  // 그날의 칸들 [{ b, ev, from, to, minutes }] (시작 순). 방학이 아니거나 일과표가 없으면 []
  function dayOf(settings, key) {
    const set = setFor(read(settings), Winter.vacOf(settings), key);
    if (!set) return [];
    return set.blocks.map((b) => { const ev = evOf(set, b, key); const [from, to] = Schedule.span(ev, key); return { b, ev, id: ev.id, date: key, from, to, minutes: Math.round((to - from) / 60000) }; }).sort((x, y) => x.from - y.from);
  }
  // 타임테이블에 보일 공부 칸(일정 모양). 따로 넣은 일정(events)과 절반 넘게 겹치면 그 일정이 먼저라 뺀다
  function events(settings, key, real) {
    const list = dayOf(settings, key).filter((o) => o.b.k === 'study');
    if (!list.length) return [];
    const own = Schedule.forDay(real || [], key);
    return list.filter((o) => { const ms = own.reduce((a, x) => a + Math.max(0, Math.min(x.to, o.to) - Math.max(x.from, o.from)), 0); return ms < (o.to - o.from) / 2; }).map((o) => o.ev);
  }
  // 저장된 일정 + 그날들의 일과 (keys: 날짜들)
  function merged(state, keys) {
    const real = state.events || [];
    return keys.reduce((a, k) => a.concat(events(state.settings, k, real)), real.slice());
  }
  function find(settings, id, key) {
    const o = dayOf(settings, key).find((x) => x.id === id);
    return o ? o.ev : null;
  }
  // 지금 칸과 다음 칸 (어제 시작해 자정을 넘긴 칸도 본다) { cur, next }
  function nowNext(settings, key, t) {
    const l = [-1, 0, 1].reduce((a, n) => a.concat(dayOf(settings, Schedule.shiftKey(key, n))), []).sort((a, b) => a.from - b.from);
    // 요일마다 자는 시각이 달라 어제 칸과 오늘 칸이 겹치면 나중에 시작한 것
    const cur = l.filter((o) => o.from <= t && o.to > t).pop() || null;
    const next = l.find((o) => o.from > t) || null;
    return { cur, next };
  }
  // 공부 칸을 얼마나 지켰나 (계획의 80% 넘게 = 타임테이블 일정과 같은 규칙) { done, total }
  function kept(settings, key, sessions, t, live) {
    const l = dayOf(settings, key).filter((o) => o.b.k === 'study');
    return { total: l.length, done: l.filter((o) => Schedule.status(o, sessions, t, live) === 'done').length };
  }
  // 과목을 지웠을 때: 이름만 남긴다 (settings.routine을 직접 고친다)
  function dropSubject(settings, id, name) {
    const r = settings && settings.routine;
    if (!r || typeof r !== 'object') return;
    (Array.isArray(r.sets) ? r.sets : []).concat(r.school ? [r.school] : []).forEach((x) => (Array.isArray(x && x.blocks) ? x.blocks : []).forEach((b) => { if (b && b.sid === id) { if (!b.t) b.t = String(name || '').slice(0, 20); b.sid = null; } }));
  }

  const api = { DAY, ORDER, SCHOOL, PRESETS, REST, uid, mod, len, read, dayName, moveDay, presetOf, regroup, setFor, byId, withBlocks, copyBlocks, put, remove, hits, gaps, studyMin, at, fill, dayOf, events, merged, find, nowNext, kept, dropSubject };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RoutineCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
