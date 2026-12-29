/* 시험범위 프로모션 (4.9): 시험 범위를 모두(100%) 끝내는 순간 화면이 어두워지고, 범위 바의 폰이 끝 칸까지
 * 한 칸씩 전진해 퀸으로 승급한 뒤 '프로모션!' 카드가 올라온다.
 * - 어디서 끝냈든(범위 탭 체크·진행률 창, 홈 '다음 체크', 플래너 할 일, 타이머 뒤 '끝냈나요?', 세컨드) 저장이 바뀔 때 본다.
 * - 시험마다 한 번만: exam.promotedAt(계정 동기화로 다른 기기도 앎) + 이 기기 기록. 체크를 풀었다 다시 끝내면 알림만.
 * - 방금(2분 안에) 체크한 항목이 있을 때만 띄운다. 다른 기기 기록을 받아 오거나 예전에 끝낸 시험을 불러올 때는 안 띄움.
 * - 소리 없음, 승급하는 순간 진동 짧게. '동작 줄이기' 설정이면 움직임 없이 카드만.
 * - 자동화 브라우저(시험)에서는 주소에 ?promo가 있을 때만 띄운다 (시작 화면과 같은 규칙. 다른 시험이 가리지 않게).
 * 과목 하나를 끝냈을 때의 작은 효과(카드 반짝 + 승급 도장)는 js/board.js stampCard. */
(function () {
  'use strict';
  const App = window.App;
  if (!App || !window.Scope) return;
  const { store, esc } = App;

  const RECENT = 2 * 60 * 1000;
  const SEEN_KEY = 'studypromotion.promoted'; // 승급 장면을 이미 본 시험 id (쉼표로)
  const STEP = 150, REST = 40; // 폰 한 칸: 이동 .15초 + 쉼 .04초 (한 칸 = 키프레임 구간 하나, 시작 화면과 같은 규칙)

  const seenList = () => { try { return (localStorage.getItem(SEEN_KEY) || '').split(',').filter(Boolean); } catch (e) { return []; } };
  const markSeen = (id) => { try { const l = seenList(); if (!l.includes(id)) localStorage.setItem(SEEN_KEY, l.concat(id).slice(-60).join(',')); } catch (e) { /* 무시 */ } };
  const allowed = () => !navigator.webdriver || /[?&]promo\b/.test(location.search);
  const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* 무시 */ } };

  // 시험별로 '다 끝났나'를 기억해 두고, 안 끝남 → 끝남으로 바뀐 순간만 본다
  const complete = (s, examId) => { const p = Scope.examProgress(s.topics, examId); return p.total > 0 && p.done === p.total; };
  const snap = (s) => { const m = {}; (s.exams || []).forEach((ex) => { m[ex.id] = complete(s, ex.id); }); return m; };
  function justDone(s, examId) {
    const parents = new Set(s.topics.map((n) => n.parentId).filter(Boolean));
    const t = Date.now() - RECENT;
    return s.topics.some((n) => n.examId === examId && !parents.has(n.id) && n.done && +n.doneAt >= t);
  }

  let seen = snap(store.get());
  let pending = null; // 띄우기로 한 시험 (다음 틱에 연다)
  let el = null, timers = [], phase = '', returnFocus = null;

  store.subscribe((s, meta) => {
    const prev = seen;
    seen = snap(s);
    if ((meta && meta.external) || pending || el) return; // 다른 탭에서 끝낸 건 그 탭이 보여 준다
    for (const ex of s.exams || []) {
      if (!seen[ex.id] || prev[ex.id] !== false) continue; // 방금 100%가 된 시험만 (새로 생긴 시험은 제외)
      if (ex.promotedAt || seenList().includes(ex.id)) continue; // 시험마다 한 번만
      if (!justDone(s, ex.id) || !allowed()) continue;
      pending = ex.id;
      setTimeout(() => open(ex.id), 0); // 이 저장을 마친 뒤 (화면 그리기·알림이 먼저)
      return;
    }
  });

  function stats(s, ex) {
    const p = Scope.examProgress(s.topics, ex.id);
    const ids = new Set(s.topics.filter((n) => n.examId === ex.id).map((n) => n.id));
    const min = (s.sessions || []).reduce((a, q) => a + (q.topicId && ids.has(q.topicId) ? Math.max(0, +q.minutes || 0) : 0), 0);
    const midnight = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
    const days = +ex.createdAt > 0 ? Math.max(1, Math.round((midnight(Date.now()) - midnight(+ex.createdAt)) / 86400000) + 1) : 0; // 시험을 만든 날부터 오늘까지
    const cells = [`<div><small>끝낸 항목</small><b>${p.total}개</b></div>`];
    if (min > 0) cells.push(`<div><small>범위 공부</small><b>${esc(Stats.formatMinutes(min))}</b></div>`);
    if (days > 0) cells.push(`<div><small>걸린 날</small><b>${days}일</b></div>`);
    return cells.join('');
  }

  function open(examId) {
    pending = null;
    const s = store.get();
    const ex = (s.exams || []).find((x) => x.id === examId);
    if (!ex || el) return;
    markSeen(examId);
    pending = examId; // 아래 저장 알림에서 다시 열리지 않게
    store.update((st) => { const e = st.exams.find((x) => x.id === examId); if (e) e.promotedAt = Date.now(); });
    pending = null;

    const tmp = document.createElement('div');
    // 앱의 폰·퀸 그림을 그대로 쓰되, 진행 칸 크기·색 규칙(.pt-piece)은 떼어 낸다
    const svgOf = (pct) => { tmp.innerHTML = App.pawnTrack(pct); const g = tmp.querySelector('svg'); g.setAttribute('class', 'promo-svg'); return g.outerHTML; };
    const PAWN = svgOf(0), QUEEN = svgOf(100);
    const name = esc(ex.name || '시험');
    let sq = '';
    for (let i = 0; i < 8; i++) sq += `<span class="pt-sq${i % 2 ? ' dark' : ''}${i === 0 ? ' passed' : ''}"></span>`;
    returnFocus = document.activeElement;
    el = document.createElement('div');
    el.className = 'promo';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', `${ex.name || '시험'} 범위 100% 프로모션`);
    el.tabIndex = -1;
    el.innerHTML = `<div class="promo-burst" aria-hidden="true"></div>
      <div class="promo-stage" aria-hidden="true">
        <div class="promo-track"><div class="promo-rays"></div>${sq}<div class="promo-piece"><span class="promo-pawn">${PAWN}</span><span class="promo-queen">${QUEEN}</span></div></div>
        <p class="promo-title">프로모션!<small>${name} 범위 100%</small></p>
      </div>
      <div class="promo-card" hidden>
        <div class="promo-crown" aria-hidden="true">${QUEEN}</div>
        <h2>프로모션!</h2>
        <p><b>${name}</b> 범위를 모두 끝냈어요. <br>폰이 퀸으로 승급했어요.</p>
        <span class="pawn-track promo-mini" aria-label="진행률 100%">${App.pawnTrack(100)}</span>
        <div class="promo-stats">${stats(s, ex)}</div>
        <button type="button" class="btn primary promo-share">공부 인증 이미지 만들기</button>
        <button type="button" class="btn promo-close">닫기</button>
      </div>`;
    document.body.appendChild(el);
    document.body.classList.add('promo-open');
    el.addEventListener('click', (e) => {
      if (e.target.closest('.promo-close')) return close();
      if (e.target.closest('.promo-share')) { close(); App.openShare(App.todayKey()); return; }
      if (phase === 'stage') showCard(); // 움직이는 중에 누르면 바로 카드로
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back(); }
      else if (e.key === 'Tab') { // 카드 안에서만 돌게
        const bs = [...el.querySelectorAll('.promo-card button')];
        if (!bs.length || el.querySelector('.promo-card').hidden) { e.preventDefault(); return; }
        const i = bs.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); bs[bs.length - 1].focus(); } else if (!e.shiftKey && i === bs.length - 1) { e.preventDefault(); bs[0].focus(); }
      }
    });
    el.focus({ preventScroll: true });
    requestAnimationFrame(() => { if (el) el.classList.add('in'); });
    if (reduced()) { buzz([60, 40, 160]); showCard(); return; }
    phase = 'stage';
    march();
  }

  const later = (ms, fn) => { timers.push(setTimeout(fn, ms)); };

  // 폰이 0칸에서 끝 칸까지 한 칸씩 전진 → 끝 칸에서 퀸으로 승급
  function march() {
    const piece = el.querySelector('.promo-piece'), pawn = el.querySelector('.promo-pawn');
    const cells = el.querySelectorAll('.promo-track .pt-sq');
    const t0 = 320;
    for (let i = 1; i < 8; i++) {
      later(t0 + (i - 1) * (STEP + REST), () => {
        if (!el) return;
        piece.animate([{ transform: `translateX(${(i - 1) * 100}%)` }, { transform: `translateX(${i * 100}%)` }], { duration: STEP, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' });
        pawn.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-22%) scale(1.12)' }, { transform: 'translateY(0) scale(1)' }], { duration: STEP, easing: 'ease-out' });
        later(STEP * 0.6, () => { if (el) cells[i].classList.add('passed'); });
      });
    }
    const atEnd = t0 + 7 * (STEP + REST);
    later(atEnd, promote);
    later(atEnd + 1500, showCard);
  }

  function promote() {
    if (!el) return;
    el.classList.add('promoted');
    buzz([60, 40, 60, 40, 220]);
    burst();
  }

  // 종이조각: 퀸 칸에서 터져서 떨어진다 (체스 칸 색 + 포인트 색)
  function burst() {
    const box = el.querySelector('.promo-burst');
    const q = el.querySelector('.promo-track .pt-sq:last-of-type');
    const r = q ? q.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const kinds = ['a', 'w', 'l', 'a', 'g', 'a'];
    for (let i = 0; i < 56; i++) {
      const p = document.createElement('i');
      const z = 6 + Math.random() * 8;
      p.className = 'cf-' + kinds[i % kinds.length] + (i % 4 === 0 ? ' round' : '');
      p.style.cssText = `left:${cx}px;top:${cy}px;width:${z}px;height:${i % 3 ? z : z * 0.45}px`;
      box.appendChild(p);
      const ang = Math.random() * Math.PI * 2, dist = 70 + Math.random() * Math.min(260, innerWidth * 0.55);
      const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist * 0.8 - 40;
      const rot = (Math.random() - 0.5) * 720;
      p.animate([
        { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${rot * 0.5}deg)`, opacity: 1, offset: 0.35 },
        { transform: `translate(calc(-50% + ${dx * 1.15}px), calc(-50% + ${dy + 260 + Math.random() * 200}px)) rotate(${rot}deg)`, opacity: 0 },
      ], { duration: 1700 + Math.random() * 900, easing: 'cubic-bezier(.15,.7,.35,1)', fill: 'forwards' });
    }
  }

  function showCard() {
    if (!el || phase === 'card') return;
    if (phase === 'stage' && !el.classList.contains('promoted')) { // 건너뛰기: 끝 모습으로 바로
      timers.forEach(clearTimeout); timers = [];
      el.querySelectorAll('.promo-track .pt-sq').forEach((c) => c.classList.add('passed'));
      const piece = el.querySelector('.promo-piece');
      piece.getAnimations().forEach((a) => a.cancel()); // 앞 칸에 멈춘 움직임(fill)이 끝 칸 자리를 덮지 않게
      piece.style.transform = 'translateX(700%)';
      promote();
    } else { timers.forEach(clearTimeout); timers = []; }
    phase = 'card';
    el.classList.add('carded');
    const card = el.querySelector('.promo-card');
    card.hidden = false;
    const c = card.querySelector('.promo-close');
    if (c) c.focus({ preventScroll: true });
  }

  function close() {
    if (!el) return;
    timers.forEach(clearTimeout); timers = [];
    const gone = el;
    el = null; phase = '';
    document.body.classList.remove('promo-open');
    gone.classList.remove('in');
    gone.classList.add('out');
    setTimeout(() => gone.remove(), reduced() ? 0 : 220);
    const f = returnFocus; returnFocus = null;
    if (f && f.isConnected && f.focus) { try { f.focus({ preventScroll: true }); } catch (e) { /* 무시 */ } }
  }

  // '뒤로'·Esc: 움직이는 중이면 카드로, 카드면 닫기
  function back() {
    if (!el) return false;
    if (phase === 'stage') showCard(); else close();
    return true;
  }

  const api = { active: () => !!(pending || el), back, close, isOpen: () => !!el };
  window.Promo = api;
  App.promo = api;
})();
