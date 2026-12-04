// 4.8 여러 날에 나눠 보는 시험: 일차·과목별 날짜 (js/scope.js, js/plan.js, js/aicore.js)
// 예: 기말고사 1일차 12/3(목) 국제경제·심화영어작문, 2일차 12/4(금) 한국사·수학, 3일차 12/7(월) 국어, 4일차 12/8(화) 영어·전공어
const test = require('node:test');
const assert = require('node:assert');
const Scope = require('../js/scope.js');
const P = require('../js/plan.js');

const NOW = new Date('2026-12-04T17:30').getTime(); // 2일차 저녁 (한국사·수학은 오늘 봤음)
const SUBJ = [
  ['c1', '국제경제', '2026-12-03', [['무역 이론', 60, 1], ['환율', 50, 1]]],
  ['c2', '심화영어작문', '2026-12-03', [['단어장', 40, 1]]],
  ['c3', '한국사', '2026-12-04', [['조선 후기', 50, 1], ['일제 강점기', 60, 0]]],
  ['c4', '수학', '2026-12-04', [['급수', 60, 1]]],
  ['c5', '국어', '2026-12-07', [['문학 1~4강', 90, 1], ['문학 5~8강', 90, 0], ['문법', 60, 0], ['비문학', 80, 0]]],
  ['c6', '영어', '2026-12-08', [['본문 1과', 50, 1], ['본문 2과', 50, 0], ['본문 3과', 50, 0], ['어법', 40, 0]]],
  ['c7', '전공어', '2026-12-08', [['표현 암기', 60, 0], ['동사 변화', 50, 0], ['본문 해석', 70, 0]]],
];
function make(multi) {
  const topics = [];
  SUBJ.forEach(([id, title, date, items], i) => {
    topics.push(Object.assign({ id, examId: 'e1', parentId: null, kind: 'topic', title, order: i, flags: {} }, multi ? { examDate: date } : {}));
    items.forEach(([t, est, done], j) => topics.push({ id: `${id}-${j}`, examId: 'e1', parentId: id, kind: 'topic', title: t, order: j, est, done: !!done, flags: {} }));
  });
  topics.push({ id: 'note1', examId: 'e1', parentId: null, kind: 'note', title: '메모', order: 9 });
  const exam = multi ? { id: 'e1', name: '기말고사', date: '2026-12-08', multi: true } : { id: 'e1', name: '기말고사', date: '2026-12-03' };
  return { exam, topics };
}

test('일차: 날짜 순서대로 번호, 같은 날 과목은 한 줄, 메모 카드는 빼고', () => {
  const { exam, topics } = make(true);
  const days = Scope.examDays(exam, topics);
  assert.deepStrictEqual(days.map((d) => [d.n, d.date, d.cards.map((c) => c.title).join('·')]), [
    [1, '2026-12-03', '국제경제·심화영어작문'], [2, '2026-12-04', '한국사·수학'], [3, '2026-12-07', '국어'], [4, '2026-12-08', '영어·전공어'],
  ]);
  // 날짜를 안 정한 과목은 마지막 날(exam.date)
  delete topics.find((t) => t.id === 'c7').examDate;
  assert.strictEqual(Scope.cardDate(exam, topics.find((t) => t.id === 'c7')), '2026-12-08');
  // 하루짜리 시험은 날짜 하나에 과목 전부
  const single = make(false);
  const d1 = Scope.examDays(single.exam, single.topics);
  assert.strictEqual(d1.length, 1);
  assert.strictEqual(d1[0].cards.length, 7);
  assert.deepStrictEqual(Scope.examDays({ id: 'x', name: '날짜 없음', date: null }, []), []);
});

test('상태: 시험을 본 날부터 그 과목은 끝, 다음 일차·D-day', () => {
  const { exam, topics } = make(true);
  const s = Scope.examState(exam, topics, '2026-12-04');
  assert.deepStrictEqual([...s.open].sort(), ['c5', 'c6', 'c7'], '1·2일차 과목은 끝 (오늘 본 한국사·수학 포함)');
  assert.strictEqual(s.next.n, 3);
  assert.strictEqual(s.todayDay.n, 2);
  assert.strictEqual(s.over, false);
  assert.strictEqual(s.closed, true);
  assert.strictEqual(s.dayOf('c6').n, 4);
  assert.strictEqual(Scope.examLabel(exam, topics, NOW), '3일차 D-3');
  // 시험 전에는 모두 열려 있고 1일차 D-day
  const before = Scope.examState(exam, topics, '2026-12-01');
  assert.strictEqual(before.open.size, 7);
  assert.strictEqual(Scope.examLabel(exam, topics, new Date('2026-12-01T09:00').getTime()), '1일차 D-2');
  // 마지막 날: 남은 과목 없음, 아직 끝나지 않음 → '4일차 D-DAY'
  const last = Scope.examState(exam, topics, '2026-12-08');
  assert.strictEqual(last.open.size, 0);
  assert.strictEqual(last.over, false);
  assert.strictEqual(Scope.examLabel(exam, topics, new Date('2026-12-08T15:00').getTime()), '4일차 D-DAY');
  // 다음 날: 끝남
  assert.strictEqual(Scope.examState(exam, topics, '2026-12-09').over, true);
  assert.strictEqual(Scope.examLabel(exam, topics, new Date('2026-12-09T10:00').getTime()), 'D+1');
});

test('하루짜리 시험은 예전 그대로: 시험 날까지 열려 있고 다음 날 끝', () => {
  const { exam, topics } = make(false);
  exam.date = '2026-12-04';
  const s = Scope.examState(exam, topics, '2026-12-04');
  assert.strictEqual(s.open.size, 7, '시험 날에는 아직 열림');
  assert.strictEqual(Scope.examLabel(exam, topics, NOW), 'D-DAY');
  assert.deepStrictEqual(Scope.progressOf(topics, exam, NOW), Scope.examProgress(topics, 'e1'));
  const tp = Scope.timePlanOf(topics, exam, NOW, 0);
  const old = Scope.timePlan(Scope.examProgress(topics, 'e1'), exam, NOW, 0);
  assert.deepStrictEqual(tp, old, '시간 계획도 timePlan과 같다');
});

test('진행률·남은 시간: 안 본 과목만', () => {
  const { exam, topics } = make(true);
  const p = Scope.progressOf(topics, exam, NOW);
  // 국어 320(90 함) + 영어 190(50 함) + 전공어 180 = 690, 140 함
  assert.strictEqual(p.timeTotal, 690);
  assert.strictEqual(p.timeDone, 140);
  assert.strictEqual(p.timeLeft, 550);
  assert.strictEqual(p.pct, 20);
  // 끝난 뒤에는 전체 (지난 시험 줄)
  const after = Scope.progressOf(topics, exam, new Date('2026-12-09T10:00').getTime());
  assert.deepStrictEqual(after, Scope.examProgress(topics, 'e1'));
});

test('시간 계획: 과목마다 자기 시험 날까지 나눠 더한다', () => {
  const { exam, topics } = make(true);
  const plan = Scope.timePlanOf(topics, exam, NOW, 90);
  // 국어 230/3일 = 77, 영어 140/4일 = 35, 전공어 180/4일 = 45
  assert.deepStrictEqual(plan.parts.map((x) => [x.title, x.n, x.days, x.left, x.todayQuota]), [
    ['국어', 3, 3, 230, 77], ['영어', 4, 4, 140, 35], ['전공어', 4, 4, 180, 45],
  ]);
  assert.strictEqual(plan.todayQuota, 157);
  assert.strictEqual(plan.left, 550);
  assert.strictEqual(plan.days, 3, '다음 시험까지');
  assert.strictEqual(plan.next.n, 3);
  assert.strictEqual(plan.todayLeft, 157);
  assert.strictEqual(plan.finished, false);
  // 마지막 날이 되면 계산할 과목이 없다
  assert.strictEqual(Scope.timePlanOf(topics, exam, new Date('2026-12-08T09:00').getTime(), 0), null);
});

test('오늘 아침 양 기록(touchExam)과 오늘 한 양: 과목마다', () => {
  const { exam, topics } = make(true);
  assert.strictEqual(Scope.touchExam(exam, topics, NOW), true);
  assert.deepStrictEqual(exam.paceSnap, { day: '2026-12-04', left: 550, by: { c5: 230, c6: 140, c7: 180 } });
  assert.strictEqual(Scope.touchExam(exam, topics, NOW), false, '같은 날 두 번은 그대로');
  // 오늘 국어 '문학 5~8강'(90분)을 끝냄 → 국어 몫 77 채움, 공부 시간 120분
  topics.find((t) => t.id === 'c5-1').done = true;
  const plan = Scope.timePlanOf(topics, exam, NOW, 120);
  assert.strictEqual(plan.todayChecked, 90);
  assert.strictEqual(plan.todayDone, 90);
  assert.strictEqual(plan.parts[0].todayLeft, 0, '국어 오늘 몫 끝');
  assert.strictEqual(plan.todayLeft, 157 - 90);
  // 공부 기록이 30분뿐이면 오늘 한 양은 30분까지만
  assert.strictEqual(Scope.timePlanOf(topics, exam, NOW, 30).todayDone, 30);
});

test('오늘 할 범위: 시험이 가까운 과목부터, 과목마다 오늘 몫만큼', () => {
  const { exam, topics } = make(true);
  const plan = Scope.timePlanOf(topics, exam, NOW, 0);
  const quotas = Object.fromEntries(plan.parts.map((x) => [x.cardId, x.todayLeft]));
  const got = Scope.suggestOpen(topics, exam, NOW, { quotas });
  assert.deepStrictEqual(got.map((x) => x.id), ['c5-1', 'c6-1', 'c7-0'], '국어·영어·전공어 하나씩 (이미 본 한국사는 안 나옴)');
  // 국어 몫을 다 했으면 국어는 건너뜀
  quotas.c5 = 0;
  assert.deepStrictEqual(Scope.suggestOpen(topics, exam, NOW, { quotas }).map((x) => x.cardId), ['c6', 'c7']);
  // 몫 없이: 과목을 시험 가까운 순서로 번갈아
  assert.deepStrictEqual(Scope.suggestOpen(topics, exam, NOW, { max: 4 }).map((x) => x.cardId), ['c5', 'c6', 'c7', 'c5']);
  // 하루짜리 suggestToday는 그대로
  assert.deepStrictEqual(Scope.suggestToday(topics, 'e1', 0, 3).map((x) => x.cardId), ['c3', 'c5', 'c6']);
});

test('시간을 안 적은 시험: 과목마다 하루 몇 개씩', () => {
  const { exam, topics } = make(true);
  topics.forEach((t) => { delete t.est; });
  const pc = Scope.paceOf(topics, exam, NOW);
  // 국어 남은 3개/3일 = 1, 영어 3개/4일 = 1, 전공어 3개/4일 = 1
  assert.deepStrictEqual(pc, { days: 3, perDay: 3 });
  assert.strictEqual(Scope.timePlanOf(topics, exam, NOW, 0), null);
});

test('플래너: 그날 시험·가까운 시험 (일차)', () => {
  const { exam, topics } = make(true);
  const exams = [exam, { id: 'e2', name: '수행', date: '2026-12-10' }];
  const on = P.examsOn(exams, '2026-12-07', topics);
  assert.strictEqual(on.length, 1);
  assert.strictEqual(P.examDayName(on[0]), '기말고사 3일차');
  assert.deepStrictEqual(on[0].day.cards.map((c) => c.title), ['국어']);
  assert.deepStrictEqual(P.examsOn(exams, '2026-12-10', topics).map((x) => P.examDayName(x)), ['수행']);
  assert.deepStrictEqual(P.examsOn(exams, '2026-12-05', topics), []);
  const nx = P.nextExam(exams, '2026-12-05', topics);
  assert.strictEqual(nx.day.n, 3);
  assert.strictEqual(nx.days, 2);
  assert.strictEqual(P.nextExam(exams, '2026-12-08', topics).days, 0, '시험 날 당일');
  assert.strictEqual(P.nextExam(exams, '2026-12-09', topics).exam.name, '수행');
  // topics 없이 부르면 예전처럼 exam.date (마지막 날)
  assert.strictEqual(P.nextExam(exams, '2026-12-05').days, 3);
});

test('범위에서 고르기: 이미 본 과목은 빼고 다음 일차', () => {
  const { exam, topics } = make(true);
  const g = P.scopeChoices({ exams: [exam], topics, tasks: [] }, '2026-12-04');
  assert.strictEqual(g.length, 1);
  assert.deepStrictEqual(g[0].cards.map((c) => c.card.title), ['국어', '영어', '전공어']);
  assert.strictEqual(g[0].day.n, 3);
  assert.strictEqual(g[0].days, 3);
  assert.strictEqual(g[0].cards[1].day.n, 4);
});

test('세컨드: 여러 날 시험의 일차를 알고, 날짜 바꾸기는 시험 편집 창으로', () => {
  const AI = require('../js/aicore.js');
  const { defaults } = require('../js/store.js');
  const { exam, topics } = make(true);
  const st = Object.assign(defaults(), { exams: [exam], topics });
  const now = new Date('2026-12-04T17:30').getTime();
  const ctx = AI.buildContext(st, now);
  const text = AI.contextText(ctx);
  assert.match(text, /e1 "기말고사" 여러 날\(1일차 2026-12-03 국제경제·심화영어작문, 2일차 2026-12-04 한국사·수학, 3일차 2026-12-07 국어, 4일차 2026-12-08 영어·전공어\)/);
  const res = AI.validate([{ type: 'set_exam_date', exam: 'e1', date: '2026-12-10' }], st, ctx, now);
  assert.strictEqual(res.ops.length, 0);
  assert.match(JSON.stringify(res.rejected), /여러 날에 나눠 보는 시험/);
});

test('앞으로 볼 시험(upcoming): 여러 날 시험은 오늘 본 일차를 빼고 다음 일차', () => {
  const { exam, topics } = make(true);
  assert.strictEqual(P.nextExam([exam], '2026-12-04', topics).day.n, 2, '그날 기준이면 오늘 2일차');
  assert.strictEqual(P.nextExam([exam], '2026-12-04', topics, true).day.n, 3, '앞으로 볼 시험은 3일차');
  const single = make(false);
  assert.strictEqual(P.nextExam([single.exam], '2026-12-03', single.topics, true).days, 0, '하루짜리는 시험 날 당일도');
});

test('세컨드: 시험 일차를 어떻게 넣는지 물으면 사용설명서의 범위 칸을 붙임', () => {
  const AI = require('../js/aicore.js');
  const M = {
    tabs: ['홈', '범위'],
    version: '4.8',
    sections: [
      { title: '처음 시작하기 (3분이면 충분해요)', text: '- 범위 탭에서 시험 이름과 날짜를 적어요.' },
      { title: '홈', text: '오늘 공부한 시간을 보여 줘요.' },
      { title: '범위 — 목록과 보드', text: '- 여러 날에 나눠 보는 시험: 일차마다 날짜와 과목을 넣어요. 본 과목은 끝난 시험에 접혀요.' },
    ],
  };
  const heads = (s) => s.split('\n').filter((l) => l.startsWith('## ')).map((l) => l.slice(3));
  assert.strictEqual(heads(AI.appInfo('시험을 여러 날에 나눠 보는데 일차는 어떻게 넣어?', M))[0], '범위 — 목록과 보드');
  assert.strictEqual(heads(AI.appInfo('끝난 시험은 어디 있어?', M))[0], '범위 — 목록과 보드');
  assert.strictEqual(AI.appInfo('일차함수 그래프 어떻게 그려?', M), '', '수학 일차함수 질문에는 붙이지 않음');
});
