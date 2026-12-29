/* 겨울 활동 (v5.3): 홈 '겨울 활동' 칸, 겨울학교(#view-school), 체스 시계(#view-clock). 계산은 js/playcore.js, 한 수 대국은 js/match.js
 * - 겨울학교: 모두 같은 교시 시간표. 자리에 앉으면 그 교시가 끝날 때까지 집중 타이머. 친구 자리는 그룹의 '공부 중' 표시를 그대로 쓴다 (서버 새로 없음)
 *   자리 맡아 두기: localStorage studypromotion.schoolSeat { d 날짜, p 교시, s 과목 } → 앱이 열려 있으면 종이 칠 때 저절로 시작
 *   종 소리 끄기: localStorage studypromotion.schoolBell = 'off'
 * - 체스 시계: 공부 시계를 누르면 스톱워치가 켜지고, 쉬는 시계를 누르면 멈추고 기록한다. 시간은 늘 공부 기록에서 계산한다
 */
(function (root) {
  const doc = root.document, App = root.App, P = root.PlayCore, Stats = root.Stats, W = root.Winter;
  if (!doc || !App || !P) return;
  const { store, $, esc, toast, ic } = App;
  const now = () => App.now();
  const fmt = (m) => Stats.formatMinutes(Math.max(0, Math.floor(m)));
  const on = (id) => !root.Features || root.Features.on(id);
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* 저장이 막힌 환경 */ } };
  const pad = (n) => String(n).padStart(2, '0');
  const hms = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`; };
  const ms2 = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 3600 ? hms(s * 1000) : `${Math.floor(s / 60)}:${pad(s % 60)}`; };
  const WEEK = '일월화수목금토';
  const subj = (id) => (id ? App.subjectById(id) : null);
  const pieceSvg = (id, cls) => (root.Season ? root.Season.pieceSvg(id, cls) : '');
  const SEASON_END = W ? W.addDay(W.SEASON.end, 1) : '9999';

  // 지금 재고 있는 구간 (스톱워치 · 집중 타이머 · 폰 잠금)
  function live() {
    const sw = root.Stopwatch && root.Stopwatch.live();
    if (sw) return Object.assign({ how: 'sw' }, sw);
    const lk = root.Lock && root.Lock.state;
    if (lk && lk.startAt && lk.endAt > now()) return { how: 'lock', from: lk.startAt, to: now(), subjectId: lk.subjectId || null };
    const tm = App.timerLive();
    return tm ? Object.assign({ how: 'focus' }, tm) : null;
  }

  /* =====================================================================
   *  겨울학교
   * ===================================================================== */
  const SEAT = 'studypromotion.schoolSeat', BELL = 'studypromotion.schoolBell';
  const LATE = 10 * 60000; // 맡아 둔 자리는 종이 치고 이만큼 안에 앱이 열려 있어야 저절로 시작
  const dayStr = (t) => Stats.dateKey(new Date(t));
  const plan = () => { const s = store.get().settings.school; return (s && s.plan) || {}; };
  const bellOn = () => lsGet(BELL) !== 'off';
  function seat() {
    try { const s = JSON.parse(lsGet(SEAT) || 'null'); return s && s.d === dayStr(now()) && P.CLASSES.some((p) => p.id === s.p) ? s : null; } catch (e) { return null; }
  }
  let audio = null;
  function wakeAudio() { // 소리는 사용자가 누른 뒤에만 낼 수 있어서, 단추를 누를 때 미리 깨워 둔다
    try { const C = root.AudioContext || root.webkitAudioContext; if (!audio && C) audio = new C(); if (audio && audio.state === 'suspended') audio.resume(); } catch (e) { /* 소리 불가 */ }
  }
  function ring() { // 딩동댕동
    if (!bellOn()) return;
    wakeAudio();
    try {
      if (!audio) return;
      [659.25, 523.25, 587.33, 392].forEach((f, i) => {
        const t = audio.currentTime + 0.05 + i * 0.5;
        [[f, 0.16], [f * 2, 0.05]].forEach(([hz, v]) => {
          const o = audio.createOscillator(), g = audio.createGain();
          o.frequency.value = hz; o.connect(g); g.connect(audio.destination);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
          o.start(t); o.stop(t + 1.15);
        });
      });
    } catch (e) { /* 소리 불가 */ }
  }
  async function pickSubject(title) {
    const l = store.get().subjects || [];
    if (!l.length) return '';
    return App.choose(title, l.map((s) => ({ value: s.id, label: s.name, color: s.color })).concat([{ value: '', label: '과목 없이', color: '' }]));
  }
  function setPlan(pid, sid) {
    store.update((st) => { const s = st.settings.school && typeof st.settings.school === 'object' ? st.settings.school : {}; const pl = Object.assign({}, s.plan); if (sid) pl[pid] = sid; else delete pl[pid]; st.settings.school = Object.assign({}, s, { plan: pl }); });
  }
  // 교시에 할 과목: 정해 둔 것이 있으면 그것, 없으면 묻고 그 교시의 과목으로 기억한다. 닫으면 undefined
  async function subjectFor(p) {
    const s = plan()[p.id];
    if (subj(s)) return s;
    const v = await pickSubject(`${p.name}에 무엇을 공부할까요?`);
    if (v) setPlan(p.id, v);
    return v;
  }
  function begin(p, sid) {
    const left = P.schoolNow(now()).left;
    const label = `겨울학교 ${p.name}`;
    if (on('focus')) {
      if (!App.startFocus({ subjectId: sid, seconds: Math.max(60, Math.round(left / 1000)), label })) { toast('이미 재고 있는 공부가 있어요'); return false; }
    } else if (root.Stopwatch) { root.Stopwatch.start(sid, { label }); }
    lsSet(SEAT, null);
    return true;
  }
  let sitting = false;
  async function sit() {
    if (sitting) return;
    sitting = true;
    try {
      wakeAudio();
      const n = P.schoolNow(now());
      if (live()) return;
      const p = n.phase === 'class' ? n.cur : n.next;
      if (!p) return;
      const sid = await subjectFor(p);
      if (sid === undefined) return;
      const m = P.schoolNow(now()); // 고르는 동안 종이 쳤을 수 있다
      if (m.phase === 'class') { begin(m.cur, sid); return; }
      if (!m.next) return;
      lsSet(SEAT, JSON.stringify({ d: dayStr(now()), p: m.next.id, s: sid }));
      toast(`${m.next.name} 자리를 맡았어요. 이 앱을 켜 두면 종이 칠 때 저절로 시작해요`);
      renderSchool();
    } finally { sitting = false; }
  }
  // 친구 자리: 내가 든 그룹 사람들 (여러 그룹이면 한 번씩만)
  function friends() {
    const s = on('group') && root.Group && root.Group.state;
    if (!s || !s.groups) return [];
    const seen = new Set([s.me && s.me.id]), out = [], t = Date.now();
    for (const g of s.groups) for (const m of g.ms) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      const lv = m.lv, sit1 = !!lv && (lv.end ? lv.end > t : t - lv.at < 16 * 3600000);
      out.push({ n: m.n, in: sit1, s: sit1 && lv.s ? lv.s : '' });
    }
    return out.sort((a, b) => b.in - a.in);
  }
  function weekAttend(t) {
    const st = store.get(), d0 = new Date(t), mon = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - ((d0.getDay() + 6) % 7));
    let n = 0, full = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i, 23, 59).getTime();
      if (d - 864e5 > t) break;
      const k = P.attendance(st.sessions, live(), Math.min(d, t)).filter((x) => x.state === 'ok').length;
      n += k;
      if (k === P.CLASSES.length) full++;
    }
    return { n, full };
  }
  const nowLine = (n) => n.phase === 'class' ? [n.cur.name, ms2(n.left), `${P.hm(n.cur.to)}에 끝나요`]
    : n.next ? [n.phase === 'meal' ? n.cur.name + ' 시간' : n.phase === 'before' ? '등교 전' : '쉬는 시간', ms2(n.till), `${P.hm(n.next.from)} ${n.next.name}`]
    : ['오늘 수업 끝', '', '내일 8:10에 1교시'];

  function renderSchool() {
    const box = $('#sc-body');
    if (!box || App.view !== 'school') return;
    const t = now(), n = P.schoolNow(t), st = store.get(), lv = live(), sv = seat(), d = new Date(t);
    $('#sc-date').textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEK[d.getDay()]}요일 · 모두 같은 시간표로 공부해요`;
    const line = nowLine(n), fr = friends(), pl = plan();
    const inN = fr.filter((x) => x.in).length + (lv ? 1 : 0);
    const seats = [{ n: '나', in: !!lv, me: true, s: lv && subj(lv.subjectId) ? subj(lv.subjectId).name : '', hold: !!sv }].concat(fr.slice(0, 11));
    while (seats.length % 4) seats.push(null);
    const seatHTML = seats.map((s) => s ? `<li class="sc-seat${s.in ? ' in' : ''}${s.me ? ' me' : ''}"><b>${esc(s.n)}</b><small>${s.in ? esc(s.s || '공부 중') : s.hold ? '맡아 둠' : '빈자리'}</small></li>` : '<li class="sc-seat none" aria-hidden="true"></li>').join('');
    const att = P.attendance(st.sessions, lv, t);
    const row = (p) => {
      if (p.k === 'rest') return `<li class="sc-per rest${n.cur === p ? ' now' : ''}"><span class="sc-t">${P.hm(p.from)}</span><b>${p.name}</b><span class="sc-s"></span></li>`;
      const a = att.find((x) => x.id === p.id), s = subj(pl[p.id]);
      const mark = a.state === 'ok' ? `<em class="sc-ok">${ic('check')}출석</em>` : a.state === 'miss' ? `<em>${a.min ? a.min + '분' : '결석'}</em>` : a.state === 'now' ? `<em class="sc-now">${a.min ? a.min + '분째' : '지금'}</em>` : sv && sv.p === p.id ? '<em class="sc-now">맡아 둠</em>' : '';
      return `<li class="sc-per ${a.state}${n.cur === p && a.state !== 'now' ? ' now' : ''}"><button type="button" data-sc-plan="${p.id}" aria-label="${p.name} ${P.hm(p.from)} 과목 ${s ? esc(s.name) : '정하기'}"><span class="sc-t">${P.hm(p.from)}</span><b>${p.name}</b>`
        + `<span class="sc-s">${s ? `<i class="dot" style="background:${esc(s.color)}"></i>${esc(s.name)}` : '<span class="muted">과목 정하기</span>'}</span>${mark}</button></li>`;
    };
    let btn = '';
    if (lv) btn = `<a class="btn primary" href="#timer" data-go="timer">공부하는 중 · 타이머 보기</a>`;
    else if (n.phase === 'class') btn = `<button class="btn primary" type="button" data-sc="sit">${n.cur.name} 자리에 앉기</button>`;
    else if (sv) btn = `<div class="sc-held"><p>${ic('check')}<span><b>${P.CLASSES.find((p) => p.id === sv.p).name} 자리를 맡아 뒀어요</b><small>이 앱을 켜 두면 종이 칠 때 저절로 시작해요</small></span></p><button class="btn sm" type="button" data-sc="unsit">취소</button></div>`;
    else if (n.next) btn = `<button class="btn primary" type="button" data-sc="sit">${n.next.name} 자리 맡아 두기</button>`;
    const wk = weekAttend(t);
    box.innerHTML = `<div class="sc-room"><div class="sc-board"><div><b>${line[0]}</b><small>${line[2]}</small></div><strong id="sc-left">${line[1]}</strong></div>
      <p class="sc-cnt">${inN ? `지금 <b>${inN}명</b>이 앉아 있어요` : '아직 아무도 앉지 않았어요'}</p><ul class="sc-seats">${seatHTML}</ul>
      ${fr.length ? '' : `<p class="sc-alone">${on('group') ? '<a href="#group" data-go="group">그룹에 친구를 초대하면</a> 친구 자리가 여기에 보여요' : '그룹 기능을 켜면 친구 자리가 여기에 보여요'}</p>`}</div>
      <div class="sc-act">${btn}</div>
      <div class="panel"><div class="panel-head"><h2>오늘 시간표</h2><span class="muted small">${att.filter((x) => x.state === 'ok').length} / ${P.CLASSES.length} 출석</span></div>
        <ul class="sc-list">${P.PERIODS.map(row).join('')}</ul>
        <p class="muted small sc-note">교시의 절반(40분) 넘게 타이머·스톱워치·잠금으로 재면 출석이에요. 과목은 한 번 정하면 날마다 그대로예요.</p></div>
      <div class="panel sc-foot"><p>이번 주 출석 <b>${wk.n}교시</b>${wk.full ? ` · 개근한 날 <b>${wk.full}일</b>` : ''}</p>
        <label class="check-field"><input type="checkbox" id="sc-bell"${bellOn() ? ' checked' : ''}> 종 소리 <small class="muted">(앱이 화면에 켜져 있을 때만 울려요)</small></label></div>`;
  }

  /* =====================================================================
   *  체스 시계
   * ===================================================================== */
  const tk = () => App.todayKey();
  const endOfDay = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d + 1).getTime() + Stats.dayOffset(); };
  const dayStart = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).getTime() + Stats.dayOffset(); };
  const clk = (k) => { const st = store.get(), key = k || tk(); return P.clockDay(P.dayOf(st.settings, key), st.sessions, key === tk() ? live() : null, now(), endOfDay(key)); };
  const setDay = (fn) => store.update((st) => { const c = Object.assign({}, P.readClock(st.settings)), k = tk(); const d = fn(c[k] ? Object.assign({}, c[k], { p: (c[k].p || []).map((x) => x.slice()) }) : null); if (d) c[k] = d; st.settings.clock = P.trimClock(c); });
  function startClock() {
    // 오늘 이미 잰 공부가 있으면 그때부터
    const t = now(), l = P.within(P.spans(store.get().sessions, live()), dayStart(tk()), t);
    setDay(() => ({ s: l.length ? l[0][0] : t }));
    renderClock();
  }
  const closePause = (at) => setDay((d) => { if (d) (d.p || []).forEach((x) => { if (!x[1]) x[1] = Math.max(x[0], at); }); return d; });
  let acting = false;
  async function press(side) {
    if (acting) return;
    acting = true;
    try {
      const c = clk(), lv = live();
      if (!c || c.over) return;
      if (side === 'study') {
        if (lv) return;
        if (c.paused) closePause(now());
        if (on('stopwatch') && root.Stopwatch) await root.Stopwatch.toggle();
        else if (!App.startFocus({})) toast('이미 재고 있는 공부가 있어요');
      } else {
        if (lv) await halt(lv);
        else if (c.paused) closePause(now());
      }
      renderClock();
    } finally { acting = false; }
  }
  // 재는 중인 공부를 멈추고 기록. 멈췄으면 true
  async function halt(lv) {
    if (lv.how === 'lock' || (root.Lock && root.Lock.state)) { toast('폰 잠금이 끝나야 쉴 수 있어요'); return false; }
    if (lv.how === 'sw') await root.Stopwatch.stop(); else App.stopTimer();
    return !live();
  }
  function pause() { if (live()) return; setDay((d) => { if (d && !(d.p || []).some((x) => !x[1])) d.p = (d.p || []).concat([[now(), 0]]); return d; }); renderClock(); }
  async function finish() {
    const lv = live();
    const yes = await App.ask(lv ? '공부를 멈추고 기록한 뒤, 오늘 대국을 끝낼까요?' : '오늘 대국을 끝낼까요? 지금까지의 시간으로 승패가 정해져요.', { ok: '끝내기' });
    if (!yes) return;
    if (lv && !(await halt(lv))) return;
    setDay((d) => { if (d) { const t = now(); (d.p || []).forEach((x) => { if (!x[1]) x[1] = t; }); d.e = t; } return d; });
    renderClock();
  }
  // 끝낸 대국 이어 하기: 끝내고 지금까지는 시계를 세운 것으로
  function resume() { setDay((d) => { if (d && d.e) { d.p = (d.p || []).concat([[d.e, now()]]); delete d.e; } return d; }); renderClock(); }

  const RES = { win: '승', lose: '패', draw: '무' };
  function weekRow() {
    const t = tk(), mon = W.mondayOf(t);
    return W.dayList(mon, W.addDay(mon, 6)).map((k) => {
      const c = k <= t ? clk(k) : null, r = c && c.over ? c.res : null;
      return `<li class="${r || ''}${k === t ? ' today' : ''}"><small>${WEEK[W.weekday(k)]}</small><b>${r ? RES[r] : c && !c.over ? '…' : '·'}</b></li>`;
    }).join('');
  }
  const lead = (c) => { const d = c.study - c.rest; return Math.abs(d) < 60000 ? '지금은 비겼어요' : d > 0 ? `공부가 ${fmt(d / 60000)} 앞서요` : `쉬는 시간이 ${fmt(-d / 60000)} 앞서요`; };
  let clockSig = '';
  function renderClock() {
    const box = $('#ck-body');
    if (!box || App.view !== 'clock') return;
    const c = clk(), lv = live(), d = P.dayOf(store.get().settings, tk());
    clockSig = sigOf(c);
    if (!c) {
      box.innerHTML = `<div class="ck-intro">${pieceSvg('rook', 'big')}<p>하루를 체스 한 판처럼 둬요. 시작하면 <b>공부 시계</b>와 <b>쉬는 시계</b> 중 하나가 늘 가요. 하루 끝에 공부 시계가 더 많이 갔으면 이겨요.</p>
        <button class="btn primary" type="button" data-ck="start">오늘 대국 시작</button><p class="muted small">오늘 이미 잰 공부가 있으면 그때부터 시작해요.</p></div>${weekHTML()}`;
      return;
    }
    const t = new Date(d.s), s = lv && subj(lv.subjectId);
    const face = (side, name, ms, sub) => `<button type="button" class="ck-face ${side}${c.side === side ? ' go' : ''}" data-ck-side="${side}"${c.over ? ' disabled' : ''} aria-pressed="${c.side === side}"><small>${name}</small><strong id="ck-${side}">${hms(ms)}</strong><em>${sub}</em></button>`;
    let foot;
    if (c.over) {
      foot = `<div class="panel ck-end ${c.res || ''}"><h2>${c.res === 'win' ? '오늘은 이겼어요!' : c.res === 'lose' ? '오늘은 쉬는 시간이 이겼어요' : c.res === 'draw' ? '오늘은 비겼어요' : '승패를 정하기엔 너무 짧아요'}</h2><p class="muted">${lead(c).replace('지금은 ', '')}</p>
        <button class="btn sm" type="button" data-ck="resume">이어서 하기</button></div>`;
    } else {
      foot = `<div class="ck-lead" id="ck-lead">${lead(c)}</div><div class="ck-acts">${lv ? '' : c.paused ? '<button class="btn" type="button" data-ck="unpause">쉬는 시계 다시 켜기</button>' : '<button class="btn" type="button" data-ck="pause">시계 세우기</button>'}<button class="btn" type="button" data-ck="finish">오늘 대국 끝내기</button></div>
        ${lv ? '<p class="ck-tip"></p>' : '<p class="muted small ck-tip">밥·학원·외출처럼 쉬는 게 아닌 때는 <b>시계 세우기</b>를 눌러요. 공부를 시작하면 저절로 다시 가요.</p>'}`;
    }
    box.innerHTML = `<p class="ck-from muted small">오늘 ${t.getHours()}:${pad(t.getMinutes())}에 시작${c.pause >= 60000 ? ` · 세운 시간 ${fmt(c.pause / 60000)}` : ''}</p>
      ${face('study', '공부', c.study, c.side === 'study' ? `${esc(s ? s.name : '공부')} · 가는 중` : c.over ? '&nbsp;' : '눌러서 공부 시작')}
      ${face('rest', '쉬는 시간', c.rest, c.side === 'rest' ? '가는 중' : c.over ? '&nbsp;' : c.paused ? '세워 둠' : '눌러서 쉬기')}
      ${foot}${weekHTML()}`;
  }
  const weekHTML = () => `<div class="panel"><div class="panel-head"><h2>이번 주</h2></div><ul class="ck-week">${weekRow()}</ul></div>`;
  const sigOf = (c) => (c ? [c.side, c.paused, c.over, c.res && c.over].join() : '-');

  /* =====================================================================
   *  홈 '겨울 활동' 칸
   * ===================================================================== */
  function renderHome() {
    const panel = $('#h-play-panel'), el = $('#h-play');
    if (!panel || !el) return;
    const M = root.Match, inSeason = tk() < SEASON_END;
    const row = (view, icon, name, sub, tag) => `<a class="pg-row" href="#${view}" data-go="${view}"><span class="pg-ic">${icon}</span><span class="pg-t"><b>${name}</b><small>${sub}</small></span>${tag ? `<em class="pg-tag">${tag}</em>` : '<i aria-hidden="true">›</i>'}</a>`;
    const rows = [];
    if (on('match') && M && (inSeason || M.active())) { const s = M.summary(); rows.push(row('match', pieceSvg('knight'), '한 수 대국', esc(s.text), s.tag ? esc(s.tag) : '')); }
    if (on('school') && inSeason) {
      const n = P.schoolNow(now()), l = nowLine(n), fr = friends().filter((x) => x.in).length, sv = seat();
      const min = (ms) => fmt(Math.ceil(ms / 60000));
      const sub = n.phase === 'class' ? `${n.cur.name} · ${min(n.left)} 남음` : n.next ? `${n.next.name}까지 ${min(n.till)}` : l[0];
      rows.push(row('school', ic('clock'), '겨울학교', sub + (fr ? ` · 친구 ${fr}명 앉음` : ''), n.phase === 'class' && !live() ? '앉기' : sv ? '맡아 둠' : ''));
    }
    if (on('clock') && inSeason) {
      const c = clk();
      rows.push(row('clock', ic('timer'), '체스 시계', !c ? '공부와 쉬는 시간의 한 판' : `공부 ${fmt(c.study / 60000)} · 쉼 ${fmt(c.rest / 60000)}`, !c ? '시작' : c.over && c.res ? RES[c.res] : ''));
    }
    panel.hidden = !rows.length;
    el.innerHTML = rows.join('');
  }

  /* ---------- 흐르는 시간 ---------- */
  let last = null, lastMin = -1, lastPull = 0;
  function tick() {
    const t = now(), n = P.schoolNow(t), id = n.cur ? n.cur.id : '-' + (n.next ? n.next.id : '');
    const sv = on('school') ? seat() : null;
    // 종: 화면을 보고 있거나 자리를 맡아 두었을 때
    if (last !== null && id !== last && on('school') && (App.view === 'school' || sv)) { ring(); renderSchool(); }
    last = id;
    if (sv && n.phase === 'class') {
      const p = P.CLASSES.find((x) => x.id === sv.p);
      if (n.cur.id === sv.p) {
        const from = P.spanOf(p, t)[0];
        if (!live() && !(root.Lock && root.Lock.state) && t - from <= LATE && !App.timerBusy()) { if (begin(p, sv.s)) toast(`${p.name} 시작!`); }
        else lsSet(SEAT, null);
      } else if (n.cur.from > p.from) lsSet(SEAT, null);
    }
    // 세워 둔 시계: 공부를 시작하면 저절로 다시 간다
    const d = P.dayOf(store.get().settings, tk());
    if (d && !d.e && (d.p || []).some((x) => !x[1])) { const lv = live(); if (lv) closePause(lv.from); }
    if (doc.hidden) return;
    if (App.view === 'school') {
      const el = $('#sc-left');
      if (el) el.textContent = nowLine(n)[1];
      if (t - lastPull > 45000) { lastPull = t; if (root.Group && root.Group.refresh) root.Group.refresh(); }
    } else if (App.view === 'clock') {
      const c = clk();
      if (sigOf(c) !== clockSig) renderClock();
      else if (c && !c.over) { $('#ck-study').textContent = hms(c.study); $('#ck-rest').textContent = hms(c.rest); $('#ck-lead').textContent = lead(c); }
    }
    const m = Math.floor(t / 60000);
    if (m !== lastMin) { lastMin = m; if (App.view === 'home') renderHome(); else if (App.view === 'school') renderSchool(); }
  }
  setInterval(tick, 1000);

  doc.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-sc], [data-sc-plan], [data-ck], [data-ck-side]');
    if (!b) return;
    const D = b.dataset;
    if (D.scPlan) {
      const p = P.CLASSES.find((x) => x.id === D.scPlan);
      if (!(store.get().subjects || []).length) { toast('먼저 플래너에서 과목을 넣어 주세요', { action: '열기', onAction: () => App.go('plan') }); return; }
      const v = await pickSubject(`${p.name}에 무엇을 공부할까요?`);
      if (v !== undefined) setPlan(p.id, v);
    } else if (D.sc === 'sit') sit();
    else if (D.sc === 'unsit') { lsSet(SEAT, null); renderSchool(); }
    else if (D.ckSide) press(D.ckSide);
    else if (D.ck === 'start') startClock();
    else if (D.ck === 'pause') pause();
    else if (D.ck === 'unpause') { closePause(now()); renderClock(); }
    else if (D.ck === 'finish') finish();
    else if (D.ck === 'resume') resume();
  });
  doc.addEventListener('change', (e) => { if (e.target.id === 'sc-bell') { lsSet(BELL, e.target.checked ? null : 'off'); if (e.target.checked) ring(); } });

  root.Play = { renderHome, renderSchool, renderClock, live, tick, clock: clk };
  if (App.view === 'home') renderHome(); else if (App.view === 'school') renderSchool(); else if (App.view === 'clock') renderClock();
})(typeof window !== 'undefined' ? window : globalThis);
