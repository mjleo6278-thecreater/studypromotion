/* 광고 (5.6): 만든 사람의 다른 웹앱 'KBO 매니저'(BASEBALL MANAGER 27) 영상을 화면 전체로 보여 준다.
 * - 집중 타이머를 끝까지 마치고 '휴식'이나 '그냥 끄기'를 고른 뒤, 하루 한 번만 (js/app.js afterFocus가 maybeShow를 부른다).
 * - 화면이 세로면 세로 영상, 가로면 가로 영상. 보는 중에 돌리면 보던 곳부터 이어서 바꾼다.
 * - 영상을 누르면 멈추고 '다음 웹으로 이동할까요?'를 묻는다. '네'면 새 창으로 열고 광고를 닫고, '아니요'면 이어서 재생.
 * - 소리는 꺼진 채 시작한다(브라우저 자동 재생 규칙). 5초 뒤부터 건너뛸 수 있고, '뒤로'·Esc도 그때부터 닫는다.
 * - 영상(ads/*.mp4)은 커서 서비스 워커가 저장하지 않는다. 인터넷이 없거나 데이터 절약 중이거나 못 불러오면 광고 없이 지나간다.
 * - 웹 배포본에서만. 자동화 브라우저(시험)에서는 주소에 ?ad가 있을 때만 (다른 시험을 가리지 않게).
 * 저장: localStorage studypromotion.adSeen = 마지막으로 본 공부 날짜 'YYYY-MM-DD' (기기에만) */
(function () {
  'use strict';
  const App = window.App;
  if (!App) return;

  const AD = { name: 'KBO 매니저', url: 'https://kbo-manager-94cbe.web.app/', portrait: 'ads/kbo-portrait.mp4', landscape: 'ads/kbo-landscape.mp4' };
  const SEEN_KEY = 'studypromotion.adSeen';
  const SKIP_SEC = 5, LOAD_MS = 8000;

  const seenToday = () => { try { return localStorage.getItem(SEEN_KEY) === App.todayKey(); } catch (e) { return false; } };
  const markSeen = () => { try { localStorage.setItem(SEEN_KEY, App.todayKey()); } catch (e) { /* 무시 */ } };
  const srcNow = () => (window.innerWidth > window.innerHeight ? AD.landscape : AD.portrait);
  function allowed() {
    if (navigator.webdriver && !/[?&]ad\b/.test(location.search)) return false;
    if (!/^https?:$/.test(location.protocol) || !document.querySelector('link[rel="manifest"]')) return false; // 한 파일 버전·미리 보기에는 영상이 없다
    return navigator.onLine !== false && !(navigator.connection && navigator.connection.saveData);
  }

  let el = null, video = null, asking = false, ended = false, left = 0, tick = null, loadTimer = null, lastFocus = null, inerted = [];
  const q = (s) => el.querySelector(s);

  function open() {
    if (el) return;
    lastFocus = document.activeElement;
    asking = ended = false;
    left = SKIP_SEC;
    el = document.createElement('div');
    el.className = 'ad';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', '광고: ' + AD.name);
    el.innerHTML = `<video class="ad-video" playsinline muted preload="auto"></video>
      <button type="button" class="ad-tap" aria-label="${AD.name} 웹으로 이동하기"></button>
      <div class="ad-bar"><span class="ad-tag">광고</span>
        <button type="button" class="ad-btn ad-sound" aria-pressed="false">소리 켜기</button>
        <button type="button" class="ad-btn ad-skip" disabled></button></div>
      <div class="ad-ask" hidden><div class="ask-box" role="alertdialog" aria-modal="true" aria-labelledby="ad-ask-msg">
        <p id="ad-ask-msg">다음 웹으로 이동할까요?</p>
        <p class="ad-url"><b>${AD.name}</b><span>${new URL(AD.url).host}</span></p>
        <div class="ask-actions"><button type="button" class="btn ad-no">아니요</button><a class="btn primary ad-yes" href="${AD.url}" target="_blank" rel="noopener">네</a></div>
      </div></div>`;
    inerted = Array.from(document.body.children).filter((x) => !x.inert && x.id !== 'toast');
    inerted.forEach((x) => { x.inert = true; });
    document.body.appendChild(el);
    document.documentElement.classList.add('ad-on');

    video = q('.ad-video');
    video.muted = true;
    video.src = srcNow();
    video.addEventListener('playing', () => { clearTimeout(loadTimer); markSeen(); });
    video.addEventListener('ended', () => { ended = true; left = 0; renderSkip(); }); // 마지막 장면(로고)에 멈춰 있고, 눌러서 이동하거나 닫는다
    video.addEventListener('error', close);
    loadTimer = setTimeout(close, LOAD_MS); // 느려서 시작하지 못하면 붙잡아 두지 않는다
    play();

    q('.ad-tap').addEventListener('click', ask);
    q('.ad-no').addEventListener('click', resume);
    q('.ad-yes').addEventListener('click', () => setTimeout(close, 0)); // 링크가 열린 뒤에 닫는다
    q('.ad-skip').addEventListener('click', close);
    q('.ad-sound').addEventListener('click', () => {
      video.muted = !video.muted;
      q('.ad-sound').textContent = video.muted ? '소리 켜기' : '소리 끄기';
      q('.ad-sound').setAttribute('aria-pressed', String(!video.muted));
    });
    renderSkip();
    tick = setInterval(() => { if (left > 0 && !asking && !document.hidden) { left--; renderSkip(); } }, 1000);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVis);
    document.addEventListener('keydown', onKey, true);
    q('.ad-tap').focus({ preventScroll: true });
  }

  function play() { const p = video.play(); if (p && p.catch) p.catch(() => { /* 못 틀면 LOAD_MS 뒤에 닫힌다 */ }); }
  function renderSkip() {
    const b = q('.ad-skip');
    b.disabled = left > 0;
    b.textContent = left > 0 ? `${left}초 뒤 건너뛰기` : ended ? '닫기' : '건너뛰기';
  }
  function ask() {
    if (asking) return;
    asking = true;
    clearTimeout(loadTimer);
    video.pause();
    q('.ad-ask').hidden = false;
    q('.ad-tap').inert = q('.ad-bar').inert = true;
    q('.ad-yes').focus({ preventScroll: true });
  }
  function resume() {
    asking = false;
    q('.ad-ask').hidden = true;
    q('.ad-tap').inert = q('.ad-bar').inert = false;
    if (!ended) play();
    q('.ad-tap').focus({ preventScroll: true });
  }
  // 폰을 돌리면 그 방향 영상으로, 보던 곳부터
  function onResize() {
    const src = srcNow();
    if (video.getAttribute('src') === src) return;
    const at = video.currentTime;
    video.src = src;
    video.addEventListener('loadedmetadata', () => { video.currentTime = at; }, { once: true });
    if (!asking && !ended) play();
  }
  function onVis() { if (document.hidden) video.pause(); else if (!asking && !ended) play(); }
  function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back(); } }

  // '뒤로'·Esc: 묻는 창이 떠 있으면 그 창만, 아니면 건너뛸 수 있을 때 닫는다. 광고가 떠 있었으면 true
  function back() {
    if (!el) return false;
    if (asking) resume(); else if (left <= 0) close();
    return true;
  }
  function close() {
    if (!el) return;
    clearInterval(tick);
    clearTimeout(loadTimer);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVis);
    document.removeEventListener('keydown', onKey, true);
    video.removeEventListener('error', close);
    video.pause();
    video.removeAttribute('src');
    video.load(); // 받던 영상도 멈춘다
    el.remove();
    el = video = null;
    inerted.forEach((x) => { x.inert = false; });
    inerted = [];
    document.documentElement.classList.remove('ad-on');
    try { if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
  }

  window.Ad = {
    maybeShow() { if (el || seenToday() || !allowed()) return false; open(); return true; },
    back, close, get isOpen() { return !!el; },
  };
})();
