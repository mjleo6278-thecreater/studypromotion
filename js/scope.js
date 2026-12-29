/* 시험 범위 트리 (순수 함수)
 *
 * 노드: { id, examId, parentId, kind: 'topic'|'note', title, done, flags: {star, hard, review},
 *         order, collapsed, x, y, color }   (x, y, color는 최상위 카드에만 의미 있음)
 * 체크 상태는 '잎' 항목(하위 항목이 없는 항목)에만 저장하고, 상위 항목은 잎으로부터 계산한다.
 */
(function (root) {
  const CARD_W = 300;
  const GAP = 40;
  const COLORS = ['#e05a4f', '#3d96e0', '#45a865', '#e3ae24', '#9468d9', '#e36299', '#2aa893', '#ef7d3c']; // 새 과목에 차례로 주는 색 (UI 팔레트의 중간 톤)

  function childrenOf(nodes, parentId, examId) {
    return nodes
      .filter((n) => n.parentId === parentId && (parentId !== null || n.examId === examId))
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  function indexByParent(nodes) {
    const map = new Map();
    for (const n of nodes) {
      const k = n.parentId || 'root:' + n.examId;
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(n);
    }
    for (const list of map.values()) list.sort((a, b) => (a.order || 0) - (b.order || 0));
    return map;
  }

  function kids(index, id) {
    return index.get(id) || [];
  }

  // 하위 전체 (자기 자신 포함)
  function subtreeIds(nodes, id, index) {
    index = index || indexByParent(nodes);
    const out = [id];
    for (let i = 0; i < out.length; i++) kids(index, out[i]).forEach((c) => out.push(c.id));
    return out;
  }

  function leavesUnder(nodes, id, index) {
    index = index || indexByParent(nodes);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    return subtreeIds(nodes, id, index)
      .map((x) => byId.get(x))
      .filter((n) => n && n.kind !== 'note' && kids(index, n.id).length === 0);
  }

  // 잎 항목의 진행률(0~100). 체크했으면 100, 아니면 부분 진행(pct)
  function leafPct(n) {
    if (n.done) return 100;
    const v = +n.pct || 0;
    return Math.max(0, Math.min(99, Math.round(v)));
  }

  // 잎 목록으로 진행 요약 (소요시간 est: 분)
  function summarize(leaves) {
    const total = leaves.length;
    const done = leaves.filter((n) => leafPct(n) >= 100).length;
    let timeTotal = 0, timeDone = 0, withEst = 0, pctSum = 0;
    for (const n of leaves) {
      const p = leafPct(n);
      pctSum += p;
      const est = +n.est || 0;
      if (est > 0) { withEst++; timeTotal += est; timeDone += (est * p) / 100; }
    }
    timeDone = Math.round(timeDone);
    const byTime = withEst > 0 && withEst === total;
    const pct = !total ? 0 : byTime ? Math.round((timeDone / timeTotal) * 100) : Math.round(pctSum / total);
    const any = leaves.some((n) => leafPct(n) > 0);
    return {
      done, total, pct: pct >= 100 && done < total ? 99 : pct,
      state: !any ? 'none' : done === total ? 'all' : 'some',
      timeTotal, timeDone, timeLeft: Math.max(0, timeTotal - timeDone), withEst, noEst: total - withEst,
    };
  }

  /** {done, total, pct, state: 'none'|'some'|'all', timeTotal, timeDone, timeLeft, noEst} */
  function progress(nodes, id, index) {
    return summarize(leavesUnder(nodes, id, index));
  }

  function examProgress(nodes, examId) {
    const parents = new Set(nodes.map((n) => n.parentId).filter(Boolean));
    return summarize(nodes.filter((n) => n.examId === examId && n.kind !== 'note' && !parents.has(n.id)));
  }

  // 항목(또는 상위 항목 아래 전체)의 체크 상태를 바꾼다. nodes를 직접 수정.
  function setDone(nodes, id, done, now) {
    const leaves = leavesUnder(nodes, id);
    for (const n of leaves) {
      n.done = !!done;
      n.pct = done ? 100 : 0;
      n.doneAt = done ? now || Date.now() : null;
    }
    return leaves.length;
  }

  // 잎 항목 하나의 부분 진행률을 정한다 (100이면 체크)
  function setLeafProgress(n, pct, now) {
    pct = Math.max(0, Math.min(100, Math.round(+pct || 0)));
    n.pct = pct;
    n.done = pct >= 100;
    n.doneAt = n.done ? now || Date.now() : null;
  }

  /**
   * 시험 시간 페이스 (순수 함수)
   *  prog: examProgress 결과, exam: { date, planStart, paceSnap: {day, left} }
   *  studiedMin: 오늘 실제로 공부한 시간(분, 홈 '오늘 공부'와 같은 값). 주면 '오늘 한 양'을 이 시간까지만 센다.
   *   (범위를 체크만 하고 공부 기록이 0분이면 '오늘 몫 완료'가 되지 않게. 안 주면 체크한 범위 그대로)
   *  반환: 총·한·남은 시간, 하루 기본 페이스, 지금 필요한 페이스, 오늘 할 양, 밀린 양
   *   todayChecked = 오늘 체크한 범위(분), todayDone = 그중 오늘 한 양으로 센 것
   */
  function timePlan(prog, exam, now, studiedMin) {
    if (!exam || !prog.timeTotal) return null;
    const days = daysUntil(exam.date, now);
    if (days === null || isNaN(days)) return null;
    const total = prog.timeTotal, left = prog.timeLeft;
    const today = dayKeyOf(now);
    const start = exam.planStart || today;
    const planDays = Math.max(1, daysUntil(exam.date, new Date(start + 'T12:00').getTime()) || 1);
    const studyDays = Math.max(1, days);
    const leftAtStart = exam.paceSnap && exam.paceSnap.day === today ? Math.max(left, exam.paceSnap.left) : left;
    const elapsed = Math.max(0, Math.min(planDays, planDays - days));
    const expectedAtStart = (total * elapsed) / planDays;
    const doneAtStart = total - leftAtStart;
    const todayQuota = days <= 0 ? left : Math.ceil(leftAtStart / studyDays);
    const todayChecked = Math.max(0, leftAtStart - left);
    const todayDone = studiedMin == null ? todayChecked : Math.min(todayChecked, Math.max(0, Math.floor(+studiedMin || 0)));
    const basePerDay = Math.ceil(total / planDays);
    return {
      days, total, done: prog.timeDone, left, pct: Math.min(left > 0 ? 99 : 100, Math.round((prog.timeDone / total) * 100)),
      basePerDay,
      perDay: days <= 0 ? left : Math.ceil(left / studyDays),
      todayQuota, todayDone, todayChecked,
      todayLeft: Math.max(0, todayQuota - todayDone),
      behind: Math.max(0, Math.round(expectedAtStart - doneAtStart)),
      extraPerDay: Math.max(0, todayQuota - basePerDay),
      noEst: prog.noEst,
      finished: left <= 0,
    };
  }

  /**
   * 오늘 할 범위 추천: 과목(카드)을 번갈아 가며 아직 안 끝낸 항목을 순서대로 고른다.
   * 오늘 할 양(quotaMin, 분)을 채우거나 max개가 되면 멈춘다. (quotaMin이 0이면 max개)
   * 아직 공부할 내용을 안 적은 빈 과목은 고르지 않는다 (과목 통째로 체크하게 되므로).
   * 반환: [{ id, cardId, left }]  left = 그 항목의 남은 시간(분, 시간을 안 적었으면 0)
   */
  //  opts.cards: 이 과목 카드만 이 순서로 (여러 날 시험: 안 본 과목, 시험 가까운 순)
  //  opts.quotas: { cardId: 분 } 과목마다 오늘 몫. 0이면 그 과목은 건너뛰고, 없으면 한 개만
  function suggestToday(nodes, examId, quotaMin, max, opts) {
    const index = indexByParent(nodes);
    max = max || 5;
    let roots = kids(index, 'root:' + examId).filter((c) => c.kind !== 'note');
    if (opts && opts.cards) roots = opts.cards.map((id) => roots.find((c) => c.id === id)).filter(Boolean);
    const quotas = opts && opts.quotas;
    const queues = roots.map((c) => {
      const list = [];
      // 인강 강좌는 강 단계 칸 대신 다음에 할 강을 (하루에 몇 강씩 하는지 모르니 앞의 3강까지)
      walkWork(index, c, (n) => { if (kids(index, n.id).length || leafPct(n) < 100) list.push(n); }, 3);
      const quota = quotas ? (quotas[c.id] == null ? null : +quotas[c.id] || 0) : null;
      return { card: c, list, quota, got: 0, full: !!quotas && quota === 0 };
    }).filter((q) => q.list.length);
    const out = [];
    let sum = 0;
    while (out.length < max && queues.some((q) => q.list.length && !q.full)) {
      for (const q of queues) {
        if (!q.list.length || q.full) continue;
        const n = q.list.shift();
        const left = +n.est > 0 && !kids(index, n.id).length ? Math.round((+n.est * (100 - leafPct(n))) / 100) : 0;
        out.push({ id: n.id, cardId: q.card.id, left });
        sum += left;
        q.got += left;
        if (quotas && (q.quota === null || q.got >= q.quota)) q.full = true;
        if (out.length >= max || (quotaMin > 0 && sum >= quotaMin)) return out;
      }
    }
    return out;
  }

  // 계획 시작일과 오늘 아침 남은 양을 기록한다 (exam을 직접 수정, 바뀌었으면 true)
  function touchPlan(exam, prog, now) {
    if (!exam || !prog.timeTotal) return false;
    const today = dayKeyOf(now);
    let changed = false;
    if (!exam.planStart) { exam.planStart = today; changed = true; }
    if (!exam.paceSnap || exam.paceSnap.day !== today) { exam.paceSnap = { day: today, left: prog.timeLeft }; changed = true; }
    return changed;
  }

  /* ---------- 여러 날에 나눠 보는 시험 (4.8) ----------
   * exam.multi = true 이면 과목 카드(최상위 항목)마다 card.examDate = 그 과목을 보는 날('YYYY-MM-DD').
   *  exam.date는 마지막 날 (옛 버전 앱이 열어도 마지막 날까지는 시험이 안 끝난 것으로 보이게).
   *  날짜를 안 정한 과목은 마지막 날(exam.date)로 친다. 일차 번호는 날짜 순서대로 1일차, 2일차 …
   * 여러 날 시험은 시험을 본 날부터 그 과목을 '끝난 과목'으로 본다 (오늘 할 양·남은 시간·진행률·오늘 할 범위에서 빠짐).
   * 하루짜리 시험은 예전 그대로 (시험 날 다음 날부터 끝).
   */
  const isKey = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);

  function subjectCards(nodes, examId, index) {
    index = index || indexByParent(nodes);
    return kids(index, 'root:' + examId).filter((c) => c.kind !== 'note');
  }

  // 그 과목 카드를 보는 날 (없으면 null)
  function cardDate(exam, card) {
    if (!exam) return null;
    if (exam.multi && card && isKey(card.examDate)) return card.examDate;
    return isKey(exam.date) ? exam.date : null;
  }

  // 일차 목록 [{ n, date, cards }] (날짜 순). 하루짜리 시험은 날짜가 있으면 한 줄
  function examDays(exam, nodes, index) {
    if (!exam) return [];
    const cards = subjectCards(nodes, exam.id, index);
    if (!exam.multi) return isKey(exam.date) ? [{ n: 1, date: exam.date, cards }] : [];
    const map = new Map();
    cards.forEach((c) => {
      const d = cardDate(exam, c);
      if (!d) return;
      if (!map.has(d)) map.set(d, []);
      map.get(d).push(c);
    });
    return [...map.keys()].sort().map((d, i) => ({ n: i + 1, date: d, cards: map.get(d) }));
  }

  // 오늘(today: 'YYYY-MM-DD') 기준 시험 상태
  //  open: 아직 안 본 과목 카드 id / next: 다음에 볼 날(여러 날 시험은 오늘 이후, 하루짜리는 오늘 포함) / todayDay: 오늘이 시험 날이면 그 일차
  //  over: 마지막 날이 지났음 / closed: 끝난 과목이 있는지(여러 날 시험만)
  function examState(exam, nodes, today, index) {
    index = index || indexByParent(nodes);
    const multi = !!(exam && exam.multi);
    const days = examDays(exam, nodes, index);
    const cards = exam ? subjectCards(nodes, exam.id, index) : [];
    const shut = (d) => !!d && (multi ? d <= today : d < today);
    const open = new Set(cards.filter((c) => !shut(cardDate(exam, c))).map((c) => c.id));
    const last = days.length ? days[days.length - 1].date : null;
    return {
      multi, days, cards, open,
      next: days.find((d) => !shut(d.date)) || null,
      todayDay: days.find((d) => d.date === today) || null,
      over: !!last && last < today,
      closed: multi && open.size < cards.length,
      dayOf: (cardId) => days.find((d) => d.cards.some((c) => c.id === cardId)) || null,
    };
  }

  // 'D-3' 앞에 일차를 붙인 이름 ('3일차 D-3'). 하루짜리 시험은 그냥 D-day
  function dayLabel(exam, day, now) {
    const dd = ddayLabel(day ? day.date : exam && exam.date, now);
    return exam && exam.multi && day && dd ? `${day.n}일차 ${dd}` : dd;
  }

  // 시험 이름 옆에 붙이는 D-day: 여러 날 시험은 다음에 볼 일차 ('3일차 D-3'), 다 끝났으면 마지막 날 기준 (D+1)
  function examLabel(exam, nodes, now, index) {
    if (!exam) return '';
    if (!exam.multi) return ddayLabel(exam.date, now);
    const s = examState(exam, nodes, dayKeyOf(now), index);
    if (s.next) return dayLabel(exam, s.next, now);
    if (s.todayDay) return dayLabel(exam, s.todayDay, now); // 마지막 날 (오늘 시험)
    return ddayLabel(exam.date, now);
  }

  // 진행률: 여러 날 시험은 아직 안 본 과목만 (다 봤거나 마지막 날이 지났으면 전체)
  function progressOf(nodes, exam, now, index) {
    if (!exam) return summarize([]);
    if (!exam.multi) return examProgress(nodes, exam.id);
    index = index || indexByParent(nodes);
    const s = examState(exam, nodes, dayKeyOf(now), index);
    if (s.over || !s.open.size) return examProgress(nodes, exam.id);
    const leaves = [];
    s.open.forEach((id) => leavesUnder(nodes, id, index).forEach((n) => leaves.push(n)));
    return summarize(leaves);
  }

  // 시간 계획: 하루짜리 시험은 timePlan 그대로. 여러 날 시험은 안 본 과목마다 자기 시험 날까지 나눈 뒤 더한다
  //  parts: [{ cardId, title, color, date, n, days, left, todayQuota, todayLeft }] (가까운 시험 날부터)
  function timePlanOf(nodes, exam, now, studiedMin, index) {
    if (!exam) return null;
    if (!exam.multi) return timePlan(examProgress(nodes, exam.id), exam, now, studiedMin);
    index = index || indexByParent(nodes);
    const today = dayKeyOf(now);
    const s = examState(exam, nodes, today, index);
    if (s.over || !s.open.size) return null;
    const snap = exam.paceSnap && exam.paceSnap.day === today && exam.paceSnap.by ? exam.paceSnap.by : null;
    const parts = [];
    s.cards.filter((c) => s.open.has(c.id)).forEach((c) => {
      const date = cardDate(exam, c);
      const prog = progress(nodes, c.id, index);
      if (!date || !prog.timeTotal) return;
      const sub = { date, planStart: exam.planStart, paceSnap: snap && snap[c.id] != null ? { day: today, left: snap[c.id] } : null };
      const plan = timePlan(prog, sub, now, null);
      if (!plan) return;
      const day = s.dayOf(c.id);
      parts.push({ cardId: c.id, title: c.title, color: c.color, date, n: day ? day.n : null, days: plan.days, plan });
    });
    if (!parts.length) return null;
    parts.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const sum = (k) => parts.reduce((a, p) => a + (p.plan[k] || 0), 0);
    const total = sum('total'), done = sum('done'), left = sum('left');
    const todayQuota = sum('todayQuota'), todayChecked = sum('todayChecked'), basePerDay = sum('basePerDay');
    const todayDone = studiedMin == null ? todayChecked : Math.min(todayChecked, Math.max(0, Math.floor(+studiedMin || 0)));
    return {
      multi: true,
      days: parts[0].days, next: s.next, total, done, left,
      pct: Math.min(left > 0 ? 99 : 100, Math.round((done / total) * 100)),
      basePerDay, perDay: sum('perDay'),
      todayQuota, todayDone, todayChecked,
      todayLeft: Math.max(0, todayQuota - todayDone),
      behind: sum('behind'),
      extraPerDay: Math.max(0, todayQuota - basePerDay),
      noEst: parts.reduce((a, p) => a + (p.plan.noEst || 0), 0),
      finished: left <= 0,
      parts: parts.map((p) => ({ cardId: p.cardId, title: p.title, color: p.color, date: p.date, n: p.n, days: p.days, left: p.plan.left, todayQuota: p.plan.todayQuota, todayLeft: p.plan.todayLeft })),
    };
  }

  // 시간을 안 적은 시험의 하루 몇 개씩: 여러 날 시험은 과목마다 자기 시험 날까지 나눠 더한다
  function paceOf(nodes, exam, now, index) {
    if (!exam) return null;
    if (!exam.multi) { const p = examProgress(nodes, exam.id); return pace(p.total - p.done, exam.date, now); }
    index = index || indexByParent(nodes);
    const s = examState(exam, nodes, dayKeyOf(now), index);
    if (s.over || !s.open.size) return null;
    let perDay = 0, days = null;
    s.cards.filter((c) => s.open.has(c.id)).forEach((c) => {
      const p = progress(nodes, c.id, index);
      const pc = pace(p.total - p.done, cardDate(exam, c), now);
      if (!pc) return;
      perDay += pc.perDay;
      if (days === null || pc.days < days) days = pc.days;
    });
    return days === null ? null : { days, perDay };
  }

  // 오늘 아침 남은 양 기록 (touchPlan과 같고, 여러 날 시험은 과목마다 남은 양도 같이). exam을 직접 수정, 바뀌었으면 true
  function touchExam(exam, nodes, now, index) {
    if (!exam) return false;
    if (!exam.multi) return touchPlan(exam, examProgress(nodes, exam.id), now);
    index = index || indexByParent(nodes);
    const today = dayKeyOf(now);
    const s = examState(exam, nodes, today, index);
    const by = {};
    let any = false, leftSum = 0;
    s.cards.filter((c) => s.open.has(c.id)).forEach((c) => {
      const p = progress(nodes, c.id, index);
      if (!p.timeTotal) return;
      by[c.id] = p.timeLeft;
      leftSum += p.timeLeft;
      any = true;
    });
    if (!any) return false;
    let changed = false;
    if (!exam.planStart) { exam.planStart = today; changed = true; }
    if (!exam.paceSnap || exam.paceSnap.day !== today) { exam.paceSnap = { day: today, left: leftSum, by }; changed = true; }
    else {
      // 오늘 처음 생긴 과목(또는 시간을 처음 적은 과목)은 지금 남은 양을 오늘 아침 양으로
      const prev = exam.paceSnap.by || {};
      const add = Object.keys(by).filter((id) => prev[id] == null);
      if (add.length) { exam.paceSnap = Object.assign({}, exam.paceSnap, { by: Object.assign({}, prev, ...add.map((id) => ({ [id]: by[id] }))) }); changed = true; }
    }
    return changed;
  }

  // 오늘 할 범위 추천 (여러 날 시험): 안 본 과목을 시험이 가까운 순서로, 과목마다 오늘 몫(quota)만큼
  //  quotas: { cardId: 분 } (없으면 과목마다 한 개씩 번갈아)
  function suggestOpen(nodes, exam, now, opts) {
    opts = opts || {};
    const index = indexByParent(nodes);
    const s = examState(exam, nodes, dayKeyOf(now), index);
    const ids = s.cards.filter((c) => s.open.has(c.id))
      .map((c, i) => ({ id: c.id, d: cardDate(exam, c) || '9999', i }))
      .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.i - b.i)).map((x) => x.id);
    return suggestToday(nodes, exam.id, 0, opts.max || 6, { cards: ids, quotas: opts.quotas || null });
  }


  /* ---------- 인강 강좌 (5.2) ----------
   * 과목 카드 아래 항목 하나가 강좌다: n.course = { n: 강 수, steps: ['강 듣기', …], due?: 'YYYY-MM-DD', min?: 한 강 분, speed?: 배속 }
   * 강좌 아래에 '1강' … 'n강' 항목(lec: 번호), 그 아래에 단계마다 잎 항목(step: 단계 이름)이 있다.
   * 체크는 늘 잎(강마다 단계 칸)에 있어서 진행률·오늘 할 범위·플래너·동기화는 다른 범위와 똑같이 센다.
   * 한 강좌 안의 모든 강은 같은 단계를 가진다 (단계를 바꾸면 모든 강에 같이).
   */
  const COURSE_STEPS = ['강 듣기', '복습', '본교재', '워크북'];
  const COURSE_MAX = 300; // 강 수 한도
  const STEP_MAX = 8;     // 단계 수 한도
  const isCourse = (n) => !!(n && n.kind !== 'note' && n.course && typeof n.course === 'object');
  function cleanSteps(list) {
    const out = [];
    (Array.isArray(list) ? list : []).forEach((x) => { const t = String(x || '').trim().slice(0, 20); if (t && !out.includes(t)) out.push(t); });
    return out.slice(0, STEP_MAX);
  }
  // 이 항목이 든 강좌 (자기 자신이 강좌여도). 없으면 null
  function courseOf(nodes, id, byId) {
    byId = byId || new Map(nodes.map((n) => [n.id, n]));
    let cur = byId.get(id);
    for (let guard = 0; cur && guard < 50; guard++) {
      if (isCourse(cur)) return cur;
      cur = cur.parentId ? byId.get(cur.parentId) : null;
    }
    return null;
  }
  // 강좌 표: 줄 = 강, 칸 = 단계. cur = 아직 다 안 끝낸 첫 강의 줄 번호(다 끝냈으면 -1)
  function courseGrid(nodes, courseId, index) {
    index = index || indexByParent(nodes);
    const course = nodes.find((n) => n.id === courseId);
    if (!isCourse(course)) return null;
    const steps = cleanSteps(course.course.steps);
    let cells = 0, doneCells = 0, doneLec = 0, cur = -1;
    const rows = kids(index, courseId).filter((l) => l.kind !== 'note').map((l, i) => {
      const leaves = kids(index, l.id).filter((x) => x.kind !== 'note');
      const list = leaves.length ? leaves : [l]; // 단계가 없는 강은 그 강 자체가 칸 하나
      const row = { node: l, no: i + 1, cells: list.map((x) => ({ id: x.id, step: x === l ? l.title : x.title, done: leafPct(x) >= 100 })) };
      row.done = row.cells.filter((c) => c.done).length;
      row.all = row.done === row.cells.length;
      cells += row.cells.length;
      doneCells += row.done;
      if (row.all) doneLec++;
      else if (cur < 0) cur = i;
      return row;
    });
    return { course, steps, rows, cells, doneCells, doneLec, total: rows.length, cur, pct: cells ? Math.min(doneCells < cells ? 99 : 100, Math.round((doneCells / cells) * 100)) : 0 };
  }
  // 아직 다 안 끝낸 강 (앞에서부터 max개)
  function courseNext(nodes, courseId, max, index) {
    const g = courseGrid(nodes, courseId, index);
    if (!g) return [];
    return g.rows.filter((r) => !r.all).slice(0, max || 1).map((r) => r.node);
  }
  // 하루 몇 강씩: due(강좌 마감, 없으면 fallback = 시험·방학 마지막 날)까지 남은 강을 오늘 포함 날수로 나눈다
  function coursePace(grid, due, now) {
    if (!grid) return null;
    const left = grid.total - grid.doneLec;
    const days = daysUntil(due, now);
    if (days === null || isNaN(days)) return { left, days: null, perDay: null };
    const span = Math.max(1, days + 1);
    return { left, days, perDay: left > 0 ? Math.ceil(left / span) : 0 };
  }
  // 강좌 만들기: parentId(과목 카드) 아래 맨 끝에. 반환 강좌 노드
  function addCourse(nodes, examId, parentId, o, uid) {
    const steps = cleanSteps(o.steps && o.steps.length ? o.steps : COURSE_STEPS);
    const n = Math.max(1, Math.min(COURSE_MAX, Math.round(+o.n || 0)));
    const meta = { n, steps };
    if (o.due && isKey(o.due)) meta.due = o.due;
    if (+o.min > 0) meta.min = Math.min(600, Math.round(+o.min));
    if (+o.speed > 0 && +o.speed !== 1) meta.speed = Math.round(+o.speed * 100) / 100;
    if (+o.start > 1) meta.start = Math.min(n, Math.round(+o.start));
    const course = { id: uid(), examId, parentId, kind: 'topic', title: String(o.title || '').trim().slice(0, 80) || '인강', done: false, flags: {}, order: nextOrder(nodes, parentId, examId), collapsed: false, course: meta };
    nodes.push(course);
    for (let i = 1; i <= n; i++) addLecture(nodes, course, i, steps, uid, meta.start && i < meta.start);
    return course;
  }
  function addLecture(nodes, course, no, steps, uid, done) {
    const l = { id: uid(), examId: course.examId, parentId: course.id, kind: 'topic', title: no + '강', done: false, flags: {}, order: no - 1, collapsed: false, lec: no };
    nodes.push(l);
    steps.forEach((t, j) => nodes.push({ id: uid(), examId: course.examId, parentId: l.id, kind: 'topic', title: t, done: !!done, pct: done ? 100 : 0, flags: {}, order: j, collapsed: false, step: true }));
    return l;
  }
  // 강좌 고치기: 이름·마감·강 수·단계. 강 수를 줄이면 뒤에서부터 지운다. 단계를 빼면 그 칸(체크 포함)이 모든 강에서 빠진다.
  //  반환 { nodes: 새 배열, removed: 지운 강 수, dropped: 지운 칸 중 체크했던 수 }
  function editCourse(nodes, courseId, o, uid) {
    const course = nodes.find((n) => n.id === courseId);
    if (!isCourse(course)) return { nodes, removed: 0, dropped: 0 };
    const meta = Object.assign({}, course.course);
    if (o.title != null) course.title = String(o.title).trim().slice(0, 80) || course.title;
    if (o.due !== undefined) { if (o.due && isKey(o.due)) meta.due = o.due; else delete meta.due; }
    if (o.min !== undefined) { if (+o.min > 0) meta.min = Math.min(600, Math.round(+o.min)); else delete meta.min; }
    if (o.speed !== undefined) { if (+o.speed > 0 && +o.speed !== 1) meta.speed = Math.round(+o.speed * 100) / 100; else delete meta.speed; }
    const steps = o.steps ? cleanSteps(o.steps) : cleanSteps(meta.steps);
    if (!steps.length) return { nodes, removed: 0, dropped: 0 };
    meta.steps = steps;
    let index = indexByParent(nodes);
    let lecs = kids(index, courseId).filter((l) => l.kind !== 'note');
    let dropped = 0, removed = 0;
    const kill = new Set();
    const want = o.n != null ? Math.max(1, Math.min(COURSE_MAX, Math.round(+o.n || 0))) : lecs.length;
    lecs.slice(want).forEach((l) => { removed++; subtreeIds(nodes, l.id, index).forEach((x) => kill.add(x)); kids(index, l.id).forEach((x) => { if (leafPct(x) >= 100) dropped++; }); });
    lecs = lecs.slice(0, want);
    // 남은 강마다 단계 칸을 새 단계에 맞춘다 (이름이 같은 칸은 체크를 그대로)
    lecs.forEach((l) => {
      const have = kids(index, l.id).filter((x) => x.kind !== 'note');
      have.forEach((x) => { if (!steps.includes(x.title)) { if (leafPct(x) >= 100) dropped++; subtreeIds(nodes, x.id, index).forEach((y) => kill.add(y)); } });
      steps.forEach((t, j) => {
        const x = have.find((y) => y.title === t);
        if (x) x.order = j;
        else nodes.push({ id: uid(), examId: course.examId, parentId: l.id, kind: 'topic', title: t, done: false, pct: 0, flags: {}, order: j, collapsed: false, step: true });
      });
    });
    let out = kill.size ? nodes.filter((n) => !kill.has(n.id)) : nodes;
    for (let i = lecs.length + 1; i <= want; i++) addLecture(out, course, i, steps, uid, false);
    meta.n = want;
    course.course = meta;
    return { nodes: out, removed, dropped };
  }
  // 한 강에서 고른 단계 칸을 체크한다 (고르지 않은 칸은 그대로). 반환 새로 체크한 칸 수
  function markLecture(nodes, lecId, steps, now) {
    const want = new Set(steps || []);
    let n = 0;
    nodes.forEach((x) => {
      if (x.parentId !== lecId || x.kind === 'note' || !want.has(x.title) || leafPct(x) >= 100) return;
      x.done = true; x.pct = 100; x.doneAt = now || Date.now(); n++;
    });
    return n;
  }
  // 강좌 아래 강·단계를 빼고, 대신 다음에 할 강을 내놓는 잎 목록 걷기 (오늘 할 범위·공부 시작하기·플래너가 쓴다)
  //  visit(n, path): 잎(또는 강좌의 다음 강) 하나마다. lecs: 강좌마다 몇 강까지 (기본 1)
  function walkWork(index, card, visit, lecs) {
    const nodesOf = (id) => kids(index, id).filter((k) => k.kind !== 'note');
    (function walk(n, path) {
      if (n !== card && isCourse(n)) {
        let k = 0;
        for (const l of nodesOf(n.id)) {
          if (k >= (lecs || 1)) break;
          const ls = nodesOf(l.id);
          const left = ls.length ? ls.some((x) => leafPct(x) < 100) : leafPct(l) < 100;
          if (left) { visit(l, path.concat(n.title)); k++; }
        }
        return;
      }
      const ks = nodesOf(n.id);
      if (!ks.length) { if (n !== card) visit(n, path); return; }
      ks.forEach((k) => walk(k, n === card ? [] : path.concat(n.title)));
    })(card, []);
  }
  // 타이머·기록에 남길 이름: 보통은 '과목 · 항목', 인강 강좌는 '강좌 이름 14강' (단계 칸이면 '강좌 이름 14강 복습')
  function labelOf(nodes, id, byId) {
    byId = byId || new Map(nodes.map((n) => [n.id, n]));
    const n = byId.get(id);
    if (!n) return '';
    const c = courseOf(nodes, id, byId);
    if (c && c !== n) {
      const p = byId.get(n.parentId);
      return p && p !== c ? `${c.title} ${p.title} ${n.title}` : `${c.title} ${n.title}`;
    }
    let card = n;
    while (card.parentId && byId.get(card.parentId)) card = byId.get(card.parentId);
    return card === n ? n.title : `${card.title} · ${n.title}`;
  }
  // 체크 상태를 볼 때 잎이면 그 잎, 강(하위 있음)이면 하위 잎으로 계산한 진행률(0~100)
  function itemPct(nodes, n, index) {
    index = index || indexByParent(nodes);
    if (!kids(index, n.id).length) return leafPct(n);
    return progress(nodes, n.id, index).pct;
  }

  // 하루 시작 시각(설정, stats.js의 setDayStart)이 되기 전의 새벽은 전날로 본다
  const dayOffset = () => root.__spDayStartMs || 0;
  function dayKeyOf(ts) {
    const d = new Date(ts - dayOffset());
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function toggle(nodes, id, now) {
    const p = progress(nodes, id);
    const target = p.state !== 'all';
    setDone(nodes, id, target, now);
    return target;
  }

  function removeSubtree(nodes, id) {
    const ids = new Set(subtreeIds(nodes, id));
    return nodes.filter((n) => !ids.has(n.id));
  }

  function depthOf(nodes, id) {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    let d = 0;
    let n = byId.get(id);
    while (n && n.parentId) { d++; n = byId.get(n.parentId); }
    return d;
  }

  function nextOrder(nodes, parentId, examId) {
    const sib = childrenOf(nodes, parentId, examId);
    return sib.length ? Math.max(...sib.map((s) => s.order || 0)) + 1 : 0;
  }

  /* ---------- 단계 바꾸기 (가지치기): nodes를 직접 고치고, 바뀌었으면 true ---------- */
  function siblingsOf(nodes, n) {
    return childrenOf(nodes, n.parentId, n.examId).filter((x) => x.kind !== 'note');
  }
  function renumber(list) { list.forEach((x, i) => { x.order = i; }); }

  // 한 단계 안으로: 바로 위 항목의 마지막 하위 항목이 된다 (과목 자체는 못 옮김)
  function indent(nodes, id) {
    const n = nodes.find((x) => x.id === id);
    if (!n || !n.parentId || n.kind === 'note') return false;
    const sib = siblingsOf(nodes, n);
    const i = sib.findIndex((x) => x.id === id);
    if (i <= 0) return false;
    const prev = sib[i - 1];
    const order = nextOrder(nodes, prev.id, n.examId);
    n.parentId = prev.id;
    n.order = order;
    prev.collapsed = false;
    renumber(sib.filter((x) => x !== n));
    return true;
  }

  // 한 단계 밖으로: 지금 상위 항목 바로 다음 자리로 (과목 바로 아래 항목은 과목이 될 수 없어 못 함)
  function outdent(nodes, id) {
    const n = nodes.find((x) => x.id === id);
    if (!n || !n.parentId) return false;
    const parent = nodes.find((x) => x.id === n.parentId);
    if (!parent || !parent.parentId) return false;
    const rest = siblingsOf(nodes, n).filter((x) => x !== n);
    const outer = siblingsOf(nodes, parent);
    n.parentId = parent.parentId;
    outer.splice(outer.indexOf(parent) + 1, 0, n);
    renumber(outer);
    renumber(rest);
    return true;
  }

  // 다른 항목(또는 과목) 아래 맨 끝으로 옮긴다. 자기 자신이나 자기 하위로는 못 옮김
  function moveTo(nodes, id, parentId) {
    const n = nodes.find((x) => x.id === id);
    const dest = nodes.find((x) => x.id === parentId);
    if (!n || !dest || !n.parentId || n.kind === 'note' || dest.kind === 'note' || dest.examId !== n.examId) return false;
    if (n.parentId === parentId || subtreeIds(nodes, id).includes(parentId)) return false;
    const rest = siblingsOf(nodes, n).filter((x) => x !== n);
    const order = nextOrder(nodes, parentId, n.examId);
    n.parentId = parentId;
    n.order = order;
    dest.collapsed = false;
    renumber(rest);
    return true;
  }

  // 옮길 수 있는 곳 (트리 순서, 자기 자신과 하위·메모는 빼고). current = 지금 들어 있는 곳
  function moveTargets(nodes, id) {
    const n = nodes.find((x) => x.id === id);
    if (!n) return [];
    const index = indexByParent(nodes);
    const banned = new Set(subtreeIds(nodes, id, index));
    const out = [];
    (function walk(list, depth) {
      for (const c of list) {
        if (c.kind === 'note' || banned.has(c.id)) continue;
        out.push({ id: c.id, title: c.title, depth, current: c.id === n.parentId });
        walk(kids(index, c.id), depth + 1);
      }
    })(kids(index, 'root:' + n.examId), 0);
    return out;
  }

  /**
   * 들여쓰기 목록을 트리로 바꾼다.
   * 지원: 스페이스/탭 들여쓰기, "- ", "* ", "• ", "1. ", "1) ", "# 제목"(#의 개수 = 단계)
   * 반환: [{ title, children: [...] }]
   */
  function parseOutline(text) {
    const roots = [];
    const stack = []; // { indent, node }
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    for (const raw of lines) {
      if (!raw.trim()) continue;
      let indent;
      let body;
      const h = raw.match(/^\s*(#{1,6})\s+(.*)$/);
      if (h) {
        indent = (h[1].length - 1) * 1000; // 제목은 들여쓰기보다 항상 위 단계
        body = h[2];
      } else {
        const ws = raw.match(/^[ \t　]*/)[0];
        indent = 0;
        for (const ch of ws) indent += ch === '\t' ? 4 : ch === '　' ? 2 : 1;
        indent += 6000; // 제목(#) 아래에 오는 일반 줄
        body = raw.slice(ws.length);
      }
      let done = false;
      for (let k = 0; k < 3; k++) {
        const m = body.match(/^([-*•·▪◦]|\d+[.)]|[a-zA-Z가-힣][.)]|\[([ xXvV✓✔]?)\])\s+/);
        if (!m) break;
        if (m[1][0] === '[' && m[2] && m[2].trim()) done = true;
        body = body.slice(m[0].length);
      }
      body = body.trim();
      if (!body) continue;
      const node = { title: body.slice(0, 200), done, children: [] };
      while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
      if (stack.length) stack[stack.length - 1].node.children.push(node);
      else roots.push(node);
      stack.push({ indent, node });
    }
    return roots;
  }

  function countOutline(tree) {
    let n = 0;
    (function walk(list) { for (const t of list) { n++; walk(t.children); } })(tree);
    return n;
  }

  // 카드 높이 대략값 (자동 배치용)
  function estimateHeight(nodes, cardId, index) {
    index = index || indexByParent(nodes);
    const card = nodes.find((n) => n.id === cardId);
    if (card && card.kind === 'note') return 60 + Math.ceil(((card.title || '').length || 1) / 18) * 22;
    if (card && card.collapsed) return 96;
    let rows = 0;
    (function walk(id) {
      for (const c of kids(index, id)) {
        rows++;
        if (!c.collapsed) walk(c.id);
      }
    })(cardId);
    return 96 + rows * 34;
  }

  // 최상위 카드들을 열 단위로 쌓아서 배치 (가장 낮은 열에 차례로)
  function autoLayout(nodes, examId, opts) {
    opts = opts || {};
    const index = indexByParent(nodes);
    const cards = kids(index, 'root:' + examId);
    const cols = opts.cols || Math.max(1, Math.min(6, Math.ceil(Math.sqrt(cards.length * 1.4))));
    const ox = opts.x != null ? opts.x : 80;
    const oy = opts.y != null ? opts.y : 80;
    const heights = new Array(cols).fill(oy);
    for (const c of cards) {
      let col = 0;
      for (let i = 1; i < cols; i++) if (heights[i] < heights[col]) col = i;
      c.x = ox + col * (CARD_W + GAP);
      c.y = heights[col];
      heights[col] += estimateHeight(nodes, c.id, index) + GAP;
    }
    return nodes;
  }

  /**
   * parseOutline 결과를 노드로 만들어 nodes에 추가한다.
   * 최상위 항목 하나가 화이트보드 카드 하나가 된다.
   */
  function addOutline(nodes, examId, tree, uid, opts) {
    opts = opts || {};
    const existing = childrenOf(nodes, null, examId).length;
    let order = nextOrder(nodes, null, examId);
    const added = [];
    tree.forEach((t, i) => {
      const card = {
        id: uid(), examId, parentId: null, kind: 'topic', title: t.title, done: !!t.done,
        flags: {}, order: order++, collapsed: false, x: 0, y: 0,
        color: COLORS[(existing + i) % COLORS.length],
      };
      nodes.push(card);
      added.push(card);
      (function walk(list, parentId) {
        list.forEach((c, j) => {
          const n = { id: uid(), examId, parentId, kind: 'topic', title: c.title, done: !!c.done, flags: {}, order: j, collapsed: false };
          nodes.push(n);
          walk(c.children, n.id);
        });
      })(t.children, card.id);
    });
    // 새 카드만 기존 카드 오른쪽(또는 맨 위)에 배치
    if (added.length) {
      const others = childrenOf(nodes, null, examId).filter((c) => !added.includes(c));
      const index = indexByParent(nodes);
      const startX = others.length ? Math.max(...others.map((c) => (c.x || 0) + CARD_W)) + GAP * 2 : 80;
      const cols = opts.cols || Math.max(1, Math.min(6, Math.ceil(Math.sqrt(added.length * 1.4))));
      const heights = new Array(cols).fill(80);
      for (const c of added) {
        let col = 0;
        for (let i = 1; i < cols; i++) if (heights[i] < heights[col]) col = i;
        c.x = startX + col * (CARD_W + GAP);
        c.y = heights[col];
        heights[col] += estimateHeight(nodes, c.id, index) + GAP;
      }
    }
    return added;
  }

  // 카드들을 감싸는 사각형 (화면 맞춤용)
  function bounds(nodes, examId, heightOf) {
    const cards = childrenOf(nodes, null, examId);
    if (!cards.length) return null;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const c of cards) {
      const h = heightOf ? heightOf(c) : estimateHeight(nodes, c.id);
      x1 = Math.min(x1, c.x); y1 = Math.min(y1, c.y);
      x2 = Math.max(x2, c.x + CARD_W); y2 = Math.max(y2, c.y + h);
    }
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }

  function daysUntil(dateStr, now) {
    if (!dateStr) return null;
    const t = new Date(dateStr + 'T00:00');
    const d = new Date(now - dayOffset());
    d.setHours(0, 0, 0, 0);
    return Math.round((t - d) / 86400000);
  }

  function ddayLabel(dateStr, now) {
    const n = daysUntil(dateStr, now);
    if (n === null || isNaN(n)) return '';
    if (n === 0) return 'D-DAY';
    return n > 0 ? 'D-' + n : 'D+' + -n;
  }

  // 시험까지 남은 항목을 끝내려면 하루에 몇 개씩 해야 하는지
  function pace(left, dateStr, now) {
    const days = daysUntil(dateStr, now);
    if (days === null || isNaN(days) || left <= 0) return null;
    if (days <= 0) return { days: 0, perDay: left };
    return { days, perDay: Math.ceil(left / days) };
  }

  // 체스 진행 표시: 폰이 8칸을 전진하고, 100%가 되면 퀸으로 승급
  function pawnRank(pct) {
    if (pct >= 100) return { square: 7, promoted: true };
    return { square: Math.min(6, Math.floor((Math.max(0, pct) / 100) * 7)), promoted: false };
  }

  // 텍스트로 내보내기 (들여쓰기 + 체크 표시)
  function toOutline(nodes, examId) {
    const index = indexByParent(nodes);
    const lines = [];
    (function walk(key, depth) {
      for (const n of kids(index, key)) {
        if (n.kind === 'note') continue;
        const isLeaf = kids(index, n.id).length === 0;
        const mark = isLeaf ? (n.done ? '[x] ' : '[ ] ') : '';
        lines.push('  '.repeat(depth) + '- ' + mark + n.title);
        walk(n.id, depth + 1);
      }
    })('root:' + examId, 0);
    return lines.join('\n');
  }

  const SAMPLE = [
    '# 국어',
    '- 문학',
    '  - 현대시: 진달래꽃, 사평역에서',
    '  - 고전시가: 관동별곡',
    '  - 현대소설: 운수 좋은 날',
    '- 문법',
    '  - 음운의 변동',
    '  - 문장의 짜임',
    '- 독서: 인문·과학 지문 6개',
    '# 수학',
    '- 1단원 다항식',
    '  - 다항식의 연산',
    '  - 나머지 정리',
    '  - 인수분해',
    '- 2단원 방정식과 부등식',
    '  - 복소수',
    '  - 이차방정식',
    '  - 이차함수와 이차방정식',
    '- 학습지 1~3회',
    '# 영어',
    '- 교과서 1~3과 본문',
    '- 어휘 Day 1~15',
    '- 문법: 관계대명사, 분사구문',
    '- 모의고사 지문 10개',
    '# 한국사',
    '- 선사 시대와 고조선',
    '- 삼국의 성립과 발전',
    '- 남북국 시대',
    '# 통합과학',
    '- 물질의 규칙성',
    '  - 원소의 생성',
    '  - 주기율표',
    '- 화학 결합',
  ].join('\n');

  const api = {
    CARD_W, GAP, COLORS, SAMPLE,
    childrenOf, indexByParent, subtreeIds, leavesUnder, progress, examProgress,
    setDone, setLeafProgress, leafPct, summarize, timePlan, touchPlan, suggestToday, toggle, removeSubtree, depthOf, nextOrder,
    indent, outdent, moveTo, moveTargets,
    parseOutline, countOutline, addOutline, autoLayout, estimateHeight, bounds,
    daysUntil, ddayLabel, toOutline, pace, pawnRank,
    COURSE_STEPS, COURSE_MAX, STEP_MAX, isCourse, cleanSteps, courseOf, courseGrid, courseNext, coursePace, addCourse, editCourse, markLecture, walkWork, itemPct, labelOf,
    subjectCards, cardDate, examDays, examState, dayLabel, examLabel, progressOf, timePlanOf, paceOf, touchExam, suggestOpen, dayKeyOf,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Scope = api;
})(typeof window !== 'undefined' ? window : globalThis);
