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

  /* ---------- 연말 리캡 '2026 나의 기보' (RecapCore.year) ----------
   *  그해 첫 기록 날부터 오늘(또는 12월 31일)까지. 앱이 2026-11-07에 생겨서 2026년은 길어야 54일.
   *  보이는 때(yearWindow): 그해 12월 1일 ~ 다음 해 1월 31일은 홈 칸(12월엔 '지금까지' 리캡, 2026-12-22 사용자 '12월에도 쭉'),
   *  그동안 처음 한 번 저절로. 2월 ~ 11월엔 통계 탭에서 지난해 것 다시 보기만.
   */
  const DAY_MS = 864e5;
  const utcOf = (k) => Date.parse(k + 'T00:00:00Z');
  const keyOfUTC = (t) => new Date(t).toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((utcOf(b) - utcOf(a)) / DAY_MS);
  const addKey = (k, n) => keyOfUTC(utcOf(k) + n * DAY_MS);
  const weekdayOf = (k) => (new Date(utcOf(k)).getUTCDay() + 6) % 7; // 월 0 ~ 일 6

  // 지금(now)에 볼 연말 리캡: { year, home, early }
  //  home: 홈 칸이 보이는 때(12월 1일 ~ 1월 31일) · early: 12월 30일까지(아직 한 해가 덜 찬 '지금까지' 리캡)
  function yearWindow(now) {
    const k = Stats.dayKey(now != null ? now : Date.now());
    const y = +k.slice(0, 4), md = k.slice(5);
    if (md >= '12-01') return { year: y, home: true, early: md !== '12-31' };
    return { year: y - 1, home: md <= '01-31', early: false };
  }

  // 시각 → 하루 안의 분 (새벽 4시를 하루의 시작으로 봐서 새벽 1시 끝 > 밤 11시 끝)
  const todOf = (t) => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); };
  const late = (m) => (m - 240 + 1440) % 1440;

  // 올해의 말: 공부 모양으로 고르는 체스 말 하나 (기준은 Claude가 정한 안, 2026-12-21 사용자 '추천안대로')
  //  폰 꾸준형 = 공부한 날 / 함께한 날 ≥ 80% · 나이트 몰아치기형 = 날마다 공부 시간이 들쭉날쭉(변동계수 ≥ 0.6)
  //  비숍 밤 공부형 = 밤 10시 ~ 새벽 5시 공부 ≥ 30% · 룩 한 번에 오래 = 잰 기록(타이머·스톱워치·잠금) 한 번 평균 ≥ 60분
  //  퀸 만능형 = 위 넷 중 셋 이상. 셋이 안 되면 기준에 가장 가까운(넘은) 말
  const PIECE_INFO = {
    pawn: { name: '폰', kind: '꾸준형' },
    knight: { name: '나이트', kind: '몰아치기형' },
    bishop: { name: '비숍', kind: '밤 공부형' },
    rook: { name: '룩', kind: '한 번에 오래' },
    queen: { name: '퀸', kind: '만능형' },
  };
  function pieceOf(m) {
    const fm = Stats.formatMinutes;
    const sc = {
      pawn: m.span ? (m.studied / m.span) / 0.8 : 0,
      knight: m.cv / 0.6,
      bishop: m.timed ? m.nightShare / 0.3 : 0,
      rook: m.measuredCount ? m.avgSession / 60 : 0,
    };
    const strong = Object.keys(sc).filter((k) => sc[k] >= 1);
    let id = strong.length >= 3 ? 'queen' : Object.keys(sc).reduce((a, k) => (sc[k] > sc[a] ? k : a), 'pawn');
    const text = {
      pawn: `함께한 ${m.span}일 중 ${m.studied}일을 공부했어요. 매일 한 칸씩 전진했어요.`,
      knight: m.bigDays > 0 ? `쉬는 날도 있었지만, 한 번 뛰면 크게 뛰었어요. 평소의 두 배 넘게 한 날 ${m.bigDays}일.` : '쉬는 날도 있었지만, 한 번 뛰면 크게 뛰었어요.',
      bishop: `밤 10시가 넘어서 한 공부가 ${Math.round(m.nightShare * 100)}%예요. 밤에 대각선으로 길게 뻗었어요.`,
      rook: `한 번 앉으면 평균 ${fm(Math.round(m.avgSession))} 이어서 했어요. 곧게 밀고 나갔어요.`,
      queen: `꾸준함·몰아치기·밤 공부·긴 집중 중 ${strong.length}가지가 모두 강했어요. 어디로든 움직이는 퀸이에요.`,
    }[id];
    return Object.assign({ id, text, strong, scores: sc }, PIECE_INFO[id]);
  }

  function year(state, y, now) {
    state = state || {};
    y = +y;
    const y0 = y + '-01-01', y1 = y + '-12-31';
    const today = Stats.dayKey(now != null ? now : Date.now());
    const last = today < y1 ? today : y1;
    const inRange = (k) => k >= y0 && k <= last;
    const subjects = state.subjects || [];
    const subjectOf = (id) => subjects.find((x) => x.id === id) || null;
    const sessions = (state.sessions || []).filter((s) => s && s.endedAt && +s.minutes > 0 && inRange(Stats.dayKey(s.endedAt)));
    const reviews = (state.reviewLog || []).filter((r) => r && r.at && inRange(Stats.dayKey(r.at)));
    if (!sessions.length) return { year: y, empty: true, total: 0, studied: 0, short: true };

    const byDay = {};
    sessions.forEach((s) => { const k = Stats.dayKey(s.endedAt); byDay[k] = (byDay[k] || 0) + +s.minutes; });
    let from = Object.keys(byDay).sort()[0];
    reviews.forEach((r) => { const k = Stats.dayKey(r.at); if (k < from) from = k; });
    const to = last;
    const span = daysBetween(from, to) + 1;
    const total = Math.round(sessions.reduce((a, s) => a + +s.minutes, 0));
    const kinds = { measured: 0, hand: 0 };
    sessions.forEach((s) => { const k = kindOf(s); kinds[k === 'manual' || k === 'done' ? 'hand' : 'measured'] += +s.minutes; });
    const dayKeys = Object.keys(byDay).filter((k) => byDay[k] > 0).sort();
    const studied = dayKeys.length;

    // 공부한 날 달력 (함께한 날마다 한 칸, 많이 한 날일수록 밝게: 가장 많이 한 날의 1/4·1/2·3/4 기준)
    const max = Math.max(...dayKeys.map((k) => byDay[k]));
    const level = (m) => (m <= 0 ? 0 : m >= max * 0.75 ? 4 : m >= max * 0.5 ? 3 : m >= max * 0.25 ? 2 : 1);
    const days = [];
    for (let k = from; k <= to; k = addKey(k, 1)) days.push({ key: k, minutes: Math.round(byDay[k] || 0), level: level(byDay[k] || 0), wd: weekdayOf(k) });
    // 가장 길게 이어 간 연속
    let run = 0, runFrom = null, streak = { days: 0, from: null, to: null };
    days.forEach((d) => {
      if (d.minutes > 0) { if (!run) runFrom = d.key; run++; if (run > streak.days) streak = { days: run, from: runFrom, to: d.key }; } else run = 0;
    });

    // 과목 (5개까지, 나머지는 '그 밖')
    const bySub = {};
    sessions.forEach((s) => { const k = s.subjectId && subjectOf(s.subjectId) ? s.subjectId : 'none'; bySub[k] = (bySub[k] || 0) + +s.minutes; });
    const subList = Object.keys(bySub).map((k) => {
      const sb = k === 'none' ? null : subjectOf(k);
      return { id: k === 'none' ? null : k, name: sb ? sb.name : '과목 없음', color: sb ? sb.color : null, minutes: Math.round(bySub[k]) };
    }).sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
    const top = subList.slice(0, 5);
    const restMin = subList.slice(5).reduce((a, x) => a + x.minutes, 0);
    if (restMin > 0) top.push({ id: '__rest', name: '그 밖', color: null, minutes: restMin, rest: subList.length - 5 });
    top.forEach((x) => { x.pct = total ? Math.round((x.minutes / total) * 100) : 0; });

    // 시간대: 시각 있는 기록을 시간(0~23시)마다 나눔
    const hours = new Array(24).fill(0);
    let timed = 0, early = null, lateEnd = null;
    const ms = { count: 0, sum: 0 };
    sessions.forEach((s) => {
      const k = kindOf(s);
      if (k === 'focus' || k === 'stopwatch' || k === 'lock') { ms.count++; ms.sum += +s.minutes; }
      const span2 = Stats.sessionSpan(s);
      if (!span2) return;
      const [a, b] = span2;
      for (let t = a; t < b;) {
        const d = new Date(t);
        const next = Math.min(b, new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime());
        hours[d.getHours()] += (next - t) / 60000;
        t = next;
      }
      timed += (b - a) / 60000;
      const st = todOf(a), en = todOf(b);
      if (early === null || late(st) < late(early)) early = st;
      if (lateEnd === null || late(en) > late(lateEnd)) lateEnd = en;
    });
    let peak = null;
    if (timed > 0) {
      for (let h = 0; h < 24; h++) {
        const v = hours[h] + hours[(h + 1) % 24];
        if (!peak || v > peak.minutes) peak = { from: h, to: (h + 2) % 24, minutes: v };
      }
      peak.pct = Math.round((peak.minutes / timed) * 100);
      peak.minutes = Math.round(peak.minutes);
    }
    const night = [22, 23, 0, 1, 2, 3, 4].reduce((a, h) => a + hours[h], 0);

    // 가장 많이 한 날
    const bestKey = dayKeys.reduce((a, k) => (byDay[k] > byDay[a] ? k : a), dayKeys[0]);
    const tl = Stats.dayTimeline(sessions, bestKey);
    const bSub = {};
    sessions.forEach((s) => { if (Stats.dayKey(s.endedAt) === bestKey) { const k = s.subjectId && subjectOf(s.subjectId) ? s.subjectId : 'none'; bSub[k] = (bSub[k] || 0) + +s.minutes; } });
    const bTop = Object.keys(bSub).sort((a, b) => bSub[b] - bSub[a])[0];
    const bSb = bTop && bTop !== 'none' ? subjectOf(bTop) : null;
    // 그날 가장 가까웠던 시험 (30일 안, 방학 목표는 빼고)
    let exam = null;
    (state.exams || []).forEach((e) => {
      if (!e || e.vac) return;
      const dates = [];
      if (isKey(e.date)) dates.push(e.date);
      if (e.multi) (state.topics || []).forEach((n) => { if (n && n.examId === e.id && isKey(n.examDate)) dates.push(n.examDate); });
      dates.filter((d) => d >= bestKey).forEach((d) => {
        const dd = daysBetween(bestKey, d);
        if (dd <= 30 && (!exam || dd < exam.dday)) exam = { name: e.name || '시험', dday: dd };
      });
    });
    // 그날 흐름: 시각 있는 기록 조각 (그날 0시부터 몇 시간째인지. 하루 시작 시각이 새벽이면 24를 넘을 수 있음)
    const [by, bm, bd] = bestKey.split('-').map(Number);
    const mid = new Date(by, bm - 1, bd).getTime(), d0 = mid + Stats.dayOffset(), d1 = new Date(by, bm - 1, bd + 1).getTime() + Stats.dayOffset();
    const segs = [];
    sessions.forEach((s) => {
      const sp = Stats.sessionSpan(s);
      if (!sp) return;
      const a = Math.max(sp[0], d0), b = Math.min(sp[1], d1);
      if (b > a) segs.push({ from: Math.round(((a - mid) / 3600000) * 1000) / 1000, to: Math.round(((b - mid) / 3600000) * 1000) / 1000, subjectId: s.subjectId || null });
    });
    segs.sort((x, z) => x.from - z.from);
    const best = {
      key: bestKey, minutes: Math.round(byDay[bestKey]), wd: weekdayOf(bestKey), segs,
      untimed: Math.round(tl.untimed || 0),
      subject: bTop ? { name: bSb ? bSb.name : '과목 없음', color: bSb ? bSb.color : null, minutes: Math.round(bSub[bTop]) } : null,
      exam,
    };

    // 공부 말고도 전진한 것
    const doneIn = (x) => x && x.done && x.doneAt && inRange(Stats.dayKey(x.doneAt));
    const topicsAll = state.topics || [];
    const parents = new Set(topicsAll.map((n) => n && n.parentId).filter(Boolean));
    const done = {
      reviews: reviews.length,
      tasks: (state.tasks || []).filter(doneIn).length,
      topics: topicsAll.filter((n) => n && n.kind !== 'note' && !parents.has(n.id) && doneIn(n)).length,
      promotions: (state.exams || []).filter((e) => e && e.promotedAt && inRange(Stats.dayKey(e.promotedAt))).length,
    };

    // 올해의 말
    const mins = dayKeys.map((k) => byDay[k]);
    const mean = total / studied;
    const sd = Math.sqrt(mins.reduce((a, m) => a + (m - mean) * (m - mean), 0) / studied);
    const m = {
      span, studied, cv: mean ? sd / mean : 0,
      bigDays: mins.filter((x) => x >= Math.max(mean * 2, 120)).length,
      timed, nightShare: timed ? night / timed : 0,
      measuredCount: ms.count, avgSession: ms.count ? ms.sum / ms.count : 0,
    };

    return {
      year: y, empty: false, from, to, span, total, studied,
      measured: Math.round(kinds.measured), hand: Math.round(kinds.hand),
      avg: Math.round(total / studied), games: Math.floor(total / 30),
      days, max: Math.round(max), streak,
      subjects: top, topSubject: subList[0],
      hours: hours.map((x) => Math.round(x)), timed: Math.round(timed), peak,
      earliest: early, latest: lateEnd,
      best, done,
      piece: studied >= 3 ? pieceOf(m) : null,
      short: studied < 3,
    };
  }

  const api = { day, line, PARTS, year, yearWindow, PIECE_INFO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RecapCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
