/* 스터디 프로모션 화면 로직 */
(function () {
  'use strict';

  let storage = null;
  try { storage = window.localStorage; storage.getItem('x'); } catch (e) { storage = null; }
  // 하루 공부 기록은 24시간까지 (v4.6.4): 넘친 날은 저장하기 전에 손으로 적은 기록부터 줄이고(stats.js fitDays), 뺀 시간을 한 번 알린다
  let dayCut = 0;
  function noteDayCut(min) {
    dayCut += min;
    clearTimeout(noteDayCut._t);
    // 시작 화면과 방금 띄운 '기록했어요' 알림이 지나간 뒤에
    noteDayCut._t = setTimeout(() => { const m = dayCut; dayCut = 0; if (m > 0) toast(`하루 공부 기록은 24시간까지예요. 넘은 ${Stats.formatMinutes(m)}을 뺐어요`); }, 2600);
  }
  const store = StoreLib.createStore(storage, { fix: (st) => { const r = Stats.fitDays(st); if (r.cut > 0) noteDayCut(r.cut); const cut = window.LecPlan ? LecPlan.prune(st) : false; return r.cut > 0 || cut; } });
  // 하루 시작 시각(설정)을 날짜 계산에 알려 준다. 기록이 바뀔 때마다(가져오기·계정 동기화 포함) 다른 화면이 그려지기 전에 맞춘다
  const applyDayStart = () => Stats.setDayStart(store.get().settings.dayStartHour);
  applyDayStart();
  store.subscribe(applyDayStart);
  const Features = window.Features || null; // 기능 켜기·끄기와 탭·홈 화면 순서 (js/features.js)
  if (Features) Features.init(store);
  const featOn = (id) => !Features || Features.on(id);
  const uid = StoreLib.uid;
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  const now = () => Date.now();
  // 선 아이콘 (index.html 맨 위 아이콘 묶음의 기호를 가져다 쓴다)
  const ic = (name, cls) => `<svg class="ic${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const todayKey = () => Stats.dayKey(now());
  const dayNow = () => now() - Stats.dayOffset(); // 오늘이 며칠·몇 월인지 볼 때 쓰는 시각 (하루 시작 시각 전의 새벽은 전날)

  // opts.action / opts.onAction: 알림 옆에 '되돌리기' 같은 버튼 (5초 동안)
  function toast(msg, opts) {
    const t = $('#toast');
    // ♛·♟ 글자는 앱의 퀸·폰 그림으로 바꿔 보인다 (4.9: 글꼴마다 이모지 모양이 달라서)
    if (/[♛♟]/.test(msg)) { try { t.innerHTML = `<span class="toast-msg">${chessHtml(esc(msg))}</span>`; } catch (e) { t.textContent = msg; } } else t.textContent = msg;
    const act = !!(opts && opts.action && opts.onAction);
    if (act) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'toast-act';
      b.textContent = opts.action;
      b.addEventListener('click', () => { clearTimeout(toast._t); t.classList.remove('show'); opts.onAction(); });
      t.appendChild(b);
    }
    t.classList.toggle('has-act', act);
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), act ? 5000 : 2200);
  }

  function subjectById(id) {
    return store.get().subjects.find((s) => s.id === id);
  }

  function subjectOptions(selected, includeNone) {
    const opts = store.get().subjects.map((s) => `<option value="${esc(s.id)}" data-color="${esc(s.color || '')}"${s.id === selected ? ' selected' : ''}>${esc(s.name)}</option>`);
    if (includeNone) opts.unshift(`<option value=""${!selected ? ' selected' : ''}>과목 없음</option>`);
    return opts.join('');
  }

  // 브라우저 confirm 대신 쓰는 확인 창 (임베드 환경에서도 동작)
  // opts.ok / opts.cancel: 버튼에 적을 말 (무엇을 하는 버튼인지 그대로 적는다)
  // opts.danger: 지우는 일처럼 되돌리기 어려운 동작 → 빨간 버튼, 처음 초점은 '취소'에 (Enter로 실수하지 않게)
  // opts.alt: 세 번째 선택지. 누르면 'alt'를 돌려준다
  // opts.mustChoose: Esc·뒤로 가기로 닫히지 않고 버튼을 골라야 한다
  // opts.extra: 글과 단추 사이에 넣을 요소 (잠금 확인 창의 과목 고르기처럼 창 안에서 고르는 칸). 창이 닫히면 빼낸다
  function ask(message, opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const dlg = $('#ask');
      const ok = $('#ask-ok'), cancel = $('#ask-cancel'), alt = $('#ask-alt'), extra = $('#ask-extra');
      $('#ask-msg').textContent = message;
      extra.replaceChildren();
      if (opts.extra) extra.append(opts.extra);
      extra.hidden = !opts.extra;
      ok.textContent = opts.ok || '확인';
      ok.classList.toggle('danger-fill', !!opts.danger);
      ok.classList.toggle('primary', !opts.danger);
      cancel.textContent = opts.cancel || '취소';
      alt.hidden = !opts.alt;
      alt.textContent = opts.alt || '';
      dlg.classList.toggle('three', !!opts.alt);
      dlg.dataset.mustChoose = opts.mustChoose ? '1' : '';
      dlg.hidden = false;
      (opts.danger ? cancel : ok).focus();
      const done = (v) => { dlg.hidden = true; ok.onclick = cancel.onclick = alt.onclick = dlg.onkeydown = null; extra.replaceChildren(); extra.hidden = true; resolve(v); };
      ok.onclick = () => done(true);
      cancel.onclick = () => done(false);
      alt.onclick = () => done('alt');
      dlg.onkeydown = (ev) => { if (ev.key === 'Escape' && !opts.mustChoose) done(false); };
    });
  }

  // 여러 선택지 중 하나를 고르는 창 (폰: 아래에서 올라오는 시트, 넓은 화면: 가운데 창). 고른 값을 돌려주고, 그냥 닫으면 undefined
  // options: [{ value, label, hint, color }] — color를 주면 과목 색 점을 그린다 (''이면 빈 점)
  //  { head: '할 일' }은 고르는 칸이 아니라 묶음 제목 (할 일과 범위를 나눠 보여 줄 때)
  function choose(title, options, opts) {
    opts = opts || {};
    const body = (opts.note ? `<p class="ch-note muted small">${esc(opts.note)}</p>` : '') +
      '<div class="ui-opts ch-opts">' + options.map((o, i) => o.head ? `<p class="ui-group ch-head">${esc(o.head)}${o.sub ? ` <small>${esc(o.sub)}</small>` : ''}</p>` :
        `<button type="button" class="ui-opt ch-opt${o.last ? ' ch-last' : ''}" data-ch="${i}">` +
        (o.color !== undefined ? `<i class="sel-dot${o.color ? '' : ' none'}"${o.color ? ` style="background:${esc(o.color)}"` : ''}></i>` : '') +
        `<span><b>${esc(o.label)}</b>${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</span></button>`).join('') + '</div>';
    return window.UI.openSheet({
      title, body, cls: 'ui-choose' + (opts.cls ? ' ' + opts.cls : ''), focusSel: '.ch-opt',
      onClick: (e, close) => { const b = e.target.closest('[data-ch]'); if (b) close(options[+b.dataset.ch].value); },
      onKey: (e, box) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const list = [...box.querySelectorAll('.ch-opt')];
        const n = list[Math.max(0, Math.min(list.length - 1, list.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (n) n.focus();
      },
    });
  }

  /* ---------- 라우팅 ---------- */
  const VIEWS = ['home', 'board', 'plan', 'timer', 'review', 'stats', 'group', 'timetable', 'account', 'about', 'layout', 'season', 'match', 'school', 'clock', 'routine'];
  let currentView = 'home';

  function go(view) {
    if (!VIEWS.includes(view)) view = 'home';
    // 꺼 둔 탭의 화면: 열지 않고 알려 준다 ('켜기'를 누르면 켜고 연다)
    if (Features && !Features.viewOn(view)) {
      const f = Features.item(view), want = view;
      toast(`${f.name}${Stats.josa(f.name, '은/는')} 꺼 둔 기능이에요`, { action: '켜기', onAction: () => { Features.set(want, true); go(want); } });
      if (document.querySelector('.view.active') && Features.viewOn(currentView)) {
        if (location.hash !== '#' + currentView) { try { history.replaceState(history.state, '', '#' + currentView); } catch (e) { /* 무시 */ } }
        return;
      }
      view = 'home';
    }
    const prev = currentView;
    if (view !== 'review' && window.Voice) window.Voice.stop(true); // 다른 탭으로 가면 말로 복습은 조용히 끝낸다
    if (view !== 'review' && window.Folders) window.Folders.stopSelect(); // 덱 정리도 끝낸다
    currentView = view;
    const navView = view === 'layout' ? 'account' : ['season', 'match', 'school', 'clock', 'routine'].includes(view) ? 'home' : view; // 기능과 탭 편집은 계정·설정 안, 겨울 시즌은 홈 안의 화면
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
    $$('.tab, .top-icon[data-view]').forEach((t) => {
      const on = t.dataset.view === navView;
      t.classList.toggle('active', on);
      if (t.classList.contains('tab')) t.setAttribute('aria-selected', String(on));
      else if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
    document.body.classList.toggle('board-mode', view === 'board');
    // 범위 탭은 늘 목록부터 연다. 화이트보드(전체 화면)는 '보드'를 눌렀을 때만 (js/board.js)
    if (view !== 'board') document.body.classList.remove('board-full');
    else if (prev !== 'board' && window.Board) window.Board.setMode('list');
    if (location.hash !== '#' + view) { try { history.replaceState(history.state, '', '#' + view); } catch (e) { /* 방문 기록을 못 쓰는 환경 */ } }
    if (prev === 'about' && view !== 'about') stopAboutTrack();
    render();
    window.scrollTo(0, 0);
  }

  document.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-view]');
    if (tab) { if (tab.tagName === 'A') e.preventDefault(); return go(tab.dataset.view); }
    const link = e.target.closest('[data-go]');
    if (link) { e.preventDefault(); go(link.dataset.go); }
  });
  // 링크로 카드 가져오기(#cards&…, js/cardlink.js): 링크를 맡겨 두고 주소를 #review로 바꾼다. 앱이 열려 있을 때 링크를 눌러도 같게
  const takeCardLink = () => !!(window.CardLink && window.CardLink.take(location.hash));
  // 복습을 꺼 두었으면 화면은 그대로 두고, 켤지는 카드 링크 창이 묻는다 (js/cardlink.js)
  const cardView = () => (featOn('review') ? 'review' : currentView);
  // 그룹 초대 링크(…/#join=코드): 코드를 맡겨 두고 주소를 #group으로 바꾼다. 들어갈지는 그룹 화면이 묻는다 (js/group.js)
  function takeJoinLink() {
    const m = /^#(?:group&)?join=([0-9A-Za-z-]{4,12})$/.exec(location.hash);
    if (!m) return false;
    try { localStorage.setItem('studypromotion.groupJoin', m[1].toUpperCase().replace(/-/g, '')); } catch (e) { /* 저장이 막힌 환경 */ }
    try { history.replaceState(history.state, '', location.pathname + location.search + '#group'); } catch (e) { /* 무시 */ }
    return true;
  }
  // 한 수 대국 초대 링크(…/#chess=코드): 코드를 맡겨 두고 대국 화면으로 (js/match.js)
  function takeChessLink() {
    const m = /^#chess=([0-9A-Za-z-]{4,12})$/.exec(location.hash);
    if (!m) return false;
    try { localStorage.setItem('studypromotion.matchJoin', m[1].toUpperCase().replace(/-/g, '')); } catch (e) { /* 저장이 막힌 환경 */ }
    try { history.replaceState(history.state, '', location.pathname + location.search + '#match'); } catch (e) { /* 무시 */ }
    return true;
  }
  window.addEventListener('hashchange', () => go(takeCardLink() ? cardView() : takeJoinLink() ? 'group' : takeChessLink() ? 'match' : location.hash.slice(1)));

  /* ---------- 휴대폰 '뒤로' 버튼 ----------
     열린 창이 있으면 그 창만 닫고, 없으면 홈으로 가고, 홈에서는 앱을 나간다(설치한 앱은 한 번 더 눌러야 닫힘).
     방문 기록 맨 아래에 '바닥' 칸을 하나 깔고 그 위에 지금 화면을 올려 둔다. '뒤로'를 누르면 바닥으로 내려오므로, 그때 할 일을 정하고 다시 올라온다.
     화면을 옮길 때는 지금처럼 맨 위 칸의 주소만 바꾸므로 방문 기록이 쌓이지 않는다. */
  // 맨 위에 열려 있는 창(확인 창·선택 시트·메뉴·입력 창·열어 둔 덱)을 하나 닫는다. 닫을 게 있었으면 true
  function closeTopOverlay() {
    if (window.Ad && window.Ad.back()) return true; // 광고 (js/ad.js)
    if (window.Story && window.Story.back()) return true; // 업데이트 이야기(화면 전체, js/story.js)
    if (window.Promo && window.Promo.back()) return true; // 시험범위 프로모션 장면 (js/promo.js)
    if (window.Recap && window.Recap.back()) return true; // 하루·연말 리캡 (js/recap.js)
    if (window.OT && window.OT.back()) return true; // 방학 준비 카드·홈 짚어 주기 (js/ot.js)
    const askDlg = $('#ask');
    if (!askDlg.hidden) { if (!askDlg.dataset.mustChoose) $('#ask-cancel').click(); return true; }
    if (window.Bounce && window.Bounce.back()) return true; // 이스터에그 게임 (사진 자르기 → 게임 순서로 닫힘)
    if (document.querySelector('.ui-back:not(.out)') && window.UI) { window.UI.closeSheet(); return true; }
    const menu = $('#pop-menu');
    if (menu && !menu.hidden) { menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true; } // 메뉴는 Esc로 닫히게 돼 있다
    const dlg = $$('.ask-backdrop:not([hidden])').pop();
    if (dlg) {
      const btn = dlg.querySelector('[id$="-cancel"], [id$="-close"]');
      if (btn) btn.click(); else dlg.hidden = true;
      return true;
    }
    if (currentView === 'review' && window.Voice && window.Voice.active()) { window.Voice.stop(); return true; } // 말로 복습 → 결과(또는 덱 화면)
    if (currentView === 'review' && studyFolder && !$('#study').hidden) { leaveStudy(); return true; } // 폴더째 복습 → 덱 목록
    if (currentView === 'review' && openDeckId) { $('#deck-back').click(); return true; }
    if (currentView === 'review' && window.Folders && window.Folders.back()) return true; // 덱 정리 중이면 끝내기
    if (currentView === 'board' && window.Board && window.Board.full) { window.Board.setMode('list'); return true; } // 전체 화면 화이트보드 → 목록으로
    return false;
  }
  const isInstalled = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } };
  const pushTop = () => { try { history.pushState({ sp: 'top' }, '', '#' + currentView); } catch (e) { /* 무시 */ } };
  let exitTimer = null;
  function onBack() {
    if (closeTopOverlay()) return pushTop();
    if (currentView !== 'home') { pushTop(); return go(currentView === 'layout' ? 'account' : 'home'); } // 겨울 시즌 화면도 홈으로
    if (!isInstalled()) {
      // 브라우저 탭: 평소처럼 이전 페이지로. 돌아갈 곳이 없어 그대로 남았으면 다시 칸을 올려 둔다
      try { history.back(); } catch (e) { /* 무시 */ }
      exitTimer = setTimeout(() => { if (history.state && history.state.sp === 'base') pushTop(); }, 400);
      return;
    }
    toast('한 번 더 누르면 앱이 닫혀요');
    exitTimer = setTimeout(pushTop, 2000);
  }
  window.addEventListener('popstate', (e) => {
    if (window.Lock && window.Lock.state) return; // 잠금 중에는 잠금 화면이 '뒤로'를 막는다
    clearTimeout(exitTimer);
    const st = e.state;
    if (st && st.sp === 'base') return onBack();
    // 잠금이 끝난 뒤 남은 칸에서 내려온 경우: 바닥까지 마저 내려가 '뒤로' 한 번으로 처리한다
    if (st && st.sp === 'top') { try { history.back(); } catch (err) { /* 무시 */ } }
  });
  function initHistory() {
    try {
      if (history.state && (history.state.sp === 'top' || history.state.lock)) return; // 새로 고침: 이미 깔려 있음
      history.replaceState({ sp: 'base' }, '', location.href);
      history.pushState({ sp: 'top' }, '', location.href);
    } catch (e) { /* 방문 기록을 못 쓰는 환경(파일로 열기 등)에서는 예전처럼 동작 */ }
  }

  // 끝낸 할 일·범위로 넣은 공부 시간을 다시 뺀다 (알림의 '시간 빼기'). 끝낸 표시는 그대로 둔다
  function dropCredit(ids) {
    let min = 0;
    store.update((st) => { st.sessions = st.sessions.filter((x) => { const hit = ids.includes(x.id); if (hit) min += x.minutes; return !hit; }); });
    if (min) toast(`공부 시간에서 ${Stats.formatMinutes(min)}을 뺐어요`);
  }

  // 할 일 끝냄 표시를 바꾼다 (플래너·홈의 체크, 다른 화면에서도 이것을 부른다: App.setTaskDone).
  // 예상 시간을 적어 둔 할 일은 끝내면 그 시간을 오늘 공부 기록에 넣고, 끝냄을 풀면 오늘 넣은 것을 뺀다 (stats.js creditTask).
  // 범위와 이은 할 일이면 범위도 같이 체크하거나 풀고, 공부 시간은 한 번만 넣는다 (plan.js setDone).
  // opts.quiet: 알림 없이. 반환 { added: 넣은 분, removed: 뺀 분 } (할 일이 없으면 null)
  function setTaskDone(id, done, opts) {
    done = !!done;
    const t0 = store.get().tasks.find((x) => x.id === id);
    if (!t0) return null;
    const linked = !!(t0.topicId && store.get().topics.some((n) => n.id === t0.topicId));
    let got = null;
    // 범위 체크도 바뀌면 범위 탭의 되돌리기로도 되돌릴 수 있게
    store.update((st) => { got = Plan.setDone(st, id, done, now(), uid); }, { undoable: linked && !!t0.done !== done });
    if (!got) return null;
    if (got.changed && !(opts && opts.quiet)) {
      let pawn = '';
      if (got.topic && done) {
        const st = store.get();
        const n = st.topics.find((x) => x.id === got.topic);
        const ep = n ? Scope.examProgress(st.topics, n.examId) : null;
        const ex = n ? st.exams.find((x) => x.id === n.examId) : null;
        pawn = ep && ep.total && ep.done === ep.total ? ` · 프로모션! ${ex ? ex.name + ' ' : ''}범위 끝 ♛` : ' · 범위도 체크 ♟';
      }
      if (done && got.added) toast(`잘했어요! 할 일 완료${pawn} · 공부 시간 +${Stats.formatMinutes(got.added)}`, { action: '시간 빼기', onAction: () => dropCredit(got.ids) });
      else if (done) toast(`잘했어요! 할 일 하나 완료${pawn}`);
      else if (got.removed) toast(`완료를 풀어서 공부 시간에서 ${Stats.formatMinutes(got.removed)}을 뺐어요`);
      else if (got.topic) toast('완료를 풀고 범위 체크도 풀었어요');
    }
    return { added: got.added, removed: got.removed };
  }
  // 플래너 진행 칸(v3.10): mark 'o' 끝냄 / 't' 세모(덜 끝냄) / '' 아직. ○는 setTaskDone과 같다.
  // △는 아직 안 끝난 일로 쳐서 공부 시간을 넣지 않는다 (끝냄을 풀면 오늘 넣은 시간은 뺀다)
  function setTaskMark(id, mark, opts) {
    if (mark === 'o') return setTaskDone(id, true, opts);
    const t0 = store.get().tasks.find((x) => x.id === id);
    if (!t0) return null;
    const linked = !!(t0.topicId && store.get().topics.some((n) => n.id === t0.topicId));
    let got = null;
    store.update((st) => { got = Plan.setMark(st, id, mark, now(), uid); }, { undoable: linked && !!t0.done });
    if (!got) return null;
    if (got.changed && !(opts && opts.quiet)) {
      if (mark === 't') toast(got.removed ? `세모(덜 끝냄)로 바꾸고 공부 시간에서 ${Stats.formatMinutes(got.removed)}을 뺐어요` : got.topic ? '세모(덜 끝냄)로 바꾸고 범위 체크도 풀었어요' : '세모(덜 끝냄)로 표시했어요');
      else if (got.removed) toast(`완료를 풀어서 공부 시간에서 ${Stats.formatMinutes(got.removed)}을 뺐어요`);
      else if (got.topic) toast('완료를 풀고 범위 체크도 풀었어요');
    }
    return { added: got.added, removed: got.removed };
  }

  /* ---------- 과목 (스터디 플래너 맨 아래 '과목 관리') ----------
     할 일 목록·추가 창·주간 보기는 스터디 플래너(js/planner.js, 계산은 js/plan.js)가 그린다. */
  $('#subject-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#s-name').value.trim();
    if (!name) return;
    store.update((st) => st.subjects.push({ id: uid(), name, color: $('#s-color').value }));
    $('#s-name').value = '';
  });

  $('#subject-list').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-del-subject]');
    if (!b) return;
    const id = b.dataset.delSubject;
    const s = subjectById(id);
    if (!(await ask(`'${s.name}' 과목을 삭제할까요? 할 일과 기록은 '과목 없음'으로 남습니다.`, { ok: '삭제', danger: true }))) return;
    store.update((st) => {
      st.subjects = st.subjects.filter((x) => x.id !== id);
      st.tasks.forEach((t) => { if (t.subjectId === id) t.subjectId = null; });
      // 일정은 과목 이름을 일정 이름으로 남긴다
      (st.events || []).forEach((ev) => { if (ev.subjectId === id) { if (!ev.title) ev.title = s.name; ev.subjectId = null; } });
      if (window.RoutineCore) window.RoutineCore.dropSubject(st.settings, id, s.name); // 방학 일과표의 칸도 같게
    });
  });

  function renderPlan() {
    $('#subject-list').innerHTML = store.get().subjects.map((s) =>
      `<span class="subject-pill"><i class="dot" style="background:${esc(s.color)}"></i>${esc(s.name)}<button class="icon-btn" data-del-subject="${esc(s.id)}" aria-label="${esc(s.name)} 삭제">${ic('x')}</button></span>`
    ).join('') || '<span class="muted">과목이 없어요.</span>';
    if (window.Planner) window.Planner.render();
  }

  /* ---------- 홈 ---------- */
  function activeDays() {
    const st = store.get();
    const keys = st.sessions.map((s) => Stats.dayKey(s.endedAt));
    st.reviewLog.forEach((r) => keys.push(Stats.dayKey(r.at)));
    return keys;
  }

  function dueCards() {
    return window.Folders.dueCards(store.get(), now(), SRS.isDue); // 끝낸 덱의 카드는 뺀다
  }

  // 체스 말 그림 (글꼴마다 체스 기호 모양이 달라서 직접 그린다). 폰의 .scarf는 겨울 꾸밈 목도리 (5.0, html.winter일 때만 보임)
  const PAWN_SVG = '<svg class="pt-piece" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="5.2" r="3"/><path d="M7.6 8.6h4.8l-.6 1.3c1.4 1.6 2.4 3.6 2.6 6H5.6c.2-2.4 1.2-4.4 2.6-6z"/><rect x="4.2" y="15.6" width="11.6" height="2.8" rx="1"/><path class="scarf" d="M6.7 8.1h6.6a.7.7 0 0 1 .7.7v.9a.7.7 0 0 1-.7.7H6.7a.7.7 0 0 1-.7-.7v-.9a.7.7 0 0 1 .7-.7zM11.3 10.2l2.1 3.3-1.4.6-1.7-3.7z"/></svg>';
  const QUEEN_SVG = '<svg class="pt-piece queen" viewBox="0 0 20 20" aria-hidden="true"><path d="M3.4 14.8 2.6 6.4l4.2 4L10 3.6l3.2 6.8 4.2-4-.8 8.4z"/><circle cx="2.6" cy="5.6" r="1.4"/><circle cx="10" cy="2.8" r="1.4"/><circle cx="17.4" cy="5.6" r="1.4"/><rect x="3.2" y="15.4" width="13.6" height="3" rx="1"/></svg>';

  // 글 속 ♛·♟을 앱의 퀸·폰 그림으로 (HTML 문자열에 쓴다. 글자색을 따라감)
  const CHESS_IC = { '♛': QUEEN_SVG.replace('class="pt-piece queen"', 'class="chess-ic"'), '♟': PAWN_SVG.replace('class="pt-piece"', 'class="chess-ic"') };
  function chessHtml(html) { return String(html).replace(/[♛♟]/g, (c) => CHESS_IC[c]); }

  // 체스 진행 표시: 8칸 위를 폰이 전진, 100%면 퀸
  function pawnTrack(pct) {
    const r = Scope.pawnRank(pct);
    let html = '';
    for (let i = 0; i < 8; i++) {
      const piece = i === r.square ? (r.promoted ? QUEEN_SVG : PAWN_SVG) : '';
      html += `<span class="pt-sq${i % 2 ? ' dark' : ''}${i < r.square || r.promoted ? ' passed' : ''}">${piece}</span>`;
    }
    return html;
  }

  // 시험 '오늘 한 양'은 오늘 실제로 공부한 시간(홈 '오늘 공부')까지만 센다.
  // 범위를 체크만 하고 공부 기록이 0분인데 '오늘 몫 완료'가 뜨지 않게.
  //  pace.studied/checked: 마지막으로 그릴 때 쓴 공부 시간과 가장 많이 체크한 양 (공부 시간이 바뀌면 다시 그릴지 정한다)
  const pace = { studied: null, checked: 0 };
  function todayStudyMin() {
    return Math.min(Stats.DAY_MAX, Stats.minutesOn(store.get().sessions, now()) + (window.Stopwatch ? window.Stopwatch.todayMinutes() : 0));
  }
  // 여러 날에 나눠 보는 시험은 안 본 과목마다 자기 시험 날까지 나눠 더한다 (scope.js timePlanOf)
  function homePlan(ex, t) {
    pace.studied = todayStudyMin();
    const plan = Scope.timePlanOf(store.get().topics, ex, t, pace.studied);
    if (plan) pace.checked = Math.max(pace.checked, plan.todayChecked);
    return plan;
  }
  // 'M/D (요일)'
  function shortDate(k) { const d = new Date(k + 'T12:00'); return `${d.getMonth() + 1}/${d.getDate()} (${'일월화수목금토'[d.getDay()]})`; }
  // 홈 시험 준비 한 줄 아래 진행 글
  function examPctText(ex, p, t) {
    const plan = homePlan(ex, t);
    if (plan) return `${p.pct}% · 남은 ${Stats.formatMinutes(plan.left)}` + (plan.finished ? '' : plan.days > 0 ? ` · 오늘 ${plan.todayLeft ? Stats.formatMinutes(plan.todayLeft) + ' 더' : '몫 완료 ✓'}` : '') + (plan.behind && !plan.finished ? ` · <span class="overdue">밀림 ${Stats.formatMinutes(plan.behind)}</span>` : '');
    const pc = Scope.paceOf(store.get().topics, ex, t);
    return `${p.done}/${p.total} · ${p.pct}%` + (pc && pc.days > 0 ? ` · 하루 ${pc.perDay}개` : '');
  }

  function renderHomeExams() {
    const st = store.get();
    const t = now();
    pace.checked = 0;
    // 다가오는 시험(가까운 순) → 날짜 없는 시험 → 끝난 시험(최근 순)
    const tk = todayKey();
    const past = (e) => !!e.date && e.date < tk;
    const exams = st.exams.filter((e) => !e.vac).sort((a, b) => { // 방학 목표(vac)는 홈 '겨울방학' 칸에서 (js/season.js)
      if (past(a) !== past(b)) return past(a) ? 1 : -1;
      if (past(a)) return a.date < b.date ? 1 : -1;
      return (a.date || '9999') < (b.date || '9999') ? -1 : 1;
    });
    $('#h-exams').innerHTML = exams.length ? exams.map((ex) => {
      const p = Scope.progressOf(st.topics, ex, t);
      const dd = Scope.examLabel(ex, st.topics, t);
      if (ex.multi && !past(ex)) return multiExamRow(ex, p, dd, t, tk);
      return `<a class="exam-row${past(ex) ? ' past' : ''}" href="#board" data-open-exam="${esc(ex.id)}">
        <span class="exam-name">${esc(ex.name)}</span>${dd ? `<span class="badge${past(ex) ? ' zero' : ''}">${past(ex) ? '끝남 · ' + dd : dd}</span>` : ''}
        <span class="pawn-track" aria-label="진행률 ${p.pct}%">${pawnTrack(p.pct)}</span>
        <span class="exam-pct">${examPctText(ex, p, t)}</span></a>`;
    }).join('') : '<p class="muted" style="margin:0">시험 이름과 과목을 정하고, 과목마다 공부할 내용을 적어 하나씩 체크해 보세요. <a href="#board" data-go="board">시험 범위 만들기</a></p>';
  }

  // 여러 날에 나눠 보는 시험 (4.8): 다음 일차 D-day, 진행률은 안 본 과목만, 아래에 일차 목록 (본 날은 흐리게, 다음 날은 강조)
  function multiExamRow(ex, p, dd, t, tk) {
    const st = store.get();
    const s = Scope.examState(ex, st.topics, tk);
    const closed = s.closed && s.open.size ? `남은 ${s.open.size}과목 ` : '';
    const rows = s.days.map((d) => {
      const done = d.date <= tk;
      const cls = done ? 'past' : s.next && d.date === s.next.date ? 'next' : '';
      const badge = done ? (d.date === tk ? '오늘 · 끝' : '끝') : Scope.ddayLabel(d.date, t);
      return `<li class="${cls}"><b class="xd-n">${d.n}일차</b><span class="xd-d">${shortDate(d.date)}</span>` +
        `<span class="xd-s">${d.cards.map((c) => `<span style="--c:${esc(c.color || '#8f8f8f')}">${esc(c.title)}</span>`).join('')}</span>` +
        `<span class="badge${done ? ' zero' : ''}">${badge}</span></li>`;
    }).join('');
    return `<a class="exam-row xd-row" href="#board" data-open-exam="${esc(ex.id)}">
        <span class="exam-name">${esc(ex.name)}</span>${dd ? `<span class="badge">${dd}</span>` : ''}
        <span class="pawn-track" aria-label="${closed ? '남은 과목 ' : ''}진행률 ${p.pct}%">${pawnTrack(p.pct)}</span>
        <span class="exam-pct">${closed}${examPctText(ex, p, t)}</span>
        ${rows ? `<ul class="xd-sched" aria-label="시험 일정">${rows}</ul>` : ''}</a>`;
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-open-exam]');
    if (!a) return;
    e.preventDefault();
    store.update((st) => { st.activeExamId = a.dataset.openExam; }, { silent: true });
    go('board');
  });

  // 그날의 하루 목표 (분): 겨울방학 모드면 방학 목표·등교일 목표, 아니면 평소 하루 목표 (js/winter.js)
  function goalOf(settings, key) { return window.Winter ? window.Winter.goalFor(settings, key) : +settings.dailyGoalMin || 0; }
  function goalName(settings, key) {
    const W = window.Winter, vac = W ? W.vacOf(settings) : null;
    return W && W.isSchoolDay(vac, key) ? '등교일 목표' : W && W.inVac(vac, key) ? '오늘 목표' : '목표'; // 방학 중엔 '오늘 목표'('겨울방학 목표' 목록과 헷갈리지 않게, 5.0 화면 비평)
  }
  // 홈 ‘오늘 공부’: 기록된 시간 + 지금 재고 있는 스톱워치 시간 (스톱워치가 1분마다 다시 부른다)
  function renderHomeToday() {
    const st = store.get();
    const live = window.Stopwatch ? window.Stopwatch.todayMinutes() : 0;
    const mins = Math.min(Stats.DAY_MAX, Stats.minutesOn(st.sessions, now()) + live);
    const goal = goalOf(st.settings, todayKey());
    const pct = goal ? Math.min(100, Math.round((mins / goal) * 100)) : 0;
    $('#h-today').textContent = Stats.formatMinutes(mins);
    $('#h-goalbar').style.width = pct + '%';
    $('#h-goal').textContent = goal ? `${goalName(st.settings, todayKey())} ${Stats.formatMinutes(goal)} 중 ${pct}%` : '오늘은 목표 없음';
    const mg = Stats.monthGoal(st.settings.monthlyGoalMin || 0, Stats.lastNMonths(st.sessions, now(), 1)[0].minutes + live, now(), mins);
    $('#h-month-pace').hidden = !mg;
    if (mg) $('#h-month-pace').textContent = mg.done ? '이번 달 목표 달성 🎉' : mg.todayLeft ? `월 목표 페이스: 오늘 ${Stats.formatMinutes(mg.todayLeft)} 더` : '월 목표 페이스: 오늘 몫 완료 ✓';
    // 공부 시간이 바뀌어 시험 '오늘 한 양'이 달라질 때만 시험 줄도 다시 (스톱워치가 1분마다 부른다)
    if (pace.studied !== null && pace.studied !== mins && pace.checked > Math.min(pace.studied, mins)) { renderHomeExams(); renderHomeNext(); }
    if (window.RecapDay) window.RecapDay.renderHome(); // '오늘 공부 마치기' 단추·'어제의 리캡' 띠 (js/recapday.js, 스톱워치를 켜고 끌 때도)
  }

  function renderHome() {
    renderHomeToday();
    $('#h-due').textContent = dueCards().length;
    const sk = Stats.streak(activeDays(), now());
    $('#h-streak').textContent = sk + '일';
    const h = new Date().getHours();
    $('#home-greeting').textContent = h < 5 ? '늦은 시간까지 수고 많아요' : h < 12 ? '좋은 아침이에요' : h < 18 ? '오늘도 한 걸음씩' : '오늘 하루 마무리해 볼까요';
    touchPlans();
    renderHomeExams();
    renderHomeNext();
    renderWelcome();
    if (window.Planner) window.Planner.renderHome(); // '오늘 할 일' 칸과 요약 카드: 스터디 플래너의 오늘 칸 (js/planner.js)
    if (window.Group) window.Group.renderHome(); // '우리 그룹' 칸 (js/group.js)
    if (window.Season) window.Season.renderHome(); // '겨울방학'·'겨울 시즌' 칸 (js/season.js)
    if (window.Play) window.Play.renderHome(); // '겨울 활동' 칸 (js/play.js)
    if (window.OT) window.OT.renderHome(); // '방학 준비하기' 띠 (js/ot.js)
    if (window.RecapYear) window.RecapYear.renderHome(); // 12월 31일 ~ 1월 31일 '나의 기보' 연말 리캡 칸 (js/recapyear.js)
  }

  // 시험마다 오늘 아침 남은 양을 기록해 둔다 (그래야 오늘 한 양·오늘 남은 양이 맞다)
  function touchPlans() {
    const st = store.get();
    const t = now();
    const changes = [];
    for (const ex of st.exams) {
      const copy = Object.assign({}, ex);
      if (Scope.touchExam(copy, st.topics, t)) changes.push(copy);
    }
    if (changes.length) {
      store.update((s) => changes.forEach((c) => { const e = s.exams.find((x) => x.id === c.id); if (e) { e.planStart = c.planStart; e.paceSnap = c.paceSnap; } }), { silent: true });
    }
  }

  // 오늘 할 범위: 가장 가까운 시험에서, 과목을 번갈아 오늘 할 양만큼
  function nextExam() {
    const st = store.get();
    const tk = todayKey();
    // 날짜가 지난 시험은 빼고, 날짜가 가까운 시험부터 (날짜 없는 시험은 그다음)
    // 여러 날에 나눠 보는 시험은 아직 안 본 과목만 보고, 다음에 볼 날짜로 줄 세운다
    const when = new Map();
    const left = st.exams.filter((e) => {
      if (e.date && e.date < tk) return false;
      if (e.multi) {
        const s = Scope.examState(e, st.topics, tk);
        if (!s.open.size) return false;
        if (s.next) when.set(e.id, s.next.date);
      }
      const p = Scope.progressOf(st.topics, e, now());
      return p.total && p.done < p.total;
    });
    const dateOf = (e) => when.get(e.id) || e.date;
    const upcoming = left.filter((e) => dateOf(e)).sort((a, b) => (dateOf(a) < dateOf(b) ? -1 : 1));
    return upcoming[0] || left.find((e) => e.id === st.activeExamId) || left[0] || null;
  }

  function topicPath(byId, n) {
    const names = [];
    let cur = n.parentId ? byId.get(n.parentId) : null;
    while (cur) { names.unshift(cur.title); cur = cur.parentId ? byId.get(cur.parentId) : null; }
    return names;
  }

  function renderHomeNext() {
    const st = store.get();
    const ex = nextExam();
    $('#h-next-panel').hidden = !ex;
    if (!ex) return;
    const t = now();
    const plan = homePlan(ex, t);
    const pc = plan ? null : Scope.paceOf(st.topics, ex, t);
    const quotaDone = plan && !plan.finished && plan.days > 0 && plan.todayLeft === 0;
    const quota = plan && !plan.finished && !quotaDone ? plan.todayLeft : 0;
    const max = quotaDone ? 2 : plan ? 6 : Math.max(2, Math.min(5, pc ? pc.perDay : 3));
    // 여러 날 시험: 안 본 과목을 시험 가까운 순서로, 과목마다 오늘 몫만큼 (몫을 다 한 날은 과목마다 한 개씩)
    const quotas = plan && plan.parts && quota ? Object.fromEntries(plan.parts.map((x) => [x.cardId, x.todayLeft])) : null;
    const items = ex.multi ? Scope.suggestOpen(st.topics, ex, t, { max, quotas }) : Scope.suggestToday(st.topics, ex.id, quota, max);
    const s = ex.multi ? Scope.examState(ex, st.topics, todayKey()) : null;
    const dd = Scope.examLabel(ex, st.topics, t);
    const head = s && s.next ? `${s.next.n}일차 ${s.next.cards.map((c) => c.title).join('·')}부터` : `${ex.name}${dd ? ' ' + dd : ''}`;
    $('#h-next-sub').textContent = head + (plan ? (plan.finished ? '' : plan.todayLeft ? ` · 오늘 ${Stats.formatMinutes(plan.todayLeft)} 더` : ' · 오늘 몫 완료 ✓') : pc && pc.days > 0 ? ` · 하루 ${pc.perDay}개씩` : '');
    if (!items.length) {
      $('#h-next').innerHTML = '';
      $('#h-next-foot').innerHTML = `과목마다 공부할 내용을 적으면, 여기에서 오늘 할 범위를 골라 드려요. <a href="#board" data-open-exam="${esc(ex.id)}">공부할 내용 적기</a>`;
      return;
    }
    const byId = new Map(st.topics.map((n) => [n.id, n]));
    const index = Scope.indexByParent(st.topics);
    $('#h-next').innerHTML = items.map((it) => {
      const n = byId.get(it.id);
      const card = byId.get(it.cardId);
      const path = topicPath(byId, n);
      const pct = Scope.itemPct(st.topics, n, index); // 인강 강좌의 강은 단계 칸으로 센 진행률
      return `<li class="next-item">
        <button class="bchk s-${pct > 0 ? 'some' : 'none'}" data-next-check="${esc(n.id)}" role="checkbox" aria-checked="${pct > 0 ? 'mixed' : 'false'}" aria-label="${esc(n.title)} 끝냄"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 10.5l3.8 3.8 7.4-8.2"/><path class="dash" d="M5.5 10h9"/></svg></button>
        <div class="next-body"><div class="next-title">${esc(n.title)}</div>
          <div class="next-meta"><i class="dot" style="background:${esc(card.color || '#888')}"></i>${esc(path.join(' · ') || card.title)}${s ? dayTag(ex, s, card.id, t) : ''}${it.left ? ` · ${pct > 0 ? `${pct}% · ` : ''}남은 ${Stats.formatMinutes(it.left)}` : ''}</div></div>
        <button class="icon-btn next-play" data-next-focus="${esc(n.id)}" data-feature="timer" aria-label="${esc(n.title)} 타이머 시작" title="이 범위로 타이머 시작">${ic('play')}</button>
      </li>`;
    }).join('');
    const unrecorded = plan && !plan.finished && plan.days > 0 ? plan.todayChecked - plan.todayDone : 0;
    $('#h-next-foot').innerHTML = quotaDone ? '오늘 몫을 다 했어요 🎉 더 하고 싶다면 위 범위를 이어서 해 보세요.'
      : unrecorded > 0 ? `오늘 체크한 범위 중 ${Stats.formatMinutes(unrecorded)}은 공부 기록이 없어서 오늘 한 양에 넣지 않았어요. 타이머나 스톱워치로 재거나 <button class="btn link inline" type="button" data-log-open>직접 기록</button>하면 들어가요.`
      : !plan ? `항목마다 ${ic('timer')} 걸리는 시간을 적으면, 오늘 할 양에 딱 맞춰 골라 드려요.`
      : plan.parts ? '과목마다 시험 날까지 남은 양을 나눠, 시험이 가까운 과목부터 골랐어요.'
      : '과목을 번갈아 가며, 오늘 할 양만큼 골랐어요.';
  }

  // 오늘 할 범위 줄의 '3일차 D-3' (여러 날 시험)
  function dayTag(ex, s, cardId, t) {
    const d = s.dayOf(cardId);
    return d ? ` · <b class="xd-tag">${esc(Scope.dayLabel(ex, d, t))}</b>` : '';
  }

  $('#h-next').addEventListener('click', (e) => {
    const chk = e.target.closest('[data-next-check]');
    if (chk) {
      const id = chk.dataset.nextCheck;
      const n = store.get().topics.find((x) => x.id === id);
      if (!n) return;
      // 인강 강좌의 강: 무엇을 했는지(단계 칸) 골라서 체크 (js/course.js)
      if (window.Course && Scope.courseOf(store.get().topics, id)) { window.Course.ask(id); return; }
      const prev = { done: n.done, pct: n.pct, doneAt: n.doneAt };
      let got = null; // 소요시간을 적어 둔 항목이면 그 시간을 공부 기록에 넣는다
      // 이 범위와 이은 플래너 할 일도 끝냄으로 (plan.js syncLinked)
      store.update((s) => { const before = Stats.doneTopicIds(s), links = Plan.linkState(s); Scope.setDone(s.topics, id, true); got = Stats.syncTopicCredits(s, before, now(), uid); Plan.syncLinked(s, links, now()); }, { undoable: true });
      const ep = Scope.examProgress(store.get().topics, n.examId);
      const ex = store.get().exams.find((x) => x.id === n.examId);
      const plus = got && got.added ? ` · 공부 시간 +${Stats.formatMinutes(got.added)}` : '';
      toast((ep.total && ep.done === ep.total ? `프로모션! ${ex ? ex.name + ' ' : ''}범위를 모두 끝냈어요 ♛` : `'${n.title}' 끝! 폰이 한 칸 전진 ♟`) + plus,
        { action: '되돌리기', onAction: () => store.update((s) => {
          const links = Plan.linkState(s);
          const x = s.topics.find((t) => t.id === id);
          if (x) Object.assign(x, prev);
          if (got && got.ids.length) s.sessions = s.sessions.filter((q) => !got.ids.includes(q.id));
          Plan.syncLinked(s, links, now());
        }) });
      return;
    }
    const play = e.target.closest('[data-next-focus]');
    if (play) {
      const st = store.get();
      const byId = new Map(st.topics.map((x) => [x.id, x]));
      const n = byId.get(play.dataset.nextFocus);
      if (!n) return;
      let card = n;
      while (card.parentId && byId.get(card.parentId)) card = byId.get(card.parentId);
      focusOn({ label: Scope.labelOf(st.topics, n.id, byId), subjectName: card.title, topicId: n.id });
    }
  });

  // 처음 쓰는 사람을 위한 안내
  const WELCOME_KEY = 'studypromotion.welcomeClosed';
  function renderWelcome() {
    const st = store.get();
    let closed = false;
    try { closed = !!localStorage.getItem(WELCOME_KEY); } catch (e) { /* 무시 */ }
    $('#h-welcome').hidden = closed || !!(st.exams.length || st.sessions.length || st.tasks.length || st.cards.length);
    renderSetup();
  }
  $('#welcome-close').addEventListener('click', () => {
    try { localStorage.setItem(WELCOME_KEY, '1'); } catch (e) { /* 무시 */ }
    $('#h-welcome').hidden = true;
  });

  // 처음 안내의 '미리 해 두면 좋아요': 앱 설치와 로그인. 이미 설치한 앱으로 열었으면 설치 줄을 숨기고, 로그인했으면 로그인 줄에 그렇다고 적는다
  let installEvent = null; // 브라우저가 준 설치 창(크롬·엣지·삼성 인터넷). 없으면(아이폰 등) 설치 방법을 보여 준다
  let installedNow = false; // 이 탭에서 방금 설치함 (탭은 그대로 브라우저라 isInstalled()는 아직 아니다)
  const devicePlatform = (() => {
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'; // 아이패드는 맥처럼 보인다
    return /Android/.test(ua) ? 'android' : 'desktop';
  })();
  const INSTALL_HOW = {
    ios: '공유 버튼 → ‘홈 화면에 추가’',
    android: '브라우저 메뉴 → ‘앱 설치’ 또는 ‘홈 화면에 추가’',
    desktop: '버튼을 누르면 설치 방법을 볼 수 있어요',
  };
  function renderSetup() {
    const installed = isInstalled() || installedNow;
    const user = window.Cloud && window.Cloud.user;
    $('#ws-install').hidden = installed;
    $('#ws-install-how').textContent = installEvent ? '버튼을 누르면 바로 설치돼요' : INSTALL_HOW[devicePlatform];
    $('#ws-login').classList.toggle('done', !!user);
    $('#ws-login-btn').hidden = !!user;
    $('#ws-login-how').hidden = !!user;
    $('#ws-login-text').textContent = user
      ? `${user.displayName || (user.email || '').split('@')[0] || '내 계정'} 님으로 로그인했어요. 기록이 계정에 저장돼요.`
      : '구글 계정이나 이메일로 로그인하면 폰과 PC에서 같은 기록을 이어 쓰고, 폰을 바꿔도 기록이 남아요.';
    $('#ws').hidden = installed && !!user;
  }
  window.addEventListener('cloud-user', renderSetup); // 로그인·로그아웃 (js/cloud.js가 알린다)

  // 설치 창을 띄우거나, 띄울 수 없는 브라우저면 기기별 설치 방법을 보여 준다 (처음 안내·위쪽 '앱 설치' 버튼이 같이 쓴다)
  async function installApp() {
    if (!installEvent) return showInstallHelp();
    const ev = installEvent;
    installEvent = null;
    ev.prompt();
    try { if ((await ev.userChoice).outcome === 'accepted') installedNow = true; } catch (e) { /* 무시 */ }
    $('#install-btn').hidden = true;
    renderSetup();
  }
  function showInstallHelp() {
    const SECS = {
      ios: { name: '아이폰·아이패드', steps: ['Safari로 이 앱 주소를 열어요.', '공유 버튼(네모에서 화살표가 위로 나온 모양)을 눌러요. 안 보이면 주소창 옆 ⋯를 누르면 있어요.', '‘홈 화면에 추가’를 누르고 ‘추가’를 눌러요.'], note: '설치한 앱과 Safari는 기록을 따로 저장해요. 로그인하면 둘 다 같은 기록을 써요.' },
      android: { name: '안드로이드', steps: ['크롬이나 삼성 인터넷으로 이 앱 주소를 열어요.', '메뉴(크롬 ⋮, 삼성 인터넷 ≡)를 눌러요.', '‘앱 설치’ 또는 ‘홈 화면에 추가’를 눌러요.'] },
      desktop: { name: 'PC', steps: ['크롬이나 엣지로 이 앱 주소를 열어요.', '주소창 오른쪽의 설치 아이콘을 눌러요.', '‘설치’를 누르면 바탕화면과 시작 메뉴에 생겨요.'], note: '맥의 Safari는 메뉴 ‘파일’ → ‘Dock에 추가’로 설치해요.' },
    };
    const order = [devicePlatform].concat(['ios', 'android', 'desktop'].filter((p) => p !== devicePlatform));
    const body = order.map((p, i) => {
      const s = SECS[p];
      return `<section class="ih-sec" data-ih="${p}"><h3>${esc(s.name)}${i === 0 ? ' <span class="ih-mine">지금 쓰는 기기</span>' : ''}</h3>` +
        `<ol>${s.steps.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>${s.note ? `<p class="muted small">${esc(s.note)}</p>` : ''}</section>`;
    }).join('');
    return window.UI.openSheet({ title: '앱으로 설치하는 방법', body, cls: 'ui-install' });
  }
  $('#ws-install-btn').addEventListener('click', installApp);

  /* ---------- 타이머 ---------- */
  const TIMER_KEY = 'studypromotion.timer';
  const timer = { mode: 'focus', running: false, endAt: 0, remaining: 0, total: 0, startedAt: 0, tick: null, subjectId: '', label: null, topicId: null, taskId: null };
  const CIRC = 2 * Math.PI * 88;
  $('#ring-fg').style.strokeDasharray = CIRC;

  // 앱을 닫았다 열어도 타이머가 이어지게 상태를 저장한다
  function saveTimer() {
    try {
      const { mode, running, endAt, remaining, total, startedAt, subjectId, label, topicId, taskId } = timer;
      localStorage.setItem(TIMER_KEY, JSON.stringify({ mode, running, endAt, remaining, total, startedAt, subjectId, label, topicId, taskId }));
    } catch (e) { /* 무시 */ }
  }

  function modeSeconds(mode) {
    const s = store.get().settings;
    return (mode === 'focus' ? s.focusMin : s.breakMin) * 60;
  }

  function setMode(mode) {
    stopTick();
    lenEditing = false;
    timer.mode = mode;
    timer.running = false;
    timer.total = timer.remaining = modeSeconds(mode);
    releaseAwake();
    saveTimer();
    renderTimer();
  }

  function stopTick() { clearInterval(timer.tick); timer.tick = null; }

  // 타이머가 도는 동안 화면이 꺼지지 않게 (꺼지면 끝나는 소리·알림이 늦어진다)
  let awake = null;
  async function keepAwake() {
    if (store.get().settings.keepAwake === false || !('wakeLock' in navigator) || awake) return;
    try { awake = await navigator.wakeLock.request('screen'); awake.addEventListener('release', () => { awake = null; }); } catch (e) { /* 지원 안 함 */ }
  }
  function releaseAwake() { try { if (awake) awake.release(); } catch (e) { /* 무시 */ } awake = null; }

  function startTimer() {
    if (timer.running) return;
    if (timer.mode === 'focus' && window.Stopwatch && window.Stopwatch.running()) {
      ask('스톱워치가 공부 시간을 재고 있어요.\n스톱워치를 멈추고 기록한 뒤 집중 타이머를 시작할까요?', { ok: '멈추고 시작' }).then(async (yes) => {
        if (!yes) return;
        await window.Stopwatch.stop();
        if (!window.Stopwatch.running()) startTimer();
      });
      return;
    }
    timer.running = true;
    timer.endAt = now() + timer.remaining * 1000;
    if (!timer.startedAt) timer.startedAt = now();
    stopTick();
    timer.tick = setInterval(onTick, 250);
    if (window.Notification && Notification.permission === 'default') {
      try { Notification.requestPermission(); } catch (e) { /* 무시 */ }
    }
    keepAwake();
    saveTimer();
    renderTimer();
  }

  function pauseTimer() {
    if (!timer.running) return;
    timer.remaining = Math.max(0, Math.round((timer.endAt - now()) / 1000));
    timer.running = false;
    stopTick();
    releaseAwake();
    saveTimer();
    renderTimer();
  }

  function onTick() {
    timer.remaining = Math.max(0, Math.ceil((timer.endAt - now()) / 1000));
    if (timer.remaining <= 0) return finishPhase(true, { at: timer.endAt });
    renderTimerFace();
  }

  // id: 끝까지 마친 집중은 끝나는 시각으로 정한 id를 써서, 탭 두 개가 같은 타이머를 끝내도 한 번만 기록
  function recordFocus(minutes, at, id) {
    if (minutes < 1) return;
    if (id && store.get().sessions.some((x) => x.id === id)) return;
    const sid = timer.subjectId && subjectById(timer.subjectId) ? timer.subjectId : null;
    const rec = { id: id || uid(), subjectId: sid, minutes, endedAt: Math.min(now(), at || now()), label: timer.label || null, topicId: timer.topicId || null };
    if (timer.taskId) rec.taskId = timer.taskId;
    store.update((st) => st.sessions.push(rec));
  }

  // opts.at: 끝난 시각, opts.quiet: 앱이 닫혀 있는 동안 끝남(소리 없이)
  function finishPhase(completed, opts) {
    opts = opts || {};
    stopTick();
    timer.running = false;
    const topicId = timer.topicId, label = timer.label;
    if (timer.mode === 'focus') {
      const elapsedMin = completed ? timer.total / 60 : Math.floor((timer.total - timer.remaining) / 60);
      const at = completed ? opts.at || timer.endAt : now();
      recordFocus(Math.round(elapsedMin), at, completed ? 'focus-' + Math.round(at) : null);
      if (completed) {
        if (opts.quiet) toast(`앱이 닫혀 있는 동안 집중 ${Stats.formatMinutes(elapsedMin)}이 끝나서 기록했어요`);
        else { beep(); notify('집중 완료! 이어서 무엇을 할지 골라 주세요.'); if (topicId) toast(`${Stats.formatMinutes(elapsedMin)} 집중 기록 완료`); } // 고르는 창에 ‘기록했어요’가 적혀 있어서, 알림은 범위를 먼저 물을 때만
        // 범위에서 시작했으면 끝냈는지 먼저 묻고, 그다음에 이어서 무엇을 할지 고른다 (앱이 닫혀 있는 동안 끝났으면 고르기는 건너뜀)
        setTimeout(async () => {
          if (topicId) await askTopicDone(topicId, label);
          if (!opts.quiet) afterFocus(elapsedMin);
        }, opts.quiet ? 1200 : 500);
      } else if (elapsedMin >= 1) toast(`${Stats.formatMinutes(elapsedMin)} 기록했어요`);
    } else if (completed && !opts.quiet) { beep(); notify('휴식 끝! 다시 집중해 볼까요?'); }
    timer.startedAt = 0;
    setMode(timer.mode === 'focus' ? 'break' : 'focus');
  }

  // 집중을 끝까지 마치면 이어서 무엇을 할지 고른다.
  // 고르기 전에는 아무것도 저절로 시작하지 않는다: 자리에 없는데 공부 시간이나 휴식 시간이 흘러가면 안 되니까.
  let nextOpen = false;
  const somethingRunning = () => timer.running || !!(window.Stopwatch && window.Stopwatch.running()) || !!(window.Lock && window.Lock.state);
  async function afterFocus(min) {
    if (nextOpen || somethingRunning()) return toast(`${Stats.formatMinutes(min)} 집중 기록 완료`);
    const set = store.get().settings;
    const subj = timer.subjectId ? subjectById(timer.subjectId) : null;
    nextOpen = true;
    const pick = await choose(`집중 ${Stats.formatMinutes(min)} 끝! 이어서 무엇을 할까요?`, [
      featOn('stopwatch') ? { value: 'sw', label: '스톱워치 켜고 계속 공부하기', hint: subj ? `${subj.name} 그대로, 시간 제한 없이 이어서 재요` : '시간 제한 없이 이어서 재요' } : null,
      { value: 'break', label: '휴식 타이머 시작하기', hint: `${set.breakMin}분` },
      { value: 'again', label: '같은 타이머 다시 시작', hint: `집중 ${set.focusMin}분` },
      { value: 'off', label: '그냥 끄기' },
    ].filter(Boolean), { cls: 'next-sheet', note: `집중한 ${Stats.formatMinutes(min)}은 기록했어요.` });
    nextOpen = false;
    if (somethingRunning()) return; // 고르는 동안 다른 창에서 이미 무언가를 시작함
    const resting = pick !== 'sw' && pick !== 'again';
    if (pick === 'sw' && window.Stopwatch) {
      const keep = { label: timer.label, topicId: timer.topicId, taskId: timer.taskId };
      setMode('focus');
      window.Stopwatch.showTab('sw');
      go('timer');
      window.Stopwatch.start(timer.subjectId || '', keep);
    } else if (pick === 'break') { if (timer.mode !== 'break') setMode('break'); startTimer(); }
    else if (pick === 'again') { setMode('focus'); startTimer(); }
    else setMode('focus'); // 그냥 끄기 (창을 그냥 닫아도 같다)
    if (resting && window.Ad) window.Ad.maybeShow(); // 이어서 공부하지 않을 때만, 하루 한 번 (js/ad.js)
  }

  // 집중 타이머가 돌거나 멈춰 있는 중이면 'focus'/'break', 아니면 null (스톱워치와 동시에 재지 않게)
  function timerBusy() { return timer.running || timer.remaining < timer.total ? timer.mode : null; }
  // AI 도우미가 말로 집중 타이머를 켤 때: 과목과 (있으면) 길이를 정하고 바로 시작한다. 이미 무언가 재고 있으면 아무것도 하지 않고 false
  // opts.seconds: 이번 한 번만 이 길이(초)로 (그룹 '함께 집중'이 같은 시각에 끝나게). 설정의 집중 시간은 바꾸지 않는다
  function startFocus(opts) {
    opts = opts || {};
    if (timerBusy() || (window.Stopwatch && window.Stopwatch.running()) || (window.Lock && window.Lock.state)) return false;
    if (window.Stopwatch) window.Stopwatch.showTab('focus');
    timer.subjectId = opts.subjectId && subjectById(opts.subjectId) ? opts.subjectId : '';
    timer.label = opts.label || null;
    timer.topicId = opts.topicId || null;
    timer.taskId = opts.taskId || null;
    timer.startedAt = 0;
    setMode('focus');
    if (opts.seconds > 0) { timer.total = timer.remaining = Math.max(1, Math.min(LEN_MAX.focus * 60, Math.round(opts.seconds))); saveTimer(); }
    else if (opts.minutes) setLen(opts.minutes);
    go('timer');
    startTimer();
    return true;
  }
  // 설정의 집중·휴식 시간이 화면 밖에서 바뀌었을 때(AI 도우미), 쉬고 있는 타이머에 새 길이를 보여 준다
  function syncTimerLen() { if (!timerBusy()) setMode(timer.mode); }
  function stopTimerForStopwatch() {
    const mode = timerBusy();
    if (!mode) return;
    if (timer.running) timer.remaining = Math.max(0, Math.ceil((timer.endAt - now()) / 1000));
    stopTick();
    timer.running = false;
    if (mode === 'focus') {
      const min = Math.floor((timer.total - timer.remaining) / 60);
      recordFocus(min, now());
      if (min >= 1) toast(`집중 타이머의 ${Stats.formatMinutes(min)}을 기록했어요`);
    }
    timer.startedAt = 0;
    setMode('focus');
  }

  // 범위에서 시작한 집중이 끝나면: 그 범위를 끝냈는지 물어보고 체크
  async function askTopicDone(topicId, label) {
    const st = store.get();
    const n = st.topics.find((t) => t.id === topicId);
    if (!n) return;
    // 인강 강좌에서 시작했으면 '14강, 무엇을 했어요?' 단계 칸 고르기 (js/course.js)
    if (window.Course && Scope.courseOf(st.topics, topicId)) return window.Course.ask(topicId, { after: true });
    if (Scope.progress(st.topics, topicId).state === 'all') return;
    if (!$('#ask').hidden) return;
    const yes = await ask(`'${label || n.title}' 공부를 끝냈나요?\n끝냈다면 범위에서 체크해 둘게요.`, { ok: '끝냈어요 ✓', cancel: '아직이에요' });
    if (!yes) return;
    store.update((s) => { const links = Plan.linkState(s); Scope.setDone(s.topics, topicId, true); Plan.syncLinked(s, links, now()); }, { undoable: true });
    const ex = store.get().exams.find((e) => e.id === n.examId);
    const ep = Scope.examProgress(store.get().topics, n.examId);
    if (ep.total && ep.done === ep.total && window.Promo && window.Promo.active()) return; // 승급 장면이 대신 축하한다 (js/promo.js)
    toast(ep.total && ep.done === ep.total ? `프로모션! ${ex ? ex.name + ' ' : ''}범위를 모두 끝냈어요 ♛` : '범위에서 체크했어요. 폰이 한 칸 전진! ♟');
  }

  const readTimer = (raw) => { try { const s = JSON.parse(raw); return s && (s.mode === 'focus' || s.mode === 'break') ? s : null; } catch (e) { return null; } };

  // 저장된 타이머 상태를 이 화면에 적용한다. opened: 앱을 막 열었을 때(닫혀 있는 동안 끝났으면 기록)
  function applyTimerState(s, opened) {
    stopTick();
    timer.subjectId = s.subjectId || '';
    timer.label = s.label || null;
    timer.topicId = s.topicId || null;
    timer.taskId = s.taskId || null;
    timer.mode = s.mode;
    timer.total = s.total > 0 ? s.total : modeSeconds(s.mode);
    timer.startedAt = s.startedAt || 0;
    if (s.running && s.endAt) {
      if (s.endAt > now() || !opened) {
        timer.endAt = s.endAt;
        timer.running = true;
        timer.remaining = Math.max(0, Math.ceil((s.endAt - now()) / 1000));
        timer.tick = setInterval(onTick, 250);
        keepAwake();
        renderTimer();
        return;
      }
      // 앱이 닫혀 있는 동안 끝남: 다른 스크립트(동기화 등)가 다 준비된 뒤 기록
      timer.running = false;
      timer.remaining = 0;
      renderTimer();
      const done = () => { if (!timer.running && timer.remaining === 0 && timer.mode === s.mode) finishPhase(true, { at: s.endAt, quiet: true }); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', done, { once: true });
      else setTimeout(done, 0);
      return;
    }
    timer.running = false;
    releaseAwake();
    if (!(s.remaining > 0 && s.remaining < timer.total)) { timer.total = modeSeconds(s.mode); timer.remaining = timer.total; } // 일시정지가 아니면 처음부터
    else timer.remaining = s.remaining;
    renderTimer();
  }

  // 저장해 둔 타이머 이어 가기 (없으면 false)
  function restoreTimer() {
    let s = null;
    try { s = readTimer(localStorage.getItem(TIMER_KEY)); } catch (e) { s = null; }
    if (!s) return false;
    applyTimerState(s, true);
    return true;
  }

  // 다른 탭(창)에서 타이머를 시작·멈추면 이 탭도 맞춘다 (두 탭이 따로 기록하지 않게)
  window.addEventListener('storage', (e) => {
    if (e.key !== TIMER_KEY || !e.newValue) return;
    const s = readTimer(e.newValue);
    if (s) applyTimerState(s, false);
  });

  function beep() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      [0, 0.25, 0.5].forEach((t) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.15, ctx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2);
        o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.2);
      });
    } catch (e) { /* 소리 불가 */ }
    try { if (navigator.vibrate) navigator.vibrate([180, 90, 180]); } catch (e) { /* 무시 */ }
  }

  function notify(msg) {
    try {
      if (!window.Notification || Notification.permission !== 'granted') return;
      // 설치한 앱(서비스 워커)에서는 서비스 워커로 띄워야 휴대폰에서도 보인다
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.ready.then((r) => r.showNotification('스터디 프로모션', { body: msg, icon: 'icons/icon-192.png', badge: 'icons/favicon-64.png', tag: 'timer', renotify: true })).catch(() => { /* 무시 */ });
      } else new Notification('스터디 프로모션', { body: msg });
    } catch (e) { /* 무시 */ }
  }

  function fmtClock(sec) {
    const m = Math.floor(sec / 60), s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function renderTimerFace() {
    $('#timer-time').textContent = fmtClock(timer.remaining);
    const frac = timer.total ? timer.remaining / timer.total : 1;
    $('#ring-fg').style.strokeDashoffset = CIRC * (1 - frac);
    if (timer.running) document.title = `${fmtClock(timer.remaining)} · ${timer.mode === 'focus' ? '집중' : '휴식'}`;
    else if (!(window.Stopwatch && window.Stopwatch.running())) document.title = '스터디 프로모션';
  }

  // 시작 전에는 집중·휴식 시간을 바로 고를 수 있게 (설정의 집중·휴식 시간과 같은 값). ‘직접’을 누르면 분을 적는 칸
  const LEN_MAX = { focus: 180, break: 60 };
  let lenEditing = false, lenDrawn = '';
  function renderLenChips() {
    const box = $('#len-chips');
    const fresh = !timer.running && timer.remaining === timer.total;
    if (!fresh) lenEditing = false;
    const cur = store.get().settings[timer.mode === 'focus' ? 'focusMin' : 'breakMin'];
    box.classList.toggle('off', !fresh);
    const sig = [timer.mode, cur, fresh, lenEditing].join('|');
    if (sig === lenDrawn && box.firstChild) return; // 적는 중인 칸이 다시 그려져 지워지지 않게
    lenDrawn = sig;
    const ti = fresh ? '' : ' tabindex="-1"';
    const opts = (timer.mode === 'focus' ? [25, 50, 90] : [5, 10, 15]).filter((m) => m !== cur).concat(cur).sort((a, b) => a - b);
    const what = timer.mode === 'focus' ? '집중' : '휴식';
    box.innerHTML = opts.map((m) => `<button type="button" class="chip${m === cur ? ' active' : ''}" data-len="${m}" aria-pressed="${m === cur}"${ti}>${m}분</button>`).join('')
      + (lenEditing
        ? `<form class="len-custom" id="len-form" novalidate><input type="number" id="len-input" inputmode="numeric" min="1" max="${LEN_MAX[timer.mode]}" step="1" value="${cur}" aria-label="${what} 시간(분), 1~${LEN_MAX[timer.mode]}"><span aria-hidden="true">분</span><button type="submit">확인</button></form>`
        : `<button type="button" class="chip len-edit" data-len-edit aria-label="${what} 시간 직접 정하기"${ti}>직접</button>`);
    if (lenEditing) { const inp = $('#len-input'); inp.focus({ preventScroll: true }); inp.select(); }
  }
  // 분을 정해 타이머에 바로 반영 (1분 미만·숫자가 아니면 false)
  function setLen(v) {
    const max = LEN_MAX[timer.mode];
    let m = Math.round(Number(v));
    if (!(m >= 1)) return false;
    if (m > max) { m = max; toast(`${timer.mode === 'focus' ? '집중' : '휴식'} 시간은 ${max}분까지 정할 수 있어요`); }
    lenEditing = false;
    store.update((st) => { st.settings[timer.mode === 'focus' ? 'focusMin' : 'breakMin'] = m; });
    timer.startedAt = 0;
    setMode(timer.mode);
    return true;
  }
  function closeLenEdit(focusChip) {
    if (!lenEditing) return;
    lenEditing = false;
    renderLenChips();
    if (focusChip) { const b = $('#len-chips [data-len-edit]'); if (b) b.focus(); }
  }
  // 적는 칸이 열려 있으면 적어 둔 분을 반영하고 닫는다 (숫자를 바꿨을 때만)
  function commitLenEdit() {
    if (!lenEditing) return;
    const inp = $('#len-input');
    const v = inp ? Math.round(Number(inp.value)) : NaN;
    if (v >= 1 && v !== store.get().settings[timer.mode === 'focus' ? 'focusMin' : 'breakMin']) setLen(v);
    else closeLenEdit(false);
  }

  // 하단 타이머 탭의 점: 집중·휴식 타이머나 스톱워치가 도는 중이면 (다른 화면에 있어도 알 수 있게)
  function timerDot() {
    const t = $('.tab[data-view="timer"]');
    if (!t) return;
    const sw = !!(window.Stopwatch && window.Stopwatch.running());
    const on = timer.running || sw;
    t.classList.toggle('timing', on);
    if (on) t.setAttribute('aria-label', sw ? '타이머 (스톱워치 재는 중)' : `타이머 (${timer.mode === 'focus' ? '집중' : '휴식'} 타이머 도는 중)`);
    else t.removeAttribute('aria-label');
  }

  function renderTimer() {
    timerDot();
    $('.timer-panel').classList.toggle('break', timer.mode === 'break');
    $$('.mode-switch [data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === timer.mode));
    $('#timer-mode').textContent = timer.mode === 'focus' ? '집중' : '휴식';
    $('#timer-start').textContent = timer.running ? '일시정지' : (timer.remaining < timer.total ? '계속' : '시작');
    renderLenChips();
    if (timer.subjectId && !subjectById(timer.subjectId)) timer.subjectId = '';
    $('#timer-subject').innerHTML = subjectOptions(timer.subjectId, true);
    $('#timer-topic').hidden = !timer.label;
    $('#timer-topic-text').textContent = timer.label ? '공부 중: ' + timer.label : '';
    const st = store.get();
    const todays = st.sessions.filter((s) => Stats.dayKey(s.endedAt) === todayKey());
    // 직접 기록·스톱워치로 잰 시간은 공부 시간에는 넣고, 집중 횟수에는 넣지 않는다. 스톱워치가 재는 중인 시간도 홈과 같게 더한다
    const live = window.Stopwatch ? window.Stopwatch.todayMinutes() : 0;
    $('#timer-today').textContent = `오늘 공부 ${Stats.formatMinutes(Math.min(Stats.DAY_MAX, todays.reduce((a, s) => a + s.minutes, 0) + live))} · 집중 ${todays.filter((s) => !s.manual && s.kind !== 'stopwatch').length}회`;
    renderTimerFace();
  }

  $('#timer-start').addEventListener('click', () => {
    if (timer.running) return pauseTimer();
    commitLenEdit(); // 분을 적다가 바로 ‘시작’을 눌러도 적은 시간으로
    startTimer();
  });
  // 초기화: 1분 넘게 집중했으면 그 시간을 버리기 전에 기록할지 물어본다
  const focusedMin = () => Math.floor((timer.total - (timer.running ? Math.max(0, Math.ceil((timer.endAt - now()) / 1000)) : timer.remaining)) / 60);
  $('#timer-reset').addEventListener('click', async () => {
    if (timer.mode === 'focus' && timerBusy() && focusedMin() >= 1) {
      const pick = await ask(`지금까지 집중한 ${Stats.formatMinutes(focusedMin())}을 기록할까요?`, { ok: '기록하고 초기화', alt: '기록 없이 초기화', cancel: '계속하기' });
      if (!pick) return;
      if (timer.mode !== 'focus' || !timerBusy()) return; // 묻는 동안 타이머가 끝나서 이미 기록됨
      const min = focusedMin();
      if (pick === true && min >= 1) { recordFocus(min, now()); toast(`${Stats.formatMinutes(min)} 기록했어요`); }
    }
    timer.startedAt = 0;
    setMode(timer.mode);
  });
  $('#timer-skip').addEventListener('click', () => finishPhase(false));
  $('#timer-subject').addEventListener('change', (e) => { timer.subjectId = e.target.value; saveTimer(); });
  $('#len-chips').addEventListener('click', (e) => {
    if (timer.running || timer.remaining !== timer.total) return;
    if (e.target.closest('[data-len-edit]')) { lenEditing = true; renderLenChips(); return; }
    const b = e.target.closest('[data-len]');
    if (b) setLen(b.dataset.len);
  });
  $('#len-chips').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!setLen($('#len-input').value)) { toast('1분 이상으로 적어 주세요'); $('#len-input').focus(); }
  });
  $('#len-chips').addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && lenEditing) { e.stopPropagation(); closeLenEdit(true); }
  });
  // 칸 밖을 누르면: 숫자를 바꿨으면 그 시간으로, 아니면 그냥 닫기
  $('#len-chips').addEventListener('focusout', () => {
    if (!lenEditing) return;
    setTimeout(() => {
      if (!lenEditing || $('#len-chips').contains(document.activeElement)) return;
      commitLenEdit();
    }, 200); // 다른 칩을 누른 거면 그 클릭이 먼저 처리되게 조금 기다림
  });
  // 집중/휴식 전환 (로그인 버튼 같은 다른 data-mode 버튼은 건드리지 않게 범위를 좁힘)
  $$('.mode-switch [data-mode]').forEach((b) => b.addEventListener('click', async () => {
    const to = b.dataset.mode;
    if (to === timer.mode) return; // 지금 모드를 다시 눌러도 하던 타이머가 처음으로 돌아가지 않게
    if (timer.running && !(await ask('진행 중인 타이머를 멈추고 바꿀까요?', { ok: '멈추고 바꾸기' }))) return;
    // 집중하다가 휴식으로 바꾸면 그때까지 한 시간은 ‘건너뛰기’처럼 기록한다 (말없이 사라지지 않게)
    if (timer.mode === 'focus' && timerBusy()) {
      if (timer.running) timer.remaining = Math.max(0, Math.ceil((timer.endAt - now()) / 1000));
      const min = Math.floor((timer.total - timer.remaining) / 60);
      if (min >= 1) { recordFocus(min, now()); toast(`${Stats.formatMinutes(min)} 기록했어요`); }
    }
    timer.startedAt = 0;
    setMode(to);
  }));
  // 다른 앱에 갔다 오면 바로 남은 시간을 맞추고, 화면 켜 두기를 다시 건다
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !timer.running) return;
    onTick();
    if (timer.running) keepAwake();
  });

  /* ---------- 플래시카드 ---------- */
  let openDeckId = null;
  let queue = [];
  let reviewedCount = 0;
  let studyFolder = null; // 폴더째 복습 중이면 그 폴더 id (js/folders.js). 아니면 덱 하나(openDeckId)를 복습

  function deckCards(id) { return store.get().cards.filter((c) => c.deckId === id); }

  function showReviewPane(name) {
    $('#deck-home').hidden = name !== 'home';
    $('#deck-detail').hidden = name !== 'detail';
    $('#study').hidden = name !== 'study';
    $('#voice-study').hidden = name !== 'voice'; // 말로 복습 (js/voice.js)
  }

  // 덱 목록: 폴더 줄 · 폴더 밖 덱 · 정리(여러 덱 골라 옮기기) · 묶기 제안 (js/folders.js)
  function renderDecks() {
    window.Folders.render();
    renderPacks();
  }

  /* ---------- 만들어 둔 공식 덱 (js/formulas.js) ----------
   * 받으면 덱에 pack: 'area', 카드에 fig: 'area/q-line'이 붙는다 (그림은 그릴 때마다 js/formulas.js가 만든다). 계정 동기화는 다른 덱과 같다.
   * '한눈에 보기'(인포그래픽)는 받기 전에도 볼 수 있다. 같은 덱을 다시 받으면 지운 카드만 다시 넣는다. */
  const Formulas = () => window.Formulas || null;
  function packDeck(id) { return store.get().decks.find((d) => d.pack === id) || null; }
  // 받은 덱에서 지운 카드 수 (받기를 다시 누르면 이것만 다시 넣는다)
  function packMissing(id) {
    const F = Formulas(), p = F && F.PACKS[id], d = packDeck(id);
    if (!p || !d) return p ? p.cards.length : 0;
    const have = new Set(store.get().cards.filter((c) => c.deckId === d.id && c.fig).map((c) => c.fig));
    return p.cards.filter((c) => !have.has(id + '/' + c.key)).length;
  }
  function renderPacks() {
    const F = Formulas(), box = $('#pack-list');
    if (!F || !box) return;
    box.innerHTML = Object.values(F.PACKS).map((p) => {
      const d = packDeck(p.id), miss = packMissing(p.id);
      const first = p.cards.find((c) => F.FIGS[c.key]);
      return `<li class="pack-row" data-pack="${esc(p.id)}">${first ? F.figSVG(first.key, { cls: 'mf-thumb', label: p.name }) : ''}` +
        `<div class="pack-info"><b>${esc(p.name)}</b><small>${esc(p.blurb)}${d ? ' · 받았어요' : ''}</small></div>` +
        `<span class="pack-btns"><button class="btn sm" type="button" data-pack-poster>${ic('image')}한눈에 보기</button>` +
        (d ? '<button class="btn sm" type="button" data-pack-open>덱 열기</button>' : '') +
        (!d ? `<button class="btn primary sm" type="button" data-pack-add>${ic('plus')}받기</button>` : miss ? `<button class="btn sm" type="button" data-pack-add>${ic('plus')}빠진 ${miss}장 받기</button>` : '') + '</span></li>';
    }).join('');
  }
  function addPack(id) {
    const F = Formulas(), p = F && F.PACKS[id];
    if (!p) return;
    const t = now();
    const old = packDeck(id);
    const deckId = old ? old.id : uid();
    let added = 0;
    store.update((st) => {
      if (!st.decks.some((d) => d.id === deckId)) st.decks.push({ id: deckId, name: p.name, pack: id, createdAt: t });
      const have = new Set(st.cards.filter((c) => c.deckId === deckId && c.fig).map((c) => c.fig));
      p.cards.forEach((c) => {
        const fig = id + '/' + c.key;
        if (have.has(fig)) return;
        st.cards.push(SRS.newCard({ id: uid(), deckId, front: c.front, back: c.back, fig, createdAt: t }, t));
        added++;
      });
      if (added) delete st.decks.find((d) => d.id === deckId).doneAt; // 끝낸 덱이면 다시 복습한다
    });
    toast(added ? `‘${p.name}’ 카드 ${added}장을 받았어요` : '이미 모든 카드가 있어요');
    openDeck(deckId);
  }
  function openPoster(id) {
    const F = Formulas(), p = F && F.PACKS[id];
    if (!p || !window.UI) return;
    const miss = packMissing(id);
    const foot = !miss ? '' : `<div class="mf-p-foot"><button class="btn primary" type="button" data-pack-add>${ic('plus')}${packDeck(id) ? `빠진 카드 ${miss}장 받기` : `카드 ${p.cards.length}장 덱으로 받기`}</button></div>`;
    window.UI.openSheet({
      title: '한눈에 보기', cls: 'mf-poster-sheet', body: F.poster(id) + foot, focusSel: '[data-ui-close]',
      onClick: (e, close) => { if (e.target.closest('[data-pack-add]')) { close(); addPack(id); } },
    });
  }
  $('#pack-list').addEventListener('click', (e) => {
    const row = e.target.closest('[data-pack]');
    if (!row) return;
    const id = row.dataset.pack;
    if (e.target.closest('[data-pack-poster]')) openPoster(id);
    else if (e.target.closest('[data-pack-open]')) { const d = packDeck(id); if (d) openDeck(d.id); }
    else if (e.target.closest('[data-pack-add]')) addPack(id);
  });

  function renderDeckDetail() {
    const d = store.get().decks.find((x) => x.id === openDeckId);
    if (!d) { openDeckId = null; showReviewPane('home'); return renderDecks(); }
    const cards = deckCards(d.id);
    const t = now();
    const over = !!d.doneAt; // 복습을 끝낸 덱 (js/folders.js)
    const due = over ? 0 : cards.filter((c) => SRS.isDue(c, t)).length;
    $('#deck-title').textContent = d.name;
    if (window.Folders) window.Folders.detail(d); // 제목 아래 폴더 단추
    $('#deck-summary').textContent = over ? `카드 ${cards.length}장 · 복습을 끝낸 덱이에요. 오늘 복습할 카드에 나오지 않아요` : `카드 ${cards.length}장 · 오늘 복습할 카드 ${due}장`;
    $('#deck-study').hidden = over;
    $('#deck-study').disabled = due === 0;
    $('#deck-voice').disabled = cards.length === 0; // 말로 복습: 오늘 복습할 카드가 없어도 '듣기만'은 된다
    $('#deck-voice').hidden = over || (cards.length > 0 && cards.every((c) => c.fig)); // 그림 카드(공식 덱)는 말로 복습에서 뺀다 (js/voice.js)
    const F = Formulas();
    $('#deck-poster').hidden = !(d.pack && F && F.PACKS[d.pack]);
    // 고치는 중인 카드는 다시 그려도 입력한 글자와 커서를 유지
    const form = $('#card-list .card-edit');
    const draft = form && form.dataset.cardEdit === editingCardId ? { front: form.front.value, back: form.back.value, focus: document.activeElement && form.contains(document.activeElement) ? document.activeElement.name : null } : null;
    if (editingCardId && !cards.some((c) => c.id === editingCardId)) editingCardId = null;
    $('#card-list').innerHTML = cards.map((c) => {
      if (c.id === editingCardId) {
        const f = draft ? draft.front : c.front, b = draft ? draft.back : c.back;
        return `<li class="card-row editing" data-card="${esc(c.id)}"><form class="card-edit" data-card-edit="${esc(c.id)}">
          <input name="front" value="${esc(f)}" required maxlength="300" aria-label="앞면 (질문)" autocomplete="off">
          <input name="back" value="${esc(b)}" required maxlength="500" aria-label="뒷면 (정답)" autocomplete="off">
          <span class="card-edit-actions"><button class="btn sm" type="button" data-card-cancel>취소</button><button class="btn primary sm" type="submit">저장</button></span></form></li>`;
      }
      const next = over ? '끝냄' : SRS.isDue(c, t) ? '복습 대기' : `${Stats.dateKey(c.due).slice(5).replace('-', '/')} 복습`;
      return `<li class="card-row${c.fig ? ' has-fig' : ''}" data-card="${esc(c.id)}">${F && c.fig ? F.thumb(c) : ''}<span>${esc(c.front)}</span><span class="muted-text">${esc(c.back)}</span><span class="muted">${next}</span><button class="icon-btn card-edit-btn" aria-label="카드 고치기" title="고치기">${ic('edit')}</button><button class="icon-btn card-del" aria-label="카드 삭제" title="삭제">${ic('x')}</button></li>`;
    }).join('') || '<li class="empty">카드를 추가해 보세요.</li>';
    if (draft && draft.focus) { const el = $('#card-list .card-edit [name="' + draft.focus + '"]'); if (el) el.focus(); }
  }

  $('#deck-list').addEventListener('click', (e) => {
    const li = e.target.closest('[data-deck]');
    if (!li) return;
    studyFolder = null;
    openDeckId = li.dataset.deck;
    showReviewPane('detail');
    renderDeckDetail();
  });

  $('#deck-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#d-name').value.trim();
    if (!name) return;
    const id = uid();
    store.update((st) => st.decks.push({ id, name, createdAt: now() }));
    $('#d-name').value = '';
    openDeckId = id;
    showReviewPane('detail');
    renderDeckDetail();
    $('#c-front').focus();
  });

  $('#deck-poster').addEventListener('click', () => { const d = store.get().decks.find((x) => x.id === openDeckId); if (d && d.pack) openPoster(d.pack); });
  $('#deck-back').addEventListener('click', () => { openDeckId = null; editingCardId = null; showReviewPane('home'); renderDecks(); });
  // 복습 화면에서 덱 하나를 연다 (id가 없으면 덱 목록). 링크로 카드를 가져온 뒤 그 덱을 보여 줄 때 쓴다
  function openDeck(id) {
    if (currentView !== 'review') go('review');
    if (window.Folders) window.Folders.stopSelect();
    editingCardId = null;
    studyFolder = null;
    openDeckId = id && store.get().decks.some((d) => d.id === id) ? id : null;
    showReviewPane(openDeckId ? 'detail' : 'home');
    if (openDeckId) renderDeckDetail(); else renderDecks();
  }
  $('#deck-delete').addEventListener('click', async () => {
    const d = store.get().decks.find((x) => x.id === openDeckId);
    if (!d || !(await ask(`'${d.name}' 덱과 카드 ${deckCards(d.id).length}장을 삭제할까요?`, { ok: '삭제', danger: true }))) return;
    store.update((st) => {
      st.decks = st.decks.filter((x) => x.id !== d.id);
      st.cards = st.cards.filter((c) => c.deckId !== d.id);
    });
    openDeckId = null;
    showReviewPane('home');
    renderDecks();
  });

  function addCards(pairs) {
    const t = now();
    store.update((st) => {
      const d = st.decks.find((x) => x.id === openDeckId);
      if (d) delete d.doneAt; // 끝낸 덱에 카드를 넣으면 다시 복습한다
      pairs.forEach(([front, back]) => st.cards.push(SRS.newCard({ id: uid(), deckId: openDeckId, front, back, createdAt: t }, t)));
    });
  }

  $('#card-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = $('#c-front').value.trim(), b = $('#c-back').value.trim();
    if (!f || !b) return;
    addCards([[f, b]]);
    $('#c-front').value = ''; $('#c-back').value = '';
    $('#c-front').focus();
  });

  function parseBulk(text) {
    return text.split(/\r?\n/).map((line) => {
      line = line.trim();
      if (!line) return null;
      let parts = line.split('\t');
      if (parts.length < 2) parts = line.split(/\s+-\s+/);
      if (parts.length < 2) parts = line.split(/\s*[:：]\s*/);
      if (parts.length < 2) return null;
      return [parts[0].trim(), parts.slice(1).join(' - ').trim()];
    }).filter((p) => p && p[0] && p[1]);
  }

  $('#bulk-add').addEventListener('click', () => {
    const pairs = parseBulk($('#bulk-text').value);
    if (!pairs.length) return toast('형식을 확인해 주세요. 예: apple - 사과');
    addCards(pairs);
    $('#bulk-text').value = '';
    toast(`카드 ${pairs.length}장을 추가했어요`);
  });

  let editingCardId = null;
  $('#card-list').addEventListener('click', (e) => {
    const row = e.target.closest('[data-card]');
    if (!row) return;
    const id = row.dataset.card;
    if (e.target.closest('.card-del')) {
      if (editingCardId === id) editingCardId = null;
      const list = store.get().cards;
      const i = list.findIndex((c) => c.id === id);
      if (i < 0) return;
      const removed = list[i];
      store.update((st) => { st.cards = st.cards.filter((c) => c.id !== id); });
      toast(`카드 '${removed.front}' 지웠어요`, { action: '되돌리기', onAction: () => store.update((st) => { if (!st.cards.some((c) => c.id === id)) st.cards.splice(Math.min(i, st.cards.length), 0, removed); }) });
    } else if (e.target.closest('.card-edit-btn')) {
      editingCardId = id;
      renderDeckDetail();
      const input = $('#card-list .card-edit [name="front"]');
      if (input) { input.focus(); input.select(); }
    } else if (e.target.closest('[data-card-cancel]')) {
      editingCardId = null;
      renderDeckDetail();
    }
  });
  $('#card-list').addEventListener('submit', (e) => {
    const f = e.target.closest('.card-edit');
    if (!f) return;
    e.preventDefault();
    const front = f.front.value.trim(), back = f.back.value.trim();
    if (!front || !back) return toast('앞면과 뒷면을 모두 적어 주세요');
    const id = f.dataset.cardEdit;
    editingCardId = null;
    store.update((st) => { const c = st.cards.find((x) => x.id === id); if (c) { if (c.front !== front || c.back !== back) delete c.voiceOk; c.front = front; c.back = back; } }); // 글을 고치면 말로 복습에서 AI가 인정한 말(voiceOk)도 지운다
    toast('카드를 고쳤어요');
  });
  $('#card-list').addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && e.target.closest('.card-edit')) { editingCardId = null; renderDeckDetail(); }
  });

  function beginStudy(ids) {
    queue = ids;
    reviewedCount = 0;
    showReviewPane('study');
    showCard();
  }
  function startStudy() {
    const t = now();
    const ids = deckCards(openDeckId).filter((c) => SRS.isDue(c, t)).map((c) => c.id);
    // 섞기
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    studyFolder = null;
    beginStudy(ids);
  }
  // 폴더째 복습: 폴더 안 모든 덱의 오늘 카드를 섞어서 한 번에. 끝나거나 그만두면 덱 목록으로 (펼친 폴더 그대로)
  const FOLDER_ORDER = 'mix';
  function startFolderStudy(fid) {
    const F = window.Folders, st = store.get();
    if (!F || !F.byId(st, fid)) return;
    const ids = F.studyQueue(st, fid, now(), SRS.isDue, FOLDER_ORDER);
    if (!ids.length) return toast('이 폴더에는 오늘 복습할 카드가 없어요');
    if (currentView !== 'review') go('review');
    F.stopSelect();
    openDeckId = null; editingCardId = null;
    studyFolder = fid;
    beginStudy(ids);
  }
  function leaveStudy() {
    if (studyFolder) {
      const fid = studyFolder;
      studyFolder = null;
      if (window.Folders) window.Folders.reveal(fid);
      showReviewPane('home');
      renderDecks();
    } else { showReviewPane('detail'); renderDeckDetail(); }
  }

  function currentCard() { return store.get().cards.find((c) => c.id === queue[0]); }

  function showCard() {
    const c = currentCard();
    const done = !c;
    $('#flash').hidden = done;
    $('#grades').hidden = true;
    $('#study-done').hidden = !done;
    const st = store.get(), fo = studyFolder && window.Folders ? window.Folders.byId(st, studyFolder) : null;
    const tag = $('#study-deck');
    tag.hidden = done || !fo;
    $('#study-finish').textContent = fo ? '덱 목록으로 돌아가기' : '덱으로 돌아가기';
    if (done) {
      $('#study-meta').textContent = '';
      $('#study-done-text').textContent = `${fo ? `‘${fo.name}’ 폴더에서 ` : ''}${reviewedCount}번 복습했어요. 다음 복습일에 다시 알려 드릴게요.`;
      return;
    }
    $('#study-meta').textContent = `${fo ? `‘${fo.name}’ 폴더 · ` : ''}남은 카드 ${queue.length}장 · 복습 ${reviewedCount}회`;
    if (fo) { // 여러 덱 카드가 섞여 나오므로 어느 덱 카드인지 (폴더 안 짧은 이름)
      const d = st.decks.find((x) => x.id === c.deckId);
      tag.querySelector('span').textContent = d ? window.Folders.shortName(d.name, fo.name) : '';
      tag.hidden = !d;
    }
    const F = Formulas(), rich = F && F.face(c, 'front');
    $('#flash').classList.toggle('mf', !!rich);
    if (rich) { $('#flash-front').innerHTML = rich; $('#flash-back').innerHTML = F.face(c, 'back'); }
    else { $('#flash-front').textContent = c.front; $('#flash-back').textContent = c.back; }
    $('#flash-back').hidden = true;
    $('#flash-hint').hidden = false;
    $('#flash').focus();
  }

  function flip() {
    const c = currentCard();
    if (!c || !$('#flash-back').hidden) return;
    $('#flash-back').hidden = false;
    $('#flash-hint').hidden = true;
    $('#grades').hidden = false;
    // 그림 카드는 길어서 폰에서 채점 단추가 화면 밖에 있을 수 있다
    if ($('#flash').classList.contains('mf') && $('#grades').scrollIntoView) $('#grades').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const t = now();
    $$('#grades [data-grade]').forEach((b) => { b.querySelector('small').textContent = SRS.previewLabel(c, b.dataset.grade, t); });
  }

  function grade(g) {
    const c = currentCard();
    if (!c || $('#grades').hidden) return;
    const t = now();
    const next = SRS.review(c, g, t);
    store.update((st) => {
      const i = st.cards.findIndex((x) => x.id === c.id);
      st.cards[i] = next;
      st.reviewLog.push({ cardId: c.id, grade: g, at: t });
    });
    reviewedCount++;
    queue.shift();
    if (g === 'again') queue.splice(Math.min(queue.length, 3), 0, c.id); // 몇 장 뒤에 다시
    showCard();
  }

  $('#deck-study').addEventListener('click', startStudy);
  $('#flash').addEventListener('click', flip);
  $('#grades').addEventListener('click', (e) => { const b = e.target.closest('[data-grade]'); if (b) grade(b.dataset.grade); });
  $('#study-back').addEventListener('click', leaveStudy);
  $('#study-finish').addEventListener('click', leaveStudy);

  document.addEventListener('keydown', (e) => {
    if (currentView !== 'timer' || e.key !== ' ' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest('input, textarea, select, button, [contenteditable]')) return;
    if (!$('#ask').hidden || !$('#log-dlg').hidden || (window.Lock && window.Lock.state)) return;
    e.preventDefault();
    if (window.Stopwatch && window.Stopwatch.tab() === 'sw') window.Stopwatch.toggle();
    else if (timer.running) pauseTimer(); else startTimer();
  });

  document.addEventListener('keydown', (e) => {
    if (currentView !== 'review' || $('#study').hidden) return; // 말로 복습(#voice-study)은 js/voice.js가 받는다
    if (e.target.matches('input, textarea, select')) return;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); }
    const map = { 1: 'again', 2: 'hard', 3: 'good', 4: 'easy' };
    if (map[e.key]) grade(map[e.key]);
  });

  /* ---------- 통계 ---------- */
  function renderStats() {
    if (window.RecapYear) window.RecapYear.renderStats(); // 통계 탭 맨 위 '나의 기보 다시 보기' (js/recapyear.js)
    const st = store.get();
    const days = Stats.lastNDays(st.sessions, now(), 7);
    const max = Math.max(60, ...days.map((d) => d.minutes));
    const total = days.reduce((a, d) => a + d.minutes, 0);
    // 그 전 7일과 비교 (전에도 기록이 있을 때만)
    const prev7 = Stats.lastNDays(st.sessions, Stats.addDays(now(), -7), 7).reduce((a, d) => a + d.minutes, 0);
    const wDiff = total - prev7;
    $('#week-total').textContent = `합계 ${Stats.formatMinutes(total)} · 하루 평균 ${Stats.formatMinutes(total / 7)}`;
    $('#week-compare').hidden = !prev7;
    $('#week-compare').textContent = !prev7 ? '' : wDiff === 0 ? '그 전 7일과 같아요' : `그 전 7일보다 ${Stats.formatMinutes(Math.abs(wDiff))} ${wDiff > 0 ? '더 했어요' : '덜 했어요'}`;
    $('#week-compare').classList.toggle('up', wDiff > 0);
    $('#week-chart').innerHTML = days.map((d, i) => `<div class="wc-col${i === 6 ? ' today' : ''}">
      <div class="wc-val">${d.minutes ? Stats.formatMinutes(d.minutes) : ''}</div>
      <div class="wc-bar${d.minutes ? '' : ' zero'}" style="height:${Math.round((d.minutes / max) * 130)}px" title="${d.key} ${Stats.formatMinutes(d.minutes)}"></div>
      <div class="wc-label">${d.label}</div></div>`).join('');

    const months = Stats.lastNMonths(st.sessions, now(), 6);
    const cur = months[5], prev = months[4];
    $('#month-total').textContent = Stats.formatMinutes(cur.minutes);
    const daysInMonthSoFar = new Date(dayNow()).getDate();
    $('#month-sub').textContent = `${cur.month}월 합계 · 공부한 날 ${cur.days}일 / ${daysInMonthSoFar}일` + (cur.days ? ` · 공부한 날 평균 ${Stats.formatMinutes(cur.minutes / cur.days)}` : '');
    const diff = cur.minutes - prev.minutes;
    $('#month-compare').textContent = prev.minutes || cur.minutes
      ? `지난달(${prev.month}월) ${Stats.formatMinutes(prev.minutes)} · ${diff >= 0 ? '▲ ' : '▼ '}${Stats.formatMinutes(Math.abs(diff))}`
      : '';
    const goalMin = st.settings.monthlyGoalMin || 0;
    const todayMin = Stats.minutesOn(st.sessions, now());
    const g = Stats.monthGoal(goalMin, cur.minutes, now(), todayMin);
    $('#mg-label').textContent = goalMin ? `${cur.month}월 목표 ${Stats.formatMinutes(goalMin)}` : '이번 달 목표';
    $('#mg-edit').textContent = goalMin ? '목표 바꾸기' : '목표 설정';
    $('.mg-track').hidden = !g;
    $('#mg-fill').style.width = g ? g.pct + '%' : '0';
    $('#mg-fill').classList.toggle('behind', !!g && !g.onTrack && !g.done);
    $('#mg-text').textContent = !g ? '한 달 동안 공부할 목표 시간을 정해 보세요.'
      : g.done ? `🎉 목표 달성! (${g.pct}%)`
      : `${g.pct}% 달성 · 남은 ${Stats.formatMinutes(g.remaining)}` +
        (g.onTrack ? ' · 계획보다 앞서 있어요 👍' : ` · 계획보다 ${Stats.formatMinutes(-g.paceMin)} 뒤처졌어요`);
    $('#mg-pace').hidden = !g || g.done;
    if (g && !g.done) {
      $('#mg-today').textContent = g.todayLeft ? Stats.formatMinutes(g.todayLeft) : '완료 ✓';
      $('#mg-today-sub').textContent = `${Stats.formatMinutes(Math.min(todayMin, g.todayQuota))} 함`;
      $('#mg-need').textContent = Stats.formatMinutes(g.todayQuota);
      $('#mg-need-sub').textContent = `남은 ${g.daysLeft}일 기준`;
      $('#mg-base').textContent = Stats.formatMinutes(g.basePerDay);
      $('#mg-base-sub').textContent = `목표÷${new Date(new Date(dayNow()).getFullYear(), new Date(dayNow()).getMonth() + 1, 0).getDate()}일`;
    }
    const mMax = Math.max(60, goalMin, ...months.map((m) => m.minutes));
    $('#month-chart').innerHTML = months.map((m, i) => `<div class="wc-col${i === 5 ? ' today' : ''}">
      <div class="wc-val">${m.minutes ? (m.minutes < 60 ? m.minutes + '분' : (Math.round(m.minutes / 6) / 10) + '시간') : ''}</div>
      <div class="wc-bar${m.minutes ? '' : ' zero'}" style="height:${Math.round((m.minutes / mMax) * 100)}px" title="${m.key} ${Stats.formatMinutes(m.minutes)}"></div>
      <div class="wc-label">${m.label}</div></div>`).join('');

    renderCalendar();
    // 과목별 공부 시간: 최근 7일 / 이번 달 / 전체
    const d0 = new Date(dayNow()); d0.setHours(0, 0, 0, 0);
    const since = (subjPeriod === 'week' ? Stats.addDays(d0.getTime(), -6) : subjPeriod === 'month' ? new Date(d0.getFullYear(), d0.getMonth(), 1).getTime() : 0) + (subjPeriod === 'all' ? 0 : Stats.dayOffset());
    $$('#subj-period [data-period]').forEach((b) => { const on = b.dataset.period === subjPeriod; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    const by = Stats.minutesBySubject(st.sessions.filter((x) => x.endedAt >= since));
    const rows = Object.keys(by).map((k) => {
      const s = subjectById(k);
      return { name: s ? s.name : '과목 없음', color: s ? s.color : 'var(--muted)', minutes: by[k] };
    }).sort((a, b) => b.minutes - a.minutes);
    const top = rows.length ? rows[0].minutes : 1;
    $('#subject-bars').innerHTML = rows.length ? rows.map((r) => `<div class="sb-row"><span>${esc(r.name)}</span>
      <div class="sb-track"><div class="sb-fill" style="width:${(r.minutes / top) * 100}%;background:${esc(r.color)}"></div></div>
      <span class="sb-val">${Stats.formatMinutes(r.minutes)}</span></div>`).join('') : `<p class="muted">${subjPeriod === 'all' ? '타이머로 집중하면 여기에 쌓여요.' : subjPeriod === 'week' ? '최근 7일 동안의 기록이 없어요.' : '이번 달 기록이 아직 없어요.'}</p>`;

    const sorted = st.sessions.slice().sort((a, b) => b.endedAt - a.endedAt);
    const recent = sorted.slice(0, sessionLimit);
    const more = sorted.length - recent.length;
    $('#session-list').innerHTML = recent.length ? recent.map((s) => {
      const sub = subjectById(s.subjectId);
      const d = new Date(s.endedAt);
      let label = s.manual && s.label === '직접 기록' ? '' : s.label;
      // 범위에서 시작한 기록은 이름이 ‘과목 · 항목’이라, 앞에 적힌 과목 이름과 겹치지 않게 뒤쪽만 보여 준다
      if (label && sub && label.startsWith(sub.name + ' · ')) label = label.slice(sub.name.length + 3);
      return `<li><span class="sl-what">${sub ? `<i class="dot" style="background:${esc(sub.color)}"></i>${esc(sub.name)}` : '과목 없음'}${s.kind === 'done' ? ' <span class="sl-tag">완료</span>' : s.manual ? ' <span class="sl-tag">직접</span>' : s.kind === 'stopwatch' ? ' <span class="sl-tag">스톱워치</span>' : ''}${label ? ` <span class="muted">· ${esc(label)}</span>` : ''}</span>
        <span class="muted sl-when">${d.getMonth() + 1}/${d.getDate()}${!Stats.sessionSpan(s) ? '' : ` ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`} · ${Stats.formatMinutes(s.minutes)}</span>
        <button class="icon-btn" data-del-session="${esc(s.id)}" aria-label="이 기록 삭제" title="기록 삭제">${ic('x')}</button></li>`;
    }).join('') + (more > 0 ? `<li class="sl-more"><button class="btn link" type="button" data-more-sessions>이전 기록 더 보기 (${more}개)</button></li>` : '')
      : '<li class="empty">아직 기록이 없어요. 타이머로 집중하거나 <button class="btn link inline" type="button" data-log-open>직접 기록</button>해 보세요.</li>';
  }
  let sessionLimit = 10;

  let subjPeriod = 'month';
  $('#subj-period').addEventListener('click', (e) => {
    const b = e.target.closest('[data-period]');
    if (!b) return;
    subjPeriod = b.dataset.period;
    renderStats();
  });

  /* 공부 달력: 날마다 공부한 만큼 진하게, 날짜를 누르면 그날 과목별 시간 */
  let calYM = null; // [연, 월(0~11)] — null이면 이번 달
  let calPick = null; // 고른 날 'YYYY-MM-DD'
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  function renderCalendar() {
    const st = store.get();
    const t = new Date(dayNow());
    const [y, m] = calYM || [t.getFullYear(), t.getMonth()];
    const cal = Stats.monthCalendar(st.sessions, y, m);
    const tk = todayKey();
    $('#cal-title').textContent = `${y}년 ${m + 1}월`;
    $('#cal-next').disabled = y > t.getFullYear() || (y === t.getFullYear() && m >= t.getMonth());
    $('#cal-grid').innerHTML = '<span class="cal-cell blank"></span>'.repeat(cal.lead) + cal.days.map((d) => {
      const future = d.key > tk;
      return `<button type="button" class="cal-cell lv${d.level}${d.key === tk ? ' today' : ''}${future ? ' future' : ''}${d.key === calPick ? ' picked' : ''}" data-cal="${d.key}" aria-label="${m + 1}월 ${d.day}일 ${d.minutes ? Stats.formatMinutes(d.minutes) : '기록 없음'}"${future ? ' disabled' : ''}><i aria-hidden="true"></i><b>${d.day}</b></button>`;
    }).join('');
    $('#cal-sum').textContent = cal.studied ? `공부한 날 ${cal.studied}일 · 최고 ${Stats.formatMinutes(cal.best)}` : '이달에는 기록이 없어요';
    const ym = `${y}-${String(m + 1).padStart(2, '0')}`;
    const key = calPick && calPick.startsWith(ym) ? calPick : (y === t.getFullYear() && m === t.getMonth() ? tk : null);
    const det = $('#cal-detail');
    if (!key) { det.textContent = '날짜를 누르면 그날 공부한 과목을 볼 수 있어요.'; det.classList.add('muted'); return; }
    det.classList.remove('muted');
    const list = st.sessions.filter((x) => Stats.dayKey(x.endedAt) === key);
    const sum = list.reduce((a, x) => a + x.minutes, 0);
    const bySub = Stats.minutesBySubject(list);
    const dd = new Date(key + 'T12:00');
    const parts = Object.keys(bySub).sort((a, b) => bySub[b] - bySub[a]).map((k) => { const sb = subjectById(k); return `<i class="dot" style="background:${esc(sb ? sb.color : 'var(--muted)')}"></i>${esc(sb ? sb.name : '과목 없음')} ${Stats.formatMinutes(bySub[k])}`; });
    det.innerHTML = `<p class="cal-day"><b>${dd.getMonth() + 1}월 ${dd.getDate()}일 (${WEEK[dd.getDay()]})${key === tk ? ' · 오늘' : ''}</b> ` +
      (sum ? `${Stats.formatMinutes(sum)}<span class="muted"> · ${parts.join(', ')}</span>` : '<span class="muted">공부 기록이 없어요</span>') + '</p>' +
      timetableHTML(st.sessions, key);
  }

  // 하루 시간표: 한 줄이 한 시간, 한 칸이 10분 (스터디 플래너처럼). 과목 색으로 칠한다
  function hhmm(t, key) {
    const d = new Date(t);
    // 자정에 끝난 기록은 '24:00'으로. 하루 시작 시각을 새벽으로 옮겼으면 그 시각 그대로(예: 4:00)
    return (Stats.dayKey(t) === key || Stats.dayOffset() ? d.getHours() : 24) + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function timetableHTML(sessions, key) {
    const tl = Stats.dayTimeline(sessions, key);
    const fm = Stats.formatMinutes;
    const share = `<span class="tt-links">${window.RecapDay ? `<button type="button" class="btn link tt-share" data-recap-day="${key}">리캡</button>` : ''}<button type="button" class="btn link tt-share" data-tt-open="${key}">타임테이블</button><button type="button" class="btn link tt-share" data-share-day="${key}">인증 이미지</button></span>`;
    if (!tl.hours.length) return tl.untimed ? `<div class="tt-foot"><span class="muted small">시각 없는 기록 ${fm(tl.untimed)}(직접 기록·끝낸 할 일)은 시간표에 안 나와요.</span>${share}</div>` : '';
    const color = (sid) => { const sb = sid && subjectById(sid); return sb ? sb.color : 'var(--muted)'; };
    const from = hhmm(tl.start, key), to = hhmm(tl.end, key);
    const rows = tl.hours.map((h) => `<div class="tt-row"><span class="tt-h">${h.hour}</span><div class="tt-bar">${h.segs.map((g) =>
      `<i style="left:${((g.from / 60) * 100).toFixed(2)}%;width:${(((g.to - g.from) / 60) * 100).toFixed(2)}%;background:${esc(color(g.subjectId))}"></i>`).join('')}</div></div>`).join('');
    return `<div class="tt" id="cal-tt" role="img" aria-label="공부 시간표: ${from}부터 ${to}까지, 공부 ${fm(tl.timed)}">` +
      `<div class="tt-row tt-head" aria-hidden="true"><span class="tt-h"></span><div class="tt-ticks"><span>10</span><span>20</span><span>30</span><span>40</span><span>50</span></div></div>${rows}</div>` +
      `<div class="tt-foot"><span class="muted small">${from} ~ ${to}${tl.untimed ? ` · 직접 기록 ${fm(tl.untimed)}은 시간표 밖` : ''}</span>${share}</div>`;
  }

  /* ---------- 공부 인증 이미지 (인스타 스토리 크기) ---------- */
  function shareData(key) {
    const st = store.get();
    const list = st.sessions.filter((x) => Stats.dayKey(x.endedAt) === key);
    const total = list.reduce((a, x) => a + x.minutes, 0);
    const by = Stats.minutesBySubject(list);
    const colorOf = (sid) => { const sb = sid && subjectById(sid); return sb && /^#[0-9a-f]{3,8}$/i.test(sb.color || '') ? sb.color : '#8f8f8f'; };
    const subjects = Object.keys(by).sort((a, b) => by[b] - by[a]).map((k) => { const sb = subjectById(k); return { name: sb ? sb.name : '과목 없음', color: colorOf(k), minutes: by[k] }; });
    const tl = Stats.dayTimeline(st.sessions, key);
    const dd = new Date(key + 'T12:00');
    const goal = goalOf(st.settings, key);
    const isToday = key === todayKey();
    const ex = isToday ? nextExam() : null;
    const dday = ex && ex.date ? Scope.examLabel(ex, st.topics, now()) : '';
    const track = goal ? Scope.pawnRank(Math.min(100, (total / goal) * 100)) : ex ? Scope.pawnRank(Scope.progressOf(st.topics, ex, now()).pct) : Scope.pawnRank(0);
    return {
      title: isToday ? '오늘의 공부' : `${dd.getMonth() + 1}월 ${dd.getDate()}일의 공부`,
      date: `${dd.getFullYear()}. ${dd.getMonth() + 1}. ${dd.getDate()}. (${WEEK[dd.getDay()]})`,
      total, goal, subjects, timeline: tl, colorOf, track,
      range: tl.hours.length ? `${hhmm(tl.start, key)} ~ ${hhmm(tl.end, key)}` : '',
      exam: dday ? { name: ex.name, dday } : null,
    };
  }
  let shareURL = null, shareFile = null, shareReturn = null, shareSeq = 0;
  // key: 'YYYY-MM-DD'(그날 공부) 또는 { render: async () => canvas, name: 파일 이름 } (겨울방학 결산 등, js/season.js)
  async function openShare(key) {
    if (!window.StudyCard) return;
    const spec = key && typeof key === 'object' ? key : null;
    const seq = ++shareSeq;
    const dlg = $('#share-dlg'), img = $('#share-img'), save = $('#share-save');
    if (dlg.hidden) shareReturn = document.activeElement;
    img.hidden = true;
    $('#share-wait').hidden = false;
    $('#share-send').hidden = true;
    save.removeAttribute('href');
    save.classList.add('disabled');
    dlg.hidden = false;
    $('#share-close').focus();
    let blob = null;
    try {
      const canvas = spec ? await spec.render() : await StudyCard.render(shareData(key));
      blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    } catch (e) { blob = null; }
    if (seq !== shareSeq || dlg.hidden) return;
    if (!blob) { closeShare(); toast('이미지를 만들지 못했어요'); return; }
    if (shareURL) URL.revokeObjectURL(shareURL);
    shareURL = URL.createObjectURL(blob);
    const name = spec ? spec.name : `studypromotion-${key}.png`;
    try { shareFile = new File([blob], name, { type: 'image/png' }); } catch (e) { shareFile = null; }
    img.src = shareURL;
    img.hidden = false;
    $('#share-wait').hidden = true;
    save.href = shareURL;
    save.download = name;
    save.classList.remove('disabled');
    let can = false;
    try { can = !!(shareFile && navigator.canShare && navigator.canShare({ files: [shareFile] })); } catch (e) { can = false; }
    $('#share-send').hidden = !can;
  }
  function closeShare() {
    shareSeq++;
    $('#share-dlg').hidden = true;
    if (shareReturn && document.contains(shareReturn)) { try { shareReturn.focus(); } catch (e) { /* 무시 */ } }
    shareReturn = null;
  }
  $('#cal-detail').addEventListener('click', (e) => {
    const b = e.target.closest('[data-share-day]');
    if (b) return openShare(b.dataset.shareDay);
    const r = e.target.closest('[data-recap-day]'); // 그날 하루 리캡 (5.1, js/recapday.js)
    if (r && window.RecapDay) window.RecapDay.open(r.dataset.recapDay);
  });
  $('#share-close').addEventListener('click', closeShare);
  $('#share-dlg').addEventListener('click', (e) => { if (e.target.id === 'share-dlg') closeShare(); });
  $('#share-dlg').addEventListener('keydown', (e) => { if (e.key === 'Escape') closeShare(); });
  $('#share-send').addEventListener('click', async () => {
    if (!shareFile) return;
    try { await navigator.share({ files: [shareFile], title: '스터디 프로모션 · 공부 인증' }); } catch (e) { /* 취소하면 그대로 */ }
  });
  function shiftCalendar(delta) {
    const t = new Date(dayNow());
    const [y, m] = calYM || [t.getFullYear(), t.getMonth()];
    const d = new Date(y, m + delta, 1);
    calYM = d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth() ? null : [d.getFullYear(), d.getMonth()];
    renderCalendar();
  }
  $('#cal-prev').addEventListener('click', () => shiftCalendar(-1));
  $('#cal-next').addEventListener('click', () => shiftCalendar(1));
  $('#cal-grid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cal]');
    if (!b || b.disabled) return;
    calPick = b.dataset.cal;
    renderCalendar();
  });

  $('#session-list').addEventListener('click', async (e) => {
    if (e.target.closest('[data-more-sessions]')) { sessionLimit += 30; renderStats(); return; }
    const b = e.target.closest('[data-del-session]');
    if (!b) return;
    const id = b.dataset.delSession;
    const s = store.get().sessions.find((x) => x.id === id);
    if (!s) return;
    const d = new Date(s.endedAt);
    store.update((st) => { st.sessions = st.sessions.filter((x) => x.id !== id); });
    toast(`${d.getMonth() + 1}/${d.getDate()} ${Stats.formatMinutes(s.minutes)} 기록을 지웠어요`, { action: '되돌리기', onAction: () => store.update((st) => { if (!st.sessions.some((x) => x.id === id)) st.sessions.push(s); }) });
  });

  /* ---------- 공부 시간 직접 기록 (학원·독서실·인강 등) ----------
     두 가지로 적는다: ‘몇 시부터 몇 시까지’(타임테이블의 그 시간에 칠해진다) / ‘공부한 시간만’(시각 없이 분만, 칸에는 안 칠해진다)
     시각으로 적은 기록: { manual: true, startAt, endedAt, minutes } — 하루 경계를 넘으면 스톱워치처럼 날마다 나눠 남긴다 */
  let logReturnFocus = null;
  let logMode = 'dur';
  let logEdit = null; // 고치는 중인 기록 { id, from, to(처음 시각), desc } (새로 적을 때는 null)
  const LOG_DESC = {
    time: '공부한 시각을 적으면 타임테이블의 그 시간에 칠해지고, 통계와 목표에도 함께 들어가요.',
    dur: '타이머 없이 공부한 시간(학원·독서실·인강 등)을 적어 두면 통계와 목표에 함께 들어가요. 시각을 모르면 이렇게 적고, 타임테이블 칸에는 안 칠해져요.',
  };
  const pad2 = (n) => String(n).padStart(2, '0');
  const clockLabel = (t) => { const d = new Date(t); return d.getHours() + ':' + pad2(d.getMinutes()); };
  function setLogMode(mode) {
    logMode = mode === 'time' ? 'time' : 'dur';
    $$('[data-log-mode]').forEach((b) => { const on = b.dataset.logMode === logMode; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    $('#log-clock').hidden = logMode !== 'time';
    $('#log-dur').hidden = logMode === 'time';
    $('#log-desc').textContent = logEdit ? logEdit.desc : LOG_DESC[logMode];
    $$('#log-quick [data-min]').forEach((x) => x.classList.remove('active'));
    renderLogSum();
  }
  // 이미 있는 기록이 어떻게 남은 것인지 (기록 창 설명에 쓴다)
  function recordKind(s) {
    if (s.kind === 'stopwatch') return '스톱워치로 잰';
    if (s.lock) return '폰 잠금으로 잰';
    if (s.manual) return '직접 적은';
    return '집중 타이머로 잰';
  }
  // 시각 입력칸에 t를 적는다 (그날 끝에 딱 맞으면 24:00)
  function putClock(hSel, mSel, t, day) {
    const d = new Date(t);
    $(hSel).value = t === logDayRange(day)[1] && !Stats.dayOffset() ? 24 : d.getHours();
    $(mSel).value = pad2(d.getMinutes());
  }
  // opts.mode: 'time'이면 시각으로 적기, opts.day: 공부 날짜(기본 오늘), opts.start: 시작 시각(ms, 타임테이블에서 누른 칸)
  // opts.edit: 이미 있는 기록의 id → 그 기록 창 (과목·시각·메모 고치기, 지우기). 타임테이블에서 칠해진 칸을 누르면 이것으로 연다
  function openLog(opts) {
    opts = opts || {};
    const rec = opts.edit ? store.get().sessions.find((x) => x.id === opts.edit) : null;
    const span = rec ? Stats.sessionSpan(rec) : null;
    if (opts.edit && !span) return false; // 지워졌거나 시각 없는 기록
    logReturnFocus = document.activeElement;
    logEdit = null;
    const sid = rec ? (rec.subjectId && subjectById(rec.subjectId) ? rec.subjectId : '')
      : opts.subjectId && subjectById(opts.subjectId) ? opts.subjectId : timer.subjectId && subjectById(timer.subjectId) ? timer.subjectId : '';
    $('#log-subject').innerHTML = subjectOptions(sid, true);
    ['#log-h', '#log-m', '#log-sh', '#log-sm', '#log-eh', '#log-em'].forEach((sel) => { $(sel).value = ''; });
    const tk = todayKey();
    const day0 = rec ? Stats.dayKey(rec.endedAt) : opts.day;
    $('#log-date').value = day0 && /^\d{4}-\d{2}-\d{2}$/.test(day0) && day0 <= tk ? day0 : tk;
    $('#log-date').max = tk;
    $('#log-label').value = rec ? (rec.manual && rec.label === '직접 기록' ? '' : rec.label || '') : opts.label || '';
    $('#log-title').textContent = rec ? '공부 기록' : '공부 시간 직접 기록';
    $('#log-ok').textContent = rec ? '저장' : '기록하기';
    $('#log-del').hidden = !rec;
    $('#log-form .log-mode').hidden = !!rec;
    if (rec) {
      // 하루 경계에서 나눈 기록은 끝이 그날 끝 1ms 전이라 1ms 뒤로 밀어 본다 (23:30 ~ 24:00이 23:29로 보이지 않게)
      const day = $('#log-date').value, edge = span[1] === logDayRange(day)[1] - 1 ? 1 : 0;
      putClock('#log-sh', '#log-sm', span[0] + edge, day);
      putClock('#log-eh', '#log-em', span[1] + edge, day);
      const c = readClock();
      logEdit = { id: rec.id, from: c.from, to: c.to, desc: `${recordKind(rec)} 기록이에요. 과목·시각·메모를 고치거나 기록을 지울 수 있어요.` };
      setLogMode('time');
      $('#log-dlg').hidden = false;
      $('#log-ok').focus();
      return true;
    }
    if (opts.start > 0) {
      // 누른 칸부터 한 시간 (일정이 있으면 일정 끝까지. 지금이나 그날 끝을 넘지 않게)
      const day = $('#log-date').value, end = Math.min(opts.end > opts.start ? opts.end : opts.start + 3600000, Math.floor(now() / 60000) * 60000, logDayRange(day)[1]);
      const a = new Date(opts.start);
      $('#log-sh').value = a.getHours();
      $('#log-sm').value = pad2(a.getMinutes());
      if (end > opts.start) {
        const b = new Date(end);
        $('#log-eh').value = end === logDayRange(day)[1] && !Stats.dayOffset() ? 24 : b.getHours();
        $('#log-em').value = pad2(b.getMinutes());
      }
    }
    setLogMode(opts.mode);
    $('#log-dlg').hidden = false;
    $(logMode === 'time' ? (opts.start > 0 ? '#log-eh' : '#log-sh') : '#log-h').focus();
    return true;
  }
  function closeLog() {
    $('#log-dlg').hidden = true;
    logEdit = null;
    try { if (logReturnFocus && logReturnFocus.focus) logReturnFocus.focus(); } catch (e) { /* 무시 */ }
  }

  // 공부 날짜의 시작·끝 (하루 시작 시각 설정을 따른다)
  function logDayRange(day) {
    const [y, m, d] = day.split('-').map(Number), off = Stats.dayOffset();
    return [new Date(y, m - 1, d).getTime() + off, new Date(y, m - 1, d + 1).getTime() + off];
  }
  // 그 공부 날짜의 h시 m분이 실제로 언제인지. 하루 시작 시각을 새벽으로 옮겼으면 그 전 시각은 다음 날 새벽
  function clockAt(day, h, m) {
    const [y, mo, d] = day.split('-').map(Number);
    return new Date(y, mo - 1, d + (h < Math.round(Stats.dayOffset() / 3600000) ? 1 : 0), h, m).getTime();
  }
  function logDay() { const tk = todayKey(), v = $('#log-date').value; return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : tk; }
  // 적은 시작·끝 시각을 읽는다 → { from, to, min, split } 또는 { err, focus }
  // 끝이 시작보다 이르면 자정을 넘겨 공부한 것으로 본다 (예: 22:00 ~ 1:00). 12시간이 넘게 되면 잘못 적은 것으로
  function readClock() {
    const num = (sel, max) => { const v = $(sel).value.trim(); if (v === '') return null; const n = Number(v); return Number.isInteger(n) && n >= 0 && n <= max ? n : NaN; };
    const sh = num('#log-sh', 23), sm = num('#log-sm', 59), eh = num('#log-eh', 24), em = num('#log-em', 59);
    if (sh === null) return { err: '시작 시각을 적어 주세요', focus: '#log-sh' };
    if (eh === null) return { err: '끝 시각을 적어 주세요', focus: '#log-eh' };
    if ([sh, sm, eh, em].some(Number.isNaN) || (eh === 24 && em)) return { err: '시각을 바르게 적어 주세요 (0~23시, 0~59분)', focus: '#log-sh' };
    const day = logDay();
    const from = clockAt(day, sh, sm || 0);
    let to = clockAt(day, eh, em || 0);
    let wrapped = false;
    if (to <= from) { to = clockAt(day, eh, em || 0) + 864e5; wrapped = true; }
    const min = Math.round((to - from) / 60000);
    if (to === from + 864e5 || (wrapped && min > 12 * 60)) return { err: '끝 시각을 시작 시각보다 늦게 적어 주세요', focus: '#log-eh' };
    return { from, to, min, split: to > logDayRange(day)[1], day };
  }
  function clockText(c) {
    const end = c.to === logDayRange(c.day)[1] && !Stats.dayOffset() ? '24:00' : clockLabel(c.to);
    return `${clockLabel(c.from)} ~ ${c.split ? '다음 날 ' : ''}${end}`;
  }
  // 시각으로 적을 때 아래에 ‘14:00 ~ 15:30 · 1시간 30분’을 바로 보여 준다
  function renderLogSum() {
    const el = $('#log-sum');
    if (logMode !== 'time') { el.hidden = true; return; }
    const c = readClock();
    el.hidden = !!c.err && !$('#log-sh').value && !$('#log-eh').value;
    el.classList.toggle('bad', !!c.err);
    el.textContent = c.err ? (($('#log-sh').value && $('#log-eh').value) ? c.err : '시작과 끝 시각을 적으면 공부한 시간을 계산해요')
      : `${clockText(c)} · ${Stats.formatMinutes(c.min)}${c.split ? ' (날짜가 바뀌는 때에 나눠서 기록해요)' : ''}`;
  }
  // 이미 있는 기록이나 지금 재는 중인 시간과 겹치는지 (겹치는 분을 돌려줌). except: 고치는 중인 기록 id (자기 자신과는 겹친다고 하지 않는다)
  function logOverlaps(from, to, except) {
    const hits = [];
    for (const x of store.get().sessions) {
      if (except && x.id === except) continue;
      const sp = Stats.sessionSpan(x);
      if (!sp) continue;
      const o = Math.min(sp[1], to) - Math.max(sp[0], from);
      if (o >= 60000) hits.push({ subjectId: x.subjectId, from: sp[0], to: sp[1], min: Math.round(o / 60000) });
    }
    const lv = (window.Stopwatch && window.Stopwatch.live && window.Stopwatch.live()) || (window.App.timerLive && window.App.timerLive());
    if (lv) { const o = Math.min(lv.to, to) - Math.max(lv.from, from); if (o >= 60000) hits.push({ subjectId: lv.subjectId, from: lv.from, to: null, min: Math.round(o / 60000) }); }
    return hits.sort((a, b) => a.from - b.from);
  }
  // 하루 24시간이 넘게 되는지 (adds: { 'YYYY-MM-DD': 더할 분 }). 넘으면 알릴 글, 괜찮으면 ''
  // except: 고치는 중인 기록 id (그 기록이 이미 차지한 몫은 빼고 센다)
  function dayFull(adds, except) {
    const tk = todayKey(), sessions = except ? store.get().sessions.filter((x) => x.id !== except) : store.get().sessions;
    for (const k of Object.keys(adds).sort()) {
      const room = Stats.dayRoom(sessions, k);
      if (adds[k] <= room) continue;
      const name = k === tk ? '오늘' : `${+k.slice(5, 7)}/${+k.slice(8)}`;
      return room < 1 ? `${name}은 이미 24시간을 기록해서 더 적을 수 없어요` : `하루 24시간까지예요. ${name}은 ${Stats.formatMinutes(room)} 남았어요`;
    }
    return '';
  }
  // 시각으로 적은 공부가 날마다 몇 분인지 (recordClock처럼 하루 시작 시각에서 나눈다)
  function clockDays(from, to) {
    const out = {};
    for (let a = from; a < to;) {
      const k = Stats.dayKey(a), b = Math.min(to, logDayRange(k)[1]);
      out[k] = (out[k] || 0) + Math.round((b - a) / 60000);
      a = b;
    }
    return out;
  }
  // 시각으로 적은 공부를 기록한다. 하루 시작 시각에서 나눠 날마다 따로 남긴다
  function recordClock(c, subjectId, memo) {
    const parts = [];
    for (let a = c.from; a < c.to;) {
      const dayEnd = logDayRange(Stats.dayKey(a))[1];
      const b = Math.min(c.to, dayEnd);
      parts.push({ a, b, end: b === dayEnd });
      a = b;
    }
    const ids = parts.map(() => uid());
    store.update((st) => parts.forEach((p, i) => st.sessions.push({ id: ids[i], subjectId, minutes: Math.round((p.b - p.a) / 60000), startAt: p.a, endedAt: p.end ? p.b - 1 : p.b, label: memo || '직접 기록', manual: true })));
    return ids;
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-log-open]');
    if (!b) return;
    e.preventDefault();
    // 타임테이블에서 열면 보고 있는 날, 시각으로 적기
    openLog(b.dataset.logOpen === 'time' ? { mode: 'time', day: window.Timetable && window.Timetable.day } : {});
  });
  $('#log-cancel').addEventListener('click', closeLog);
  $('#log-dlg').addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLog(); });
  $('#log-dlg').addEventListener('click', (e) => {
    if (e.target === $('#log-dlg')) return closeLog();
    const m = e.target.closest('[data-log-mode]');
    if (m) setLogMode(m.dataset.logMode);
  });
  $('#log-quick').addEventListener('click', (e) => {
    const b = e.target.closest('[data-min]');
    if (!b) return;
    const m = +b.dataset.min;
    if (logMode === 'time') {
      // 시작을 적었으면 시작부터, 끝만 적었으면 끝까지, 아무것도 없으면 지금까지 (오늘일 때)
      const day = logDay();
      const has = (sel) => $(sel).value.trim() !== '';
      let from, to;
      if (has('#log-sh')) { from = clockAt(day, +$('#log-sh').value || 0, +$('#log-sm').value || 0); to = from + m * 60000; }
      else {
        to = has('#log-eh') ? clockAt(day, +$('#log-eh').value || 0, +$('#log-em').value || 0) : Math.min(Math.floor(now() / 300000) * 300000, logDayRange(day)[1]);
        from = to - m * 60000;
      }
      const a = new Date(from), z = new Date(to);
      $('#log-sh').value = a.getHours();
      $('#log-sm').value = pad2(a.getMinutes());
      $('#log-eh').value = to === logDayRange(day)[1] && !Stats.dayOffset() ? 24 : z.getHours();
      $('#log-em').value = pad2(z.getMinutes());
      renderLogSum();
    } else {
      $('#log-h').value = Math.floor(m / 60) || '';
      $('#log-m').value = m % 60 || '';
    }
    $$('#log-quick [data-min]').forEach((x) => x.classList.toggle('active', x === b));
  });
  ['#log-h', '#log-m', '#log-sh', '#log-sm', '#log-eh', '#log-em'].forEach((sel) => $(sel).addEventListener('input', () => { $$('#log-quick [data-min]').forEach((x) => x.classList.remove('active')); renderLogSum(); }));
  // 분 칸에 채워진 00은 누르면 비워서 지우지 않고 바로 새로 적게 한다.
  // 아무것도 안 적고 나가면 00으로 되돌린다 (빈칸도 0분으로 읽으니 계산은 같다)
  ['#log-sm', '#log-em'].forEach((sel) => {
    const el = $(sel);
    el.addEventListener('focus', () => {
      if (!/^0+$/.test(el.value.trim())) return;
      el.dataset.zero = el.value;
      el.value = '';
    });
    el.addEventListener('blur', () => {
      if (el.dataset.zero != null && el.value === '' && !el.validity.badInput) el.value = el.dataset.zero;
      delete el.dataset.zero;
    });
  });
  $('#log-date').addEventListener('change', renderLogSum);
  $('#log-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (logMode === 'time') return submitClock();
    const h = Math.max(0, parseInt($('#log-h').value, 10) || 0);
    const m = Math.max(0, parseInt($('#log-m').value, 10) || 0);
    const minutes = h * 60 + m;
    if (minutes < 1) { toast('공부한 시간을 적어 주세요'); $('#log-h').focus(); return; }
    const tk = todayKey();
    const day = /^\d{4}-\d{2}-\d{2}$/.test($('#log-date').value) ? $('#log-date').value : tk;
    if (day > tk) { toast('오늘 이후 날짜는 기록할 수 없어요'); $('#log-date').focus(); return; }
    const full = dayFull({ [day]: minutes });
    if (full) { toast(full); $('#log-h').focus(); return; }
    // 오늘이면 지금 시각, 지난 날이면 그날 저녁에 끝난 것으로 (날짜별 통계에 맞게 들어가도록)
    const endedAt = day === tk ? now() : new Date(day + 'T21:00').getTime();
    const memo = $('#log-label').value.trim();
    const subjectId = $('#log-subject').value || null;
    store.update((st) => st.sessions.push({ id: uid(), subjectId, minutes, endedAt, label: memo || '직접 기록', manual: true }));
    closeLog();
    toast(`${day === tk ? '오늘' : `${+day.slice(5, 7)}/${+day.slice(8)}`} ${Stats.formatMinutes(minutes)} 공부를 기록했어요`);
  });
  let clockBusy = false;
  async function submitClock() {
    if (clockBusy) return;
    const tk = todayKey();
    const day = logDay();
    if (day > tk) { toast('오늘 이후 날짜는 기록할 수 없어요'); $('#log-date').focus(); return; }
    const c = readClock();
    if (c.err) { toast(c.err); $(c.focus).focus(); return; }
    const edit = logEdit;
    const moved = !edit || c.from !== edit.from || c.to !== edit.to; // 고칠 때 시각을 바꿨는지
    if (moved && c.to > now()) { toast('아직 오지 않은 시각이에요. 지금까지 공부한 시간만 적을 수 있어요'); $('#log-eh').focus(); return; }
    // 하루 24시간까지 (고치는 기록은 자기 몫을 빼고 센다)
    const full = moved ? dayFull(clockDays(c.from, c.to), edit && edit.id) : '';
    if (full) { toast(full); $('#log-sh').focus(); return; }
    const subjectId = $('#log-subject').value || null;
    const memo = $('#log-label').value.trim();
    const hits = moved ? logOverlaps(c.from, c.to, edit && edit.id) : [];
    if (hits.length) {
      // 같은 시간에 두 가지를 공부할 수는 없으니, 겹치면 한 번 묻는다 (겹친 시간은 두 번 세어진다)
      const list = hits.slice(0, 3).map((h) => { const sub = subjectById(h.subjectId); return `${sub ? sub.name : '과목 없음'} ${clockLabel(h.from)} ~ ${h.to ? clockLabel(h.to) : '지금'}`; }).join('\n');
      const sum = hits.reduce((a, h) => a + h.min, 0);
      clockBusy = true;
      const ok = await ask(`그 시간에 이미 공부 기록이 있어요.\n${list}${hits.length > 3 ? `\n외 ${hits.length - 3}개` : ''}\n\n그래도 기록하면 겹치는 ${Stats.formatMinutes(sum)}은 두 번 세어져요.`, { ok: '그래도 기록하기', cancel: '시각 고치기' });
      clockBusy = false;
      if (!ok) { $('#log-sh').focus(); return; }
    }
    if (edit) return saveEdit(edit, c, moved, subjectId, memo);
    recordClock(c, subjectId, memo);
    closeLog();
    const dayName = day === tk ? '오늘' : `${+day.slice(5, 7)}/${+day.slice(8)}`;
    toast(`${dayName} ${clockText(c)} ${Stats.formatMinutes(c.min)} 공부를 기록했어요`, currentView !== 'timetable' && window.Timetable ? { action: '타임테이블', onAction: () => window.Timetable.open(day) } : undefined);
  }

  // 기록 창에서 고친 것을 저장한다. 시각을 안 바꿨으면 과목·메모만 바꾸고 잰 시각은 그대로 둔다.
  // 시각을 바꿨으면 그 기록의 시각과 분을 고친다 (스톱워치·타이머로 잰 기록도 종류는 그대로). 하루 경계를 넘으면 recordClock처럼 나눈다
  function saveEdit(edit, c, moved, subjectId, memo) {
    const old = store.get().sessions.find((x) => x.id === edit.id);
    if (!old) { closeLog(); toast('이미 지워진 기록이에요'); return; }
    const before = JSON.parse(JSON.stringify(old));
    const memo0 = before.manual && before.label === '직접 기록' ? '' : before.label || '';
    const extra = [];
    store.update((st) => {
      const s = st.sessions.find((x) => x.id === edit.id);
      if (!s) return;
      s.subjectId = subjectId;
      if (memo !== memo0) s.label = memo || (s.manual ? '직접 기록' : null);
      if (!moved) return;
      const parts = [];
      for (let a = c.from; a < c.to;) {
        const dayEnd = logDayRange(Stats.dayKey(a))[1];
        const b = Math.min(c.to, dayEnd);
        parts.push({ a, b, end: b === dayEnd });
        a = b;
      }
      const fit = (x, p) => {
        x.minutes = Math.round((p.b - p.a) / 60000);
        x.endedAt = p.end ? p.b - 1 : p.b;
        if (x.manual) x.startAt = p.a;
        if (x.sec > 0) x.sec = x.minutes * 60;
        return x;
      };
      const base = JSON.parse(JSON.stringify(s));
      fit(s, parts[0]);
      parts.slice(1).forEach((p) => { const x = fit(Object.assign({}, base, { id: uid() }), p); extra.push(x.id); st.sessions.push(x); });
    });
    closeLog();
    toast('기록을 고쳤어요', { action: '되돌리기', onAction: () => store.update((st) => {
      st.sessions = st.sessions.filter((x) => !extra.includes(x.id));
      const i = st.sessions.findIndex((x) => x.id === before.id);
      if (i >= 0) st.sessions[i] = before; else st.sessions.push(before);
    }) });
  }
  // 기록 창의 ‘지우기’: 목록의 ✕처럼 바로 지우고 되돌리기를 준다
  function deleteEdit() {
    const edit = logEdit;
    const s = edit && store.get().sessions.find((x) => x.id === edit.id);
    closeLog();
    if (!s) return;
    const d = new Date(s.endedAt - Stats.dayOffset());
    store.update((st) => { st.sessions = st.sessions.filter((x) => x.id !== s.id); });
    toast(`${d.getMonth() + 1}/${d.getDate()} ${Stats.formatMinutes(s.minutes)} 기록을 지웠어요`, { action: '되돌리기', onAction: () => store.update((st) => { if (!st.sessions.some((x) => x.id === s.id)) st.sessions.push(s); }) });
  }
  $('#log-del').addEventListener('click', deleteEdit);

  /* ---------- 계정·설정 ---------- */
  function renderAccount() {
    const set = store.get().settings;
    if (document.activeElement.closest('#settings-form') == null) {
      $('#set-goal').value = set.dailyGoalMin;
      $('#set-focus').value = set.focusMin;
      $('#set-break').value = set.breakMin;
      $('#set-awake').checked = set.keepAwake !== false;
      $('#set-daystart').value = String(Math.max(0, Math.min(6, +set.dayStartHour || 0)));
    }
  }

  /* ---------- 앱 소개 ---------- */
  const APP_VERSION = '5.6';
  const APP_DATE = '2026년 12월 30일';
  let aboutTimer = null;
  function stopAboutTrack() { clearInterval(aboutTimer); aboutTimer = null; }
  /* 업데이트 소식: 위에 큰 버전(앞자리 4·3·2) 탭, 그 아래 고른 큰 버전이 된 까닭(index.html #ver-majors)과 버전 칩.
     index.html의 <section class="ver">마다 칩이 하나씩 생기고, 처음엔 지금 버전이 든 큰 버전과 지금 버전을 보여 준다 (v4.7) */
  const verSecs = $$('#about-news .ver');
  const verMajor = (v) => String(v).split('.')[0];
  const verGroups = [];
  verSecs.forEach((x) => {
    const m = verMajor(x.dataset.ver);
    let g = verGroups.find((y) => y.m === m);
    if (!g) verGroups.push((g = { m, list: [] }));
    g.list.push(x);
  });
  // '2026년 11월 19일' 두 개 → '11월 19일 ~ 29일' (달이 다르면 '11월 30일 ~ 12월 2일', 해가 다르면 해까지)
  function verRange(g) {
    const p = (d) => { const m = /(\d+)년\s*(\d+)월\s*(\d+)일/.exec(d || ''); return m ? { y: m[1], mo: m[2], d: m[3] } : null; };
    const a = p(g.list[g.list.length - 1].dataset.date), z = p(g.list[0].dataset.date);
    if (!a || !z) return '';
    const md = (x) => `${x.mo}월 ${x.d}일`;
    if (a.y !== z.y) return `${a.y}년 ${md(a)} ~ ${z.y}년 ${md(z)}`;
    if (a.mo === z.mo && a.d === z.d) return md(a);
    return `${md(a)} ~ ${a.mo === z.mo ? z.d + '일' : md(z)}`;
  }
  // 큰 버전이 된 까닭 한 줄 (없으면 횟수·기간만)
  function verWhy(m) {
    const li = $$('#ver-majors [data-major]').find((x) => x.dataset.major === m);
    if (!li) return '';
    const b = li.querySelector('b');
    const title = b ? b.textContent.trim() : '';
    const rest = li.textContent.replace(title, '').trim();
    return (title ? `<b class="ver-why-t">${esc(title)}</b>` : '') + (rest ? `<span class="ver-why-d">${esc(rest)}</span>` : '');
  }
  let verOpen = ''; // 고른 큰 버전
  function openVerGroup(m) {
    verOpen = m;
    $$('#ver-tabs [data-ver-major]').forEach((b) => {
      const on = b.dataset.verMajor === m;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    $$('#ver-tabs .ver-grp').forEach((g) => { g.hidden = g.dataset.major !== m; });
  }
  function showVer(v) {
    if (!verSecs.some((x) => x.dataset.ver === v)) v = verSecs.length ? verSecs[0].dataset.ver : '';
    if (verMajor(v) !== verOpen) openVerGroup(verMajor(v));
    verSecs.forEach((x) => { x.hidden = x.dataset.ver !== v; });
    $$('#ver-tabs [data-ver-tab]').forEach((b) => {
      const on = b.dataset.verTab === v;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
  }
  if (verSecs.length) {
    const latest = verSecs[0].dataset.ver;
    $('#ver-tabs').innerHTML = `<div class="seg ver-majors" role="tablist" aria-label="큰 버전 고르기">`
      + verGroups.map((g) => `<button type="button" class="seg-btn" role="tab" data-ver-major="${esc(g.m)}" id="ver-major-${esc(g.m)}" aria-controls="ver-grp-${esc(g.m)}">버전 ${esc(g.m)}</button>`).join('')
      + '</div>'
      + verGroups.map((g) => `<div class="ver-grp" data-major="${esc(g.m)}" id="ver-grp-${esc(g.m)}" role="tabpanel" aria-labelledby="ver-major-${esc(g.m)}" hidden>`
        + `<div class="ver-why">${verWhy(g.m)}<span class="ver-why-n">업데이트 ${g.list.length}번 · ${esc(verRange(g))}</span></div>`
        + `<div class="ver-tabs" role="tablist" aria-label="버전 ${esc(g.m)} 안에서 버전 고르기">`
        + g.list.map((x) => { const v = x.dataset.ver; const top = v === latest; return `<button type="button" class="chip" role="tab" data-ver-tab="${esc(v)}" aria-label="버전 ${esc(v)}${top ? ' (최신)' : ''}">${esc(v)}${top ? '<span class="ver-new">최신</span>' : ''}</button>`; }).join('')
        + '</div></div>').join('');
    verSecs.forEach((x) => {
      x.setAttribute('role', 'tabpanel');
      x.setAttribute('aria-label', `버전 ${x.dataset.ver}에서 달라진 점`);
      x.insertAdjacentHTML('afterbegin', `<p class="ver-when"><b>버전 ${esc(x.dataset.ver)}</b><span class="muted"> · ${esc(x.dataset.date)} 업데이트</span></p>`);
    });
    // 큰 버전 탭을 누르면 그 큰 버전에서 가장 새 버전을 보여 준다
    const pickMajor = (m) => { const g = verGroups.find((y) => y.m === m); if (g) showVer(g.list[0].dataset.ver); };
    $('#ver-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-ver-tab]');
      if (b) { showVer(b.dataset.verTab); return; }
      const t = e.target.closest('[data-ver-major]');
      if (t && t.dataset.verMajor !== verOpen) pickMajor(t.dataset.verMajor);
    });
    $('#ver-tabs').addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const box = e.target.closest('[role="tablist"]');
      const list = box ? Array.from(box.querySelectorAll('[data-ver-tab], [data-ver-major]')) : [];
      const i = list.indexOf(document.activeElement);
      if (i < 0) return;
      const n = list[i + (e.key === 'ArrowRight' ? 1 : -1)];
      if (!n) return;
      e.preventDefault();
      if (n.dataset.verMajor) pickMajor(n.dataset.verMajor); else showVer(n.dataset.verTab);
      n.focus();
    });
    showVer(APP_VERSION);
  }
  // 업데이트 알림의 ‘달라진 점’: 앱 소개의 업데이트 소식으로 가서 이번 버전을 보여 준다
  function openNews() {
    go('about');
    showVer(APP_VERSION);
    const el = $('#news-panel');
    if (el) el.scrollIntoView({ block: 'start' });
  }

  function renderAbout() {
    $('#app-version').textContent = `버전 ${APP_VERSION} · ${APP_DATE}`;
    if (aboutTimer) return;
    // 폰이 한 칸씩 전진해 끝 칸에서 퀸으로 승급하는 모습을 되풀이
    let step = 0;
    const draw = () => { $('#about-track').innerHTML = pawnTrack(step >= 7 ? 100 : Math.ceil((step / 7) * 100)); };
    draw();
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { step = 7; draw(); return; }
    aboutTimer = setInterval(() => {
      if (document.hidden) return;
      step = step >= 10 ? 0 : step + 1; // 7 = 퀸, 8~10 잠시 머묾
      draw();
    }, 650);
  }

  $('#mg-edit').addEventListener('click', () => {
    const f = $('#mg-form');
    f.hidden = !f.hidden;
    const cur = store.get().settings.monthlyGoalMin || 0;
    $('#mg-input').value = cur ? Math.round(cur / 60) : '';
    if (!f.hidden) $('#mg-input').focus();
  });
  $('#mg-cancel').addEventListener('click', () => { $('#mg-form').hidden = true; });
  $('#mg-form').addEventListener('submit', (e) => {
    e.preventDefault();
    let h = parseInt($('#mg-input').value, 10);
    h = isNaN(h) ? 0 : Math.min(744, Math.max(0, h));
    store.update((st) => { st.settings.monthlyGoalMin = h * 60; });
    $('#mg-form').hidden = true;
    renderStats();
    toast(h ? `월 목표를 ${h}시간으로 정했어요` : '월 목표를 지웠어요');
  });

  $('#settings-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const clamp = (v, lo, hi, d) => { v = parseInt(v, 10); return isNaN(v) ? d : Math.min(hi, Math.max(lo, v)); };
    store.update((st) => {
      st.settings.dailyGoalMin = clamp($('#set-goal').value, 10, 1440, 120);
      st.settings.focusMin = clamp($('#set-focus').value, 1, LEN_MAX.focus, 25);
      st.settings.breakMin = clamp($('#set-break').value, 1, LEN_MAX.break, 5);
      st.settings.keepAwake = $('#set-awake').checked;
      st.settings.dayStartHour = clamp($('#set-daystart').value, 0, 6, 0);
    });
    if (!store.get().settings.keepAwake) releaseAwake(); else if (timer.running) keepAwake();
    if (!timerBusy()) setMode(timer.mode); // 하던 타이머(일시정지 포함)는 그대로 두고, 새 시간은 다음 타이머부터
    $('#set-goal').blur();
    renderAccount();
    toast('설정을 저장했어요');
  });

  $('#export-btn').addEventListener('click', () => {
    const blob = new Blob([store.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `studypromotion-backup-${Stats.dateKey(now())}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  $('#import-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        if (!(await ask('지금 기록을 백업 파일 내용으로 바꿀까요?\n지금 기록은 자동 백업에 남겨 둬요.', { ok: '백업 파일로 바꾸기', danger: true }))) { e.target.value = ''; return; }
        store.importJSON(reader.result);
        setMode('focus');
        toast('백업을 불러왔어요');
      } catch (err) { toast('불러오기 실패: ' + err.message); }
      e.target.value = '';
    };
    reader.readAsText(file);
  });

  $('#reset-btn').addEventListener('click', async () => {
    if (!(await ask('모든 할 일, 기록, 카드가 삭제됩니다. 계속할까요?', { ok: '모두 삭제', danger: true }))) return;
    store.reset();
    if (window.AI && window.AI.clear) window.AI.clear(); // AI 도우미와 나눈 대화도 함께 지운다
    setMode('focus');
    toast('초기화했어요');
  });

  /* ---------- 렌더 ---------- */
  function render() {
    if (Features && !Features.viewOn(currentView)) return go('home'); // 지금 화면의 기능이 꺼졌으면(다른 기기에서 끈 경우 등) 홈으로
    if (currentView === 'layout') { if (window.Layout) window.Layout.render(); return; }
    if (currentView === 'home') { renderHome(); if (window.Stopwatch) window.Stopwatch.render(); if (window.Timetable) window.Timetable.render(); }
    else if (currentView === 'timetable') { if (window.Timetable) window.Timetable.render(); }
    else if (currentView === 'plan') renderPlan();
    else if (currentView === 'timer') { renderTimer(); if (window.Stopwatch) window.Stopwatch.render(); }
    else if (currentView === 'review') {
      if (!$('#deck-detail').hidden) renderDeckDetail();
      else if ($('#study').hidden) renderDecks();
    } else if (currentView === 'stats') renderStats();
    else if (currentView === 'group') { if (window.Group) window.Group.render(); }
    else if (currentView === 'season') { if (window.Season) window.Season.render(); }
    else if (currentView === 'match') { if (window.Match) window.Match.render(); }
    else if (currentView === 'school') { if (window.Play) window.Play.renderSchool(); }
    else if (currentView === 'clock') { if (window.Play) window.Play.renderClock(); }
    else if (currentView === 'routine') { if (window.Routine) window.Routine.render(); }
    else if (currentView === 'account') renderAccount();
    else if (currentView === 'about') renderAbout();
    else if (currentView === 'board' && window.Board) window.Board.render();
  }

  store.subscribe(() => { if (($('#study').hidden && $('#voice-study').hidden) || currentView !== 'review') render(); });

  // 오늘 공부 시간이 하루 목표를 넘는 순간 한 번 축하 (하루에 한 번만)
  const GOAL_KEY = 'studypromotion.goalDay';
  let goalSeen = { day: todayKey(), min: Stats.minutesOn(store.get().sessions, now()) };
  store.subscribe(() => {
    const day = todayKey();
    const min = Stats.minutesOn(store.get().sessions, now());
    const goal = goalOf(store.get().settings, day);
    const before = goalSeen.day === day ? goalSeen.min : 0;
    goalSeen = { day, min };
    if (!goal || before >= goal || min < goal) return;
    let done = null;
    try { done = localStorage.getItem(GOAL_KEY); } catch (e) { /* 무시 */ }
    if (done === day) return;
    try { localStorage.setItem(GOAL_KEY, day); } catch (e) { /* 무시 */ }
    setTimeout(() => {
      toast(`오늘 목표 ${Stats.formatMinutes(goal)} 달성! 오늘의 폰이 퀸이 됐어요 ♛`, { action: '인증 이미지', onAction: () => openShare(todayKey()) });
      try { if (navigator.vibrate) navigator.vibrate([80, 60, 80, 60, 160]); } catch (e) { /* 무시 */ }
    }, 2400); // 기록 알림을 먼저 보여 주고
  });

  // 자정이 지나면 화면 갱신
  let lastDay = todayKey();
  setInterval(() => { if (todayKey() !== lastDay) { lastDay = todayKey(); render(); } }, 60000);

  window.addEventListener('beforeunload', (e) => {
    if (timer.running && timer.mode === 'focus') { e.preventDefault(); e.returnValue = ''; }
  });

  /* ---------- 설치형 앱(PWA) ---------- */
  // installEvent·installApp은 위 '처음 안내'에 있다
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e;
    $('#install-btn').hidden = false;
    renderSetup();
  });
  $('#install-btn').addEventListener('click', () => { if (installEvent) installApp(); });
  window.addEventListener('appinstalled', () => { installEvent = null; installedNow = true; $('#install-btn').hidden = true; renderSetup(); toast('스터디 프로모션을 설치했어요'); });
  if (/^https?:$/.test(location.protocol) && 'serviceWorker' in navigator) {
    // 새 버전이 배포되면: 쓰는 중이 아니면 바로 새로고침, 쓰는 중이면 안내 띠
    let swReg = null;
    let hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    const busyNow = () => timer.running || !!(window.Lock && window.Lock.state) || !$('#ask').hidden || !!(window.Story && window.Story.isOpen) || !!(window.Ad && window.Ad.isOpen) ||
      (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName));
    const applyUpdate = () => {
      if (reloading) return;
      reloading = true;
      try { sessionStorage.setItem('studypromotion.updated', '1'); } catch (e) { /* 무시 */ }
      location.reload();
    };
    const onNewVersion = () => {
      if (!busyNow()) return applyUpdate();
      $('#update-bar').hidden = false;
    };
    $('#update-btn').addEventListener('click', applyUpdate);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) { hadController = true; return; } // 처음 설치일 때는 새로고침 안 함
      onNewVersion();
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => { swReg = r; }).catch(() => { /* 임베드 등 등록 불가 환경 */ });
    });
    const checkUpdate = () => { try { if (swReg && navigator.onLine !== false) swReg.update(); } catch (e) { /* 무시 */ } };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
    setInterval(checkUpdate, 15 * 60 * 1000);
    // 안내 띠가 떠 있을 때 타이머 등이 끝나면 조용히 적용
    setInterval(() => { if (!$('#update-bar').hidden && !busyNow() && document.visibilityState === 'hidden') applyUpdate(); }, 5000);
    try {
      if (sessionStorage.getItem('studypromotion.updated')) {
        sessionStorage.removeItem('studypromotion.updated');
        // 버전 번호가 그대로인 배포(이스터에그에 이름만 넣기 같은 조용한 업데이트)는 알리지 않는다.
        // 지난번에 연 버전은 js/backup.js가 studypromotion.appVersion에 적어 두고, 이 줄이 읽은 뒤에 새 버전으로 고친다.
        let lastVer = null;
        try { lastVer = localStorage.getItem('studypromotion.appVersion'); } catch (e) { /* 무시 */ }
        if (lastVer !== APP_VERSION) setTimeout(() => toast('새 버전으로 업데이트했어요', { action: '달라진 점', onAction: openNews }), 600);
      }
    } catch (e) { /* 무시 */ }
  }
  // 브라우저가 저장 공간을 정리할 때 데이터가 지워지지 않도록 요청
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* 무시 */ }

  // 화이트보드 항목에서 바로 타이머 시작
  // 집중 중에 다른 범위로 바꾸면, 그때까지 한 시간은 버리지 않고 기록할지 물어본다
  async function focusOn(opts) {
    if (!featOn('focus') && featOn('stopwatch') && window.Stopwatch) {
      const subj = opts.subjectName ? store.get().subjects.find((s) => s.name === opts.subjectName) : null;
      window.Stopwatch.showTab('sw');
      go('timer');
      return window.Stopwatch.start(subj ? subj.id : '', { label: opts.label || null, topicId: opts.topicId || null });
    }
    if (window.Stopwatch) window.Stopwatch.showTab('focus');
    if (timer.mode === 'focus' && timer.label === (opts.label || null) && timer.topicId === (opts.topicId || null) && (timer.running || timer.remaining < timer.total)) return go('timer'); // 같은 범위면 이어서
    const left = timer.running ? Math.max(0, Math.ceil((timer.endAt - now()) / 1000)) : timer.remaining;
    const doneMin = timer.mode === 'focus' ? Math.floor((timer.total - left) / 60) : 0;
    if (doneMin >= 1) {
      const ok = await ask(`지금 집중 중인 ${Stats.formatMinutes(doneMin)}을 기록하고\n'${opts.label || '새 범위'}'${Stats.josa(opts.label || '새 범위', '으로/로')} 새로 시작할까요?`, { ok: '기록하고 바꾸기', cancel: '그대로 두기' });
      if (!ok) return go('timer');
      if (timer.running) pauseTimer();
      recordFocus(doneMin, now());
      toast(`${Stats.formatMinutes(doneMin)} 기록했어요`);
    } else if (timer.running) pauseTimer();
    timer.label = opts.label || null;
    timer.topicId = opts.topicId || null;
    timer.taskId = null;
    const subj = opts.subjectName ? store.get().subjects.find((s) => s.name === opts.subjectName) : null;
    timer.subjectId = subj ? subj.id : '';
    timer.startedAt = 0;
    setMode('focus');
    go('timer');
  }
  $('#timer-topic-clear').addEventListener('click', () => { timer.label = null; timer.topicId = null; timer.taskId = null; saveTimer(); renderTimer(); });

  /* ---------- 화면 밝기(자동/밝게/어둡게) ---------- */
  const THEMES = ['auto', 'light', 'dark'];
  const THEME_LABEL = { auto: '자동', light: '밝게', dark: '어둡게' };
  // 글꼴마다 모양이 다른 기호 대신 직접 그린 아이콘
  const THEME_ICON = {
    auto: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2"/><path class="fill" d="M12 3.8a8.2 8.2 0 0 1 0 16.4z"/></svg>',
    light: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M5.4 18.6 7 17M17 7l1.6-1.6"/></svg>',
    dark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.6 14.6A8 8 0 1 1 9.4 4.4a6.4 6.4 0 0 0 10.2 10.2z"/></svg>',
  };
  function applyTheme(t) {
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    $('#theme-btn').title = '화면 밝기: ' + THEME_LABEL[t];
    $('#theme-btn').setAttribute('aria-label', '화면 밝기 바꾸기 (지금: ' + THEME_LABEL[t] + ')');
    $('#theme-btn').innerHTML = THEME_ICON[t];
  }
  let theme = 'auto';
  try { theme = localStorage.getItem('studypromotion.theme') || localStorage.getItem('studygambit.theme') || localStorage.getItem('studymate.theme') || 'auto'; } catch (e) { /* 무시 */ }
  if (!THEMES.includes(theme)) theme = 'auto';
  applyTheme(theme);
  $('#theme-btn').addEventListener('click', () => {
    theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
    try { localStorage.setItem('studypromotion.theme', theme); } catch (e) { /* 무시 */ }
    applyTheme(theme);
    toast('화면 밝기: ' + THEME_LABEL[theme]);
  });

  /* ---------- 테마 색 (청록 / 핑크 / 초록) ---------- */
  const ACCENTS = { teal: '청록', pink: '핑크', green: '초록' };
  let accent = 'teal';
  try { accent = localStorage.getItem('studypromotion.accent') || 'teal'; } catch (e) { /* 무시 */ }
  if (!ACCENTS[accent]) accent = 'teal';
  function applyAccent(a) {
    if (a === 'teal') document.documentElement.removeAttribute('data-accent');
    else document.documentElement.setAttribute('data-accent', a);
    $$('[data-accent-pick]').forEach((b) => {
      const on = b.dataset.accentPick === a;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', String(on));
    });
  }
  applyAccent(accent);
  $('#accent-picks').addEventListener('click', (e) => {
    const b = e.target.closest('[data-accent-pick]');
    if (!b || b.dataset.accentPick === accent) return;
    accent = b.dataset.accentPick;
    try { localStorage.setItem('studypromotion.accent', accent); } catch (err) { /* 무시 */ }
    applyAccent(accent);
    toast('테마 색: ' + ACCENTS[accent]);
  });

  window.App = { store, focusOn, pawnTrack, chessHtml, ic, $, $$, esc, toast, ask, choose, uid, go, now, render, subjectById, todayKey, openShare, askTopicDone, openDeck,
    // 지금 돌고 있는 집중 타이머가 타임테이블에 칠할 구간 (끝나면 이대로 기록된다)
    timerLive: () => (timer.mode === 'focus' && timer.running ? { from: now() - (timer.total - Math.max(0, (timer.endAt - now()) / 1000)) * 1000, to: now(), end: timer.endAt, subjectId: timer.subjectId || null, label: timer.label || null, taskId: timer.taskId || null } : null),
    // 복습 화면 (말로 복습 js/voice.js가 쓴다)
    review: { deckId: () => openDeckId, pane: showReviewPane, detail: renderDeckDetail, cards: deckCards, list: renderDecks, studyFolder: startFolderStudy, folder: () => studyFolder },
    openLog, dropCredit, setTaskDone, setTaskMark, subjectOptions, logOverlaps, recordSpan: (from, to, subjectId, memo) => recordClock({ from, to }, subjectId, memo), spanFull: (from, to) => dayFull(clockDays(from, to)), timerBusy, startFocus, syncTimerLen, stopTimer: stopTimerForStopwatch, timerRunning: () => timer.running, timerDot, renderHomeToday, version: APP_VERSION, get view() { return currentView; } };

  if (!restoreTimer()) setMode('focus');
  const fromCardLink = takeCardLink(); // 방문 기록을 깔기 전에 긴 카드 주소를 #review로 바꿔 둔다 (뒤로 가기로 다시 뜨지 않게)
  const fromJoinLink = !fromCardLink && takeJoinLink(); // 그룹 초대 링크도 같게 (#group으로)
  if (!fromCardLink && !fromJoinLink) takeChessLink(); // 한 수 대국 초대 링크도 (#match로)
  initHistory();
  go(fromCardLink ? cardView() : fromJoinLink ? 'group' : (location.hash.slice(1) || 'home'));

  // 테스트/디버그용
  window.__studypromotion = { store, timer, finishPhase, parseBulk, afterFocus };
})();
