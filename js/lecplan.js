/* 인강 날짜 자동 배정 계산 (5.4, 순수 함수). 화면은 js/course.js가 그린다.
 *
 * 강좌(js/scope.js course)의 남은 강을 날짜에 나눠 플래너 할 일로 넣는다. 날짜는 할 일의 due에만 있다:
 * 플래너에서 옮기면 진도표의 날짜도 따라 바뀐다.
 *   강마다 한 줄:  { topicId: 강 id, skip: ['복습'], auto: true }  skip = 이 줄에서 빼는 단계 (다른 날에 따로 하는 것)
 *   복습은 따로:   { topicId: 그 강의 '복습' 칸 id, auto: true }    들은 뒤 다른 날에
 *   auto = 여기서 만든 할 일. 다시 나누거나 계획을 지울 때 안 끝낸 auto만 바꾸고 지운다. 손으로 넣은 할 일은 지우지 않는다
 * 고른 것은 강좌에 남긴다: n.course.plan = { mode: 'end'(끝낼 날)|'per'(하루 몇 강), end, per, wds: [0~6], later: ['복습'], gap: 0|3|7 }
 *   gap = 며칠 뒤에 복습할지. 0이면 다음 듣는 날. 그날이 듣는 요일이 아니면 그 뒤 첫 듣는 날
 */
(function (root) {
  'use strict';
  const need = (name, file) => root[name] || (typeof require === 'function' ? require(file) : null);
  const Scope = need('Scope', './scope.js');
  const S = need('Schedule', './schedule.js');
  const P = need('Plan', './plan.js');
  const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
  const LATER = ['복습']; // 강과 다른 날에 하는 단계
  const GAPS = [0, 3, 7];
  const PER_MAX = 20;
  const SPAN = 1100; // 날짜를 찾아보는 최대 일수

  const cleanWds = (a) => { const out = Array.isArray(a) ? [...new Set(a.map(Number))].filter((d) => d >= 0 && d <= 6).sort() : []; return out; };
  // 강좌에 남긴 설정(없으면 처음 값). end: 처음에 고를 끝낼 날
  function settingsOf(course, end) {
    const p = (course && course.course && course.course.plan) || {};
    const wds = cleanWds(p.wds);
    return { mode: p.mode === 'per' ? 'per' : 'end', end: S.isKey(p.end) ? p.end : S.isKey(end) ? end : '', per: Math.max(1, Math.min(PER_MAX, Math.round(+p.per) || 1)),
      wds: wds.length ? wds : ALL_DAYS.slice(), later: Array.isArray(p.later) ? p.later.slice() : LATER.slice(), gap: GAPS.includes(+p.gap) ? +p.gap : 0 };
  }
  // key부터(그날 포함) 첫 듣는 날
  function onStudyDay(key, wds) {
    for (let i = 0; i < 7; i++) { const k = S.shiftKey(key, i); if (wds.includes(S.weekday(k))) return k; }
    return key;
  }
  const reviewDay = (key, o) => onStudyDay(S.shiftKey(key, o.gap || 1), o.wds);
  // start~end(둘 다 넣음)의 듣는 날. max개까지
  function studyDays(start, end, wds, max) {
    const out = [];
    for (let i = 0, k = start; i < SPAN && out.length < max && (!end || k <= end); i++, k = S.shiftKey(k, 1)) if (wds.includes(S.weekday(k))) out.push(k);
    return out;
  }

  // 나누기. o: settingsOf 모양 + start. 반환
  //  { items: [{ row, cell(복습 칸, 강이면 null), key }], lecs: 나눈 강 수, days: 강을 듣는 날 수, min, max(하루 강 수), last(마지막 강 날), end(맨 마지막 날), over(끝낼 날을 넘기는 복습 수) }
  //  나눌 날이 없으면 null
  function build(topics, courseId, o) {
    const g = Scope.courseGrid(topics, courseId);
    if (!g || !S.isKey(o.start) || !o.wds.length || (o.mode === 'per' && !(o.per >= 1)) || (o.mode === 'end' && !S.isKey(o.end))) return null;
    const later = laterOf(g, o.later);
    const isLater = (c) => later.includes(c.step);
    const lecs = g.rows.filter((r) => r.cells.some((c) => !isLater(c) && !c.done));
    const heard = g.rows.filter((r) => !lecs.includes(r) && !r.all); // 다 들었고 복습만 남은 강
    const items = [], per = new Map();
    if (lecs.length) {
      let days;
      if (o.mode === 'per') days = studyDays(o.start, null, o.wds, Math.ceil(lecs.length / o.per));
      else {
        const all = studyDays(o.start, o.end, o.wds, SPAN);
        // 마지막 복습까지 끝낼 날 안에 들어오게, 강은 그만큼 일찍 끝낸다
        const early = lecs.some((r) => r.cells.some((c) => isLater(c) && !c.done)) ? all.filter((k) => reviewDay(k, o) <= o.end) : all;
        days = early.length ? early : all;
      }
      if (!days.length) return null;
      lecs.forEach((row, i) => {
        const key = days[o.mode === 'per' ? Math.floor(i / o.per) : Math.floor((i * days.length) / lecs.length)];
        per.set(key, (per.get(key) || 0) + 1);
        items.push({ row, cell: null, key });
        row.cells.forEach((c) => { if (isLater(c) && !c.done) items.push({ row, cell: c, key: reviewDay(key, o) }); });
      });
    }
    if (heard.length) {
      const days = studyDays(o.start, o.mode === 'end' ? o.end : null, o.wds, heard.length);
      if (!days.length) return null;
      heard.forEach((row, i) => row.cells.forEach((c) => { if (!c.done) items.push({ row, cell: c, key: days[Math.floor((i * days.length) / heard.length)] }); }));
    }
    const n = [...per.values()], keys = [...per.keys()];
    return { items, lecs: lecs.length, later, days: per.size, min: n.length ? Math.min(...n) : 0, max: n.length ? Math.max(...n) : 0, last: keys.length ? keys[keys.length - 1] : null,
      end: items.reduce((a, x) => (x.key > a ? x.key : a), ''), over: o.mode === 'end' ? items.filter((x) => x.key > o.end).length : 0 };
  }
  // 다른 날에 할 단계: 이 강좌에 있는 것만. 모든 단계가 그렇다면 나누지 않는다
  function laterOf(g, later) {
    const out = (later || []).filter((t) => g.steps.includes(t));
    return out.length < g.steps.length ? out : [];
  }

  // 이 강좌의 강·단계 칸 id
  const idsOf = (topics, courseId) => { const s = new Set(Scope.subtreeIds(topics, courseId)); s.delete(courseId); return s; };
  const titleOf = (topics, course, row, cell) => Scope.labelOf(topics, cell ? cell.id : row.node.id).slice(0, 120);

  // 나눈 날짜를 플래너에 넣는다 (state를 직접 고침). 이미 있는 안 끝낸 할 일은 날짜만 바꾼다. 반환 build 결과 또는 null
  function apply(state, courseId, o, env) {
    const topics = state.topics;
    const r = build(topics, courseId, o);
    const course = topics.find((n) => n.id === courseId);
    if (!r || !r.items.length) return null;
    const ids = idsOf(topics, courseId);
    const have = new Map();
    state.tasks.forEach((t) => { if (t && !t.done && ids.has(t.topicId)) { const h = have.get(t.topicId); if (!h || (t.auto && !h.auto)) have.set(t.topicId, t); } });
    const used = new Set();
    r.items.forEach((it, i) => {
      const id = it.cell ? it.cell.id : it.row.node.id;
      let t = have.get(id);
      if (!t) {
        t = P.topicTask(state, id, it.key, { uid: env.uid, now: env.now + i });
        if (!t) return;
        t.title = titleOf(topics, course, it.row, it.cell);
        t.auto = true;
        state.tasks.push(t);
      }
      used.add(t.id);
      t.due = it.key;
      delete t.from;
      delete t.pos;
      if (!it.cell && r.later.length) t.skip = r.later.slice(); else delete t.skip;
    });
    state.tasks = state.tasks.filter((t) => !(t && t.auto && !t.done && ids.has(t.topicId) && !used.has(t.id)));
    course.course.plan = { mode: o.mode, per: o.per, wds: o.wds.slice(), later: o.later.slice(), gap: o.gap };
    if (o.mode === 'end') {
      course.course.plan.end = o.end;
      const ex = (state.exams || []).find((e) => e.id === course.examId);
      if (ex && ex.date === o.end) delete course.course.due; else course.course.due = o.end;
    }
    return r;
  }
  // 계획 지우기: 여기서 만든 안 끝낸 할 일과 설정을 지운다. 반환 지운 할 일 수
  function clear(state, courseId) {
    const ids = idsOf(state.topics, courseId), n = state.tasks.length;
    state.tasks = state.tasks.filter((t) => !(t && t.auto && !t.done && ids.has(t.topicId)));
    const c = state.topics.find((x) => x.id === courseId);
    if (c && c.course) delete c.course.plan;
    return n - state.tasks.length;
  }
  // 되돌리기용: 바꾸기 전 할 일과 강좌 설정
  const snapshot = (state, courseId) => JSON.stringify({ tasks: state.tasks, course: (state.topics.find((x) => x.id === courseId) || {}).course });
  function restore(state, courseId, snap) {
    const o = JSON.parse(snap), c = state.topics.find((x) => x.id === courseId);
    state.tasks = o.tasks;
    if (c && o.course) c.course = o.course;
  }

  // 지금 상태. 날짜를 나눈 적이 없으면 null.
  //  dates: 강·칸 id → 날짜(끝낸 할 일의 날짜도), today: 오늘 할 [{ row, cell }], lateLec·lateRev: 밀린 강·복습 수, none: 날짜 없는 강 수
  //  밀림 = 안 끝냈는데 날짜가 지났거나, 지난 날에서 오늘로 옮겨 온 것
  function status(state, courseId, today, grid) {
    const g = grid || Scope.courseGrid(state.topics, courseId);
    if (!g) return null;
    const ids = new Set();
    g.rows.forEach((r) => { ids.add(r.node.id); r.cells.forEach((c) => ids.add(c.id)); });
    const by = new Map();
    let auto = false;
    (state.tasks || []).forEach((t) => {
      if (!t || !ids.has(t.topicId)) return;
      if (t.auto && !t.done) auto = true;
      const h = by.get(t.topicId);
      if (!h || (h.done && !t.done)) by.set(t.topicId, t);
    });
    const plan = g.course.course.plan;
    if (!plan && !auto) return null;
    const out = { dates: new Map(), today: [], lateLec: 0, lateRev: 0, none: 0, left: 0 };
    const later = laterOf(g, plan ? plan.later : LATER);
    by.forEach((t, id) => { if (S.isKey(t.due)) out.dates.set(id, t.due); });
    const look = (id, x, late) => {
      const t = by.get(id);
      if (!t || t.done || !S.isKey(t.due)) return false;
      if (t.due < today || (t.due === today && t.from && t.from < today)) out[late]++;
      if (t.due === today) out.today.push(x);
      return true;
    };
    g.rows.forEach((row) => {
      if (row.all) return;
      out.left++;
      if (row.cells.some((c) => !c.done && !later.includes(c.step)) && !look(row.node.id, { row, cell: null }, 'lateLec')) out.none++;
      row.cells.forEach((c) => { if (!c.done && later.includes(c.step)) look(c.id, { row, cell: c }, 'lateRev'); });
    });
    return out;
  }
  // 다시 나누기를 시작할 날: 오늘 할 강을 벌써 끝냈으면 내일부터
  function startDay(state, courseId, today) {
    const ids = idsOf(state.topics, courseId);
    const mine = (state.tasks || []).filter((t) => t && t.due === today && ids.has(t.topicId));
    return mine.length && mine.every((t) => t.done) ? S.shiftKey(today, 1) : today;
  }

  // 강좌·강·칸이 지워진 뒤: 여기서 만든 안 끝낸 할 일 가운데 가리키는 범위가 없는 것을 뺀다. 반환 바뀌었나
  function prune(state) {
    if (!(state.tasks || []).some((t) => t && t.auto && !t.done)) return false;
    const ids = new Set((state.topics || []).map((n) => n.id)), n = state.tasks.length;
    state.tasks = state.tasks.filter((t) => !(t && t.auto && !t.done && !ids.has(t.topicId)));
    return state.tasks.length !== n;
  }
  // 강좌 이름을 바꾼 뒤: 여기서 만든 안 끝낸 할 일의 이름도 (손으로 고친 이름은 그대로)
  function rename(state, courseId, old) {
    const c = state.topics.find((x) => x.id === courseId);
    if (!c || c.title === old) return;
    const ids = idsOf(state.topics, courseId);
    state.tasks.forEach((t) => { if (t && t.auto && !t.done && ids.has(t.topicId) && t.title.startsWith(old + ' ')) t.title = (c.title + t.title.slice(old.length)).slice(0, 120); });
  }

  const api = { ALL_DAYS, LATER, GAPS, PER_MAX, settingsOf, studyDays, build, apply, clear, snapshot, restore, status, startDay, prune, rename };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LecPlan = api;
})(typeof window !== 'undefined' ? window : globalThis);
