/* 하루 공부 리캡 계산 (순수 함수, v5.1)
 *  RecapCore.day(state, key, opts) → 그날 리캡에 쓰는 숫자 모음. 화면은 js/recap.js가 그린다.
 *  - key: 공부 날짜 'YYYY-MM-DD' (하루 시작 시각 기준, Stats.dayKey와 같음)
 *  - opts.goal: 그날 하루 목표(분). 겨울방학이면 Winter.goalFor 값을 넘긴다. 없으면 settings.dailyGoalMin
 *  기록 종류: 집중 타이머(kind 없음) · 스톱워치(kind 'stopwatch') · 잠금(lock) · 직접 기록(manual) · 끝낸 할 일·범위(kind 'done')
 */
(function (root) {
  const Stats = root.Stats || (typeof require === 'function' ? require('./stats.js') : null);
  const HOUR = 3600000;
  const isKey = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);
  // 그 공부 날짜의 한가운데 시각 (하루 시작 시각을 반영). 연속일·앞뒤 날 계산에 쓴다
  function keyTs(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d, 12).getTime() + Stats.dayOffset();
  }
  function shiftKey(key, n) { return Stats.dayKey(Stats.addDays(keyTs(key), n)); }
  function kindOf(s) {
    if (s.kind === 'done') return 'done';
    if (s.manual) return 'manual';
    if (s.lock) return 'lock';
    if (s.kind === 'stopwatch') return 'stopwatch';
    return 'focus';
  }
  // 하루를 네 때로 (시각): 아침 5~12시, 낮 12~18시, 저녁 18~22시, 밤 22~5시
  const PARTS = [
    { id: 'morning', name: '아침', from: 5, to: 12 },
    { id: 'day', name: '낮', from: 12, to: 18 },
    { id: 'evening', name: '저녁', from: 18, to: 22 },
    { id: 'night', name: '밤', from: 22, to: 29 },
  ];
  function partOf(ts) {
    let h = new Date(ts).getHours() + new Date(ts).getMinutes() / 60;
    if (h < 5) h += 24;
    return PARTS.find((p) => h >= p.from && h < p.to) || PARTS[3];
  }

  function day(state, key, opts) {
    opts = opts || {};
    state = state || {};
    if (!isKey(key)) throw new Error('날짜가 아니에요: ' + key);
    const sessions = (state.sessions || []).filter((s) => s && s.endedAt && +s.minutes > 0);
    const subjects = state.subjects || [];
    const subjectOf = (id) => subjects.find((x) => x.id === id) || null;
    const on = sessions.filter((s) => Stats.dayKey(s.endedAt) === key);
    const byDay = Stats.minutesByDay(sessions);
    const total = Math.round(on.reduce((a, s) => a + +s.minutes, 0));
    const goal = Math.max(0, Math.round(opts.goal != null ? +opts.goal || 0 : +((state.settings || {}).dailyGoalMin) || 0));

    // 앞날과 비교: 어제, 그 전 7일 평균(공부 안 한 날도 0분으로 셈), 최근 7일(오늘 포함) 중 가장 많이 한 날인지
    const yKey = shiftKey(key, -1);
    const yesterday = Math.round(byDay[yKey] || 0);
    let prev7 = 0, prevActive = 0, week = [total];
    for (let i = 1; i <= 7; i++) {
      const m = Math.round(byDay[shiftKey(key, -i)] || 0);
      prev7 += m;
      if (m > 0) prevActive++;
      if (i <= 6) week.push(m);
    }
    const avg7 = Math.round(prev7 / 7);
    const bestOfWeek = total > 0 && week.every((m) => m <= total) && week.slice(1).some((m) => m > 0);

    // 과목별 (많은 순)
    const bySub = {};
    on.forEach((s) => { const k = s.subjectId && subjectOf(s.subjectId) ? s.subjectId : 'none'; bySub[k] = (bySub[k] || 0) + +s.minutes; });
    const subjectList = Object.keys(bySub).map((k) => {
      const sb = k === 'none' ? null : subjectOf(k);
      return { id: k === 'none' ? null : k, name: sb ? sb.name : '과목 없음', color: sb ? sb.color : null, minutes: Math.round(bySub[k]), pct: total ? Math.round((bySub[k] / total) * 100) : 0 };
    }).sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
    // 최근 7일(그날 포함) 그 과목 합계
    const weekKeys = new Set([0, 1, 2, 3, 4, 5, 6].map((i) => shiftKey(key, -i)));
    subjectList.forEach((x) => {
      x.week = Math.round(sessions.reduce((a, s) => a + ((s.subjectId && subjectOf(s.subjectId) ? s.subjectId : null) === x.id && weekKeys.has(Stats.dayKey(s.endedAt)) ? +s.minutes : 0), 0));
    });

    // 하루 흐름: 시각 있는 기록만 (직접 기록 중 '공부한 시간만'과 끝낸 할 일은 시각이 없음)
    const tl = Stats.dayTimeline(sessions, key);
    // 띠에 칠할 조각 (시각, ms): 그 공부 날짜 안으로 자른다. midnight = 그 날짜의 0시
    const [yy, mm, dd] = key.split('-').map(Number);
    const midnight = new Date(yy, mm - 1, dd).getTime();
    const d0 = midnight + Stats.dayOffset(), d1 = new Date(yy, mm - 1, dd + 1).getTime() + Stats.dayOffset();
    const segs = [];
    sessions.forEach((s) => {
      const sp = Stats.sessionSpan(s);
      if (!sp) return;
      const a = Math.max(sp[0], d0), b = Math.min(sp[1], d1);
      if (b > a) segs.push({ from: a, to: b, subjectId: s.subjectId && subjectOf(s.subjectId) ? s.subjectId : null });
    });
    segs.sort((a, b) => a.from - b.from);
    let longest = null;
    on.forEach((s) => {
      const k = kindOf(s);
      if (k === 'done') return; // 끝낸 할 일의 예상 시간은 '이어서 한 공부'가 아님
      if (!longest || +s.minutes > longest.minutes) longest = { minutes: Math.round(+s.minutes), subjectId: s.subjectId || null, kind: k, label: s.label || '' };
    });
    if (longest) { const sb = longest.subjectId && subjectOf(longest.subjectId); longest.subject = sb ? sb.name : ''; }
    const focusCount = on.filter((s) => kindOf(s) === 'focus').length;
    const lockMin = Math.round(on.filter((s) => kindOf(s) === 'lock').reduce((a, s) => a + +s.minutes, 0));
    const partMin = {};
    on.forEach((s) => {
      const span = Stats.sessionSpan(s);
      if (!span) return;
      // 긴 기록은 10분씩 나눠 그 때에 넣는다
      for (let t = span[0]; t < span[1]; t += 600000) {
        const p = partOf(t);
        partMin[p.id] = (partMin[p.id] || 0) + Math.min(10, (span[1] - t) / 60000);
      }
    });
    const busy = PARTS.map((p) => ({ id: p.id, name: p.name, from: p.from % 24, to: p.to % 24, minutes: Math.round(partMin[p.id] || 0) }))
      .filter((p) => p.minutes > 0).sort((a, b) => b.minutes - a.minutes)[0] || null;

    // 해낸 것: 그날 하기로 한 할 일(날짜 = 그날)과 그날 끝낸 할 일
    const doneOn = (x) => x && x.done && x.doneAt && Stats.dayKey(x.doneAt) === key;
    const tasks = (state.tasks || []).filter((t) => t && (t.due === key || doneOn(t)));
    const taskList = tasks.map((t) => ({ id: t.id, title: t.title || '', subjectId: t.subjectId || null, done: !!t.done, doneToday: !!doneOn(t) }))
      .sort((a, b) => (b.done - a.done));
    const tasksDone = taskList.filter((t) => t.done).length;
    // 시험 범위: 그날 체크한 잎 항목 (시험별)
    const topics = (state.topics || []).filter((n) => n.kind !== 'note' && doneOn(n) && !(state.topics || []).some((c) => c && c.parentId === n.id));
    const exams = state.exams || [];
    const byExam = {};
    topics.forEach((n) => { (byExam[n.examId] = byExam[n.examId] || []).push(n.id); });
    const topicExams = Object.keys(byExam).map((id) => {
      const ex = exams.find((e) => e.id === id);
      return { examId: id, name: ex ? ex.name : '', vac: !!(ex && ex.vac), ids: byExam[id], count: byExam[id].length };
    }).sort((a, b) => b.count - a.count);
    // 플래시카드 복습
    const reviews = (state.reviewLog || []).filter((r) => r && r.at && Stats.dayKey(r.at) === key);
    const again = reviews.filter((r) => r.grade === 'again').length;
    const review = { count: reviews.length, again, known: reviews.length - again, pct: reviews.length ? Math.round(((reviews.length - again) / reviews.length) * 100) : 0 };

    // 이어 가기: 그날까지 연속 학습일, 다음 날 할 일, 그날 돌아보기 메모
    const active = sessions.map((s) => Stats.dayKey(s.endedAt));
    (state.reviewLog || []).forEach((r) => { if (r && r.at) active.push(Stats.dayKey(r.at)); });
    const activeSet = new Set(active);
    const streak = activeSet.has(key) ? Stats.streak(active.filter((k) => k <= key), keyTs(key)) : 0;
    const nKey = shiftKey(key, 1);
    const tomorrow = (state.tasks || []).filter((t) => t && t.due === nKey && !t.done).length;
    const note = state.planner && state.planner[key] && typeof state.planner[key] === 'object' ? state.planner[key] : {};

    const out = {
      key, total, goal, goalPct: goal ? Math.round((total / goal) * 100) : 0,
      yesterday, diff: total - yesterday, avg7, prevActive, bestOfWeek,
      subjects: subjectList,
      timeline: { start: tl.start, end: tl.end, timed: tl.timed, untimed: tl.untimed, segs, midnight },
      longest, focusCount, lockMin, busy,
      tasks: taskList, tasksDone, tasksTotal: taskList.length,
      topics: { count: topics.length, exams: topicExams },
      review,
      streak, tomorrow, memo: note.memo || '', dayGoal: note.goal || '',
      empty: total <= 0,
      // 다음 날을 부르는 말: 그날이 오늘이면 '내일', 어제면 '오늘', 더 지난날이면 ''
      nextWord: opts.today === key ? '내일' : opts.today === nKey ? '오늘' : '',
      isToday: opts.today === key,
    };
    out.line = line(out);
    return out;
  }

  /* 오늘의 한마디: 기록으로 고르는 정해진 문장 (AI를 쓰지 않음). 앞의 것이 먼저 맞으면 그 문장 */
  function line(r) {
    const fm = Stats.formatMinutes;
    const tail = r.tomorrow > 0 && r.nextWord ? ` ${r.nextWord} 할 일 ${r.tomorrow}개가 기다리고 있어요.` : '';
    if (r.empty) return '쉬어 간 날이에요. 다음에 다시 한 칸 전진해요.';
    if (r.goal && r.total >= r.goal + 60) return `목표를 ${fm(r.total - r.goal)} 넘긴 날이에요.` + tail;
    if (r.goal && r.total >= r.goal) return '하루 목표를 채웠어요. 폰이 퀸으로 승급했어요.' + tail;
    if (r.bestOfWeek) return '최근 7일 중에 가장 많이 공부한 날이에요.' + tail;
    if (r.yesterday > 0 && r.diff >= 30) return `어제보다 ${fm(r.diff)} 더 했어요.` + tail;
    if (r.tasksTotal > 0 && r.tasksDone === r.tasksTotal) return `할 일 ${r.tasksTotal}개를 모두 끝냈어요.` + tail;
    if (r.streak >= 3) return `${r.streak}일째 이어서 공부했어요. ${r.isToday ? '내일도' : '다음 날도'} 조금이라도 이어 가요.`;
    if (r.goal && r.total < r.goal) return `목표까지 ${fm(r.goal - r.total)} 모자랐어요. ${r.isToday ? '내일은' : '다음엔'} 조금 더 해 봐요.`;
    return '오늘도 한 칸 전진했어요.' + tail;
  }

  const api = { day, line, PARTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RecapCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
