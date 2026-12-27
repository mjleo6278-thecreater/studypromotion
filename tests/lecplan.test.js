// 5.4 인강 날짜 자동 배정 계산 (js/lecplan.js, js/plan.js의 skip)
const test = require('node:test');
const assert = require('node:assert');
const Scope = require('../js/scope.js');
const P = require('../js/plan.js');
const L = require('../js/lecplan.js');

let seq = 0;
const uid = () => 'u' + ++seq;
const TODAY = '2026-12-28'; // 월요일
const NOW = new Date(TODAY + 'T15:00').getTime();
const env = { uid, now: NOW };
function base(n, extra) {
  const topics = [{ id: 'card', examId: 'e', parentId: null, kind: 'topic', title: '수학', order: 0, flags: {} }];
  const course = Scope.addCourse(topics, 'e', 'card', Object.assign({ title: '수1', n }, extra), uid);
  return { s: { topics, tasks: [], sessions: [], subjects: [{ id: 's1', name: '수학' }], exams: [{ id: 'e', name: '방학', date: '2027-03-01' }] }, course };
}
const opt = (o) => Object.assign({ mode: 'end', end: '2027-01-31', per: 1, wds: [1, 2, 3, 4, 5, 6], later: ['복습'], gap: 0, start: TODAY }, o);
const lecNode = (s, c, no) => s.topics.find((x) => x.parentId === c.id && x.lec === no);
const cell = (s, c, no, step) => s.topics.find((x) => x.parentId === lecNode(s, c, no).id && x.title === step);
const taskOf = (s, id) => s.tasks.find((t) => t.topicId === id);
const main = (r) => r.items.filter((x) => !x.cell);

test('끝낼 날에 맞추기: 고르게, 쉬는 요일 빼고, 마지막 복습까지 끝낼 날 안에', () => {
  const { s, course } = base(48, { start: 4 });
  const r = L.build(s.topics, course.id, opt());
  assert.strictEqual(r.lecs, 45);
  assert.deepStrictEqual([r.min, r.max], [1, 2]);
  assert.ok(r.items.every((x) => new Date(x.key + 'T12:00').getDay() !== 0));
  assert.strictEqual(r.last, '2027-01-29');
  assert.strictEqual(r.end, '2027-01-30');
  assert.strictEqual(r.over, 0);
  const keys = main(r).map((x) => x.key);
  assert.deepStrictEqual(keys, keys.slice().sort());
  assert.strictEqual(keys[0], TODAY);
});
test('복습은 늘 강보다 뒤, 간격 0·3·7일', () => {
  const { s, course } = base(3);
  const days = (gap, wds) => L.build(s.topics, course.id, opt({ mode: 'per', gap, wds: wds || L.ALL_DAYS })).items.filter((x) => x.row.no === 1).map((x) => x.key);
  assert.deepStrictEqual(days(0), ['2026-12-28', '2026-12-29']);
  assert.deepStrictEqual(days(3), ['2026-12-28', '2026-12-31']);
  assert.deepStrictEqual(days(7), ['2026-12-28', '2027-01-04']);
  assert.deepStrictEqual(days(3, [1, 3]), ['2026-12-28', '2027-01-04'], '듣는 요일이 아니면 그 뒤 첫 듣는 날');
});
test('하루 몇 강씩, 강보다 날이 많을 때, 날이 없을 때, 복습이 넘칠 때', () => {
  const { s, course } = base(5);
  assert.deepStrictEqual(main(L.build(s.topics, course.id, opt({ mode: 'per', per: 2 }))).map((x) => x.key), ['2026-12-28', '2026-12-28', '2026-12-29', '2026-12-29', '2026-12-30']);
  const wide = L.build(s.topics, course.id, opt());
  assert.deepStrictEqual([wide.min, wide.max, wide.days], [1, 1, 5]);
  assert.strictEqual(L.build(s.topics, course.id, opt({ end: '2026-12-27' })), null);
  assert.strictEqual(L.build(s.topics, course.id, opt({ wds: [] })), null);
  const tight = L.build(s.topics, course.id, opt({ end: TODAY }));
  assert.deepStrictEqual([tight.max, tight.over], [5, 5]);
});
test('복습 칸이 없거나 그것뿐이면 나누지 않는다', () => {
  let b = base(3, { steps: ['강 듣기', '워크북'] });
  assert.strictEqual(L.build(b.s.topics, b.course.id, opt()).items.length, 3);
  b = base(3, { steps: ['복습'] });
  assert.deepStrictEqual(L.build(b.s.topics, b.course.id, opt()).items.map((x) => x.cell), [null, null, null]);
});
test('넣기 → 플래너에서 강을 끝내면 복습만 남고, 복습을 끝내면 강이 다 끝난다', () => {
  const { s, course } = base(4);
  L.apply(s, course.id, opt({ mode: 'per' }), env);
  assert.strictEqual(s.tasks.length, 8);
  const t1 = taskOf(s, lecNode(s, course, 1).id), r1 = taskOf(s, cell(s, course, 1, '복습').id);
  assert.deepStrictEqual([t1.title, r1.title, t1.subjectId], ['수1 1강', '수1 1강 복습', 's1']);
  P.setDone(s, t1.id, true, NOW, uid);
  assert.deepStrictEqual(Scope.courseGrid(s.topics, course.id).rows[0].cells.map((c) => c.done), [true, false, true, true]);
  assert.strictEqual(r1.done, false);
  P.setDone(s, r1.id, true, NOW, uid);
  assert.strictEqual(Scope.courseGrid(s.topics, course.id).doneLec, 1);
  P.setDone(s, r1.id, false, NOW, uid);
  assert.deepStrictEqual([t1.done, Scope.leafPct(cell(s, course, 1, '강 듣기'))], [true, 100], '복습만 풀어도 강은 그대로');
  // 진도표에서 체크 → 할 일도
  const t2 = taskOf(s, lecNode(s, course, 2).id), links = P.linkState(s);
  Scope.markLecture(s.topics, lecNode(s, course, 2).id, ['강 듣기', '본교재', '워크북'], NOW);
  P.syncLinked(s, links, NOW);
  assert.strictEqual(t2.done, true);
});
test('밀림과 다시 나누기: 밀린 것만 세고, 겹치지 않고, 끝낸 것은 그대로', () => {
  const { s, course } = base(10);
  const o = opt({ mode: 'per' });
  L.apply(s, course.id, o, env);
  P.setDone(s, taskOf(s, lecNode(s, course, 1).id).id, true, NOW, uid);
  let st = L.status(s, course.id, '2026-12-31');
  assert.deepStrictEqual([st.lateLec, st.lateRev, st.none], [2, 2, 0]); // 2·3강, 1·2강 복습
  P.carryOver(s, '2026-12-31', NOW, null);
  st = L.status(s, course.id, '2026-12-31');
  assert.deepStrictEqual([st.lateLec, st.lateRev], [2, 2], '오늘로 옮겨도 밀린 것은 밀린 것');
  L.apply(s, course.id, Object.assign({}, o, { start: '2026-12-31' }), env);
  st = L.status(s, course.id, '2026-12-31');
  assert.deepStrictEqual([st.lateLec, st.lateRev, st.none], [0, 0, 0]);
  assert.strictEqual(new Set(s.tasks.map((t) => t.topicId)).size, s.tasks.length);
  assert.strictEqual(taskOf(s, lecNode(s, course, 1).id).due, TODAY);
  assert.strictEqual(s.tasks.length, 20);
});
test('손으로 넣은 할 일은 날짜만 바뀌고 계획을 지워도 남는다. 되돌리기·이름·정리', () => {
  const { s, course } = base(3);
  s.tasks.push(P.topicTask(s, lecNode(s, course, 2).id, '2027-02-01', env));
  const snap = L.snapshot(s, course.id);
  L.apply(s, course.id, opt({ mode: 'per' }), env);
  assert.strictEqual(s.tasks.filter((t) => t.topicId === lecNode(s, course, 2).id).length, 1);
  course.title = '수학1'; L.rename(s, course.id, '수1');
  assert.strictEqual(taskOf(s, lecNode(s, course, 1).id).title, '수학1 1강');
  assert.strictEqual(L.clear(s, course.id), 5);
  assert.strictEqual(L.status(s, course.id, TODAY), null);
  L.restore(s, course.id, snap);
  assert.deepStrictEqual([s.tasks.length, s.tasks[0].due], [1, '2027-02-01']);
  L.apply(s, course.id, opt(), env);
  assert.strictEqual(L.prune(s), false);
  s.topics = Scope.removeSubtree(s.topics, course.id);
  assert.strictEqual(L.prune(s), true);
  assert.strictEqual(s.tasks.length, 1);
});
test('늘린 강은 날짜 없음으로 센다. 끝낼 날은 강좌 마감이 된다', () => {
  const { s, course } = base(3);
  L.apply(s, course.id, opt(), env);
  assert.strictEqual(course.course.due, '2027-01-31');
  s.topics = Scope.editCourse(s.topics, course.id, { n: 5 }, uid).nodes;
  assert.strictEqual(L.status(s, course.id, TODAY).none, 2);
  L.apply(s, course.id, opt({ end: '2027-03-01' }), env);
  assert.strictEqual('due' in course.course, false);
});
test('달력 칸: 같은 강좌는 한 줄로 묶는다', () => {
  const { s, course } = base(6);
  L.apply(s, course.id, opt({ mode: 'per', per: 2 }), env);
  const c = P.monthCell(s, '2026-12-29', 3);
  assert.deepStrictEqual(c.items.map((it) => P.chipTitle(s, it.x, it.xs)), ['1·2강 복습 수1', '3·4강 수1']);
  assert.deepStrictEqual([c.more, c.total], [0, 4]);
});
