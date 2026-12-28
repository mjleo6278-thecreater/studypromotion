/* 플래시카드 덱 폴더 (v4.7)
 * 덱이 많아지면 폴더로 묶는다. 폴더는 한 단계만 (폴더 안에 폴더는 없다).
 *  기록: st.folders = [{ id, name, createdAt }] (보여 주는 순서), 덱에 folderId.
 *  폴더를 지워도 덱과 카드는 남는다 (폴더 밖으로). 옛 버전(4.6 이하)은 folders·folderId를 모르지만
 *  store.normalize가 모르는 기록도 그대로 두고, 덱은 고치기만 하고 새로 만들지 않으므로 지워지지 않는다.
 * - 덱 목록: 폴더 줄을 누르면 그 자리에서 펼친다. 펼친 폴더는 이 기기에 기억 (studypromotion.folderOpen)
 * - 폴더 안에서는 덱 이름 앞부분(폴더 이름)을 빼고 짧게 보인다. 덱 이름 자체는 그대로 둔다
 * - 묶기 제안: 폴더 밖 덱 중 이름 첫 낱말이 같은 덱이 3개 이상이면 같은 앞부분을 폴더 이름으로 묶자고 묻는다.
 *   묶지 않은 이름은 settings.folderSkip에 남겨 다시 묻지 않는다 (계정에 같이 저장)
 * - 정리: 덱을 여러 개 골라 한 번에 옮기거나 복습을 끝낸다
 * - 끝낸 덱 (v5.6): 덱에 doneAt. 카드와 복습 기록은 그대로 두고 오늘 복습할 카드에서만 뺀다.
 *   덱 목록 맨 아래 '끝낸 덱'에 모이고, 덱 화면에서 다시 복습할 수 있다. 끝낸 덱에 카드를 새로 넣으면 다시 복습한다
 * - 링크로 카드 가져오기(js/cardlink.js)의 folder= 와 확인 창의 '넣을 폴더'
 * - 폴더째 복습: 펼친 폴더 맨 위 단추로 폴더 안 모든 덱의 오늘 카드를 한 번에 (복습 화면은 js/app.js)
 */
(function (root) {
  const LIMIT = { name: 30 };
  const MIN_GROUP = 3; // 이만큼 이름 앞부분이 같으면 묶자고 한다
  const clean = (s, max) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max || LIMIT.name);
  const norm = (s) => clean(s, 200).toLowerCase();

  const list = (st) => (st && Array.isArray(st.folders) ? st.folders.filter((f) => f && f.id) : []);
  const byId = (st, id) => (id ? list(st).find((f) => f.id === id) || null : null);
  function folderOf(st, deck) { return deck && deck.folderId ? byId(st, deck.folderId) : null; }
  function byName(st, name) { const n = norm(name); return n ? list(st).find((f) => norm(f.name) === n) || null : null; }

  // 끝낸 덱: 더는 복습하지 않는 덱
  const isDone = (d) => !!(d && d.doneAt);
  // 오늘 복습할 카드 (끝낸 덱의 카드는 뺀다)
  function dueCards(st, t, isDue) {
    const done = new Set(((st && st.decks) || []).filter(isDone).map((d) => d.id));
    return ((st && st.cards) || []).filter((c) => !done.has(c.deckId) && isDue(c, t));
  }

  // 폴더 안에서 보여 줄 짧은 이름: '스페인어 표현 1 F·G·H' (폴더 '스페인어 표현') → '1 F·G·H'
  // 낱말 중간에서 끊기면('수특영어'를 '수특' 폴더에서) 그대로 둔다
  function shortName(name, folderName) {
    const n = String(name == null ? '' : name), f = clean(folderName, 200);
    if (!f || n.length <= f.length || n.slice(0, f.length).toLowerCase() !== f.toLowerCase()) return n;
    const rest = n.slice(f.length);
    if (!/^(\s|[·:|/])/.test(rest)) return n;
    const out = rest.replace(/^[\s·:|/\-–—]+/, '').trim();
    return out || n;
  }

  // 폴더별로 나눈 덱 { folders: [{ f, decks }], loose: 폴더 밖 덱 } (폴더 순서 = 저장 순서, 덱 순서 = 만든 순서)
  function group(st) {
    const fs = list(st), ids = new Set(fs.map((f) => f.id));
    const decks = (st && Array.isArray(st.decks) ? st.decks : []);
    return {
      folders: fs.map((f) => ({ f, decks: decks.filter((d) => d.folderId === f.id) })),
      loose: decks.filter((d) => !d.folderId || !ids.has(d.folderId)),
    };
  }

  // 묶기 제안 [{ name, folderId(같은 이름 폴더가 이미 있으면), deckIds }]
  //  폴더 밖 덱을 첫 낱말로 모아 3개 이상이면, 모두 같은 앞부분(낱말 단위, 덱마다 한 낱말은 남김)을 폴더 이름으로
  function suggest(st, skip) {
    const no = new Set((skip || (st && st.settings && st.settings.folderSkip) || []).map(norm));
    const by = new Map();
    group(st).loose.forEach((d) => {
      if (isDone(d)) return;
      const w = clean(d.name, 200).split(' ');
      if (w.length < 2) return;
      const k = w[0].toLowerCase();
      if (!by.has(k)) by.set(k, []);
      by.get(k).push({ d, w });
    });
    const out = [];
    by.forEach((arr) => {
      if (arr.length < MIN_GROUP) return;
      let pre = arr[0].w.slice(0, Math.min(...arr.map((x) => x.w.length - 1)));
      arr.forEach((x) => { let i = 0; while (i < pre.length && x.w[i].toLowerCase() === pre[i].toLowerCase()) i++; pre = pre.slice(0, i); });
      const name = clean(pre.join(' '));
      if (!name || no.has(norm(name))) return;
      const have = byName(st, name);
      out.push({ name, folderId: have ? have.id : null, deckIds: arr.map((x) => x.d.id) });
    });
    return out;
  }

  // 새로 들어오는 덱 이름에 맞는 폴더 (이름이 '폴더 이름 + 띄어쓰기'로 시작하면, 가장 긴 폴더 이름)
  function guess(st, deckName) {
    let best = null;
    list(st).forEach((f) => { if (shortName(deckName, f.name) !== String(deckName) && (!best || f.name.length > best.name.length)) best = f; });
    return best;
  }

  // 덱 고르는 창(채팅 단어장 보내기·세컨드 저장)용: [{ f(폴더 밖이면 null), decks }] 덱이 있는 묶음만
  function sections(st) {
    const g = group(st);
    const out = g.folders.filter((x) => x.decks.length);
    if (g.loose.length) out.push({ f: null, decks: g.loose });
    return out;
  }

  // 폴더째 복습할 카드 id (폴더 안 모든 덱의 오늘 카드)
  //  order 'mix' = 모두 섞기, 'deck' = 목록의 덱 순서대로 (덱 안에서만 섞기). rand는 시험에서 바꿔 끼운다
  function studyQueue(st, fid, t, isDue, order, rand) {
    const r = rand || Math.random;
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const g = group(st).folders.find((x) => x.f.id === fid);
    if (!g) return [];
    const cards = (st && st.cards) || [];
    const per = g.decks.filter((d) => !isDone(d)).map((d) => cards.filter((c) => c.deckId === d.id && isDue(c, t)).map((c) => c.id));
    if (order === 'deck') return [].concat(...per.map(shuffle));
    return shuffle([].concat(...per));
  }

  // 덱마다 카드 수·오늘 복습할 수
  function deckStats(st, t, isDue) {
    const m = new Map();
    ((st && st.cards) || []).forEach((c) => {
      let s = m.get(c.deckId);
      if (!s) m.set(c.deckId, (s = { n: 0, due: 0 }));
      s.n++;
      if (isDue(c, t)) s.due++;
    });
    return (id) => m.get(id) || { n: 0, due: 0 };
  }

  // 복습 탭 덱 목록 (#deck-list 안)
  //  o: { t, esc, ic, isDue, open: Set(펼친 폴더 id), sel: Set(고른 덱 id) | null (정리 중이 아니면), doneOpen: 끝낸 덱 펼침 }
  function listHTML(st, o) {
    const { esc, ic } = o;
    const decks = (st && st.decks) || [];
    if (!decks.length && !list(st).length) return '<li class="empty">덱이 없어요. 아래에서 첫 덱을 만들어 보세요.</li>';
    const S = deckStats(st, o.t, o.isDue);
    const all = group(st), doneDecks = decks.filter(isDone);
    // 끝낸 덱은 맨 아래로 따로. 덱을 모두 끝낸 폴더도 목록에서 감춘다 (빈 폴더는 그대로)
    const g = {
      folders: all.folders.map((x) => ({ f: x.f, decks: x.decks.filter((d) => !isDone(d)), had: x.decks.length })).filter((x) => x.decks.length || !x.had),
      loose: all.loose.filter((d) => !isDone(d)),
    };
    const badge = (due) => `<span class="badge${due ? '' : ' zero'}">${due ? `복습 ${due}장` : '복습 완료'}</span>`;
    const label = (d, f) => esc(f ? shortName(d.name, f.name) : d.name);
    const sub = (n) => `<div class="muted" style="font-size:13px">카드 ${n}장</div>`;
    const deckRow = (d, f) => `<li class="deck" data-deck="${esc(d.id)}"><div><div class="deck-name">${label(d, f)}</div>${sub(S(d.id).n)}</div>${badge(S(d.id).due)}</li>`;

    if (o.sel) { // 정리: 체크 칸 + 폴더별 제목 (제목을 누르면 그 묶음을 모두 고르거나 뺀다)
      const selRow = (d, f) => {
        const on = o.sel.has(d.id);
        return `<li class="deck fd-sel${on ? ' on' : ''}" data-sel-deck="${esc(d.id)}" role="checkbox" aria-checked="${on}" tabindex="0"><span class="fd-cb" aria-hidden="true">${on ? ic('check') : ''}</span><div><div class="deck-name">${label(d, f)}</div>${sub(S(d.id).n)}</div></li>`;
      };
      const head = (id, name, ds) => {
        const all = ds.length > 0 && ds.every((d) => o.sel.has(d.id));
        return `<li class="fd-grp"><button type="button" class="fd-grp-btn" data-sel-grp="${esc(id)}"${ds.length ? '' : ' disabled'}>${id ? ic('folder') : ''}<b>${esc(name)}</b><small>${ds.length ? (all ? '모두 빼기' : '모두 고르기') : '덱 없음'}</small></button></li>`;
      };
      let h = '';
      if (g.folders.length && g.loose.length) h += head('', '폴더 밖', g.loose);
      h += g.loose.map((d) => selRow(d, null)).join('');
      g.folders.forEach(({ f, decks: ds }) => { h += head(f.id, f.name, ds) + ds.map((d) => selRow(d, f)).join(''); });
      return h;
    }

    let h = '';
    g.folders.forEach(({ f, decks: ds }) => {
      const open = o.open && o.open.has(f.id);
      const n = ds.reduce((a, d) => a + S(d.id).n, 0), due = ds.reduce((a, d) => a + S(d.id).due, 0);
      h += `<li class="fd-folder${open ? ' open' : ''}" data-folder="${esc(f.id)}" role="button" tabindex="0" aria-expanded="${open}">${ic('folder', 'fd-ic')}` +
        `<div class="fd-info"><div class="fd-name">${esc(f.name)}</div><small>덱 ${ds.length}개${ds.length ? ` · 카드 ${n}장` : ''}</small></div>${ds.length ? badge(due) : ''}${ic('chev', 'fd-chev')}</li>`;
      if (open) {
        const studyBtn = ds.length ? `<li class="fd-study"><button class="btn primary sm" type="button" data-fd-study="${esc(f.id)}"${due ? '' : ' disabled'}>${ic('play')}${due ? `폴더째 복습 ${due}장` : '폴더째 복습 (오늘 카드 없음)'}</button></li>` : '';
        h += `<li class="fd-wrap"><ul class="fd-in">${studyBtn}${ds.map((d) => deckRow(d, f)).join('') || '<li class="empty fd-empty">아직 덱이 없어요. ‘정리’에서 덱을 골라 넣거나 새 덱을 만드세요.</li>'}` +
          `<li class="fd-tools"><button class="btn sm" type="button" data-fd-new="${esc(f.id)}">${ic('plus')}새 덱</button>` +
          `<button class="icon-btn fd-more" type="button" data-fd-menu="${esc(f.id)}" aria-label="${esc(f.name)} 폴더 메뉴" title="폴더 메뉴">${ic('more')}</button></li></ul></li>`;
      }
    });
    if (g.folders.length && g.loose.length) h += '<li class="fd-loose">폴더 밖</li>';
    h += g.loose.map((d) => deckRow(d, null)).join('');
    if (doneDecks.length) {
      if (!h) h += '<li class="empty">복습 중인 덱이 없어요.</li>';
      h += `<li class="fd-done${o.doneOpen ? ' open' : ''}"><button type="button" class="fd-done-btn" data-fd-done aria-expanded="${!!o.doneOpen}">${ic('check')}<b>끝낸 덱 ${doneDecks.length}개</b>${ic('chev', 'fd-chev')}</button></li>`;
      if (o.doneOpen) h += doneDecks.map((d) => `<li class="deck fd-over" data-deck="${esc(d.id)}"><div><div class="deck-name">${esc(d.name)}</div>${sub(S(d.id).n)}</div><span class="badge zero">끝냄</span></li>`).join('');
    }
    return h;
  }

  const api = { isDone, dueCards, LIMIT, MIN_GROUP, clean, list, byId, byName, folderOf, shortName, group, suggest, guess, sections, studyQueue, listHTML };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.Folders = api;

  /* ---------- 앱에서 (App은 그릴 때마다 찾는다: 이 파일이 app.js보다 먼저 읽힌다) ---------- */
  const doc = root.document;
  const A = () => root.App;
  const $ = (s) => doc.querySelector(s);
  const OPEN_KEY = 'studypromotion.folderOpen';
  let open = new Set();
  try { const v = JSON.parse(localStorage.getItem(OPEN_KEY) || '[]'); if (Array.isArray(v)) open = new Set(v.filter((x) => typeof x === 'string')); } catch (e) { /* 무시 */ }
  const saveOpen = () => { try { localStorage.setItem(OPEN_KEY, JSON.stringify([...open])); } catch (e) { /* 무시 */ } };
  let doneOpen = false; // 끝낸 덱 펼침 (앱을 새로 열면 접힌다)
  let sel = null; // 정리 중이면 고른 덱 id Set
  let target = null; // ‘＋ 폴더’로 새 폴더를 만든 뒤 바로 덱을 고를 때 그 폴더 id
  let sgEdit = {}; // 묶기 제안에서 고친 이름·뺀 줄 { 처음 이름: { name, off } }
  let sgSig = '';

  const relist = () => { const a = A(); if (a && a.review && a.review.list) a.review.list(); };

  // 이름 묻는 창 (폴더 이름·새 덱 이름). 닫으면 null
  function askName(title, value, o) {
    o = o || {};
    const { esc } = A();
    const body = `<form class="fd-name-form" novalidate><input class="fd-name-in" maxlength="${o.max || LIMIT.name}" value="${esc(value || '')}" placeholder="${esc(o.placeholder || '')}" autocomplete="off" enterkeyhint="done" aria-label="${esc(o.label || title)}">` +
      `${o.note ? `<p class="muted small fd-name-note">${esc(o.note)}</p>` : ''}<p class="fd-name-err small" hidden></p>` +
      `<div class="fd-name-foot"><button type="button" class="btn" data-ui-close>취소</button><button type="submit" class="btn primary" data-fd-ok>${esc(o.ok || '저장')}</button></div></form>`;
    let box = null;
    const tryClose = (close) => {
      const v = clean(box.querySelector('.fd-name-in').value, o.max || LIMIT.name);
      const err = !v ? '이름을 적어 주세요' : o.check ? o.check(v) : '';
      if (err) { const p = box.querySelector('.fd-name-err'); p.textContent = err; p.hidden = false; box.querySelector('.fd-name-in').focus(); return; }
      close(v);
    };
    const p = root.UI.openSheet({
      title, body, cls: 'ui-fd-name', focusSel: '.fd-name-in',
      onClick: (e, close) => { if (e.target.closest('[data-fd-ok]')) { e.preventDefault(); tryClose(close); } },
      onKey: (e, b, close) => { if (e.key === 'Enter' && !e.isComposing && e.target && e.target.classList && e.target.classList.contains('fd-name-in')) { e.preventDefault(); tryClose(close); } },
    });
    box = doc.querySelector('.ui-back:not(.out) .ui-fd-name');
    if (box) {
      box.querySelector('form').addEventListener('submit', (e) => e.preventDefault());
      const inp = box.querySelector('.fd-name-in');
      inp.addEventListener('input', () => { box.querySelector('.fd-name-err').hidden = true; });
      try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) { /* 무시 */ }
    }
    return p.then((v) => (v == null ? null : v));
  }

  const sameName = (st, exceptId) => (v) => { const f = byName(st, v); return f && f.id !== exceptId ? `‘${f.name}’ 폴더가 이미 있어요` : ''; };

  // 새 폴더 만들기 → 새 폴더 id (닫으면 null)
  async function newFolder(placeholder) {
    const { store, uid, now } = A();
    const name = await askName('새 폴더', '', { placeholder: placeholder || '예: 영어 기말', ok: '만들기', label: '폴더 이름', check: sameName(store.get()) });
    if (!name) return null;
    const id = uid();
    store.update((st) => { if (!Array.isArray(st.folders)) st.folders = []; st.folders.push({ id, name, createdAt: now() }); });
    return id;
  }

  // 어느 폴더로? → 폴더 id, '' (폴더 밖), null (닫음)
  async function chooseFolder(title, cur, note) {
    const { store, choose } = A();
    const st = store.get(), g = group(st);
    const opts = [{ label: '폴더 밖', hint: cur === '' ? '지금 여기' : '폴더에 넣지 않아요', value: '' }]
      .concat(g.folders.map(({ f, decks }) => ({ label: f.name, hint: `덱 ${decks.length}개${cur === f.id ? ' · 지금 여기' : ''}`, value: f.id })))
      .concat([{ label: '＋ 새 폴더 만들기', value: '\u0000new', last: true }]);
    const v = await choose(title, opts, note ? { note } : undefined);
    if (v === undefined) return null;
    if (v === '\u0000new') return newFolder();
    return v;
  }

  // 덱들을 폴더로 옮긴다 (되돌리기 알림)
  function moveDecks(ids, folderId) {
    const { store, toast } = A();
    const before = [];
    store.update((st) => {
      st.decks.forEach((d) => {
        if (!ids.includes(d.id)) return;
        const cur = folderOf(st, d) ? d.folderId : '';
        if (cur === (folderId || '')) return;
        before.push([d.id, d.folderId]);
        if (folderId) d.folderId = folderId; else delete d.folderId;
      });
    });
    if (folderId) { open.add(folderId); saveOpen(); }
    const f = byId(A().store.get(), folderId);
    if (!before.length) { toast(f ? `이미 ‘${f.name}’ 폴더에 있어요` : '이미 폴더 밖에 있어요'); return 0; }
    toast(f ? `덱 ${before.length}개를 ‘${f.name}’ 폴더에 넣었어요` : `덱 ${before.length}개를 폴더 밖으로 뺐어요`, {
      action: '되돌리기',
      onAction: () => store.update((st) => before.forEach(([id, old]) => { const d = st.decks.find((x) => x.id === id); if (!d) return; if (old) d.folderId = old; else delete d.folderId; })),
    });
    return before.length;
  }

  // 덱들의 복습을 끝내거나(done) 다시 시작한다 (되돌리기 알림)
  function setDone(ids, done) {
    const { store, toast, now } = A();
    const t = now(), before = [];
    store.update((st) => st.decks.forEach((d) => {
      if (!ids.includes(d.id) || isDone(d) === done) return;
      before.push([d.id, d.doneAt]);
      if (done) d.doneAt = t; else delete d.doneAt;
    }));
    if (!before.length) return;
    toast(done ? `덱 ${before.length}개의 복습을 끝냈어요. ‘끝낸 덱’에 남아 있어요` : '다시 복습할 덱에 넣었어요', {
      action: '되돌리기',
      onAction: () => store.update((st) => before.forEach(([id, old]) => { const d = st.decks.find((x) => x.id === id); if (!d) return; if (old) d.doneAt = old; else delete d.doneAt; })),
    });
  }

  /* ----- 덱 목록 그리기 (app.js renderDecks가 부른다) ----- */
  function render() {
    const a = A();
    if (!a) return;
    const st = a.store.get();
    if (sel) {
      const ids = new Set(st.decks.filter((d) => !isDone(d)).map((d) => d.id));
      [...sel].forEach((id) => { if (!ids.has(id)) sel.delete(id); });
      if (target && !byId(st, target)) target = null;
    }
    $('#deck-list').innerHTML = listHTML(st, { t: a.now(), esc: a.esc, ic: a.ic, isDue: root.SRS.isDue, open, sel, doneOpen });
    $('#deck-head-title').textContent = sel ? '덱 정리' : '덱';
    $('#deck-sort').hidden = !!sel || !st.decks.some((d) => !isDone(d));
    $('#deck-newfolder').hidden = !!sel;
    $('#deck-sort-done').hidden = !sel;
    $('#deck-form').hidden = !!sel;
    const tf = byId(st, target);
    const hint = $('#fd-sel-hint');
    hint.hidden = !sel;
    if (sel) hint.textContent = tf ? `‘${tf.name}’ 폴더에 넣을 덱을 고르세요.` : '폴더로 옮기거나 복습을 끝낼 덱을 고르세요.';
    const bar = $('#fd-bar');
    bar.hidden = !sel;
    if (sel) {
      bar.querySelector('b').textContent = sel.size ? `덱 ${sel.size}개 고름` : '덱을 고르세요';
      const btn = bar.querySelector('[data-fd-move]');
      btn.querySelector('span').textContent = tf ? `‘${tf.name}’에 넣기` : '폴더로 옮기기';
      btn.disabled = !sel.size;
      const fin = bar.querySelector('[data-fd-finish]');
      fin.hidden = !!tf; // ‘＋ 폴더’로 새 폴더에 넣을 덱을 고르는 중에는 넣기만
      fin.disabled = !sel.size;
    }
    renderSuggest(st);
  }

  /* ----- 묶기 제안 ----- */
  function sgItems(st) {
    return suggest(st).map((s) => { const e = sgEdit[s.name] || {}; return Object.assign({}, s, { edit: e.name != null ? e.name : s.name, off: !!e.off }); });
  }
  function renderSuggest(st) {
    const box = $('#fd-suggest');
    const items = sel ? [] : sgItems(st);
    const sig = JSON.stringify(items.map((s) => [s.name, s.deckIds.length, s.folderId, s.off]));
    if (!items.length) { box.hidden = true; box.innerHTML = ''; sgSig = ''; return; }
    box.hidden = false;
    if (sig === sgSig && box.firstChild) return paintSuggestFoot(items); // 고치는 중인 글자·커서를 지키려고 다시 그리지 않는다
    sgSig = sig;
    const { esc, ic } = A();
    const decks = st.decks;
    box.innerHTML = `<h3>${ic('folder')}비슷한 덱을 폴더로 묶을까요?</h3><p>이름 앞부분이 같은 덱끼리 모았어요. 폴더 이름은 눌러서 고칠 수 있어요.</p>` +
      items.map((s, i) => {
        const names = s.deckIds.map((id) => { const d = decks.find((x) => x.id === id); return d ? shortName(d.name, s.name) : ''; }).filter(Boolean);
        return `<div class="fd-sg-row${s.off ? ' off' : ''}" data-sg="${i}"><button type="button" class="fd-box" data-sg-toggle role="checkbox" aria-checked="${!s.off}" aria-label="‘${esc(s.name)}’ 묶기">${ic('check')}</button>` +
          `<div class="fd-sg-main"><input type="text" class="fd-sg-name" value="${esc(s.edit)}" maxlength="${LIMIT.name}" autocomplete="off" aria-label="폴더 이름"><small class="fd-sg-decks">${esc(names.join(' · '))}</small></div>` +
          `<small class="fd-sg-n">덱 ${s.deckIds.length}개${s.folderId ? '<br>있는 폴더에' : ''}</small></div>`;
      }).join('') +
      '<div class="fd-sg-foot"><button class="btn sm" type="button" data-sg-no>괜찮아요</button><button class="btn primary sm" type="button" data-sg-ok></button></div>';
    paintSuggestFoot(items);
  }
  function paintSuggestFoot(items) {
    const box = $('#fd-suggest');
    const on = items.filter((s) => !s.off);
    const ok = box.querySelector('[data-sg-ok]');
    if (!ok) return;
    const fresh = on.filter((s) => !s.folderId).length;
    ok.textContent = !on.length ? '묶을 폴더를 고르세요' : fresh === on.length ? `폴더 ${on.length}개 만들기` : `폴더 ${on.length}개로 묶기`;
    ok.disabled = !on.length;
  }
  function acceptSuggest() {
    const { store, uid, now, toast } = A();
    const items = sgItems(store.get());
    const on = items.filter((s) => !s.off);
    if (!on.length) return;
    const t = now(), made = [], before = [];
    let n = 0;
    store.update((st) => {
      if (!Array.isArray(st.folders)) st.folders = [];
      on.forEach((s) => {
        const name = clean(s.edit) || s.name;
        let f = byName(st, name);
        if (!f) { f = { id: uid(), name, createdAt: t }; st.folders.push(f); made.push(f.id); }
        s.deckIds.forEach((id) => {
          const d = st.decks.find((x) => x.id === id);
          if (!d || folderOf(st, d)) return;
          before.push([id, d.folderId]);
          d.folderId = f.id;
          n++;
        });
      });
      // 뺀 줄은 다시 묻지 않는다
      const off = items.filter((s) => s.off).map((s) => s.name);
      if (off.length) st.settings.folderSkip = [...new Set((st.settings.folderSkip || []).concat(off))].slice(-100);
    });
    sgEdit = {}; sgSig = '';
    toast(made.length ? `폴더 ${made.length}개를 만들어 덱 ${n}개를 넣었어요` : `덱 ${n}개를 폴더에 넣었어요`, {
      action: '되돌리기',
      onAction: () => store.update((st) => {
        before.forEach(([id, old]) => { const d = st.decks.find((x) => x.id === id); if (!d) return; if (old) d.folderId = old; else delete d.folderId; });
        st.folders = list(st).filter((f) => !made.includes(f.id) || st.decks.some((d) => d.folderId === f.id));
      }),
    });
  }
  function skipSuggest() {
    const { store, toast } = A();
    const names = suggest(store.get()).map((s) => s.name);
    store.update((st) => { st.settings.folderSkip = [...new Set((st.settings.folderSkip || []).concat(names))].slice(-100); });
    sgEdit = {}; sgSig = '';
    toast('묶지 않을게요. 폴더는 ‘＋ 폴더’로 언제든 만들 수 있어요');
  }

  /* ----- 폴더 메뉴: 이름 바꾸기 · 맨 위로 · 지우기 ----- */
  async function folderMenu(fid) {
    const { store, choose, ask, toast } = A();
    const st = store.get(), f = byId(st, fid);
    if (!f) return;
    const n = st.decks.filter((d) => d.folderId === fid).length;
    const first = list(st)[0] && list(st)[0].id === fid;
    const v = await choose(f.name, [
      { label: '이름 바꾸기', value: 'rename' },
      ...(first ? [] : [{ label: '맨 위로 올리기', hint: '덱 목록에서 이 폴더를 가장 위에', value: 'top' }]),
      { label: '폴더 지우기', hint: n ? `덱 ${n}개와 카드는 지워지지 않고 폴더 밖으로 나와요` : '빈 폴더예요', value: 'del' },
    ]);
    if (v === 'rename') {
      const name = await askName('폴더 이름 바꾸기', f.name, { label: '폴더 이름', check: sameName(store.get(), fid) });
      if (!name || name === f.name) return;
      store.update((s) => { const x = byId(s, fid); if (x) x.name = name; });
      toast(`폴더 이름을 ‘${name}’(으)로 바꿨어요`);
    } else if (v === 'top') {
      store.update((s) => { const x = byId(s, fid); if (x) s.folders = [x].concat(s.folders.filter((y) => y !== x)); });
    } else if (v === 'del') {
      if (n && !(await ask(`‘${f.name}’ 폴더를 지울까요?\n안에 있던 덱 ${n}개와 카드는 지워지지 않고 폴더 밖으로 나와요.`, { ok: '폴더 지우기' }))) return;
      const ids = st.decks.filter((d) => d.folderId === fid).map((d) => d.id);
      const at = list(st).indexOf(f), saved = Object.assign({}, f);
      store.update((s) => { s.folders = list(s).filter((x) => x.id !== fid); s.decks.forEach((d) => { if (d.folderId === fid) delete d.folderId; }); });
      open.delete(fid); saveOpen();
      toast(`‘${f.name}’ 폴더를 지웠어요`, {
        action: '되돌리기',
        onAction: () => store.update((s) => {
          if (!Array.isArray(s.folders)) s.folders = [];
          if (!byId(s, fid)) s.folders.splice(Math.min(at, s.folders.length), 0, saved);
          s.decks.forEach((d) => { if (ids.includes(d.id) && !folderOf(s, d)) d.folderId = fid; });
        }),
      });
    }
  }

  // 폴더 안에 새 덱 (적은 이름 그대로)
  async function newDeckIn(fid) {
    const { store, uid, now } = A();
    const f = byId(store.get(), fid);
    if (!f) return;
    const name = await askName(`‘${f.name}’ 폴더에 새 덱`, '', { placeholder: '예: 영단어 Day 1', ok: '덱 만들기', label: '새 덱 이름', max: 40 });
    if (!name) return;
    const id = uid();
    store.update((st) => st.decks.push({ id, name, folderId: fid, createdAt: now() }));
    A().openDeck(id);
    const fr = $('#c-front');
    if (fr) fr.focus();
  }

  /* ----- 정리 (여러 덱 골라 옮기기) ----- */
  function startSelect(fid) {
    sel = new Set();
    target = fid || null;
    relist();
    const h = $('#deck-home');
    if (h && h.scrollIntoView) { const r = $('#deck-home .panel').getBoundingClientRect(); if (r.top < 0) $('#deck-home .panel').scrollIntoView({ block: 'start' }); }
  }
  function stopSelect() {
    if (!sel) return false;
    sel = null; target = null;
    if (A()) relist();
    return true;
  }
  async function moveSelected() {
    if (!sel || !sel.size) return;
    const ids = [...sel];
    let fid = target && byId(A().store.get(), target) ? target : null;
    if (!fid) {
      fid = await chooseFolder(`덱 ${ids.length}개를 어디로 옮길까요?`, null);
      if (fid == null) return;
    }
    const wasTarget = !!target;
    sel = new Set();
    moveDecks(ids, fid);
    if (wasTarget) stopSelect(); // ‘＋ 폴더’로 시작했으면 넣고 끝낸다
    else relist();
  }

  function finishSelected() {
    if (!sel || !sel.size) return;
    const ids = [...sel];
    stopSelect();
    setDone(ids, true);
  }

  /* ----- 덱 화면: 폴더 단추 (app.js renderDeckDetail이 부른다) ----- */
  function detail(deck) {
    const a = A(), btn = $('#deck-folder');
    if (!a || !btn || !deck) return;
    const over = isDone(deck);
    $('#deck-finish').hidden = over;
    $('#deck-resume').hidden = !over;
    const f = folderOf(a.store.get(), deck);
    btn.querySelector('span').textContent = f ? f.name : '폴더에 넣기';
    btn.classList.toggle('none', !f);
    btn.setAttribute('aria-label', f ? `폴더: ${f.name} (바꾸기)` : '폴더에 넣기');
    if (f && !open.has(f.id)) { open.add(f.id); saveOpen(); } // 덱 목록으로 돌아가면 이 덱이 보이게
  }
  async function pickForDeck() {
    const a = A();
    const id = a.review.deckId();
    const st = a.store.get(), d = st.decks.find((x) => x.id === id);
    if (!d) return;
    const f = folderOf(st, d);
    const fid = await chooseFolder('어느 폴더에 넣을까요?', f ? f.id : '');
    if (fid == null) return;
    moveDecks([d.id], fid);
  }

  /* ----- 누르기 ----- */
  function bind() {
    const listEl = $('#deck-list');
    if (!listEl) return;
    listEl.addEventListener('click', (e) => {
      const t = e.target;
      const fo = t.closest('[data-folder]');
      if (fo) { const id = fo.dataset.folder; if (open.has(id)) open.delete(id); else open.add(id); saveOpen(); relist(); return; }
      const fs = t.closest('[data-fd-study]');
      if (fs) { if (!fs.disabled) A().review.studyFolder(fs.dataset.fdStudy); return; }
      if (t.closest('[data-fd-done]')) { doneOpen = !doneOpen; relist(); return; }
      const nw = t.closest('[data-fd-new]');
      if (nw) { newDeckIn(nw.dataset.fdNew); return; }
      const mn = t.closest('[data-fd-menu]');
      if (mn) { folderMenu(mn.dataset.fdMenu); return; }
      const sd = t.closest('[data-sel-deck]');
      if (sd && sel) { const id = sd.dataset.selDeck; if (sel.has(id)) sel.delete(id); else sel.add(id); relist(); return; }
      const gp = t.closest('[data-sel-grp]');
      if (gp && sel) {
        const fid = gp.dataset.selGrp;
        const g = group(A().store.get());
        const ds = (fid ? ((g.folders.find((x) => x.f.id === fid) || {}).decks || []) : g.loose).filter((d) => !isDone(d));
        const all = ds.every((d) => sel.has(d.id));
        ds.forEach((d) => { if (all) sel.delete(d.id); else sel.add(d.id); });
        relist();
      }
    });
    listEl.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const el = e.target.closest && e.target.closest('[data-folder], [data-sel-deck]');
      if (!el || el !== e.target) return;
      e.preventDefault();
      el.click();
    });
    $('#deck-sort').addEventListener('click', () => startSelect(null));
    $('#deck-sort-done').addEventListener('click', stopSelect);
    $('#deck-newfolder').addEventListener('click', async () => {
      const id = await newFolder();
      if (!id) return;
      const a = A();
      const loose = group(a.store.get()).loose.filter((d) => !isDone(d)).length;
      if (a.store.get().decks.some((d) => !isDone(d))) {
        a.toast(loose ? '새 폴더를 만들었어요. 넣을 덱을 고르세요' : '새 폴더를 만들었어요');
        startSelect(id);
      } else { open.add(id); saveOpen(); relist(); a.toast('새 폴더를 만들었어요'); }
    });
    $('#fd-bar').addEventListener('click', (e) => { if (e.target.closest('[data-fd-move]')) moveSelected(); else if (e.target.closest('[data-fd-finish]')) finishSelected(); });
    $('#deck-finish').addEventListener('click', () => { const id = A().review.deckId(); if (id) setDone([id], true); });
    $('#deck-resume').addEventListener('click', () => { const id = A().review.deckId(); if (id) setDone([id], false); });
    const sg = $('#fd-suggest');
    sg.addEventListener('click', (e) => {
      const row = e.target.closest('[data-sg]');
      if (e.target.closest('[data-sg-toggle]') && row) {
        const it = sgItems(A().store.get())[+row.dataset.sg];
        if (!it) return;
        const ed = sgEdit[it.name] || (sgEdit[it.name] = {});
        ed.off = !ed.off;
        row.classList.toggle('off', ed.off);
        e.target.closest('[data-sg-toggle]').setAttribute('aria-checked', String(!ed.off));
        sgSig = '';
        renderSuggest(A().store.get());
        return;
      }
      if (e.target.closest('[data-sg-ok]')) acceptSuggest();
      else if (e.target.closest('[data-sg-no]')) skipSuggest();
    });
    sg.addEventListener('input', (e) => {
      const row = e.target.closest('[data-sg]');
      if (!row || !e.target.classList.contains('fd-sg-name')) return;
      const it = sgItems(A().store.get())[+row.dataset.sg];
      if (it) (sgEdit[it.name] || (sgEdit[it.name] = {})).name = e.target.value;
    });
    sg.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.target.classList.contains('fd-sg-name')) { e.preventDefault(); e.target.blur(); } });
    const fb = $('#deck-folder');
    if (fb) fb.addEventListener('click', pickForDeck);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', bind); else bind();

  Object.assign(api, {
    render, detail, stopSelect, chooseFolder, newFolder, moveDecks,
    back: stopSelect, // 휴대폰 뒤로 가기: 정리 중이면 끝낸다
    selecting: () => !!sel,
    isOpen: (id) => open.has(id),
    reveal: (id) => { if (id && !open.has(id)) { open.add(id); saveOpen(); } },
  });
})(typeof window !== 'undefined' ? window : globalThis);
