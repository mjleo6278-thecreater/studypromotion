const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../js/routinecore.js');
const S = require('../js/schedule.js');

const B = (s, e, t, sid) => ({ id: t + s, s, e, k: sid ? 'study' : 'life', sid: sid || null, t: sid ? '' : t });
const vac = { start: '2027-01-01', end: '2027-03-01', school: ['2027-01-18'] };
const show = (l) => l.map((b) => `${S.fmtHM(b.s)}-${S.fmtHM(b.e)} ${b.sid || b.t}`);
const covered = (l) => l.reduce((a, b) => a + R.len(b), 0);
const base = () => R.read({ routine: { sets: [{ id: 'a', days: [1, 2, 3, 4, 5], blocks: [B(480, 600, 'x', 'math')] }, { id: 'b', days: [6, 0], blocks: [] }] } });

test('요일 이름', () => {
  assert.equal(R.dayName([0, 1, 2, 3, 4, 5, 6]), '매일');
  assert.equal(R.dayName([5, 4, 3, 2, 1]), '평일');
  assert.equal(R.dayName([0, 6]), '주말');
  assert.equal(R.dayName([3]), '수요일');
  assert.equal(R.dayName([5, 1, 3]), '월·수·금');
  assert.equal(R.dayName([2, 4]), '화·목');
  assert.equal(R.dayName([1, 2, 3, 4]), '월~목');
});

test('읽기: 없는 요일은 첫 일과표로, 겹친 요일은 앞의 것, 이상한 값은 빼기', () => {
  assert.equal(R.read({}), null);
  assert.equal(R.read({ routine: { sets: [] } }), null);
  const r = R.read({ routine: { sets: [{ id: 'a', days: [1, 2, 9], blocks: [B(0, 60, 'x'), { s: 'q' }, null] }, { id: 'b', days: [2, 3], blocks: 5 }, { id: 'c', days: [2] }] } });
  assert.deepEqual(r.sets.map((x) => [x.id, x.days]), [['a', [1, 2, 4, 5, 6, 0]], ['b', [3]]]);
  assert.equal(r.sets[0].blocks.length, 1);
});

test('요일 옮기기: 다른 일과표로, 따로 떼기, 빈 일과표는 없어짐', () => {
  let r = R.moveDay(base(), 3, 'new');
  assert.deepEqual(r.sets.map((x) => R.dayName(x.days)), ['월·화·목·금', '수요일', '주말']);
  assert.deepEqual(show(r.sets[1].blocks), show(r.sets[0].blocks)); // 복사해서 시작
  assert.notEqual(r.sets[1].blocks[0].id, r.sets[0].blocks[0].id);
  r = R.moveDay(r, 3, 'a');
  assert.deepEqual(r.sets.map((x) => R.dayName(x.days)), ['평일', '주말']);
  r = R.moveDay(R.moveDay(r, 6, 'a'), 0, 'a');
  assert.deepEqual(r.sets.map((x) => R.dayName(x.days)), ['매일']);
  assert.equal(R.moveDay(r, 1, 'nope'), r);
});

test('한꺼번에 나누기: 첫 요일의 일과를 물려받는다', () => {
  const r = R.regroup(base(), 'mwf');
  assert.deepEqual(r.sets.map((x) => R.dayName(x.days)), ['월·수·금', '화·목', '주말']);
  assert.deepEqual(r.sets.map((x) => x.blocks.length), [1, 1, 0]);
  assert.equal(new Set(r.sets.map((x) => x.id)).size, 3);
  assert.equal(R.presetOf(r), 'mwf');
  assert.equal(R.regroup(r, 'each').sets.length, 7);
  assert.equal(R.presetOf(R.regroup(r, 'all')), 'all');
  assert.equal(R.presetOf(R.moveDay(r, 1, r.sets[1].id)), '');
});

test('칸 넣기: 겹친 칸은 줄고, 나뉘고, 덮이면 없어진다', () => {
  const l = [B(480, 600, 'a'), B(600, 720, 'b'), B(720, 780, 'c')];
  assert.deepEqual(show(R.put(l, B(570, 630, 'n'))), ['8:00-9:30 a', '9:30-10:30 n', '10:30-12:00 b', '12:00-13:00 c']);
  assert.deepEqual(show(R.put(l, B(630, 660, 'n'))), ['8:00-10:00 a', '10:00-10:30 b', '10:30-11:00 n', '11:00-12:00 b', '12:00-13:00 c']);
  assert.deepEqual(show(R.put(l, B(590, 790, 'n'))), ['8:00-9:50 a', '9:50-13:10 n']);
  assert.deepEqual(show(R.put(l, Object.assign(B(480, 540, 'a'), {}))), ['8:00-9:00 a', '10:00-12:00 b', '12:00-13:00 c']); // 같은 id는 바꾸기
  assert.deepEqual(R.hits(l, B(570, 630, 'n')).map((b) => b.t), ['a', 'b']);
  assert.deepEqual(R.hits(l, B(780, 800, 'n')), []);
});

test('칸 넣기: 자정을 넘긴 잠과 겹칠 때', () => {
  const l = [B(1410, 450, '잠')];
  assert.deepEqual(show(R.put(l, B(1380, 1440, 'n'))), ['0:00-7:30 잠', '23:00-24:00 n']);
  assert.deepEqual(show(R.put(l, B(420, 480, 'n'))), ['7:00-8:00 n', '23:30-7:00 잠']);
  assert.deepEqual(show(R.put(l, B(60, 120, 'n'))), ['1:00-2:00 n', '2:00-7:30 잠', '23:30-1:00 잠']);
  assert.deepEqual(show(R.put(l, B(1380, 480, 'n'))), ['23:00-8:00 n']);
});

test('어떤 칸을 넣어도 겹치지 않고, 넣은 칸은 그대로 남는다', () => {
  let x = 7;
  const rnd = (n) => { x = (x * 1103515245 + 12345) % 2147483648; return x % n; };
  for (let k = 0; k < 400; k++) {
    let l = [];
    for (let i = 0; i < 8; i++) {
      const s = rnd(144) * 10, nb = { id: 'n' + k + '-' + i, s, e: (s + 10 + rnd(100) * 10) % 1440, k: 'life', sid: null, t: 'n' };
      if (nb.e === nb.s) continue;
      const before = l;
      l = R.put(l, nb);
      const cnt = new Array(144).fill(0);
      l.forEach((b) => { for (let m = 0; m < R.len(b); m += 10) cnt[((b.s + m) % 1440) / 10]++; });
      assert.ok(cnt.every((c) => c <= 1), JSON.stringify(l));
      assert.equal(R.len(l.find((b) => b.id === nb.id)), R.len(nb));
      // 넣기 전에 차 있던 자리는 그대로 차 있다
      before.forEach((b) => { for (let m = 0; m < R.len(b); m += 10) assert.equal(cnt[((b.s + m) % 1440) / 10], 1); });
      assert.equal(new Set(l.map((b) => b.id)).size, l.length);
      assert.equal(covered(l) + R.gaps(l).reduce((a, g) => a + R.len(g), 0), 1440);
    }
  }
});

test('하루 채우기: 24시간이 빈틈없이, 공부 시간은 고른 만큼', () => {
  const o = { wake: 450, sleep: 1410, meals: [450, 750, 1080], study: 480, chunk: 120, subs: ['m', 'e', 'k'] };
  const r = R.fill(o);
  assert.equal(r.study, 480);
  assert.equal(R.studyMin(r.blocks), 480);
  assert.equal(covered(r.blocks), 1440);
  assert.deepEqual(show(r.blocks).slice(0, 5), ['7:30-8:30 아침', '8:30-10:30 m', '10:30-11:00 쉬기', '11:00-12:30 e', '12:30-13:30 점심']);
  assert.ok(r.blocks.every((b) => b.k !== 'study' || R.len(b) <= 120));
  // 다 못 넣을 만큼 많으면 들어가는 만큼만
  const big = R.fill(Object.assign({}, o, { study: 1200 }));
  assert.ok(big.study < 1200 && big.study > 600);
  assert.equal(covered(big.blocks), 1440);
  // 새벽에 자고 늦게 일어나는 사람, 밥을 안 고른 사람
  const night = R.fill({ wake: 660, sleep: 180, meals: [null, 750, 1140], study: 360, chunk: 90, subs: [] });
  assert.equal(covered(night.blocks), 1440);
  assert.equal(night.study, 360);
  assert.ok(show(night.blocks).includes('3:00-11:00 잠'));
});

test('그날의 일과: 방학 동안만, 등교일은 등교일 일과표(없으면 요일 일과표)', () => {
  const st = { vac, routine: { sets: [{ id: 'a', days: [1, 2, 3, 4, 5], blocks: [B(540, 660, 'x', 'math'), B(660, 720, '점심')] }, { id: 'b', days: [6, 0], blocks: [B(600, 660, 'y', 'eng')] }], school: null } };
  assert.equal(R.dayOf(st, '2026-12-31').length, 0);
  assert.equal(R.dayOf(st, '2027-03-02').length, 0);
  assert.equal(R.dayOf(st, '2027-01-04').length, 2);
  assert.equal(R.dayOf(st, '2027-01-02')[0].b.sid, 'eng');
  assert.equal(R.dayOf(st, '2027-01-18')[0].b.sid, 'math');
  st.routine.school = { blocks: [B(1140, 1200, 'z', 'kor')] };
  assert.equal(R.dayOf(st, '2027-01-18')[0].b.sid, 'kor');
  assert.equal(R.dayOf({ routine: st.routine }, '2027-01-04').length, 0);
});

test('타임테이블 일정: 공부 칸만, 따로 넣은 일정과 많이 겹치면 그 일정이 먼저', () => {
  const st = { settings: { vac, routine: { sets: [{ id: 'a', days: [0, 1, 2, 3, 4, 5, 6], blocks: [B(540, 660, 'x', 'math'), B(660, 720, '점심'), B(780, 900, 'y', 'eng')] }] } }, events: [] };
  assert.deepEqual(R.merged(st, ['2027-01-04']).map((e) => e.subjectId), ['math', 'eng']);
  st.events = [S.clean({ kind: 'other', title: '학원', date: '2027-01-04', start: '9:30', end: '11:00' })];
  assert.deepEqual(R.merged(st, ['2027-01-04']).map((e) => e.subjectId || e.title), ['학원', 'eng']);
  assert.equal(R.merged(st, ['2027-01-05']).length, 3);
  const id = R.merged(st, ['2027-01-05'])[1].id;
  assert.equal(R.find(st.settings, id, '2027-01-05').subjectId, 'math');
  assert.equal(R.find(st.settings, id, '2026-12-30'), null);
});

test('지금 칸·다음 칸, 지킨 칸 세기', () => {
  const st = { vac, routine: { sets: [{ id: 'a', days: [0, 1, 2, 3, 4, 5, 6], blocks: [B(1410, 450, '잠'), B(540, 660, 'x', 'math'), B(780, 900, 'y', 'eng')] }] } };
  const at = (h, m) => new Date(2027, 0, 5, h, m).getTime();
  assert.equal(R.nowNext(st, '2027-01-05', at(3, 0)).cur.b.t, '잠'); // 어제 밤에 시작한 잠
  assert.equal(R.nowNext(st, '2027-01-05', at(8, 0)).cur, null);
  assert.equal(R.nowNext(st, '2027-01-05', at(8, 0)).next.b.sid, 'math');
  const ses = [{ subjectId: 'math', minutes: 100, endedAt: at(10, 50) }, { subjectId: 'math', minutes: 100, endedAt: at(14, 50) }];
  assert.deepEqual(R.kept(st, '2027-01-05', ses, at(16, 0)), { total: 2, done: 1 });
});

test('과목을 지우면 이름만 남는다', () => {
  const s = { routine: { sets: [{ id: 'a', days: [1], blocks: [B(540, 660, 'x', 'math')] }], school: { blocks: [B(540, 660, 'x', 'math')] } } };
  R.dropSubject(s, 'math', '수학');
  assert.deepEqual([s.routine.sets[0].blocks[0].sid, s.routine.sets[0].blocks[0].t, s.routine.school.blocks[0].t], [null, '수학', '수학']);
});

test('5분 단위로 적은 시각도 24시간을 겹침 없이 채운다', () => {
  for (let i = 0; i < 400; i++) {
    const wake = 300 + (i * 35) % 400, sleep = (1260 + (i * 25) % 400) % 1440, chunk = 10 + (i * 5) % 180, study = 10 + (i * 65) % 900;
    const f = R.fill({ wake, sleep, meals: [wake, 725 + (i % 6) * 5, 1085], study, chunk, subs: ['a', 'b'] });
    const cnt = new Array(1440).fill(0);
    f.blocks.forEach((b) => { for (let k = 0; k < R.len(b); k++) cnt[(b.s + k) % 1440]++; });
    assert.ok(cnt.every((c) => c === 1), `빈틈·겹침 없음 ${wake} ${sleep} ${chunk} ${study}`);
    assert.equal(R.studyMin(f.blocks), f.study);
    assert.ok(f.study <= study);
  }
  // 몇 분만 남으면 마지막 칸을 늘린다: 100분을 95분씩 → 한 칸
  const one = R.fill({ wake: 430, sleep: 1405, meals: [430, null, null], study: 100, chunk: 95, subs: [] });
  assert.deepEqual(one.blocks.filter((b) => b.k === 'study').map((b) => R.len(b)), [100]);
});
