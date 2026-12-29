/* 연말 리캡 '2026 나의 기보' (v5.1, 2026-12-21 사용자 '추천안대로')
 *  그 사람 기록으로 올해 공부를 9장으로 돌아본다. 계산은 RecapCore.year(js/recapcore.js), 재생기는 Recap.play(js/recap.js, 하루 리캡과 같이 씀).
 *  - 보이는 때: 그해 12월 1일 ~ 다음 해 1월 31일은 홈 맨 위 칸 + 통계 탭(2026-12-22 사용자 '12월달에도 쭉 볼 수 있게').
 *    12월 30일까지는 '지금까지' 리캡(날마다 채워짐). 그동안 홈에 처음 올 때 한 번 저절로 열고, 12월 31일에 다시 열지는 않는다(사용자 결정).
 *    2월 ~ 11월엔 통계 탭에서 지난해 것 '다시 보기'만.
 *    (미리 보기: 주소에 ?yearrecap 을 붙이면 언제든 '지금까지' 리캡이 열린다)
 *  - 장: 표지 / 쌓은 시간 / 공부한 날 달력 / 과목 / 시간대 / 가장 많이 한 날 / 공부 말고도 / 올해의 말 / 퀸 승급 요약
 *    공부한 날이 3일보다 적으면 표지·쌓은 시간·요약 3장만. 기록이 0인 장(시각 있는 기록 없음, 전진한 것 없음)은 뺀다.
 *  - 마지막 장 '공부 인증 이미지 만들기' → App.openShare({ render }) (그림은 이 파일의 renderYear, 1080×1920)
 *  - 기록은 기기 안에서만 계산하고 서버로 보내지 않는다.
 *  저장: localStorage studypromotion.yearRecap = { seen: [연도], full: [연도], hide: [연도] } (열어 봄·12월 31일 뒤 다 채운 것 열어 봄·홈 칸 숨김, 기기마다)
 */
(function (root) {
  const doc = document;
  const App = root.App, Stats = root.Stats, Core = root.RecapCore;
  if (!App || !Stats || !Core) return;
  const KEY = 'studypromotion.yearRecap';
  const esc = App.esc;
  const fm = Stats.formatMinutes;
  const WD = ['월', '화', '수', '목', '금', '토', '일'];
  const P = root.Winter && root.Winter.PIECES;
  const NAMES = Core.PIECE_INFO;

  const lsGet = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
  const lsSet = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* 저장 못 해도 계속 */ } };
  const mark = (what, y) => { const v = lsGet(); const a = Array.isArray(v[what]) ? v[what] : []; if (!a.includes(y)) a.push(y); v[what] = a.slice(-5); lsSet(v); };
  const has = (what, y) => { const a = lsGet()[what]; return Array.isArray(a) && a.includes(y); };
  const unmark = (what, y) => { const v = lsGet(); if (Array.isArray(v[what])) v[what] = v[what].filter((x) => x !== y); lsSet(v); };

  function pieceSvg(id, cls) {
    const p = (P && P[id]) || (P && P.pawn);
    if (!p) return '';
    return `<svg class="${cls || ''}" viewBox="0 0 20 20" aria-hidden="true">${p.parts.map((d) => `<path d="${d}" fill-rule="evenodd"/>`).join('')}</svg>`;
  }
  const md = (k) => `${+k.slice(5, 7)}월 ${+k.slice(8, 10)}일`;
  const safeColor = (c) => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#8f8f8f');
  // 어두운 바탕에서 안 보이는 과목 색이면 글씨는 흰색으로
  function textColor(c) {
    c = safeColor(c);
    const h = c.length === 4 ? c.slice(1).split('').map((x) => x + x).join('') : c.slice(1, 7);
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.22 ? '#f5f5f5' : c;
  }
  // '128시간 40분' → 숫자는 크게(0부터 올라감), 단위는 작게
  function bigTime(min) {
    min = Math.max(0, Math.round(min));
    const h = Math.floor(min / 60), m = min % 60;
    let s = '';
    if (h) s += `<span data-count="${h}">${h.toLocaleString('ko-KR')}</span><small>시간</small>`;
    if (m || !h) s += `<span data-count="${m}">${m}</span><small>분</small>`;
    return s;
  }
  // 하루 안의 시각(분) → '오전 6:12', '새벽 1:40'
  function clock(min) {
    const h = Math.floor(min / 60) % 24, m = String(min % 60).padStart(2, '0');
    const part = h < 5 ? '새벽' : h < 12 ? '오전' : h < 18 ? '오후' : h < 21 ? '저녁' : '밤';
    return `${part} ${h % 12 || 12}:${m}`;
  }
  // 두 시간 칸 → '밤 9시 ~ 11시', '오전 11시 ~ 오후 1시'
  function hourRange(from, to) {
    const part = (h) => (h < 5 ? '새벽' : h < 12 ? '오전' : h < 18 ? '오후' : h < 21 ? '저녁' : '밤');
    const name = (h) => `${h % 12 || 12}시`;
    const p1 = part(from);
    const p2 = to === 0 ? p1 : part(to);
    return `${p1} ${name(from)} ~ ${p2 === p1 ? '' : p2 + ' '}${name(to)}`;
  }

  /* ---------- 장 만들기 ---------- */
  function pages(r) {
    const out = [];
    const yr = r.year;
    const untilEnd = r.to === `${yr}-12-31`;
    // 1 표지
    out.push({ cls: 'ry-pg ry-cover', html: `<div class="ry-yr" aria-hidden="true">${yr}</div><h2 class="ry-tt"><span class="sr">${yr} </span>나의 기보</h2>
      <p class="ry-ss">${md(r.from)} 첫 수부터 ${untilEnd ? '12월 31일' : '오늘'}까지<br>스터디 프로모션과 함께한 <b><span data-count="${r.span}">${r.span}</span>일</b></p>
      <span class="ry-pawn">${pieceSvg('pawn')}</span>` });
    // 2 쌓은 시간
    out.push({ cls: 'ry-pg', html: `<p class="rc-k ry-k">올해 쌓은 공부 시간</p><div class="rc-big">${bigTime(r.total)}</div>
      <p class="ry-p">공부한 날 <b>${r.studied}일</b>, 그날마다 평균 <b>${fm(r.avg)}</b></p>
      ${r.games >= 1 ? `<p class="ry-p">체스 한 판을 30분으로 치면<br><b><span data-count="${r.games}">${r.games}</span>판</b>을 둔 셈이에요</p>` : ''}
      <div class="ry-two"><div>타이머·스톱워치·잠금<b>${fm(r.measured)}</b></div><div>직접 기록·끝낸 할 일<b>${fm(r.hand)}</b></div></div>` });
    if (!r.short) {
      // 3 공부한 날 달력
      out.push({ cls: 'ry-pg', html: `<p class="rc-k ry-k">가장 길게 이어 간 연속</p><div class="rc-big"><span data-count="${r.streak.days}">${r.streak.days}</span><small>일</small></div>
        <p class="rc-tiny">${r.streak.days > 1 ? `${md(r.streak.from)} ~ ${md(r.streak.to)} · 흰 테두리` : `${md(r.streak.from)} · 흰 테두리`}</p>
        ${calendar(r)}
        <div class="ry-legend" aria-hidden="true">적게<i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i>많이</div>
        <p class="rc-tiny">함께한 ${r.span}일 중 ${r.studied}일 공부 · 가장 밝은 칸 ${fm(r.max)}</p>` });
      // 4 과목
      const top = r.topSubject;
      const subs = r.subjects;
      const maxSub = subs.reduce((a, s) => Math.max(a, s.minutes), 1);
      out.push({ cls: 'ry-pg', html: `<p class="rc-k ry-k">가장 많이 둔 과목은</p><div class="ry-name" style="color:${textColor(top.color)}">${esc(top.name)}</div>
        <p class="rc-tiny">${fm(top.minutes)} · 전체의 ${r.total ? Math.round((top.minutes / r.total) * 100) : 0}%</p>
        <ul class="ry-subs">${subs.map((s) => `<li><div class="ry-sub-t"><b>${esc(s.name)}${s.rest ? ` <small>과목 ${s.rest}개</small>` : ''}</b><span>${fm(s.minutes)}</span></div>
          <div class="ry-bar"><i style="width:${Math.max(2, (s.minutes / maxSub) * 100)}%;background:${safeColor(s.color)}"></i></div></li>`).join('')}</ul>` });
      // 5 시간대 (시각 있는 기록이 있을 때만)
      if (r.peak) {
        const mx = Math.max(1, ...r.hours);
        const inPeak = (h) => h === r.peak.from || h === (r.peak.from + 1) % 24;
        out.push({ cls: 'ry-pg', html: `<p class="rc-k ry-k">주로 공부한 시간</p><h2 class="rc-ttl ry-ttl">${hourRange(r.peak.from, r.peak.to)}</h2>
          <p class="ry-p">시각이 남은 공부의 <b>${r.peak.pct}%</b>가 이 두 시간에 몰려 있어요</p>
          <div class="ry-hist" role="img" aria-label="시간대별 공부 막대">${r.hours.map((m, h) => `<i class="${inPeak(h) ? 'pk' : ''}" style="height:${Math.max(m ? 3 : 0, (m / mx) * 100)}%"></i>`).join('')}</div>
          <div class="ry-hx" aria-hidden="true"><span>0시</span><span>6시</span><span>12시</span><span>18시</span><span>24시</span></div>
          <div class="ry-two"><div>가장 이른 시작<b>${clock(r.earliest)}</b></div><div>가장 늦게 끝<b>${clock(r.latest)}</b></div></div>
          ${r.hand > 0 ? '<p class="rc-tiny">시각 없이 적은 기록(직접 기록 일부·끝낸 할 일)은 빼고 셌어요</p>' : ''}` });
      }
      // 6 가장 많이 한 날
      const b = r.best;
      let strip = '';
      if (b.segs.length) {
        const lo = Math.min(6, Math.floor(b.segs[0].from)), hi = Math.max(24, Math.ceil(b.segs.reduce((a, g) => Math.max(a, g.to), 0)));
        const colorOf = (id) => { const sb = id && App.subjectById(id); return safeColor(sb && sb.color); };
        const ticks = [lo, lo + (hi - lo) / 3, lo + (2 * (hi - lo)) / 3, hi].map((h) => Math.round(h));
        strip = `<div class="ry-tl" role="img" aria-label="그날 공부한 시각">${b.segs.map((g) => `<i style="left:${((g.from - lo) / (hi - lo)) * 100}%;width:${Math.max(0.6, ((g.to - g.from) / (hi - lo)) * 100)}%;background:${colorOf(g.subjectId)}"></i>`).join('')}</div>
          <div class="ry-hx" aria-hidden="true">${ticks.map((h) => `<span>${h % 24 === 0 && h > 0 ? 24 : h % 24}시</span>`).join('')}</div>`;
      }
      out.push({ cls: 'ry-pg', html: `<p class="rc-k ry-k">가장 불태운 날</p><h2 class="rc-ttl ry-ttl">${md(b.key)} ${WD[b.wd]}요일</h2>
        <div class="rc-big">${bigTime(b.minutes)}</div>${strip}
        ${b.subject ? `<p class="ry-p">이날 가장 많이 한 과목 <b>${esc(b.subject.name)} ${fm(b.subject.minutes)}</b></p>` : ''}
        ${b.exam ? `<div class="rc-chips"><span class="rc-chip ac">${esc(b.exam.name)} ${b.exam.dday ? `D-${b.exam.dday}` : '시험 날'}</span></div>` : ''}
        ${!b.segs.length ? '<p class="rc-tiny">이날은 시각 없이 적은 기록이라 하루 흐름은 없어요</p>' : ''}` });
      // 7 공부 말고도 전진한 것
      const tiles = [
        r.done.reviews ? `<div><small>플래시카드 복습</small><b><span data-count="${r.done.reviews}">${r.done.reviews.toLocaleString('ko-KR')}</span><em>번</em></b></div>` : '',
        r.done.tasks ? `<div><small>끝낸 할 일</small><b><span data-count="${r.done.tasks}">${r.done.tasks}</span><em>개</em></b></div>` : '',
        r.done.topics ? `<div><small>체크한 시험 범위</small><b><span data-count="${r.done.topics}">${r.done.topics}</span><em>칸</em></b></div>` : '',
        r.done.promotions ? `<div class="q">${pieceSvg('queen', 'ry-q')}<small>프로모션<br>(범위 100%)</small><b><span data-count="${r.done.promotions}">${r.done.promotions}</span><em>번</em></b></div>` : '',
      ].filter(Boolean);
      if (tiles.length) out.push({ cls: 'ry-pg', html: `<p class="rc-k ry-k">시간 말고도 이만큼 전진했어요</p><div class="ry-tiles">${tiles.join('')}</div>` });
      // 8 올해의 말
      if (r.piece) {
        const pc = r.piece;
        out.push({ cls: 'ry-pg ry-piece', html: `<p class="rc-k ry-k">올해 나의 말은</p><div class="ry-who">${pieceSvg(pc.id)}</div>
          <h2 class="ry-pname">${esc(pc.name)} · ${esc(pc.kind)}</h2><p class="ry-p ry-c">${esc(pc.text)}</p>
          <ul class="ry-styles" aria-label="말 다섯 가지">${['pawn', 'knight', 'bishop', 'rook', 'queen'].map((id) => `<li class="${id === pc.id ? 'on' : ''}">${pieceSvg(id)}<span>${NAMES[id].name}<br>${NAMES[id].kind}</span></li>`).join('')}</ul>
          <p class="rc-tiny ry-c">공부한 날·시간대·한 번에 한 시간으로 고른 말이에요</p>` });
      }
    }
    // 9 퀸 승급 · 한 장 요약
    const cells = [
      ['공부한 날', `${r.studied}일`],
      r.short ? ['공부한 날 평균', fm(r.avg)] : ['가장 긴 연속', `${r.streak.days}일`],
      r.short ? ['함께한 날', `${r.span}일`] : ['가장 많이 한 과목', esc(r.topSubject.name)],
      r.piece ? ['올해의 말', esc(r.piece.name)] : ['체스로 치면', `${r.games}판`],
    ];
    out.push({ cls: 'ry-pg ry-last', onShow: promote, html: `<div class="ry-fin">
        <div class="ry-crown"><span class="ry-from">${pieceSvg('pawn')}</span><span class="ry-to">${pieceSvg('queen')}</span></div>
        <h2>${yr} 나의 기보</h2><p class="ry-r">${md(r.from)} ~ ${untilEnd ? '12월 31일' : md(r.to)} · ${r.span}일</p>
        <div class="ry-tot">${fm(r.total)}</div>
        <ul class="ry-grid">${cells.map(([l, v]) => `<li>${l}<b>${v}</b></li>`).join('')}</ul>
        <p class="ry-sl">${yr + 1}년에도 한 칸씩 전진.</p>
        <div class="rc-btns"><button type="button" class="rc-btn pr" data-ry="share">공부 인증 이미지 만들기</button>
          <div class="ry-btns2"><button type="button" class="rc-btn" data-recap="restart">처음부터</button><button type="button" class="rc-btn" data-recap="close">닫기</button></div></div>
      </div>` });
    return out;
  }

  // 공부한 날 달력: 주마다 한 줄(월~일). 10주가 넘으면 GitHub처럼 주마다 한 칸(세로 7칸)
  function calendar(r) {
    const first = r.days[0], pad = first.wd;
    const cells = [];
    for (let i = 0; i < pad; i++) cells.push(null);
    r.days.forEach((d) => cells.push(d));
    while (cells.length % 7) cells.push(null);
    const weeks = cells.length / 7;
    const inRun = (k) => r.streak.days > 0 && k >= r.streak.from && k <= r.streak.to;
    const cell = (d) => (d ? `<i class="l${d.level}${inRun(d.key) ? ' run' : ''}" title="${md(d.key)} ${d.minutes ? fm(d.minutes) : '쉼'}"></i>` : '<i class="no"></i>');
    if (weeks <= 10) {
      let h = '<div class="ry-cal" role="img" aria-label="공부한 날 달력"><span></span>' + WD.map((w) => `<span class="wd">${w}</span>`).join('');
      for (let w = 0; w < weeks; w++) {
        const row = cells.slice(w * 7, w * 7 + 7);
        const firstOfMonth = row.find((d) => d && (d.key.endsWith('-01') || d === first));
        h += `<span class="mo">${firstOfMonth ? +firstOfMonth.key.slice(5, 7) + '월' : ''}</span>` + row.map(cell).join('');
      }
      return h + '</div>';
    }
    let h = `<div class="ry-cal wide" role="img" aria-label="공부한 날 달력" style="grid-template-columns:repeat(${weeks},1fr)">`;
    for (let d = 0; d < 7; d++) for (let w = 0; w < weeks; w++) h += cell(cells[w * 7 + d]);
    return h + '</div>';
  }

  // 마지막 장: 폰이 퀸으로 승급
  function promote(pg) {
    const c = pg.querySelector('.ry-crown');
    if (!c) return;
    c.classList.remove('go');
    void c.offsetWidth;
    c.classList.add('go');
  }

  /* ---------- 열기 ---------- */
  let current = null;
  function open(y, opts) {
    opts = opts || {};
    const st = App.store.get();
    const r = Core.year(st, y, App.now());
    if (r.empty) { App.toast(`${y}년 공부 기록이 아직 없어요`); return false; }
    current = r;
    root.Recap.play({ id: 'year', title: `${y} 나의 기보 · 올해 리캡`, label: `${y} 나의 기보, 올해 공부 리캡`, pages: pages(r), start: opts.start || 0 });
    mark('seen', y);
    if (r.to === y + '-12-31') mark('full', y); // 12월 31일부터 연 것 = 한 해를 다 채운 리캡
    renderHome();
    return true;
  }

  doc.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-ry]');
    if (!b) return;
    const k = b.dataset.ry;
    if (k === 'share') {
      const r = current;
      if (!r) return;
      root.Recap.close();
      App.openShare({ name: `studypromotion-${r.year}-recap.png`, render: () => renderYear(r) });
    } else if (k === 'open') open(+b.dataset.year);
    else if (k === 'hide') {
      const y = +b.dataset.year;
      mark('hide', y);
      renderHome();
      App.toast('홈에서 리캡 칸을 뺐어요. 통계 탭에서 다시 볼 수 있어요', { action: '되돌리기', onAction: () => { unmark('hide', y); renderHome(); } });
    }
  });

  /* ---------- 홈 칸 · 통계 탭 ---------- */
  // 지금 보여 줄 리캡: { year, home } (그해 기록이 없으면 null)
  function now() {
    const w = Core.yearWindow(App.now());
    const st = App.store.get();
    const y0 = w.year + '-01-01', y1 = w.year + '-12-31';
    const any = (st.sessions || []).some((s) => s && s.endedAt && +s.minutes > 0 && (() => { const k = Stats.dayKey(s.endedAt); return k >= y0 && k <= y1; })());
    return any ? w : null;
  }

  function renderHome() {
    const w = now();
    const show = !!(w && w.home && !has('hide', w.year));
    let strip = doc.getElementById('yr-strip');
    if (!show) { if (strip) strip.hidden = true; return; }
    if (!strip) {
      const tag = doc.querySelector('#view-home > .tagline');
      if (!tag) return;
      strip = doc.createElement('div');
      strip.id = 'yr-strip';
      strip.className = 'yr-strip';
      tag.after(strip);
    }
    strip.hidden = false;
    const seen = has('seen', w.year), full = has('full', w.year);
    // 12월 중: 지금까지 리캡(폰) · 12월 31일부터: 다 채운 리캡(열어 보면 퀸)
    const [title, sub] = w.early
      ? [seen ? '' : '가 왔어요', seen ? '12월 31일까지 날마다 채워져요' : '지금까지 올해 공부를 돌아봐요']
      : full ? ['', '올해 공부 리캡 다시 보기']
        : seen ? [' 완성', '한 해를 다 채운 리캡이에요']
          : ['가 왔어요', '올해 공부를 장마다 돌아봐요'];
    strip.innerHTML = `<button class="yr-go" type="button" data-ry="open" data-year="${w.year}"><span class="yr-pc">${pieceSvg(full ? 'queen' : 'pawn')}</span>` +
      `<span class="yr-t"><b>${w.year} 나의 기보${title}</b><small>${sub}</small></span><span class="yr-btn">보기</span></button>` +
      `<button class="icon-btn yr-x" type="button" data-ry="hide" data-year="${w.year}" aria-label="리캡 칸 숨기기" title="숨기기"><svg class="ic" aria-hidden="true"><use href="#i-x"/></svg></button>`;
    setTimeout(maybeAuto, 1800);
  }

  function renderStats() {
    const w = now();
    let box = doc.getElementById('yr-stats');
    if (!w) { if (box) box.hidden = true; return; }
    if (!box) {
      const h = doc.querySelector('#view-stats > h1');
      if (!h) return;
      box = doc.createElement('button');
      box.type = 'button';
      box.id = 'yr-stats';
      box.className = 'yr-stats';
      h.after(box);
    }
    box.hidden = false;
    box.dataset.ry = 'open';
    box.dataset.year = w.year;
    box.innerHTML = `<span class="yr-pc">${pieceSvg(w.early ? 'pawn' : 'queen')}</span><span class="yr-t"><b>${w.year} 나의 기보</b><small>${w.early ? '지금까지 올해 공부 · 날마다 채워져요' : '올해 공부 리캡 다시 보기'}</small></span><span class="yr-arrow" aria-hidden="true">›</span>`;
  }

  // 홈 칸이 보이는 때(12월 1일 ~ 1월 31일) 처음 한 번은 저절로 띄운다. 12월에 이미 열어 봤으면 12월 31일에 다시 띄우지 않는다
  // (2026-12-22 사용자 '업데이트 받자마자 한 번 열기'). 다른 창이 떠 있으면 다음에.
  function maybeAuto() {
    const w = now();
    if (!w || !w.home || has('seen', w.year) || has('hide', w.year)) return;
    if (App.view !== 'home' || doc.hidden) return;
    if (navigator.webdriver && !/[?&]yrauto\b/.test(location.search)) return;
    if (doc.querySelector('.ask-backdrop:not([hidden]), .splash, .story, .promo, #ot, #recap-dlg, #share-dlg:not([hidden])')) return;
    open(w.year);
  }

  // 미리 보기: ?yearrecap → 지금 해의 '지금까지' 리캡 (12월 31일 전에도)
  if (/[?&]yearrecap\b/.test(location.search)) {
    setTimeout(() => { const y = +Stats.dayKey(App.now()).slice(0, 4); const w = Core.yearWindow(App.now()); open(w.home ? w.year : y); }, 900);
  }

  /* ---------- 공부 인증 이미지 (1080×1920) ---------- */
  const W = 1080, H = 1920, X0 = 96, X1 = W - 96;
  const FONT = '"Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';
  const C = { bg: '#0a0a0a', text: '#f5f5f5', sub: '#a3a3a3', faint: '#6b6b6b', cell: '#1c1c1c', accent: '#04becd' };
  const font = (size, weight) => `${weight || 500} ${size}px ${FONT}`;
  function rrect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function text(ctx, s, x, y, size, weight, color, align) {
    ctx.font = font(size, weight); ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(s, x, y);
    return ctx.measureText(s).width;
  }
  function fit(ctx, s, max) {
    if (ctx.measureText(s).width <= max) return s;
    while (s.length > 1 && ctx.measureText(s + '…').width > max) s = s.slice(0, -1);
    return s + '…';
  }
  function drawPiece(ctx, id, x, y, size, color) {
    const p = (P && P[id]) || (P && P.pawn);
    if (!p) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(size / 20, size / 20); ctx.fillStyle = color;
    p.parts.forEach((d) => ctx.fill(new Path2D(d), 'evenodd'));
    ctx.restore();
  }
  function accent() {
    try { const v = getComputedStyle(doc.documentElement).getPropertyValue('--accent').trim(); if (/^#[0-9a-f]{6}$/i.test(v)) return v; } catch (e) { /* 무시 */ }
    return '#04becd';
  }
  const alpha = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${a})`;

  async function renderYear(r) {
    C.accent = accent();
    const canvas = doc.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const subs = r.subjects.filter((s) => s.id !== '__rest').slice(0, 4);
    const all = [subs.map((s) => s.name).join(''), (r.topSubject && r.topSubject.name) || '', '스터디 프로모션나의 기보올해 쌓은 공부 시간공부한 날가장 긴 연속가장 많이 한 과목올해의 말체스로 치면함께한 날 중 일 공부평균년에도 한 칸씩 전진과목별공부한 날 달력폰나이트비숍룩퀸판일시간분0123456789~·.월화수목금토'].join('');
    if (doc.fonts && doc.fonts.load) {
      try {
        await Promise.race([
          Promise.all([doc.fonts.load(font(40, 500), all), doc.fonts.load(font(200, 800), '0123456789'), doc.fonts.load(font(64, 800), all)]),
          new Promise((res) => setTimeout(res, 3000)),
        ]);
      } catch (e) { /* 시스템 글꼴로 */ }
    }
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 18; i++) { ctx.fillStyle = i % 2 ? '#141414' : '#0f0f0f'; ctx.fillRect(i * 60, 0, 60, 24); }

    // 머리: 퀸 + 앱 이름 + 기간
    ctx.fillStyle = C.cell; rrect(ctx, X0, 96, 88, 88, 20); ctx.fill();
    drawPiece(ctx, 'queen', X0 + 14, 108, 60, '#ffffff');
    text(ctx, '스터디 프로모션', X0 + 112, 154, 40, 700, C.text);
    ctx.font = font(32, 500);
    const range = `${md(r.from)} ~ ${r.to === r.year + '-12-31' ? '12월 31일' : md(r.to)}`;
    text(ctx, fit(ctx, range, 420), X1, 154, 32, 500, C.sub, 'right');

    // 큰 글씨: 2026 나의 기보 + 공부 시간
    let y = 300;
    text(ctx, `${r.year} 나의 기보`, X0, y, 54, 800, C.text);
    text(ctx, '올해 쌓은 공부 시간', X0, y + 66, 34, 600, C.accent);
    y += 260;
    const min = Math.round(r.total), h = Math.floor(min / 60), m = min % 60;
    let cx = X0 - 6;
    const part = (s, isNum) => { const w = text(ctx, s, cx, y, isNum ? 190 : 70, isNum ? 800 : 700, isNum ? C.text : C.sub); cx += w + (isNum ? 10 : 30); };
    if (h) { part(String(h), 1); part('시간', 0); }
    if (m || !h) { part(String(m), 1); part('분', 0); }
    y += 70;
    text(ctx, `함께한 ${r.span}일 중 ${r.studied}일 공부 · 그날마다 평균 ${fm(r.avg)}`, X0, y, 34, 600, C.sub);

    // 네 칸
    y += 50;
    const gap = 20, tw = (X1 - X0 - gap) / 2, th = 140;
    const cells = [
      [`${r.studied}일`, '공부한 날'],
      [`${r.streak.days}일`, '가장 긴 연속'],
      [r.topSubject ? r.topSubject.name : '-', '가장 많이 한 과목'],
      r.piece ? [r.piece.name, `올해의 말 · ${r.piece.kind}`] : [`${r.games}판`, '체스로 치면 (한 판 30분)'],
    ];
    cells.forEach(([v, l], i) => {
      const x = X0 + (i % 2) * (tw + gap), ty = y + Math.floor(i / 2) * (th + gap);
      ctx.fillStyle = C.cell; rrect(ctx, x, ty, tw, th, 28); ctx.fill();
      let vx = x + 36;
      if (i === 3 && r.piece) { drawPiece(ctx, r.piece.id, x + 30, ty + 26, 66, C.accent); vx = x + 108; }
      ctx.font = font(64, 800);
      text(ctx, fit(ctx, v, tw - (vx - x) - 30), vx, ty + 80, 62, 800, i === 0 ? C.accent : C.text);
      text(ctx, l, x + 36, ty + 120, 30, 500, C.sub);
    });
    y += th * 2 + gap;

    // 공부한 날 달력 (주마다 한 칸, 세로 7칸)
    y += 80;
    text(ctx, '공부한 날 달력', X0, y, 34, 600, C.sub);
    y += 30;
    const pad = r.days[0].wd;
    const list = new Array(pad).fill(null).concat(r.days);
    while (list.length % 7) list.push(null);
    const weeks = list.length / 7;
    const g = weeks > 20 ? 3 : 6;
    const sz = Math.min(32, Math.floor((X1 - X0 - (weeks - 1) * g) / weeks));
    const gx = X0 + (X1 - X0 - (weeks * sz + (weeks - 1) * g)) / 2;
    const lv = ['#1c1c1c', alpha(C.accent, 0.28), alpha(C.accent, 0.5), alpha(C.accent, 0.75), C.accent];
    for (let w = 0; w < weeks; w++) for (let d = 0; d < 7; d++) {
      const c = list[w * 7 + d];
      if (!c) continue;
      ctx.fillStyle = lv[c.level];
      rrect(ctx, gx + w * (sz + g), y + d * (sz + g), sz, sz, Math.max(2, sz * 0.2)); ctx.fill();
    }
    y += 7 * sz + 6 * g;

    // 과목별
    if (subs.length) {
      y += 80;
      text(ctx, '과목별', X0, y, 34, 600, C.sub);
      y += 30;
      const sum = subs.reduce((a, s) => a + s.minutes, 0) || 1;
      ctx.save(); rrect(ctx, X0, y, X1 - X0, 28, 14); ctx.clip();
      let sx = X0;
      subs.forEach((s) => { const w = ((X1 - X0) * s.minutes) / sum; ctx.fillStyle = safeColor(s.color); ctx.fillRect(sx, y, w + 1, 28); sx += w; });
      ctx.restore();
      y += 28 + 22;
      const gutter = 64, colW = (X1 - X0 - gutter) / 2;
      subs.forEach((s, i) => {
        const x = X0 + (i % 2) * (colW + gutter), ty = y + Math.floor(i / 2) * 60 + 40;
        ctx.fillStyle = safeColor(s.color); ctx.beginPath(); ctx.arc(x + 12, ty - 12, 12, 0, Math.PI * 2); ctx.fill();
        ctx.font = font(34, 500);
        const t = fm(s.minutes), tw2 = ctx.measureText(t).width;
        ctx.font = font(36, 600);
        text(ctx, fit(ctx, s.name, colW - tw2 - 64), x + 36, ty, 36, 600, C.text);
        text(ctx, t, x + colW, ty, 34, 500, C.sub, 'right');
      });
    }

    // 발: 끝 칸에서 퀸으로 승급한 폰
    const sq = 60, tx = (W - sq * 8) / 2, ty = H - 220;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#1c1c1c' : '#262626'; ctx.fillRect(tx + i * sq, ty, sq, sq);
      ctx.fillStyle = alpha(C.accent, 0.28); ctx.fillRect(tx + i * sq, ty, sq, sq);
    }
    ctx.fillStyle = C.accent; ctx.fillRect(tx + 7 * sq, ty, sq, sq);
    drawPiece(ctx, 'queen', tx + 7 * sq + 8, ty + 8, sq - 16, '#ffffff');
    text(ctx, `${r.year + 1}년에도 한 칸씩 전진.`, W / 2, H - 76, 32, 500, C.faint, 'center');
    return canvas;
  }

  root.RecapYear = { open, renderHome, renderStats, pages, renderYear, maybeAuto, clock, hourRange };
  // 앱이 첫 화면을 그릴 때는 이 파일이 아직 없었으므로 지금 한 번 그린다
  if (App.view === 'home') renderHome();
  else if (App.view === 'stats') renderStats();
})(typeof window !== 'undefined' ? window : globalThis);
