/* 한 수 대국 (v5.3, #view-match): 친구와 체스를 두는데, 잰 공부 30분마다 한 수를 둘 수 있다
 * 규칙·저장·시간패는 서버(worker/src/match.js)가 정하고, 앱은 판을 그리고 잰 시간을 보낸다. 체스 규칙은 js/chess.js(서버와 같은 파일)
 * - 저장: localStorage studypromotion.match { u 계정, at, s 마지막으로 받은 상태 }, studypromotion.matchJoin 초대 링크(#chess=코드)로 받은 코드(js/app.js가 넣는다)
 * - 수를 고르면 판에 미리 놓아 보고, '이 수로 두기'를 눌러야 보낸다. 추천 수 3개는 이 기기에서 계산한다
 */
(function (root) {
  const doc = root.document, App = root.App, C = root.Chess, P = root.PlayCore, Stats = root.Stats;
  if (!doc || !App || !C || !P) return;
  const { store, $, esc, toast, ic } = App;
  const API = 'https://studypromotion-ai.mj-leo6278.workers.dev', HOME = 'https://mjleo6278-thecreater.github.io';
  const APP_URL = HOME + '/studypromotion/';
  const KEY = 'studypromotion.match', JOIN = 'studypromotion.matchJoin';
  const remote = () => location.origin === HOME;
  const user = () => (root.Cloud && root.Cloud.user) || null;
  const on = () => !root.Features || root.Features.on('match');
  const fmt = (m) => Stats.formatMinutes(Math.max(0, Math.floor(m)));
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* 저장이 막힌 환경 */ } };
  const NAME = { p: '폰', n: '나이트', b: '비숍', r: '룩', q: '퀸', k: '킹' }, ID = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
  const PER = 30;
  const BASE = 'M4.2 16.6a1 1 0 0 1 1-1h9.6a1 1 0 0 1 1 1v.8a1 1 0 0 1-1 1H5.2a1 1 0 0 1-1-1z';
  const KING = ['M9.2 1.6h1.6v1.5h1.5v1.5h-1.5v1.7H9.2V4.6H7.7V3.1h1.5z', 'M10 7c2-2.2 6.8-1.6 6.8 2 0 2.4-1.7 3.8-2.3 6h-9C4.9 12.8 3.2 11.4 3.2 9c0-3.6 4.8-4.2 6.8-2z', BASE];
  const piece = (p, cls) => `<svg class="mt-pc ${C.isW(p) ? 'w' : 'b'}${cls ? ' ' + cls : ''}" viewBox="0 0 20 20" aria-hidden="true">${(p.toLowerCase() === 'k' ? KING : root.Winter.PIECES[ID[p.toLowerCase()]].parts).map((d) => `<path d="${d}" fill-rule="evenodd"/>`).join('')}</svg>`;

  /* ---------- 상태와 서버 ---------- */
  let S = null, sUid = null, sAt = 0, busy = false, syncing = null, failed = null;
  let cur = null, sel = -1, plan = null, hints = null; // 보고 있는 대국, 고른 칸, 놓아 본 수(uci), 추천 수
  function state() {
    const u = user(), uid = u ? u.uid : (root.Cloud && root.Cloud.meta && root.Cloud.meta.uid) || null;
    if (!uid) return null;
    if (S && sUid === uid) return S;
    try { const c = JSON.parse(lsGet(KEY) || 'null'); if (c && c.u === uid && c.s && Array.isArray(c.s.games)) { S = c.s; sUid = uid; sAt = c.at || 0; return S; } } catch (e) { /* 무시 */ }
    return null;
  }
  const games = () => { const s = state(); return s ? s.games : []; };
  const running = () => games().filter((g) => !g.wait && !g.over);
  const active = () => games().some((g) => !g.over);
  const game = () => { const l = games(); return l.find((g) => g.id === cur) || l.find((g) => g.my && g.left > 0) || l.find((g) => g.my) || l.find((g) => !g.over) || l[0] || null; };
  // 기록이 바뀌었는데 아직 서버에 안 보냈어도 화면에는 바로: 이 기기에서 센 시간
  const mineMin = (g) => P.measuredSince(store.get().sessions, g.go, App.now());
  const leftOf = (g) => Math.max(0, g.left + Math.floor(mineMin(g) / PER) - Math.floor(g.m / PER));

  const fail = (code) => Object.assign(new Error(code), { code });
  const ERR = {
    offline: '인터넷 연결을 확인해 주세요', login: '로그인이 필요해요', name: '별명을 정해 주세요', badname: '별명은 한글·영어·숫자로 12자까지 쓸 수 있어요',
    code: '없는 초대 코드예요. 이미 시작했거나 지워진 대국일 수 있어요', own: '내가 만든 대국이에요. 친구에게 코드를 보내 주세요', many: '한 번에 대국 3개까지 할 수 있어요', slow: '초대 코드를 너무 많이 틀렸어요. 내일 다시 해 주세요',
    busy: '지금은 새 대국을 만들 수 없어요. 나중에 다시 해 주세요', nogame: '대국을 찾지 못했어요', over: '이미 끝난 대국이에요', turn: '아직 친구 차례예요', old: '그사이 판이 바뀌었어요. 다시 골라 주세요',
    study: '공부 30분을 채우면 한 수를 둘 수 있어요', illegal: '둘 수 없는 수예요', server: '서버가 잠시 답하지 않아요. 조금 뒤에 다시 해 주세요',
  };
  function payload() {
    const m = {}, ses = store.get().sessions, k = App.todayKey();
    running().forEach((g) => { m[g.id] = mineMin(g); });
    const td = ses.reduce((a, s) => a + (s && !s.manual && s.minutes > 0 && Stats.dayKey(s.endedAt) === k ? +s.minutes : 0), 0);
    return { m, td: [k, Math.min(1440, Math.round(td))] };
  }
  async function call(body) {
    const u = user();
    if (!u) throw fail('login');
    let tok;
    try { tok = await u.getIdToken(); } catch (e) { throw fail('offline'); }
    const ctl = root.AbortController ? new AbortController() : null, timer = setTimeout(() => { if (ctl) ctl.abort(); }, 12000);
    try {
      let res, j = null;
      try { res = await fetch(API + '/match', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign(payload(), body)), signal: ctl ? ctl.signal : undefined }); }
      catch (e) { throw fail('offline'); }
      try { j = await res.json(); } catch (e) { /* 아래에서 */ }
      if (!res.ok || !j || !j.ok) throw fail((j && j.error) || 'server');
      return j;
    } finally { clearTimeout(timer); }
  }
  function got(s) {
    const u = user(), old = u && sUid === u.uid && S ? S.games : null;
    if (!u || !Array.isArray(s.games)) return;
    S = { me: s.me, games: s.games }; sUid = u.uid; sAt = Date.now(); failed = null;
    lsSet(KEY, JSON.stringify({ u: sUid, at: sAt, s: S }));
    const g0 = game();
    if (g0 && old) { const o = old.find((x) => x.id === g0.id); if (!o || (o.mv || []).length !== (g0.mv || []).length) clearPick(); }
    if (old && on()) for (const g of s.games) {
      const o = old.find((x) => x.id === g.id);
      if (!o || g.wait) continue;
      if (o.wait) { toast(`${g.foe.n} 님이 들어와서 대국이 시작됐어요`, act(g)); break; }
      if (g.over && !o.over) { toast(overText(g), act(g)); break; }
      if (g.my && !o.my) { toast(`${g.foe.n} 님이 한 수 뒀어요. 내 차례예요`, act(g)); break; }
    }
    paint();
  }
  const act = (g) => (App.view === 'match' ? undefined : { action: '보기', onAction: () => { cur = g.id; App.go('match'); } });
  const can = () => remote() && on() && !!user() && navigator.onLine !== false;
  async function sync() {
    if (syncing) return syncing;
    if (!can() || busy) return;
    if (root.Cloud && root.Cloud.syncing) { setTimeout(sync, 3000); return; } // 계정 기록을 다 받은 뒤에 센다
    syncing = (async () => { try { got(await call({ op: 'sync' })); } catch (e) { failed = e.code || 'server'; sAt = Date.now(); paint(); } })();
    try { await syncing; } finally { syncing = null; }
  }
  // 되면 true. 못 하면 까닭을 알리고, 판이 어긋났으면 다시 받는다
  async function send(body, after) {
    if (busy) { toast('잠깐만요, 불러오는 중이에요'); return false; }
    if (!remote()) { toast('대국은 앱 주소에서 열었을 때 할 수 있어요'); return false; }
    busy = true;
    paint();
    if (syncing) await syncing; // 받는 중이면 끝난 뒤에 (늦게 온 옛 상태가 덮지 않게)
    try { const r = await call(body); if (after) after(r); got(r); return true; }
    catch (e) { toast(ERR[e.code] || ERR.server); if (['old', 'over', 'nogame', 'turn', 'study'].includes(e.code)) setTimeout(sync, 100); return false; }
    finally { busy = false; paint(); }
  }

  /* ---------- 대국 만들기·들어가기 ---------- */
  async function newGame(n) {
    const nick = n || (state() && state().me && state().me.n) || '';
    if (await send({ op: 'new', n: nick || undefined }, (r) => { cur = r.made; clearPick(); })) invite();
  }
  async function join(code, n) {
    await send({ op: 'join', code, n: n || undefined }, (r) => { cur = r.joined; clearPick(); lsSet(JOIN, null); toast('대국을 시작했어요. 첫 수는 공부 없이 둘 수 있어요'); });
  }
  async function invite() {
    const g = game();
    if (!g || !g.wait) return;
    const url = `${APP_URL}#chess=${g.code}`, text = `한 수 대국 하자! 공부 30분에 한 수씩 두는 체스야. 초대 코드 ${g.code}`;
    if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); toast('초대 글을 복사했어요. 친구에게 붙여 넣어 보내 주세요'); }
    catch (e) { toast(`초대 코드는 ${g.code}예요`); }
  }

  /* ---------- 수 고르기 ---------- */
  const clearPick = () => { sel = -1; plan = null; hints = null; };
  const ro = (sq) => sq + ('36'.includes(sq[1]) ? '으로' : '로');
  function say(g, m) { // '나이트를 f3으로'
    const k = NAME[g.b[m.f].toLowerCase()];
    if (m.cs) return '캐슬링 (킹을 안전한 곳으로)';
    const q = C.apply(g, m), end = C.over(q);
    const base = m.x ? `${k}${Stats.josa(k, '으로/로')} ${NAME[m.x.toLowerCase()]} 잡기 (${C.sqName(m.t)})` : `${k}${Stats.josa(k, '을/를')} ${ro(C.sqName(m.t))}`;
    return base + (m.p ? `, ${NAME[m.p]}${Stats.josa(NAME[m.p], '으로/로')} 승급` : '') + (end === 'mate' ? ' · 체크메이트!' : C.inCheck(q) ? ' · 체크' : '');
  }
  const free = (g) => !!g && !g.wait && !g.over && g.my && leftOf(g) > 0;
  async function tapSq(i) {
    const g = game();
    if (!g || g.over || g.wait) return;
    const st = C.parse(g.fen);
    if (!g.my) { toast(`${g.foe.n} 님 차례예요`); return; }
    if (!free(g)) { toast(`공부 ${fmt(PER - (mineMin(g) % PER))} 더 하면 한 수를 둘 수 있어요`); return; }
    const own = C.side(st.b[i]) === g.me;
    if (sel >= 0 && !own) {
      const l = C.moves(st).filter((m) => m.f === sel && m.t === i);
      if (l.length) {
        let m = l[0];
        if (l.length > 1) { // 폰이 끝 칸에 닿음: 승급
          const v = await App.choose('무엇으로 승급할까요?', ['q', 'n', 'r', 'b'].map((x) => ({ value: x, label: NAME[x], hint: x === 'q' ? '가장 센 말' : '' })));
          if (!v) return;
          m = l.find((x) => x.p === v);
        }
        plan = C.uci(m); sel = -1;
        paint();
        return;
      }
    }
    plan = null;
    sel = own && sel !== i ? i : -1;
    paint();
  }
  async function commit() {
    const g = game();
    if (!g || !plan) return;
    const mv = plan;
    if (await send({ op: 'move', g: g.id, mv, k: g.mv.length }, clearPick)) { const n = game(); if (n && n.over) toast(overText(n)); }
  }

  /* ---------- 화면 ---------- */
  const WHY = { mate: '체크메이트', time: '시간패 (이틀 동안 안 둠)', resign: '기권', stale: '스테일메이트', dead: '이길 수 있는 말이 없음', fifty: '50수 규칙', rep: '같은 자리 세 번' };
  const overText = (g) => (g.over.r === 'win' ? `${g.foe.n} 님에게 이겼어요!` : g.over.r === 'lose' ? `${g.foe.n} 님이 이겼어요` : `${g.foe.n} 님과 비겼어요`);
  const remain = (g) => { const h = Math.max(0, g.end - Date.now()) / 3600000; return h >= 1 ? `${Math.floor(h)}시간` : `${Math.max(1, Math.ceil(h * 60))}분`; };
  function boardHTML(g) {
    let st = C.parse(g.fen), mark = [];
    const last = g.mv[g.mv.length - 1];
    if (last) mark = [C.sqOf(last.slice(0, 2)), C.sqOf(last.slice(2, 4))];
    const legal = sel >= 0 ? C.moves(st).filter((m) => m.f === sel).map((m) => m.t) : [];
    let to = [];
    if (plan) { const m = C.find(st, plan); if (m) { st = C.apply(st, m); to = [m.f, m.t]; } }
    const chk = C.inCheck(st) ? C.kingAt(st.b, st.t) : -1;
    let h = '';
    for (let k = 0; k < 64; k++) {
      const i = g.me === 'w' ? k : 63 - k, p = st.b[i], f = i % 8, r = i >> 3;
      const cls = [(f + r) % 2 ? 'dk' : '', to.includes(i) ? 'to' : !plan && mark.includes(i) ? 'last' : '', i === sel ? 'sel' : '', legal.includes(i) ? (p ? 'mt-cap' : 'mt-to') : '', i === chk ? 'chk' : ''].filter(Boolean).join(' ');
      h += `<button type="button" class="${cls}" data-mt-sq="${i}" aria-label="${C.sqName(i)}${p ? ' ' + (C.isW(p) ? '백 ' : '흑 ') + NAME[p.toLowerCase()] : ''}">${p ? piece(p) : ''}${k % 8 === 0 ? `<small class="rk">${8 - r}</small>` : ''}${k >= 56 ? `<small class="fl">${'abcdefgh'[f]}</small>` : ''}</button>`;
    }
    return `<div class="mt-board" role="group" aria-label="체스판">${h}</div>`;
  }
  const who = (g, me) => {
    const c = me ? g.me : g.me === 'w' ? 'b' : 'w', turn = !g.over && (me ? g.my : !g.my);
    const td = me ? payload().td[1] : g.foe.td && g.foe.td[0] === App.todayKey() ? g.foe.td[1] : 0;
    return `<div class="mt-who">${piece(c === 'w' ? 'N' : 'n', 'av')}<div><b>${me ? '나' : esc(g.foe.n)}</b><small>오늘 잰 공부 ${fmt(td)}${me ? '' : ` · 둘 수 있는 수 ${g.foe.left}개`}</small></div>${turn ? `<em class="${me ? 'on' : ''}">${me ? '내 차례' : '생각하는 중'}</em>` : ''}</div>`;
  };
  function gameHTML(g) {
    if (g.wait) return `<div class="panel mt-wait"><h2>친구를 기다리는 중</h2><p class="mt-code" aria-label="초대 코드">${esc(g.code)}</p><p class="muted small">친구가 링크를 누르거나 코드를 넣으면 바로 시작해요. 일주일 동안 아무도 안 들어오면 사라져요.</p>
      <div class="btn-row left"><button class="btn primary" type="button" data-mt="invite">${ic('link')}초대 보내기</button><button class="btn" type="button" data-mt="cancel">대국 지우기</button></div></div>`;
    const left = leftOf(g), m = mineMin(g), st = C.parse(g.fen);
    let foot;
    if (g.over) foot = `<div class="panel mt-over ${g.over.r}"><h2>${esc(overText(g))}</h2><p class="muted">${WHY[g.over.why] || ''} · 둘이 합쳐 ${g.mv.length}수</p><button class="btn primary" type="button" data-mt="new">새 대국 만들기</button></div>`;
    else {
      const earn = `<div class="mt-earn"><div><b>둘 수 있는 수 ${left}개</b><small>${left && g.my ? '' : `다음 수까지 공부 ${fmt(PER - (m % PER))}`}</small></div><div class="bar"><div class="bar-fill" style="width:${Math.round(((m % PER) / PER) * 100)}%"></div></div></div>`;
      let act;
      if (!g.my) act = `<p class="mt-line muted">${esc(g.foe.n)} 님이 ${remain(g)} 안에 두지 않으면 시간패예요. 기다리는 동안 공부하면 수가 쌓여요.</p>`;
      else if (!left) act = `<a class="btn primary" href="#home" data-mt="study">${ic('play')}공부하고 한 수 얻기</a><p class="mt-line muted">${remain(g)} 안에 두지 않으면 시간패예요.</p>`;
      else if (plan) act = `<p class="mt-plan">${esc(say(st, C.find(st, plan)))}</p><div class="mt-two"><button class="btn" type="button" data-mt="undo">다시 고르기</button><button class="btn primary" type="button" data-mt="go"${busy ? ' disabled' : ''}>이 수로 두기</button></div>`;
      else act = (hints ? `<div class="mt-hints"><p class="small muted">하나를 누르면 판에 미리 놓아 봐요. 위쪽일수록 좋은 수예요.</p>${hints.map((x) => `<button class="btn" type="button" data-mt-hint="${x.u}">${esc(x.t)}</button>`).join('')}</div>` : `<button class="btn" type="button" data-mt="hint">추천 수 3개 보기</button>`)
        + `<p class="mt-line muted">옮길 말을 누르고, 갈 칸을 눌러요. ${remain(g)} 안에 두지 않으면 시간패예요.</p>`;
      foot = earn + `<div class="mt-act">${act}</div><p class="mt-more"><button class="btn link sm" type="button" data-mt="resign">기권하기</button></p>`;
    }
    return `<div class="mt-game">${who(g, false)}${boardHTML(g)}${who(g, true)}${foot}</div>`;
  }
  const nickField = (id) => `<label class="wv-f"><span class="wv-lab">별명 <small>친구에게 보일 이름</small></span><input id="${id}" maxlength="12" autocomplete="nickname" spellcheck="false" value="${esc((state() && state().me && state().me.n) || (root.Season && root.Season.nameHint()) || '')}"></label>`;
  const keep = {}; // 다시 그려도 적던 글을 지키려고
  function startHTML() {
    const code = lsGet(JOIN) || '';
    return `<div class="panel mt-start"><h2>${code ? '초대받은 대국' : '친구와 대국하기'}</h2>${nickField('mt-nick')}
      <div class="mt-join"><label class="wv-f"><span class="wv-lab">초대 코드</span><input id="mt-code" maxlength="8" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="예: K7M2QX" value="${esc(code)}"></label><button class="btn${code ? ' primary' : ''}" type="button" data-mt="join"${busy ? ' disabled' : ''}>들어가기</button></div>
      <button class="btn${code ? '' : ' primary'} mt-new" type="button" data-mt="make"${busy ? ' disabled' : ''}>새 대국 만들고 친구 초대하기</button></div>`;
  }
  const rulesHTML = () => `<details class="panel mt-rules"${games().length ? '' : ' open'}><summary>규칙</summary><ul>
      <li>타이머·스톱워치·잠금으로 잰 공부 <b>30분마다 한 수</b>를 둘 수 있어요. 첫 수는 그냥 둬요.</li><li>친구 차례일 때 공부한 시간도 쌓여요. 직접 적은 기록은 세지 않아요.</li>
      <li>내 차례에 <b>이틀(48시간)</b> 동안 안 두면 시간패예요.</li><li>체스를 몰라도 추천 수 3개 중 하나를 고르면 돼요.</li></ul></details>`;
  let showNew = false;
  function render() {
    const box = $('#mt-body');
    if (!box || App.view !== 'match') return;
    const a = doc.activeElement, fid = a && box.contains(a) && a.tagName === 'INPUT' ? a.id : null;
    ['mt-nick', 'mt-code'].forEach((id) => { const el = $('#' + id); if (el) keep[id] = el.value; });
    let html;
    if (!remote()) html = `<div class="panel"><p>대국은 친구와 이어져야 해서, 설치한 앱이나 <b>${esc(APP_URL)}</b> 에서 열 때만 할 수 있어요.</p></div>` + rulesHTML();
    else if (!user()) html = `<div class="panel"><h2>로그인하면 친구와 둘 수 있어요</h2><p class="muted small">${lsGet(JOIN) ? '초대 코드는 기억해 뒀어요. 로그인하고 돌아오면 이어서 들어갈 수 있어요. ' : ''}친구에게는 내가 정한 별명, 오늘 잰 시간, 둘 수 있는 수만 보여요.</p><a class="btn primary" href="#account" data-go="account">로그인하러 가기</a></div>` + rulesHTML();
    else {
      const l = games(), g = game();
      if (!S && !failed) html = '<div class="panel"><p class="muted">대국을 불러오는 중이에요…</p></div>';
      else {
        const chips = l.length ? `<div class="mt-chips">${l.map((x) => `<button type="button" class="chip${g && x.id === g.id && !showNew ? ' active' : ''}" data-mt-game="${x.id}">${x.wait ? '기다리는 중' : esc(x.foe.n)}${x.over ? ` · ${x.over.r === 'win' ? '승' : x.over.r === 'lose' ? '패' : '무'}` : x.my ? ' · 내 차례' : ''}</button>`).join('')}${l.filter((x) => !x.over).length < 3 ? `<button type="button" class="chip${showNew ? ' active' : ''}" data-mt="new">＋ 새 대국</button>` : ''}</div>` : '';
        html = (failed ? `<p class="mt-line muted">${esc(ERR[failed] || ERR.server)}</p>` : '') + chips + (g && !showNew && !lsGet(JOIN) ? gameHTML(g) : startHTML()) + rulesHTML();
      }
    }
    box.innerHTML = html;
    ['mt-nick', 'mt-code'].forEach((id) => { const el = $('#' + id); if (el && keep[id]) el.value = keep[id]; });
    if (fid && $('#' + fid)) $('#' + fid).focus();
  }
  function open() { render(); sync(); }
  function paint() { if (App.view === 'match') render(); else if (App.view === 'home' && root.Play) root.Play.renderHome(); }
  function summary() {
    const g = game();
    if (!g || g.over) return { text: '공부 30분에 한 수, 친구와 체스', tag: '' };
    if (g.wait) return { text: '친구를 기다리는 중', tag: '' };
    const n = leftOf(g);
    if (!g.my) return { text: `${g.foe.n} 님 차례 · 둘 수 있는 수 ${n}개`, tag: '' };
    return n ? { text: `${g.foe.n} 님과 · 둘 수 있는 수 ${n}개`, tag: '내 차례' } : { text: `${g.foe.n} 님이 기다려요 · 공부 ${fmt(PER - (mineMin(g) % PER))} 더`, tag: '' };
  }

  doc.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-mt], [data-mt-sq], [data-mt-game], [data-mt-hint]');
    if (!b) return;
    const D = b.dataset, g = game();
    if (D.mtSq != null) return tapSq(+D.mtSq);
    if (D.mtGame) { cur = D.mtGame; showNew = false; lsSet(JOIN, null); clearPick(); return render(); }
    if (D.mtHint) { plan = D.mtHint; return render(); }
    const nick = () => { const el = $('#mt-nick'), v = el ? el.value.trim() : ''; if (!v) { toast(ERR.name); if (el) el.focus(); return null; } return v; };
    switch (D.mt) {
      case 'new': showNew = true; render(); root.scrollTo(0, 0); break;
      case 'make': { const n = nick(); if (n) { lsSet(JOIN, null); showNew = false; await newGame(n); } break; }
      case 'join': {
        const n = nick(), code = $('#mt-code').value.toUpperCase().replace(/[\s-]/g, '');
        if (!n) break;
        if (!/^[2-9A-HJKMNP-Z]{6}$/.test(code)) { toast('초대 코드는 영어와 숫자 6자예요'); $('#mt-code').focus(); break; }
        showNew = false; await join(code, n); keep['mt-code'] = ''; render(); break;
      }
      case 'invite': invite(); break;
      case 'cancel': if (g && await App.ask('이 대국을 지울까요? 보낸 초대 코드도 못 쓰게 돼요.', { ok: '지우기', danger: true })) send({ op: 'cancel', g: g.id }); break;
      case 'resign': if (g && await App.ask('정말 기권할까요? 이 대국은 진 것으로 끝나요.', { ok: '기권하기', danger: true })) send({ op: 'resign', g: g.id }, clearPick); break;
      case 'undo': plan = null; render(); break;
      case 'go': commit(); break;
      case 'hint': if (free(g)) { const st = C.parse(g.fen); hints = C.suggest(st, 3).map((x) => ({ u: C.uci(x.m), t: say(st, x.m) })); sel = -1; render(); } break;
      case 'study': e.preventDefault(); if (root.Stopwatch) root.Stopwatch.startFlow(); break;
      default:
    }
  });

  // 새로 받기: 대국 화면에서는 친구 차례면 15초, 아니면 1분마다. 다른 화면에서는 두는 대국이 있을 때만 3분마다
  setInterval(() => {
    if (doc.hidden || !can() || !(App.view === 'match' || active())) return;
    const g = game(), gap = App.view === 'match' ? (g && (g.wait || (!g.over && !g.my)) ? 15000 : 60000) : 180000;
    if (Date.now() - sAt > gap) sync();
  }, 5000);
  let t = null;
  const soon = (ms) => { clearTimeout(t); t = setTimeout(sync, ms); };
  store.subscribe(() => { if (running().length) soon(4000); }); // 공부를 마치면 상대에게도 새 수가 보이게
  root.addEventListener('cloud-user', () => { S = null; clearPick(); if (App.view === 'match') { render(); sync(); } else if (active()) soon(2000); });
  doc.addEventListener('visibilitychange', () => { if (!doc.hidden && active()) soon(500); });

  root.Match = { render: open, active, summary, sync, get state() { return state(); } };
  if (App.view === 'match') open();
})(typeof window !== 'undefined' ? window : globalThis);
