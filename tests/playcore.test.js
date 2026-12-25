/* 겨울 활동 계산 (js/playcore.js, v5.3): 겨울학교 교시·출석, 체스 시계 셈, 대국용 공부 시간 */
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/playcore.js');
const at = (h, m, d) => new Date(2027, 0, d || 5, h, m || 0).getTime();
const H = 3600000, M = 60000;
const ses = (a, b, more) => Object.assign({ minutes: Math.round((b - a) / M), endedAt: b, kind: 'stopwatch' }, more);

test('시간표: 수업 8교시, 겹치지 않고 80분씩', () => {
  assert.equal(P.CLASSES.length, 8);
  P.PERIODS.forEach((p, i) => { assert.ok(p.to > p.from); if (i) assert.ok(p.from >= P.PERIODS[i - 1].to); if (p.k === 'class') assert.equal(p.to - p.from, 80); });
});
test('지금 몇 교시인지: 등교 전·수업·쉬는 시간·점심·하교', () => {
  const f = (h, m) => { const s = P.schoolNow(at(h, m)); return [s.phase, s.cur && s.cur.id, s.next && s.next.id, Math.round((s.cur ? s.left : s.till) / M)]; };
  assert.deepEqual(f(7, 0), ['before', null, 'p1', 70]);
  assert.deepEqual(f(8, 10), ['class', 'p1', 'p2', 80]);
  assert.deepEqual(f(9, 30), ['break', null, 'p2', 10]);
  assert.deepEqual(f(12, 30), ['meal', 'lunch', 'p4', 60]);
  assert.deepEqual(f(22, 0), ['after', null, null, 0]);
});
test('출석: 교시의 절반(40분) 넘게 재면 출석, 직접 기록은 안 셈', () => {
  const l = [ses(at(8, 10), at(8, 50)), ses(at(9, 40), at(10, 10)), ses(at(11, 10), at(12, 30), { manual: true })];
  const a = P.attendance(l, { from: at(13, 30), to: at(14, 0) }, at(14, 0));
  assert.deepEqual(a.map((x) => x.state), ['ok', 'miss', 'miss', 'now', 'ahead', 'ahead', 'ahead', 'ahead']);
  assert.equal(P.attendance(l, { from: at(13, 30), to: at(14, 10) }, at(14, 10))[3].state, 'ok');
});
test('체스 시계: 공부 + 쉼 + 세운 시간 = 하루', () => {
  const l = [ses(at(9), at(11)), ses(at(10), at(11, 30)), ses(at(14), at(15), { manual: true })];
  const d = P.clockDay({ s: at(8), p: [[at(12), at(13)]] }, l, null, at(15));
  assert.deepEqual([d.study / H, d.pause / H, d.rest / H], [2.5, 1, 3.5]);
  assert.deepEqual([d.side, d.res, d.over], ['rest', 'lose', false]);
});
test('체스 시계: 재는 중이면 공부 쪽이 가고, 세워 두면 아무 쪽도 안 간다', () => {
  assert.equal(P.clockDay({ s: at(8) }, [], { from: at(9), to: at(10) }, at(10)).side, 'study');
  const d = P.clockDay({ s: at(8), p: [[at(9), 0]] }, [], null, at(12));
  assert.deepEqual([d.side, d.paused, d.rest / H, d.pause / H], [null, true, 1, 3]);
});
test('체스 시계: 끝내기를 안 누른 지난 날은 마지막 공부까지만, 끝난 날은 끝낸 때까지', () => {
  const l = [ses(at(9), at(12))];
  const d = P.clockDay({ s: at(8) }, l, null, at(9, 0, 6), at(0, 0, 6));
  assert.deepEqual([d.study / H, d.rest / H, d.res, d.over], [3, 1, 'win', true]);
  assert.equal(P.clockDay({ s: at(8), e: at(22) }, l, null, at(23)).rest / H, 11);
  assert.equal(P.clockDay({ s: at(8), e: at(8, 5) }, [], null, at(9)).res, null);
});
test('대국 공부 시간: 시작한 뒤 몫만, 겹치면 한 번, 직접 기록은 빼고', () => {
  const l = [ses(at(9), at(10)), ses(at(9, 30), at(10, 30)), ses(at(11), at(12), { manual: true })];
  assert.equal(P.measuredSince(l, at(9, 15), at(13)), 75);
});
