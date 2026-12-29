/* 체스 규칙 (v5.3 '한 수 대국') — 계산만 하는 순수 함수
 *  앱(js/match.js)과 서버(worker/src/match.js)가 같은 파일을 쓴다. 서버도 이 파일로 둘 수 있는 수인지 확인한다.
 *  자리 번호: 0 = a8 … 7 = h8, 56 = a1 … 63 = h1.  말: 대문자 = 백, 소문자 = 흑 (P N B R Q K)
 *  판: { b [64칸, 빈칸은 ''], t 'w'|'b' 둘 차례, c 캐슬링('KQkq'), e 앙파상 칸(-1 = 없음), h 말 잡기·폰 움직임 없이 지난 수, n 몇 번째 수 }
 *  수: 'e2e4', 승급은 'e7e8q'
 */
(function (root) {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const FILES = 'abcdefgh';
  const sqName = (i) => FILES[i % 8] + (8 - Math.floor(i / 8));
  const sqOf = (s) => (/^[a-h][1-8]$/.test(s) ? FILES.indexOf(s[0]) + (8 - +s[1]) * 8 : -1);
  const isW = (p) => p !== '' && p < 'a';
  const side = (p) => (p === '' ? '' : p < 'a' ? 'w' : 'b');
  const other = (t) => (t === 'w' ? 'b' : 'w');

  function parse(fen) {
    const [bd, t, c, e, h, n] = String(fen || START).split(' ');
    const b = [];
    for (const ch of bd) {
      if (ch === '/') continue;
      if (ch >= '1' && ch <= '8') for (let i = 0; i < +ch; i++) b.push('');
      else b.push(ch);
    }
    return { b, t, c: c === '-' ? '' : c, e: e === '-' ? -1 : sqOf(e), h: +h || 0, n: +n || 1 };
  }
  function board(g) {
    let s = '';
    for (let r = 0; r < 8; r++) {
      let k = 0;
      for (let f = 0; f < 8; f++) {
        const p = g.b[r * 8 + f];
        if (!p) { k++; continue; }
        if (k) { s += k; k = 0; }
        s += p;
      }
      if (k) s += k;
      if (r < 7) s += '/';
    }
    return s;
  }
  const fen = (g) => `${board(g)} ${g.t} ${g.c || '-'} ${g.e < 0 ? '-' : sqName(g.e)} ${g.h} ${g.n}`;

  const N_STEP = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]], ALL = DIAG.concat(LINE);

  // sq 칸을 by 편이 공격하고 있나
  function attacked(b, sq, by) {
    const f = sq % 8, r = sq >> 3, w = by === 'w';
    const at = (x, y) => (x < 0 || x > 7 || y < 0 || y > 7 ? '' : b[y * 8 + x]);
    const pr = w ? r + 1 : r - 1, P = w ? 'P' : 'p'; // 백 폰은 아래(번호가 큰 줄)에서 위로 잡는다
    if (at(f - 1, pr) === P || at(f + 1, pr) === P) return true;
    const N = w ? 'N' : 'n', K = w ? 'K' : 'k', B = w ? 'B' : 'b', R = w ? 'R' : 'r', Q = w ? 'Q' : 'q';
    for (const [x, y] of N_STEP) if (at(f + x, r + y) === N) return true;
    for (const [x, y] of ALL) if (at(f + x, r + y) === K) return true;
    for (let d = 0; d < 8; d++) {
      const [x, y] = ALL[d], S = d < 4 ? B : R;
      for (let i = f + x, j = r + y; i >= 0 && i < 8 && j >= 0 && j < 8; i += x, j += y) {
        const p = b[j * 8 + i];
        if (!p) continue;
        if (p === S || p === Q) return true;
        break;
      }
    }
    return false;
  }
  const kingAt = (b, t) => b.indexOf(t === 'w' ? 'K' : 'k');
  const inCheck = (g, t) => attacked(g.b, kingAt(g.b, t || g.t), other(t || g.t));

  // 규칙대로 움직이는 수 (내 킹이 잡히는지는 아직 안 본 것). m: { f, t, p? 승급, x? 잡는 말, ep?, cs? 캐슬링 }
  function pseudo(g, capsOnly) {
    const out = [], b = g.b, me = g.t, w = me === 'w';
    const push = (f, t, more) => out.push(Object.assign({ f, t, x: b[t] }, more));
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (!p || side(p) !== me) continue;
      const f = s % 8, r = s >> 3, k = p.toLowerCase();
      if (k === 'p') {
        const d = w ? -8 : 8, last = w ? 0 : 7, home = w ? 6 : 1;
        const go = (t, more) => { if ((t >> 3) === last) for (const q of ['q', 'r', 'b', 'n']) push(s, t, Object.assign({ p: q }, more)); else push(s, t, more); };
        if (!b[s + d]) {
          if (!capsOnly || ((s + d) >> 3) === last) go(s + d);
          if (!capsOnly && r === home && !b[s + 2 * d]) push(s, s + 2 * d);
        }
        for (const x of [-1, 1]) {
          if (f + x < 0 || f + x > 7) continue;
          const t = s + d + x;
          if (b[t] && side(b[t]) !== me) go(t);
          else if (t === g.e) push(s, t, { ep: true, x: w ? 'p' : 'P' });
        }
        continue;
      }
      const steps = k === 'n' ? N_STEP : k === 'b' ? DIAG : k === 'r' ? LINE : ALL;
      const slide = k !== 'n' && k !== 'k';
      for (const [x, y] of steps) {
        for (let i = f + x, j = r + y; i >= 0 && i < 8 && j >= 0 && j < 8; i += x, j += y) {
          const t = j * 8 + i;
          if (!b[t]) { if (!capsOnly) push(s, t); } else { if (side(b[t]) !== me) push(s, t); break; }
          if (!slide) break;
        }
      }
      if (k === 'k' && !capsOnly) {
        const row = w ? 56 : 0, foe = other(me);
        if (s === row + 4 && !attacked(b, s, foe)) {
          if (g.c.includes(w ? 'K' : 'k') && !b[row + 5] && !b[row + 6] && b[row + 7] === (w ? 'R' : 'r') && !attacked(b, row + 5, foe)) push(s, row + 6, { cs: true });
          if (g.c.includes(w ? 'Q' : 'q') && !b[row + 3] && !b[row + 2] && !b[row + 1] && b[row] === (w ? 'R' : 'r') && !attacked(b, row + 3, foe)) push(s, row + 2, { cs: true });
        }
      }
    }
    return out;
  }
  const LOSE = { 56: 'Q', 63: 'K', 60: 'KQ', 0: 'q', 7: 'k', 4: 'kq' }; // 이 칸이 움직이거나 잡히면 없어지는 캐슬링
  function apply(g, m) {
    const b = g.b.slice(), p = b[m.f], w = g.t === 'w';
    b[m.t] = m.p ? (w ? m.p.toUpperCase() : m.p) : p;
    b[m.f] = '';
    if (m.ep) b[m.t + (w ? 8 : -8)] = '';
    if (m.cs) { const row = w ? 56 : 0; if (m.t > m.f) { b[row + 5] = b[row + 7]; b[row + 7] = ''; } else { b[row + 3] = b[row]; b[row] = ''; } }
    let c = g.c;
    for (const s of [m.f, m.t]) if (LOSE[s]) c = [...c].filter((x) => !LOSE[s].includes(x)).join('');
    const pawn = p.toLowerCase() === 'p';
    return { b, t: other(g.t), c, e: pawn && Math.abs(m.t - m.f) === 16 ? (m.f + m.t) / 2 : -1, h: pawn || m.x ? 0 : g.h + 1, n: g.n + (w ? 0 : 1) };
  }
  function moves(g, capsOnly) {
    return pseudo(g, capsOnly).filter((m) => { const q = apply(g, m); return !attacked(q.b, kingAt(q.b, g.t), q.t); });
  }
  const uci = (m) => sqName(m.f) + sqName(m.t) + (m.p || '');
  // 'e2e4' → 둘 수 있는 수, 아니면 null
  function find(g, s) { return typeof s === 'string' && /^([a-h][1-8]){2}[qrbn]?$/.test(s) ? moves(g).find((m) => uci(m) === s) || null : null; }

  // 되풀이를 셀 때 쓰는 자리 지문: 앙파상은 정말로 잡을 수 있을 때만 다르게 본다
  function key(g) {
    const ep = g.e >= 0 && moves(g, true).some((m) => m.ep) ? sqName(g.e) : '-';
    return `${board(g)} ${g.t} ${g.c || '-'} ${ep}`;
  }
  // 이길 수 있는 말이 양쪽 다 없음: 킹끼리 / 킹+나이트나 비숍 하나 / 같은 색 칸 비숍들만
  function dead(b) {
    const rest = [];
    b.forEach((p, i) => { if (p && p.toLowerCase() !== 'k') rest.push([p.toLowerCase(), (i + (i >> 3)) % 2]); });
    if (!rest.length) return true;
    if (rest.length === 1) return rest[0][0] === 'n' || rest[0][0] === 'b';
    return rest.every((x) => x[0] === 'b' && x[1] === rest[0][1]);
  }
  // 끝났나: 'mate'(둘 차례인 쪽이 짐) | 'stale' | 'dead' | 'fifty' | 'rep' | null.  keys: 지금까지의 자리 지문 (지금 자리 포함)
  function over(g, keys) {
    if (!moves(g).length) return inCheck(g) ? 'mate' : 'stale';
    if (dead(g.b)) return 'dead';
    if (g.h >= 100) return 'fifty';
    if (keys && keys.length) { const k = keys[keys.length - 1]; if (keys.filter((x) => x === k).length >= 3) return 'rep'; }
    return null;
  }

  /* ---------- 추천 수 (체스를 몰라도 고를 수 있게) ---------- */
  const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  // 자리 점수: 가운데로 나오면 좋고, 폰은 앞으로 갈수록 좋고, 킹은 (퀸이 있는 동안) 집 줄에 있는 편이 좋다
  function placed(k, i, w, late) {
    const f = i % 8, r = w ? 7 - (i >> 3) : i >> 3; // r: 자기 집에서 몇 줄 나왔나
    const mid = 3.5 - Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5)); // 0(가장자리)~3(가운데)
    if (k === 'p') return r * (late ? 14 : 4) + (f > 1 && f < 6 ? (r >= 2 ? 10 : 0) + (f === 3 || f === 4 ? (r >= 3 ? 16 : r === 1 ? -12 : 0) : 0) : 0);
    if (k === 'n') return mid * 14 - (r === 0 ? 16 : 0);
    if (k === 'b') return mid * 8 - (r === 0 ? 14 : 0);
    if (k === 'r') return r === 6 ? 18 : f === 3 || f === 4 ? 6 : 0;
    if (k === 'q') return late ? mid * 6 : r > 1 ? -6 : 0;
    return late ? mid * 12 : r === 0 ? (f === 6 || f === 2 ? 34 : f === 4 ? 4 : 0) : -26 * r;
  }
  function score(g) { // 둘 차례인 쪽에서 본 점수
    let s = 0, big = 0;
    for (const p of g.b) if (p && !'pPkK'.includes(p)) big += VAL[p.toLowerCase()];
    const late = big < 2600;
    for (let i = 0; i < 64; i++) { const p = g.b[i]; if (!p) continue; const w = isW(p), k = p.toLowerCase(); s += (w ? 1 : -1) * (VAL[k] + placed(k, i, w, late)); }
    return g.t === 'w' ? s : -s;
  }
  const order = (l) => l.sort((a, b) => (b.x ? VAL[b.x.toLowerCase()] + 10 : 0) + (b.p === 'q' ? 800 : 0) - (a.x ? VAL[a.x.toLowerCase()] + 10 : 0) - (a.p === 'q' ? 800 : 0));
  const MATE = 100000;
  function quiet(g, a, b, d) { // 잡는 수만 끝까지 따라가 본다
    const s = score(g);
    if (s >= b || d <= 0) return s;
    if (s > a) a = s;
    for (const m of order(pseudo(g, true))) {
      if (m.x && m.x.toLowerCase() === 'k') return MATE;
      const v = -quiet(apply(g, m), -b, -a, d - 1);
      if (v >= b) return v;
      if (v > a) a = v;
    }
    return a;
  }
  function search(g, d, a, b) {
    if (d <= 0) return quiet(g, a, b, 4);
    const l = moves(g);
    if (!l.length) return inCheck(g) ? -MATE - d : 0;
    if (g.h >= 100 || dead(g.b)) return 0;
    for (const m of order(l)) {
      const v = -search(apply(g, m), d - 1, -b, -a);
      if (v >= b) return v;
      if (v > a) a = v;
    }
    return a;
  }
  // 괜찮은 수 n개, 좋은 순서로 [{ m, s 점수 }]. 가장 좋은 수보다 폰 두 개 넘게 나쁜 수는 뺀다
  function suggest(g, n, depth) {
    const list = order(moves(g)).map((m) => { const q = apply(g, m); return { m, s: over(q) && over(q) !== 'mate' ? 0 : -search(q, depth == null ? 1 : depth, -MATE * 2, MATE * 2) }; }).sort((x, y) => y.s - x.s);
    return list.filter((x) => x.s >= list[0].s - 200).slice(0, n || 3);
  }

  const api = { START, sqName, sqOf, side, isW, other, parse, fen, board, moves, apply, find, uci, key, over, inCheck, kingAt, attacked, dead, score, suggest };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Chess = api;
})(typeof window !== 'undefined' ? window : globalThis);
