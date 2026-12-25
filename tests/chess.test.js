/* 체스 규칙 (js/chess.js, v5.3 한 수 대국): 널리 알려진 '둘 수 있는 수의 개수'(perft)와 맞는지, 끝나는 경우, 추천 수 */
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/chess.js');

function perft(g, d) { const l = C.moves(g); if (d === 1) return l.length; let n = 0; for (const m of l) n += perft(C.apply(g, m), d - 1); return n; }
const play = (list, from) => { let g = C.parse(from || C.START); const keys = [C.key(g)]; for (const s of list) { const m = C.find(g, s); assert.ok(m, s); g = C.apply(g, m); keys.push(C.key(g)); } return { g, keys }; };

test('둘 수 있는 수의 개수가 표준 값과 같다 (캐슬링·앙파상·승급·핀 포함)', () => {
  const T = [
    [C.START, [20, 400, 8902]],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ];
  for (const [f, want] of T) want.forEach((n, i) => assert.equal(perft(C.parse(f), i + 1), n, f + ' ' + (i + 1)));
});
test('판을 글로 바꿨다 다시 읽어도 같다', () => {
  for (const f of [C.START, 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 'rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 3']) assert.equal(C.fen(C.parse(f)), f);
});
test('끝나는 경우: 체크메이트·스테일메이트·말 부족·50수·세 번 되풀이', () => {
  const a = play(['f2f3', 'e7e5', 'g2g4', 'd8h4']);
  assert.equal(C.over(a.g, a.keys), 'mate');
  assert.equal(C.over(C.parse('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')), 'stale');
  assert.equal(C.over(C.parse('7k/8/6K1/8/8/8/8/6N1 b - - 0 1')), 'dead');
  assert.equal(C.over(C.parse('7k/8/6K1/8/8/8/8/6R1 w - - 100 80')), 'fifty');
  const r = play(['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1']);
  assert.equal(C.over(r.g, r.keys), null);
  const r2 = play(['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']);
  assert.equal(C.over(r2.g, r2.keys), 'rep');
});
test('틀린 수는 거절', () => {
  const g = C.parse(C.START);
  for (const s of ['e2e5', 'e7e5', 'a1a3', 'x', '', null, 'e2e4q', 'e1g1']) assert.equal(C.find(g, s), null);
});
test('추천 수: 메이트를 찾고, 공짜 말을 잡고, 처음에는 말이 되는 수 3개', () => {
  assert.equal(C.uci(C.suggest(C.parse('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'), 3)[0].m), 'd1d8');
  assert.equal(C.uci(C.suggest(C.parse('rnb1kbnr/pppp1ppp/8/4p1q1/4P3/3P4/PPP2PPP/RNBQKBNR w KQkq - 1 3'), 3)[0].m), 'c1g5');
  const t = Date.now(), s = C.suggest(C.parse(C.START), 3);
  assert.equal(s.length, 3);
  assert.ok(Date.now() - t < 3000);
  console.log(s.map((x) => C.uci(x.m) + ' ' + x.s).join(', '), Date.now() - t + 'ms');
  const k = Date.now(); C.suggest(C.parse('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 3); console.log('복잡한 자리', Date.now() - k + 'ms');
});
