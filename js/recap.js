/* 리캡 재생기 (v5.1): 인스타 스토리처럼 화면을 눌러 넘겨 보는 전체 화면 카드
 *  하루 리캡(js/recapday.js)과 연말 리캡(js/recapyear.js)이 같이 쓴다. 계산은 js/recapcore.js
 *
 *  Recap.play({ id, title, label, pages: [{ html, cls, onShow(el, i) }], start, onClose })
 *   - 위쪽에 장마다 가는 진행 막대, 머리줄(퀸 + title + ×). 오른쪽(화면의 2/3)을 누르면 다음 장, 왼쪽은 앞 장.
 *     옆으로 밀어도 넘어가고, 키보드는 → ← 스페이스, Esc·휴대폰 뒤로는 닫기. 저절로 넘어가지 않는다.
 *   - 장 안의 단추·링크·입력칸을 누를 때는 넘기지 않는다. [data-recap="restart"]는 처음 장으로, [data-recap="close"]는 닫기.
 *     넘기지 않을 다른 칸은 [data-recap-stay].
 *   - 장이 보일 때 그 안의 [data-count="숫자"]를 0부터 그 숫자까지 올린다(천 단위 쉼표). 움직임 줄이기 설정이면 바로 값.
 *   - 장은 몇 개여도 된다(연말 리캡은 9~10장).
 *  Recap.close() / Recap.back() → 열려 있었으면 true / Recap.isOpen() / Recap.go(i) / Recap.index()
 *  Recap.countUp(el): el 안의 [data-count]를 다시 올린다
 */
(function () {
  const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const QUEEN = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.4 14.8 2.6 6.4l4.2 4L10 3.6l3.2 6.8 4.2-4-.8 8.4z"/><circle cx="2.6" cy="5.6" r="1.4"/><circle cx="10" cy="2.8" r="1.4"/><circle cx="17.4" cy="5.6" r="1.4"/><rect x="3.2" y="15.4" width="13.6" height="3" rx="1"/></svg>';
  const STAY = 'button, a, input, textarea, select, label, summary, [contenteditable="true"], [data-recap-stay]';

  let el = null, opts = null, cur = 0, returnFocus = null, raf = [];

  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function countUp(root) {
    if (!root) return;
    raf.forEach(cancelAnimationFrame); raf = [];
    const list = [...root.querySelectorAll('[data-count]')];
    if (!list.length) return;
    if (reduced()) { list.forEach((n) => { n.textContent = fmt(+n.dataset.count || 0); }); return; }
    const t0 = performance.now(), dur = 750;
    list.forEach((n) => { n.textContent = '0'; });
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      list.forEach((n) => { n.textContent = fmt((+n.dataset.count || 0) * e); });
      if (k < 1) raf.push(requestAnimationFrame(step));
    };
    raf.push(requestAnimationFrame(step));
  }

  function play(o) {
    if (!o || !Array.isArray(o.pages) || !o.pages.length) return null;
    if (el) close(true);
    opts = o;
    returnFocus = document.activeElement;
    el = document.createElement('div');
    el.id = 'recap-dlg';
    el.className = 'recap' + (o.id ? ' recap-' + String(o.id).replace(/[^a-z0-9-]/gi, '') : '');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', o.label || o.title || '리캡');
    el.tabIndex = -1;
    const n = o.pages.length;
    el.innerHTML = `<div class="recap-frame">
        <div class="recap-bars" aria-hidden="true">${'<i></i>'.repeat(n)}</div>
        <div class="recap-hd"><span class="recap-lg" aria-hidden="true">${QUEEN}</span><span class="recap-title">${esc(o.title || '리캡')}</span>
          <span class="recap-no" aria-live="polite"></span><button type="button" class="recap-x" data-recap="close" aria-label="닫기">×</button></div>
        <div class="recap-pages">${o.pages.map((p, i) => `<section class="recap-pg${p.cls ? ' ' + esc(p.cls) : ''}" data-i="${i}" hidden>${p.html || ''}</section>`).join('')}</div>
        <p class="recap-tap" aria-hidden="true">눌러서 다음 ›</p>
        <button type="button" class="recap-nav prev" data-recap="prev" aria-label="앞 장"></button><button type="button" class="recap-nav next" data-recap="next" aria-label="다음 장"></button>
      </div>`;
    document.body.appendChild(el);
    document.body.classList.add('recap-open');
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', onKey);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', () => { down = null; });
    show(Math.max(0, Math.min(n - 1, +o.start || 0)));
    el.focus({ preventScroll: true });
    requestAnimationFrame(() => { if (el) el.classList.add('in'); });
    return api;
  }

  function show(i) {
    if (!el) return;
    const n = opts.pages.length;
    i = Math.max(0, Math.min(n - 1, i));
    const back = i < cur;
    cur = i;
    el.querySelectorAll('.recap-pg').forEach((p, j) => {
      p.hidden = j !== i;
      p.classList.remove('enter', 'enter-back');
    });
    el.querySelectorAll('.recap-bars i').forEach((b, j) => b.classList.toggle('on', j <= i));
    el.querySelector('.recap-tap').hidden = i === n - 1;
    el.querySelector('.recap-no').textContent = `${i + 1} / ${n}`;
    el.querySelector('.recap-nav.prev').disabled = i === 0;
    el.querySelector('.recap-nav.next').disabled = i === n - 1;
    el.classList.toggle('last', i === n - 1);
    const pg = el.querySelector(`.recap-pg[data-i="${i}"]`);
    if (!reduced()) { void pg.offsetWidth; pg.classList.add(back ? 'enter-back' : 'enter'); }
    pg.scrollTop = 0;
    countUp(pg);
    const fn = opts.pages[i].onShow;
    if (typeof fn === 'function') { try { fn(pg, i); } catch (e) { /* 장 하나가 실패해도 넘기기는 계속 */ } }
  }
  const next = () => { if (el && cur < opts.pages.length - 1) show(cur + 1); };
  const prev = () => { if (el && cur > 0) show(cur - 1); };

  let down = null, swiped = false;
  function onDown(e) { if (e.isPrimary !== false) down = { x: e.clientX, y: e.clientY, t: Date.now() }; }
  function onUp(e) {
    if (!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    down = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3 && !(e.target.closest && e.target.closest('input, textarea, select'))) {
      swiped = true; // 바로 뒤따르는 click은 무시
      setTimeout(() => { swiped = false; }, 400);
      if (dx < 0) next(); else prev();
    }
  }

  function onClick(e) {
    if (swiped) { swiped = false; return; }
    const act = e.target.closest('[data-recap]');
    if (act && el.contains(act)) {
      const a = act.dataset.recap;
      if (a === 'close') return close();
      if (a === 'restart') return show(0);
      if (a === 'next') return next();
      if (a === 'prev') return prev();
    }
    if (e.target.closest(STAY)) return;
    if (!e.target.closest('.recap-pages, .recap-tap')) return;
    const fr = el.querySelector('.recap-frame').getBoundingClientRect();
    if (e.clientX < fr.left + fr.width / 3) prev(); else next();
  }

  function onKey(e) {
    const typing = e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]');
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (typing) { e.target.blur(); el.focus({ preventScroll: true }); } else close(); return; }
    if (typing) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || (e.key === ' ' && !e.target.closest('button, a'))) { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
    else if (e.key === 'Home') { e.preventDefault(); show(0); }
    else if (e.key === 'Tab') { // 리캡 안에서만 돈다
      const fs = [...el.querySelectorAll('button:not([disabled]), a[href], input, textarea, select')].filter((x) => !x.closest('[hidden]'));
      if (!fs.length) { e.preventDefault(); return; }
      const i = fs.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); fs[fs.length - 1].focus(); }
      else if (!e.shiftKey && i === fs.length - 1) { e.preventDefault(); fs[0].focus(); }
    }
  }

  // quiet: 다른 리캡을 열려고 닫을 때 (onClose는 부르되 움직임 없이)
  function close(quiet) {
    if (!el) return false;
    raf.forEach(cancelAnimationFrame); raf = [];
    const gone = el, o = opts;
    el = null; opts = null; cur = 0; down = null;
    document.body.classList.remove('recap-open');
    if (quiet || reduced()) gone.remove();
    else { gone.classList.remove('in'); gone.classList.add('out'); setTimeout(() => gone.remove(), 220); }
    const f = returnFocus; returnFocus = null;
    if (!quiet && f && f.isConnected && f.focus) { try { f.focus({ preventScroll: true }); } catch (e) { /* 무시 */ } }
    if (o && typeof o.onClose === 'function') { try { o.onClose(gone); } catch (e) { /* 무시 */ } }
    return true;
  }

  const api = {
    play, close: () => close(), back: () => close(), isOpen: () => !!el, go: show, next, prev,
    index: () => (el ? cur : -1), countUp, el: () => el, esc, QUEEN,
  };
  window.Recap = api;
})();
