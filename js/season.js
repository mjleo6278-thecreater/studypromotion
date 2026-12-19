/* 겨울방학 모드·겨울 시즌 화면 (v5.0). 계산은 js/winter.js, 전체 순위 서버는 worker/src/season.js
 * - 홈 '겨울방학' 칸(#h-vac-panel): 방학까지·개학까지 D-day, 오늘 목표(방학·등교일), 아침 도장, 방학 목표 진행
 * - 홈 '겨울 시즌' 칸(#h-season-panel): 내 등급, 다음 등급까지, 이번 주 도전 과제, 전체 순위 몇 위
 * - 시즌 화면(#view-season, App.go('season')): 등급 사다리, 도전 과제·눈송이 도장, 전체 순위, 주마다 방학 돌아보기
 * - 방학 날짜 창(Season.openVac): 날짜는 각자 넣고, 추천으로 대일외고 방학 기간(Winter.SCHOOL)을 보여 준다
 * - 방학 목표: 시험 범위의 시험 하나({ vac: true }) → 범위처럼 체크, 다 끝내면 프로모션 효과(js/promo.js)
 * - 방학 결산 카드(#wv-report) + 인증 이미지(js/share.js StudyCard.renderWinter)
 * - 겨울 꾸밈: 기능 'winter'. html.winter(3월 1일까지) + html.off-winter(껐을 때). 첫 화면용 사본 localStorage studypromotion.winter
 */
(function (root) {
  const doc = root.document;
  const App = root.App, W = root.Winter, Stats = root.Stats, Scope = root.Scope;
  if (!doc || !App || !W) return;
  const { store, $, esc, toast } = App;
  const fmt = (m) => Stats.formatMinutes(Math.max(0, Math.round(m)));
  const tk = () => App.todayKey();
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* 저장이 막힌 환경 */ } };
  const featOn = (id) => !root.Features || root.Features.on(id);
  const WEEK = '일월화수목금토';
  const dayLabel = (k) => `${W.md(k)}(${WEEK[W.weekday(k)]})`;
  const S = W.SEASON;
  const DECO_END = W.addDay(S.end, 1); // 이날부터 겨울 꾸밈이 저절로 꺼진다
  const LATE = 14; // 시즌·방학이 끝나고 며칠 동안 홈에 결과를 보여 줄지

  // 등급 말 그림 (그림은 js/winter.js PIECES. 겨울 꾸밈이면 목도리)
  function pieceSvg(id, cls) {
    const p = W.PIECES[id] || W.PIECES.pawn;
    return `<svg class="tier-pc tp-${id}${cls ? ' ' + cls : ''}" viewBox="0 0 20 20" aria-hidden="true">${p.parts.map((d) => `<path d="${d}" fill-rule="evenodd"/>`).join('')}${p.scarf ? `<path class="scarf" d="${p.scarf}"/>` : ''}</svg>`;
  }
  const snow = (cls) => `<svg class="ic${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-snow"/></svg>`;

  /* ---------- 겨울 꾸밈 ---------- */
  function decoSync() {
    const on = featOn('winter');
    lsSet('studypromotion.winter', on ? null : 'off');
    doc.documentElement.classList.toggle('winter', tk() < DECO_END);
    const sw = $('#set-winter');
    if (sw) { sw.checked = on; const row = sw.closest('.wv-deco'); if (row) row.hidden = tk() >= DECO_END; }
  }
  const setWinter = $('#set-winter');
  if (setWinter) setWinter.addEventListener('change', () => { if (root.Features) root.Features.set('winter', setWinter.checked); decoSync(); });
  if (root.Features && root.Features.onChange) root.Features.onChange(decoSync);

  /* ---------- 입력 창 (방학 날짜·방학 목표·별명) ---------- */
  let dlgSubmit = null, dlgReturn = null;
  function openDlg(o) {
    const dlg = $('#wv-dlg');
    if (dlg.hidden) dlgReturn = doc.activeElement;
    $('#wv-dlg-h').textContent = o.title;
    $('#wv-dlg-body').innerHTML = o.body;
    $('#wv-dlg-ok').textContent = o.ok || '확인';
    $('#wv-dlg-ok').disabled = false;
    setErr('');
    dlgSubmit = o.submit;
    dlg.hidden = false;
    if (root.UI) { root.UI.enhanceAll($('#wv-dlg-body')); root.UI.enhanceInputs($('#wv-dlg-body')); }
    if (o.onOpen) o.onOpen();
    const f = o.focus ? $(o.focus) : null;
    setTimeout(() => { try { (f || $('#wv-dlg-ok')).focus(); } catch (e) { /* 무시 */ } }, 30);
  }
  function closeDlg() {
    $('#wv-dlg').hidden = true;
    dlgSubmit = null;
    if (dlgReturn && doc.contains(dlgReturn)) { try { dlgReturn.focus(); } catch (e) { /* 무시 */ } }
    dlgReturn = null;
  }
  function setErr(msg) { const e = $('#wv-dlg-err'); e.textContent = msg || ''; e.hidden = !msg; }
  $('#wv-dlg-cancel').addEventListener('click', closeDlg);
  $('#wv-dlg').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeDlg(); } });
  $('#wv-form').addEventListener('input', () => setErr(''));
  $('#wv-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const ok = $('#wv-dlg-ok');
    if (!dlgSubmit || ok.disabled) return;
    ok.disabled = true;
    try { if (await dlgSubmit()) closeDlg(); }
    catch (err) { setErr(ERR[err && err.code] || ERR.server); }
    finally { ok.disabled = false; }
  });

  /* ---------- 방학 날짜 창 ---------- */
  const GOALS = []; for (let m = 60; m <= 720; m += 30) GOALS.push(m);
  const SGOALS = [0, 30].concat(GOALS.filter((m) => m <= 480));
  const MORNINGS = [6, 7, 8, 9, 10, 11].map((h) => h * 60);
  const opts = (list, cur, label) => list.map((v) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(label(v))}</option>`).join('');
  function openVac() {
    const st = store.get();
    const cur = W.vacOf(st.settings);
    const base = +st.settings.dailyGoalMin || 120;
    let school = cur ? cur.school.slice() : [];
    const sc = W.SCHOOL;
    const scDays = W.daysBetween(sc.start, sc.end) + 1;
    const goalCur = cur && cur.goal ? cur.goal : 0;
    const sgoalCur = cur && cur.schoolGoal !== null ? cur.schoolGoal : -1;
    const two3 = (g) => `방학 하루 목표의 3분의 2 (${fmt(Math.round(((+g || base) * 2) / 3 / 10) * 10)})`; // 등교일 기본 = 방학 하루 목표의 3분의 2 (Winter.schoolGoal과 같은 계산)
    openDlg({
      title: '겨울방학 날짜', ok: '저장',
      body: `<div class="wv-sug">
          <div class="wv-sug-t"><b>추천 · ${esc(sc.name)} 겨울방학</b>
            <span>${dayLabel(sc.start)} ~ ${dayLabel(sc.end)} · ${scDays}일</span>
            <span>개학 ${dayLabel(W.addDay(sc.end, 1))}</span>
            <span>등교일 ${sc.school.map(W.mdShort).join(' · ')}</span></div>
          <button class="btn sm" type="button" id="wv-use">이 날짜 쓰기</button>
        </div>
        <div class="wv-2">
          <label class="wv-f"><span class="wv-lab">방학 첫날</span><input type="date" id="wv-start" value="${cur ? cur.start : ''}" placeholder="날짜 고르기"></label>
          <label class="wv-f"><span class="wv-lab">방학 마지막 날</span><input type="date" id="wv-end" value="${cur ? cur.end : ''}" placeholder="날짜 고르기"></label>
        </div>
        <p class="wv-span muted small" id="wv-span"></p>
        <div class="wv-f"><span class="wv-lab">방학 중 등교일 <small>이날은 하루 목표를 낮춰요</small></span>
          <div class="wv-chips" id="wv-chips"></div>
          <input type="date" id="wv-add" placeholder="＋ 등교일 더하기" aria-label="등교일 더하기"></div>
        <label class="wv-f"><span class="wv-lab">방학 하루 목표</span><select id="wv-goal">${opts([0].concat(GOALS), goalCur, (v) => (v ? fmt(v) : `평소대로 (${fmt(base)})`))}</select></label>
          <label class="wv-f"><span class="wv-lab">등교일 하루 목표</span><select id="wv-sgoal">${opts([-1].concat(SGOALS), sgoalCur, (v) => (v < 0 ? two3(goalCur) : v ? fmt(v) : '목표 없음'))}</select></label>
        <label class="wv-f"><span class="wv-lab">아침 도장 <small>이 시각 전에 공부를 시작한 날 (새벽 5시부터)</small></span><select id="wv-morning">${opts(MORNINGS, cur ? cur.morning : W.MORNING, (v) => `아침 ${v / 60}시 전`)}</select></label>
        ${cur ? '<button class="btn link danger wv-off" type="button" id="wv-off">겨울방학 모드 끄기</button>' : ''}`,
      focus: cur ? null : '#wv-use',
      onOpen: () => {
        const draw = () => {
          const a = $('#wv-start').value, b = $('#wv-end').value;
          const ok = W.isKey(a) && W.isKey(b) && b >= a;
          $('#wv-span').textContent = ok ? `방학 ${W.daysBetween(a, b) + 1}일 · 개학 ${dayLabel(W.addDay(b, 1))}` : '방학 마지막 날은 개학 전날이에요.';
          const list = school.slice().sort();
          $('#wv-chips').innerHTML = list.length ? list.map((k) => {
            const out = ok && (k < a || k > b);
            return `<button type="button" class="wv-chip${out ? ' out' : ''}" data-wv-rm="${k}" aria-label="${dayLabel(k)} 등교일 빼기">${dayLabel(k)}${out ? ' · 방학 밖' : ''}<i aria-hidden="true">✕</i></button>`;
          }).join('') : '<span class="muted small">없음</span>';
        };
        $('#wv-goal').addEventListener('change', () => { const o = $('#wv-sgoal option[value="-1"]'); if (o) o.textContent = two3($('#wv-goal').value); });
        $('#wv-use').addEventListener('click', () => {
          $('#wv-start').value = sc.start;
          $('#wv-end').value = sc.end;
          school = sc.school.slice();
          draw();
          setErr('');
        });
        ['#wv-start', '#wv-end'].forEach((s) => $(s).addEventListener('change', draw));
        $('#wv-add').addEventListener('change', () => {
          const k = $('#wv-add').value;
          if (W.isKey(k) && !school.includes(k)) school.push(k);
          $('#wv-add').value = '';
          draw();
        });
        $('#wv-chips').addEventListener('click', (e) => {
          const b = e.target.closest('[data-wv-rm]');
          if (!b) return;
          school = school.filter((k) => k !== b.dataset.wvRm);
          draw();
        });
        const off = $('#wv-off');
        if (off) off.addEventListener('click', async () => {
          closeDlg();
          const yes = await App.ask('겨울방학 모드를 끌까요? 공부 기록과 방학 목표는 그대로 남아요.', { ok: '끄기' });
          if (!yes) return;
          store.update((s) => { delete s.settings.vac; });
          toast('겨울방학 모드를 껐어요');
        });
        draw();
      },
      submit: () => {
        const a = $('#wv-start').value, b = $('#wv-end').value;
        if (!W.isKey(a) || !W.isKey(b)) { setErr('방학 첫날과 마지막 날을 골라 주세요.'); return false; }
        if (b < a) { setErr('마지막 날이 첫날보다 앞이에요.'); return false; }
        if (W.daysBetween(a, b) > 200) { setErr('방학이 너무 길어요. 날짜를 다시 확인해 주세요.'); return false; }
        const goal = +$('#wv-goal').value || 0, sgoal = +$('#wv-sgoal').value;
        const vac = { start: a, end: b, school: [...new Set(school)].filter((k) => k >= a && k <= b).sort(), morning: +$('#wv-morning').value || W.MORNING };
        if (goal) vac.goal = goal;
        if (sgoal >= 0) vac.schoolGoal = sgoal;
        const first = !W.vacOf(store.get().settings);
        store.update((s) => {
          s.settings.vac = vac;
          // 방학 목표 시험의 날짜도 방학 마지막 날로 맞춘다
          s.exams.forEach((ex) => { if (ex && ex.vac) ex.date = b; });
        });
        toast(first ? '겨울방학 모드를 켰어요 ❄' : '방학 날짜를 바꿨어요');
        return true;
      },
    });
  }

  /* ---------- 방학 목표 ---------- */
  function openGoals() {
    const vac = W.vacOf(store.get().settings);
    if (!vac) return openVac();
    openDlg({
      title: '방학 목표 만들기', ok: '만들기',
      body: `<p class="muted small wv-help">한 줄에 목표 하나씩 적어요. 줄 앞을 띄우면 그 목표의 작은 단계가 돼요. 범위처럼 하나씩 체크하고, 모두 끝내면 프로모션!</p>
        <textarea id="wv-goals" rows="8" maxlength="4000" spellcheck="false" placeholder="${esc('수학 기출 3회독\n  수1\n  수2\n영어 단어 2000개\n스페인어 DELE B1 준비')}"></textarea>
        <p class="muted small">방학 마지막 날(${dayLabel(vac.end)})을 마감으로 둬요. 범위 탭에서 언제든 고칠 수 있어요.</p>`,
      focus: '#wv-goals',
      submit: () => {
        const tree = Scope.parseOutline($('#wv-goals').value);
        if (!tree.length) { setErr('목표를 한 줄 이상 적어 주세요.'); return false; }
        const id = App.uid();
        store.update((s) => {
          s.exams.push({ id, name: '겨울방학 목표', date: vac.end, vac: true, createdAt: Date.now() });
          s.activeExamId = id;
          Scope.addOutline(s.topics, id, tree, App.uid);
        }, { undoable: true });
        toast(`방학 목표 ${tree.length}개를 만들었어요`, { action: '범위에서 보기', onAction: () => App.go('board') });
        return true;
      },
    });
  }
  function goalRow(st) {
    const ex = W.vacExam(st);
    if (!ex) return `<div class="wv-goal empty"><span>방학 목표를 적어 두면 범위처럼 체크하고, 다 끝내면 프로모션!</span><button class="btn sm" type="button" data-wv="goals">방학 목표 만들기</button></div>`;
    const p = Scope.progressOf(st.topics, ex, App.now());
    return `<a class="wv-goal" href="#board" data-open-exam="${esc(ex.id)}"><span class="wv-goal-name">${esc(ex.name)}</span>` +
      `<span class="pawn-track" aria-label="진행률 ${p.pct}%">${App.pawnTrack(p.pct)}</span><span class="wv-goal-pct">${p.total ? `${p.done}/${p.total} · ${p.pct}%` : '목표 적기'}</span></a>`;
  }

  /* ---------- 홈: 겨울방학 칸 ---------- */
  function morningWeek(st, vac, t) {
    const sessions = st.sessions;
    const mon = W.mondayOf(t);
    let got = 0;
    const cells = W.dayList(mon, W.addDay(mon, 6)).map((k) => {
      const inv = W.inVac(vac, k);
      const ok = inv && k <= t && W.morningOk(W.firstStart(sessions, k), vac.morning);
      if (ok) got++;
      return `<i class="wv-m${ok ? ' on' : ''}${k === t ? ' today' : ''}${inv ? '' : ' off'}" title="${dayLabel(k)}">${WEEK[W.weekday(k)]}</i>`;
    }).join('');
    return `<div class="wv-morning"><span class="wv-m-lab">아침 도장 <b>${got}</b> <small>${vac.morning / 60}시 전 시작</small></span><span class="wv-m-row">${cells}</span></div>`;
  }
  function renderVacHome() {
    const panel = $('#h-vac-panel'), el = $('#h-vac');
    if (!panel || !el) return;
    const st = store.get(), t = tk();
    const vac = W.vacOf(st.settings);
    const title = $('#h-vac-title');
    if (!vac) {
      // 아직 방학 날짜를 안 넣었으면, 겨울방학 철(추천 방학이 끝나기 전)에만 넣어 보라고
      // 홈 위 '방학 준비하기' 띠(js/ot.js)가 보이는 동안에는 같은 안내를 두 번 하지 않는다 (5.0 화면 비평: 안내는 한 번에 하나)
      const ot = root.OT && root.OT.available && root.OT.available() && root.OT.state ? root.OT.state() : null;
      panel.hidden = t > W.SCHOOL.end || !!(ot && !ot.done && !ot.off);
      if (panel.hidden) return;
      title.textContent = '겨울방학';
      el.innerHTML = `<p class="wv-lead">방학 날짜를 넣으면 개학 D-day, 방학 하루 목표, 아침 도장, 방학 결산 카드를 볼 수 있어요.</p>
        <div class="wv-actions"><button class="btn primary sm" type="button" data-wv="vac">방학 날짜 넣기</button><span class="muted small">추천: ${esc(W.SCHOOL.name)} ${W.md(W.SCHOOL.start)} ~ ${W.md(W.SCHOOL.end)}</span>
        <button class="btn link sm wv-skip" type="button" data-wv="skip">안 쓸래요</button></div>`;
      return;
    }
    const ph = W.vacPhase(vac, t);
    if (ph.phase === 'after' && ph.since > LATE) { panel.hidden = true; return; }
    panel.hidden = false;
    title.textContent = '겨울방학';
    const goal = W.vacGoal(st.settings, vac), sgoal = W.schoolGoal(st.settings, vac);
    const goalText = `방학 하루 목표 ${fmt(goal)}${vac.school.length ? ` · 등교일 ${sgoal ? fmt(sgoal) : '목표 없음'}` : ''}`;
    let html = '';
    if (ph.phase === 'before') {
      html = `<div class="wv-big"><b>방학까지 D-${ph.dLeft}</b><span>${dayLabel(vac.start)} ~ ${dayLabel(vac.end)} · ${vac.days}일</span></div>
        <p class="wv-line muted small">${esc(goalText)}</p>${goalRow(st)}`;
    } else if (ph.phase === 'on') {
      const school = W.isSchoolDay(vac, t);
      const nextSchool = vac.school.find((k) => k > t);
      const line = school ? `<b class="wv-tag">등교일</b> 오늘 목표 ${sgoal ? fmt(sgoal) : '없음'}<span class="muted"> · 방학 하루 목표 ${fmt(goal)}</span>`
        : `오늘 목표 ${fmt(goal)}${nextSchool ? `<span class="muted"> · 다음 등교일 ${dayLabel(nextSchool)}</span>` : ''}`;
      html = `<div class="wv-big"><b>개학 D-${ph.dLeft}</b><span>방학 ${ph.day}일째 / ${vac.days}일 · 개학 ${dayLabel(vac.back)}</span></div>
        <div class="wv-prog" role="img" aria-label="방학 ${ph.pct}% 지남"><i style="width:${ph.pct}%"></i></div>
        <p class="wv-line small">${line}</p>
        ${morningWeek(st, vac, t)}${goalRow(st)}`;
    } else {
      const r = W.review(st, st.settings, vac.start, vac.end);
      html = `<div class="wv-big"><b>겨울방학 끝!</b><span>${vac.days}일 동안 ${fmt(r.total)} · 공부한 날 ${r.days}일</span></div>${goalRow(st)}`;
    }
    html += `<div class="wv-actions">${ph.phase === 'before' ? '' : `<button class="btn sm${ph.phase === 'after' ? ' primary' : ''}" type="button" data-wv="report">${ph.phase === 'after' ? '방학 결산 카드' : '지금까지 결산'}</button>`}` +
      `<a class="btn sm" href="#season" data-go="season">주마다 돌아보기</a><button class="btn link sm" type="button" data-wv="vac">날짜·목표 바꾸기</button></div>`;
    el.innerHTML = html;
  }

  /* ---------- 홈: 겨울 시즌 칸 ---------- */
  const unitText = (c, v) => (c.unit === 'min' ? fmt(v) : c.unit === 'card' ? v + '장' : c.unit === 'subj' ? v + '과목' : c.unit === 'time' ? v + '번' : v + '일');
  const chalVal = (c) => (c.unit === 'min' ? `${fmt(c.value)} / ${fmt(c.target)}` : `${unitText(c, c.value)} / ${unitText(c, c.target)}`);
  function rankText() {
    const v = net.view;
    if (!v || !v.me) return '';
    return `전체 ${v.me.rank}위 / ${v.total}명`;
  }
  function renderSeasonHome() {
    const panel = $('#h-season-panel'), el = $('#h-season');
    if (!panel || !el) return;
    const st = store.get(), t = tk();
    const ph = W.seasonPhase(t);
    if (ph.phase === 'after' && W.daysBetween(S.end, t) > LATE) { panel.hidden = true; return; }
    panel.hidden = false;
    // 제목 아이콘은 체스 말(나이트): 눈송이인 겨울방학 칸과 한눈에 구분 (5.0 화면 비평)
    const hic = panel.querySelector('.panel-head h2 svg');
    if (hic && !hic.classList.contains('tier-pc')) hic.outerHTML = pieceSvg('knight', 'ic');
    if (ph.phase === 'before') {
      $('#h-season-sub').textContent = `${W.md(S.start)} 시작`;
      el.innerHTML = `<p class="wv-lead">겨울 시즌이 ${dayLabel(S.start)}에 시작해요 (D-${ph.dLeft}). 공부한 시간만큼 폰에서 퀸까지 등급이 올라가요.</p>`;
      return;
    }
    const s = W.seasonStats(st, t);
    const rk = rankText();
    $('#h-season-sub').textContent = ph.phase === 'on' ? `${ph.day}일째 · ${W.md(S.end)}까지` : '시즌 끝'; // D-day는 겨울방학 칸(개학 D-n) 하나만 (5.0 화면 비평)
    let html = `<a class="ss-home-me" href="#season" data-go="season">${pieceSvg(s.tier.id, 'mid')}<span class="ss-home-t"><b>${esc(s.tier.name)}</b>` +
      `<span class="muted small">${ph.phase === 'after' ? '최종 등급 · ' : ''}시즌 ${fmt(s.total)}${rk ? ' · ' + rk : ''}</span></span></a>`;
    if (s.next && ph.phase === 'on') html += `<div class="ss-next"><div class="bar"><div class="bar-fill" style="width:${s.pct}%"></div></div><span class="small">${esc(s.next.name)}까지 ${fmt(s.toNext)}</span></div>`;
    if (ph.phase === 'on' && !joined() && remote()) {
      const n = knownCount();
      html += `<button class="ss-cta" type="button" data-ss="go-join">${snow()}<span><b>전체 순위에 참여해 보세요</b><small>${n ? `지금 ${n}명이 겨루는 중 · ` : ''}별명과 시간만 보여요</small></span><i aria-hidden="true">›</i></button>`;
    }
    if (ph.phase === 'on') {
      const wk = W.week(st, W.weekIndexOf(t), t);
      html += `<ul class="ss-chal mini" aria-label="이번 주 도전 과제">${wk.list.map((c) => `<li class="${c.done ? 'done' : ''}">${snow('ss-flake')}<span class="ss-c-name">${esc(c.name)}</span><span class="ss-c-val">${chalVal(c)}</span></li>`).join('')}</ul>`;
    }
    el.innerHTML = html;
  }

  /* ---------- 시즌 화면 ---------- */
  function renderView() {
    const st = store.get(), t = tk();
    const ph = W.seasonPhase(t);
    const N = W.seasonDays();
    $('#ss-period').textContent = `${dayLabel(S.start)} ~ ${dayLabel(S.end)} · ${N}일` + (ph.phase === 'on' ? ` · ${ph.day}일째, 끝까지 D-${ph.dLeft}` : ph.phase === 'before' ? ` · 시작까지 D-${ph.dLeft}` : ' · 끝남');
    const s = W.seasonStats(st, t);
    const table = W.tierTable();
    let pace = '';
    if (ph.phase === 'on' && ph.day >= 3 && s.total > 0) {
      const proj = W.tierOf((s.total / ph.day) * N);
      pace = `<p class="ss-pace small">지금 속도(하루 평균 ${fmt(s.total / ph.day)})라면 시즌 끝엔 <b>${esc(proj.tier.name)}</b>${proj.index > s.index ? '까지 올라가요' : '예요'}.</p>`;
    }
    $('#ss-tier').innerHTML = `<div class="ss-me">${pieceSvg(s.tier.id, 'big')}<div><div class="ss-tname">${esc(s.tier.name)}</div>` +
      `<div class="ss-total">${fmt(s.total)}</div><div class="muted small">시즌 공부 시간 · 순위에 쓰는 시간 ${fmt(s.ranked)}</div></div></div>` +
      `<div class="ss-next"><div class="bar"><div class="bar-fill" style="width:${s.pct}%"></div></div><span class="small">${s.next ? `${esc(s.next.name)}까지 ${fmt(s.toNext)}` : '가장 높은 등급이에요 ♛'}</span></div>` + pace +
      `<ol class="ss-ladder">${table.map((x, i) => `<li class="${i <= s.index ? 'on' : ''}${i === s.index ? ' cur' : ''}">${pieceSvg(x.id)}<b>${esc(x.name)}</b><small>${x.min ? Math.round(x.min / 60) + '시간' : '시작'}</small><small class="muted">${x.h ? `하루 ${x.h}시간` : '&nbsp;'}</small></li>`).join('')}</ol>` +
      `<p class="muted small ss-note">등급은 시즌 동안 쌓은 공부 시간으로 정해요. 직접 기록도 들어가요(하루 24시간까지). 퀸은 ${N}일 중 90%(${Math.round(N * 0.9)}일) 동안 하루 8시간씩 공부하면 닿는 시간이에요.</p>`;
    renderWeek(st, t, ph);
    paintRank();
    renderVacReview(st, t);
    if (remote() && Date.now() - net.at > 30000) sync({ force: true });
  }
  function renderWeek(st, t, ph) {
    const box = $('#ss-week');
    if (ph.phase === 'before') { box.innerHTML = '<div class="panel-head"><h2>주간 도전 과제</h2></div><p class="muted">시즌이 시작되면 월요일마다 새 도전 과제 3개가 열려요.</p>'; return; }
    const cur = Math.min(W.weekIndexOf(t), W.weekCount() - 1);
    const wk = W.week(st, cur, t);
    const all = W.stamps(st, t);
    const weeks = [];
    for (let w = 0; w <= cur; w++) weeks.push(w === cur ? wk : W.week(st, w, t));
    box.innerHTML = `<div class="panel-head"><h2>${ph.phase === 'after' ? '마지막 주' : '이번 주'} 도전 과제</h2><span class="muted small">${W.mdShort(wk.from)} ~ ${W.mdShort(wk.to)} · 월요일마다 바뀌어요</span></div>
      <ul class="ss-chal">${wk.list.map((c) => `<li class="${c.done ? 'done' : ''}">${snow('ss-flake')}<div class="ss-c-body"><b>${esc(c.name)}</b>
        <div class="bar"><div class="bar-fill" style="width:${Math.round((c.value / c.target) * 100)}%"></div></div></div><span class="ss-c-val">${c.done ? '완료' : chalVal(c)}</span></li>`).join('')}</ul>
      <div class="ss-stamps"><span class="ss-st-lab">${snow()} 눈송이 도장 <b>${all.got}</b> <small class="muted">/ ${all.max}</small></span>
        <span class="ss-weeks">${weeks.map((w) => `<i class="ss-wk${w.stamps === 3 ? ' full' : ''}${w.index === cur ? ' now' : ''}" title="${w.index + 1}주 (${W.mdShort(w.from)}~): 도장 ${w.stamps}개">${w.index + 1}주<b>${w.stamps}</b></i>`).join('')}</span></div>
      <p class="muted small ss-note">도전 과제는 모두에게 같아요. 과제 하나를 끝낼 때마다 눈송이 도장 하나.</p>`;
  }
  function renderVacReview(st, t) {
    const box = $('#ss-vac');
    const vac = W.vacOf(st.settings);
    if (!vac) {
      box.innerHTML = `<div class="panel-head"><h2>내 겨울방학</h2></div><p class="muted">방학 날짜를 넣으면 여기에서 주마다 돌아볼 수 있어요.</p><button class="btn sm" type="button" data-wv="vac">방학 날짜 넣기</button>`;
      return;
    }
    const ph = W.vacPhase(vac, t);
    const head = `<div class="panel-head"><h2>내 겨울방학</h2><button class="btn link sm" type="button" data-wv="vac">날짜·목표 바꾸기</button></div>
      <p class="muted small">${dayLabel(vac.start)} ~ ${dayLabel(vac.end)} · ${vac.days}일${vac.school.length ? ` · 등교일 ${vac.school.length}일` : ''}</p>`;
    if (ph.phase === 'before') { box.innerHTML = head + `<p class="muted">방학이 시작되면 주마다 여기에 쌓여요 (D-${ph.dLeft}).</p>`; return; }
    const last = ph.phase === 'on' ? t : vac.end;
    const rows = [];
    for (let mon = W.mondayOf(vac.start), n = 1; mon <= last; mon = W.addDay(mon, 7), n++) {
      const from = mon < vac.start ? vac.start : mon;
      const end = W.addDay(mon, 6);
      const to = end > last ? last : end;
      const r = W.review(st, st.settings, from, to);
      const now = t >= from && t <= W.addDay(mon, 6) && ph.phase === 'on';
      rows.push(`<tr class="${now ? 'now' : ''}"><th scope="row">${n}주<small>${W.mdShort(from)}~${W.mdShort(to)}</small></th><td><b>${fmt(r.total)}</b></td><td>${r.days}/${r.span}</td><td>${r.goalDays}</td><td>${r.morningDays}</td></tr>`);
    }
    box.innerHTML = head + `<div class="ss-table-wrap"><table class="ss-table"><thead><tr><th scope="col">주</th><th scope="col">공부</th><th scope="col">공부한 날</th><th scope="col">목표 채움</th><th scope="col">아침 도장</th></tr></thead><tbody>${rows.reverse().join('')}</tbody></table></div>` +
      `<div class="wv-actions"><button class="btn sm primary" type="button" data-wv="report">${ph.phase === 'after' ? '방학 결산 카드' : '지금까지 결산'}</button></div>`;
  }

  /* ---------- 전체 순위 (서버와 주고받기) ---------- */
  const API = 'https://studypromotion-ai.mj-leo6278.workers.dev'; // AI 도우미·벽 튕기기 순위와 같은 서버
  const HOME = 'https://mjleo6278-thecreater.github.io'; // 서버는 이 주소의 앱에서 온 요청만 받는다
  const remote = () => location.origin === HOME;
  const user = () => (root.Cloud && root.Cloud.user) || null;
  const MEM = 'studypromotion.season'; // { u: 계정, joined, n: 별명, sent: 마지막으로 올린 기록 }
  const net = { view: null, busy: false, fail: null, at: 0, again: false };
  const ERR = {
    login: '로그인이 풀렸어요. 다시 로그인해 주세요.', name: '별명을 정해 주세요.',
    badname: '별명은 한글·영어·숫자·빈칸·_·-로 12글자까지 쓸 수 있어요.', bad: '보낼 기록이 이상해요. 앱을 새로 고친 뒤 다시 해 주세요.',
    owner: '만든 사람만 할 수 있어요.', over: '시즌이 끝나서 더는 올릴 수 없어요.',
    offline: '인터넷에 연결되지 않았어요.', server: '서버가 잠시 답하지 않아요. 조금 뒤에 다시 해 주세요.',
  };
  function cleanName(v) {
    if (typeof v !== 'string') return null;
    const s = v.normalize('NFC').replace(/\s+/g, ' ').trim();
    const n = [...s].length;
    return n && n <= 12 && /^[0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ _-]+$/.test(s) ? s : null;
  }
  function readMem() {
    try { const o = JSON.parse(lsGet(MEM) || 'null'); return o && typeof o === 'object' ? o : null; } catch (e) { return null; }
  }
  const writeMem = (o) => lsSet(MEM, JSON.stringify(o));
  function joined() {
    const u = user(), m = readMem();
    return !!(u && m && m.joined && m.u === u.uid);
  }
  // 별명 칸에 미리 넣을 이름: 지난번 별명 → 벽 튕기기 별명 → 그룹 별명
  function nameHint() {
    const m = readMem();
    if (m && cleanName(m.n)) return m.n;
    try { const o = JSON.parse(lsGet('studypromotion.eggName') || 'null'); if (o && cleanName(o.n)) return cleanName(o.n); } catch (e) { /* 무시 */ }
    try { const g = JSON.parse(lsGet('studypromotion.group') || 'null'); const n = g && g.s && g.s.me && g.s.me.n; if (cleanName(n)) return cleanName(n); } catch (e) { /* 무시 */ }
    return '';
  }
  const fail = (code) => Object.assign(new Error(code), { code });
  async function api(method, body) {
    const headers = {};
    const u = user();
    if (u) {
      try { headers.Authorization = 'Bearer ' + await u.getIdToken(); }
      catch (e) { if (method === 'POST') throw fail('offline'); }
    }
    if (body) headers['Content-Type'] = 'application/json';
    const ctl = root.AbortController ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctl) ctl.abort(); }, 12000);
    try {
      let res;
      try { res = await fetch(API + '/season', { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctl ? ctl.signal : undefined }); }
      catch (e) { throw fail('offline'); }
      let j = null;
      try { j = await res.json(); } catch (e) { /* 아래에서 */ }
      if (!res.ok || !j || !j.ok) throw fail((j && j.error) || 'server');
      return j;
    } finally { clearTimeout(timer); }
  }
  // 순위에 올리는 것: 시즌 날짜별로 잰 시간(타이머·스톱워치·잠금 타이머)과 등급 번호
  function payload() {
    const s = W.seasonStats(store.get(), tk());
    return { d: s.rankDays, k: s.index };
  }
  const sigOf = (p) => JSON.stringify([p.d, p.k]);
  const late = () => tk() > W.addDay(S.end, LATE);
  function gotView(v, sig) {
    net.view = v; net.fail = null; net.at = Date.now();
    if (Number.isInteger(v.total)) lsSet(COUNT_KEY, JSON.stringify({ n: v.total, at: Date.now() }));
    const u = user();
    if (!u || !v.signedIn) return;
    const m = readMem() || {};
    if (v.me) writeMem({ u: u.uid, joined: true, n: v.me.n, sent: sig || (m.u === u.uid ? m.sent : null) || null });
    else if (m.u === u.uid && m.joined && !sig) writeMem({ u: u.uid, joined: false, n: m.n }); // 다른 기기에서 빠졌거나 지워짐
  }
  // 참여했으면 기록이 바뀌었을 때 올리고, force면 (순위 화면을 열었을 때) 순위만이라도 받아 온다
  async function sync(o) {
    o = o || {};
    if (!remote()) return;
    if (net.busy) { net.again = net.again || o; return; }
    const ph = W.seasonPhase(tk()).phase;
    const p = joined() && ph !== 'before' && !late() ? payload() : null;
    const sig = p ? sigOf(p) : null;
    const put = !!p && sig !== (readMem() || {}).sent;
    if (!put && !o.force) return;
    net.busy = true;
    paintRank();
    try { gotView(await api(put ? 'POST' : 'GET', put ? p : null), put ? sig : null); }
    catch (e) {
      net.fail = e.code || 'server';
      if (e.code === 'name') { const m = readMem() || {}; writeMem({ u: m.u, joined: false, n: m.n }); }
    } finally {
      net.busy = false;
      paintRank();
      renderSeasonHome();
      if (net.again) { const a = net.again; net.again = false; sync(a === true ? {} : a); }
    }
  }
  let syncTimer = null;
  const soon = (ms) => { clearTimeout(syncTimer); syncTimer = setTimeout(() => sync(), ms); };
  store.subscribe(() => { if (joined()) soon(4000); });
  root.addEventListener('cloud-user', () => { if (App.view === 'season') sync({ force: true }); else if (joined()) soon(1500); });
  root.addEventListener('online', () => { if (joined()) soon(2000); });
  if (remote()) setTimeout(() => { if (joined()) sync({ force: true }); }, 3000);

  // 성공하면 true
  async function act(body, after) {
    if (net.busy) return false;
    net.busy = true;
    paintRank();
    try {
      const v = await api('POST', body);
      gotView(v, body.d ? sigOf(body) : null);
      if (after) after(v);
      return true;
    } catch (e) { toast(ERR[e.code] || ERR.server); return false; }
    finally { net.busy = false; paintRank(); renderSeasonHome(); }
  }
  // 순위에 참여하기 (별명 n). 로그인·앱 주소가 필요. 처음 안내(OT)도 이것을 부른다
  async function joinAs(name) {
    const n = cleanName(name);
    if (!n) { toast(ERR.badname); return false; }
    if (!remote()) { toast('전체 순위는 앱 주소에서 열었을 때 참여할 수 있어요'); return false; }
    if (!user()) { toast('로그인하면 순위에 참여할 수 있어요', { action: '로그인', onAction: () => App.go('account') }); return false; }
    if (late()) { toast(ERR.over); return false; }
    const p = payload();
    return act({ d: p.d, k: p.k, name: n }, () => toast(`'${n}'${Stats.josa(n, '으로/로')} 순위에 들어갔어요`));
  }
  function join() {
    const el = $('#ss-nick');
    if (!cleanName(el.value)) { toast(ERR.badname); el.focus(); return; }
    joinAs(el.value);
  }
  // 참여한 사람 수 (순위를 받아 둔 적이 없으면 한 번 받아 온다). 모르면 null
  async function count() {
    if (!remote()) return null;
    if (!net.view || Date.now() - net.at > 60000) await sync({ force: true });
    return net.view ? net.view.total : null;
  }
  // 참여하지 않은 사람에게 홈에서 참여를 권할 때 쓰는 참여자 수 (6시간에 한 번만 서버에 묻는다)
  const COUNT_KEY = 'studypromotion.seasonCount';
  function knownCount() {
    if (net.view) return net.view.total;
    try { const c = JSON.parse(lsGet(COUNT_KEY) || 'null'); return c && Number.isInteger(c.n) ? c.n : null; } catch (e) { return null; }
  }
  function peekCount() {
    if (!remote() || joined() || net.busy || W.seasonPhase(tk()).phase !== 'on') return;
    let c = null;
    try { c = JSON.parse(lsGet(COUNT_KEY) || 'null'); } catch (e) { c = null; }
    if (c && Date.now() - c.at < 6 * 3600000) return;
    lsSet(COUNT_KEY, JSON.stringify({ n: c ? c.n : null, at: Date.now() })); // 실패해도 6시간 동안은 다시 안 물음
    sync({ force: true });
  }
  // 지금 참여하면 몇 위인지 (받아 둔 위쪽 순위 안일 때만)
  function wouldRank(v) {
    const mine = payload();
    const m = Object.keys(mine.d).reduce((a, k) => a + mine.d[k], 0);
    const above = v.top.filter((r) => r.m > m).length;
    return above < v.top.length || v.top.length === v.total ? above + 1 : null;
  }
  function rename() {
    const v = net.view;
    openDlg({
      title: '별명 바꾸기', ok: '바꾸기',
      body: `<label class="wv-f"><span class="wv-lab">새 별명 <small>순위에 보일 이름</small></span><input id="wv-nick" maxlength="12" autocomplete="nickname" spellcheck="false" value="${esc((v && v.me && v.me.n) || nameHint())}" enterkeyhint="done"></label>`,
      focus: '#wv-nick',
      submit: async () => {
        const n = cleanName($('#wv-nick').value);
        if (!n) { setErr(ERR.badname); return false; }
        const r = await api('POST', { name: n, rename: true });
        gotView(r, null);
        paintRank(); renderSeasonHome();
        toast('별명을 바꿨어요');
        return true;
      },
    });
  }
  async function leave() {
    const yes = await App.ask('전체 순위에서 빠질까요? 내 줄이 순위에서 지워져요. 공부 기록과 등급은 그대로예요.', { ok: '빠지기', danger: true });
    if (!yes) return;
    act({ leave: true }, () => { const u = user(), m = readMem() || {}; if (u) writeMem({ u: u.uid, joined: false, n: m.n }); toast('순위에서 빠졌어요'); });
  }
  async function removeRow(id, name) {
    const yes = await App.ask(`'${name}' 줄을 순위에서 지울까요? (만든 사람만 할 수 있어요)`, { ok: '지우기', danger: true });
    if (yes) act({ remove: id });
  }
  function rowHTML(r, owner) {
    const t = W.TIERS[r.k] || W.TIERS[0];
    return `<li class="${r.me ? 'me' : ''}${r.rank <= 3 ? ' top' : ''}"><span class="ss-r">${r.rank}</span>${pieceSvg(t.id)}<span class="ss-n">${esc(r.n)}${r.me ? ' <small>나</small>' : ''}</span>` +
      `<span class="ss-m">${fmt(r.m)}</span>${owner && r.id && !r.me ? `<button class="icon-btn ss-x" type="button" data-ss-rm="${esc(r.id)}" data-name="${esc(r.n)}" aria-label="${esc(r.n)} 줄 지우기" title="순위에서 지우기">✕</button>` : ''}</li>`;
  }
  function paintRank() {
    const box = $('#ss-rank');
    if (!box || App.view !== 'season') return;
    const v = net.view, u = user();
    const head = `<div class="panel-head"><h2>전체 순위</h2>${remote() ? `<button class="btn link sm" type="button" data-ss="refresh"${net.busy ? ' disabled' : ''}>${net.busy ? '불러오는 중…' : '새로 고침'}</button>` : ''}</div>`;
    const note = '<p class="muted small ss-note">순위는 타이머·스톱워치·잠금 타이머로 잰 시간만 세요(직접 기록은 빼요). 다른 사람에게는 별명·시간·등급만 보여요. 말 모양은 시즌 등급이라 직접 기록도 들어가요.</p>';
    if (!remote()) { box.innerHTML = head + '<p class="muted">전체 순위는 앱 주소(mjleo6278-thecreater.github.io)에서 열었을 때 보여요.</p>' + note; return; }
    let list = '';
    if (v) {
      const rows = v.top.map((r) => rowHTML(r, v.owner)).join('');
      const meOut = v.me && !v.top.some((r) => r.me) ? `<li class="ss-gap" aria-hidden="true">⋯</li>${rowHTML(v.me, false)}` : '';
      list = rows || meOut ? `<ol class="ss-list">${rows}${meOut}</ol><p class="muted small">${v.total}명 참여${v.top.length < v.total ? ` · 위 ${v.top.length}명까지 보여요` : ''}</p>` : '<p class="muted">아직 참여한 사람이 없어요. 첫 번째가 되어 보세요!</p>';
    } else if (net.busy) list = '<p class="muted">순위를 불러오는 중…</p>';
    else if (net.fail) list = `<p class="muted">${esc(ERR[net.fail] || ERR.server)}</p>`;
    let me = '';
    if (!u) me = '<div class="ss-join"><p>로그인하면 순위에 참여할 수 있어요.</p><a class="btn sm" href="#account" data-go="account">로그인하러 가기</a></div>';
    else if (v && v.me) me = `<div class="ss-mine"><span>내 별명 <b>${esc(v.me.n)}</b> · ${v.me.rank}위</span><span><button class="btn link sm" type="button" data-ss="rename">별명 바꾸기</button><button class="btn link sm danger" type="button" data-ss="leave">순위에서 빠지기</button></span></div>`;
    else if (v && !late()) me = `<div class="ss-join"><p class="ss-join-lead">${(() => { const r = wouldRank(v); return r ? `지금 참여하면 <b>${r}위</b>예요. ` : ''; })()}참여는 자유예요. 언제든 빠질 수 있어요.</p><label class="wv-f"><span class="wv-lab">별명 <small>순위에 보일 이름</small></span><input id="ss-nick" maxlength="12" autocomplete="nickname" spellcheck="false" placeholder="예: 공부왕" value="${esc(nameHint())}" enterkeyhint="go"></label>` +
      `<button class="btn primary sm" type="button" data-ss="join"${net.busy ? ' disabled' : ''}>순위에 참여하기</button></div>`;
    box.innerHTML = head + list + me + note;
  }

  /* ---------- 방학 결산 카드 ---------- */
  function reportData() {
    const st = store.get(), t = tk();
    const vac = W.vacOf(st.settings);
    if (!vac) return null;
    const ph = W.vacPhase(vac, t);
    const to = ph.phase === 'on' ? t : vac.end;
    const r = W.review(st, st.settings, vac.start, to);
    const colorOf = (sid) => { const sb = sid && App.subjectById(sid); return sb && /^#[0-9a-f]{3,8}$/i.test(sb.color || '') ? sb.color : '#8f8f8f'; };
    const subjects = r.subjects.slice(0, 5).map((x) => { const sb = x.id && App.subjectById(x.id); return { name: sb ? sb.name : '과목 없음', color: colorOf(x.id), minutes: x.min }; });
    const ex = W.vacExam(st);
    const gp = ex ? Scope.progressOf(st.topics, ex, App.now()) : null;
    const season = t >= S.start ? W.seasonStats(st, t) : null;
    return {
      done: ph.phase === 'after', from: vac.start, to, days: vac.days, span: r.span,
      title: ph.phase === 'after' ? '겨울방학 결산' : '겨울방학 중간 결산',
      range: `${dayLabel(vac.start)} ~ ${dayLabel(to)}`, total: r.total, avg: r.avg,
      studied: r.days, goalDays: r.goalDays, morningDays: r.morningDays, streak: r.streak, best: r.best,
      subjects, goal: gp ? { name: ex.name, pct: gp.pct, done: gp.done, all: gp.total, track: Scope.pawnRank(gp.pct) } : null,
      tier: season ? { id: season.tier.id, name: season.tier.name, total: season.total } : null,
      rank: joined() && net.view && net.view.me ? { rank: net.view.me.rank, total: net.view.total } : null,
    };
  }
  function openReport() {
    const d = reportData();
    if (!d) return openVac();
    document.querySelectorAll('.toast.show').forEach((x) => x.classList.remove('show')); // 남아 있던 알림이 아래 단추를 가리지 않게
    const sum = d.subjects.reduce((a, s) => a + s.minutes, 0) || 1;
    $('#wv-report-body').innerHTML = `<div class="wr-head">${snow('wr-snow')}<h2 id="wv-report-h">${esc(d.title)}</h2><p class="muted small">${esc(d.range)} · ${d.span}일${d.done ? '' : ` / ${d.days}일`}</p></div>
      <div class="wr-total"><small>방학 동안 공부</small><b>${fmt(d.total)}</b><span class="muted small">하루 평균 ${fmt(d.avg)}</span></div>
      <ul class="wr-grid">
        <li><b>${d.studied}일</b><small>공부한 날</small></li>
        <li><b>${d.goalDays}일</b><small>하루 목표 채운 날</small></li>
        <li><b>${d.morningDays}번</b><small>아침 도장</small></li>
        <li><b>${d.streak}일</b><small>가장 긴 연속</small></li>
      </ul>
      ${d.best ? `<p class="wr-best small">가장 많이 한 날 <b>${dayLabel(d.best.key)}</b> ${fmt(d.best.min)}</p>` : ''}
      ${d.subjects.length ? `<div class="wr-subs"><div class="wr-bar">${d.subjects.map((s) => `<i style="width:${(s.minutes / sum) * 100}%;background:${esc(s.color)}"></i>`).join('')}</div>
        <ul>${d.subjects.map((s) => `<li><i style="background:${esc(s.color)}"></i><span>${esc(s.name)}</span><b>${fmt(s.minutes)}</b></li>`).join('')}</ul></div>` : ''}
      ${d.goal ? `<div class="wr-goal"><span>${esc(d.goal.name)} <b>${d.goal.pct}%</b></span><span class="pawn-track">${App.pawnTrack(d.goal.pct)}</span></div>` : ''}
      ${d.tier ? `<div class="wr-tier">${pieceSvg(d.tier.id, 'mid')}<span>겨울 시즌 등급 <b>${esc(d.tier.name)}</b>${d.rank ? `<small>전체 순위 참가 · ${d.rank.rank}위 / ${d.rank.total}명</small>` : ''}</span></div>` : ''}`;
    const dlg = $('#wv-report');
    reportReturn = doc.activeElement;
    dlg.hidden = false;
    dlg.scrollTop = 0;
    setTimeout(() => { try { $('#wv-report-close').focus(); } catch (e) { /* 무시 */ } }, 30);
  }
  let reportReturn = null;
  function closeReport() {
    $('#wv-report').hidden = true;
    if (reportReturn && doc.contains(reportReturn)) { try { reportReturn.focus(); } catch (e) { /* 무시 */ } }
    reportReturn = null;
  }
  $('#wv-report-close').addEventListener('click', closeReport);
  $('#wv-report').addEventListener('click', (e) => { if (e.target.id === 'wv-report') closeReport(); });
  $('#wv-report').addEventListener('keydown', (e) => { if (e.key === 'Escape') closeReport(); });
  $('#wv-report-share').addEventListener('click', () => {
    const d = reportData();
    if (!d || !root.StudyCard || !root.StudyCard.renderWinter) return;
    closeReport();
    App.openShare({ name: `studypromotion-winter-${d.to}.png`, render: () => root.StudyCard.renderWinter(d) });
  });
  // 방학이 끝난 뒤 처음 열 때 결산 카드를 한 번 보여 준다
  const REPORT_KEY = 'studypromotion.vacReport';
  function maybeAutoReport() {
    const st = store.get();
    const vac = W.vacOf(st.settings);
    if (!vac || !featOn('home-vac')) return;
    const ph = W.vacPhase(vac, tk());
    if (ph.phase !== 'after' || ph.since > LATE || lsGet(REPORT_KEY) === vac.end) return;
    if (navigator.webdriver && !/[?&]wvreport\b/.test(location.search)) return;
    if (doc.querySelector('.ask-backdrop:not([hidden]), .splash')) return;
    lsSet(REPORT_KEY, vac.end);
    openReport();
  }

  /* ---------- 단추 ---------- */
  doc.addEventListener('click', (e) => {
    const b = e.target.closest('[data-wv], [data-ss], [data-ss-rm]');
    if (!b) return;
    if (b.dataset.ssRm) return removeRow(b.dataset.ssRm, b.dataset.name || '');
    const k = b.dataset.wv || b.dataset.ss;
    if (k === 'vac') openVac();
    else if (k === 'goals') openGoals();
    else if (k === 'report') openReport();
    else if (k === 'skip') {
      if (root.Features) root.Features.set('home-vac', false);
      toast('홈에서 겨울방학 칸을 뺐어요', { action: '되돌리기', onAction: () => root.Features && root.Features.set('home-vac', true) });
    } else if (k === 'go-join') {
      App.go('season');
      setTimeout(() => { const r = $('#ss-rank'); if (r) r.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60);
    } else if (k === 'refresh') sync({ force: true });
    else if (k === 'join') join();
    else if (k === 'rename') rename();
    else if (k === 'leave') leave();
  });
  doc.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target && e.target.id === 'ss-nick') { e.preventDefault(); join(); } });

  function renderHome() {
    decoSync();
    renderVacHome();
    renderSeasonHome();
    if (featOn('home-season')) setTimeout(peekCount, 2500);
    setTimeout(maybeAutoReport, 1500);
  }

  decoSync();
  // 앱이 첫 화면을 그릴 때는 이 파일이 아직 없었으므로 지금 한 번 그린다
  if (App.view === 'home') renderHome();
  else if (App.view === 'season') renderView();
  root.Season = { render: renderView, renderHome, openVac, openGoals, openReport, sync, pieceSvg, join: joinAs, joined, count, cleanName, nameHint, get net() { return net; } };
})(typeof window !== 'undefined' ? window : globalThis);
