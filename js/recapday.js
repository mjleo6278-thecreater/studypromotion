/* 하루 공부 리캡 (v5.1): 하루 공부를 마치면 스토리처럼 넘겨 보는 5장
 *  ① 공부 시간(목표·어제·지난 7일 평균) ② 과목별 ③ 하루의 흐름 ④ 해낸 것(할 일·범위·복습, 있을 때만) ⑤ 마무리(연속일·한마디·하루 돌아보기·인증 이미지)
 *  여는 곳: 홈 '오늘 공부' 칸의 '오늘 공부 마치기'(#h-recap) · 다음 날 홈 맨 위 '어제의 리캡' 띠(#h-recap-ban, 안 본 날만)
 *          · 통계 공부 달력에서 날짜를 누르면 나오는 '리캡' 단추
 *  계산은 js/recapcore.js, 넘기기는 js/recap.js. 0분인 날은 띄우지 않는다.
 *  저장: localStorage studypromotion.recapSeen = 본(또는 띠를 닫은) 가장 늦은 공부 날짜 'YYYY-MM-DD'
 */
(function () {
  const { store, esc, $ } = App;
  const SEEN = 'studypromotion.recapSeen';
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  const fm = (m) => Stats.formatMinutes(m);
  const KIND = { focus: '집중 타이머', stopwatch: '스톱워치', lock: '잠금 타이머', manual: '직접 기록' };
  let memoTimer = null, memoKey = null, memoVal = null;

  const todayKey = () => App.todayKey();
  const yesterdayKey = () => Stats.dayKey(Stats.addDays(App.now(), -1));
  function seenKey() { try { return localStorage.getItem(SEEN) || ''; } catch (e) { return ''; } }
  function markSeen(key) { try { if (key > seenKey()) localStorage.setItem(SEEN, key); } catch (e) { /* 무시 */ } }
  const goalOf = (st, key) => (window.Winter ? window.Winter.goalFor(st.settings, key) : +st.settings.dailyGoalMin || 0);
  const minutesOn = (st, key) => st.sessions.reduce((a, s) => a + (s && s.minutes > 0 && s.endedAt && Stats.dayKey(s.endedAt) === key ? +s.minutes : 0), 0);
  function dayText(key) { const d = new Date(key + 'T12:00'); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})`; }
  // 큰 시간: 숫자는 0부터 올라가고 단위는 작게
  function bigTime(min) {
    min = Math.max(0, Math.round(min));
    const h = Math.floor(min / 60), m = min % 60;
    return [h ? `<b data-count="${h}">${h}</b><small>시간</small>` : '', m || !h ? `<b data-count="${m}">${m}</b><small>분</small>` : ''].filter(Boolean).join(' ');
  }
  // '아침 8시 40분', '밤 11시 10분', '새벽 1시'
  function clockText(ts) {
    const d = new Date(ts), h = d.getHours(), m = d.getMinutes();
    const when = h < 5 ? '새벽' : h < 11 ? '아침' : h < 12 ? '오전' : h < 18 ? '오후' : h < 21 ? '저녁' : '밤';
    return `${when} ${h % 12 || 12}시${m ? ` ${m}분` : ''}`;
  }
  const soft = (c) => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? `color-mix(in srgb, ${c} 72%, #fff)` : '#d4d4d4');
  const solid = (c) => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#8f8f8f');

  /* ---------- 장 만들기 ---------- */
  function pageTime(r, ctx) {
    const st = ctx.st, key = r.key;
    const label = ctx.isToday ? '오늘' : ctx.isYesterday ? '어제' : `${dayText(key).split(' (')[0]}에`;
    const chips = [];
    if (r.goal) chips.push(`<span class="rc-chip${r.goalPct >= 100 ? ' ac' : ''}">${esc(ctx.goalName)} ${fm(r.goal)} · ${r.goalPct}%</span>`);
    const prevWord = ctx.isToday ? '어제' : '전날';
    if (r.yesterday > 0) chips.push(`<span class="rc-chip">${prevWord}보다 ${r.diff >= 0 ? '+' + fm(r.diff) : fm(-r.diff) + ' 적게'}</span>`);
    let box = '';
    if (r.avg7 > 0) {
      const d = r.total - r.avg7;
      box = `지난 7일 평균 <b>${fm(r.avg7)}</b>보다<br>${d >= 0 ? `<b class="rc-ac">${fm(d)}</b> 더 했어요.` : `<b>${fm(-d)}</b> 적게 했어요.`}`;
    } else box = '지난 7일 동안 기록이 없었는데,<br><b class="rc-ac">다시 시작</b>했어요.';
    if (r.bestOfWeek) box += '<br>최근 7일 중에 가장 많이 공부한 날이에요.';
    const track = r.goal ? `<div class="rd-track" role="img" aria-label="하루 목표 ${r.goalPct}%">${App.pawnTrack(Math.min(100, r.goalPct))}</div>
      <p class="rc-tiny">${r.goalPct >= 100 ? '목표를 채워서 폰이 퀸으로 승급했어요' : `목표까지 ${fm(r.goal - r.total)} 남았${ctx.isToday ? '어요' : '었어요'}`}</p>` : '';
    void st;
    return `<p class="rc-k">${label} 공부한 시간</p>
      <p class="rc-big" aria-label="${fm(r.total)}">${bigTime(r.total)}</p>
      ${chips.length ? `<div class="rc-chips">${chips.join('')}</div>` : ''}
      ${track}
      <div class="rc-box">${box}</div>`;
  }

  function pageSubjects(r) {
    const top = r.subjects[0];
    const name = (x) => `<span style="color:${soft(x.color)}">${esc(x.name)}</span>`;
    let ttl;
    if (!top.id) ttl = '과목을 고르지 않은 공부가<br>가장 많았어요';
    else if (r.subjects.length === 1) ttl = `${name(top)}${Stats.josa(top.name, '만/만')} 공부한<br>하루였어요`;
    else ttl = `${name(top)}${Stats.josa(top.name, '을/를')}<br>가장 많이 했어요`;
    const shown = r.subjects.slice(0, 6);
    const rows = shown.map((x) => `<div class="rd-sub"><i class="dot" style="background:${solid(x.color)}"></i><b>${esc(x.name)}</b><span>${fm(x.minutes)} · ${x.pct}%</span></div>
      <div class="rd-bar"><i style="width:${Math.max(2, Math.round((x.minutes / top.minutes) * 100))}%;background:${solid(x.color)}"></i></div>`).join('');
    const more = r.subjects.length > shown.length ? `<p class="rd-more">그 밖에 ${r.subjects.length - shown.length}과목</p>` : '';
    const n = r.subjects.filter((x) => x.id).length;
    const week = top.id && top.week > top.minutes ? `<br>최근 7일 동안 ${esc(top.name)}${Stats.josa(top.name, '은/는')} 모두 <b>${fm(top.week)}</b>.` : '';
    return `<p class="rc-ttl">${ttl}</p><div class="rd-subs">${rows}</div>${more}
      <div class="rc-box">${n ? `과목 <b>${n}개</b>를 공부했어요.` : '과목을 고르면 과목별로 볼 수 있어요.'}${week}</div>`;
  }

  function strip(r, ctx) {
    const tl = r.timeline;
    const H = 3600000, mid = tl.midnight;
    const sh = (tl.start - mid) / H, eh = (tl.end - mid) / H;
    const lo = Math.max(0, Math.min(6, Math.floor(sh))), hi = Math.max(24, Math.ceil(eh));
    const pos = (h) => ((h - lo) / (hi - lo)) * 100;
    const ticks = [lo, ...[12, 18].filter((h) => h > lo + 2 && h < hi - 2), hi];
    const color = (sid) => { const sb = sid && App.subjectById(sid); return solid(sb && sb.color); };
    const segs = tl.segs.map((g) => `<i style="left:${pos((g.from - mid) / H).toFixed(2)}%;width:${(((g.to - g.from) / H / (hi - lo)) * 100).toFixed(2)}%;background:${color(g.subjectId)}"></i>`).join('');
    void ctx;
    return `<div class="rd-tl" role="img" aria-label="${clockText(tl.start)}부터 ${clockText(tl.end)}까지 공부한 시간 띠">
      <div class="rd-hrs" aria-hidden="true">${ticks.map((h) => `<span style="left:${pos(h)}%">${h === 24 ? 24 : h % 24}시</span>`).join('')}</div>
      <div class="rd-strip">${segs}</div></div>`;
  }

  function pageFlow(r, ctx) {
    const tl = r.timeline;
    const ttl = tl.start != null
      ? `<span class="rc-ac">${clockText(tl.start)}</span>에 시작해<br><span class="rc-ac">${clockText(tl.end)}</span>에 마쳤어요`
      : '시각 없이 적은<br>기록만 있는 날이에요';
    const facts = [];
    if (r.longest) facts.push(`<div>가장 길게 이어서<b>${bigTime(r.longest.minutes)}</b><em>${esc(r.longest.subject || '과목 없음')} · ${KIND[r.longest.kind] || ''}</em></div>`);
    if (r.focusCount) facts.push(`<div>집중 타이머<b><b data-count="${r.focusCount}">${r.focusCount}</b><small>번</small></b><em>끝까지 마친 것과 중간에 멈춘 것</em></div>`);
    if (r.busy) facts.push(`<div>가장 많이 한 때<b>${esc(r.busy.name)}</b><em>${r.busy.from}시~${r.busy.to}시</em></div>`);
    if (r.lockMin) facts.push(`<div>폰 잠금<b>${bigTime(r.lockMin)}</b><em>잠금 타이머</em></div>`);
    const untimed = tl.untimed ? `<p class="rc-tiny">시각 없는 기록 ${fm(tl.untimed)}(직접 기록·끝낸 할 일)은 띠에 안 나와요.</p>` : '';
    return `<p class="rc-ttl">${ttl}</p>${tl.start != null ? strip(r, ctx) : ''}${untimed}${facts.length ? `<div class="rd-facts">${facts.join('')}</div>` : ''}`;
  }

  function examPct(st, examId, ids, now) {
    if (!window.Scope) return null;
    const ex = (st.exams || []).find((e) => e.id === examId);
    if (!ex) return null;
    const after = Scope.progressOf(st.topics, ex, now).pct;
    const set = new Set(ids);
    const before = Scope.progressOf(st.topics.map((n) => (set.has(n.id) ? Object.assign({}, n, { done: false, pct: 0 }) : n)), ex, now).pct;
    return { before, after };
  }

  function pageDone(r, ctx) {
    const parts = [];
    let ttl;
    if (r.tasksTotal) {
      ttl = r.tasksDone === r.tasksTotal ? `할 일 <span class="rc-ac">${r.tasksTotal}개</span>를<br>모두 끝냈어요`
        : r.tasksDone ? `할 일 <span class="rc-ac">${r.tasksTotal}개 중 ${r.tasksDone}개</span>를<br>끝냈어요` : `할 일 ${r.tasksTotal}개 중<br>끝낸 것은 아직 없어요`;
      const shown = r.tasks.slice(0, 5);
      parts.push(`<ul class="rd-list">${shown.map((t) => { const sb = t.subjectId && App.subjectById(t.subjectId); return `<li class="${t.done ? 'done' : ''}"><i class="cb${t.done ? ' on' : ''}" aria-hidden="true"></i><span class="t">${esc(t.title)}</span>${sb ? `<em>${esc(sb.name)}</em>` : ''}<span class="sr-only">${t.done ? '끝냄' : '안 끝냄'}</span></li>`; }).join('')}</ul>` +
        (r.tasks.length > shown.length ? `<p class="rd-more">그 밖에 ${r.tasks.length - shown.length}개</p>` : ''));
    } else ttl = `${ctx.isToday ? '오늘' : '이날'} 해낸 것`;
    r.topics.exams.slice(0, 2).forEach((e) => {
      const p = examPct(ctx.st, e.examId, e.ids, App.now());
      parts.push(`<p class="rd-sec">${esc(e.name || '시험')} 범위 체크<span><b data-count="${e.count}">${e.count}</b>개</span></p>` +
        (p ? `<div class="rd-pbar" aria-hidden="true"><i class="now" style="width:${p.after}%"></i><i class="was" style="width:${p.before}%"></i></div><p class="rc-tiny">진행률 ${p.before}% → ${p.after}%</p>` : ''));
    });
    if (r.topics.exams.length > 2) parts.push(`<p class="rd-more">다른 시험 범위도 ${r.topics.exams.slice(2).reduce((a, e) => a + e.count, 0)}개 체크했어요</p>`);
    if (r.review.count) parts.push(`<p class="rd-sec">플래시카드 복습<span><b data-count="${r.review.count}">${r.review.count}</b>번</span></p><p class="rc-tiny">알았어요 ${r.review.known}번 · 다시 ${r.review.again}번 (${r.review.pct}%)</p>`);
    return `<p class="rc-ttl">${ttl}</p>${parts.join('')}`;
  }

  function seasonChip(st, key) {
    const W = window.Winter;
    if (!W || !W.seasonPhase || !W.seasonStats) return '';
    try {
      if (window.Features && !Features.isOn(Features.read(st.settings), 'home-season')) return '';
      if (W.seasonPhase(key).phase !== 'on') return '';
      const s = W.seasonStats(st, key);
      return `<span class="rc-chip ac">겨울 시즌 · ${esc(s.tier.name)}${s.next ? ` · ${esc(s.next.name)}까지 ${fm(s.toNext)}` : ''}</span>`;
    } catch (e) { return ''; }
  }

  function pageEnd(r, ctx) {
    const chip = seasonChip(ctx.st, r.key);
    return `<p class="rc-k">연속 학습일</p>
      <p class="rc-big"><b data-count="${r.streak}">${r.streak}</b><small>일째</small></p>
      ${chip ? `<div class="rc-chips">${chip}</div>` : ''}
      <div class="rd-say"><small>${ctx.isToday ? '오늘' : '이날'}의 한마디</small>${esc(r.line)}</div>
      <label class="rd-memo-l" for="rd-memo">하루 돌아보기<span>플래너에 저장돼요</span></label>
      <textarea class="rd-memo" id="rd-memo" rows="2" maxlength="2000" placeholder="잘한 점, 고칠 점을 한 줄 적어 봐요">${esc(r.memo)}</textarea>
      <div class="rc-btns">
        <button type="button" class="rc-btn pr" data-rd="share">공부 인증 이미지 만들기</button>
        <button type="button" class="rc-btn" data-recap="restart">처음부터 다시 보기</button>
        <button type="button" class="rc-btn" data-recap="close">닫기</button>
      </div>`;
  }

  /* ---------- 하루 돌아보기 메모: 적는 대로 플래너 그날 칸에 저장 ---------- */
  function saveMemo() {
    clearTimeout(memoTimer); memoTimer = null;
    if (memoKey == null || memoVal == null) return;
    const key = memoKey, val = memoVal;
    memoVal = null;
    if ((Plan.noteOf(store.get(), key).memo || '') === val) return;
    store.update((st) => Plan.setNote(st, key, { memo: val }));
  }

  /* ---------- 열기 ---------- */
  function open(key, o) {
    o = o || {};
    key = key || todayKey();
    const st = store.get();
    const tk = todayKey();
    const r = RecapCore.day(st, key, { goal: goalOf(st, key), today: tk });
    if (r.empty) { App.toast(key === tk ? '오늘은 아직 공부 기록이 없어요' : '이날은 공부 기록이 없어요'); return false; }
    const ctx = { st, isToday: key === tk, isYesterday: key === yesterdayKey(), goalName: goalNameOf(st, key) };
    const pages = [
      { cls: 'rd-p1', html: pageTime(r, ctx) },
      { cls: 'rd-p2', html: pageSubjects(r) },
      { cls: 'rd-p3', html: pageFlow(r, ctx) },
    ];
    if (r.tasksTotal || r.topics.count || r.review.count) pages.push({ cls: 'rd-p4', html: pageDone(r, ctx) });
    pages.push({ cls: 'rd-p5', html: pageEnd(r, ctx) });
    memoKey = key; memoVal = null;
    const title = ctx.isToday ? `오늘의 리캡 · ${dayText(key)}` : ctx.isYesterday ? `어제의 리캡 · ${dayText(key)}` : `${dayText(key)}의 리캡`;
    Recap.play({
      id: 'day', title, label: `${dayText(key)} 하루 공부 리캡`, pages,
      onClose: () => { saveMemo(); memoKey = null; renderHome(); },
    });
    const el = Recap.el();
    if (el) {
      el.addEventListener('input', (e) => {
        if (e.target.id !== 'rd-memo') return;
        memoVal = e.target.value;
        clearTimeout(memoTimer);
        memoTimer = setTimeout(saveMemo, 700);
      });
      el.addEventListener('focusout', (e) => { if (e.target.id === 'rd-memo') saveMemo(); });
      el.addEventListener('click', (e) => {
        if (!e.target.closest('[data-rd="share"]')) return;
        saveMemo();
        Recap.close();
        App.openShare(key);
      });
    }
    markSeen(key);
    renderHome();
    return true;
  }
  function goalNameOf(st, key) {
    const W = window.Winter, vac = W ? W.vacOf(st.settings) : null;
    return W && W.isSchoolDay(vac, key) ? '등교일 목표' : W && W.inVac(vac, key) ? '오늘 목표' : '목표';
  }

  /* ---------- 오늘 공부 마치기 ---------- */
  async function finishToday() {
    if (window.Stopwatch && window.Stopwatch.running()) {
      const ok = await App.ask('스톱워치가 돌고 있어요. 멈추고 오늘 공부를 마칠까요?', { ok: '멈추고 리캡 보기', cancel: '계속 공부하기' });
      if (!ok) return;
      await window.Stopwatch.stop();
      await askClosed(); // 범위를 끝냈는지 묻는 창이 떴으면 답한 뒤에
    } else if (App.timerRunning && App.timerRunning()) {
      const ok = await App.ask('집중 타이머가 돌고 있어요. 지금까지 기록으로 리캡을 볼까요? 타이머는 그대로 돌아요.', { ok: '리캡 보기', cancel: '취소' });
      if (!ok) return;
    }
    open(todayKey());
  }
  // 확인 창(#ask)이 열려 있으면 닫힐 때까지 기다린다
  function askClosed() {
    const dlg = $('#ask');
    if (!dlg || dlg.hidden) return Promise.resolve();
    return new Promise((res) => {
      const mo = new MutationObserver(() => { if (dlg.hidden) { mo.disconnect(); res(); } });
      mo.observe(dlg, { attributes: true, attributeFilter: ['hidden'] });
    });
  }

  /* ---------- 홈: 단추와 '어제의 리캡' 띠 ---------- */
  function renderHome() {
    const btn = $('#h-recap'), ban = $('#h-recap-ban');
    if (!btn || !ban) return;
    const st = store.get();
    const tk = todayKey(), yk = yesterdayKey(), seen = seenKey();
    const live = (window.Stopwatch && window.Stopwatch.running()) || (App.timerRunning && App.timerRunning());
    const today = minutesOn(st, tk);
    btn.hidden = !(today > 0 || live);
    const label = seen >= tk ? '오늘 리캡 다시 보기' : '오늘 공부 마치기';
    if (btn.dataset.label !== label) { btn.dataset.label = label; btn.textContent = label; }
    const ym = minutesOn(st, yk);
    const show = ym > 0 && seen < yk;
    ban.hidden = !show;
    if (show) {
      const t = $('#h-recap-ban-sub');
      const txt = `${dayText(yk)} · ${fm(Math.min(Stats.DAY_MAX, ym))}`;
      if (t.textContent !== txt) t.textContent = txt;
    }
  }

  $('#h-recap').addEventListener('click', finishToday);
  $('#h-recap-ban').addEventListener('click', (e) => {
    if (e.target.closest('[data-rd-ban="close"]')) { markSeen(yesterdayKey()); renderHome(); return; }
    if (e.target.closest('[data-rd-ban="open"]')) open(yesterdayKey());
  });
  store.subscribe(() => renderHome());
  renderHome();

  window.RecapDay = { open, renderHome, finishToday, seen: seenKey };
})();
