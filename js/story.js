/* 업데이트 이야기(컷씬): "왜 이 기능을 만들었나"를 짧은 3D 복셀 애니메이션으로 보여 준다.
 * - 업데이트한 사람이 그 버전을 처음 열 때 한 번 저절로 뜬다. 여러 버전을 건너뛰어 올라왔으면 가장 새 이야기 하나만.
 * - 새로 설치한 사람에게는 업데이트 이야기를 저절로 띄우지 않는다. 대신 겨울 시즌 동안에는 '기본 + 겨울' 편
 *   (winter-new: 앱 기본 소개 + 겨울 시즌, 2026-12-19 사용자 결정)을 처음 열 때 한 번 띄운다.
 * - 업데이트 소식의 그 버전 칸(새로 설치한 분 편은 앱 소개)에 단추가 있어 언제든 다시 본다.
 * - 컷씬은 cutscene/…html?embed를 화면 전체 iframe으로 연다. 웹 배포본에만 들어 있어서
 *   한 파일 버전(dist/studypromotion.html)과 미리 보기에서는 단추도 숨고 저절로 뜨지도 않는다.
 * - 끝 화면 주 단추: #1 '말로 복습 해 보기'(오늘 복습할 카드가 가장 많은 덱으로 말로 복습 시작 창),
 *   #2 '방학 준비 시작'(js/ot.js 방학 준비 카드 4장. 겨울 시즌이 끝나면 단추를 뺀다).
 * 이 파일은 js/backup.js보다 먼저 읽혀야 한다 (backup.js가 '지난번에 연 버전'을 지금 버전으로 고쳐 쓰기 전에 읽는다). */
(function () {
  'use strict';
  const App = window.App;
  if (!App) return;
  const { $, toast } = App;

  // 이야기 목록. 새 이야기를 만들면 하나 더 넣고, index.html 그 버전 소식에 data-story 단추를 둔다
  //  q: 주소에 더 붙일 것, end: 끝 화면 주 단추('try' 말로 복습 · 'ot' 방학 준비), newcomer: 새로 설치한 사람용 (업데이트로 저절로 뜨지 않음)
  //  live: 이 날까지만 저절로 띄운다 (소식 단추로는 언제든)
  const STORIES = [
    { id: 'winter-2', ver: '5.0', title: '눈 속에 묻힌 방학', src: 'cutscene/winter.html', end: 'ot', live: '2027-03-01' },
    { id: 'winter-new', ver: '5.0', title: '처음 오신 분께', src: 'cutscene/winter.html', q: 'ed=new', end: 'ot', live: '2027-03-01', newcomer: true },
    { id: 'shower-1', ver: '4.5', title: '샤워하다 생긴 기능', src: 'cutscene/index.html', end: 'try' },
  ];
  const SEEN_KEY = 'studypromotion.storySeen'; // 본(또는 저절로 띄울 필요 없는) 이야기 id를 쉼표로
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 무시 */ } };
  const seenList = () => (lsGet(SEEN_KEY) || '').split(',').filter(Boolean);
  const isSeen = (s) => seenList().includes(s.id);
  const markSeen = (s) => { const l = seenList(); if (!l.includes(s.id)) lsSet(SEEN_KEY, l.concat(s.id).join(',')); };

  // 지난번에 연 버전이 없으면 처음 설치: 지금 버전까지의 업데이트 이야기는 저절로 띄우지 않는다 (소식에서 볼 수 있음)
  const prevVer = lsGet('studypromotion.appVersion');
  const sameVer = (v) => App.version === v || String(App.version).startsWith(v + '.');
  if (prevVer == null) STORIES.filter((s) => !s.newcomer).forEach(markSeen);
  // 업데이트한 사람에게는 새로 설치한 분 편을 저절로 띄우지 않는다
  else STORIES.filter((s) => s.newcomer).forEach(markSeen);
  const liveNow = (s) => !s.live || App.todayKey() <= s.live;

  // 컷씬 파일이 있는 곳에서만 (웹 배포본: 설치 정보 manifest가 있고 http(s)로 열림)
  const availP = {};
  function available(src) {
    src = src || STORIES[0].src;
    if (availP[src]) return availP[src];
    const web = /^https?:$/.test(location.protocol) && !!document.querySelector('link[rel="manifest"]');
    availP[src] = !web ? Promise.resolve(false) : fetch(src).then((r) => r.ok).catch(() => false);
    return availP[src];
  }
  function canGL() {
    try { const c = document.createElement('canvas'); return !!(c.getContext('webgl') || c.getContext('experimental-webgl')); } catch (e) { return false; }
  }
  const voiceOn = () => !!window.Voice && (!window.Features || window.Features.on('voice'));
  const otOn = () => !!window.OT && window.OT.available();
  const endOn = (s) => (s.end === 'ot' ? otOn() : voiceOn());

  /* ---------- 화면 전체 창 ---------- */
  let box = null, frame = null, lastFocus = null, barWas = null, inerted = [];
  function open(story) {
    if (box) return;
    lastFocus = document.activeElement;
    box = document.createElement('div');
    box.className = 'story';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', '업데이트 이야기: ' + story.title);
    frame = document.createElement('iframe');
    frame.title = '업데이트 이야기: ' + story.title;
    frame.setAttribute('allow', 'autoplay');
    frame.src = story.src + '?embed' + (story.q ? '&' + story.q : '') + (endOn(story) ? '' : '&try=0');
    frame.addEventListener('load', () => { try { frame.contentWindow.focus(); } catch (e) { /* 무시 */ } });
    box.appendChild(frame);
    // 뒤의 앱은 눌리거나 Tab으로 가지 않게
    inerted = Array.from(document.body.children).filter((el) => el !== box && !el.inert && el.id !== 'toast');
    inerted.forEach((el) => { el.inert = true; });
    document.body.appendChild(box);
    document.documentElement.classList.add('story-on');
    // 폰 상단 바도 무대 색으로
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) { barWas = m.getAttribute('content'); m.setAttribute('content', '#16181d'); }
    requestAnimationFrame(() => { if (box) box.classList.add('in'); });
  }
  function close() {
    if (!box) return false;
    const b = box;
    box = null; frame = null;
    inerted.forEach((el) => { el.inert = false; });
    inerted = [];
    document.documentElement.classList.remove('story-on');
    const m = document.querySelector('meta[name="theme-color"]');
    if (m && barWas != null) m.setAttribute('content', barWas);
    barWas = null;
    b.classList.remove('in');
    b.classList.add('out');
    setTimeout(() => b.remove(), 240); // 사라지는 동안 소리·그림은 이미 멈춰 있다(iframe이 멈춘 뒤 알림)
    try { if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
    return true;
  }

  // 끝 화면 '말로 복습 해 보기': 오늘 복습할 카드가 가장 많은 덱(같으면 카드가 많은 덱)으로
  function tryVoice() {
    const st = App.store.get();
    const decks = (st.decks || []).filter((d) => !d.doneAt); // 복습을 끝낸 덱은 뺀다
    if (!decks.length) { App.openDeck(null); toast('덱을 하나 만들면 덱 화면에서 ‘말로 복습’을 쓸 수 있어요'); return; }
    const t = App.now();
    const due = (c) => (window.SRS ? window.SRS.isDue(c, t) : true);
    const score = decks.map((d) => { const cs = st.cards.filter((c) => c.deckId === d.id); return { d, due: cs.filter(due).length, all: cs.length }; });
    score.sort((a, b) => b.due - a.due || b.all - a.all);
    const best = score[0];
    App.openDeck(best.d.id);
    if (!best.all) { toast('카드를 넣으면 ‘말로 복습’을 쓸 수 있어요'); return; }
    setTimeout(() => { if (window.Voice) window.Voice.open(best.d.id); }, 200);
  }

  window.addEventListener('message', (e) => {
    if (!frame || e.origin !== location.origin || e.source !== frame.contentWindow) return;
    const d = e.data;
    if (!d || d.sp !== 'cutscene') return;
    if (d.action === 'close') close();
    else if (d.action === 'try') { close(); tryVoice(); }
    else if (d.action === 'ot') { close(); setTimeout(() => { if (window.OT) window.OT.open(); }, 260); } // 방학 준비 카드 (js/ot.js)
    else if (d.action === 'nogl') { close(); toast('이 기기에서는 업데이트 이야기를 볼 수 없어요'); }
  });
  document.addEventListener('keydown', (e) => { if (box && e.key === 'Escape') close(); });

  /* ---------- 업데이트 소식의 '업데이트 이야기 보기' ---------- */
  const storyOf = (id) => STORIES.find((s) => s.id === id) || null;
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-story]');
    if (!b) return;
    const s = storyOf(b.dataset.story);
    if (!s) return;
    if (!canGL()) { toast('이 기기에서는 업데이트 이야기를 볼 수 없어요'); return; }
    markSeen(s);
    open(s);
  });
  // 볼 수 있으면 단추를 보이고, 이야기가 있는 버전 칩(#ver-tabs)에 작은 재생 표시를 붙여 41개 버전 중에서도 찾기 쉽게
  document.querySelectorAll('[data-story]').forEach((b) => {
    const s = storyOf(b.dataset.story);
    if (!s) return;
    available(s.src).then((ok) => {
      if (!ok || (s.newcomer && !liveNow(s))) return; // 새로 설치한 분 편은 겨울 시즌 이야기가 들어 있어 시즌 동안만
      const p = b.closest('.ver-story'); (p || b).hidden = false;
      const sec = b.closest('[data-ver]'), v = sec && sec.dataset.ver;
      const chip = v && Array.from(document.querySelectorAll('#ver-tabs [data-ver-tab]')).find((c) => c.dataset.verTab === v);
      if (!chip || chip.querySelector('.ver-play')) return;
      chip.insertAdjacentHTML('beforeend', '<svg class="ic ver-play" aria-hidden="true"><use href="#i-play"/></svg>');
      chip.setAttribute('aria-label', (chip.getAttribute('aria-label') || '버전 ' + v) + ', 업데이트 이야기 있음');
      chip.title = '업데이트 이야기가 있어요';
    });
  });

  /* ---------- 업데이트한 뒤 처음 열 때 한 번 ---------- */
  // 그 버전이거나(4.5, 4.5.1 …), 그 버전 전에 마지막으로 열고 건너뛰어 올라온 사람(4.4.1 → 4.6)에게
  const cmpVer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
  const jumped = (v) => prevVer != null && cmpVer(prevVer, v) < 0 && cmpVer(v, App.version) <= 0;
  // 새로 설치: 새로 설치한 분 편 / 업데이트: 밀린 이야기 중 가장 새 것 하나 (목록이 새 것부터라 맨 앞), 나머지는 본 것으로
  let pending = null;
  if (prevVer == null) pending = STORIES.find((s) => s.newcomer && liveNow(s) && !isSeen(s)) || null;
  else {
    const due = STORIES.filter((s) => !s.newcomer && (sameVer(s.ver) || jumped(s.ver)) && !isSeen(s));
    pending = due.find(liveNow) || null;
    due.filter((s) => s !== pending).forEach(markSeen);
  }
  // 화면 시험(navigator.webdriver)은 기록 없이 열 때가 많으므로, 새로 설치한 분 편은 주소에 ?newstory가 있을 때만
  if (pending && pending.newcomer && navigator.webdriver && !/[?&]newstory\b/.test(location.search)) pending = null;
  // 다른 일을 하는 중이면 띄우지 않는다 (타이머·잠금·확인 창·시트·말로 복습·게임·시작 화면)
  function busy() {
    return document.visibilityState !== 'visible' || !!document.getElementById('splash') ||
      (App.timerBusy && App.timerBusy()) || (window.Stopwatch && window.Stopwatch.running && window.Stopwatch.running()) ||
      !!(window.Lock && window.Lock.state) || (window.Voice && window.Voice.active && window.Voice.active()) ||
      (window.Bounce && window.Bounce.isOpen && window.Bounce.isOpen()) || (window.OT && window.OT.isOpen()) ||
      !!document.querySelector('.ask-backdrop:not([hidden]), .ui-back:not(.out)') ||
      (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName));
  }
  if (pending && canGL()) {
    available(pending.src).then((ok) => {
      if (!ok) return;
      let tries = 0;
      const attempt = () => {
        if (box || isSeen(pending)) return;
        if (busy()) { if (++tries < 40) setTimeout(attempt, 1500); return; } // 1분쯤 기다려도 바쁘면 다음에 열 때
        markSeen(pending);
        open(pending);
      };
      setTimeout(attempt, 900);
    });
  }

  window.Story = { open: (id) => { const s = storyOf(id || STORIES[0].id); if (s) open(s); }, close, back: close, get isOpen() { return !!box; }, stories: STORIES, seen: seenList };
})();
