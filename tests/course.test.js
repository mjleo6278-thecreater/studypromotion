// 5.2 인강 강좌 진도표 (js/scope.js): 강좌 = 과목 카드 아래 항목, 강 = 그 아래, 단계 칸 = 잎
const test = require('node:test');
const assert = require('node:assert');
const Scope = require('../js/scope.js');
const P = require('../js/plan.js');

let seq = 0;
const uid = () => 'u' + ++seq;
const NOW = new Date('2027-01-10T15:00').getTime();
function base() {
  seq = 0;
  const topics = [{ id: 'card', examId: 'e', parentId: null, kind: 'topic', title: '수학', order: 0, flags: {} }];
  const course = Scope.addCourse(topics, 'e', 'card', { title: '수1 개념 완성', n: 5, due: '2027-01-14' }, uid);
  return { topics, course };
}
const lec = (topics, course, no) => topics.find((n) => n.parentId === course.id && n.lec === no);
const cell = (topics, l, step) => topics.find((n) => n.parentId === l.id && n.title === step);

test('강좌 만들기: n강 × 기본 단계 4칸, 강좌·강 정보', () => {
  const { topics, course } = base();
  assert.deepStrictEqual(course.course, { n: 5, steps: Scope.COURSE_STEPS, due: '2027-01-14' });
  const lecs = topics.filter((n) => n.parentId === course.id);
  assert.deepStrictEqual(lecs.map((l) => l.title), ['1강', '2강', '3강', '4강', '5강']);
  assert.strictEqual(topics.filter((n) => n.step).length, 20);
  assert.deepStrictEqual(Scope.progress(topics, 'card'), Scope.progress(topics, course.id));
  assert.strictEqual(Scope.progress(topics, 'card').total, 20);
  assert.strictEqual(Scope.isCourse(course), true);
  assert.strictEqual(Scope.isCourse(topics[0]), false);
});

test('표: 칸 단위 진행률, 지금 강 = 다 안 끝낸 첫 강', () => {
  const { topics, course } = base();
  Scope.setDone(topics, lec(topics, course, 1).id, true, NOW);
  Scope.markLecture(topics, lec(topics, course, 2).id, ['강 듣기', '복습'], NOW);
  const g = Scope.courseGrid(topics, course.id);
  assert.strictEqual(g.total, 5);
  assert.strictEqual(g.doneLec, 1);
  assert.strictEqual(g.doneCells, 6);
  assert.strictEqual(g.pct, 30);
  assert.strictEqual(g.cur, 1);
  assert.deepStrictEqual(g.rows[1].cells.map((c) => c.done), [true, true, false, false]);
  assert.strictEqual(Scope.examProgress(topics, 'e').done, 6);
});

test('하루 몇 강: 마감까지 오늘 포함 날수로 나눔', () => {
  const { topics, course } = base();
  const g = Scope.courseGrid(topics, course.id);
  // 1/10 ~ 1/14 = 5일, 5강 → 하루 1강
  assert.deepStrictEqual(Scope.coursePace(g, '2027-01-14', NOW), { left: 5, days: 4, perDay: 1 });
  assert.strictEqual(Scope.coursePace(g, '2027-01-11', NOW).perDay, 3);
  assert.strictEqual(Scope.coursePace(g, null, NOW).perDay, null);
});

test('markLecture: 고른 칸만, 이미 체크한 칸은 다시 세지 않음', () => {
  const { topics, course } = base();
  const l = lec(topics, course, 3);
  assert.strictEqual(Scope.markLecture(topics, l.id, ['강 듣기'], NOW), 1);
  assert.strictEqual(Scope.markLecture(topics, l.id, ['강 듣기', '워크북', '없는 단계'], NOW), 1);
  assert.strictEqual(cell(topics, l, '워크북').done, true);
  assert.strictEqual(cell(topics, l, '복습').done, false);
});

test('courseOf: 칸·강·강좌 어디서든 강좌를 찾음, 다른 범위는 null', () => {
  const { topics, course } = base();
  const l = lec(topics, course, 2);
  assert.strictEqual(Scope.courseOf(topics, cell(topics, l, '복습').id).id, course.id);
  assert.strictEqual(Scope.courseOf(topics, l.id).id, course.id);
  assert.strictEqual(Scope.courseOf(topics, course.id).id, course.id);
  assert.strictEqual(Scope.courseOf(topics, 'card'), null);
});

test('오늘 할 범위: 강좌는 단계 칸 대신 다음 강 (다른 항목과 번갈아)', () => {
  const { topics, course } = base();
  topics.push({ id: 'x1', examId: 'e', parentId: 'card', kind: 'topic', title: '쎈 1단원', order: 5, flags: {} });
  topics.push({ id: 'eng', examId: 'e', parentId: null, kind: 'topic', title: '영어', order: 1, flags: {} });
  topics.push({ id: 'y1', examId: 'e', parentId: 'eng', kind: 'topic', title: '단어 1~100', order: 0, flags: {} });
  Scope.setDone(topics, lec(topics, course, 1).id, true, NOW);
  const got = Scope.suggestToday(topics, 'e', 0, 3).map((x) => topics.find((n) => n.id === x.id).title);
  assert.deepStrictEqual(got, ['2강', '단어 1~100', '3강']);
  assert.strictEqual(Scope.itemPct(topics, lec(topics, course, 1)), 100);
});

test('공부 시작하기·플래너 고르기 목록: 강좌는 지금 강 하나만', () => {
  const { topics, course } = base();
  const index = Scope.indexByParent(topics);
  const seen = [];
  Scope.walkWork(index, topics[0], (n, path) => seen.push(path.concat(n.title).join(' · ')));
  assert.deepStrictEqual(seen, ['수1 개념 완성 · 1강']);
  const ch = P.scopeChoices({ topics, exams: [{ id: 'e', name: '겨울방학 목표', date: '2027-03-01', vac: true }], tasks: [] }, '2027-01-10');
  assert.deepStrictEqual(ch[0].cards[0].items.map((x) => x.n.title), ['1강']);
  assert.deepStrictEqual(ch[0].cards[0].items[0].path, ['수1 개념 완성']);
});

test('강좌 고치기: 강 수 늘리기·줄이기, 단계 바꾸면 같은 이름 칸은 체크 유지', () => {
  const { topics, course } = base();
  Scope.setDone(topics, lec(topics, course, 1).id, true, NOW);
  Scope.setDone(topics, lec(topics, course, 5).id, true, NOW);
  let r = Scope.editCourse(topics, course.id, { n: 7 }, uid);
  assert.strictEqual(Scope.courseGrid(r.nodes, course.id).total, 7);
  assert.strictEqual(lec(r.nodes, course, 7).title, '7강');
  r = Scope.editCourse(r.nodes, course.id, { n: 4 }, uid);
  assert.strictEqual(r.removed, 3);
  assert.strictEqual(r.dropped, 4); // 5강의 체크 4칸
  assert.strictEqual(Scope.courseGrid(r.nodes, course.id).total, 4);
  r = Scope.editCourse(r.nodes, course.id, { steps: ['강 듣기', '본교재', '오답'] }, uid);
  const l1 = lec(r.nodes, course, 1);
  assert.deepStrictEqual(Scope.childrenOf(r.nodes, l1.id).map((x) => [x.title, !!x.done]), [['강 듣기', true], ['본교재', true], ['오답', false]]);
  assert.strictEqual(r.dropped, 2); // 1강의 복습·워크북
  assert.deepStrictEqual(course.course.steps, ['강 듣기', '본교재', '오답']);
  assert.strictEqual(course.course.n, 4);
  assert.ok(!r.nodes.some((n) => n.parentId && !r.nodes.some((p) => p.id === n.parentId)), '부모 없는 항목 없음');
});

test('이미 들은 강부터 시작(start): 앞 강은 체크된 채로', () => {
  seq = 0;
  const topics = [{ id: 'card', examId: 'e', parentId: null, kind: 'topic', title: '국어', order: 0, flags: {} }];
  const c = Scope.addCourse(topics, 'e', 'card', { title: '수특 문학', n: 10, start: 4, steps: ['강 듣기', '  ', '강 듣기', '복습'] }, uid);
  assert.deepStrictEqual(c.course.steps, ['강 듣기', '복습']);
  const g = Scope.courseGrid(topics, c.id);
  assert.strictEqual(g.doneLec, 3);
  assert.strictEqual(g.cur, 3);
});
