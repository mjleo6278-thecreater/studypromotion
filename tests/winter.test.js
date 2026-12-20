// 겨울방학 모드·겨울 시즌 (v5.0): 계산 (js/winter.js의 순수 함수)
const test = require('node:test');
const assert = require('node:assert');
const W = require('../js/winter.js');

// 그날 h시 m분에 끝난 기록 (분)
const at = (key, h, m) => new Date(`${key}T${String(h).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}:00`).getTime();
const rec = (key, min, o) => Object.assign({ id: key + min + Math.random(), subjectId: 's1', minutes: min, endedAt: at(key, (o && o.h) || 20) }, o);
const S = { id: 't', start: '2026-12-28', end: '2027-03-01' }; // 64일

test('날짜 계산', () => {
  assert.strictEqual(W.addDay('2026-12-31', 1), '2027-01-01');
  assert.strictEqual(W.daysBetween('2027-01-01', '2027-03-01'), 59);
  assert.strictEqual(W.mondayOf('2026-12-28'), '2026-12-28'); // 월요일
  assert.strictEqual(W.mondayOf('2027-01-03'), '2026-12-28'); // 일요일 → 그 주 월요일
  assert.strictEqual(W.dayList('2027-02-27', '2027-03-01').join(), '2027-02-27,2027-02-28,2027-03-01');
  assert.strictEqual(W.seasonDays(S), 64);
});

test('방학 설정: 틀린 값은 버리고, 등교일은 방학 안의 날만', () => {
  assert.strictEqual(W.vacOf({}), null);
  assert.strictEqual(W.vacOf({ vac: { start: '2027-03-01', end: '2027-01-01' } }), null, '끝이 시작보다 빠름');
  assert.strictEqual(W.vacOf({ vac: { start: 'x', end: '2027-01-01' } }), null);
  const v = W.vacOf({ vac: { start: '2027-01-01', end: '2027-03-01', school: ['2027-01-18', '2026-12-30', 'bad', '2027-01-18'], goal: 480 } });
  assert.deepStrictEqual(v.school, ['2027-01-18']);
  assert.strictEqual(v.back, '2027-03-02');
  assert.strictEqual(v.days, 60);
  assert.strictEqual(v.morning, 540);
});

test('추천 방학(대일외고): 1/1~3/1, 등교일 5일', () => {
  const v = W.vacOf({ vac: { start: W.SCHOOL.start, end: W.SCHOOL.end, school: W.SCHOOL.school } });
  assert.strictEqual(v.days, 60);
  assert.strictEqual(v.school.length, 5);
});

test('그날의 하루 목표: 방학 → 방학 목표, 등교일 → 등교일 목표(없으면 방학 목표의 3분의 2), 그 밖 → 평소 목표', () => {
  const set = { dailyGoalMin: 120, vac: { start: '2027-01-01', end: '2027-03-01', school: ['2027-01-18'], goal: 480 } };
  assert.strictEqual(W.goalFor(set, '2026-12-31'), 120);
  assert.strictEqual(W.goalFor(set, '2027-01-05'), 480);
  assert.strictEqual(W.goalFor(set, '2027-01-18'), 320); // 480의 3분의 2
  assert.strictEqual(W.goalFor(set, '2027-03-02'), 120);
  set.vac.schoolGoal = 90;
  assert.strictEqual(W.goalFor(set, '2027-01-18'), 90);
  delete set.vac.goal;
  assert.strictEqual(W.goalFor(set, '2027-01-05'), 120, '방학 목표를 안 정하면 평소 목표');
});

test('방학 어디쯤', () => {
  const v = W.vacOf({ vac: { start: '2027-01-01', end: '2027-03-01' } });
  assert.deepStrictEqual(W.vacPhase(v, '2026-12-19'), { phase: 'before', dLeft: 13, day: 0, pct: 0 });
  const on = W.vacPhase(v, '2027-01-31');
  assert.strictEqual(on.phase, 'on');
  assert.strictEqual(on.day, 31);
  assert.strictEqual(on.dLeft, 30, '개학(3/2)까지');
  assert.strictEqual(W.vacPhase(v, '2027-03-02').phase, 'after');
});

test('등급 표: 하루 2·4·6·8시간 꼴 × 시즌 날 수 × 90%', () => {
  const t = W.tierTable(S);
  assert.deepStrictEqual(t.map((x) => x.name), ['폰', '나이트', '비숍', '룩', '퀸']);
  assert.deepStrictEqual(t.map((x) => x.min / 60), [0, 115, 230, 346, 461]);
  // 60일 시즌이면 108·216·324·432시간 (사용자에게 보여 준 예)
  assert.deepStrictEqual(W.tierTable({ start: '2027-01-01', end: '2027-03-01' }).map((x) => x.min / 60), [0, 108, 216, 324, 432]);
  assert.strictEqual(W.tierOf(0, S).tier.id, 'pawn');
  assert.strictEqual(W.tierOf(115 * 60 - 1, S).tier.id, 'pawn');
  assert.strictEqual(W.tierOf(115 * 60, S).tier.id, 'knight');
  const q = W.tierOf(461 * 60, S);
  assert.strictEqual(q.tier.id, 'queen');
  assert.strictEqual(q.next, null);
  assert.strictEqual(q.pct, 100);
  const mid = W.tierOf(115 * 60 + 57.5 * 60, S);
  assert.strictEqual(mid.next.id, 'bishop');
  assert.strictEqual(mid.pct, 50);
});

test('시즌 기록: 등급엔 직접 기록도, 순위엔 잰 기록만. 시즌 밖 기록은 빼고 하루 24시간까지', () => {
  const state = { settings: {}, sessions: [
    rec('2026-12-27', 300), // 시즌 전
    rec('2026-12-28', 60, { kind: 'stopwatch' }),
    rec('2026-12-28', 120, { manual: true }),
    rec('2026-12-29', 50, { kind: 'done', manual: true }),
    rec('2026-12-29', 25), // 집중 타이머
    rec('2026-12-30', 30, { lock: true }), // 잠금 타이머
    rec('2026-12-31', 1500, { kind: 'stopwatch' }), // 24시간이 넘는 날
  ] };
  const s = W.seasonStats(state, '2026-12-31', S);
  assert.strictEqual(s.total, 60 + 120 + 50 + 25 + 30 + 1440);
  assert.strictEqual(s.ranked, 60 + 25 + 30 + 1440);
  assert.deepStrictEqual(s.rankDays, { '2026-12-28': 60, '2026-12-29': 25, '2026-12-30': 30, '2026-12-31': 1440 });
  assert.strictEqual(W.seasonStats(state, '2026-12-20', S).phase.phase, 'before');
});

test('주간 도전 과제: 주마다 3개, 짧은 주는 목표를 줄인다', () => {
  assert.strictEqual(W.weekCount(S), 10); // 12/28 주 ~ 3/1 주
  assert.deepStrictEqual(W.challengeIds(0), ['big3', 'days7', 'cards300']);
  assert.deepStrictEqual(W.challengeIds(1), ['timer15', 'morning2', 'subj4']);
  const state = { settings: { dailyGoalMin: 60 }, reviewLog: [], sessions: [] };
  const last = W.week(state, 9, '2027-03-01', S); // 3/1 하루뿐인 주
  assert.deepStrictEqual(last.days, ['2027-03-01']);
  last.list.forEach((c) => assert.ok(c.target >= 1 && (c.unit !== 'day' || c.target <= 1), c.id + ' ' + c.target));
  const full = W.week(state, 1, '2027-01-10', S);
  assert.strictEqual(full.days.length, 7);
  assert.deepStrictEqual(full.list.map((c) => c.target), [900, 2, 4]);
});

test('주간 도전 과제: 기록에서 계산 (날마다 30분, 아침 9시 전 시작, 카드 복습)', () => {
  const days = W.dayList('2026-12-28', '2027-01-03');
  const sessions = days.map((k) => rec(k, 200, { kind: 'stopwatch', endedAt: at(k, 11, 0) })); // 7시 40분에 시작해 11시에 끝
  const reviewLog = Array.from({ length: 300 }, (_, i) => ({ cardId: 'c', grade: 3, at: at('2026-12-30', 10, i % 50) }));
  const state = { settings: { dailyGoalMin: 120 }, sessions, reviewLog };
  const w0 = W.week(state, 0, '2027-01-03', S);
  assert.deepStrictEqual(w0.list.map((c) => [c.id, c.value, c.done]), [['big3', 3, true], ['days7', 7, true], ['cards300', 300, true]]);
  assert.strictEqual(w0.stamps, 3);
  const w1 = W.week({ settings: {}, reviewLog: [], sessions: [rec('2027-01-04', 200, { kind: 'stopwatch', endedAt: at('2027-01-04', 11, 0) }), rec('2027-01-05', 60, { endedAt: at('2027-01-05', 3, 0) })] }, 1, '2027-01-05', S);
  const morning = w1.list.find((c) => c.id === 'morning2');
  assert.strictEqual(morning.value, 1, '새벽 2시 시작은 아침이 아님');
  assert.strictEqual(W.stamps(state, '2027-01-03', S).got, 3);
  assert.strictEqual(W.stamps(state, '2027-01-03', S).max, 30);
});

test('방학 돌아보기: 합계·공부한 날·목표 채운 날·아침 도장·가장 긴 연속·과목 순', () => {
  const settings = { dailyGoalMin: 60, vac: { start: '2027-01-01', end: '2027-03-01', goal: 120, school: ['2027-01-03'] } };
  const sessions = [
    rec('2027-01-01', 130, { endedAt: at('2027-01-01', 10, 30) }), // 8:20 시작 → 아침 도장
    rec('2027-01-02', 60, { subjectId: 's2' }),
    rec('2027-01-03', 80, { subjectId: 's2' }), // 등교일 목표 80분(120의 3분의 2) → 채움
    rec('2027-01-05', 30, { manual: true }),
  ];
  const r = W.review({ sessions }, settings, '2027-01-01', '2027-01-05');
  assert.strictEqual(r.total, 300);
  assert.strictEqual(r.days, 4);
  assert.strictEqual(r.goalDays, 2);
  assert.strictEqual(r.morningDays, 1);
  assert.strictEqual(r.streak, 3);
  assert.deepStrictEqual(r.best, { key: '2027-01-01', min: 130 });
  assert.deepStrictEqual(r.subjects.map((x) => x.id), ['s1', 's2']);
  assert.strictEqual(r.avg, 60);
});

test('방학 목표 시험: vac 표시가 있는 가장 최근 시험', () => {
  assert.strictEqual(W.vacExam({ exams: [{ id: 'a' }] }), null);
  assert.strictEqual(W.vacExam({ exams: [{ id: 'a', vac: true, createdAt: 1 }, { id: 'b', vac: true, createdAt: 2 }] }).id, 'b');
});
