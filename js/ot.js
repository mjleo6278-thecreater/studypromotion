/* 방학 준비 (처음 안내, 5.0): 겨울 컷씬(업데이트 이야기 #2) 끝 화면의 '방학 준비 시작', 홈 띠, 설정의 '방학 준비 다시 하기'에서 연다.
 * 카드 4장으로 설정까지 끝낸다 (2026-12-19 사용자 결정): ① 방학 날짜 ② 목표 등급(= 방학 하루 목표) ③ 겨울 시즌·전체 순위 ④ 겨울 꾸밈
 * → '준비 끝'을 누르면 홈의 겨울방학 칸·겨울 시즌 칸을 차례로 짚어 준다.
 * - 닫으면(✕·뒤로·Esc) 보던 카드를 기억하고, 홈 띠 '방학 준비 마저 하기 (n/4)'로 이어 한다. 띠의 ✕로 띠를 숨기면 설정에서만 다시 연다.
 * - 겨울 시즌이 끝나면(3월 2일부터) 띠도 설정 단추도 숨고, 컷씬 끝 화면에도 '방학 준비 시작'이 빠진다 (js/story.js).
 * - 순위 참여는 자율이되 권한다: 참여 상자를 눈에 띄게, 참여 전에는 '다음'을 보조 단추로.
 * - 기록: localStorage studypromotion.ot = { s: 시즌 id, step: 보던 카드(0~3), done, off: 띠 숨김, goal: 날짜 없이 고른 하루 목표(분) }
 *   이 기기에만 둔다. 방학 날짜·목표·꾸밈은 원래 자리(settings.vac, 기능 'winter')에 저장돼 계정으로 같이 간다.
 * js/season.js 뒤에 읽는다 (Season.pieceSvg·join·joined·count·nameHint를 쓴다). */
(function (root) {
  'use strict';
  const doc = root.document;
  const App = root.App, W = root.Winter, Stats = root.Stats;
  if (!doc || !App || !W) return;
  const { store, esc, toast } = App;
  // 카드 안의 것은 지금 열린 창 안에서만 찾는다 (닫히며 사라지는 중인 창과 id가 겹치지 않게)
  const $ = (sel) => (box ? box.querySelector(sel) : null);
  const $doc = (sel) => doc.querySelector(sel);
  const Season = () => root.Season || null;
  const S = W.SEASON;
  const KEY = 'studypromotion.ot';
  const N = 4;
  const fmt = (m) => Stats.formatMinutes(Math.max(0, Math.round(m)));
  const WEEK = '일월화수목금토';
  const dayLabel = (k) => `${W.md(k)}(${WEEK[W.weekday(k)]})`;
  const tk = () => App.todayKey();
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 저장이 막힌 환경 */ } };
  const snow = (cls) => `<svg class="ic${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-snow"/></svg>`;
  const check = '<svg class="ic" aria-hidden="true"><use href="#i-check"/></svg>';

  function mem() {
    try { const o = JSON.parse(lsGet(KEY) || 'null'); if (o && typeof o === 'object' && o.s === S.id) return o; } catch (e) { /* 무시 */ }
    return { s: S.id, step: 0 };
  }
  // 홈 겨울방학 안내 칸(js/season.js)은 방학 준비 띠가 보이는 동안 숨는다 → done·off가 바뀌면 그 칸도 다시 그린다
  const seaHome = () => { const sea = root.Season; if (sea && sea.renderHome) { try { sea.renderHome(); } catch (e) { /* 홈이 아직 없음 */ } } };
  const save = (o) => {
    const was = mem();
    lsSet(KEY, JSON.stringify(Object.assign({}, was, o)));
    if (('done' in o && !!o.done !== !!was.done) || ('off' in o && !!o.off !== !!was.off)) seaHome();
  };
  // 시즌이 끝나기 전(시작 전 포함)에만 연다
  const live = () => W.seasonPhase(tk()).phase !== 'after';

  /* ---------- 카드 ---------- */
  const CARDS = [
    { id: 'dates', name: '방학 날짜' },
    { id: 'goal', name: '목표 등급' },
    { id: 'season', name: '겨울 시즌' },
    { id: 'deco', name: '겨울 꾸밈' },
  ];
  let box = null, step = 0, lastFocus = null, inerted = [];
  let draft = null; // 카드 ①에서 고치는 중인 날짜 { start, end, school }
  let pick = null;  // 카드 ②에서 고른 등급 id
  let rankCount = null; // 카드 ③ 참여자 수 (모르면 null)

  const vacNow = () => W.vacOf(store.get().settings);
  const goalTiers = () => W.tierTable().filter((t) => t.h > 0);
  const schoolGoalOf = (goalMin) => {
    const v = vacNow();
    if (v && v.schoolGoal !== null && v.schoolGoal !== undefined) return v.schoolGoal;
    return Math.round((goalMin * 2) / 3 / 10) * 10;
  };

  function cardDates() {
    const sc = W.SCHOOL;
    const scDays = W.daysBetween(sc.start, sc.end) + 1;
    const d = draft;
    const used = d.start === sc.start && d.end === sc.end;
    return `<h2 class="ot-h" id="ot-h" tabindex="-1">방학이 언제예요?</h2>
      <p class="ot-lead">방학 날짜를 넣으면 홈에 <b>개학 D-day</b>와 <b>방학 하루 목표</b>가 생겨요.</p>
      <button class="ot-sug${used ? ' on' : ''}" type="button" id="ot-sug" aria-pressed="${used}">
        <span class="ot-sug-t"><b>${esc(sc.name)} 겨울방학</b><span>${dayLabel(sc.start)} ~ ${dayLabel(sc.end)}</span><span>${scDays}일 · 방학 중 등교일 ${sc.school.length}일</span></span>
        <span class="ot-sug-go">${used ? check + '넣었어요' : '이 날짜 쓰기'}</span>
      </button>
      <div class="ot-dates">
        <label class="wv-f"><span class="wv-lab">방학 첫날</span><input type="date" id="ot-start" data-short value="${esc(d.start || '')}"></label>
        <label class="wv-f"><span class="wv-lab">방학 마지막 날</span><input type="date" id="ot-end" data-short value="${esc(d.end || '')}"></label>
      </div>
      <p class="ot-span" id="ot-span" aria-live="polite"></p>
      <p class="ot-err" id="ot-err" role="alert" hidden></p>`;
  }
  function spanText() {
    const d = draft;
    const ok = W.isKey(d.start) && W.isKey(d.end) && d.end >= d.start;
    if (!ok) return '<span class="muted">방학 마지막 날은 개학 전날이에요.</span>';
    const school = d.school.filter((k) => k >= d.start && k <= d.end);
    return `방학 <b>${W.daysBetween(d.start, d.end) + 1}일</b> · 개학 <b>${dayLabel(W.addDay(d.end, 1))}</b>` +
      (school.length ? ` · 등교일 ${school.length}일` : '') +
      `<small class="muted">${school.length ? '등교일에는 하루 목표가 3분의 2로 줄어요. ' : ''}방학 중 등교일은 홈 겨울방학 칸의 ‘날짜·목표 바꾸기’에서 더하고 뺄 수 있어요.</small>`;
  }

  function cardGoal() {
    const v = vacNow();
    const rows = goalTiers().map((t) => {
      const on = pick === t.id;
      return `<button class="ot-tier${on ? ' on' : ''}" type="button" role="radio" aria-checked="${on}" data-ot-tier="${t.id}">
        ${Season() ? Season().pieceSvg(t.id, 'mid') : ''}
        <span class="ot-tier-t"><b>${esc(t.name)}</b><span>하루 ${t.h}시간</span></span>
        <small>시즌 ${Math.round(t.min / 60)}시간</small>
      </button>`;
    }).join('');
    return `<h2 class="ot-h" id="ot-h" tabindex="-1">어디까지 승급해 볼까요?</h2>
      <p class="ot-lead">고른 등급의 시간이 <b>방학 하루 목표</b>가 돼요. 시즌 동안 거의 매일 채우면 그 등급에 닿아요.</p>
      <div class="ot-tiers" role="radiogroup" aria-labelledby="ot-h">${rows}</div>
      <p class="ot-span" id="ot-goal-line" aria-live="polite"></p>
      ${v ? '' : '<p class="ot-note muted small">방학 날짜를 아직 안 넣었어요. 날짜를 넣으면 고른 시간이 방학 하루 목표로 들어가요.</p>'}`;
  }
  function goalLine() {
    const t = goalTiers().find((x) => x.id === pick);
    if (!t) return '<span class="muted">고르지 않으면 평소 하루 목표를 그대로 써요.</span>';
    const sg = schoolGoalOf(t.h * 60);
    return `방학 하루 목표 <b>${fmt(t.h * 60)}</b> · 등교일 <b>${sg ? fmt(sg) : '목표 없음'}</b>`;
  }

  function cardSeason() {
    const ph = W.seasonPhase(tk());
    const sea = Season();
    const ladder = W.tierTable().map((t, i) => `<li>${sea ? sea.pieceSvg(t.id) : ''}<b>${esc(t.name)}</b><small>${i ? Math.round(t.min / 60) + '시간' : '시작'}</small></li>`).join('<li class="ot-arrow" aria-hidden="true">›</li>');
    const when = ph.phase === 'before' ? `${dayLabel(S.start)}에 시작해서 ${dayLabel(S.end)}까지` : `지금부터 ${dayLabel(S.end)}까지`;
    return `<h2 class="ot-h" id="ot-h" tabindex="-1">모두 함께 달리는 겨울 시즌</h2>
      <p class="ot-lead">${when}, 모두 같은 기간이에요. 공부한 시간만큼 폰에서 퀸까지 승급해요.</p>
      <ol class="ot-ladder" aria-label="시즌 등급">${ladder}</ol>
      <ul class="ot-rules">
        <li>등급에는 공부한 <b>모든 시간</b>이 들어가요 (직접 기록도, 하루 24시간까지)</li>
        <li>전체 순위에는 <b>타이머·스톱워치·잠금 타이머</b>로 잰 시간만 들어가요</li>
      </ul>
      <div class="ot-rank" id="ot-rank">${rankBox()}</div>`;
  }
  // 참여 상자가 달라지는 것: 로그인했는지, 참여했는지, 참여자 수 (같으면 다시 그리지 않는다. 별명을 적는 중일 수 있어서)
  const rankSig = () => { const sea = Season(); return [!!(root.Cloud && root.Cloud.user), !!(sea && sea.joined()), rankCount].join('|'); };
  let rankDrawn = '';
  function repaintRank() {
    const r = $('#ot-rank');
    if (!r || rankSig() === rankDrawn) return;
    r.innerHTML = rankBox();
  }
  function rankBox() {
    rankDrawn = rankSig();
    const sea = Season();
    const user = root.Cloud && root.Cloud.user;
    const headOf = (title) => `<div class="ot-rank-h">${snow()}<b>${title}</b>${rankCount ? `<span class="ot-count">지금 ${rankCount}명이 겨루는 중</span>` : ''}</div>`;
    const head = headOf('전체 순위에 참여해 볼래요?');
    const safe = '<p class="ot-safe muted small">다른 사람에게는 별명·시간·등급만 보여요. 참여는 자유이고, 시즌 화면에서 언제든 빠질 수 있어요.</p>';
    if (sea && sea.joined()) {
      return headOf('전체 순위에 참여 중이에요') + `<p class="ot-joined">${check}함께 달리는 중이에요. 순위는 홈의 겨울 시즌 칸 → 시즌 보기에서 봐요.</p>`;
    }
    if (!user) {
      return head + '<p class="ot-rank-p">로그인하고 별명만 정하면 돼요.</p>' +
        '<div class="ot-rank-row"><button class="btn primary" type="button" data-ot="login">로그인하고 참여하기</button></div>' + safe;
    }
    const hint = sea ? sea.nameHint() : '';
    return head + `<div class="ot-rank-row"><label class="wv-f"><span class="wv-lab">별명 <small>순위에 보일 이름, 12글자까지</small></span><input id="ot-nick" maxlength="12" autocomplete="nickname" spellcheck="false" enterkeyhint="go" value="${esc(hint)}"></label>` +
      '<button class="btn primary" type="button" data-ot="join">순위에 참여하기</button></div>' + safe;
  }

  function cardDeco() {
    const on = !root.Features || root.Features.on('winter');
    const sea = Season();
    const pcs = ['pawn', 'knight', 'bishop', 'rook'].map((id) => (sea ? sea.pieceSvg(id, 'mid') : '')).join('');
    return `<h2 class="ot-h" id="ot-h" tabindex="-1">겨울 꾸밈을 켤까요?</h2>
      <p class="ot-lead">시작 화면에 눈이 내리고, 체스 말이 목도리를 둘러요.</p>
      <div class="ot-deco" aria-hidden="true"><div class="sp-snow">${'<i></i>'.repeat(14)}</div><div class="ot-deco-pcs">${pcs}</div></div>
      <label class="check-field ot-switch"><input type="checkbox" id="ot-winter"${on ? ' checked' : ''}> 겨울 꾸밈 <small class="muted">(3월 1일까지)</small></label>
      <p class="ot-note muted small">계정·설정에서 언제든 끄고 켤 수 있어요. 3월 2일부터는 저절로 사라져요.</p>`;
  }

  /* ---------- 화면 전체 창 ---------- */
  function paint(focusHead) {
    if (!box) return;
    const c = CARDS[step];
    const sea = Season();
    $('#ot-dots').innerHTML = CARDS.map((x, i) => `<i class="${i < step ? 'done' : i === step ? 'on' : ''}"></i>`).join('');
    $('#ot-count').textContent = `${step + 1}/${N}`;
    const body = $('#ot-body');
    body.innerHTML = c.id === 'dates' ? cardDates() : c.id === 'goal' ? cardGoal() : c.id === 'season' ? cardSeason() : cardDeco();
    body.dataset.card = c.id; // 낮은 가로 화면에서 카드마다 두 칸으로 놓는다 (styles.css)
    body.scrollTop = 0;
    if (c.id === 'dates') $('#ot-span').innerHTML = spanText();
    if (c.id === 'goal') $('#ot-goal-line').innerHTML = goalLine();
    // 아래 단추: 이전 · (건너뛰기) · 다음
    const joined = !!(sea && sea.joined());
    const skip = c.id === 'dates' ? '나중에 넣기' : c.id === 'goal' ? '나중에 정하기' : '';
    const nextLabel = step === N - 1 ? '준비 끝' : '다음';
    const nextPrimary = c.id !== 'season' || joined;
    $('#ot-foot').innerHTML = `${step ? '<button class="btn link ot-prev" type="button" data-ot="prev">이전</button>' : '<span></span>'}` +
      `<span class="ot-foot-r">${skip ? `<button class="btn link" type="button" data-ot="skip">${skip}</button>` : ''}` +
      `<button class="btn${nextPrimary ? ' primary' : ''} ot-next" type="button" data-ot="next">${nextLabel}</button></span>`;
    box.setAttribute('aria-label', `방학 준비 ${step + 1}/${N}: ${c.name}`);
    requestAnimationFrame(moreHint);
    if (focusHead) { const h = $('#ot-h'); if (h) h.focus({ preventScroll: true }); }
    if (c.id === 'season' && !joined && rankCount === null && sea && root.Cloud && root.Cloud.user) {
      sea.count().then((n) => { if (n && box && CARDS[step].id === 'season' && rankCount !== n) { rankCount = n; repaintRank(); } }).catch(() => {});
    }
  }

  // 카드가 화면보다 길면 아래 단추 줄 위에 그늘과 ⌄ 표시 (끝까지 내리면 사라짐)
  function moreHint() {
    if (!box) return;
    const body = $('#ot-body'), foot = $('#ot-foot'), more = $('#ot-more');
    if (!body || !foot || !more) return;
    const left = body.scrollHeight - body.scrollTop - body.clientHeight;
    box.classList.toggle('more', left > 6);
    more.style.bottom = foot.offsetHeight + 8 + 'px';
  }
  function open(o) {
    if (box || !live()) return false;
    o = o || {};
    const m = mem();
    step = o.again || m.done ? 0 : Math.max(0, Math.min(N - 1, m.step | 0));
    const v = vacNow();
    draft = v ? { start: v.start, end: v.end, school: v.school.slice() } : { start: '', end: '', school: [] };
    const g = v && v.goal ? v.goal : m.goal || 0;
    const t = goalTiers().find((x) => x.h * 60 === g);
    pick = t ? t.id : null;
    rankCount = null;
    lastFocus = doc.activeElement;
    box = doc.createElement('div');
    box.className = 'ot';
    box.id = 'ot';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.innerHTML = `<div class="ot-in">
      <div class="ot-top"><span class="ot-title">${snow()}방학 준비</span><span class="ot-dots" id="ot-dots" aria-hidden="true"></span><span class="ot-count" id="ot-count"></span>
        <button class="icon-btn ot-x" type="button" data-ot="close" aria-label="닫기 (다음에 이어 하기)" title="닫기 (다음에 이어 하기)"><svg class="ic" aria-hidden="true"><use href="#i-x"/></svg></button></div>
      <div class="ot-body" id="ot-body"></div>
      <div class="ot-foot" id="ot-foot"></div>
      <span class="ot-more" id="ot-more" aria-hidden="true"><svg class="ic"><use href="#i-chev"/></svg></span>
    </div>`;
    inerted = Array.from(doc.body.children).filter((el) => el !== box && !el.inert && el.id !== 'toast');
    inerted.forEach((el) => { el.inert = true; });
    doc.body.appendChild(box);
    $('#ot-body').addEventListener('scroll', moreHint, { passive: true });
    // 카드 안 내용이 바뀌어 길이가 달라질 때도 (순위 상자, 날짜 줄, 오류 글 등)
    if (root.MutationObserver) new MutationObserver(() => requestAnimationFrame(moreHint)).observe($('#ot-body'), { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
    doc.documentElement.classList.add('ot-on');
    save({ step, done: false });
    paint(true);
    requestAnimationFrame(() => { if (box) box.classList.add('in'); });
    renderHome();
    return true;
  }
  function close(silent) {
    if (!box) return false;
    const b = box;
    box = null;
    b.removeAttribute('id');
    b.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    inerted.forEach((el) => { el.inert = false; });
    inerted = [];
    doc.documentElement.classList.remove('ot-on');
    b.classList.remove('in');
    b.classList.add('out');
    setTimeout(() => b.remove(), 220);
    try { if (lastFocus && lastFocus.focus && doc.contains(lastFocus)) lastFocus.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
    if (!silent && !mem().done) toast(mem().step > 0 ? '홈의 ‘방학 준비 마저 하기’로 이어서 할 수 있어요' : '홈의 ‘방학 준비하기’로 언제든 다시 열 수 있어요');
    renderHome();
    return true;
  }
  function go(to) {
    step = Math.max(0, Math.min(N - 1, to));
    save({ step });
    paint(true);
  }

  /* ---------- 카드마다 저장 ---------- */
  function setErr(msg) { const e = $('#ot-err'); if (e) { e.textContent = msg || ''; e.hidden = !msg; } }
  function saveDates() {
    const a = draft.start, b = draft.end;
    if (!W.isKey(a) || !W.isKey(b)) { setErr('방학 첫날과 마지막 날을 골라 주세요. 아직 모르면 ‘나중에 넣기’를 눌러요.'); return false; }
    if (b < a) { setErr('마지막 날이 첫날보다 앞이에요.'); return false; }
    if (W.daysBetween(a, b) > 200) { setErr('방학이 너무 길어요. 날짜를 다시 확인해 주세요.'); return false; }
    const pending = mem().goal || 0;
    store.update((s) => {
      const old = s.settings.vac && typeof s.settings.vac === 'object' ? s.settings.vac : {};
      const vac = Object.assign({}, old, { start: a, end: b, school: [...new Set(draft.school)].filter((k) => k >= a && k <= b).sort() });
      if (!vac.morning) vac.morning = W.MORNING;
      if (pending && !vac.goal) vac.goal = pending;
      s.settings.vac = vac;
      // 방학 목표 시험의 날짜도 방학 마지막 날로 (js/season.js와 같게)
      s.exams.forEach((ex) => { if (ex && ex.vac) ex.date = b; });
    });
    if (pending) save({ goal: 0 });
    return true;
  }
  function saveGoal() {
    const t = goalTiers().find((x) => x.id === pick);
    if (!t) return true;
    const min = t.h * 60;
    if (vacNow()) {
      store.update((s) => { if (s.settings.vac && typeof s.settings.vac === 'object') s.settings.vac.goal = min; });
      save({ goal: 0, target: t.id });
    } else save({ goal: min, target: t.id }); // 날짜를 넣을 때 방학 하루 목표로 들어간다
    return true;
  }
  function next() {
    const c = CARDS[step];
    if (c.id === 'dates' && !saveDates()) return;
    if (c.id === 'goal' && !saveGoal()) return;
    if (step < N - 1) return go(step + 1);
    finish();
  }
  function finish() {
    save({ done: true, step: 0 });
    close(true);
    App.go('home');
    setTimeout(spotlight, 380);
  }
  async function join() {
    const sea = Season();
    const el = $('#ot-nick');
    if (!sea || !el) return;
    const n = sea.cleanName(el.value);
    if (!n) { toast('별명은 한글·영어·숫자·빈칸·_·-로 12글자까지 쓸 수 있어요.'); el.focus(); return; }
    const btn = box && box.querySelector('[data-ot="join"]');
    if (btn) btn.disabled = true;
    let ok = false;
    try { ok = await sea.join(n); } catch (e) { ok = false; }
    if (!box) return;
    if (btn) btn.disabled = false;
    if (ok && CARDS[step].id === 'season') paint(false);
  }

  /* ---------- 홈 두 곳 짚어 주기 ---------- */
  let spot = null;
  // 겨울방학 칸이 지금 보여 주는 것에 맞춘 설명 (방학 전에는 '방학까지 D-n'만 있다)
  function vacTip(v) {
    if (!v) return '방학 날짜를 넣으면 여기에 개학 D-day와 오늘 목표가 나와요.';
    const ph = W.vacPhase(v, tk()).phase;
    if (ph === 'before') return '지금은 방학까지 남은 날과 방학 하루 목표가 보여요. 방학이 시작되면 개학 D-day, 오늘 목표, 아침 도장이 여기 나와요.';
    if (ph === 'after') return '방학이 끝났어요. ‘방학 결산 카드’로 방학 동안 공부한 것을 돌아봐요.';
    return '개학 D-day, 오늘 목표, 아침 도장이 여기 있어요. 날짜·목표는 ‘날짜·목표 바꾸기’에서 고쳐요.';
  }
  function spotTargets() {
    const v = vacNow();
    return [
      { el: $doc('#h-vac-panel'), t: '겨울방학 칸', d: vacTip(v) },
      { el: $doc('#h-season-panel'), t: '겨울 시즌 칸', d: W.seasonPhase(tk()).phase === 'before' ? '시즌이 시작되면 지금 등급과 다음 등급까지 남은 시간이 여기 나와요. ‘시즌 보기’에서 전체 순위와 이번 주 도전 과제를 봐요.' : '지금 등급과 다음 등급까지 남은 시간이 보여요. ‘시즌 보기’에서 전체 순위와 이번 주 도전 과제를 봐요.' },
    ].filter((x) => x.el && !x.el.hidden && x.el.offsetParent !== null);
  }
  function spotlight() {
    if (spot || App.view !== 'home') return;
    const list = spotTargets();
    if (!list.length) { toast('방학 준비 끝! 한 칸씩 가 봐요'); return; }
    let i = 0;
    spot = doc.createElement('div');
    spot.className = 'ot-spot';
    spot.setAttribute('role', 'dialog');
    spot.setAttribute('aria-modal', 'true');
    spot.innerHTML = '<div class="ot-hole"></div><div class="ot-tip" role="document"><b id="ot-tip-t"></b><p id="ot-tip-d"></p><div class="ot-tip-foot"><span class="muted small" id="ot-tip-n"></span><button class="btn primary sm" type="button" id="ot-tip-ok"></button></div></div>';
    doc.body.appendChild(spot);
    const hole = spot.querySelector('.ot-hole'), tip = spot.querySelector('.ot-tip');
    const place = () => {
      if (!spot) return;
      const r = list[i].el.getBoundingClientRect();
      const pad = 6;
      Object.assign(hole.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
      const vh = root.innerHeight, tw = Math.min(340, root.innerWidth - 24);
      tip.style.width = tw + 'px';
      tip.style.left = Math.max(12, Math.min(root.innerWidth - tw - 12, r.left + r.width / 2 - tw / 2)) + 'px';
      const th = tip.offsetHeight;
      const below = r.bottom + pad + 12;
      tip.style.top = (below + th <= vh - 12 ? below : Math.max(12, r.top - pad - 12 - th)) + 'px';
    };
    const show = () => {
      const x = list[i];
      x.el.scrollIntoView({ block: 'center', behavior: 'auto' });
      $doc('#ot-tip-t').textContent = x.t;
      $doc('#ot-tip-d').textContent = x.d;
      $doc('#ot-tip-n').textContent = list.length > 1 ? `${i + 1}/${list.length}` : '';
      $doc('#ot-tip-ok').textContent = i < list.length - 1 ? '다음' : '알겠어요';
      spot.setAttribute('aria-label', x.t);
      place();
      $doc('#ot-tip-ok').focus({ preventScroll: true });
    };
    const step2 = () => { if (++i < list.length) show(); else endSpot(true); };
    spot.addEventListener('click', step2);
    root.addEventListener('resize', place);
    root.addEventListener('scroll', place, true);
    spot._off = () => { root.removeEventListener('resize', place); root.removeEventListener('scroll', place, true); };
    show();
    requestAnimationFrame(() => { if (spot) spot.classList.add('in'); });
  }
  function endSpot(done) {
    if (!spot) return false;
    const s = spot;
    spot = null;
    s._off();
    s.classList.remove('in');
    setTimeout(() => s.remove(), 200);
    if (done) toast('방학 준비 끝! 한 칸씩 가 봐요');
    return true;
  }

  /* ---------- 홈 띠 · 설정 단추 ---------- */
  function renderHome() {
    const m = mem();
    const show = live() && !m.done && !m.off && !box;
    let strip = $doc('#ot-strip');
    if (!show) { if (strip) strip.hidden = true; }
    else {
      if (!strip) {
        const tag = doc.querySelector('#view-home > .tagline');
        if (!tag) return;
        strip = doc.createElement('div');
        strip.className = 'ot-strip';
        strip.id = 'ot-strip';
        tag.after(strip);
      }
      strip.hidden = false;
      const mid = m.step > 0;
      // 띠 전체가 여는 단추, ✕는 오른쪽 위 모서리에 따로 (5.0 화면 비평 2번: '›'와 ✕가 붙어 있어 열려다 닫기 쉬웠음)
      strip.innerHTML = `<button class="ot-strip-go" type="button" data-ot="open">${snow()}<span><b>${mid ? `방학 준비 마저 하기 (${m.step}/${N})` : '방학 준비하기'}</b>` +
        `<small>${mid ? `${CARDS[m.step].name}부터 이어서` : `${N}단계 · 1분이면 끝`}</small></span></button>` +
        '<button class="icon-btn ot-strip-x" type="button" data-ot="hide" aria-label="방학 준비 띠 숨기기" title="숨기기"><svg class="ic" aria-hidden="true"><use href="#i-x"/></svg></button>';
    }
    const again = $doc('#ot-again');
    if (again) again.hidden = !live();
  }

  /* ---------- 누르기 ---------- */
  doc.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-ot]');
    if (b) {
      const a = b.dataset.ot;
      if (a === 'open') open();
      else if (a === 'again') { if (!open({ again: true })) toast('겨울 시즌이 끝나서 방학 준비를 열 수 없어요'); }
      else if (a === 'hide') { save({ off: true }); renderHome(); toast('계정·설정의 ‘방학 준비 다시 하기’로 언제든 열 수 있어요'); }
      else if (!box) return;
      else if (a === 'close') close();
      else if (a === 'prev') go(step - 1);
      else if (a === 'skip') { setErr(''); go(step + 1); }
      else if (a === 'next') next();
      else if (a === 'join') join();
      else if (a === 'login') { save({ step }); close(true); App.go('account'); toast('로그인한 뒤 홈의 ‘방학 준비 마저 하기’로 돌아오면 돼요'); }
      return;
    }
    if (!box) return;
    const sug = e.target.closest('#ot-sug');
    if (sug) {
      const sc = W.SCHOOL;
      draft = { start: sc.start, end: sc.end, school: sc.school.slice() };
      setErr('');
      paint(false);
      const s2 = $('#ot-sug'); if (s2) s2.focus({ preventScroll: true });
      return;
    }
    const tier = e.target.closest('[data-ot-tier]');
    if (tier) {
      pick = pick === tier.dataset.otTier ? null : tier.dataset.otTier;
      box.querySelectorAll('[data-ot-tier]').forEach((x) => { const on = x.dataset.otTier === pick; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
      $('#ot-goal-line').innerHTML = goalLine();
    }
  });
  doc.addEventListener('change', (e) => {
    if (!box) return;
    const id = e.target.id;
    if (id === 'ot-start' || id === 'ot-end') {
      draft[id === 'ot-start' ? 'start' : 'end'] = e.target.value;
      $('#ot-span').innerHTML = spanText();
      const sc = W.SCHOOL, used = draft.start === sc.start && draft.end === sc.end;
      const sug = $('#ot-sug');
      if (sug && !used && sug.classList.contains('on')) { sug.classList.remove('on'); sug.setAttribute('aria-pressed', 'false'); sug.querySelector('.ot-sug-go').textContent = '이 날짜 쓰기'; }
      setErr('');
    } else if (id === 'ot-winter') {
      if (root.Features) root.Features.set('winter', e.target.checked);
    }
  });
  doc.addEventListener('keydown', (e) => {
    if (spot && e.key === 'Escape') { endSpot(false); return; }
    if (!box) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Enter' && e.target && e.target.id === 'ot-nick') { e.preventDefault(); join(); }
  });
  // 로그인·순위 참여가 바뀌면 카드 ③을 다시 그린다
  store.subscribe(() => { if (box && CARDS[step].id === 'season') repaintRank(); });

  root.addEventListener('resize', () => requestAnimationFrame(moreHint));
  // 띠는 홈을 그릴 때마다 (js/app.js renderHome)
  renderHome();
  root.OT = {
    open, close: () => close(true), available: live, isOpen: () => !!(box || spot), renderHome,
    back: () => endSpot(false) || close(),
    state: mem,
  };
  // js/season.js가 먼저 읽혀 OT 없이 홈 칸을 그렸으므로, 띠와 겨울방학 안내 칸이 같이 뜨지 않게 한 번 더
  if (App.view === 'home') seaHome();
})(typeof window !== 'undefined' ? window : globalThis);
