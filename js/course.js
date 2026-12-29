/* 인강 강좌 진도표·방학 목표 넣기 (5.2)
 *
 * 범위(시험·방학 목표)에 인강 강좌를 넣으면 '강 × 단계' 표가 생긴다: 줄 = 1강 … n강, 칸 = 강 듣기·복습·본교재·워크북 등.
 * 저장은 보통 범위와 같다 (js/scope.js addCourse): 과목 카드 아래 강좌 항목, 그 아래 강, 그 아래 단계 칸(잎).
 * 그래서 진행률·폰 전진·프로모션·오늘 할 범위·플래너·동기화는 그대로 쓰고, 여기서는 화면만 그린다.
 *  - Course.itemHtml: 범위 탭(목록·보드)에서 강좌 항목 대신 그리는 진도표 (js/board.js itemHtml이 부른다)
 *  - Course.openAdd / openEdit: 강좌 넣기·고치기 창
 *  - Course.ask: 타이머·스톱워치가 끝났을 때(또는 홈 '오늘 할 범위'에서 강을 체크할 때) '14강, 무엇을 했어요?'
 *  - Course.openDates: 남은 강을 날짜에 나눠 플래너에 넣기 (5.4, 계산은 js/lecplan.js)
 *  - Course.openGoals: 방학 목표 만들기 (줄글 창 대신 고르기: 인강 강좌 / 교재 / 기출 n회독 / 단어 n개 / 직접 쓰기)
 */
(function (root) {
  'use strict';
  const A = root.App;
  if (!A) return;
  const { store, $, esc, toast, uid } = A;
  const doc = document;
  const fm = (m) => Stats.formatMinutes(m);
  const st = () => store.get();
  const md = (k) => { const d = new Date(k + 'T12:00'); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
  const isKey = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);
  const todayKey = () => Scope.dayKeyOf(Date.now());
  const STEP_SUGG = ['개념 정리', '오답', '단어', '필기 정리', '문제 풀기', '모의고사'];

  // 범위 탭에서 펼쳐 둔(전체 강 보기) 강좌. 기기 화면에서만 기억한다
  const opened = new Set();

  /* ---------- 공용 ---------- */
  const examOf = (id) => st().exams.find((e) => e.id === id) || null;
  // 마감: 강좌에 정한 날 → 방학 목표면 방학 마지막 날 → 시험 날짜
  function dueOf(course, ex) {
    if (course && course.course && isKey(course.course.due)) return course.course.due;
    return ex && isKey(ex.date) ? ex.date : null;
  }
  // '개학 전에' / '시험 전에' / '1월 31일까지'
  function dueWords(due, ex, custom) {
    if (!due) return '';
    if (!custom && ex && ex.vac) return '개학 전에';
    if (!custom && ex) return '시험 전에';
    return md(due) + '까지';
  }
  // 상태를 고친다: 체크가 바뀌면 소요시간 기록·플래너 할 일도 맞춘다 (board.js mutateDone과 같음)
  function updateDone(fn) {
    let got = null;
    store.update((s) => {
      const before = Stats.doneTopicIds(s), links = root.Plan ? Plan.linkState(s) : null;
      fn(s);
      got = Stats.syncTopicCredits(s, before, Date.now(), uid);
      if (links) Plan.syncLinked(s, links, Date.now());
    }, { undoable: true });
    return got;
  }
  // 과목 카드를 찾거나 만든다 (계획·타이머의 과목 목록에도 없으면 넣는다). s를 직접 고침. 반환 카드
  function ensureCard(s, examId, name) {
    name = String(name || '').trim().slice(0, 40);
    let card = s.topics.find((c) => c.examId === examId && !c.parentId && c.kind !== 'note' && c.title === name);
    if (card) return card;
    card = Scope.addOutline(s.topics, examId, [{ title: name, done: false, children: [] }], uid)[0];
    const subj = s.subjects.find((x) => x.name === name);
    if (subj) card.color = subj.color;
    else s.subjects.push({ id: uid(), name, color: card.color });
    return card;
  }
  // 과목 고르기 칩: 이 시험의 과목 카드 → 내 과목 → 자주 보는 과목
  const COMMON = ['국어', '수학', '영어', '한국사', '사회', '과학', '제2외국어'];
  function subjectNames(examId) {
    const s = st();
    const out = [];
    s.topics.filter((c) => c.examId === examId && !c.parentId && c.kind !== 'note').sort((a, b) => (a.order || 0) - (b.order || 0)).forEach((c) => out.push(c.title));
    s.subjects.map((x) => x.name).concat(COMMON).forEach((n) => { if (n && !out.includes(n)) out.push(n); });
    return out.slice(0, 10);
  }

  /* ---------- 범위 탭: 진도표 ---------- */
  // opts: { depth, board(보드 보기), onlyLeft }
  function itemHtml(n, index, opts) {
    opts = opts || {};
    const g = Scope.courseGrid(st().topics, n.id, index);
    if (!g) return '';
    if (opts.onlyLeft && g.total && g.doneLec === g.total) return '';
    const ex = examOf(n.examId);
    const due = dueOf(n, ex);
    const pc = Scope.coursePace(g, due, Date.now());
    const finished = g.total > 0 && g.doneLec === g.total;
    const cur0 = g.cur >= 0 ? g.rows[g.cur] : null;
    // 날짜를 나눴으면(5.4) 그 계획의 오늘 강이 지금 강
    const ps = !finished && canPlan() ? LecPlan.status(st(), n.id, todayKey(), g) : null;
    const todayLecs = ps ? ps.today.filter((x) => !x.cell) : [];
    const curRow = todayLecs.length && !ps.lateLec ? todayLecs[0].row : cur0; // 밀린 강이 있으면 그것부터
    const cur = curRow;
    const open = opened.has(n.id);
    // 지금 강 둘레만 (앞 1강, 뒤 3강). 다 끝냈으면 마지막 3강
    let from = 0, to = g.rows.length;
    if (!open && g.rows.length > 6) {
      if (g.cur < 0) from = g.rows.length - 3;
      else { from = Math.max(0, Math.min(g.cur, g.rows.indexOf(curRow)) - 1); to = Math.min(g.rows.length, from + 5); from = Math.max(0, to - 5); }
    }
    const shown = g.rows.slice(from, to);
    const hidden = g.rows.length - shown.length;
    const cols = g.steps.length || 1;
    const meta = [];
    if (finished) meta.push(`<b>다 했어요 ${A.chessHtml ? A.chessHtml('♛') : '♛'}</b>`);
    else if (ps) meta.push(`<b>오늘: ${esc(todayWords(ps) || '쉬는 날')}</b>`);
    else if (cur) meta.push(`<b>오늘: ${esc(cur.node.title)}</b>`);
    if (!finished && !ps && pc && pc.perDay) meta.push(pc.days < 0 ? '마감이 지났어요' : `하루 ${pc.perDay}강씩`);
    if (!finished && due) meta.push(`${md(due)}까지`);
    const head = g.steps.map((t) => `<th scope="col"><span>${esc(t)}</span></th>`).join('');
    const body = shown.map((r) => `<tr class="${curRow === r ? 'cur' : ''}${r.all ? ' all' : ''}"><th scope="row">${esc(r.node.title)}${dateTag(ps, r.node.id, r.all)}</th>` +
      r.cells.map((c) => `<td><button type="button" class="crs-cell${c.done ? ' on' : ''}" data-crs-cell="${esc(c.id)}" aria-pressed="${c.done}" aria-label="${esc(r.node.title)} ${esc(c.step)}${c.done ? ' 했음' : ''}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5l3.4 3.4L15.5 6.5"/></svg></button>${dateTag(ps, c.id, c.done)}</td>`).join('') +
      (r.cells.length < cols ? '<td></td>'.repeat(cols - r.cells.length) : '') + '</tr>').join('');
    const toggle = g.rows.length > 6 ? `<button type="button" class="crs-more" data-crs-open="${esc(n.id)}" aria-expanded="${open}">${open ? '지금 강 둘레만 보기 ▴' : `전체 ${g.total}강 보기 ▾`}</button>` : '';
    return `<li class="bitem crs${finished ? ' s-all' : g.doneCells ? ' s-some' : ' s-none'}" data-id="${esc(n.id)}" style="--d:${opts.depth || 0}">
      <div class="brow crs-head">
        <span class="crs-ic" aria-hidden="true"><svg viewBox="0 0 20 20"><rect x="2.5" y="4" width="15" height="10.5" rx="2"/><path d="M8.5 7.3v4l3.4-2z"/><path d="M7 17h6"/></svg></span>
        <span class="btitle" data-rename="${esc(n.id)}">${esc(n.title)}</span>
        <span class="bcount">${g.doneLec}/${g.total}강</span>
        <button class="bmenu" data-menu="${esc(n.id)}" aria-label="${esc(n.title)} 메뉴">⋯</button>
      </div>
      <div class="crs-body">
        <div class="crs-meta">${meta.join('<i>·</i>')}<span class="crs-pct">${g.pct}%</span></div>
        <div class="crs-bar" aria-hidden="true"><div style="width:${g.pct}%"></div></div>
        ${finished ? '' : planBar(n, ps)}
        <div class="crs-wrap"><table class="crs-grid${ps ? ' dated' : ''}" style="--cols:${cols}"><thead><tr><th scope="col">강</th>${head}</tr></thead><tbody>${body}</tbody></table></div>
        <div class="crs-foot">${toggle}${hidden && !open ? `<span class="crs-hid">${g.total}강 중 ${shown.length}강만 보여요</span>` : ''}
          ${!finished && cur ? `<button type="button" class="btn sm crs-play" data-crs-focus="${esc(cur.node.id)}" data-feature="timer">${A.ic('play')}${esc(cur.node.title)} 시작</button>` : ''}</div>
      </div>
    </li>`;
  }

  /* ---------- 날짜 자동으로 나누기 (5.4) ---------- */
  const canPlan = (id) => {
    if (!root.LecPlan || (root.Features && !root.Features.on('plan'))) return false;
    if (!id) return true;
    const g = Scope.courseGrid(st().topics, id);
    return !!g && g.doneLec < g.total;
  };
  const sd = (k) => { const d = new Date(k + 'T12:00'); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const wdOf = (k) => '일월화수목금토'[new Date(k + 'T12:00').getDay()];
  const dayWords = (k) => `${md(k)} (${wdOf(k)})`;
  const nosOf = (list) => list.map((x) => x.row.no).join('·') + '강';
  // '5·6강, 4강 복습'
  function todayWords(ps) {
    const l = ps.today.filter((x) => !x.cell), r = ps.today.filter((x) => x.cell);
    return [l.length ? nosOf(l) : '', r.length ? nosOf(r) + ' ' + r[0].cell.step : ''].filter(Boolean).join(', ');
  }
  function dateTag(ps, id, done) {
    const k = ps && ps.dates.get(id);
    return k ? `<small class="crs-date${!done && k < todayKey() ? ' late' : ''}">${sd(k)} ${wdOf(k)}</small>` : '';
  }
  const perWords = (r) => (r.min === r.max ? `하루 ${r.max}강` : `하루 ${r.min}~${r.max}강`);
  // 진도표 위 띠: 아직 안 나눴으면 단추, 나눴으면 설정과 고치기, 밀렸으면 다시 나누기
  function planBar(n, ps) {
    if (!canPlan()) return '';
    const btn = (act, label, cls) => `<button type="button" class="btn sm${cls || ''}" data-crs-dates="${act}" data-id="${esc(n.id)}">${label}</button>`;
    if (!ps) return `<div class="crs-plan"><span>남은 강을 날마다 나눠 플래너에 넣어요</span>${btn('open', '날짜 나누기')}</div>`;
    const late = [ps.lateLec ? `강 ${ps.lateLec}개` : '', ps.lateRev ? `복습 ${ps.lateRev}개` : ''].filter(Boolean).join(', ');
    if (late || ps.none) {
      const o = replanOpts(n), r = LecPlan.build(st().topics, n.id, o);
      const why = late ? `${late} 밀렸어요` : `날짜 없는 강이 ${ps.none}개 있어요`;
      const how = !r ? '끝낼 날이 지났어요. 날짜를 다시 골라 주세요' : r.over ? `${md(o.end)}까지 다 넣기 어려워요. 날짜를 다시 골라 주세요` : `다시 나누면 ${r.lecs ? perWords(r) + ', ' : ''}${dayWords(r.end)}에 끝나요`;
      return `<div class="crs-plan late"><span><b>${why}</b><br>${how}</span>${r && !r.over ? btn('again', '다시 나누기', ' primary') : btn('open', '날짜 고르기', ' primary')}${r && !r.over ? btn('open', '고치기') : ''}</div>`;
    }
    const o = LecPlan.settingsOf(n);
    const off = LecPlan.ALL_DAYS.filter((d) => !o.wds.includes(d)).map((d) => '일월화수목금토'[d]);
    const last = [...ps.dates.values()].reduce((a, k) => (k > a ? k : a), '');
    return `<div class="crs-plan"><span><b>날짜 계획</b>${off.length ? ` · ${off.length === 1 ? off[0] + '요일은' : off.join('·')} 쉬어요` : ''}${last ? ` · ${dayWords(last)}에 끝나요` : ''}</span>${btn('open', '고치기')}</div>`;
  }
  const replanOpts = (n) => Object.assign(LecPlan.settingsOf(n, dueOf(n, examOf(n.examId))), { start: LecPlan.startDay(st(), n.id, todayKey()) });
  // 나눈 것을 넣고, 되돌릴 수 있게 알린다
  function applyDates(id, o, again) {
    const snap = LecPlan.snapshot(st(), id);
    let r = null;
    store.update((s) => { r = LecPlan.apply(s, id, o, { uid, now: Date.now() }); });
    if (!r) { toast('나눌 날짜가 없어요. 날짜를 다시 골라 주세요'); return; }
    toast(`${again ? '다시 나눴어요' : '플래너에 넣었어요'} · ${dayWords(r.end)}에 끝나요`, { action: '되돌리기', onAction: () => { store.update((s) => LecPlan.restore(s, id, snap)); toast('되돌렸어요'); } });
  }
  function openDates(id) {
    const n = st().topics.find((x) => x.id === id);
    if (!Scope.isCourse(n) || !canPlan(id)) return;
    const g = Scope.courseGrid(st().topics, id);
    const tk = todayKey(), tmr = addDays(tk, 1);
    const had = LecPlan.status(st(), id, tk, g);
    const o = replanOpts(n);
    if (!isKey(o.end) || o.end < tk) o.end = addDays(tk, 30);
    const rev = g.steps.includes('복습') && g.steps.length > 1;
    const chip = (name, v, label, on) => `<button type="button" class="chip${on ? ' active' : ''}" data-cd-${name}="${v}" aria-pressed="${on}">${label}</button>`;
    const GAP = { 0: '다음 듣는 날', 3: '3일 뒤', 7: '일주일 뒤' };
    const chips = {
      mode: () => chip('mode', 'end', '끝낼 날에 맞추기', o.mode === 'end') + chip('mode', 'per', '하루 몇 강씩', o.mode === 'per'),
      wds: () => [1, 2, 3, 4, 5, 6, 0].map((d) => chip('wd', d, '일월화수목금토'[d], o.wds.includes(d))).join(''),
      start: () => chip('start', tk, '오늘부터', o.start === tk) + chip('start', tmr, '내일부터', o.start === tmr),
      gap: () => LecPlan.GAPS.map((v) => chip('gap', v, GAP[v], o.gap === v)).join(''),
    };
    const left = g.total - g.doneLec;
    const body = `<p class="muted small cd-sub">${esc(n.title)} · 남은 ${left}강</p>
      <div class="field"><span>어떻게 나눌까요</span><div class="lock-chips crs-chips" data-cd="mode">${chips.mode()}</div></div>
      <div class="field" id="cd-end-f"><span>끝낼 날</span><input type="date" id="cd-end" min="${tk}" value="${o.end}"></div>
      <label class="field" id="cd-per-f">하루에<span class="crs-num"><input id="cd-per" type="number" inputmode="numeric" min="1" max="${LecPlan.PER_MAX}" value="${o.per}"> 강씩</span></label>
      <div class="field"><span>인강 듣는 요일</span><div class="lock-chips crs-chips cd-wds" data-cd="wds">${chips.wds()}</div></div>
      <div class="field"><span>시작</span><div class="lock-chips crs-chips" data-cd="start">${chips.start()}</div></div>
      ${rev ? `<div class="field"><span>복습은 다른 날에 <small>강을 들은 뒤 언제</small></span><div class="lock-chips crs-chips" data-cd="gap">${chips.gap()}</div></div>` : ''}
      <div class="crs-preview" id="cd-prev" aria-live="polite"></div>
      <div class="cd-week" id="cd-week"></div>
      <div class="ask-actions">${had ? '<button type="button" class="btn link cd-clear" data-cd-clear>계획 지우기</button>' : ''}<button type="button" class="btn" data-cd-cancel>취소</button><button type="button" class="btn primary" data-cd-ok>플래너에 넣기</button></div>`;
    const draw = (box) => {
      Object.keys(chips).forEach((k) => { const el = box.querySelector(`[data-cd="${k}"]`); if (el) el.innerHTML = chips[k](); });
      box.querySelector('#cd-end-f').hidden = o.mode !== 'end';
      box.querySelector('#cd-per-f').hidden = o.mode !== 'per';
      const r = LecPlan.build(st().topics, id, o);
      const p = box.querySelector('#cd-prev'), w = box.querySelector('#cd-week');
      const bad = !o.wds.length ? '인강 듣는 요일을 하나 이상 골라 주세요.' : o.mode === 'per' && !(o.per >= 1) ? '하루에 몇 강씩 들을지 적어 주세요.' : !r ? '이 사이에 듣는 요일이 없어요. 날짜나 요일을 바꿔 주세요.' : '';
      box.querySelector('[data-cd-ok]').disabled = !!bad;
      if (bad) { p.textContent = bad; w.innerHTML = ''; return; }
      const due = dueOf(n, examOf(n.examId));
      p.innerHTML = (r.lecs ? `${r.lecs}강을 ${r.days}일에 나누면 <b>${perWords(r)}</b>이고, ` : '남은 복습을 나누면 ') + `<b>${dayWords(r.end)}</b>에 끝나요` +
        (r.over ? `<br>끝낼 날 뒤로 밀리는 복습이 ${r.over}개 있어요.` : '') +
        (o.mode === 'per' && due && r.end > due ? `<br>마감(${md(due)})보다 늦어요.` : '') +
        (r.max >= 5 ? '<br>하루에 듣는 강이 많아요. 날짜나 요일을 늘려 보세요.' : '');
      const cells = [];
      for (let i = 0; i < 7; i++) {
        const k = addDays(o.start, i), its = r.items.filter((x) => x.key === k);
        const l = its.filter((x) => !x.cell), v = its.filter((x) => x.cell);
        const nums = (a) => (a.length > 2 ? `${a[0].row.no}~${a[a.length - 1].row.no}` : a.map((x) => x.row.no).join('·'));
        cells.push(`<div class="cd-day${its.length ? '' : ' off'}"><small>${wdOf(k)}<br>${sd(k)}</small>${its.length ? `<b>${l.length ? nums(l) + '강' : ''}</b><em>${v.length ? '복습 ' + nums(v) : ''}</em>` : `<b>${o.wds.includes(new Date(k + 'T12:00').getDay()) ? '없음' : '쉼'}</b>`}</div>`);
      }
      w.innerHTML = `<span class="cd-week-t">첫 주 미리 보기</span><div class="cd-days">${cells.join('')}</div>`;
    };
    // 날짜 고르기(달력 시트)를 이 위에 띄우므로 시트가 아니라 강좌 넣기 창과 같은 창으로 연다
    const back = doc.createElement('div');
    back.className = 'ask-backdrop';
    back.id = 'cd-dlg';
    back.innerHTML = `<div class="ask-box crs-box cd-sheet" role="dialog" aria-modal="true" aria-labelledby="cd-title"><h2 id="cd-title">날짜 자동으로 나누기</h2>${body}</div>`;
    doc.body.appendChild(back);
    const box = back.firstElementChild, before = doc.activeElement;
    const p = new Promise((done) => {
      const close = (v) => { back.remove(); if (before && doc.contains(before)) before.focus({ preventScroll: true }); done(v); };
      back.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); close(undefined); } });
      box.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const d = b.dataset;
        if ('cdMode' in d) o.mode = d.cdMode;
        else if ('cdWd' in d) { const v = +d.cdWd; o.wds = o.wds.includes(v) ? o.wds.filter((x) => x !== v) : o.wds.concat(v).sort(); }
        else if ('cdStart' in d) o.start = d.cdStart;
        else if ('cdGap' in d) o.gap = +d.cdGap;
        else if ('cdClear' in d) { close('clear'); return; }
        else if ('cdCancel' in d) { close(undefined); return; }
        else if ('cdOk' in d) { close('ok'); return; }
        else return;
        const attr = [...b.attributes].find((x) => x.name.startsWith('data-cd-'));
        draw(box);
        const again = box.querySelector(`[${attr.name}="${attr.value}"]`);
        if (again) again.focus({ preventScroll: true });
      });
    });
    if (root.UI) root.UI.enhanceInputs(box);
    // 값이 그대로면 다시 그리지 않는다: 칸을 벗어나며 칩을 누를 때(change) 칩이 바뀌어 누르기가 사라지지 않게
    const read = () => {
      const end = box.querySelector('#cd-end').value || '', per = Math.min(LecPlan.PER_MAX, Math.max(0, Math.round(+box.querySelector('#cd-per').value || 0)));
      if (end === o.end && per === o.per) return;
      o.end = end; o.per = per;
      draw(box);
    };
    box.addEventListener('input', read);
    box.addEventListener('change', read);
    draw(box);
    box.querySelector('[data-cd-mode].active').focus({ preventScroll: true });
    p.then((v) => {
      if (v === 'ok') applyDates(id, o);
      else if (v === 'clear') {
        const snap = LecPlan.snapshot(st(), id);
        let k = 0;
        store.update((s) => { k = LecPlan.clear(s, id); });
        toast(`날짜 계획을 지웠어요 (플래너 할 일 ${k}개)`, { action: '되돌리기', onAction: () => { store.update((s) => LecPlan.restore(s, id, snap)); toast('되돌렸어요'); } });
      }
    });
  }

  // 범위 탭(목록·보드)의 진도표 누르기. board.js가 먼저 부른다. 처리했으면 true
  function onBoardClick(e) {
    const cell = e.target.closest('[data-crs-cell]');
    if (cell) {
      const id = cell.dataset.crsCell;
      const n = st().topics.find((x) => x.id === id);
      if (!n) return true;
      const was = Scope.leafPct(n) >= 100;
      const got = updateDone((s) => Scope.setDone(s.topics, id, !was, Date.now()));
      if (!was) cheer(id, got);
      return true;
    }
    const dt = e.target.closest('[data-crs-dates]');
    if (dt) {
      const n = st().topics.find((x) => x.id === dt.dataset.id);
      if (n && dt.dataset.crsDates === 'again') applyDates(n.id, replanOpts(n), true);
      else if (n) openDates(n.id);
      return true;
    }
    const op = e.target.closest('[data-crs-open]');
    if (op) {
      const id = op.dataset.crsOpen;
      if (opened.has(id)) opened.delete(id); else opened.add(id);
      if (root.Board) root.Board.render();
      return true;
    }
    const pl = e.target.closest('[data-crs-focus]');
    if (pl) { focusLecture(pl.dataset.crsFocus); return true; }
    return false;
  }
  function focusLecture(id) {
    const s = st();
    const byId = new Map(s.topics.map((x) => [x.id, x]));
    const n = byId.get(id);
    if (!n) return;
    let card = n;
    while (card.parentId && byId.get(card.parentId)) card = byId.get(card.parentId);
    A.focusOn({ label: Scope.labelOf(s.topics, id, byId), subjectName: card.title, topicId: id });
  }
  // 칸을 체크한 뒤 한마디: 강 하나를 다 끝냈으면 폰 전진, 강좌를 다 끝냈으면 승급
  function cheer(cellId, got) {
    const s = st();
    const c = Scope.courseOf(s.topics, cellId);
    if (!c) return;
    const lecNode = s.topics.find((x) => x.id === (s.topics.find((y) => y.id === cellId) || {}).parentId);
    const g = Scope.courseGrid(s.topics, c.id);
    const ep = Scope.examProgress(s.topics, c.examId);
    let msg = '';
    if (ep.total && ep.done === ep.total) msg = root.Promo && root.Promo.active() ? '' : `프로모션! 목표를 모두 끝냈어요 ♛`;
    else if (g && g.doneLec === g.total) msg = `'${c.title}' 다 했어요! 승급 ♛`;
    else if (lecNode && lecNode !== c && Scope.progress(s.topics, lecNode.id).state === 'all') msg = `${lecNode.title} 끝! 폰이 한 칸 전진 ♟ · ${g.doneLec}/${g.total}강`;
    if (got && got.added) msg = (msg ? msg + ' · ' : '') + `공부 시간 +${fm(got.added)}`;
    if (msg) toast(msg);
  }

  /* ---------- 강좌 넣기·고치기 창 ---------- */
  let dlg = null, form = null;
  let ctx = null; // { examId, editId, subject, steps:[], due:'end'|'pick', pick:'' }
  function build() {
    if (dlg) return;
    dlg = doc.createElement('div');
    dlg.className = 'ask-backdrop';
    dlg.id = 'crs-dlg';
    dlg.hidden = true;
    dlg.innerHTML = `<form class="ask-box crs-box" id="crs-form" role="dialog" aria-modal="true" aria-labelledby="crs-title" novalidate>
      <h2 id="crs-title">인강 강좌 넣기</h2>
      <label class="field">강좌 이름<input id="crs-name" maxlength="80" autocomplete="off" placeholder="예: 수1 개념 완성"></label>
      <div class="crs-two">
        <label class="field crs-n">강 수<span class="crs-num"><input id="crs-n" type="number" inputmode="numeric" min="1" max="${Scope.COURSE_MAX}" placeholder="42"> 강</span></label>
        <label class="field crs-start">이미 들은 강<span class="crs-num"><input id="crs-start" type="number" inputmode="numeric" min="0" max="${Scope.COURSE_MAX}" placeholder="0"> 강까지</span></label>
      </div>
      <div class="field"><span>과목</span><div class="lock-chips crs-chips" id="crs-subj"></div>
        <input id="crs-subj-other" class="crs-other" maxlength="40" autocomplete="off" placeholder="다른 과목 이름" hidden></div>
      <div class="field"><span>한 강마다 할 일 <small>여러 개 고르기</small></span><div class="lock-chips crs-chips" id="crs-steps"></div>
        <span class="crs-addstep" id="crs-addstep" hidden><input id="crs-step-in" maxlength="20" autocomplete="off" placeholder="예: 오답 정리"><button type="button" class="btn sm" id="crs-step-ok">넣기</button></span></div>
      <div class="field"><span>언제까지</span><div class="lock-chips crs-chips" id="crs-due"></div>
        <input type="date" id="crs-date" hidden></div>
      <details class="crs-opt" id="crs-opt"><summary>한 강 길이·배속 (안 적어도 돼요)</summary>
        <div class="crs-two">
          <label class="field">한 강 길이<span class="crs-num"><input id="crs-min" type="number" inputmode="numeric" min="1" max="600" placeholder="50"> 분</span></label>
          <label class="field">배속<select id="crs-speed"><option value="1">1배</option><option value="1.2">1.2배</option><option value="1.4">1.4배</option><option value="1.5">1.5배</option><option value="1.6">1.6배</option><option value="1.8">1.8배</option><option value="2">2배</option></select></label>
        </div>
      </details>
      <p class="crs-preview" id="crs-preview" aria-live="polite"></p>
      <p class="gr-err" id="crs-err" role="alert" hidden></p>
      <div class="ask-actions"><button class="btn" type="button" id="crs-cancel">취소</button><button class="btn primary" type="submit" id="crs-ok">넣기</button></div>
    </form>`;
    doc.body.appendChild(dlg);
    form = $('#crs-form');
    $('#crs-cancel').addEventListener('click', close);
    dlg.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } });
    form.addEventListener('input', (e) => { if (e.target.id === 'crs-step-in') return; err(''); preview(); });
    form.addEventListener('change', preview);
    form.addEventListener('click', (e) => {
      const sb = e.target.closest('[data-crs-subj]');
      if (sb) {
        ctx.subject = sb.dataset.crsSubj;
        const other = ctx.subject === '__other';
        $('#crs-subj-other').hidden = !other;
        if (other) $('#crs-subj-other').focus();
        drawChips();
        return;
      }
      const stp = e.target.closest('[data-crs-step]');
      if (stp) {
        const t = stp.dataset.crsStep;
        if (t === '__add') { $('#crs-addstep').hidden = false; $('#crs-step-in').focus(); return; }
        const i = ctx.steps.indexOf(t);
        if (i >= 0) ctx.steps.splice(i, 1);
        else if (ctx.steps.length < Scope.STEP_MAX) ctx.steps.push(t);
        drawChips();
        return;
      }
      const du = e.target.closest('[data-crs-due]');
      if (du) {
        ctx.due = du.dataset.crsDue;
        $('#crs-date').hidden = ctx.due !== 'pick';
        if (ctx.due === 'pick') {
          const d = $('#crs-date');
          if (!d.value) d.value = ctx.pick || addDays(todayKey(), 30);
          const btn = d.nextElementSibling && d.nextElementSibling.classList.contains('sel-btn') ? d.nextElementSibling : null;
          if (btn) btn.click(); else try { d.showPicker && d.showPicker(); } catch (x) { /* 무시 */ }
        }
        drawChips();
        return;
      }
      if (e.target.closest('#crs-step-ok')) addStep();
    });
    $('#crs-step-in').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addStep(); } });
    form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  }
  function addStep() {
    const inp = $('#crs-step-in');
    const t = inp.value.trim().slice(0, 20);
    if (!t) { $('#crs-addstep').hidden = true; return; }
    if (!ctx.extra.includes(t) && !Scope.COURSE_STEPS.includes(t)) ctx.extra.push(t);
    if (!ctx.steps.includes(t) && ctx.steps.length < Scope.STEP_MAX) ctx.steps.push(t);
    inp.value = '';
    $('#crs-addstep').hidden = true;
    drawChips();
  }
  function addDays(k, n) {
    const d = new Date(k + 'T12:00');
    d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function drawChips() {
    const subs = subjectNames(ctx.examId);
    if (ctx.subject && ctx.subject !== '__other' && !subs.includes(ctx.subject)) subs.unshift(ctx.subject);
    $('#crs-subj').innerHTML = subs.map((n) => `<button type="button" class="chip${ctx.subject === n ? ' active' : ''}" data-crs-subj="${esc(n)}" aria-pressed="${ctx.subject === n}">${esc(n)}</button>`).join('') +
      `<button type="button" class="chip${ctx.subject === '__other' ? ' active' : ''}" data-crs-subj="__other">＋ 다른 과목</button>`;
    const all = Scope.COURSE_STEPS.concat(ctx.extra).concat(ctx.steps.filter((t) => !Scope.COURSE_STEPS.includes(t) && !ctx.extra.includes(t)));
    // 고른 순서 = 표의 칸 순서. 칩에 번호를 붙여 보여 준다
    $('#crs-steps').innerHTML = all.map((t) => { const i = ctx.steps.indexOf(t); return `<button type="button" class="chip crs-step${i >= 0 ? ' active' : ''}" data-crs-step="${esc(t)}" aria-pressed="${i >= 0}">${i >= 0 ? `<i>${i + 1}</i>` : ''}${esc(t)}</button>`; }).join('') +
      (all.length < 12 ? '<button type="button" class="chip crs-step-add" data-crs-step="__add">＋ 직접</button>' : '');
    const ex = examOf(ctx.examId);
    const endLabel = ex && ex.vac ? '방학 끝까지' : ex ? '시험 전까지' : '';
    $('#crs-due').innerHTML = (ex && isKey(ex.date) ? `<button type="button" class="chip${ctx.due === 'end' ? ' active' : ''}" data-crs-due="end">${endLabel} <small>${md(ex.date)}</small></button>` : '') +
      `<button type="button" class="chip${ctx.due === 'pick' ? ' active' : ''}" data-crs-due="pick">${ctx.due === 'pick' && isKey($('#crs-date').value) ? md($('#crs-date').value) + '까지' : '날짜 고르기'}</button>`;
    preview();
  }
  function vals() {
    const ex = examOf(ctx.examId);
    const n = Math.round(+$('#crs-n').value || 0);
    const start = Math.round(+$('#crs-start').value || 0);
    const due = ctx.due === 'pick' ? ($('#crs-date').value || '') : '';
    const subject = ctx.subject === '__other' ? $('#crs-subj-other').value.trim() : ctx.subject;
    return { ex, title: $('#crs-name').value.trim(), n, start, due, dueEnd: due || (ex && ex.date) || '', subject, steps: ctx.steps.slice(), min: +$('#crs-min').value || 0, speed: +$('#crs-speed').value || 1 };
  }
  function preview() {
    if (!ctx) return;
    const v = vals();
    const el = $('#crs-preview');
    if (!(v.n > 0) || !v.steps.length) { el.textContent = '강 수와 한 강마다 할 일을 고르면, 하루에 몇 강씩 하면 되는지 알려 드려요.'; return; }
    let done = 0;
    if (ctx.editId) { const g = Scope.courseGrid(st().topics, ctx.editId); done = g ? Math.min(g.doneLec, v.n) : 0; }
    else done = Math.min(v.n, Math.max(0, v.start));
    const left = v.n - done;
    if (!left) { el.textContent = `${v.n}강을 모두 들은 것으로 넣어요.`; return; }
    if (!isKey(v.dueEnd)) { el.textContent = `${left}강 × ${v.steps.length}칸 = ${left * v.steps.length}칸이에요.`; return; }
    const days = Scope.daysUntil(v.dueEnd, Date.now());
    if (days < 0) { el.textContent = '마감 날짜가 지났어요. 날짜를 다시 골라 주세요.'; return; }
    const per = Math.ceil(left / (days + 1));
    const words = dueWords(v.dueEnd, v.ex, ctx.due === 'pick');
    const time = v.min > 0 ? ` · 강의만 하루 약 ${fm(Math.round((per * v.min) / (v.speed || 1)))}` : '';
    el.innerHTML = `하루 <b>${per}강씩</b>(${per * v.steps.length}칸)이면 ${esc(words)} 끝나요${esc(time)}`;
  }
  function err(m) { const e = $('#crs-err'); e.textContent = m || ''; e.hidden = !m; }
  let ret = null;
  function show() {
    ret = doc.activeElement;
    dlg.hidden = false;
    if (root.UI) { root.UI.enhanceAll(dlg); root.UI.enhanceInputs(dlg); }
    setTimeout(() => { try { $('#crs-name').focus(); } catch (e) { /* 무시 */ } }, 30);
  }
  function close() {
    if (!dlg) return;
    dlg.hidden = true;
    ctx = null;
    if (ret && doc.contains(ret)) { try { ret.focus({ preventScroll: true }); } catch (e) { /* 무시 */ } }
    ret = null;
  }
  // 강좌 넣기. o: { examId, subject } (subject: 과목 카드 이름, 그 과목 카드의 메뉴에서 열면)
  function openAdd(o) {
    o = o || {};
    const examId = o.examId || st().activeExamId || (st().exams[0] && st().exams[0].id);
    if (!examId) { toast('먼저 시험이나 방학 목표를 만들어 주세요'); return; }
    build();
    const subs = subjectNames(examId);
    ctx = { examId, editId: null, subject: o.subject || '', steps: Scope.COURSE_STEPS.slice(), extra: [], due: 'end' };
    if (!ctx.subject && subs.length && st().topics.some((c) => c.examId === examId && !c.parentId && c.kind !== 'note')) ctx.subject = subs[0];
    $('#crs-title').textContent = '인강 강좌 넣기';
    $('#crs-ok').textContent = '넣기';
    $('#crs-name').value = '';
    $('#crs-n').value = '';
    $('#crs-start').value = '';
    $('#crs-start').closest('label').hidden = false;
    $('#crs-subj').closest('.field').hidden = false;
    $('#crs-subj-other').value = '';
    $('#crs-subj-other').hidden = true;
    $('#crs-date').value = '';
    $('#crs-date').hidden = true;
    $('#crs-min').value = '';
    $('#crs-speed').value = '1';
    $('#crs-opt').open = false;
    $('#crs-addstep').hidden = true;
    if (!examOf(examId) || !isKey(examOf(examId).date)) ctx.due = 'pick';
    err('');
    drawChips();
    show();
  }
  function openEdit(id) {
    const c = st().topics.find((x) => x.id === id);
    if (!Scope.isCourse(c)) return;
    build();
    const m = c.course;
    const steps = Scope.cleanSteps(m.steps);
    ctx = { examId: c.examId, editId: id, subject: '', steps: steps.slice(), extra: steps.filter((t) => !Scope.COURSE_STEPS.includes(t)), due: isKey(m.due) ? 'pick' : 'end' };
    $('#crs-title').textContent = '강좌 고치기';
    $('#crs-ok').textContent = '저장';
    $('#crs-name').value = c.title;
    $('#crs-n').value = Scope.courseGrid(st().topics, id).total;
    $('#crs-start').closest('label').hidden = true;
    $('#crs-subj').closest('.field').hidden = true;
    $('#crs-date').value = isKey(m.due) ? m.due : '';
    $('#crs-date').hidden = ctx.due !== 'pick';
    $('#crs-min').value = m.min || '';
    $('#crs-speed').value = String(m.speed || 1);
    $('#crs-opt').open = !!(m.min || m.speed);
    $('#crs-addstep').hidden = true;
    if (!examOf(c.examId) || !isKey(examOf(c.examId).date)) ctx.due = 'pick';
    err('');
    drawChips();
    show();
  }
  async function submit() {
    const v = vals();
    if (!v.title) { err('강좌 이름을 적어 주세요.'); $('#crs-name').focus(); return; }
    if (!(v.n >= 1)) { err('강 수를 적어 주세요.'); $('#crs-n').focus(); return; }
    if (v.n > Scope.COURSE_MAX) { err(`강 수는 ${Scope.COURSE_MAX}강까지 넣을 수 있어요.`); return; }
    if (!v.steps.length) { err('한 강마다 할 일을 하나 이상 골라 주세요.'); return; }
    if (ctx.due === 'pick' && !isKey(v.due)) { err('언제까지 할지 날짜를 골라 주세요.'); return; }
    if (!ctx.editId && !v.subject) { err('과목을 골라 주세요.'); return; }
    if (ctx.editId) {
      const id = ctx.editId;
      const g = Scope.courseGrid(st().topics, id);
      const c = g.course, oldTitle = c.title;
      const lost = g.rows.slice(v.n).some((r) => r.done) || g.rows.slice(0, v.n).some((r) => r.cells.some((x) => x.done && !v.steps.includes(x.step)));
      if (lost && !(await A.ask('줄인 강이나 뺀 칸에 체크한 것이 있어요. 그 체크는 지워져요. 그래도 저장할까요?\n(되돌리기로 되살릴 수 있어요)', { ok: '저장', cancel: '다시 볼게요' }))) return;
      store.update((s) => {
        const r = Scope.editCourse(s.topics, id, { title: v.title, n: v.n, steps: v.steps, due: ctx.due === 'pick' ? v.due : null, min: v.min || null, speed: v.speed }, uid);
        s.topics = r.nodes;
        if (root.LecPlan) LecPlan.rename(s, id, oldTitle);
      }, { undoable: true });
      close();
      toast(`'${c.title === v.title ? c.title : v.title}' 강좌를 고쳤어요`);
      return;
    }
    const examId = ctx.examId;
    let made = null;
    store.update((s) => {
      const card = ensureCard(s, examId, v.subject);
      made = Scope.addCourse(s.topics, examId, card.id, { title: v.title, n: v.n, steps: v.steps, due: ctx.due === 'pick' ? v.due : null, min: v.min, speed: v.speed, start: v.start + 1 }, uid);
      if (card.collapsed) card.collapsed = false;
      s.activeExamId = examId;
    }, { undoable: true });
    close();
    toast(`'${v.title}' ${v.n}강 진도표를 만들었어요`, { action: canPlan(made.id) ? '날짜 나누기' : '범위에서 보기', onAction: () => { if (canPlan(made.id)) openDates(made.id); else reveal(made.id); } });
    if (A.view === 'board') reveal(made.id);
  }
  // 범위 탭에서 그 강좌가 보이게
  function reveal(id) {
    if (A.view !== 'board') A.go('board');
    requestAnimationFrame(() => {
      const el = doc.querySelector(`#board-cards .crs[data-id="${CSS.escape(id)}"]`);
      if (el && root.Board && root.Board.mode === 'list') el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  }

  /* ---------- 공부가 끝났을 때: '14강, 무엇을 했어요?' ---------- */
  // id: 강좌·강·단계 칸 어느 것이든. opts.after: 타이머·스톱워치가 끝나서 묻는 것 (안내 글이 다르다)
  // 반환 Promise (닫히면 끝남). 고른 칸을 체크한다
  let asking = false;
  function ask(id, opts) {
    opts = opts || {};
    const s0 = st();
    const course = Scope.courseOf(s0.topics, id);
    if (!course || asking || !root.UI) return Promise.resolve(false);
    const g0 = Scope.courseGrid(s0.topics, course.id);
    if (!g0 || !g0.rows.length) return Promise.resolve(false);
    const n = s0.topics.find((x) => x.id === id);
    // 어느 강인지: 강 → 그 강, 단계 칸 → 그 칸의 강, 강좌 → 지금 강(다 했으면 마지막 강)
    let at = g0.rows.findIndex((r) => r.node.id === id || r.cells.some((c) => c.id === id));
    if (at < 0) at = g0.cur >= 0 ? g0.cur : g0.rows.length - 1;
    // 다 끝낸 강에서 시작했으면 다음 강으로 (예: 14강을 다 했는데 14강으로 타이머를 켬)
    if (opts.after && g0.rows[at].all && g0.cur >= 0) at = g0.cur;
    const picks = new Map(); // 강 줄 번호 → 고른 단계 Set (지금 체크 상태에서 시작)
    const rows = [at];
    const init = (i) => { if (!picks.has(i)) { const r = g0.rows[i]; const set = new Set(r.cells.filter((c) => c.done).map((c) => c.step)); if (i !== at && !set.size && r.cells[0]) set.add(r.cells[0].step); picks.set(i, set); } };
    init(at);
    // 처음 열 때 아직 아무것도 안 했으면 첫 칸(강 듣기)을 골라 둔다 (가장 흔한 경우)
    if (!picks.get(at).size && g0.rows[at].cells[0] && opts.after) picks.get(at).add(g0.rows[at].cells[0].step);
    const blockHtml = (i) => {
      const r = g0.rows[i];
      const set = picks.get(i);
      return `<div class="crs-ask-row" data-row="${i}"><div class="crs-ask-lec"><b>${esc(r.node.title)}</b>${i === rows[0] ? `<span class="crs-ask-nav"><button type="button" class="icon-btn" data-ca-nav="-1" aria-label="앞 강"${rows.length > 1 || i <= 0 ? ' disabled' : ''}>‹</button><button type="button" class="icon-btn" data-ca-nav="1" aria-label="다음 강"${rows.length > 1 || i >= g0.rows.length - 1 ? ' disabled' : ''}>›</button></span>` : `<button type="button" class="btn link sm" data-ca-drop="${i}">빼기</button>`}</div>` +
        `<div class="lock-chips crs-ask-chips">${r.cells.map((c) => `<button type="button" class="chip${set.has(c.step) ? ' active' : ''}" data-ca-step="${i}" data-step="${esc(c.step)}" aria-pressed="${set.has(c.step)}">${set.has(c.step) ? '✓ ' : ''}${esc(c.step)}</button>`).join('')}</div></div>`;
    };
    const bodyHtml = () => {
      const last = rows[rows.length - 1];
      const more = last < g0.rows.length - 1 && rows.length < 5;
      return `<p class="muted small crs-ask-note">${opts.after ? '방금 공부한 것을 고르면 진도표에 체크해요. 여러 개 골라도 돼요.' : '한 것을 고르면 진도표에 체크해요. 여러 개 골라도 돼요.'}</p>` +
        rows.map(blockHtml).join('') +
        (more ? `<button type="button" class="chip crs-ask-plus" data-ca-plus>＋1강 (${esc(g0.rows[last + 1].node.title)}도 했어요)</button>` : '') +
        `<div class="ask-actions crs-ask-actions"><button type="button" class="btn" data-ca-skip>${opts.after ? '건너뛰기' : '닫기'}</button><button type="button" class="btn primary" data-ca-ok>체크하기</button></div>`;
    };
    const title = () => `${course.title} ${g0.rows[rows[0]].node.title}, 무엇을 했어요?`;
    asking = true;
    const p = root.UI.openSheet({
      title: title(), body: bodyHtml(), cls: 'crs-ask', focusSel: '[data-ca-ok]',
      onClick: (e, done) => {
        const box = e.target.closest('.ui-sheet');
        const redraw = () => {
          box.querySelector('.ui-sheet-body').innerHTML = bodyHtml();
          const h = box.querySelector('.ui-sheet-head b');
          if (h) h.textContent = title();
          box.setAttribute('aria-label', title());
        };
        const chip = e.target.closest('[data-ca-step]');
        if (chip) {
          const set = picks.get(+chip.dataset.caStep);
          const t = chip.dataset.step;
          if (set.has(t)) set.delete(t); else set.add(t);
          redraw();
          return;
        }
        const nav = e.target.closest('[data-ca-nav]');
        if (nav && !nav.disabled) {
          const i = Math.max(0, Math.min(g0.rows.length - 1, rows[0] + +nav.dataset.caNav));
          rows[0] = i;
          init(i);
          redraw();
          return;
        }
        if (e.target.closest('[data-ca-plus]')) {
          const i = rows[rows.length - 1] + 1;
          if (i < g0.rows.length) {
            rows.push(i);
            if (!picks.has(i)) picks.set(i, new Set(g0.rows[i].cells.filter((c) => c.done).map((c) => c.step)));
            if (!picks.get(i).size && g0.rows[i].cells[0]) picks.get(i).add(g0.rows[i].cells[0].step);
          }
          redraw();
          return;
        }
        const drop = e.target.closest('[data-ca-drop]');
        if (drop) { const i = +drop.dataset.caDrop; const k = rows.indexOf(i); if (k > 0) rows.splice(k); redraw(); return; }
        if (e.target.closest('[data-ca-skip]')) { done(false); return; }
        if (e.target.closest('[data-ca-ok]')) done(true);
      },
    });
    return p.then((ok) => {
      asking = false;
      if (!ok) return false;
      apply(course.id, rows.map((i) => ({ id: g0.rows[i].node.id, steps: [...picks.get(i)] })));
      return true;
    });
  }
  // 고른 대로 체크하고(고르지 않은 칸은 풀고), 무엇이 바뀌었는지 알려 준다
  function apply(courseId, list) {
    let on = 0, off = 0;
    const got = updateDone((s) => {
      list.forEach((x) => {
        const want = new Set(x.steps);
        s.topics.forEach((c) => {
          if (c.parentId !== x.id || c.kind === 'note') return;
          const was = Scope.leafPct(c) >= 100;
          if (want.has(c.title) && !was) { c.done = true; c.pct = 100; c.doneAt = Date.now(); on++; }
          else if (!want.has(c.title) && was) { c.done = false; c.pct = 0; c.doneAt = null; off++; }
        });
      });
    });
    const s = st();
    const c = s.topics.find((x) => x.id === courseId);
    const g = Scope.courseGrid(s.topics, courseId);
    if (!g || (!on && !off)) { toast('바뀐 것이 없어요'); return; }
    const ep = Scope.examProgress(s.topics, c.examId);
    const names = list.map((x) => (s.topics.find((y) => y.id === x.id) || {}).title).filter(Boolean);
    let msg;
    if (ep.total && ep.done === ep.total) msg = root.Promo && root.Promo.active() ? `${names.join('·')} 체크했어요` : '프로모션! 목표를 모두 끝냈어요 ♛';
    else if (g.doneLec === g.total) msg = `'${c.title}' 다 했어요! 승급 ♛`;
    else {
      const full = list.filter((x) => Scope.progress(s.topics, x.id).state === 'all').map((x) => (s.topics.find((y) => y.id === x.id) || {}).title);
      msg = full.length ? `${full.join('·')} 끝! 폰이 전진 ♟ · ${g.doneLec}/${g.total}강` : `${names.join('·')} ${on}칸 체크했어요 · 진도 ${g.pct}%`;
    }
    if (got && got.added) msg += ` · 공부 시간 +${fm(got.added)}`;
    toast(msg, { action: '되돌리기', onAction: undoLast });
  }

  // 되돌리기 (범위 탭의 되돌리기와 같다: 공부 시간·이은 할 일도 맞춘다)
  function undoLast() {
    const before = Stats.doneTopicIds(st()), links = root.Plan ? Plan.linkState(st()) : null;
    if (!store.undo()) return;
    store.update((s) => { Stats.syncTopicCredits(s, before, Date.now(), uid); if (links) Plan.syncLinked(s, links, Date.now()); });
    toast('되돌렸어요');
  }

  /* ---------- 방학 목표 만들기 (줄글 창 대신 고르기) ---------- */
  const KINDS = {
    course: { label: '인강 강좌', hint: '강 수만 적으면 강마다 듣기·복습·교재 칸이 생겨요' },
    book: { label: '교재·개념서', hint: '책 이름과 단원 수 → 단원마다 체크', unit: '단원', ph: '예: 쎈 수학1', count: '단원 수', def: 10 },
    rounds: { label: '기출 n회독', hint: '몇 번 돌릴지 → 회독마다 체크', unit: '회독', ph: '예: 수학 기출', count: '회독 수', def: 3 },
    words: { label: '단어 n개', hint: '단어 수 → 100개씩 나눠 체크', unit: '개', ph: '예: 수능 영단어', count: '단어 수', def: 1000 },
    free: { label: '직접 쓰기', hint: '목표를 한 줄씩 적어요 (작은 단계도 넣을 수 있어요)' },
  };
  // 방학 목표 시험(없으면 만든다) id
  function vacExamId() {
    const vac = root.Winter && Winter.vacOf(st().settings);
    let ex = st().exams.find((e) => e && e.vac);
    if (ex) return ex.id;
    if (!vac) return null;
    const id = uid();
    store.update((s) => { s.exams.push({ id, name: '겨울방학 목표', date: vac.end, vac: true, createdAt: Date.now() }); s.activeExamId = id; }, { undoable: true });
    return id;
  }
  // 고르기 창. examId를 안 주면 방학 목표
  // kind를 주면 고르기를 건너뛴다 (범위 탭 빈 화면의 종류 단추)
  async function openGoals(examId, kind) {
    examId = examId || vacExamId();
    if (!examId) { if (root.Season) root.Season.openVac(); return; }
    if (st().activeExamId !== examId) store.update((s) => { s.activeExamId = examId; });
    const ex = examOf(examId);
    const pick = kind && KINDS[kind] ? kind : await A.choose(ex && ex.vac ? '어떤 목표를 넣을까요?' : '무엇을 넣을까요?', Object.keys(KINDS).map((k) => ({ value: k, label: KINDS[k].label, hint: KINDS[k].hint })), { cls: 'goal-sheet' });
    if (!pick) return;
    if (pick === 'course') return openAdd({ examId });
    if (pick === 'free') {
      if (A.view !== 'board') A.go('board');
      if (root.Board && root.Board.mode !== 'list') root.Board.setMode('list');
      requestAnimationFrame(() => {
        const inp = doc.querySelector('#subj-picker input');
        if (inp) { inp.closest('#subj-picker').scrollIntoView({ block: 'center' }); inp.focus({ preventScroll: true }); }
      });
      return;
    }
    openCount(pick, examId);
  }
  // 교재·회독·단어: 이름 + 과목 + 수 → 그 수만큼 칸
  function openCount(kind, examId) {
    const K = KINDS[kind];
    const ex = examOf(examId);
    const subs = subjectNames(examId);
    let subject = subs[0] || '';
    const body = () => `<label class="field">이름<input id="gc-name" maxlength="80" autocomplete="off" placeholder="${esc(K.ph)}"></label>
      <div class="field"><span>과목</span><div class="lock-chips crs-chips" id="gc-subj">${subs.map((n) => `<button type="button" class="chip${n === subject ? ' active' : ''}" data-gc-subj="${esc(n)}">${esc(n)}</button>`).join('')}<button type="button" class="chip${subject === '__other' ? ' active' : ''}" data-gc-subj="__other">＋ 다른 과목</button></div>
        <input id="gc-other" class="crs-other" maxlength="40" autocomplete="off" placeholder="다른 과목 이름"${subject === '__other' ? '' : ' hidden'}></div>
      <label class="field">${esc(K.count)}<span class="crs-num"><input id="gc-n" type="number" inputmode="numeric" min="1" max="${kind === 'words' ? 20000 : kind === 'rounds' ? 10 : 100}" value="${K.def}"> ${K.unit}</span></label>
      ${kind === 'words' ? '<label class="field">한 칸에<select id="gc-chunk"><option value="50">50개씩</option><option value="100" selected>100개씩</option><option value="200">200개씩</option></select></label>' : ''}
      <p class="crs-preview" id="gc-preview"></p>
      <p class="gr-err" id="gc-err" role="alert" hidden></p>
      <div class="ask-actions"><button type="button" class="btn" data-gc-cancel>취소</button><button type="button" class="btn primary" data-gc-ok>넣기</button></div>`;
    const read = (box) => {
      const n = Math.round(+box.querySelector('#gc-n').value || 0);
      const chunk = kind === 'words' ? +box.querySelector('#gc-chunk').value || 100 : 1;
      const name = box.querySelector('#gc-name').value.trim();
      const subj = subject === '__other' ? box.querySelector('#gc-other').value.trim() : subject;
      const items = [];
      if (kind === 'words') for (let a = 1; a <= n && items.length < 200; a += chunk) items.push(`${a}~${Math.min(n, a + chunk - 1)}`);
      else for (let i = 1; i <= Math.min(n, 100); i++) items.push(i + K.unit);
      return { n, name, subj, items };
    };
    const prev = (box) => {
      const v = read(box);
      const el = box.querySelector('#gc-preview');
      if (!v.items.length) { el.textContent = ''; return; }
      const days = ex && isKey(ex.date) ? Scope.daysUntil(ex.date, Date.now()) : null;
      const per = days != null && days >= 0 ? Math.ceil(v.items.length / (days + 1)) : null;
      const unitWord = kind === 'words' ? '칸' : K.unit;
      el.innerHTML = `${esc(v.items.slice(0, 3).join(', '))}${v.items.length > 3 ? ' …' : ''} · <b>${v.items.length}칸</b>` +
        (per && kind !== 'rounds' ? ` · 하루 ${per}${unitWord}씩이면 ${esc(dueWords(ex.date, ex))} 끝나요` : '');
    };
    const p = root.UI.openSheet({
      title: `${K.label} 넣기`, body: body(), cls: 'crs-ask gc-sheet', focusSel: '#gc-name',
      onClick: (e, done) => {
        const box = e.target.closest('.ui-sheet');
        const sb = e.target.closest('[data-gc-subj]');
        if (sb) {
          subject = sb.dataset.gcSubj;
          box.querySelectorAll('[data-gc-subj]').forEach((b) => b.classList.toggle('active', b === sb));
          const o = box.querySelector('#gc-other');
          o.hidden = subject !== '__other';
          if (!o.hidden) o.focus();
          return;
        }
        if (e.target.closest('[data-gc-cancel]')) { done(undefined); return; }
        if (e.target.closest('[data-gc-ok]')) {
          const v = read(box);
          const er = box.querySelector('#gc-err');
          const fail = !v.name ? '이름을 적어 주세요.' : !v.subj ? '과목을 골라 주세요.' : !v.items.length ? `${K.count}를 적어 주세요.` : '';
          if (fail) { er.textContent = fail; er.hidden = false; return; }
          done(v);
        }
      },
    });
    requestAnimationFrame(() => {
      const box = doc.querySelector('.ui-sheet.gc-sheet');
      if (!box) return;
      if (root.UI.enhanceAll) root.UI.enhanceAll(box);
      box.addEventListener('input', () => { const er = box.querySelector('#gc-err'); er.hidden = true; prev(box); });
      box.addEventListener('change', () => prev(box));
      prev(box);
    });
    p.then((v) => {
      if (!v) return;
      store.update((s) => {
        const card = ensureCard(s, examId, v.subj);
        const order = Scope.nextOrder(s.topics, card.id, examId);
        const item = { id: uid(), examId, parentId: card.id, kind: 'topic', title: kind === 'words' && !/\d/.test(v.name) ? `${v.name} ${v.n}개` : kind === 'rounds' && !/회독/.test(v.name) ? `${v.name} ${v.items.length}회독` : v.name, done: false, flags: {}, order, collapsed: false };
        s.topics.push(item);
        v.items.forEach((t, j) => s.topics.push({ id: uid(), examId, parentId: item.id, kind: 'topic', title: t, done: false, flags: {}, order: j, collapsed: false }));
        card.collapsed = false;
      }, { undoable: true });
      toast(`'${v.name}' ${v.items.length}칸을 넣었어요`, { action: '범위에서 보기', onAction: () => A.go('board') });
    });
  }

  root.Course = { itemHtml, onBoardClick, openAdd, openEdit, ask, openGoals, openDates, canPlan, focusLecture, get asking() { return asking; } };
})(typeof window !== 'undefined' ? window : globalThis);
