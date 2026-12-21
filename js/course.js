/* 인강 강좌 진도표·방학 목표 넣기 (5.1)
 *
 * 범위(시험·방학 목표)에 인강 강좌를 넣으면 '강 × 단계' 표가 생긴다: 줄 = 1강 … n강, 칸 = 강 듣기·복습·본교재·워크북 등.
 * 저장은 보통 범위와 같다 (js/scope.js addCourse): 과목 카드 아래 강좌 항목, 그 아래 강, 그 아래 단계 칸(잎).
 * 그래서 진행률·폰 전진·프로모션·오늘 할 범위·플래너·동기화는 그대로 쓰고, 여기서는 화면만 그린다.
 *  - Course.itemHtml: 범위 탭(목록·보드)에서 강좌 항목 대신 그리는 진도표 (js/board.js itemHtml이 부른다)
 *  - Course.openAdd / openEdit: 강좌 넣기·고치기 창
 *  - Course.ask: 타이머·스톱워치가 끝났을 때(또는 홈 '오늘 할 범위'에서 강을 체크할 때) '14강, 무엇을 했어요?'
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
    const cur = g.cur >= 0 ? g.rows[g.cur] : null;
    const open = opened.has(n.id);
    // 지금 강 둘레만 (앞 1강, 뒤 3강). 다 끝냈으면 마지막 3강
    let from = 0, to = g.rows.length;
    if (!open && g.rows.length > 6) {
      if (g.cur < 0) from = g.rows.length - 3;
      else { from = Math.max(0, g.cur - 1); to = Math.min(g.rows.length, from + 5); from = Math.max(0, to - 5); }
    }
    const shown = g.rows.slice(from, to);
    const hidden = g.rows.length - shown.length;
    const cols = g.steps.length || 1;
    const meta = [];
    if (finished) meta.push(`<b>다 했어요 ${A.chessHtml ? A.chessHtml('♛') : '♛'}</b>`);
    else if (cur) meta.push(`<b>오늘: ${esc(cur.node.title)}</b>`);
    if (!finished && pc && pc.perDay) meta.push(pc.days < 0 ? '마감이 지났어요' : `하루 ${pc.perDay}강씩`);
    if (!finished && due) meta.push(`${md(due)}까지`);
    const head = g.steps.map((t) => `<th scope="col"><span>${esc(t)}</span></th>`).join('');
    const body = shown.map((r) => `<tr class="${g.rows[g.cur] === r ? 'cur' : ''}${r.all ? ' all' : ''}"><th scope="row">${esc(r.node.title)}</th>` +
      r.cells.map((c) => `<td><button type="button" class="crs-cell${c.done ? ' on' : ''}" data-crs-cell="${esc(c.id)}" aria-pressed="${c.done}" aria-label="${esc(r.node.title)} ${esc(c.step)}${c.done ? ' 했음' : ''}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5l3.4 3.4L15.5 6.5"/></svg></button></td>`).join('') +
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
        <div class="crs-wrap"><table class="crs-grid" style="--cols:${cols}"><thead><tr><th scope="col">강</th>${head}</tr></thead><tbody>${body}</tbody></table></div>
        <div class="crs-foot">${toggle}${hidden && !open ? `<span class="crs-hid">${g.total}강 중 ${shown.length}강만 보여요</span>` : ''}
          ${!finished && cur ? `<button type="button" class="btn sm crs-play" data-crs-focus="${esc(cur.node.id)}" data-feature="timer">${A.ic('play')}${esc(cur.node.title)} 시작</button>` : ''}</div>
      </div>
    </li>`;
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
      const c = g.course;
      const lost = g.rows.slice(v.n).some((r) => r.done) || g.rows.slice(0, v.n).some((r) => r.cells.some((x) => x.done && !v.steps.includes(x.step)));
      if (lost && !(await A.ask('줄인 강이나 뺀 칸에 체크한 것이 있어요. 그 체크는 지워져요. 그래도 저장할까요?\n(되돌리기로 되살릴 수 있어요)', { ok: '저장', cancel: '다시 볼게요' }))) return;
      store.update((s) => {
        const r = Scope.editCourse(s.topics, id, { title: v.title, n: v.n, steps: v.steps, due: ctx.due === 'pick' ? v.due : null, min: v.min || null, speed: v.speed }, uid);
        s.topics = r.nodes;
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
    toast(`'${v.title}' ${v.n}강 진도표를 만들었어요`, { action: '범위에서 보기', onAction: () => reveal(made.id) });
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
        toast('과목(또는 목표 묶음)을 만들고 그 아래에 목표를 한 줄씩 적어요');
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

  root.Course = { itemHtml, onBoardClick, openAdd, openEdit, ask, openGoals, focusLecture, get asking() { return asking; } };
})(typeof window !== 'undefined' ? window : globalThis);
