// 연말 리캡 '2026 나의 기보' 계산 (RecapCore.year, yearWindow)
const test = require('node:test');
const assert = require('node:assert');
const Stats = require('../js/stats.js');
const RecapCore = require('../js/recapcore.js');

const at = (m, d, h, mi) => new Date(2026, m - 1, d, h, mi || 0).getTime(); // 2026년 m월 d일 h시
const NOW = at(12, 31, 12);
const subjects = [
  { id: 'ma', name: '수학', color: '#4a7fd4' }, { id: 'en', name: '영어', color: '#3fa774' }, { id: 'ko', name: '국어', color: '#e86a5c' },
  { id: 'hi', name: '한국사', color: '#c99a2e' }, { id: 'sc', name: '과학', color: '#8855cc' }, { id: 'sp', name: '스페인어', color: '#cc5588' },
  { id: 'mu', name: '음악', color: '#55aacc' },
];
const empty = () => ({ subjects, sessions: [], reviewLog: [], tasks: [], topics: [], exams: [], settings: {} });
let n = 0;
const focus = (m, d, h, mi, min, sub) => ({ id: 'f' + n++, subjectId: sub, minutes: min, endedAt: at(m, d, h, mi) });
const sw = (m, d, h, mi, min, sub) => ({ id: 's' + n++, subjectId: sub, minutes: min, sec: min * 60, endedAt: at(m, d, h, mi), kind: 'stopwatch' });
const manual = (m, d, min, sub) => ({ id: 'm' + n++, subjectId: sub, minutes: min, endedAt: at(m, d, 21), manual: true });

test.beforeEach(() => Stats.setDayStart(0));

test('범위는 그해 첫 기록부터 오늘(또는 12월 31일)까지, 다른 해 기록은 빼요', () => {
  const st = empty();
  st.sessions = [
    focus(11, 8, 10, 0, 25, 'ma'), sw(11, 9, 22, 0, 120, 'en'), manual(12, 3, 60, 'ko'),
    { id: 'old', subjectId: 'ma', minutes: 500, endedAt: new Date(2025, 11, 31, 20).getTime() },
    { id: 'next', subjectId: 'ma', minutes: 500, endedAt: new Date(2027, 0, 1, 20).getTime() },
    { id: 'done', subjectId: 'ma', minutes: 30, endedAt: at(12, 3, 22), kind: 'done' },
  ];
  st.reviewLog = [{ cardId: 'c', grade: 'good', at: at(11, 7, 9) }];
  const r = RecapCore.year(st, 2026, NOW);
  assert.strictEqual(r.from, '2026-11-07'); // 복습만 한 날도 첫 수
  assert.strictEqual(r.to, '2026-12-31');
  assert.strictEqual(r.span, 55);
  assert.strictEqual(r.total, 25 + 120 + 60 + 30);
  assert.strictEqual(r.measured, 145);
  assert.strictEqual(r.hand, 90); // 직접 기록 + 끝낸 할 일
  assert.strictEqual(r.studied, 3);
  assert.strictEqual(r.avg, Math.round(235 / 3));
  assert.strictEqual(r.games, 7);
  assert.strictEqual(r.days.length, 55);
  // 12월 20일에 보면 오늘까지만
  const mid = RecapCore.year(st, 2026, at(12, 20, 12));
  assert.strictEqual(mid.to, '2026-12-20');
});

test('달력 밝기와 가장 긴 연속', () => {
  const st = empty();
  [1, 2, 3, 4, 6, 7].forEach((d) => st.sessions.push(focus(12, d, 20, 0, d === 3 ? 400 : 100, 'ma')));
  const r = RecapCore.year(st, 2026, NOW);
  assert.deepStrictEqual(r.streak, { days: 4, from: '2026-12-01', to: '2026-12-04' });
  const lv = Object.fromEntries(r.days.map((d) => [d.key, d.level]));
  assert.strictEqual(lv['2026-12-03'], 4);
  assert.strictEqual(lv['2026-12-01'], 2); // 100 / 400 = 1/4
  assert.strictEqual(lv['2026-12-05'], 0);
  assert.strictEqual(r.days.find((d) => d.key === '2026-12-07').wd, 0); // 2026-12-07은 월요일
  assert.strictEqual(r.max, 400);
});

test('과목은 5개까지, 나머지는 그 밖', () => {
  const st = empty();
  ['ma', 'en', 'ko', 'hi', 'sc', 'sp', 'mu'].forEach((s, i) => st.sessions.push(focus(12, 10, 9 + i, 0, 100 - i * 10, s)));
  st.sessions.push(focus(12, 11, 9, 0, 15, null));
  const r = RecapCore.year(st, 2026, NOW);
  assert.deepStrictEqual(r.subjects.map((x) => x.name), ['수학', '영어', '국어', '한국사', '과학', '그 밖']);
  const rest = r.subjects[5];
  assert.strictEqual(rest.minutes, 50 + 40 + 15);
  assert.strictEqual(rest.rest, 3);
  assert.strictEqual(r.topSubject.name, '수학');
  assert.strictEqual(r.subjects[0].pct, Math.round((100 / r.total) * 100));
});

test('시간대: 가장 많이 한 두 시간, 가장 이른 시작·가장 늦은 끝(새벽은 밤 뒤로)', () => {
  const st = empty();
  st.sessions = [
    sw(12, 1, 23, 0, 120, 'ma'), // 21~23시
    sw(12, 2, 23, 0, 120, 'ma'),
    focus(12, 3, 6, 37, 25, 'en'), // 6:12 시작
    sw(12, 4, 1, 40, 100, 'en'), // 0:00~1:40
    manual(12, 5, 300, 'ko'), // 시각 없는 직접 기록은 시간대에서 빠짐
  ];
  const r = RecapCore.year(st, 2026, NOW);
  assert.deepStrictEqual([r.peak.from, r.peak.to], [21, 23]);
  assert.strictEqual(r.timed, 120 + 120 + 25 + 100);
  assert.strictEqual(r.peak.pct, Math.round((240 / 365) * 100));
  assert.strictEqual(r.earliest, 6 * 60 + 12);
  assert.strictEqual(r.latest, 100); // 새벽 1:40
  assert.strictEqual(r.hours.reduce((a, x) => a + x, 0), 365);
});

test('가장 많이 한 날: 그날 흐름·가장 많이 한 과목·가까운 시험 D-day', () => {
  const st = empty();
  st.sessions = [focus(12, 3, 9, 0, 120, 'ma'), sw(12, 3, 15, 0, 200, 'ma'), sw(12, 3, 22, 0, 90, 'en'), focus(12, 10, 9, 0, 60, 'en')];
  st.exams = [{ id: 'e1', name: '2학기 기말고사', date: '2026-12-07' }, { id: 'v', name: '방학 목표', date: '2026-12-04', vac: true }, { id: 'far', name: '먼 시험', date: '2027-03-30' }];
  const r = RecapCore.year(st, 2026, NOW);
  assert.strictEqual(r.best.key, '2026-12-03');
  assert.strictEqual(r.best.minutes, 410);
  assert.strictEqual(r.best.wd, 3); // 목요일
  assert.deepStrictEqual(r.best.subject, { name: '수학', color: '#4a7fd4', minutes: 320 });
  assert.deepStrictEqual(r.best.exam, { name: '2학기 기말고사', dday: 4 });
  assert.strictEqual(r.best.segs.length, 3);
  assert.strictEqual(Math.round(r.best.segs.reduce((a, g) => a + (g.to - g.from), 0) * 60), 410);
  assert.deepStrictEqual(r.best.segs[0], { from: 7, to: 9, subjectId: 'ma' });
});

test('여러 날 시험은 과목 날짜까지 봐요', () => {
  const st = empty();
  st.sessions = [focus(12, 3, 9, 0, 120, 'ma')];
  st.exams = [{ id: 'm', name: '기말', multi: true }];
  st.topics = [{ id: 't1', examId: 'm', examDate: '2026-12-05' }, { id: 't2', examId: 'm', examDate: '2026-12-09' }];
  assert.deepStrictEqual(RecapCore.year(st, 2026, NOW).best.exam, { name: '기말', dday: 2 });
});

test('공부 말고도 전진한 것: 복습·끝낸 할 일·체크한 범위(잎만)·프로모션, 그해 것만', () => {
  const st = empty();
  st.sessions = [focus(12, 3, 9, 0, 60, 'ma')];
  st.reviewLog = [{ cardId: 'a', grade: 'good', at: at(12, 3, 10) }, { cardId: 'b', grade: 'again', at: at(12, 4, 10) }, { cardId: 'c', at: new Date(2025, 5, 1).getTime() }];
  st.tasks = [{ id: 'x', done: true, doneAt: at(12, 3, 11) }, { id: 'y', done: false }, { id: 'z', done: true, doneAt: new Date(2025, 1, 1).getTime() }];
  st.topics = [
    { id: 'p', examId: 'e', done: true, doneAt: at(12, 3, 12) }, // 부모 (안 셈)
    { id: 'c1', examId: 'e', parentId: 'p', done: true, doneAt: at(12, 3, 12) },
    { id: 'c2', examId: 'e', parentId: 'p', done: true, doneAt: at(12, 4, 12) },
    { id: 'nt', examId: 'e', kind: 'note', done: true, doneAt: at(12, 4, 12) },
  ];
  st.exams = [{ id: 'e', name: '기말', promotedAt: at(12, 4, 13) }, { id: 'f', name: '중간', promotedAt: new Date(2025, 4, 1).getTime() }];
  const r = RecapCore.year(st, 2026, NOW);
  assert.deepStrictEqual(r.done, { reviews: 2, tasks: 1, topics: 2, promotions: 1 });
});

test('올해의 말: 폰·나이트·비숍·룩·퀸', () => {
  // 폰: 거의 매일 25분 타이머 두 번
  const pawn = empty();
  for (let d = 1; d <= 30; d++) pawn.sessions.push(focus(12, d, 16, 0, 25, 'ma'), focus(12, d, 16, 40, 25, 'en'));
  assert.strictEqual(RecapCore.year(pawn, 2026, NOW).piece.id, 'pawn');
  // 나이트: 띄엄띄엄 크게
  const knight = empty();
  [1, 2, 3, 5, 9, 15, 16, 22, 28].forEach((d, i) => {
    if (i % 3) knight.sessions.push(focus(12, d, 17, 0, 30, 'ma'));
    else for (let j = 1; j <= 14; j++) knight.sessions.push(focus(12, d, 8 + Math.floor(j / 2), (j % 2) * 30, 30, 'ma')); // 하루 7시간을 30분씩
  });
  const k = RecapCore.year(knight, 2026, NOW).piece;
  assert.strictEqual(k.id, 'knight');
  assert.match(k.text, /평소의 두 배 넘게 한 날 3일/);
  // 비숍: 밤 11시~새벽 1시 (날은 띄엄띄엄, 25분씩)
  const bishop = empty();
  for (let d = 1; d <= 20; d += 4) bishop.sessions.push(focus(12, d, 23, 50, 25, 'ma'), focus(12, d + 1, 0, 40, 25, 'ma'));
  const b = RecapCore.year(bishop, 2026, NOW).piece;
  assert.strictEqual(b.id, 'bishop');
  assert.match(b.text, /100%/);
  // 룩: 한 번에 90분 스톱워치, 띄엄띄엄 낮에
  const rook = empty();
  for (let d = 1; d <= 28; d += 3) rook.sessions.push(sw(12, d, 15, 0, 90, 'ma'));
  const ro = RecapCore.year(rook, 2026, NOW).piece;
  assert.strictEqual(ro.id, 'rook');
  assert.match(ro.text, /1시간 30분/);
  // 퀸: 매일 + 밤 + 한 번에 오래
  const queen = empty();
  for (let d = 1; d <= 30; d++) queen.sessions.push(sw(12, d, 23, 30, 120, 'ma'));
  const q = RecapCore.year(queen, 2026, NOW).piece;
  assert.strictEqual(q.id, 'queen');
  assert.strictEqual(q.name, '퀸');
  assert.ok(q.strong.length >= 3);
});

test('기록이 없으면 empty, 공부한 날이 3일보다 적으면 짧은 판(올해의 말 없음)', () => {
  assert.strictEqual(RecapCore.year(empty(), 2026, NOW).empty, true);
  const st = empty();
  st.sessions = [focus(12, 3, 9, 0, 60, 'ma'), focus(12, 4, 9, 0, 60, 'ma')];
  const r = RecapCore.year(st, 2026, NOW);
  assert.strictEqual(r.short, true);
  assert.strictEqual(r.piece, null);
  st.sessions.push(focus(12, 5, 9, 0, 60, 'ma'));
  assert.strictEqual(RecapCore.year(st, 2026, NOW).short, false);
});

test('보이는 때: 12월 1일 ~ 1월 31일은 홈(12월 30일까지는 지금까지 리캡), 그 뒤엔 통계 탭에서만', () => {
  assert.deepStrictEqual(RecapCore.yearWindow(at(11, 30, 23)), { year: 2025, home: false, early: false });
  assert.deepStrictEqual(RecapCore.yearWindow(at(12, 1, 0, 5)), { year: 2026, home: true, early: true });
  assert.deepStrictEqual(RecapCore.yearWindow(at(12, 22, 21)), { year: 2026, home: true, early: true });
  assert.deepStrictEqual(RecapCore.yearWindow(at(12, 30, 23)), { year: 2026, home: true, early: true });
  assert.deepStrictEqual(RecapCore.yearWindow(at(12, 31, 0, 5)), { year: 2026, home: true, early: false });
  assert.deepStrictEqual(RecapCore.yearWindow(new Date(2027, 0, 31, 23).getTime()), { year: 2026, home: true, early: false });
  assert.deepStrictEqual(RecapCore.yearWindow(new Date(2027, 1, 1, 9).getTime()), { year: 2026, home: false, early: false });
  // 하루 시작 시각이 새벽 4시면 1월 1일 새벽 2시도 아직 12월 31일, 12월 1일 새벽 2시는 아직 11월 30일
  Stats.setDayStart(4);
  assert.deepStrictEqual(RecapCore.yearWindow(new Date(2027, 1, 1, 2).getTime()), { year: 2026, home: true, early: false });
  assert.deepStrictEqual(RecapCore.yearWindow(at(12, 31, 2)), { year: 2026, home: true, early: true });
  assert.deepStrictEqual(RecapCore.yearWindow(at(12, 1, 2)), { year: 2025, home: false, early: false });
});

test('세컨드: 연말 리캡을 물으면 사용설명서의 그 칸을 붙여요', () => {
  const AI = require('../js/aicore.js');
  const manual = {
    tabs: ['홈', '통계'], version: '5.1',
    sections: [
      { title: '홈', text: '오늘 공부한 시간을 보여 줘요.' },
      { title: '연말 리캡 ‘나의 기보’', text: '- 언제: 12월 31일부터 1월 31일까지 홈 맨 위에 칸이 생겨요.' },
      { title: '겨울방학 모드·겨울 시즌', text: '- 방학 날짜 넣기' },
    ],
    tips: '', news: { ver: '5.1', date: '2026년 12월 31일', text: '' },
  };
  for (const q of ['연말 리캡은 어디서 봐?', '나의 기보 다시 보는 법 알려줘', '올해의 말은 어떻게 정해져?']) {
    assert.ok(AI.aboutApp(q), q);
    const heads = AI.appInfo(q, manual).split('\n').filter((l) => l.startsWith('## ')).map((l) => l.slice(3));
    assert.ok(heads.includes('연말 리캡 ‘나의 기보’'), q + ' → ' + heads.join(','));
  }
});
