// 하루 공부 리캡 계산 (v5.1): 공부 시간·비교, 과목별, 하루 흐름, 해낸 것, 연속일, 한마디
const test = require('node:test');
const assert = require('node:assert');
const Stats = require('../js/stats.js');
const RecapCore = require('../js/recapcore.js');

const at = (d, h, m) => new Date(2026, 11, d, h, m || 0).getTime(); // 2026년 12월 d일 h시 m분
const subjects = [{ id: 'ma', name: '수학', color: '#4a7fd4' }, { id: 'en', name: '영어', color: '#3fa774' }];
const focus = (d, h, m, min, sub) => ({ id: 'f' + d + h + m, subjectId: sub, minutes: min, endedAt: at(d, h, m) });
const sw = (d, h, m, min, sub) => ({ id: 'sw' + d + h + m, subjectId: sub, minutes: min, sec: min * 60, endedAt: at(d, h, m), kind: 'stopwatch' });
const base = () => ({
  subjects, settings: { dailyGoalMin: 240 }, tasks: [], topics: [], exams: [], reviewLog: [], planner: {},
  sessions: [
    focus(20, 9, 5, 25, 'ma'), focus(20, 9, 35, 25, 'ma'),
    sw(20, 19, 20, 80, 'ma'), sw(20, 21, 0, 90, 'en'),
    { id: 'lk', subjectId: 'en', minutes: 60, endedAt: at(20, 23, 0), lock: true },
    { id: 'mn', subjectId: null, minutes: 32, endedAt: at(20, 21, 0), manual: true, label: '직접 기록' },
    sw(19, 20, 0, 200, 'en'), focus(18, 10, 0, 60, 'ma'),
  ],
});

test('공부 시간·목표·어제·지난 7일 평균', () => {
  Stats.setDayStart(0);
  const r = RecapCore.day(base(), '2026-12-20');
  assert.strictEqual(r.total, 25 + 25 + 80 + 90 + 60 + 32);
  assert.strictEqual(r.goal, 240);
  assert.strictEqual(r.goalPct, Math.round((312 / 240) * 100));
  assert.strictEqual(r.yesterday, 200);
  assert.strictEqual(r.diff, 112);
  assert.strictEqual(r.avg7, Math.round(260 / 7)); // 공부 안 한 날도 0분으로
  assert.strictEqual(r.prevActive, 2);
  assert.strictEqual(r.bestOfWeek, true);
  assert.strictEqual(r.empty, false);
  // 방학 목표처럼 따로 넘긴 목표가 먼저
  assert.strictEqual(RecapCore.day(base(), '2026-12-20', { goal: 360 }).goal, 360);
});

test('과목별은 많은 순, 과목 없는 기록은 과목 없음', () => {
  const r = RecapCore.day(base(), '2026-12-20');
  assert.deepStrictEqual(r.subjects.map((s) => [s.name, s.minutes]), [['영어', 150], ['수학', 130], ['과목 없음', 32]]);
  assert.strictEqual(r.subjects[0].color, '#3fa774');
  assert.deepStrictEqual(r.subjects.map((s) => s.week), [350, 190, 32]); // 최근 7일 합계 (19일 영어 200, 18일 수학 60)
  assert.strictEqual(r.subjects.reduce((a, s) => a + s.pct, 0) >= 99, true);
});

test('하루 흐름: 첫·마지막 공부, 가장 긴 한 번, 집중 횟수, 잠금, 가장 많이 한 때', () => {
  const r = RecapCore.day(base(), '2026-12-20');
  assert.strictEqual(r.timeline.start, at(20, 8, 40));
  assert.strictEqual(r.timeline.end, at(20, 23, 0));
  assert.strictEqual(r.timeline.untimed, 32); // 시각 없는 직접 기록
  assert.deepStrictEqual([r.longest.minutes, r.longest.subject, r.longest.kind], [90, '영어', 'stopwatch']);
  assert.strictEqual(r.focusCount, 2);
  assert.strictEqual(r.lockMin, 60);
  assert.strictEqual(r.busy.name, '저녁');
  assert.strictEqual(r.timeline.segs.length, 5); // 시각 있는 기록만, 그날 것만
  assert.strictEqual(r.timeline.segs[0].from, at(20, 8, 40));
  assert.strictEqual(r.timeline.midnight, at(20, 0));
});

test('해낸 것: 그날 할 일, 그날 체크한 범위(메모·묶음 제외), 복습', () => {
  const st = base();
  st.tasks = [
    { id: 't1', title: '정적분 30문제', subjectId: 'ma', due: '2026-12-20', done: true, doneAt: at(20, 10) },
    { id: 't2', title: '듣기', subjectId: 'en', due: '2026-12-20', done: false },
    { id: 't3', title: '어제 것 오늘 끝냄', due: '2026-12-19', done: true, doneAt: at(20, 22) },
    { id: 't4', title: '내일', due: '2026-12-21', done: false },
    { id: 't5', title: '다른 날', due: '2026-12-18', done: true, doneAt: at(18, 9) },
  ];
  st.exams = [{ id: 'v', name: '겨울방학 목표', vac: true }];
  st.topics = [
    { id: 'p', examId: 'v', parentId: null, kind: 'topic', title: '수학', done: true, doneAt: at(20, 11) },
    { id: 'c1', examId: 'v', parentId: 'p', kind: 'topic', title: '1단원', done: true, doneAt: at(20, 11) },
    { id: 'c2', examId: 'v', parentId: 'p', kind: 'topic', title: '2단원', done: true, doneAt: at(19, 11) },
    { id: 'n', examId: 'v', parentId: 'p', kind: 'note', title: '메모', done: true, doneAt: at(20, 11) },
  ];
  st.reviewLog = [{ cardId: 'a', grade: 'good', at: at(20, 8) }, { cardId: 'b', grade: 'again', at: at(20, 8) }, { cardId: 'c', grade: 'easy', at: at(20, 8) }, { cardId: 'a', grade: 'good', at: at(19, 8) }];
  const r = RecapCore.day(st, '2026-12-20');
  assert.deepStrictEqual(r.tasks.map((t) => t.id).sort(), ['t1', 't2', 't3']);
  assert.strictEqual(r.tasksDone, 2);
  assert.strictEqual(r.tasksTotal, 3);
  assert.strictEqual(r.tasks[r.tasks.length - 1].id, 't2'); // 끝낸 것 먼저
  assert.strictEqual(r.topics.count, 1);
  assert.deepStrictEqual(r.topics.exams.map((e) => [e.name, e.count, e.vac]), [['겨울방학 목표', 1, true]]);
  assert.deepStrictEqual(r.review, { count: 3, again: 1, known: 2, pct: 67 });
  assert.strictEqual(r.tomorrow, 1);
  // 다음 날을 부르는 말: 오늘 본 리캡은 '내일', 어제 리캡을 오늘 보면 '오늘'
  assert.match(RecapCore.day(st, '2026-12-20', { today: '2026-12-20' }).line, /내일 할 일 1개/);
  assert.match(RecapCore.day(st, '2026-12-20', { today: '2026-12-21' }).line, /오늘 할 일 1개/);
  assert.doesNotMatch(RecapCore.day(st, '2026-12-20', { today: '2026-12-25' }).line, /할 일 1개/);
});

test('연속 학습일은 그날까지, 하루 시작 시각을 따른다', () => {
  const st = base();
  st.reviewLog = [{ cardId: 'a', grade: 'good', at: at(17, 8) }];
  assert.strictEqual(RecapCore.day(st, '2026-12-20').streak, 4); // 17(복습)·18·19·20
  assert.strictEqual(RecapCore.day(st, '2026-12-19').streak, 3);
  assert.strictEqual(RecapCore.day(st, '2026-12-16').streak, 0);
  // 새벽 4시 시작이면 21일 새벽 1시 공부는 20일 것
  Stats.setDayStart(4);
  const late = { subjects, settings: {}, sessions: [focus(21, 1, 0, 30, 'ma')] };
  assert.strictEqual(RecapCore.day(late, '2026-12-20').total, 30);
  assert.strictEqual(RecapCore.day(late, '2026-12-21').total, 0);
  Stats.setDayStart(0);
});

test('기록 없는 날은 empty, 한마디는 기록에 맞게', () => {
  const r0 = RecapCore.day({ subjects, settings: { dailyGoalMin: 120 }, sessions: [] }, '2026-12-20');
  assert.strictEqual(r0.empty, true);
  assert.strictEqual(r0.total, 0);
  assert.strictEqual(r0.longest, null);
  assert.strictEqual(r0.busy, null);
  const r = RecapCore.day(base(), '2026-12-20');
  assert.match(r.line, /목표를 1시간 12분 넘긴 날이에요/);
  const st = base();
  st.settings.dailyGoalMin = 600;
  st.sessions = st.sessions.filter((s) => s.endedAt < at(20, 0) || s.id === 'f2095');
  assert.match(RecapCore.day(st, '2026-12-20').line, /3일째 이어서 공부했어요/); // 목표는 못 채웠지만 연속일
  st.sessions = st.sessions.filter((s) => s.id === 'f2095');
  assert.match(RecapCore.day(st, '2026-12-20').line, /목표까지 9시간 35분 모자랐어요/);
  assert.throws(() => RecapCore.day(base(), '12월 20일'));
});
