// AI 도우미의 순수 로직: AI에게 보낼 정보, 답 읽기, 동작 검사, 적용과 되돌리기
const test = require('node:test');
const assert = require('node:assert');
const AI = require('../js/aicore.js');
const Stats = require('../js/stats.js');
const { defaults } = require('../js/store.js');

const NOW = new Date(2026, 10, 14, 10, 30).getTime(); // 2026-11-14(토) 10:30
let seq = 0;
const env = () => ({ now: NOW, uid: () => 'n' + (++seq) });

function sample() {
  Stats.setDayStart(0);
  const st = defaults();
  st.subjects = [{ id: 's-kor', name: '국어', color: '#e05a4f' }, { id: 's-m1', name: '수학 I', color: '#3d96e0' }, { id: 's-m2', name: '수학 II', color: '#45a865' }, { id: 's-eng', name: '영어', color: '#e3ae24' }];
  st.tasks = [
    { id: 'k1', title: '영어 단어 50개', subjectId: 's-eng', due: '2026-11-13', done: false, createdAt: 1 },
    { id: 'k2', title: '국어 문법 정리', subjectId: 's-kor', due: '2026-11-14', done: false, createdAt: 2 },
    { id: 'k3', title: '끝낸 일', subjectId: null, due: '2026-11-10', done: true, createdAt: 3 },
    { id: 'k4', title: '날짜 없는 일', subjectId: null, due: null, done: false, createdAt: 4 },
  ];
  st.exams = [{ id: 'x1', name: '기말고사', date: '2026-12-01', createdAt: 1 }];
  st.decks = [{ id: 'd1', name: '스페인어', createdAt: 1 }];
  st.sessions = [
    { id: 'ss1', subjectId: 's-kor', minutes: 60, endedAt: new Date(2026, 10, 13, 20, 0).getTime() },
    { id: 'ss2', subjectId: 's-eng', minutes: 30, endedAt: new Date(2026, 10, 14, 9, 0).getTime() },
    { id: 'ss3', subjectId: 's-kor', minutes: 45, endedAt: new Date(2026, 10, 5, 9, 0).getTime() },
  ];
  return st;
}
// 일정: 매주 월·수 수학 학원(16~18시), 내일 저녁 영어 단어, 모레 친구 약속, 한참 뒤의 일정
function events() {
  return [
    { id: 'ev-a', kind: 'study', title: '학원', subjectId: 's-m1', taskId: null, date: '2026-11-02', start: '16:00', end: '18:00', repeat: { freq: 'weekly', days: [1, 3], until: null }, skip: [], createdAt: 1 },
    { id: 'ev-b', kind: 'study', title: '', subjectId: 's-eng', taskId: 'k1', date: '2026-11-15', start: '20:00', end: '21:00', repeat: null, skip: [], createdAt: 2 },
    { id: 'ev-c', kind: 'other', title: '친구 약속', subjectId: null, taskId: null, date: '2026-11-16', start: '18:30', end: '20:00', repeat: null, skip: [], createdAt: 3 },
    { id: 'ev-d', kind: 'study', title: '겨울 특강', subjectId: null, taskId: null, date: '2027-01-05', start: '10:00', end: '12:00', repeat: null, skip: [], createdAt: 4 },
  ];
}
const withEvents = () => { const st = sample(); st.events = events(); return st; };
const check = (actions, st) => { st = st || sample(); const ctx = AI.buildContext(st, NOW); return { st, ctx, res: AI.validate(actions, st, ctx, NOW) }; };

/* ---------- AI에게 보낼 정보 ---------- */
test('AI에게는 안 끝낸 할 일만, 짧은 번호로 보낸다', () => {
  const ctx = AI.buildContext(sample(), NOW);
  assert.deepStrictEqual(ctx.tasks.map((t) => t.title), ['영어 단어 50개', '국어 문법 정리', '날짜 없는 일']);
  assert.deepStrictEqual(ctx.tasks.map((t) => t.k), ['t1', 't2', 't3']);
  assert.strictEqual(ctx.keys.tasks.t1, 'k1');
  assert.strictEqual(ctx.keys.exams.e1, 'x1');
  assert.strictEqual(ctx.todayMin, 30);
});
test('AI에게 보내는 글에는 기록의 id나 공부 기록 전체가 없다', () => {
  const st = sample();
  st.cards = [{ id: 'c1', deckId: 'd1', front: '비밀 카드 앞면', back: '비밀 카드 뒷면' }];
  st.events = events();
  const text = AI.contextText(AI.buildContext(st, NOW));
  for (const secret of ['k1', 'x1', 's-kor', 'ss1', 'ev-a', '비밀 카드', '끝낸 일']) assert.ok(!text.includes(secret), secret);
  assert.match(text, /t1 "영어 단어 50개" \[영어\] 날짜 2026-11-13/);
  assert.match(text, /e1 "기말고사" 2026-12-01/);
});
test('날짜표에 오늘·내일·요일과 이번 주·다음 주가 들어간다', () => {
  const cal = AI.calendarText('2026-11-14');
  assert.match(cal, /오늘 2026-11-14\(토\), 내일 2026-11-15\(일\), 모레 2026-11-16\(월\)/);
  assert.match(cal, /어제 2026-11-13\(금\)/);
  assert.match(cal, /이번 주는 2026-11-09\(월\)부터 2026-11-15\(일\)까지, 다음 주는 2026-11-16\(월\)부터 2026-11-22\(일\)까지/);
  assert.match(AI.calendarText('2026-11-15'), /이번 주는 2026-11-09\(월\)부터/); // 일요일도 그 주에 든다
});
test('할 일이 많으면 40개까지만 보내고 나머지는 개수만', () => {
  const st = sample();
  for (let i = 0; i < 60; i++) st.tasks.push({ id: 'm' + i, title: '일 ' + i, due: null, done: false, createdAt: 10 + i });
  const ctx = AI.buildContext(st, NOW);
  assert.strictEqual(ctx.tasks.length, 40);
  assert.strictEqual(ctx.moreTasks, 23);
});
test('앱 정보가 필요한 말인지 가린다', () => {
  for (const t of ['내일 수학 할 일 추가해 줘', '오늘 못 한 거 미뤄 줘', '영어 25분 집중 시작', '이번 주 몇 시간 했어?', '기말고사 날짜 바꿔 줘']) assert.ok(AI.needsApp(t), t);
  for (const t of ['echar de menos가 무슨 뜻이야?', 'Ojalá no llueva mañana 구문 해석해 줘', '접속법은 언제 써?']) assert.ok(!AI.needsApp(t), t);
});
test('지시문: 앱 정보는 필요할 때만 붙이고, 지난 대화는 여섯 개까지만', () => {
  const ctx = AI.buildContext(sample(), NOW);
  const hist = Array.from({ length: 10 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: '말 ' + i }));
  const ask = AI.messages('hola 뜻', ctx, hist, false), app = AI.messages('할 일 추가', ctx, hist, true);
  assert.strictEqual(ask.length, 8);
  assert.strictEqual(ask[0].role, 'system');
  assert.ok(!ask[0].content.includes('[앱 정보]') && ask[0].content.includes('<need_app/>'));
  assert.ok(app[0].content.includes('[앱 정보]') && app[0].content.includes('영어 단어 50개'));
  assert.ok(!/delete|remove|지우는 동작은 있다/.test(app[0].content));
  assert.deepStrictEqual(ask[ask.length - 1], { role: 'user', content: 'hola 뜻' });
});
test('지시문: 세컨드는 자기 이름과 이름의 뜻, 앱 이름의 뜻을 안다 (4.7.3)', () => {
  const ctx = AI.buildContext(sample(), NOW);
  // 이름을 묻는 말은 앱 정보 없이 짧은 지시문으로 가므로, 어느 지시문에도 이름이 있어야 한다
  assert.ok(!AI.needsApp('니 이름이 뭐야?') && !AI.needsApp('니 이름의 유래는 뭐야'));
  const variants = [AI.messages('니 이름이 뭐야?', ctx, [], false), AI.messages('할 일 추가', ctx, [], true), AI.messages('이거 해석해 줘', ctx, [], false, { photo: true })];
  for (const m of variants) {
    const sys = m[0].content;
    assert.match(sys, /^너의 이름은 '세컨드'다\. 공부 앱 '스터디 프로모션' 안의 AI 도우미/, '맨 앞에서 이름을 알려 줌');
    assert.match(sys, /체스 선수 곁에서 수를 같이 연구하는 조력자를 세컨드라고 한다/, '대화 창 첫 인사와 같은 이름의 뜻');
    assert.match(sys, /폰이 .*퀸으로 바뀐다\. 이것을 프로모션\(승급\)이라고 한다/, '앱 소개의 ‘이름에 담긴 뜻’과 같은 앱 이름의 뜻');
    assert.match(sys, /다른 뜻을 지어내지 않는다/);
    assert.match(sys, /스터디 프로모션은 남민재가 기획·디자인·제작했다/, '만든 사람');
  }
});
// 앱 소개 화면의 사용설명서를 흉내 낸 것 (실제로는 js/ai.js readManual이 화면에서 읽는다)
const MANUAL = {
  tabs: ['홈', '범위', '플래너', '타이머', '복습', '통계', '그룹'],
  version: '4.7.3',
  sections: [
    { title: '처음 시작하기 (3분이면 충분해요)', text: '- 범위 탭에서 시험 이름과 날짜를 적어요.' },
    { title: '홈', text: '오늘 공부한 시간을 보여 줘요.' },
    { title: '스터디 플래너', text: '- 할 일: ＋ 할 일 추가에서 과목, 날짜를 정해요.' },
    { title: '타이머·스톱워치와 폰 잠금 모드', text: '- 스톱워치: 과목을 눌러 공부 시간을 재요. ' + '가'.repeat(5000) },
    { title: '복습 (플래시카드)', text: '덱 폴더: 덱이 많으면 폴더로 묶어요.' },
    { title: '그룹 스터디', text: '- 만들기·초대: 그룹 탭에서 그룹 만들기를 눌러요.' },
    { title: '기능과 탭 편집', text: '- 순서 바꾸기: 줄을 꾹 눌러 끌어요.' },
    { title: '시험 일차·과목', text: '- 시험 일차: 시험마다 일차를 넣어요.' },
  ],
  tips: '- 끝낸 범위는 바로 체크하세요.',
  news: { ver: '4.7.3', date: '2026년 12월 4일', text: '- 세컨드가 자기 이름을 알아요' },
};
const heads = (s) => s.split('\n').filter((l) => l.startsWith('## ')).map((l) => l.slice(3));
test('앱 쓰는 법을 묻는 말만 가린다 (언어 질문에는 사용설명서를 붙이지 않는다) (4.7.3)', () => {
  for (const t of ['그룹은 어떻게 만들어?', '이 앱으로 뭐 할 수 있어?', '최근 업데이트 뭐야?', '타이머 기록이 왜 안 남아?', '탭 순서 바꾸는 법 알려줘', '덱을 폴더로 어떻게 묶어?', '앱 사용법 알려줘', '타임테이블이 뭐야?']) assert.ok(AI.aboutApp(t), t);
  for (const t of ['hola 뜻이 뭐야?', 'echar de menos 어떻게 해석해?', 'estar 쓰는 법 알려줘', '접속법은 언제 써?', '오늘 할 일 뭐야?', '내일 수학 할 일 추가해 줘']) assert.ok(!AI.aboutApp(t), t);
});
test('사용설명서에서 질문과 관계있는 칸만 고른다 (4.7.3)', () => {
  assert.deepStrictEqual(heads(AI.appInfo('그룹은 어떻게 만들어?', MANUAL)), ['그룹 스터디']);
  assert.deepStrictEqual(heads(AI.appInfo('덱을 폴더로 어떻게 묶어?', MANUAL)), ['복습 (플래시카드)']);
  assert.deepStrictEqual(heads(AI.appInfo('탭 순서 바꾸는 법 알려줘', MANUAL)), ['기능과 탭 편집']);
  assert.deepStrictEqual(heads(AI.appInfo('이 앱으로 뭐 할 수 있어?', MANUAL)), ['처음 시작하기 (3분이면 충분해요)', '잘 쓰는 법'], '무엇을 하는 앱인지 물으면 처음 시작하기와 잘 쓰는 법');
  assert.deepStrictEqual(heads(AI.appInfo('시험 일차는 어떻게 넣어?', MANUAL)), ['시험 일차·과목'], '정해 둔 낱말이 없는 새 칸은 제목 낱말로 고른다');
  const news = AI.appInfo('최근 업데이트 뭐야?', MANUAL);
  assert.match(news, /## 최근 업데이트 \(버전 4\.7\.3, 2026년 12월 4일\)\n- 세컨드가 자기 이름을 알아요/);
  // 머리: 지어내지 않기, 탭, 차례, 버전
  const g = AI.appInfo('그룹은 어떻게 만들어?', MANUAL);
  assert.match(g, /^\[앱 사용설명서\].*지어내지 않는다/);
  assert.match(g, /아래 탭: 홈 · 범위 · 플래너 · 타이머 · 복습 · 통계 · 그룹\./);
  assert.match(g, /사용설명서 차례: 처음 시작하기 .* \/ 시험 일차·과목\. 지금 앱 버전 4\.7\.3/);
  // 긴 칸은 INFO_MAX자를 넘지 않게 자른다
  const t = AI.appInfo('스톱워치 어떻게 써?', MANUAL);
  assert.ok(heads(t)[0] === '타이머·스톱워치와 폰 잠금 모드' && t.length <= AI.INFO_MAX && t.endsWith('…'), '길이 ' + t.length);
  // 앱 이야기가 아니면 붙이지 않고, 사용설명서를 못 읽었으면 붙이지 않는다
  assert.strictEqual(AI.appInfo('hola 뜻이 뭐야?', MANUAL), '');
  assert.strictEqual(AI.appInfo('그룹은 어떻게 만들어?', null), '');
  assert.strictEqual(AI.appInfo('그룹은 어떻게 만들어?', { sections: [] }), '');
  // 앞 질문에 이어 묻는 짧은 말만 이어서 본다
  assert.deepStrictEqual(heads(AI.appInfo('그럼 초대는?', MANUAL, '그룹은 어떻게 만들어?')), ['그룹 스터디']);
  assert.strictEqual(AI.appInfo('hola 뜻이 뭐야?', MANUAL, '그룹은 어떻게 만들어?'), '', '앞이 앱 이야기여도 다른 질문이면 붙이지 않음');
});
test('지시문: 앱 쓰는 법을 물을 때만 사용설명서를 붙이고, 서버가 받는 길이를 넘지 않는다 (4.7.3)', () => {
  const ctx = AI.buildContext(sample(), NOW);
  const ask = AI.messages('그룹은 어떻게 만들어?', ctx, [], false, { manual: MANUAL });
  assert.match(ask[0].content, /\n\n\[앱 사용설명서\][\s\S]*## 그룹 스터디/);
  assert.ok(!AI.messages('hola 뜻이 뭐야?', ctx, [], false, { manual: MANUAL })[0].content.includes('[앱 사용설명서]'));
  assert.ok(!AI.messages('그룹은 어떻게 만들어?', ctx, [], false)[0].content.includes('[앱 사용설명서]'), '사용설명서를 안 넘기면 예전 그대로');
  const follow = AI.messages('그럼 초대는?', ctx, [{ role: 'user', text: '그룹은 어떻게 만들어?' }, { role: 'assistant', text: '그룹 탭에서요.' }], false, { manual: MANUAL });
  assert.match(follow[0].content, /## 그룹 스터디/, '바로 앞 질문에 이어서');
  // 지난 대화가 길어도 모두 합쳐 서버가 받는 길이(24000자) 안
  const long = Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: '말'.repeat(1200) }));
  const big = AI.messages('스톱워치 어떻게 써?', ctx, long, true, { manual: MANUAL });
  const total = big.reduce((n, m) => n + m.content.length, 0);
  assert.ok(total <= 23000, '모두 ' + total + '자');
});

/* ---------- 답 읽기 ---------- */
test('답에서 글과 동작 목록을 나눈다', () => {
  const r = AI.parseReply('내일로 옮길게요.\n<actions>[{"type":"move_task","task":"t1","due":"2026-11-15"}]</actions>');
  assert.strictEqual(r.text, '내일로 옮길게요.');
  assert.deepStrictEqual(r.actions, [{ type: 'move_task', task: 't1', due: '2026-11-15' }]);
  assert.strictEqual(r.broken, false);
});
test('조금 틀리게 적은 동작 목록도 읽는다', () => {
  const body = '[{"type":"add_task","title":"가"},]';
  for (const raw of [
    `<actions>\n\`\`\`json\n${body}\n\`\`\`\n</actions>`, // 코드 울타리 안
    `<actions>${body}`, // 닫는 꼬리표 없음
    `<actions>{"actions":${body}}</actions>`, // 한 겹 더 쌈
    `<actions>{"type":"add_task","title":"가"}</actions>`, // 하나만
    `이렇게 할게요.\n\`\`\`json\n${body}\n\`\`\``, // 꼬리표 없이 울타리만
  ]) assert.deepStrictEqual(AI.parseReply(raw).actions, [{ type: 'add_task', title: '가' }], raw);
});
test('읽지 못한 동작 목록은 버리고 알린다', () => {
  const r = AI.parseReply('바꿀게요 <actions>[{"type": 고장</actions>');
  assert.deepStrictEqual(r.actions, []);
  assert.strictEqual(r.broken, true);
  assert.strictEqual(r.text, '바꿀게요');
});
test('답이 중간에 끊긴 동작 목록에서는 끝까지 온 동작만 건진다', () => {
  const one = '{"type":"add_event","title":"글자 } 와 \\" 따옴표","start":"18:30","end":"22:00","repeat":"weekly","days":["일"]}';
  const r = AI.parseReply('매주 일요일에 넣을게요.\n<actions>[' + one + ',{"type":"add_event","title":"둘째","sta');
  assert.deepStrictEqual(r.actions, [JSON.parse(one)]);
  assert.deepStrictEqual([r.partial, r.broken], [true, false]);
  assert.strictEqual(r.text, '매주 일요일에 넣을게요.');
  // 하나도 끝까지 오지 않았으면 읽지 못한 것으로 알린다
  const none = AI.parseReply('넣을게요.\n<actions>[{"type":"add_event","tit');
  assert.deepStrictEqual([none.actions.length, none.partial, none.broken], [0, false, true]);
  // 온전한 목록은 그대로
  assert.strictEqual(AI.parseReply('<actions>[' + one + ']</actions>').partial, false);
});
test('모델이 속으로 한 생각은 글에서 지운다', () => {
  const r = AI.parseReply('<think>사용자가 일정을 원한다.\n<actions>[]</actions></think>내일로 옮길게요.\n<actions>[{"type":"move_task","task":"t1","due":"2026-11-15"}]</actions>');
  assert.strictEqual(r.text, '내일로 옮길게요.');
  assert.strictEqual(r.actions.length, 1);
  assert.strictEqual(AI.parseReply('<|channel>thought\n뜻을 풀어 보자<channel|>hola는 안녕이에요').text, 'hola는 안녕이에요');
  assert.strictEqual(AI.parseReply('<think>아직 생각하는 중').text, '');
  assert.strictEqual(AI.visibleText('<think>아직 생각하는 중'), '');
  assert.strictEqual(AI.visibleText('<think>끝</think>답이에요 <thi'), '답이에요');
});
test('서버가 넘겨 준 한 줄을 읽는다: 모델마다 다른 모양, 생각, 끝난 까닭, 쓴 양', () => {
  const pick = (j) => { const c = AI.readChunk(j); return [c.text, c.think, c.finish, c.usage, c.error, c.left, c.unlimited]; };
  assert.deepStrictEqual(pick({ response: '안녕' }), ['안녕', '', '', null, '', null, false]);
  assert.deepStrictEqual(pick({ choices: [{ delta: { content: '하세요' } }] }), ['하세요', '', '', null, '', null, false]);
  assert.deepStrictEqual(pick({ choices: [{ delta: { reasoning_content: '음' } }] }), ['', '음', '', null, '', null, false]);
  assert.deepStrictEqual(pick({ choices: [{ delta: { content: null, reasoning: '흠' } }] }), ['', '흠', '', null, '', null, false]);
  assert.deepStrictEqual(pick({ choices: [{ delta: {}, finish_reason: 'length' }] }), ['', '', 'length', null, '', null, false]);
  assert.deepStrictEqual(pick({ choices: [{ message: { content: '한꺼번에' }, finish_reason: 'stop' }] }), ['한꺼번에', '', 'stop', null, '', null, false]);
  assert.deepStrictEqual(pick({ choices: [{ text: '옛 모양' }] }), ['옛 모양', '', '', null, '', null, false]);
  assert.deepStrictEqual(pick({ choices: [], usage: { prompt_tokens: 900, completion_tokens: 2000, completion_tokens_details: { reasoning_tokens: 1700 } } }), ['', '', '', { out: 2000, think: 1700 }, '', null, false]);
  assert.deepStrictEqual(pick({ response: '', usage: { completion_tokens: 12 } }), ['', '', '', { out: 12, think: 0 }, '', null, false]);
  // 예전 서버가 보내던 모양
  assert.deepStrictEqual(pick({ t: '조각' }), ['조각', '', '', null, '', null, false]);
  assert.deepStrictEqual(pick({ left: 7 }), ['', '', '', null, '', 7, false]);
  assert.deepStrictEqual(pick({ unlimited: true }), ['', '', '', null, '', null, true]);
  // 오류
  assert.deepStrictEqual([AI.readChunk({ error: 'limit', scope: 'all' }).error, AI.readChunk({ error: 'limit', scope: 'all' }).scope], ['limit', 'all']);
  assert.deepStrictEqual([AI.readChunk({ error: { message: '모델이 멈춤' } }).error, AI.readChunk({ error: { message: '모델이 멈춤' } }).detail], ['server', '모델이 멈춤']);
  for (const odd of [null, 'x', 3, [], { choices: 'x' }, { choices: [null] }]) assert.strictEqual(AI.readChunk(odd).text, '');
});
test('카드 후보는 서른 개까지(사진 속 단어장), 앞뒤가 다 있는 것만', () => {
  const cards = Array.from({ length: 33 }, (_, i) => ({ front: 'f' + i, back: 'b' + i })).concat([{ front: '', back: 'x' }]);
  const r = AI.parseReply('설명입니다.\n<cards>' + JSON.stringify(cards) + '</cards>');
  assert.strictEqual(r.cards.length, 30);
  assert.match(AI.PROMPT_ASK, /5개까지/); // 보통 질문에서는 지시문이 다섯 개까지만 적게 한다
  assert.deepStrictEqual(r.cards[0], { front: 'f0', back: 'b0' });
  assert.strictEqual(r.text, '설명입니다.');
});
test('앱 정보가 필요하다는 신호를 알아챈다', () => {
  assert.strictEqual(AI.parseReply('<need_app/>').needApp, true);
  assert.strictEqual(AI.parseReply('<need_app/>').text, '');
  assert.strictEqual(AI.parseReply('hola는 안녕').needApp, false);
});
test('답이 오는 도중에는 꼬리표를 화면에 보이지 않는다', () => {
  assert.strictEqual(AI.visibleText('옮길게요.\n<actions>[{"type"'), '옮길게요.');
  assert.strictEqual(AI.visibleText('옮길게요.\n<act'), '옮길게요.');
  assert.strictEqual(AI.visibleText('뜻은 이래요 <car'), '뜻은 이래요');
  assert.strictEqual(AI.visibleText('a < b 이면'), 'a < b 이면'); // 그냥 부등호는 그대로
  assert.strictEqual(AI.visibleText('<need_app/>'), '');
});

/* ---------- 동작 검사 ---------- */
test('앱에 없는 동작, 지우는 동작은 버린다', () => {
  const { res } = check([{ type: 'delete_task', task: 't1' }, { type: 'reset' }, { type: '__proto__' }, { nope: 1 }, null, 'x']);
  assert.strictEqual(res.ops.length, 0);
  assert.strictEqual(res.rejected.length, 6);
  assert.match(res.rejected[0], /앱에 없는 동작이라 뺐어요: delete_task/);
});
test('할 일 추가: 과목·날짜(하는 날)·예상 시간을 맞춰 준다', () => {
  const { res } = check([{ type: 'add_task', title: '  영어  본문 암기 ', subject: '영어', due: '2026-11-15', minutes: 60 }]);
  assert.deepStrictEqual(res.ops[0].data, { title: '영어 본문 암기', subjectId: 's-eng', due: '2026-11-15', est: 60 });
  assert.strictEqual(res.ops[0].line, '할 일 추가: 영어 본문 암기');
  assert.strictEqual(res.ops[0].sub, '영어 · 내일 11/15(일) · 1시간');
});
test('할 일 추가: 이름이 없거나 날짜가 틀리면 뺀다', () => {
  const { res } = check([{ type: 'add_task', title: '' }, { type: 'add_task', title: '가', due: '2026-02-30' }, { type: 'add_task', title: '나', due: '내일' }, { type: 'add_task', title: '다', due: '2099-01-01' }]);
  assert.strictEqual(res.ops.length, 0);
  assert.strictEqual(res.rejected.length, 4);
});
test('없는 과목은 과목 없이, 여러 개에 맞으면 고르게 한다', () => {
  const { res } = check([{ type: 'add_task', title: '가', subject: '물리' }, { type: 'add_task', title: '나', subject: '수학' }, { type: 'add_task', title: '다', subject: '수학 I' }]);
  assert.strictEqual(res.ops[0].data.subjectId, null);
  assert.match(res.ops[0].warn, /'물리' 과목이 없어서/);
  assert.deepStrictEqual(res.ops[1].choices.map((c) => c.name), ['수학 I', '수학 II']);
  assert.match(res.ops[1].warn, /골라 주세요/);
  assert.strictEqual(res.ops[2].data.subjectId, 's-m1');
});
test('할 일 날짜 옮기기: 번호로 가리킨 할 일만, 같은 날짜면 건너뛴다', () => {
  const { res } = check([{ type: 'move_task', task: 't1', due: '2026-11-15' }, { type: 'move_task', task: 't2', due: '2026-11-14' }, { type: 'move_task', task: 't9', due: '2026-11-15' }, { type: 'move_task', task: 'k1', due: '2026-11-15' }]);
  assert.strictEqual(res.ops.length, 1);
  assert.deepStrictEqual(res.ops[0].data, { id: 'k1', due: '2026-11-15', prev: '2026-11-13' });
  assert.strictEqual(res.ops[0].sub, '어제 11/13(금) → 내일 11/15(일)');
  assert.strictEqual(res.rejected.length, 2); // 없는 번호, 진짜 id를 직접 적은 것
});
test('공부 기록: 시각으로 적으면 시작·끝을 계산하고 겹치면 알린다', () => {
  const { res } = check([{ type: 'add_session', subject: '국어', date: '2026-11-13', start: '19:00', end: '21:00' }]);
  const d = res.ops[0].data;
  assert.strictEqual(d.from, new Date(2026, 10, 13, 19, 0).getTime());
  assert.strictEqual(d.to, new Date(2026, 10, 13, 21, 0).getTime());
  assert.strictEqual(res.ops[0].sub, '어제 11/13(금) 19:00~21:00 · 2시간');
  assert.match(res.ops[0].warn, /이미 있는 기록과 1시간 겹쳐요/); // 19:00~20:00 국어 기록이 있다
});
test('공부 기록: 앞날이나 아직 오지 않은 시각은 받지 않는다', () => {
  const { res } = check([
    { type: 'add_session', date: '2026-11-15', minutes: 60 },
    { type: 'add_session', date: '2026-11-14', start: '10:00', end: '12:00' },
    { type: 'add_session', date: '2026-11-14', start: '25:00', end: '26:00' },
    { type: 'add_session', date: '2026-11-14', minutes: 0 },
  ]);
  assert.strictEqual(res.ops.length, 0);
  assert.match(res.rejected[1], /아직 오지 않은 시각/);
});
test('공부 기록: 하루 24시간이 넘게 되면 받지 않고 그날 남은 시간을 알려 준다 (v4.6.4)', () => {
  Stats.setDayStart(0);
  const st = sample();
  // 11/13에 이미 23시간 (60분 + 직접 기록 1320분)
  st.sessions.push({ id: 'big', subjectId: null, minutes: 1320, endedAt: new Date(2026, 10, 13, 21, 0).getTime(), label: '직접 기록', manual: true });
  const { ctx, res } = check([
    { type: 'add_session', date: '2026-11-13', minutes: 90 },
    { type: 'add_session', date: '2026-11-13', start: '6:00', end: '8:00' },
    { type: 'add_session', date: '2026-11-13', minutes: 60 },
  ], st);
  assert.strictEqual(res.ops.length, 1); // 딱 1시간은 된다
  assert.strictEqual(res.ops[0].data.minutes, 60);
  assert.strictEqual(res.rejected.length, 2);
  assert.match(res.rejected[0], /하루는 24시간까지만 기록할 수 있어요\. 어제 11\/13\(금\)에는 1시간까지 더 기록할 수 있어요/);
  st.sessions.push({ id: 'full', subjectId: null, minutes: 60, endedAt: new Date(2026, 10, 13, 21, 0).getTime(), manual: true });
  const r2 = AI.validate([{ type: 'add_session', date: '2026-11-13', minutes: 10 }], st, ctx, NOW);
  assert.match(r2.rejected[0], /이미 24시간이 기록돼 있어서 더 기록할 수 없어요/);
});
test('공부 기록: 자정을 넘긴 공부는 다음 날로 이어진다', () => {
  const { st, res } = check([{ type: 'add_session', subject: '영어', date: '2026-11-12', start: '23:00', end: '1:00' }]);
  assert.strictEqual(res.ops[0].sub, '11/12(목) 23:00~다음 날 1:00 · 2시간');
  AI.applyOps(st, res.ops, env());
  const added = st.sessions.slice(-2);
  assert.deepStrictEqual(added.map((s) => s.minutes), [60, 60]);
  assert.deepStrictEqual(added.map((s) => Stats.dayKey(s.endedAt)), ['2026-11-12', '2026-11-13']);
  assert.ok(added.every((s) => s.manual && s.subjectId === 's-eng' && s.startAt > 0));
});
test('설정 바꾸기: 범위를 벗어난 값은 버리고 그대로인 값은 건너뛴다', () => {
  const { res } = check([{ type: 'set_goal', dailyMinutes: 180, focusMinutes: 25, breakMinutes: 600 }]);
  assert.deepStrictEqual(res.ops[0].data.sets, [{ key: 'dailyGoalMin', value: 180, prev: 120 }]);
  assert.strictEqual(res.ops[0].sub, '하루 목표 2시간 → 3시간');
  assert.strictEqual(check([{ type: 'set_goal', focusMinutes: 25 }]).res.ops.length, 0);
});
test('공부 시간 보기: 끝이 앞날이면 오늘까지만, 앱이 직접 계산한다', () => {
  const { st, res } = check([{ type: 'show_stats', from: '2026-11-09', to: '2026-11-15' }, { type: 'show_stats', from: '2026-11-09', to: '2026-11-15', subject: '국어' }]);
  assert.strictEqual(res.ops[0].kind, 'read');
  assert.deepStrictEqual(res.ops[0].data, { from: '2026-11-09', to: '2026-11-14', subjectId: null });
  const all = AI.stats(st, '2026-11-09', '2026-11-14', null);
  assert.strictEqual(all.total, 90);
  assert.strictEqual(all.days, 2);
  assert.deepStrictEqual(all.rows.map((r) => [r.name, r.minutes]), [['국어', 60], ['영어', 30]]);
  assert.strictEqual(AI.stats(st, '2026-11-09', '2026-11-14', 's-kor').total, 60);
});
test('타이머 시작과 화면 열기는 한 번씩만', () => {
  const { res } = check([{ type: 'start_timer', kind: 'focus', subject: '영어', minutes: 25 }, { type: 'start_timer', kind: 'stopwatch' }, { type: 'open_view', view: 'stats' }, { type: 'open_view', view: 'account' }]);
  assert.deepStrictEqual(res.ops.map((o) => o.kind), ['effect', 'nav']);
  assert.deepStrictEqual(res.ops[0].data, { kind: 'focus', subjectId: 's-eng', minutes: 25 });
  assert.strictEqual(res.ops[0].sub, '영어 · 25분');
  assert.strictEqual(res.rejected.length, 1); // 계정 화면은 열 수 없다
});
test('한 번에 스무 개까지만 받는다', () => {
  const { res } = check(Array.from({ length: 25 }, (_, i) => ({ type: 'add_task', title: '일 ' + i })));
  assert.strictEqual(res.ops.length, 20);
  assert.match(res.rejected[0], /20개까지만/);
});
test('사용자 기록에 든 글자는 그대로 글자로만 다룬다', () => {
  const { st, res } = check([{ type: 'add_task', title: '<img src=x onerror=alert(1)>' }]);
  AI.applyOps(st, res.ops, env());
  assert.strictEqual(st.tasks[st.tasks.length - 1].title, '<img src=x onerror=alert(1)>'); // 저장은 그대로, 화면에서 esc
});

/* ---------- 적용과 되돌리기 ---------- */
test('적용하면 기록이 바뀌고, 되돌리면 처음과 똑같아진다', () => {
  const { st, res } = check([
    { type: 'add_task', title: '새 할 일', subject: '영어', due: '2026-11-16' },
    { type: 'move_task', task: 't1', due: '2026-11-15' },
    { type: 'complete_task', task: 't2' },
    { type: 'add_session', subject: '국어', date: '2026-11-12', start: '14:00', end: '15:30', memo: '모의고사' },
    { type: 'add_session', date: '2026-11-11', minutes: 40 },
    { type: 'add_exam', name: '모의고사', date: '2026-11-20' },
    { type: 'set_exam_date', exam: 'e1', date: '2026-12-08' },
    { type: 'set_goal', dailyMinutes: 180, monthlyHours: 40 },
    { type: 'add_subject', name: '스페인어' },
    { type: 'add_card', front: 'echar de menos', back: '그리워하다' },
    { type: 'add_card', deck: '새 덱', front: 'ojalá', back: '~이면 좋겠다' },
    { type: 'add_card', deck: '새 덱', front: 'quizás', back: '아마도' },
  ]);
  assert.strictEqual(res.rejected.length, 0);
  assert.strictEqual(res.ops.length, 12);
  const before = JSON.stringify(st);
  const inv = AI.applyOps(st, res.ops, env());
  const task = st.tasks.find((t) => t.title === '새 할 일');
  assert.deepStrictEqual([task.subjectId, task.due, task.done], ['s-eng', '2026-11-16', false]);
  assert.strictEqual(st.tasks.find((t) => t.id === 'k1').due, '2026-11-15');
  assert.strictEqual(st.tasks.find((t) => t.id === 'k2').done, true);
  const timed = st.sessions.find((s) => s.label === '모의고사');
  assert.deepStrictEqual([timed.minutes, timed.manual, timed.startAt], [90, true, new Date(2026, 10, 12, 14, 0).getTime()]);
  assert.strictEqual(Stats.dayKey(st.sessions[st.sessions.length - 1].endedAt), '2026-11-11');
  assert.strictEqual(st.exams.length, 2);
  assert.strictEqual(st.exams[0].date, '2026-12-08');
  assert.deepStrictEqual([st.settings.dailyGoalMin, st.settings.monthlyGoalMin], [180, 2400]);
  assert.ok(st.subjects.some((s) => s.name === '스페인어' && /^#/.test(s.color)));
  assert.deepStrictEqual(st.decks.map((d) => d.name), ['스페인어', '새 덱']); // 덱이 하나뿐이면 그 덱에, 이름을 적으면 새 덱 하나만
  assert.deepStrictEqual(st.cards.map((c) => [c.front, st.decks.find((d) => d.id === c.deckId).name]), [['echar de menos', '스페인어'], ['ojalá', '새 덱'], ['quizás', '새 덱']]);
  assert.ok(st.cards.every((c) => c.ease === 2.5 && c.reps === 0 && c.due > 0));
  assert.strictEqual(AI.undoOps(st, inv) > 0, true);
  assert.strictEqual(JSON.stringify(st), before);
});
test('할 일을 완료로 표시하면 예상 시간이 공부 기록에 들어가고, 되돌리면 빠진다', () => {
  const { st, res } = check([{ type: 'complete_task', task: 't2' }]);
  st.tasks.find((t) => t.id === 'k2').estimateMin = 45;
  const again = check([{ type: 'complete_task', task: 't2' }], st).res;
  assert.strictEqual(again.ops[0].sub, '공부 시간 +45분'); // 확인 창에 미리 보여 준다
  assert.strictEqual(res.ops[0].sub, ''); // 예상 시간이 없으면 안 적음
  const before = JSON.stringify(st);
  const inv = AI.applyOps(st, again.ops, env());
  const rec = st.sessions.find((x) => x.doneOf === 'task:k2');
  assert.deepStrictEqual([rec.minutes, rec.kind, rec.manual, rec.subjectId, rec.taskId], [45, 'done', true, 's-kor', 'k2']);
  assert.ok(AI.undoOps(st, inv) > 0);
  assert.strictEqual(JSON.stringify(st), before);
});
test('범위와 이은 할 일을 완료로 표시하면 범위도 체크되고, 되돌리면 둘 다 풀린다 (v3.7 플래너)', () => {
  const st = sample();
  st.topics = [
    { id: 'c1', examId: 'x1', parentId: null, kind: 'topic', title: '국어', order: 0, flags: {} },
    { id: 'n1', examId: 'x1', parentId: 'c1', kind: 'topic', title: '문법', order: 0, est: 40, flags: {} },
  ];
  st.tasks.find((t) => t.id === 'k2').topicId = 'n1';
  st.tasks.find((t) => t.id === 'k4').estimateMin = 20;
  const { res } = check([{ type: 'complete_task', task: 't2' }, { type: 'complete_task', task: 't3' }], st);
  const inv = AI.applyOps(st, res.ops, env());
  assert.strictEqual(st.topics.find((n) => n.id === 'n1').done, true, '이은 범위도 체크');
  // 할 일에 예상 시간이 없으면 범위의 소요시간이 한 번만 들어간다
  assert.deepStrictEqual(st.sessions.filter((x) => x.kind === 'done').map((x) => [x.minutes, x.doneOf]), [[40, 'topic:n1'], [20, 'task:k4']]);
  assert.strictEqual(st.tasks.find((t) => t.id === 'k4').due, '2026-11-14', '날짜 없던 할 일은 끝낸 날의 할 일로');
  assert.ok(AI.undoOps(st, inv) > 0);
  assert.strictEqual(st.topics.find((n) => n.id === 'n1').done, false, '되돌리면 범위 체크도 풀림');
  assert.deepStrictEqual(st.tasks.filter((t) => t.id === 'k2' || t.id === 'k4').map((t) => [t.done, t.due]), [[false, '2026-11-14'], [false, null]]);
  assert.strictEqual(st.sessions.filter((x) => x.kind === 'done').length, 0);
});
test('되돌릴 때 그사이 직접 고친 것은 건드리지 않는다', () => {
  const { st, res } = check([{ type: 'move_task', task: 't1', due: '2026-11-15' }, { type: 'set_goal', dailyMinutes: 180 }, { type: 'add_subject', name: '스페인어' }]);
  const inv = AI.applyOps(st, res.ops, env());
  st.tasks.find((t) => t.id === 'k1').due = '2026-11-20'; // 사용자가 다시 고침
  st.settings.dailyGoalMin = 200;
  st.tasks.push({ id: 'z', title: '스페인어 숙제', subjectId: st.subjects.find((s) => s.name === '스페인어').id, done: false });
  assert.strictEqual(AI.undoOps(st, inv), 0);
  assert.strictEqual(st.tasks.find((t) => t.id === 'k1').due, '2026-11-20');
  assert.strictEqual(st.settings.dailyGoalMin, 200);
  assert.ok(st.subjects.some((s) => s.name === '스페인어')); // 이미 쓰는 과목은 남긴다
});
test('타이머 시작·화면 열기·보여 주기는 기록을 바꾸지 않는다', () => {
  const { st, res } = check([{ type: 'start_timer', kind: 'focus' }, { type: 'open_view', view: 'stats' }, { type: 'show_stats', from: '2026-11-09', to: '2026-11-14' }]);
  const before = JSON.stringify(st);
  assert.deepStrictEqual(AI.applyOps(st, res.ops, env()), []);
  assert.strictEqual(JSON.stringify(st), before);
});
test('하루 시작 시각이 새벽이면 그 전 새벽은 전날 공부로 적는다', () => {
  const st = sample();
  Stats.setDayStart(4);
  try {
    const now = new Date(2026, 10, 14, 10, 30).getTime(), ctx = AI.buildContext(st, now);
    const res = AI.validate([{ type: 'add_session', date: '2026-11-13', start: '23:00', end: '2:00' }], st, ctx, now);
    AI.applyOps(st, res.ops, { now, uid: () => 'd' + (++seq) });
    const s = st.sessions[st.sessions.length - 1];
    assert.strictEqual(s.minutes, 180); // 새벽 4시 전이라 나누지 않는다
    assert.strictEqual(Stats.dayKey(s.endedAt), '2026-11-13');
  } finally { Stats.setDayStart(0); }
});

/* ---------- 일정 ---------- */
test('일정은 3주 안의 것만, 가까운 날 순서로 짧은 번호를 붙여 보낸다', () => {
  const ctx = AI.buildContext(withEvents(), NOW);
  assert.deepStrictEqual(ctx.events.map((e) => [e.k, e.name, e.date, e.time]), [
    ['p1', '영어 · 영어 단어 50개', '2026-11-15', '20:00~21:00'],
    ['p2', '수학 I · 학원', '2026-11-16', '16:00~18:00'],
    ['p3', '친구 약속', '2026-11-16', '18:30~20:00'],
  ]);
  assert.strictEqual(ctx.keys.events.p2, 'ev-a');
  const text = AI.contextText(ctx);
  assert.match(text, /p2 "수학 I · 학원" 매주 월·수 16:00~18:00, 가장 가까운 날 2026-11-16/);
  assert.match(text, /p3 "친구 약속" \[다른 일정\] 2026-11-16\(월\) 18:30~20:00/);
  assert.ok(!text.includes('겨울 특강'));
  assert.match(AI.contextText(AI.buildContext(sample(), NOW)), /c\) 일정\(어제부터 3주 동안\): 없음/);
});
test('일정 추가: 과목·날짜·시각을 맞추고, 끝 시각이 없으면 1시간', () => {
  const { res } = check([
    { type: 'add_event', subject: '국어', title: '문법 인강', date: '2026-11-15', start: '14:00', end: '15:30' },
    { type: 'add_event', kind: 'other', title: '치과', date: '2026-11-17', start: '17' },
    { type: 'add_event', subject: '영어', date: '2026-11-16', start: '19:00', minutes: 90 },
    { type: 'add_event', task: 't1', date: '2026-11-14', start: '21:00', end: '22:00' },
    { type: 'add_event', subject: '체육', date: '2026-11-18', start: '9:00', end: '10:00' },
  ]);
  assert.deepStrictEqual(res.rejected, []);
  assert.deepStrictEqual(res.ops.map((o) => [o.line, o.sub, o.warn]), [
    ['일정 추가: 국어 · 문법 인강', '내일 11/15(일) 14:00~15:30', ''],
    ['일정 추가: 치과', '11/17(화) 17:00~18:00 · 다른 일정', '끝 시각이 없어서 1시간으로 넣어요'],
    ['일정 추가: 영어', '11/16(월) 19:00~20:30', ''],
    ['일정 추가: 영어 · 영어 단어 50개', '오늘 11/14(토) 21:00~22:00', ''],
    ['일정 추가: 체육', '11/18(수) 9:00~10:00', "'체육' 과목이 없어서 과목 없이 넣어요"],
  ]);
  assert.deepStrictEqual([res.ops[3].data.ev.taskId, res.ops[3].data.subjectId], ['k1', 's-eng']);
  assert.strictEqual(res.ops[1].data.ev.kind, 'other');
});
test('반복 일정: 요일은 글자로 받고, 요일이 없으면 그 날짜의 요일', () => {
  const { res } = check([
    { type: 'add_event', subject: '수학 I', title: '학원', date: '2026-11-16', start: '16:00', end: '18:00', repeat: 'weekly', days: ['월', '수요일'], until: '2026-12-31' },
    { type: 'add_event', subject: '영어', date: '2026-11-17', start: '7:00', end: '7:30', repeat: 'weekly' },
    { type: 'add_event', kind: 'other', title: '운동', date: '2026-11-15', start: '6:30', end: '7:00', repeat: 'daily' },
    { type: 'add_event', subject: '국어', date: '2026-11-17', start: '8:00', end: '9:00', repeat: 'weekly', until: '어느 날' },
  ]);
  assert.deepStrictEqual(res.ops.map((o) => o.sub), [
    '11/16(월) 16:00~18:00 · 매주 월·수 · 12월 31일까지',
    '11/17(화) 7:00~7:30 · 매주 화',
    '내일 11/15(일) 6:30~7:00 · 매일 · 다른 일정',
  ]);
  assert.deepStrictEqual(res.ops[0].data.ev.repeat, { freq: 'weekly', days: [1, 3], until: '2026-12-31' });
  assert.deepStrictEqual(res.rejected, ['반복이 끝나는 날을 읽지 못했어요']);
});
test('반복 일정: 시작하는 날이 없거나 다른 요일이면 가장 가까운 그 요일부터', () => {
  // 오늘은 2026-11-14(토)
  const { res } = check([
    { type: 'add_event', kind: 'other', title: '정아름 영어', start: '18:30', end: '22:00', repeat: 'weekly', days: ['일'] }, // 날짜 없음
    { type: 'add_event', kind: 'other', title: '정아름 영어', date: '2026-11-16', start: '18:30', end: '22:00', repeat: 'weekly', days: ['일'] }, // 월요일을 적음
    { type: 'add_event', subject: '수학 I', date: '오늘 날짜', start: '19:00', end: '20:00', repeat: 'weekly', days: ['월', '수'] }, // 날짜를 글로 적음
    { type: 'add_event', kind: 'other', title: '운동', date: '언젠가', start: '6:30', end: '7:00', repeat: 'daily' },
    { type: 'add_event', subject: '국어', date: '언젠가', start: '8:00', end: '9:00' }, // 한 번짜리는 날짜가 꼭 있어야 한다
  ]);
  assert.deepStrictEqual(res.ops.map((o) => o.sub), [
    '내일 11/15(일) 18:30~22:00 · 매주 일 · 다른 일정',
    '11/22(일) 18:30~22:00 · 매주 일 · 다른 일정',
    '11/16(월) 19:00~20:00 · 매주 월·수',
    '오늘 11/14(토) 6:30~7:00 · 매일 · 다른 일정',
  ]);
  assert.deepStrictEqual(res.ops.map((o) => o.data.ev.date), ['2026-11-15', '2026-11-22', '2026-11-16', '2026-11-14']);
  assert.deepStrictEqual(res.rejected, ['일정 날짜를 읽지 못했어요']);
});
test('지시문: 반복 일정은 날짜마다 적지 말고 한 줄로 적게 한다', () => {
  assert.match(AI.PROMPT_APP, /되풀이되는 일정은 날짜마다 따로 적지 않는다/);
  assert.match(AI.PROMPT_APP, /"repeat":"weekly","days":\["월","수"\]/);
});
test('일정 추가: 겹치는 일정을 알려 주고, 잘못 적은 것은 뺀다', () => {
  const { res } = check([
    { type: 'add_event', subject: '국어', date: '2026-11-16', start: '17:00', end: '19:00' },
    { type: 'add_event', subject: '국어', date: '2026-11-16', start: '25:00', end: '26:00' },
    { type: 'add_event', subject: '국어', date: '11월 16일', start: '17:00' },
    { type: 'add_event', kind: 'other', date: '2026-11-16', start: '17:00' },
    { type: 'add_event', subject: '국어', date: '2026-11-16', start: '17:00', end: '17:00' },
  ], withEvents());
  assert.strictEqual(res.ops.length, 1);
  assert.strictEqual(res.ops[0].warn, '그 시간에 다른 일정이 있어요: 수학 I · 학원');
  assert.deepStrictEqual(res.rejected, ['일정의 시작 시각을 읽지 못했어요', '일정 날짜를 읽지 못했어요', '일정을 넣지 못했어요: 일정 이름을 적어 주세요', '일정을 넣지 못했어요: 끝 시각을 시작 시각과 다르게 적어 주세요']);
});
test('과목이 여러 개와 맞으면 고르게 하고, 고르면 임시 이름을 지운다', () => {
  const { st, res } = check([{ type: 'add_event', subject: '수학', date: '2026-11-15', start: '10:00', end: '11:00' }]);
  const op = res.ops[0];
  assert.deepStrictEqual([op.line, op.warn, op.choices.map((c) => c.name)], ['일정 추가: 수학', '과목을 골라 주세요', ['수학 I', '수학 II']]);
  op.data.subjectId = 's-m2'; // 화면에서 고름
  AI.applyOps(st, res.ops, env());
  assert.deepStrictEqual([st.events[0].subjectId, st.events[0].title], ['s-m2', '']);
  const again = check([{ type: 'add_event', subject: '수학', date: '2026-11-15', start: '10:00', end: '11:00' }]);
  AI.applyOps(again.st, again.res.ops, env()); // 안 고르면 이름만 남는다
  assert.deepStrictEqual([again.st.events[0].subjectId, again.st.events[0].title], [null, '수학']);
});
test('일정 옮기기: 한 번짜리는 날짜·시각을 바꾸고, 시작만 바꾸면 길이는 그대로', () => {
  const { res } = check([
    { type: 'move_event', event: 'p1', date: '2026-11-17' },
    { type: 'move_event', event: 'p3', start: '19:00' },
    { type: 'move_event', event: 'p3', start: '18:30', end: '20:00' },
    { type: 'move_event', event: 'p9', start: '19:00' },
    { type: 'move_event', event: 'p1' },
    { type: 'move_event', event: 'p1', start: '아침' },
  ], withEvents());
  assert.deepStrictEqual(res.ops.map((o) => [o.line, o.sub]), [
    ['일정 옮기기: 영어 · 영어 단어 50개', '내일 11/15(일) 20:00~21:00 → 11/17(화) 20:00~21:00'],
    ['일정 옮기기: 친구 약속', '11/16(월) 18:30~20:00 → 11/16(월) 19:00~20:30'],
  ]);
  assert.deepStrictEqual(res.rejected, ['옮길 일정을 찾지 못했어요', "'영어 · 영어 단어 50개' 일정을 어디로 옮길지 읽지 못했어요", "'영어 · 영어 단어 50개' 일정의 새 시각을 읽지 못했어요"]);
});
test('반복 일정 옮기기: 날짜를 적으면 그날만, 시각만 적으면 반복 전체', () => {
  const { st, res } = check([
    { type: 'move_event', event: 'p2', on: '2026-11-18', date: '2026-11-19', start: '17:00' },
    { type: 'move_event', event: 'p2', start: '17:00', end: '19:00' },
    { type: 'move_event', event: 'p2', date: '2026-11-19' },
    { type: 'move_event', event: 'p2', on: '2026-11-17', date: '2026-11-19' },
  ], withEvents());
  assert.deepStrictEqual(res.ops.map((o) => [o.line, o.sub]), [
    ['일정 옮기기(이 날만): 수학 I · 학원', '11/18(수) 16:00~18:00 → 11/19(목) 17:00~19:00'],
    ['일정 시각 바꾸기(반복 전체): 수학 I · 학원', '매주 월·수 16:00~18:00 → 17:00~19:00'],
  ]);
  assert.deepStrictEqual(res.rejected, ["'수학 I · 학원' 일정은 반복 일정이에요. 어느 날 것을 옮길지 알려 주세요", "그날에는 '수학 I · 학원' 일정이 없어요"]);
  const before = JSON.stringify(st);
  const inv = AI.applyOps(st, [res.ops[0]], env());
  const orig = st.events.find((e) => e.id === 'ev-a'), moved = st.events[st.events.length - 1];
  assert.deepStrictEqual(orig.skip, ['2026-11-18']);
  assert.deepStrictEqual([moved.date, moved.start, moved.end, moved.repeat, moved.subjectId, moved.title], ['2026-11-19', '17:00', '19:00', null, 's-m1', '학원']);
  AI.undoOps(st, inv);
  assert.strictEqual(JSON.stringify(st), before);
});
test('일정을 넣고 옮긴 뒤 되돌리면 처음과 똑같고, 그사이 직접 고친 일정은 그대로 둔다', () => {
  const { st, res } = check([
    { type: 'add_event', subject: '국어', date: '2026-11-15', start: '14:00', end: '15:30' },
    { type: 'move_event', event: 'p1', date: '2026-11-17', start: '21:00' },
    { type: 'move_event', event: 'p2', start: '17:00' },
  ], withEvents());
  const before = JSON.stringify(st);
  const inv = AI.applyOps(st, res.ops, env());
  assert.strictEqual(st.events.length, 5);
  assert.deepStrictEqual([st.events[1].date, st.events[1].start, st.events[1].end, st.events[1].id, st.events[1].createdAt], ['2026-11-17', '21:00', '22:00', 'ev-b', 2]);
  assert.deepStrictEqual([st.events[0].start, st.events[0].end], ['17:00', '19:00']);
  const copy = JSON.parse(JSON.stringify(st));
  AI.undoOps(st, inv);
  assert.strictEqual(JSON.stringify(st), before);
  copy.events[1].start = '22:00'; // 사용자가 다시 고침
  AI.undoOps(copy, inv);
  assert.strictEqual(copy.events[1].start, '22:00');
  assert.strictEqual(copy.events.length, 4);
});
test('타임테이블은 날짜를 정해 열 수 있다', () => {
  const { res } = check([{ type: 'open_view', view: 'timetable', date: '2026-11-16' }]);
  assert.deepStrictEqual([res.ops[0].line, res.ops[0].sub, res.ops[0].data], ['화면 열기: 타임테이블', '11/16(월)', { view: 'timetable', date: '2026-11-16' }]);
});

/* ---------- 글 꾸미기 ---------- */
test('AI가 쓴 글의 태그는 글자로만 보인다', () => {
  const html = AI.md('<script>alert(1)</script> **굵게** <img src=x onerror=1>');
  assert.ok(!/<script|<img/.test(html));
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /<b>굵게<\/b>/);
});
test('제목·목록·표를 알아본다', () => {
  const html = AI.md('## 뜻\n내일 비가 안 오면 좋겠다.\n\n- ojalá: ~이면 좋겠다\n- llueva: llover의 접속법\n\n1. 첫째\n2. 둘째\n\n| 단어 | 뜻 |\n| --- | --- |\n| mañana | 내일 |');
  assert.match(html, /<p class="ai-h"><b>뜻<\/b><\/p><p>내일 비가 안 오면 좋겠다\.<\/p>/);
  assert.match(html, /<ul><li>ojalá: ~이면 좋겠다<\/li><li>llueva: llover의 접속법<\/li><\/ul>/);
  assert.match(html, /<ol><li>첫째<\/li><li>둘째<\/li><\/ol>/);
  assert.match(html, /<table><thead><tr><th>단어<\/th><th>뜻<\/th><\/tr><\/thead><tbody><tr><td>mañana<\/td><td>내일<\/td><\/tr><\/tbody><\/table>/);
});
test('번호 목록: 사이에 글머리표나 빈 줄이 끼어도 번호가 이어지고, 글머리표는 그 번호 아래에 (v3.1.1)', () => {
  // 2026-11-15 실제 답과 같은 모양: 번호마다 들여 쓴 글머리표, 번호 사이 빈 줄 → 예전에는 번호가 모두 1이었다
  const html = AI.md('비슷한 표현이에요.\n\n1.  **Quizás**\n    *   **뜻**: 아마도\n    *   **설명**: 흔히 써요\n\n2.  **A lo mejor**\n    *   **뜻**: 아마\n      직설법과 써요\n\n3.  **Puede ser**\n* **뜻**: 그럴 수도\n\n마지막 말');
  assert.strictEqual(html,
    '<p>비슷한 표현이에요.</p><ol>' +
    '<li><b>Quizás</b><ul><li><b>뜻</b>: 아마도</li><li><b>설명</b>: 흔히 써요</li></ul></li>' +
    '<li><b>A lo mejor</b><ul><li><b>뜻</b>: 아마<br>직설법과 써요</li></ul></li>' +
    '<li><b>Puede ser</b><ul><li><b>뜻</b>: 그럴 수도</li></ul></li>' +
    '</ol><p>마지막 말</p>');
  assert.strictEqual((html.match(/<ol/g) || []).length, 1);
  // 중간에 끊겨도 모델이 적은 번호를 그대로
  assert.strictEqual(AI.md('1. 하나\n\n설명 문단\n\n2. 둘\n3. 셋'), '<ol><li>하나</li></ol><p>설명 문단</p><ol start="2"><li>둘</li><li>셋</li></ol>');
  // 번호 목록 뒤에 빈 줄을 두고 따로 적은 글머리표는 따로
  assert.strictEqual(AI.md('1. 하나\n2. 둘\n\n- 따로 팁'), '<ol><li>하나</li><li>둘</li></ol><ul><li>따로 팁</li></ul>');
  assert.strictEqual(AI.md('- 가\n\n- 나'), '<ul><li>가</li><li>나</li></ul>');
});

/* ---------- v3.3.1: 모델이 조금 다르게 적어도 알아듣는다 (스스로 점검에서 찾은 것) ---------- */
test('시각·날짜를 조금 다르게 적어도 읽는다 (v3.3.1)', () => {
  // 오늘은 2026-11-14(토)
  const { res } = check([
    { type: 'add_event', subject: '영어', date: '2026/11/16', start: '오후 6:30', end: '8:00 PM' },
    { type: 'add_event', subject: '영어', date: '2026-11-17T00:00:00', start: '18:30:00', end: '20시 30분' },
    { type: 'add_event', subject: '영어', date: '2026년 11월 18일', start: '저녁 7시', end: '9시 반' },
    { type: 'add_event', subject: '영어', date: '2026.11.19', start: '오전 7:00', end: '12 PM' },
    { type: 'add_task', title: '단어', due: '2026/11/20' },
    { type: 'add_event', subject: '영어', date: '2026-11-21', start: '23:00', end: '1:00' }, // 자정 넘김은 그대로
    { type: 'add_event', subject: '영어', date: '2026-11-22', start: '12:00', end: '1:30' },
  ]);
  assert.deepStrictEqual(res.ops.map((o) => o.sub), [
    '11/16(월) 18:30~20:00',
    '11/17(화) 18:30~20:30',
    '11/18(수) 19:00~21:30',
    '11/19(목) 7:00~12:00',
    '11/20(금)',
    '11/21(토) 23:00~1:00',
    '11/22(일) 12:00~13:30',
  ]);
  assert.deepStrictEqual(res.rejected, []);
});
test('반복 일정: 요일을 영어·숫자·평일·주말로 적거나 repeat을 한글로 적어도 읽는다 (v3.3.1)', () => {
  const { res } = check([
    { type: 'add_event', subject: '영어', start: '18:30', end: '20:00', repeat: 'weekly', days: ['Mon', 'thursday'] },
    { type: 'add_event', subject: '영어', start: '18:30', end: '20:00', repeat: '매주', days: [3, '0'] },
    { type: 'add_event', kind: 'other', title: '운동', start: '7:00', end: '8:00', days: '평일' }, // repeat 없이 요일만
    { type: 'add_event', kind: 'other', title: '늦잠', start: '9:00', end: '10:00', repeat: 'weekly', days: '주말' },
    { type: 'add_event', subject: '국어', start: '6:00', end: '6:30', repeat: { freq: 'weekly', days: '월수금', until: '2026-12-31' } },
    { type: 'add_event', kind: 'other', title: '산책', start: '21:00', end: '21:30', repeat: '매일' },
  ]);
  assert.deepStrictEqual(res.ops.map((o) => o.data.ev.repeat && [o.data.ev.repeat.freq, o.data.ev.repeat.days, o.data.ev.repeat.until]), [
    ['weekly', [1, 4], null],
    ['weekly', [0, 3], null],
    ['weekly', [1, 2, 3, 4, 5], null],
    ['weekly', [0, 6], null],
    ['weekly', [1, 3, 5], '2026-12-31'],
    ['daily', [], null],
  ]);
  assert.deepStrictEqual(res.ops.map((o) => o.data.ev.date), ['2026-11-16', '2026-11-15', '2026-11-16', '2026-11-14', '2026-11-16', '2026-11-14']);
});
test('할 일·일정·시험을 번호(대문자, 숫자)나 제목으로 가리켜도 찾는다 (v3.3.1)', () => {
  const st = withEvents();
  for (const task of ['T1', 1, '1', '1번', '영어 단어 50개', '영어 단어']) {
    const { res } = check([{ type: 'complete_task', task }], st);
    assert.deepStrictEqual(res.ops.map((o) => o.line), ['완료 표시: 영어 단어 50개'], String(task));
  }
  // 여러 개에 맞는 제목이나 없는 번호는 고르지 않는다
  assert.strictEqual(check([{ type: 'complete_task', task: '정리' }], st).res.ops.length, 1); // '국어 문법 정리' 하나뿐
  assert.strictEqual(check([{ type: 'complete_task', task: '어' }], st).res.ops.length, 0); // 한 글자는 고르지 않는다
  assert.strictEqual(check([{ type: 'complete_task', task: '단어 50개 끝냄' }], st).res.ops.length, 0);
  assert.strictEqual(check([{ type: 'complete_task', task: 't9' }], st).res.ops.length, 0);
  assert.strictEqual(check([{ type: 'set_exam_date', exam: 'E1', date: '2026-12-02' }], st).res.ops.length, 1);
  assert.strictEqual(check([{ type: 'move_event', event: 'P1', start: '17:00', end: '19:00' }], st).res.ops.length, 1);
});
test('동작 이름을 대문자로 적거나 type 대신 action에 적어도 읽고, 타이머·화면은 한글 이름도 읽는다 (v3.3.1)', () => {
  const { res } = check([
    { type: 'ADD_TASK', title: '가' },
    { action: 'add-task', title: '나' },
    { type: 'start_timer', kind: '스톱워치' },
    { type: 'open_view', view: '시간표' },
  ]);
  assert.deepStrictEqual(res.ops.map((o) => o.line), ['할 일 추가: 가', '할 일 추가: 나', '스톱워치 시작', '화면 열기: 타임테이블']);
  assert.strictEqual(check([{ type: 'start_timer', kind: '집중' }]).res.ops[0].line, '집중 타이머 시작');
  assert.strictEqual(check([{ type: 'open_view', view: '통계' }]).res.ops[0].line, '화면 열기: 통계');
});
test('동작 목록에 주석이나 작은따옴표가 있어도 읽고, 감싼 코드 울타리는 글에 남기지 않는다 (v3.3.1)', () => {
  const want = [{ type: 'add_task', title: '가' }];
  assert.deepStrictEqual(AI.parseReply('<actions>[\n  // 할 일 추가\n  {"type":"add_task","title":"가"} /* 끝 */\n]</actions>').actions, want);
  assert.deepStrictEqual(AI.parseReply("<actions>[{'type':'add_task','title':'가'}]</actions>").actions, want);
  // 글자 속의 // 와 작은따옴표는 그대로
  assert.deepStrictEqual(AI.parseReply('<actions>[{"type":"add_task","title":"https://a.b/c it\'s"}]</actions>').actions, [{ type: 'add_task', title: "https://a.b/c it's" }]);
  const r = AI.parseReply('넣을게요.\n```json\n<actions>[{"type":"add_task","title":"가"}]</actions>\n```');
  assert.deepStrictEqual([r.text, r.actions], ['넣을게요.', want]);
  assert.strictEqual(AI.parseReply('넣을게요.\n<actions>[{"type":"add_task","title":"가"}]</actions>\n확인해 주세요!').text, '넣을게요.\n\n확인해 주세요!');
});
test('지난 대화는 질문과 답이 번갈아 가게 맞추고, 답을 못 받은 질문은 뺀다 (v3.3.1)', () => {
  const ctx = AI.buildContext(sample(), NOW);
  const hist = [
    { role: 'assistant', text: '먼저 온 답' }, // 앞에 답만 있으면 뺀다
    { role: 'user', text: '못 받은 질문' }, // 오류가 나서 답이 없다
    { role: 'user', text: '질문 1' },
    { role: 'assistant', text: '답 1\n- 줄바꿈은 남긴다' },
    { role: 'user', text: '질문 2' }, // 답을 못 받았다
  ];
  const msgs = AI.messages('새 질문', ctx, hist, false);
  assert.deepStrictEqual(msgs.slice(1), [
    { role: 'user', content: '질문 1' },
    { role: 'assistant', content: '답 1\n- 줄바꿈은 남긴다' },
    { role: 'user', content: '새 질문' },
  ]);
  assert.ok(msgs[0].content.includes('[앱 기록'));
});
test('인용(>)과 취소선(~~)을 글자 그대로 두지 않는다 (v3.3.1)', () => {
  assert.strictEqual(AI.md('예문:\n\n> *Ojalá que llueva.*\n> (비가 오면 좋겠어요)\n\n끝'), '<p>예문:</p><blockquote><i>Ojalá que llueva.</i><br>(비가 오면 좋겠어요)</blockquote><p>끝</p>');
  assert.strictEqual(AI.md('1. **Ojalá**\n   > Ojalá que llueva.\n2. 둘'), '<ol><li><b>Ojalá</b><br>Ojalá que llueva.</li><li>둘</li></ol>');
  assert.strictEqual(AI.md('~~틀림~~ 맞음, 3 > 2'), '<p><s>틀림</s> 맞음, 3 &gt; 2</p>');
  assert.strictEqual(AI.md('> <b>태그</b>'), '<blockquote>&lt;b&gt;태그&lt;/b&gt;</blockquote>');
});

/* ---------- 기능과 탭 편집에서 꺼 둔 기능 (v3.6) ---------- */
test('꺼 둔 기능의 동작은 빼고, 왜 뺐는지와 켜는 곳을 알려 준다', () => {
  const off = (...ids) => { const st = sample(); st.settings.layout = { off: ids }; return st; };
  const tip = /기능과 탭 편집에서 켤 수 있어요/;
  let { res } = check([{ type: 'add_card', front: 'hola', back: '안녕' }, { type: 'open_view', view: 'review' }], off('review'));
  assert.strictEqual(res.ops.length, 0);
  assert.match(res.rejected[0], /복습을 꺼 두어서 카드를 만들지 않았어요/);
  assert.match(res.rejected[1], /복습 탭을 꺼 두어서 열지 않았어요/);
  assert.match(res.rejected[1], tip);
  // 타이머 탭을 끄면 집중 타이머·스톱워치 모두 (딸린 기능)
  res = check([{ type: 'start_timer', kind: 'focus' }], off('timer')).res;
  assert.match(res.rejected[0], /집중 타이머를 꺼 두어서 시작하지 않았어요/);
  res = check([{ type: 'start_timer', kind: 'stopwatch' }], off('timer')).res;
  assert.match(res.rejected[0], /스톱워치를 꺼 두어서/);
  // 집중 타이머만 꺼 두면 스톱워치는 그대로
  res = check([{ type: 'start_timer', kind: 'focus' }, { type: 'start_timer', kind: 'stopwatch' }], off('focus')).res;
  assert.strictEqual(res.ops.length, 1);
  assert.strictEqual(res.ops[0].data.kind, 'stopwatch');
  // 홈 화면 칸이나 아무것도 꺼 두지 않았으면 그대로
  res = check([{ type: 'add_card', front: 'hola', back: '안녕' }, { type: 'open_view', view: 'stats' }], off('home-tt')).res;
  assert.strictEqual(res.ops.length, 2);
});
test('AI에게 꺼 둔 기능 이름을 알려 준다 (없으면 그 줄이 없다)', () => {
  assert.ok(!AI.contextText(AI.buildContext(sample(), NOW)).includes('꺼 둔 기능'));
  const st = sample();
  st.settings.layout = { off: ['review', 'stopwatch', 'home-tt', 'ai'] };
  const text = AI.contextText(AI.buildContext(st, NOW));
  assert.match(text, /꺼 둔 기능: 복습, 스톱워치, 말로 복습, 만들어 둔 공식 덱\. /);
  assert.ok(!text.includes('타임테이블') && !text.includes('세컨드'), '홈 칸과 AI 자신은 말하지 않음');
});

/* ---------- 사진 보내기 (v4.4) ---------- */
test('사진: 세컨드가 사진에서 읽은 글(<read>)을 따로 꺼낸다', () => {
  const r = AI.parseReply('<read>1. Ojalá que no llueva.\n2. Aunque esté cansado, seguiré.  \n\n\n\nel paraguas</read>\n**뜻**\n피곤하더라도 계속할 거야.\n<cards>[{"front":"el paraguas","back":"우산"}]</cards>');
  assert.strictEqual(r.read, '1. Ojalá que no llueva.\n2. Aunque esté cansado, seguiré.\n\nel paraguas');
  assert.strictEqual(r.text, '**뜻**\n피곤하더라도 계속할 거야.');
  assert.deepStrictEqual(r.cards, [{ front: 'el paraguas', back: '우산' }]);
  assert.strictEqual(AI.parseReply('그냥 답').read, '');
  assert.strictEqual(AI.parseReply('<read>' + '가'.repeat(5000) + '</read>답').read.length, AI.LIMIT.read);
  // 답이 오는 동안: 읽은 글은 숨기고, 다 읽은 뒤의 답만 보인다
  assert.strictEqual(AI.visibleText('<read>Ojalá que'), '');
  assert.strictEqual(AI.visibleText('<rea'), '');
  assert.strictEqual(AI.visibleText('<read>Ojalá</read>\n**뜻**\n바람'), '**뜻**\n바람');
  assert.strictEqual(AI.visibleText('앞말 <read>읽는 중'), '앞말');
});
test('사진: 지시문에 사진 규칙을 붙이고, 지난 사진은 읽은 글로 대신한다', () => {
  const ctx = AI.buildContext(sample(), NOW);
  const m = AI.messages('4번 해석해 줘', ctx, [], false, { photo: true });
  assert.ok(m[0].content.includes(AI.PROMPT_PHOTO) && m[0].content.includes('<read>'));
  assert.ok(!AI.messages('안녕', ctx, [], false)[0].content.includes('[사진]'));
  const hist = [
    { role: 'user', text: '4번 해석해 줘', photo: true },
    { role: 'assistant', text: '피곤하더라도 계속 공부할 거야.', read: '4. Aunque esté cansado, seguiré estudiando.\nel paraguas · la nube' },
  ];
  const next = AI.messages('단어도 카드로 만들어 줘', ctx, hist, false);
  assert.strictEqual(next.length, 4);
  assert.strictEqual(next[1].content, '[사진을 붙여 보냄]\n4번 해석해 줘');
  assert.strictEqual(next[2].content, '<read>4. Aunque esté cansado, seguiré estudiando.\nel paraguas · la nube</read>\n피곤하더라도 계속 공부할 거야.');
  assert.match(next[0].content, /지난 대화의 <read>/);
  assert.ok(!next[0].content.includes(AI.PROMPT_PHOTO)); // 이번엔 사진이 없다
  // 이번에도 사진을 붙이면 '읽은 글을 쓰지 말라'는 말은 넣지 않는다
  assert.ok(!AI.messages('이건?', ctx, hist, false, { photo: true })[0].content.includes('지난 대화의 <read>'));
  // 읽은 글은 1200자보다 길게 남긴다
  const long = AI.messages('다음', ctx, [{ role: 'user', text: 'q', photo: true }, { role: 'assistant', text: 'a', read: '가'.repeat(1900) }], false);
  assert.ok(long[2].content.includes('가'.repeat(1900)));
});
test('사진: 카드로 만들어 달라는 말은 앱 정보 없이 보낸다 (사진의 단어를 카드 후보로)', () => {
  assert.strictEqual(AI.needsApp('카드로 만들어 줘'), true);
  assert.strictEqual(AI.needsApp('카드로 만들어 줘', true), false);
  assert.strictEqual(AI.needsApp('단어 복습 카드로 만들어 줘', true), false);
  assert.strictEqual(AI.needsApp('이 시간표 일정으로 넣어 줘', true), true);
  assert.strictEqual(AI.needsApp('해석해 줘', true), false);
});
