/* 방학 하루 일과표 (v5.5) — 화면 #view-routine(App.go('routine')), 홈 겨울방학 칸의 한 줄. 계산은 js/routinecore.js
 * - 같은 일과를 쓰는 요일끼리 한 일과표. '이 일과표를 쓰는 요일'의 요일 단추를 누르면 그 요일이 이 일과표로 오거나, 따로 떨어져 나간다
 * - 보기 두 가지: 동그란 계획표(24시간이 한 바퀴) / 세로 시간표. localStorage studypromotion.routineView = 'dial' | 'col'
 * - 오늘 쓰는 일과표에는 실제 공부한 시간(바깥 줄 / 오른쪽 줄)과 지금 시각이 같이 나온다
 */
(function (root) {
  'use strict';
  const doc = root.document, App = root.App, R = root.RoutineCore, W = root.Winter, S = root.Schedule, Stats = root.Stats;
  if (!doc || !App || !R || !W || !doc.getElementById('view-routine')) return;
  const { store, $, esc, toast, ic } = App;
  // '되돌리기' 알림이 떠 있는 채로 창을 열면 고를 것을 가리므로 먼저 내린다
  const hush = () => $('#toast').classList.remove('show');
  const pick = (title, opts) => { hush(); return App.choose(title, opts); };
  const now = () => App.now();
  const fm = (m) => Stats.formatMinutes(Math.max(0, Math.round(m)));
  const hm = (m) => S.fmtHM(m === R.DAY ? R.DAY : R.mod(m));
  const WD = '일월화수목금토';
  const VIEW_KEY = 'studypromotion.routineView';
  const on = () => !root.Features || root.Features.on('routine');
  const subj = (id) => (id ? App.subjectById(id) : null) || null;
  const nameOf = (b) => { const s = b.k === 'study' ? subj(b.sid) : null; return s ? s.name : b.t || (b.k === 'study' ? '공부' : '이름 없음'); };
  const fullName = (b) => { const s = b.k === 'study' ? subj(b.sid) : null; return s && b.t ? `${s.name} · ${b.t}` : nameOf(b); };
  const routine = () => R.read(store.get().settings);
  const vacation = () => W.vacOf(store.get().settings);
  const dayLabel = (k) => { const d = S.keyDate(k); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`; };
  const setName = (x) => (x.id === R.SCHOOL ? '등교일' : R.dayName(x.days));
  // 과목 색 위의 글자색: 흰 글자가 잘 안 보이는 밝은 색이면 검정
  function inkOn(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#fff';
    const l = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 1.05 / (0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] + 0.05) >= 2.6 ? '#fff' : '#16181b';
  }
  const colorOf = (b) => { if (b.k !== 'study') return null; const s = subj(b.sid); return s ? s.color : '#5b6068'; };

  let sel = null; // 보고 있는 일과표 id (null = 오늘 쓰는 것)
  let view = 'dial';
  try { if (root.localStorage.getItem(VIEW_KEY) === 'col') view = 'col'; } catch (e) { /* 무시 */ }

  // 지금 재고 있는 구간 (타임테이블과 같게)
  const live = () => (root.Stopwatch && root.Stopwatch.live && root.Stopwatch.live()) || (App.timerLive && App.timerLive()) || null;
  // 그날 실제로 공부한 구간 [{ from, to (하루의 분), color }]
  function actual(key) {
    const off = Stats.dayOffset(), d = S.keyDate(key), d0 = d.getTime() + off, d1 = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() + off;
    const out = [];
    const add = (a, b, sid) => { a = Math.max(a, d0); b = Math.min(b, d1); if (b - a < 60000) return; const x = new Date(a), s = x.getHours() * 60 + x.getMinutes(); const sb = subj(sid); out.push({ s, l: (b - a) / 60000, color: sb ? sb.color : 'var(--muted)' }); };
    store.get().sessions.forEach((s) => { const sp = Stats.sessionSpan(s); if (sp) add(sp[0], sp[1], s.subjectId); });
    const lv = live();
    if (lv) add(lv.from, lv.to, lv.subjectId);
    return out;
  }

  /* ---------- 저장 ---------- */
  function change(fn, msg) {
    const raw = store.get().settings.routine;
    const before = raw ? JSON.parse(JSON.stringify(raw)) : null;
    store.update((s) => {
      const next = fn(R.read(s.settings));
      if (next) s.settings.routine = Object.assign({}, s.settings.routine, next); else delete s.settings.routine;
    });
    if (msg) toast(msg, { action: '되돌리기', onAction: () => { store.update((s) => { if (before) s.settings.routine = before; else delete s.settings.routine; }); } });
  }
  const setBlocks = (id, blocks, msg) => change((r) => R.withBlocks(r, id, blocks), msg);

  /* ---------- 동그란 계획표 ---------- */
  const R0 = 50, R1 = 128, A0 = 133, A1 = 141;
  const pt = (r, m) => { const a = (m / R.DAY) * 2 * Math.PI; return `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`; };
  function ring(r0, r1, s, l) {
    if (l >= R.DAY - 0.01) return `M0 ${-r1}A${r1} ${r1} 0 1 1 0 ${r1}A${r1} ${r1} 0 1 1 0 ${-r1}ZM0 ${-r0}A${r0} ${r0} 0 1 0 0 ${r0}A${r0} ${r0} 0 1 0 0 ${-r0}Z`;
    const big = l > R.DAY / 2 ? 1 : 0;
    return `M${pt(r1, s)}A${r1} ${r1} 0 ${big} 1 ${pt(r1, s + l)}L${pt(r0, s + l)}A${r0} ${r0} 0 ${big} 0 ${pt(r0, s)}Z`;
  }
  // 칸 안에 들어가는 글자 크기 (너무 작아지면 0 = 안 적음, 아래 목록에서 본다)
  function fit(text, s, l) {
    const a = ((s + l / 2) / R.DAY) * 2 * Math.PI, sin = Math.abs(Math.sin(a)), cos = Math.abs(Math.cos(a));
    const arc = 95 * 2 * Math.PI * Math.min(l, 360) / R.DAY, deep = R1 - R0 - 8;
    const n = [...text].reduce((k, c) => k + (/[\x00-\x7f]/.test(c) ? 0.6 : 1), 0) || 1;
    // 가로 w, 세로 h인 글 상자가 기울어진 칸(가로 deep, 세로 arc) 안에 들어가야 한다
    for (let f = 14.5; f >= 10; f -= 0.5) { const w = n * f * 0.96, h = f * 1.2; if (w * sin + h * cos <= deep && w * cos + h * sin <= arc) return f; }
    return 0;
  }
  function dialSvg(blocks, o) {
    o = o || {};
    let s = '';
    if (!o.mini) R.gaps(blocks).forEach((g) => { const l = R.len(g); s += `<path class="rt-gap" d="${ring(R0, R1, g.s, l)}" data-rt-gap="${g.s},${g.e}"/>`; if (l >= 60) { const [x, y] = pt(95, g.s + l / 2).split(' '); s += `<text class="rt-gap-t" x="${x}" y="${+y + 6}">＋</text>`; } });
    else s += `<path class="rt-gap" d="${ring(R0, R1, 0, R.DAY)}" fill-rule="evenodd"/>`;
    blocks.forEach((b) => {
      const l = R.len(b), c = colorOf(b);
      s += `<path class="rt-w${c ? '' : ' life'}" d="${ring(R0, R1, b.s, l)}" fill-rule="evenodd"${c ? ` style="fill:${esc(c)}"` : ''}${o.mini ? '' : ` data-rt-block="${esc(b.id)}"`}/>`;
      if (o.mini) return;
      const t = nameOf(b), f = fit(t, b.s, l);
      if (!f) return;
      const [x, y] = pt(91, b.s + l / 2).split(' ');
      s += `<text class="rt-wt${c ? '' : ' life'}" x="${x}" y="${(+y + f * 0.35).toFixed(1)}" font-size="${f}"${c ? ` style="fill:${inkOn(c)}"` : ''}>${esc(t)}</text>`;
    });
    if (o.actual) { s += `<circle class="rt-track" r="${(A0 + A1) / 2}"/>`; o.actual.forEach((x) => { s += `<path d="${ring(A0, A1, x.s, x.l)}" style="fill:${esc(x.color)}"/>`; }); }
    if (o.now != null) { const p = pt(R1 + (o.actual ? 14 : 5), o.now).split(' '); s += `<path class="rt-hand" d="M${pt(o.mini ? R0 : 114, o.now)}L${p.join(' ')}" stroke-width="${o.mini ? 7 : 2.5}"/><circle class="rt-hand-dot" cx="${p[0]}" cy="${p[1]}" r="${o.mini ? 10 : 5}"/>`; }
    if (!o.mini) for (let h = 0; h < 24; h += 3) { const [x, y] = pt(155, h * 60).split(' '); s += `<text class="rt-hour${h % 6 ? '' : ' main'}" x="${x}" y="${+y + 4}">${h}</text>`; }
    const v = o.mini ? 150 : 166;
    return `<svg class="rt-svg" viewBox="${-v} ${-v} ${v * 2} ${v * 2}" ${o.mini ? 'aria-hidden="true"' : `role="img" aria-label="${esc(o.label || '')}"`}>${s}</svg>`;
  }

  /* ---------- 세로 시간표 ---------- */
  const PX = 42; // 한 시간 높이
  function colHTML(blocks, o) {
    // 자정을 넘기는 가장 긴 칸(잠)이 끝나는 때부터 그린다. 그 칸은 맨 아래 한 줄로
    const night = blocks.filter((b) => b.e <= b.s && b.e > 0).sort((a, b) => R.len(b) - R.len(a))[0] || null;
    const base = night ? Math.floor(night.e / 60) * 60 : 0, total = (night ? R.mod(night.s - base) : R.DAY) || R.DAY;
    const y = (m) => (R.mod(m - base) / 60) * PX, H = (total / 60) * PX;
    let h = '';
    for (let m = 0; m <= total; m += 60) h += `<span class="rt-ln" style="top:${(m / 60) * PX}px"><em>${((base + m) / 60) % 24 || (base + m ? 24 : 0)}</em></span>`;
    R.gaps(blocks).forEach((g) => { h += `<button type="button" class="rt-bk gap" data-rt-gap="${g.s},${g.e}" style="top:${y(g.s) + 1}px;height:${(R.len(g) / 60) * PX - 2}px" aria-label="${hm(g.s)}부터 ${hm(g.e)}까지 빈 시간, 칸 넣기">＋</button>`; });
    blocks.forEach((b) => {
      if (b === night) return;
      const c = colorOf(b), px = (R.len(b) / 60) * PX - 2;
      h += `<button type="button" class="rt-bk${c ? '' : ' life'}${px < 26 ? ' s' : ''}" data-rt-block="${esc(b.id)}" style="top:${y(b.s) + 1}px;height:${px}px${c ? `;background:${esc(c)};color:${inkOn(c)}` : ''}"${px < 14 ? ` aria-label="${esc(nameOf(b))}"` : ''}>${px < 14 ? '' : `<b>${esc(fullName(b))}</b><small>${hm(b.s)} ~ ${hm(b.e)}</small>`}</button>`;
    });
    (o.actual || []).forEach((x) => { const a = y(x.s), z = Math.min(H, a + (x.l / 60) * PX); if (z > a) h += `<i class="rt-act" style="top:${a}px;height:${z - a}px;background:${esc(x.color)}"></i>`; });
    if (o.now != null && R.mod(o.now - base) <= total) h += `<u class="rt-nowline" style="top:${y(o.now)}px"></u>`;
    return `<div class="rt-col" style="height:${H}px">${h}</div>` + (night ? `<button type="button" class="rt-night" data-rt-block="${esc(night.id)}"><b>${esc(fullName(night))}</b><small>${hm(night.s)} ~ ${hm(night.e)}</small></button>` : '');
  }

  /* ---------- 화면 ---------- */
  const nowMin = () => { const d = new Date(now()); return d.getHours() * 60 + d.getMinutes(); };
  function ctx() {
    const r = routine(), vac = vacation(), tk = App.todayKey();
    const today = r ? R.setFor(r, vac, tk) : null;
    let cur = r && sel ? R.byId(r, sel) : null;
    const wantSchool = !!(r && sel === R.SCHOOL && !cur); // 등교일을 눌렀는데 아직 일과표가 없다
    if (r && !cur && !wantSchool) { cur = today || r.sets.find((x) => x.days.includes(S.weekday(tk))) || r.sets[0]; }
    return { r, vac, tk, today, cur, wantSchool, isToday: !!(today && cur && today.id === cur.id) };
  }
  function goalLine(c, min) {
    const st = store.get().settings;
    if (!c.vac) return '';
    const goal = c.cur.id === R.SCHOOL ? W.schoolGoal(st, c.vac) : W.vacGoal(st, c.vac);
    if (!goal) return '';
    const what = c.cur.id === R.SCHOOL ? '등교일 목표' : '방학 하루 목표';
    return min >= goal ? `${what} ${fm(goal)}을 채워요` : `${what} ${fm(goal)}보다 ${fm(goal - min)} 적어요`;
  }
  function listHTML(c) {
    const t = now(), lv = live();
    const occ = c.isToday ? R.dayOf(store.get().settings, c.tk) : [];
    const rows = c.cur.blocks.map((b) => ({ b, s: b.s, l: R.len(b) })).concat(R.gaps(c.cur.blocks).map((g) => ({ gap: g, s: g.s, l: R.len(g) })));
    // 일어난 뒤부터 차례로 (자정을 넘긴 잠은 맨 뒤)
    const night = rows.filter((x) => x.b && x.b.e <= x.b.s && x.b.e > 0).sort((a, b) => b.l - a.l)[0];
    const base = night ? night.b.e : 0;
    rows.sort((a, b) => R.mod(a.s - base) - R.mod(b.s - base));
    return rows.map((x) => {
      if (x.gap) return `<li class="rt-row gap"><button type="button" class="rt-main" data-rt-gap="${x.gap.s},${x.gap.e}"><span class="rt-t">${hm(x.gap.s)} ~ ${hm(x.gap.e)}</span><i class="none"></i><b>빈 시간</b><em>＋ 넣기</em></button></li>`;
      const b = x.b, o = occ.find((k) => k.b.id === b.id), color = colorOf(b);
      let st = '', cls = '';
      if (o) {
        if (o.from <= t && o.to > t) cls = ' now';
        if (b.k === 'study') {
          const stt = S.status(o, store.get().sessions, t, lv), got = S.actualMinutes(o, store.get().sessions, lv);
          const doing = lv && o.from < lv.to && o.to > lv.from && o.to > t && (lv.subjectId || null) === (b.sid || null);
          st = doing ? '<span class="sl-tag on">하는 중</span>' : stt === 'done' ? `<span class="rt-ok">${ic('check')}지켰어요</span>`
            : stt === 'now' ? `<button class="btn primary sm" type="button" data-ev-start data-feature="timer">${ic('play')}시작</button>`
              : stt === 'missed' ? '<button class="btn sm" type="button" data-ev-done>계획대로 했어요</button>'
                : stt === 'part' ? `<span class="muted small">${fm(got)} / ${fm(o.minutes)}</span>` : '';
        }
      }
      return `<li class="rt-row${cls}"${o ? ` data-ev-id="${esc(o.id)}" data-ev-date="${esc(o.date)}"` : ''}><button type="button" class="rt-main" data-rt-block="${esc(b.id)}" aria-label="${hm(b.s)}부터 ${hm(b.e)}까지 ${esc(fullName(b))}, 고치기"><span class="rt-t">${hm(b.s)} ~ ${hm(b.e)}</span><i${color ? ` style="background:${esc(color)}"` : ' class="life"'}></i><b class="${color ? '' : 'life'}">${esc(fullName(b))}</b></button>${st}</li>`;
    }).join('');
  }
  function daysHTML(c) {
    if (c.cur.id === R.SCHOOL) return `<p class="rt-days-t">방학 중 등교일에 써요 <span class="muted">${c.vac && c.vac.school.length ? c.vac.school.map(W.mdShort).join(' · ') : '등교일이 아직 없어요'}</span></p>`;
    return `<p class="rt-days-t" id="rt-days-l">이 일과표를 쓰는 요일 <span class="muted">눌러서 더하거나 빼요</span></p><div class="rt-days" role="group" aria-labelledby="rt-days-l">` + R.ORDER.map((d) => {
      const own = c.cur.days.includes(d), other = own ? null : c.r.sets.find((x) => x.days.includes(d));
      return `<button type="button" data-rt-day="${d}" class="${own ? 'on' : ''}${d === S.weekday(c.tk) ? ' today' : ''}" aria-pressed="${own}" aria-label="${WD[d]}요일${other ? `, 지금은 ${setName(other)} 일과표` : ''}">${WD[d]}</button>`;
    }).join('') + '</div>';
  }
  function dialCenter(c, min) {
    if (c.isToday) {
      const n = R.nowNext(store.get().settings, c.tk, now()), x = n.cur || n.next;
      if (x) {
        const left = Math.max(1, Math.ceil(((n.cur ? x.to : x.from) - now()) / 60000));
        return `<div class="rt-center"><small>${n.cur ? '지금' : '다음'}</small><b>${esc(nameOf(x.b))}</b><small>${fm(left)} ${n.cur ? '남음' : '뒤'}</small></div>`;
      }
    }
    return `<div class="rt-center"><small>공부</small><b>${fm(min)}</b></div>`;
  }
  function boardHTML(c) {
    const min = R.studyMin(c.cur.blocks);
    const o = { now: c.isToday ? nowMin() : null, actual: c.isToday ? actual(c.tk) : null, label: `${setName(c.cur)} 하루 일과표, 공부 ${fm(min)}. 자세한 칸은 아래 목록에 있어요` };
    const k = c.isToday ? R.kept(store.get().settings, c.tk, store.get().sessions, now(), live()) : null;
    const g = goalLine(c, min);
    const sum = `<p class="rt-sum"><b>공부 ${fm(min)}</b>${g ? `<span class="muted"> · ${g}</span>` : ''}${k && k.total ? `<span class="rt-kept">오늘 ${k.done}/${k.total} 지킴</span>` : ''}</p>`;
    if (view === 'col') return sum + colHTML(c.cur.blocks, o);
    return sum + `<div class="rt-dial">${dialSvg(c.cur.blocks, o)}${dialCenter(c, min)}</div>` +
      (c.isToday ? '<p class="rt-key muted"><span><i></i>안쪽은 계획</span><span><i class="th"></i>바깥 줄은 실제 공부</span></p>' : '');
  }
  function noteHTML(c) {
    if (!c.vac) return '<div class="rt-note"><span>방학 날짜를 넣으면 그 기간 동안 홈과 타임테이블에 일과가 나와요.</span><button class="btn sm" type="button" data-wv="vac">방학 날짜 넣기</button></div>';
    if (c.tk < c.vac.start) return `<div class="rt-note"><span><b>${dayLabel(c.vac.start)}</b>부터 홈과 타임테이블에 나와요. 미리 짜 두세요.</span></div>`;
    if (c.tk > c.vac.end) return '<div class="rt-note"><span>방학이 끝나서 홈과 타임테이블에는 더 나오지 않아요.</span></div>';
    return '';
  }
  function render() {
    const box = $('#rt-body');
    if (!box || App.view !== 'routine') return;
    const c = ctx();
    $('#rt-view').hidden = !c.r;
    doc.querySelectorAll('[data-rt-view]').forEach((b) => { const x = b.dataset.rtView === view; b.classList.toggle('active', x); b.setAttribute('aria-pressed', String(x)); });
    if (!c.r) {
      box.innerHTML = noteHTML(c) + `<div class="panel rt-empty"><div class="rt-dial demo">${dialSvg(demo())}</div>
        <h2>방학 하루를 미리 그려 봐요</h2><p class="muted">일어나는 시각과 공부 시간만 고르면 앱이 하루를 채워요. 그다음 칸을 눌러 마음대로 고치고, 요일마다 다르게 할 수도 있어요.</p>
        <button class="btn primary" type="button" data-rt="new">일과표 만들기</button><button class="btn link" type="button" data-rt="blank">빈 표에서 시작하기</button></div>`;
      return;
    }
    const school = !!(c.r.school || (c.vac && c.vac.school.length));
    const curId = c.wantSchool ? R.SCHOOL : c.cur.id;
    const tab = (id, name, today) => `<button type="button" role="tab" class="chip${id === curId ? ' active' : ''}" data-rt-set="${esc(id)}" aria-selected="${id === curId}">${esc(name)}${today ? '<small>오늘</small>' : ''}</button>`;
    let html = noteHTML(c) + `<div class="rt-tabs"><div class="rt-tablist" role="tablist" aria-label="일과표">${c.r.sets.map((x) => tab(x.id, setName(x), c.today && c.today.id === x.id)).join('')}${school ? tab(R.SCHOOL, '등교일', c.today && c.today.id === R.SCHOOL) : ''}</div><button class="btn link" type="button" data-rt="split">요일 나누기</button></div>`;
    if (c.wantSchool) {
      const src = c.r.sets[0];
      html += `<div class="panel rt-empty"><h2>등교일 일과표</h2><p class="muted">방학 중 등교일(${c.vac.school.map(W.mdShort).join(' · ')})에만 쓰는 일과표예요. 만들지 않으면 그 요일 일과표를 그대로 써요.</p>
        <button class="btn primary" type="button" data-rt="school-fill">등교일 하루 채우기</button><button class="btn link" type="button" data-rt="school-copy">${esc(setName(src))} 일과표를 복사해서 만들기</button></div>`;
    } else {
      html += `<div class="rt-grid"><div class="panel rt-board">${daysHTML(c)}${boardHTML(c)}</div>
        <div class="panel rt-list-p"><div class="panel-head"><h2>${esc(setName(c.cur))} 일과</h2><button class="btn link" type="button" data-rt="more">더보기</button></div><ul class="rt-list">${listHTML(c)}</ul>
        <button class="pl-add" type="button" data-rt="add"><span aria-hidden="true">＋</span>칸 넣기</button></div></div>`;
    }
    // 다시 그려도 일과표 줄의 옆으로 민 자리와 누르던 단추를 지킨다
    const old = box.querySelector('.rt-tablist'), x = old ? old.scrollLeft : 0, f = doc.activeElement && box.contains(doc.activeElement) ? doc.activeElement : null;
    const key = f && ['data-rt-day', 'data-rt-set', 'data-rt-block'].map((a) => (f.hasAttribute(a) ? `.${f.classList.contains('rt-main') ? 'rt-main' : f.tagName.toLowerCase()}[${a}="${f.getAttribute(a)}"]`.replace(/^\.button/, 'button') : '')).find(Boolean);
    box.innerHTML = html;
    const nl = box.querySelector('.rt-tablist');
    if (nl) { nl.scrollLeft = x; const a = nl.querySelector('.active'); if (a && (a.offsetLeft < nl.scrollLeft || a.offsetLeft + a.offsetWidth > nl.scrollLeft + nl.clientWidth)) nl.scrollLeft = a.offsetLeft - 12; }
    if (key) { const e = box.querySelector(key); if (e) try { e.focus({ preventScroll: true }); } catch (err) { /* 무시 */ } }
  }
  // 빈 화면의 예시 그림: 있는 과목 색으로
  function demo() {
    const subs = store.get().subjects.slice(0, 4).map((s) => s.id);
    return R.fill({ wake: 450, sleep: 1410, meals: [450, 750, 1080], study: 480, chunk: 120, subs }).blocks;
  }

  /* ---------- 창 (다른 시트를 위에 띄우므로 ask-backdrop으로) ---------- */
  function dialog(id, title, body, wire) {
    hush();
    const back = doc.createElement('div'), before = doc.activeElement;
    back.className = 'ask-backdrop';
    back.id = id;
    back.innerHTML = `<form class="ask-box crs-box rt-box" role="dialog" aria-modal="true" aria-labelledby="${id}-h" novalidate><h2 id="${id}-h">${esc(title)}</h2>${body}</form>`;
    doc.body.appendChild(back);
    const box = back.firstElementChild;
    const close = () => { back.remove(); if (before && doc.contains(before)) try { before.focus({ preventScroll: true }); } catch (e) { /* 무시 */ } };
    back.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !doc.querySelector('.ui-back.in')) { e.preventDefault(); close(); } });
    back.addEventListener('click', (e) => { if (e.target === back || e.target.closest(`#${id}-cancel`)) close(); });
    wire(box, close);
    return box;
  }
  const opt = (list, cur, label) => (list.includes(cur) ? list : list.concat(cur).sort((a, b) => a - b)).map((v) => `<option value="${v == null ? '' : v}"${v === cur ? ' selected' : ''}>${esc(label(v))}</option>`).join('');
  // 목록은 30분 단위라, 5분·10분 단위는 맨 위 '직접 입력'에서 적는다
  const TYPE = '<option value="__type">직접 입력</option>';
  // 시각(시:분) 또는 길이(시간·분)를 직접 적는 작은 창. o: { name, value, span 길이인지, min, max, bad(v) → 안 되는 까닭 }, done(분)
  function typeTime(o, done) {
    const two = (n) => String(n).padStart(2, '0'), v = o.value == null ? 0 : o.value;
    const f = (id, val, max, lab) => `<input type="number" id="rt-type-${id}" min="0" max="${max}" inputmode="numeric" value="${val}" aria-label="${o.name} ${lab}">`;
    dialog('rt-type', `${o.name} 직접 입력`, `
      <span class="time-input clock-input rt-type-in">${o.span ? `${f('hour', Math.floor(v / 60), 16, '시간')}<b>시간</b>${f('min', v % 60, 59, '분')}<b>분</b>` : `${f('hour', Math.floor(v / 60), 24, '시')}<b aria-hidden="true">:</b>${f('min', two(v % 60), 59, '분')}`}</span>
      <p class="crs-preview" id="rt-type-info" aria-live="polite"></p>
      <div class="ask-actions"><button class="btn" type="button" id="rt-type-cancel">취소</button><button class="btn primary" type="submit" id="rt-type-ok">확인</button></div>`, (box, close) => {
      const q = (x) => box.querySelector('#rt-type-' + x);
      const make = () => {
        const h = q('hour').value.trim(), m = q('min').value.trim();
        if (h === '' && (m === '' || !o.span)) return { error: o.span ? '시간이나 분을 적어 주세요' : '시를 적어 주세요 (0 ~ 23)' };
        if (o.span) {
          const t = +(h || 0) * 60 + +(m || 0);
          return Number.isInteger(t) && +h >= 0 && +m >= 0 && t >= o.min && t <= o.max ? { v: t } : { error: `${fm(o.min)}부터 ${fm(o.max)}까지 적을 수 있어요` };
        }
        const t = S.parseHM(h + ':' + two(+m || 0));
        if (Number.isNaN(t)) return { error: '시각을 바르게 적어 주세요 (0:00 ~ 23:59)' };
        const bad = o.bad && o.bad(t % R.DAY);
        return bad ? { error: bad } : { v: t % R.DAY };
      };
      const draw = () => { const x = make(), h = Math.floor(x.v / 60); q('info').textContent = x.error || (o.span ? fm(x.v) : `${h < 1 ? '밤' : h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${x.v % 60 ? ` ${x.v % 60}분` : ''}`); };
      box.addEventListener('input', draw);
      box.addEventListener('focusin', (e) => { if (e.target.type === 'number') e.target.select(); });
      box.addEventListener('submit', (e) => {
        e.preventDefault();
        const x = make();
        if (x.error) { toast(x.error); q('hour').focus(); return; }
        close();
        done(x.v);
      });
      draw();
      q('hour').focus({ preventScroll: true });
    });
  }
  const steps = (a, b, d) => { const o = []; for (let m = a; m <= b; m += d) o.push(m); return o; };

  /* ---------- 하루 채우기 ---------- */
  // to: 채울 일과표 id. 없으면 처음 만들기 (요일 나누는 법도 같이 고른다)
  function openFill(to) {
    const st = store.get(), r = routine(), vac = vacation(), first = !to;
    const last = (r && r.fill) || {};
    const goal = vac ? (to === R.SCHOOL ? W.schoolGoal(st.settings, vac) : W.vacGoal(st.settings, vac)) : +st.settings.dailyGoalMin || 120;
    const num = (v, d) => (Number.isInteger(v) ? v : d);
    const o = {
      wake: num(last.wake, 450), sleep: num(last.sleep, 1410), chunk: num(last.chunk, 90),
      meals: Array.isArray(last.meals) && last.meals.length === 3 ? last.meals.map((m) => (Number.isInteger(m) ? m : null)) : [450, 750, 1080],
      study: Math.max(30, Math.min(960, Math.round((goal || 120) / 30) * 30)),
      subs: st.subjects.filter((s) => !Array.isArray(last.subs) || last.subs.includes(s.id)).map((s) => s.id),
    };
    if (!last.wake && vac && vac.morning <= 450) { o.wake = vac.morning - 60; o.meals[0] = o.wake; }
    let preset = 'week';
    const wakes = steps(300, 780, 30), sleeps = [1260, 1290, 1320, 1350, 1380, 1410, 0, 30, 60, 90, 120, 150, 180];
    const late = (v) => (v < 720 ? v + R.DAY : v), bed = (v) => (v < 360 ? '밤 ' : '') + hm(v); // 자는 시각: 자정 넘긴 시각이 뒤로
    const names = { wake: '일어나는 시각', sleep: '자는 시각', meal0: '아침', meal1: '점심', meal2: '저녁', study: '하루 공부', chunk: '한 번에 하는 공부' };
    const meal = (i, list, name) => `<label class="field">${name}<select data-rt-f="meal${i}">${TYPE}<option value=""${o.meals[i] == null ? ' selected' : ''}>안 넣기</option>${opt(list, o.meals[i] == null ? list[0] : o.meals[i], hm).replace(o.meals[i] == null ? / selected/ : /$^/, '')}</select></label>`;
    const target = first ? '' : to === R.SCHOOL ? '등교일' : setName(R.byId(r, to));
    dialog('rt-fill', first ? '일과표 만들기' : `${target} 하루 채우기`, `
      <p class="muted small rt-lead">${first ? '몇 가지만 고르면 앱이 하루를 채워요. 나중에 칸마다 고칠 수 있어요.' : `지금 있는 ${esc(target)} 일과를 지우고 새로 채워요.`}</p>
      <div class="crs-two"><label class="field">일어나는 시각<select data-rt-f="wake">${TYPE}${opt(wakes, o.wake, hm)}</select></label>
      <label class="field">자는 시각<select data-rt-f="sleep">${TYPE}${(sleeps.includes(o.sleep) ? sleeps : sleeps.concat(o.sleep).sort((a, b) => late(a) - late(b))).map((v) => `<option value="${v}"${v === o.sleep ? ' selected' : ''}>${bed(v)}</option>`).join('')}</select></label></div>
      <div class="rt-three">${meal(0, steps(300, 660, 30), '아침')}${meal(1, steps(660, 870, 30), '점심')}${meal(2, steps(990, 1260, 30), '저녁')}</div>
      <div class="crs-two"><label class="field">하루 공부<select data-rt-f="study">${TYPE}${opt(steps(30, 960, 30), o.study, fm)}</select></label>
      <label class="field">한 번에<select data-rt-f="chunk">${TYPE}${opt([30, 60, 90, 120, 180], o.chunk, fm)}</select></label></div>
      <div class="field"><span>공부할 과목</span><div class="lock-chips crs-chips" id="rt-subs"></div></div>
      ${first ? '<div class="field"><span>요일은 어떻게 나눌까요 <small>나중에 바꿀 수 있어요</small></span><div class="lock-chips crs-chips" id="rt-presets"></div></div>' : ''}
      <p class="crs-preview" id="rt-prev" aria-live="polite"></p>
      <div class="ask-actions"><button class="btn" type="button" id="rt-fill-cancel">취소</button><button class="btn primary" type="submit">하루 채우기</button></div>`, (box, close) => {
      const draw = () => {
        box.querySelector('#rt-subs').innerHTML = st.subjects.length ? st.subjects.map((s) => { const x = o.subs.includes(s.id); return `<button type="button" class="chip${x ? ' active' : ''}" data-rt-sub="${esc(s.id)}" aria-pressed="${x}">${esc(s.name)}</button>`; }).join('') : '<span class="muted small">과목이 없어서 ‘공부’로 채워요. 과목은 플래너에서 만들어요.</span>';
        if (first) box.querySelector('#rt-presets').innerHTML = R.PRESETS.map((p) => `<button type="button" class="chip${p.id === preset ? ' active' : ''}" data-rt-preset="${p.id}" aria-pressed="${p.id === preset}">${esc(p.name)}</button>`).join('');
        const f = R.fill(o), n = f.blocks.filter((b) => b.k === 'study').length;
        box.querySelector('#rt-prev').innerHTML = f.study < o.study ? `이 시각에는 공부가 <b>${fm(f.study)}</b>까지 들어가요. 한 번에 하는 시간을 늘리거나 자는 시각을 늦추면 더 들어가요.` : `공부 <b>${fm(f.study)}</b>을 ${n}번에 나눠 넣어요. 공부 사이에는 30분씩 쉬어요.`;
      };
      const now = (k) => (k.startsWith('meal') ? o.meals[+k.slice(4)] : o[k]);
      // 고르는 칸에 값을 보인다. 목록에 없는 시각이면 제자리에 끼워 넣는다
      const show = (k, v) => {
        const s = box.querySelector(`[data-rt-f="${k}"]`), val = v == null ? '' : String(v), ord = k === 'sleep' ? late : (x) => x;
        if (![...s.options].some((x) => x.value === val)) {
          const after = [...s.options].find((x) => /^\d+$/.test(x.value) && ord(+x.value) > ord(v));
          s.insertBefore(new Option(k === 'sleep' ? bed(v) : k === 'study' || k === 'chunk' ? fm(v) : hm(v), val), after || null);
        }
        s.value = val;
      };
      const set = (k, v) => {
        if (k.startsWith('meal')) o.meals[+k.slice(4)] = v;
        else {
          // 아침이 일어나는 시각에 맞춰져 있었으면 같이 옮긴다
          if (k === 'wake' && o.meals[0] === o.wake) { o.meals[0] = v; show('meal0', v); }
          o[k] = v;
        }
        show(k, v);
        draw();
      };
      box.addEventListener('change', (e) => {
        const k = e.target.dataset.rtF;
        if (!k) return;
        if (e.target.value !== '__type') { set(k, e.target.value === '' ? null : +e.target.value); return; }
        show(k, now(k));
        const span = k === 'study' || k === 'chunk', base = { meal0: 450, meal1: 750, meal2: 1080 };
        typeTime({
          name: names[k], value: now(k) == null ? base[k] : now(k), span, min: 10, max: k === 'chunk' ? 300 : 960,
          bad: (v) => ((k === 'wake' && v === o.sleep) || (k === 'sleep' && v === o.wake) ? '일어나는 시각과 자는 시각을 다르게 적어 주세요' : ''),
        }, (v) => set(k, v));
      });
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-rt-sub], [data-rt-preset]');
        if (!b) return;
        const id = b.dataset.rtSub, p = b.dataset.rtPreset;
        if (p) preset = p;
        else o.subs = o.subs.includes(id) ? o.subs.filter((x) => x !== id) : st.subjects.map((s) => s.id).filter((x) => x === id || o.subs.includes(x));
        draw();
        const again = box.querySelector(p ? `[data-rt-preset="${p}"]` : `[data-rt-sub="${id}"]`);
        if (again) again.focus({ preventScroll: true });
      });
      box.addEventListener('submit', (e) => {
        e.preventDefault();
        const f = R.fill(o), keep = { wake: o.wake, sleep: o.sleep, meals: o.meals, chunk: o.chunk, subs: o.subs };
        if (first) {
          sel = null;
          change((cur) => { const base = { sets: [{ id: R.uid(), days: R.ORDER.slice(), blocks: f.blocks }], school: cur ? cur.school : null, fill: keep }; return R.regroup(base, preset); }, '일과표를 만들었어요');
        } else { sel = to; change((cur) => Object.assign(R.withBlocks(cur, to, f.blocks), { fill: keep }), `${target} 일과를 새로 채웠어요`); }
        close();
        root.scrollTo(0, 0);
      });
      draw();
    });
  }

  /* ---------- 칸 넣기·고치기 ---------- */
  const LIFE = ['잠', '아침', '점심', '저녁', '쉬기', '운동', '학원', '씻기', '자유'];
  // o: { block } 고치기 | { s, e } 그 시각으로 새로
  function openBlock(setId, o) {
    const r = routine(), set = r && R.byId(r, setId);
    if (!set) return;
    const old = o.block || null;
    const b = old ? Object.assign({}, old) : { id: R.uid(), s: o.s, e: o.e, k: 'study', sid: (store.get().subjects[0] || {}).id || null, t: '' };
    const two = (n) => String(n).padStart(2, '0');
    const clock = (p, m, name) => `<label class="field">${name}<span class="time-input clock-input"><input type="number" id="rt-${p}h" min="0" max="24" inputmode="numeric" value="${Math.floor(m / 60)}" aria-label="${name} 시"><b aria-hidden="true">:</b><input type="number" id="rt-${p}m" min="0" max="59" inputmode="numeric" value="${two(m % 60)}" aria-label="${name} 분"></span></label>`;
    const who = set.id === R.SCHOOL ? '등교일마다' : set.days.length === 1 ? `${WD[set.days[0]]}요일마다` : `${set.days.length === 7 ? '날마다' : setName(set) + ' 모두'}`;
    dialog('rt-dlg', old ? '칸 고치기' : '칸 넣기', `
      <p class="muted small rt-lead">${esc(who)} 이 일과를 써요.</p>
      <div class="seg ev-kind" role="group" aria-label="칸 종류"><button class="seg-btn" type="button" data-rt-k="study">공부</button><button class="seg-btn" type="button" data-rt-k="life">생활 (잠·밥·운동 등)</button></div>
      <div class="field" id="rt-sub-f"><span>과목</span><div class="lock-chips crs-chips" id="rt-sub"></div></div>
      <div class="field"><span id="rt-name-l"></span><div class="lock-chips crs-chips" id="rt-life"></div><input id="rt-name" maxlength="20" autocomplete="off" aria-labelledby="rt-name-l" value="${esc(b.t)}"></div>
      <div class="log-clock">${clock('s', b.s, '시작')}${clock('e', b.e, '끝')}</div>
      <div class="lock-chips crs-chips rt-lens" role="group" aria-label="길이">${[30, 60, 90, 120].map((l) => `<button type="button" class="chip" data-rt-len="${l}">${fm(l)}</button>`).join('')}</div>
      <p class="crs-preview" id="rt-info" aria-live="polite"></p>
      <div class="ask-actions">${old ? '<button class="btn danger rt-del" type="button" id="rt-del">지우기</button>' : ''}<button class="btn" type="button" id="rt-dlg-cancel">취소</button><button class="btn primary" type="submit" id="rt-ok">${old ? '저장' : '넣기'}</button></div>`, (box, close) => {
      const q = (s) => box.querySelector(s);
      const read = (p) => { const h = q(`#rt-${p}h`).value.trim(), m = q(`#rt-${p}m`).value.trim(); return h === '' ? NaN : S.parseHM(h + ':' + two(+m || 0)); };
      // 창에 적힌 칸 → { block } 또는 { error }
      const make = () => {
        const s = read('s'), e = read('e');
        if (Number.isNaN(s) || s >= R.DAY) return { error: '시작 시각을 바르게 적어 주세요 (0:00 ~ 23:59)' };
        if (Number.isNaN(e)) return { error: '끝 시각을 바르게 적어 주세요 (0:00 ~ 24:00)' };
        if (s === e || (s === 0 && e === R.DAY)) return { error: '끝 시각을 시작 시각과 다르게 적어 주세요' };
        const t = q('#rt-name').value.trim().slice(0, 20);
        if (b.k === 'life' && !t) return { error: '이름을 고르거나 적어 주세요', focus: '#rt-name' };
        return { block: { id: b.id, s, e, k: b.k, sid: b.k === 'study' ? b.sid : null, t } };
      };
      const draw = () => {
        const study = b.k === 'study', name = q('#rt-name').value.trim();
        box.querySelectorAll('[data-rt-k]').forEach((x) => { const a = x.dataset.rtK === b.k; x.classList.toggle('active', a); x.setAttribute('aria-pressed', String(a)); });
        q('#rt-sub-f').hidden = !study;
        q('#rt-life').hidden = study;
        q('#rt-name-l').innerHTML = study ? '무엇을 <small>안 적어도 돼요</small>' : '이름';
        q('#rt-name').placeholder = study ? '예: 인강, 문제집' : '직접 적어도 돼요';
        q('#rt-sub').innerHTML = store.get().subjects.concat([{ id: '', name: '과목 없이' }]).map((s) => { const a = (b.sid || '') === s.id; return `<button type="button" class="chip${a ? ' active' : ''}" data-rt-sid="${esc(s.id)}" aria-pressed="${a}">${esc(s.name)}</button>`; }).join('');
        q('#rt-life').innerHTML = LIFE.map((n) => `<button type="button" class="chip${n === name ? ' active' : ''}" data-rt-life="${n}" aria-pressed="${n === name}">${n}</button>`).join('');
        const x = make(), p = q('#rt-info');
        const s = read('s'), e = read('e'), L = Number.isNaN(s) || Number.isNaN(e) || s === e ? 0 : R.len({ s, e });
        box.querySelectorAll('[data-rt-len]').forEach((c) => c.classList.toggle('active', +c.dataset.rtLen === L));
        if (x.error && x.focus) { p.textContent = L ? `${fm(L)}` : x.error; return; }
        if (x.error) { p.textContent = x.error; return; }
        const hit = R.hits(set.blocks, x.block);
        p.innerHTML = `<b>${fm(L)}</b>${x.block.e < x.block.s ? ' · 다음 날 ' + hm(x.block.e) + '까지' : ''}` + (hit.length ? `<br>겹치는 칸(${hit.slice(0, 3).map((h) => esc(nameOf(h))).join(', ')}${hit.length > 3 ? ' 등' : ''})은 겹치는 만큼 줄어요.` : '');
      };
      box.addEventListener('input', draw);
      box.addEventListener('focusin', (e) => { if (e.target.type === 'number') try { e.target.select(); } catch (err) { /* 무시 */ } });
      box.addEventListener('click', (e) => {
        const x = e.target.closest('button');
        if (!x) return;
        const d = x.dataset;
        if (d.rtK) { if (d.rtK !== b.k) { b.k = d.rtK; q('#rt-name').value = ''; } }
        else if ('rtSid' in d) b.sid = d.rtSid || null;
        else if (d.rtLife) q('#rt-name').value = d.rtLife;
        else if (d.rtLen) { const s = read('s'); if (Number.isNaN(s)) return; const z = (s + +d.rtLen) % R.DAY || R.DAY; q('#rt-eh').value = Math.floor(z / 60); q('#rt-em').value = two(z % 60); }
        else if (x.id === 'rt-del') { close(); setBlocks(setId, R.remove(set.blocks, b.id), `${nameOf(old)} 칸을 지웠어요`); return; }
        else return;
        draw();
        const sel2 = d.rtSid !== undefined ? `[data-rt-sid="${d.rtSid}"]` : d.rtLife ? `[data-rt-life="${d.rtLife}"]` : '';
        if (sel2 && q(sel2)) q(sel2).focus({ preventScroll: true });
      });
      box.addEventListener('submit', (e) => {
        e.preventDefault();
        const x = make();
        if (x.error) { toast(x.error); if (x.focus) q(x.focus).focus(); return; }
        close();
        setBlocks(setId, R.put(set.blocks, x.block), old ? '칸을 고쳤어요' : `${nameOf(x.block)} 칸을 넣었어요`);
      });
      draw();
    });
  }
  // ＋ 칸 넣기: 가장 긴 빈 시간의 첫 한 시간, 빈 시간이 없으면 지금 시각부터 한 시간
  function addBlock(setId) {
    const set = R.byId(routine(), setId);
    if (!set) return;
    const g = R.gaps(set.blocks).sort((a, b) => R.len(b) - R.len(a))[0];
    const s = !g ? Math.floor(nowMin() / 60) * 60 : set.blocks.length ? g.s : 540;
    const l = g ? Math.min(60, R.len(g)) : 60;
    openBlock(setId, { s, e: (s + l) % R.DAY || R.DAY });
  }
  function fromGap(setId, v) {
    const [s, e] = v.split(',').map(Number), set = R.byId(routine(), setId);
    if (set && !set.blocks.length) return addBlock(setId); // 텅 빈 표
    openBlock(setId, { s, e: R.len({ s, e }) > 120 ? (s + 60) % R.DAY || R.DAY : e });
  }

  /* ---------- 요일 ---------- */
  async function tapDay(d) {
    const c = ctx();
    if (!c.cur || c.cur.id === R.SCHOOL) return;
    const name = WD[d] + '요일';
    if (!c.cur.days.includes(d)) { // 이 일과표로 데려오기
      const id = c.cur.id, from = c.r.sets.find((x) => x.days.includes(d));
      sel = id;
      change((r) => R.moveDay(r, d, id), from.days.length === 1 ? `${name}도 이 일과표를 써요. ${name} 일과표는 없어졌어요` : `${name}도 이 일과표를 써요`);
      return;
    }
    const others = c.r.sets.filter((x) => x.id !== c.cur.id), opts = [];
    if (c.cur.days.length > 1) opts.push({ value: 'new', label: `${name}만 따로 만들기`, hint: '지금 일과를 복사해서 시작해요' });
    others.forEach((x) => opts.push({ value: x.id, label: `${setName(x)} 일과표와 같게`, hint: c.cur.days.length === 1 ? '지금 이 일과표는 없어져요' : `공부 ${fm(R.studyMin(x.blocks))}` }));
    if (!opts.length) return;
    const v = await pick(`${name}은 어떤 일과를 쓸까요?`, opts);
    if (v === undefined) return;
    const next = R.moveDay(routine(), d, v), own = next.sets.find((x) => x.days.includes(d));
    // 새로 떼어 냈으면 그 일과표를 보여 준다
    sel = v === 'new' || c.cur.days.length === 1 ? own.id : c.cur.id;
    change(() => next, v === 'new' ? `${name} 일과표를 따로 만들었어요` : `${name}은 이제 ${setName(own)} 일과표를 써요`);
  }
  async function split() {
    const r = routine(), cur = R.presetOf(r);
    const v = await pick('요일을 어떻게 나눌까요?', R.PRESETS.map((p) => ({ value: p.id, label: p.name + (p.id === cur ? ' (지금)' : ''), hint: { all: '일과표 하나를 일주일 내내 써요', week: '월~금이 같고 토·일이 같아요', mwf: '학원처럼 하루 걸러 있는 일정에 맞아요', each: '일곱 요일을 따로 짜요' }[p.id] })), { note: '다른 묶음은 일과표를 열고 요일 단추를 눌러서 만들어요.' });
    if (v === undefined || v === cur) return;
    const n = R.PRESETS.find((p) => p.id === v);
    if (n.groups.length < r.sets.length && !(await App.ask(`일과표가 ${r.sets.length}개에서 ${n.groups.length}개로 줄어요. 묶음마다 첫 요일의 일과가 남아요. 바꿀까요?`, { ok: '바꾸기' }))) return;
    sel = null;
    change((x) => R.regroup(x, v), `${n.name}로 나눴어요`);
  }
  async function more() {
    const c = ctx();
    if (!c.cur) return;
    const id = c.cur.id, name = setName(c.cur);
    const others = c.r.sets.concat(c.r.school ? [{ id: R.SCHOOL, blocks: c.r.school.blocks }] : []).filter((x) => x.id !== id);
    const opts = [{ value: 'fill', label: '하루 다시 채우기', hint: '일어나는 시각·공부 시간을 골라 새로 채워요' }];
    others.forEach((x) => opts.push({ value: 'copy:' + x.id, label: `${setName(x)} 일과 복사해 오기`, hint: '요일은 그대로, 칸만 가져와요' }));
    if (c.cur.blocks.length) opts.push({ value: 'clear', label: '칸 모두 비우기' });
    if (id === R.SCHOOL) opts.push({ value: 'noschool', label: '등교일 일과표 없애기', hint: '등교일에도 요일 일과표를 써요' });
    opts.push({ value: 'reset', label: '일과표 전부 지우기', hint: '모든 요일의 일과표를 지우고 처음부터' });
    const v = await pick(`${name} 일과표`, opts);
    if (!v) return;
    if (v === 'fill') openFill(id);
    else if (v === 'clear') setBlocks(id, [], `${name} 칸을 비웠어요`);
    else if (v === 'noschool') { sel = null; change((r) => Object.assign({}, r, { school: null }), '등교일 일과표를 없앴어요'); }
    else if (v === 'reset') { sel = null; change(() => null, '일과표를 지웠어요'); }
    else if (v.startsWith('copy:')) { const src = R.byId(c.r, v.slice(5)); setBlocks(id, R.copyBlocks(src.blocks), `${setName(src)} 일과를 가져왔어요`); }
  }

  /* ---------- 홈 겨울방학 칸 ---------- */
  function homeRow() {
    if (!on()) return '';
    return `<div id="rt-home" data-feature="routine">${homeInner()}</div>`;
  }
  function homeInner() {
    const vac = vacation(), tk = App.todayKey();
    if (!vac || tk > vac.end) return '';
    const r = routine();
    if (!r) return '<div class="rt-invite"><span>방학 하루 일과표를 짜 두면 지금 할 일이 여기에 보여요</span><a class="btn sm" href="#routine" data-go="routine">일과표 만들기</a></div>';
    const set = R.setFor(r, vac, tk < vac.start ? vac.start : tk);
    let text;
    if (tk < vac.start) text = `<b>하루 일과표</b><small>${W.md(vac.start)}부터 여기에 지금 할 일이 나와요</small>`;
    else {
      const n = R.nowNext(store.get().settings, tk, now()), k = R.kept(store.get().settings, tk, store.get().sessions, now(), live());
      const t = (x) => S.fmtHM(x.b.s);
      text = (n.cur ? `<span><small>지금</small> <b>${esc(nameOf(n.cur.b))}</b> <small>${hm(n.cur.b.e)}까지</small></span>` : '<span><small>지금은 정한 일과가 없어요</small></span>') +
        (n.next ? `<span><small>다음</small> ${esc(nameOf(n.next.b))} <small>${t(n.next)}</small></span>` : '') + (k.total ? `<em>오늘 공부 칸 ${k.done}/${k.total} 지킴</em>` : '');
    }
    const act = tk >= vac.start;
    return `<a class="rt-home" href="#routine" data-go="routine">${dialSvg(set ? set.blocks : [], { mini: true, now: act ? nowMin() : null, actual: act ? actual(tk) : null })}<span class="rt-home-t">${text}</span><i aria-hidden="true">›</i></a>`;
  }

  /* ---------- 이벤트 ---------- */
  doc.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rt], [data-rt-set], [data-rt-day], [data-rt-view], #rt-body [data-rt-block], #rt-body [data-rt-gap]');
    if (!b) return;
    const d = b.dataset;
    if (d.rtView) { view = d.rtView; try { root.localStorage.setItem(VIEW_KEY, view); } catch (err) { /* 무시 */ } return render(); }
    if (d.rt === 'new') return openFill(null);
    if (d.rt === 'blank') { sel = null; return change(() => R.regroup({ sets: [{ id: R.uid(), days: R.ORDER.slice(), blocks: [] }], school: null, fill: null }, 'week'), '빈 일과표를 만들었어요'); }
    if (d.rtSet) { sel = d.rtSet; return render(); }
    if (d.rtDay !== undefined) return tapDay(+d.rtDay);
    if (d.rt === 'split') return split();
    if (d.rt === 'more') return more();
    const c = ctx();
    if (d.rt === 'school-fill') { sel = R.SCHOOL; return openFill(R.SCHOOL); }
    if (d.rt === 'school-copy') { sel = R.SCHOOL; return change((r) => Object.assign({}, r, { school: { blocks: R.copyBlocks(r.sets[0].blocks) } }), '등교일 일과표를 만들었어요'); }
    if (!c.cur) return;
    sel = c.cur.id;
    if (d.rt === 'add') return addBlock(c.cur.id);
    if (d.rtGap) return fromGap(c.cur.id, d.rtGap);
    if (d.rtBlock) { const x = c.cur.blocks.find((k) => k.id === d.rtBlock); if (x) openBlock(c.cur.id, { block: x }); }
  });
  setInterval(() => {
    if (doc.hidden || doc.querySelector('.ask-backdrop:not([hidden]), .ui-back.in')) return;
    if (App.view === 'routine') render();
    else if (App.view === 'home') { const h = $('#rt-home'); if (h) h.innerHTML = homeInner(); }
  }, 30000);

  root.Routine = {
    render, homeRow, on,
    // 저장된 일정에 그날들의 일과(공부 칸)를 더한 목록 (타임테이블·공부 시작하기)
    withEvents: (keys) => (on() ? R.merged(store.get(), keys) : store.get().events || []),
    find: (id, key) => (on() ? R.find(store.get().settings, id, key) : null),
    // 타임테이블의 일과 칸을 눌렀을 때: 그 일과표를 열고 그 칸을 고친다
    openEvent(id) {
      const [, setId, blockId] = id.split('|'), r = routine(), set = r && R.byId(r, setId), b = set && set.blocks.find((x) => x.id === blockId);
      sel = setId;
      App.go('routine');
      if (b) openBlock(setId, { block: b });
    },
  };
  if (App.view === 'routine') render();
})(typeof window !== 'undefined' ? window : globalThis);
