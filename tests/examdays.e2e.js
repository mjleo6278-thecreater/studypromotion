// 4.8 테스트: 시험을 일차·과목별로 넣기 (여러 날에 나눠 보는 시험)
//  ① 하루짜리 시험(12/3)을 시험 편집 창에서 '여러 날에 나눠 봐요'로 바꾸고 일차마다 날짜·과목 넣기
//  ② 범위 탭: 다음 일차 D-day, 과목별 오늘 몫, 일차별 묶음, 끝난 시험 접기, 보드 보기 카드 표시
//  ③ 홈: 시험 준비 일차 목록, 오늘 할 범위는 안 본 과목만 시험 가까운 순서로
//  ④ 플래너·타임테이블·공부 시작하기  ⑤ 하루짜리로 되돌리기  ⑥ 새 시험을 여러 날로 만들기  ⑦ 화면 크기
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});

// 오늘 = 2026-12-04(금) 17:30, 한국 시각. 기말고사를 하루짜리(12/3)로 넣어 둔 상태에서 시작
const NOW = new Date('2026-12-04T17:30:00+09:00').getTime();
const SUBJ = [
  ['c1', '국제경제', '#e3ae24', [['무역 이론', 60, 1], ['환율', 50, 1]]],
  ['c2', '심화영어작문', '#9468d9', [['단어장 2', 40, 1]]],
  ['c3', '한국사', '#ef7d3c', [['조선 후기', 50, 1], ['일제 강점기', 60, 0]]],
  ['c4', '수학', '#3d96e0', [['급수', 60, 1]]],
  ['c5', '국어', '#e05a4f', [['문학 1~4강', 90, 1], ['문학 5~8강', 90, 0], ['문법 정리', 60, 0], ['비문학 기출', 80, 0]]],
  ['c6', '영어', '#45a865', [['본문 1과', 50, 1], ['본문 2과', 50, 0], ['본문 3과', 50, 0], ['어법 프린트', 40, 0]]],
  ['c7', '전공어', '#2aa893', [['표현 암기 1~4', 60, 0], ['동사 변화', 50, 0], ['본문 해석', 70, 0]]],
];
function seed() {
  const topics = [];
  SUBJ.forEach(([id, title, color, items], i) => {
    topics.push({ id, examId: 'e1', parentId: null, kind: 'topic', title, order: i, x: (i % 4) * 320, y: Math.floor(i / 4) * 360, color, flags: {} });
    items.forEach(([t, est, done], j) => topics.push({ id: `${id}-${j}`, examId: 'e1', parentId: id, kind: 'topic', title: t, order: j, est, done: !!done, flags: {} }));
  });
  return {
    subjects: SUBJ.map(([id, name, color]) => ({ id: 's' + id, name, color })),
    topics,
    tasks: [],
    exams: [{ id: 'e1', name: '2학기 기말고사', date: '2026-12-03', createdAt: 1 }],
    activeExamId: 'e1',
    settings: { dailyGoalMin: 240 },
  };
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const assert = (c, msg) => { if (!c) throw new Error('실패: ' + msg); console.log('ok -', msg); };
  const browser = await chromium.launch();
  const errors = [];

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
  await ctx.addInitScript((data) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.setItem('studypromotion.welcomeClosed', '1');
    localStorage.setItem('studypromotion.v1', JSON.stringify(Object.assign({ cards: [], sessions: [], reviewLog: [], strokes: [], boardView: {}, events: [], decks: [] }, data)));
  }, seed());
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.clock.install({ time: NOW });
  await page.goto(base + '#board');
  await page.waitForFunction(() => window.App && window.Scope);
  await page.waitForTimeout(300);
  const state = () => page.evaluate(() => JSON.parse(JSON.stringify(App.store.get())));
  const tapIn = async (sel) => { await page.waitForSelector('.ui-back.in ' + sel); await page.tap('.ui-back.in ' + sel); await page.waitForTimeout(150); };
  const text = (sel) => page.textContent(sel);
  // 일차 줄: 화면 순서대로 [번호, 날짜, 과목들]
  const rowsOf = () => page.$$eval('#ee-days .ee-day', (els) => els.map((e) => [e.querySelector('.ee-n').textContent, e.querySelector('.ee-dt').value, [...e.querySelectorAll('.ee-chip')].map((c) => c.firstChild.textContent).join('·')]));
  const lastRow = async () => (await page.$$('#ee-days .ee-day')).length - 1;
  const pickFor = async (rowIdx, names) => {
    const i = await page.$eval(`#ee-days .ee-day:nth-child(${rowIdx + 1})`, (e) => e.dataset.edRow);
    await page.tap(`#ee-days [data-ed-add="${i}"]`);
    await page.waitForSelector('.ui-back.in .ui-ee-pick');
    for (const n of names) {
      // 이름이 꼭 같은 칩 ('영어'가 '심화영어작문'에 걸리지 않게)
      const key = await page.$$eval('.ui-back.in .ee-pk[data-pk]', (els, nm) => { const b = els.find((e) => e.firstChild && e.firstChild.textContent.replace(/^✓ /, '') === nm || e.childNodes[0].textContent.replace(/^✓ /, '').trim() === nm); return b ? b.dataset.pk : null; }, n);
      if (!key) throw new Error('칩 없음: ' + n);
      await tapIn(`.ee-pk[data-pk="${key}"]`);
    }
    await tapIn('[data-pk-done]');
    await page.waitForTimeout(250);
  };

  /* ===== ① 하루짜리 → 여러 날 ===== */
  assert(/D\+1/.test(await text('#bb-dday')), '처음엔 하루짜리(12/3)라 이미 D+1: ' + await text('#bb-dday'));
  await page.tap('#bb-dday');
  await page.waitForSelector('#exam-dlg:not([hidden])');
  assert(await page.isVisible('#ee-date') && !(await page.isVisible('#ee-days')), 'D-day를 누르면 시험 편집 창, 처음엔 하루짜리 날짜 칸');
  await page.tap('#exam-dlg [data-ed-multi="1"]');
  await page.waitForTimeout(150);
  assert(!(await page.isVisible('#ee-date')) && await page.isVisible('#ee-days'), "'여러 날에 나눠 봐요'를 누르면 일차 칸");
  assert(JSON.stringify(await rowsOf()) === JSON.stringify([['1일차', '2026-12-03', '']]), '1일차는 원래 시험 날짜로: ' + JSON.stringify(await rowsOf()));
  assert(/날짜 안 정한 과목: 국제경제 · 심화영어작문 · 한국사 · 수학 · 국어 · 영어 · 전공어/.test(await text('#ee-days .ee-foot')), '아직 날짜 안 정한 과목 7개');
  await pickFor(0, ['국제경제', '심화영어작문']);
  assert((await rowsOf())[0][2] === '국제경제·심화영어작문', '1일차에 과목 두 개');
  await page.tap('#ee-days [data-ed-new]');
  await page.waitForTimeout(150);
  assert((await rowsOf())[1][1] === '2026-12-04', '＋ 일차 추가 = 다음 날');
  await pickFor(1, ['한국사', '수학']);
  await page.tap('#ee-days [data-ed-new]');
  await page.waitForTimeout(150);
  const r3 = await lastRow();
  await page.fill(`#ee-days .ee-day:nth-child(${r3 + 1}) .ee-dt`, '2026-12-07');
  await page.dispatchEvent(`#ee-days .ee-day:nth-child(${r3 + 1}) .ee-dt`, 'change');
  await page.waitForTimeout(150);
  await pickFor(2, ['국어']);
  await page.tap('#ee-days [data-ed-new]');
  await page.waitForTimeout(150);
  await pickFor(3, ['영어', '전공어', '국어']); // 국어는 3일차에서 옮겨 왔다가
  let rows = await rowsOf();
  assert(rows[2][2] === '' && rows[3][2] === '영어·전공어·국어', '다른 날 과목을 고르면 이 날로 옮김: ' + JSON.stringify(rows));
  // 4일차의 국어 칩 ✕로 빼고, 3일차에 다시
  await page.tap('#ee-days .ee-day:nth-child(4) .ee-chip:has-text("국어")');
  await page.waitForTimeout(150);
  await pickFor(2, ['국어']);
  rows = await rowsOf();
  assert(JSON.stringify(rows) === JSON.stringify([['1일차', '2026-12-03', '국제경제·심화영어작문'], ['2일차', '2026-12-04', '한국사·수학'], ['3일차', '2026-12-07', '국어'], ['4일차', '2026-12-08', '영어·전공어']]), '일차 넷: ' + JSON.stringify(rows));
  assert(/7과목 모두 날짜 정함/.test(await text('#ee-days .ee-foot')), '모두 날짜 정함');
  await page.tap('#exam-edit-form button[type="submit"]');
  await page.waitForTimeout(300);
  let st = await state();
  const ex = st.exams[0];
  const dates = Object.fromEntries(st.topics.filter((t) => !t.parentId).map((t) => [t.title, t.examDate]));
  assert(ex.multi === true && ex.date === '2026-12-08', '저장: 여러 날 시험, 시험 날짜 = 마지막 날');
  assert(dates['국제경제'] === '2026-12-03' && dates['수학'] === '2026-12-04' && dates['국어'] === '2026-12-07' && dates['전공어'] === '2026-12-08', '과목 카드마다 보는 날');

  /* ===== ② 범위 탭 ===== */
  assert((await text('#bb-dday')) === '3일차 D-3', '범위 탭 D-day는 다음 일차: ' + await text('#bb-dday'));
  assert(/오늘 할 양 2시간 37분 남음/.test(await text('#board-pace')) && /다음 시험 3일차 D-3 국어/.test(await text('#board-pace')), '오늘 할 양 = 과목별 몫의 합: ' + (await text('#board-pace')).replace(/\s+/g, ' '));
  await page.tap('#bp-toggle');
  await page.waitForTimeout(150);
  const parts = await page.$$eval('#board-pace .xd-pg-row', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  assert(parts.length === 3 && /국어 3일차 D-3\s*남은 3시간 50분\s*오늘 1시간 17분/.test(parts[0]) && /전공어 4일차 D-4\s*남은 3시간\s*오늘 45분/.test(parts[2]), '자세히: 과목마다 남은 시간·오늘 몫 ' + JSON.stringify(parts));
  assert(/끝난 1·2일차 과목은 빠져요/.test(await text('#board-pace .xd-pg-sum')), '끝난 일차는 빠진다는 설명');
  await page.tap('#bp-toggle');
  assert(/남은 3과목 20% · 남은 9시간 10분/.test(await text('.sl-prog b')), '목록 머리: 남은 과목만 진행률');
  const groups = await page.$$eval('#board-cards .xd-grp', (els) => els.map((g) => g.querySelector('.xd-group').textContent.replace(/\s+/g, ' ').trim() + ' = ' + [...g.querySelectorAll('.bcard-title')].map((t) => t.textContent).join('·')));
  assert(groups.length === 2 && /^3일차 12월 7일 \(월\)\s*D-3 = 국어$/.test(groups[0]) && /^4일차 12월 8일 \(화\)\s*D-4 = 영어·전공어$/.test(groups[1]), '일차별 묶음: ' + JSON.stringify(groups));
  assert(!(await page.$('#board-cards .bcard[data-id="c1"]')), '끝난 과목 카드는 접혀 있음');
  assert(/끝난 시험 · 1~2일차\s*4과목/.test(await text('#board-cards .xd-past')), "맨 아래 '끝난 시험 · 1~2일차 4과목'");
  await page.tap('#board-cards .xd-past');
  await page.waitForTimeout(200);
  const shut = await page.$$eval('#board-cards .xd-grp.shut .xd-group', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  assert(shut.length === 2 && /1일차.*끝/.test(shut[0]) && /2일차.*오늘 · 끝/.test(shut[1]) && await page.isVisible('#board-cards .bcard[data-id="c3"]'), '펼치면 1·2일차 과목 (흐리게): ' + JSON.stringify(shut));
  await page.tap('#board-cards .xd-past');
  // 같은 일차 안에서는 과목 순서를 꾹 눌러 옮길 수 있다 (다른 일차로는 안 감)
  const sib = await page.$eval('#board-cards .bcard[data-id="c6"]', (el) => [...el.parentElement.children].filter((x) => x.matches('.bcard')).map((x) => x.dataset.id).join());
  assert(sib === 'c6,c7', '꾹 눌러 옮기는 순서는 같은 일차 안: ' + sib);
  // 보드 보기: 카드 머리 아래 일차
  await page.tap('[data-scope-mode="board"]');
  await page.waitForTimeout(500);
  assert(/3일차 · 12\/7 \(월\) · D-3/.test(await text('.bcard[data-id="c5"] .bday')) && /1일차 · 12\/3 \(목\) · 시험 끝/.test(await text('.bcard[data-id="c1"] .bday')), '보드 카드에 일차');
  assert(await page.$eval('.bcard[data-id="c1"]', (e) => e.classList.contains('xd-shut')), '본 과목 카드는 흐리게');
  await page.evaluate(() => { const b = document.querySelector('[data-scope-mode="list"]'); b.click(); });
  await page.waitForTimeout(400);

  /* ===== ③ 홈 ===== */
  await page.evaluate(() => App.go('home'));
  await page.waitForTimeout(300);
  assert((await text('#h-exams .exam-row .badge')) === '3일차 D-3', '홈 시험 준비 D-day');
  const sched = await page.$$eval('#h-exams .xd-sched li', (els) => els.map((e) => e.className + ':' + [...e.children].map((c) => c.children.length ? [...c.children].map((x) => x.textContent).join('·') : c.textContent).join(' ')));
  assert(sched.length === 4 && /^past:1일차 12\/3 \(목\) 국제경제·심화영어작문 끝$/.test(sched[0]) && /^past:2일차 .* 오늘 · 끝$/.test(sched[1]) && /^next:3일차 12\/7 \(월\) 국어 D-3$/.test(sched[2]) && /^:4일차/.test(sched[3]), '일차 목록 ' + JSON.stringify(sched));
  assert(/남은 3과목 20% · 남은 9시간 10분 · 오늘 2시간 37분 더/.test(await text('#h-exams .exam-pct')), '진행: ' + await text('#h-exams .exam-pct'));
  assert(await page.isVisible('#h-next-panel'), "'오늘 할 범위'가 다시 보임 (예전엔 시험이 끝난 것으로 봐서 사라졌음)");
  assert(/^3일차 국어부터 · 오늘 2시간 37분 더$/.test(await text('#h-next-sub')), '오늘 할 범위 제목: ' + await text('#h-next-sub'));
  const next = await page.$$eval('#h-next .next-item', (els) => els.map((e) => e.querySelector('.next-title').textContent + '|' + e.querySelector('.xd-tag').textContent));
  assert(JSON.stringify(next) === JSON.stringify(['문학 5~8강|3일차 D-3', '본문 2과|4일차 D-4', '표현 암기 1~4|4일차 D-4']), '시험 가까운 과목부터 과목마다 몫만큼: ' + JSON.stringify(next));
  // 오늘 할 범위에서 국어를 체크하면 국어 오늘 몫 끝 → 영어·전공어만 남음
  await page.tap('#h-next [data-next-check="c5-1"]');
  await page.waitForTimeout(300);
  const next2 = await page.$$eval('#h-next .next-item .next-title', (els) => els.map((e) => e.textContent));
  assert(!next2.includes('문학 5~8강') && !next2.some((t) => /문법/.test(t)), '국어 몫을 채우면 국어는 오늘 목록에서 빠짐: ' + JSON.stringify(next2));
  await page.evaluate(() => App.store.undo());
  await page.waitForTimeout(200);

  /* ===== ④ 플래너·타임테이블·공부 시작하기 ===== */
  await page.evaluate(() => App.go('plan'));
  await page.waitForTimeout(300);
  assert((await text('#pl-strip [data-pl-day="2026-12-03"] span')) === '1일차', '플래너 띠: 지난 3일에 1일차');
  assert(/시험 2일차 · 한국사·수학/.test(await text('#pl-sum .pl-dday')), '오늘은 2일차 시험 날: ' + await text('#pl-sum .pl-dday'));
  await page.tap('#pl-strip [data-pl-day="2026-12-05"]');
  await page.waitForTimeout(200);
  assert(/2학기 기말고사 3일차 D-2/.test(await text('#pl-sum .pl-dday')), '토요일엔 다음 일차 D-day: ' + await text('#pl-sum .pl-dday'));
  await page.tap('#pl-strip [data-pl-nav="7"]');
  await page.waitForTimeout(200);
  await page.tap('#pl-strip [data-pl-day="2026-12-07"]');
  await page.waitForTimeout(200);
  assert((await text('#pl-strip [data-pl-day="2026-12-07"] span')) === '3일차' && (await text('#pl-strip [data-pl-day="2026-12-08"] span')) === '4일차', '다음 주 띠: 3일차·4일차');
  assert(/시험 3일차 · 국어/.test(await text('#pl-sum .pl-dday')), '시험 날: ' + await text('#pl-sum .pl-dday'));
  await page.tap('[data-pl-mode="week"]');
  await page.waitForTimeout(250);
  assert(/시험 · 2학기 기말고사 3일차 · 국어/.test(await text('#pl-week [data-pl-wd="2026-12-07"]')) && /4일차 · 영어·전공어/.test(await text('#pl-week [data-pl-wd="2026-12-08"]')), '주간 보기에 일차·과목');
  await page.tap('[data-pl-mode="day"]');
  await page.evaluate(() => App.go('timetable'));
  await page.waitForTimeout(200);
  await page.tap('[data-tt-mode="week"]');
  await page.waitForTimeout(250);
  assert(/시험 2학기 기말고사 3일차 D-3 · 12월 7일 \(월\) · 국어/.test((await text('#wk-exam')).replace(/\s+/g, ' ')), '타임테이블 주간: ' + (await text('#wk-exam')).replace(/\s+/g, ' '));
  await page.tap('[data-tt-mode="day"]');
  // 공부 시작하기: 이미 본 한국사는 범위가 안 나오고, 국어는 '3일차 D-3'
  await page.evaluate(() => App.go('home'));
  await page.waitForTimeout(200);
  await page.tap('#h-start');
  await tapIn('.ch-opt:has(b:text-is("국어"))');
  await page.waitForSelector('.ui-back.in .ch-head');
  assert(/2학기 기말고사 3일차 D-3/.test(await text('.ui-back.in .ui-sheet')), '공부 시작하기 범위 묶음에 일차');
  await page.tap('.ui-back.in [data-ui-close]');
  await page.waitForTimeout(250);
  await page.tap('#h-start');
  await tapIn('.ch-opt:has(b:text-is("한국사"))');
  await page.waitForTimeout(250);
  assert(!/일제 강점기/.test(await text('body')), '이미 본 한국사는 범위에 안 나옴');
  if (await page.$('.ui-back.in')) { await page.tap('.ui-back.in [data-ui-close]').catch(() => {}); await page.waitForTimeout(250); }
  if (await page.evaluate(() => window.Stopwatch && window.Stopwatch.running)) await page.evaluate(() => window.Stopwatch.stop && window.Stopwatch.stop());

  /* ===== ⑤ 하루짜리로 되돌리기 ===== */
  await page.evaluate(() => App.go('board'));
  await page.waitForTimeout(300);
  await page.tap('#bb-dday');
  await page.waitForSelector('#exam-dlg:not([hidden])');
  assert((await rowsOf()).length === 4, '다시 열면 일차 넷 그대로');
  await page.tap('#exam-dlg [data-ed-multi="0"]');
  assert((await page.inputValue('#ee-date')) === '2026-12-08', '하루짜리로 바꾸면 날짜 칸에 마지막 날');
  await page.fill('#ee-date', '2026-12-10');
  await page.tap('#exam-edit-form button[type="submit"]');
  await page.waitForTimeout(300);
  st = await state();
  assert(!st.exams[0].multi && st.exams[0].date === '2026-12-10' && !st.topics.some((t) => t.examDate), '하루짜리로: 과목 날짜는 지움');
  assert((await text('#bb-dday')) === 'D-6', '하루짜리 D-day');
  await page.evaluate(() => App.store.undo());
  await page.waitForTimeout(300);
  st = await state();
  assert(st.exams[0].multi && st.topics.find((t) => t.id === 'c5').examDate === '2026-12-07', '되돌리기로 여러 날 시험으로 돌아옴');

  /* ===== ⑥ 새 시험을 여러 날로 만들기 (새 과목 직접 적기) ===== */
  await page.evaluate(() => { document.querySelector('#bb-more').click(); });
  await page.tap('[data-act="new-exam"]');
  await page.waitForSelector('#exam-dlg:not([hidden])');
  await page.fill('#ee-name', '수행평가 주간');
  await page.tap('#exam-dlg [data-ed-multi="1"]');
  assert(!(await page.isVisible('#ee-subjects-wrap')), '여러 날이면 과목 고르기 칩은 숨김 (일차마다 고름)');
  await page.fill('#ee-days .ee-day:nth-child(1) .ee-dt', '2026-12-14');
  await page.dispatchEvent('#ee-days .ee-day:nth-child(1) .ee-dt', 'change');
  await page.waitForTimeout(150);
  await page.tap('#ee-days [data-ed-add]');
  await page.waitForSelector('.ui-back.in .ui-ee-pick');
  await page.fill('.ui-back.in .ee-pk-in', '체육');
  await page.tap('.ui-back.in [data-pk-add]');
  await page.waitForTimeout(150);
  await tapIn('[data-pk-done]');
  await page.tap('#ee-days [data-ed-new]');
  await page.waitForTimeout(150);
  await pickFor(1, ['정보']);
  assert(JSON.stringify(await rowsOf()) === JSON.stringify([['1일차', '2026-12-14', '체육'], ['2일차', '2026-12-15', '정보']]), '새 시험 일차: ' + JSON.stringify(await rowsOf()));
  await page.tap('#exam-edit-form button[type="submit"]');
  await page.waitForTimeout(400);
  st = await state();
  const nx = st.exams.find((e) => e.name === '수행평가 주간');
  const nc = st.topics.filter((t) => t.examId === (nx && nx.id) && !t.parentId);
  assert(nx && nx.multi && nx.date === '2026-12-15' && nc.length === 2 && nc.find((c) => c.title === '체육').examDate === '2026-12-14' && nc.find((c) => c.title === '정보').examDate === '2026-12-15', '새 시험: 과목 카드와 날짜');
  assert((await text('#bb-dday')) === '1일차 D-10', '새 시험 D-day: ' + await text('#bb-dday'));
  // 날짜 없는 일차로 저장하면 알려 주고 창은 그대로
  await page.tap('#bb-dday');
  await page.waitForSelector('#exam-dlg:not([hidden])');
  await page.tap('#ee-days [data-ed-new]');
  await page.fill('#ee-days .ee-day:nth-child(3) .ee-dt', '');
  await page.dispatchEvent('#ee-days .ee-day:nth-child(3) .ee-dt', 'change');
  await page.waitForTimeout(150);
  await pickFor(2, ['체육']);
  await page.tap('#exam-edit-form button[type="submit"]');
  await page.waitForTimeout(250);
  assert(await page.isVisible('#exam-dlg') && /날짜를 안 정한 일차/.test(await text('#toast')), '날짜 없는 일차는 저장 안 됨');
  await page.tap('#ee-cancel');

  /* ===== ⑦ 화면 크기: 넘치지 않음 ===== */
  await page.evaluate(() => { App.store.update((s) => { s.activeExamId = 'e1'; }, { silent: true }); App.go('board'); });
  await page.waitForTimeout(300);
  for (const [w, h] of [[360, 740], [800, 380]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.tap('#bb-dday');
    await page.waitForSelector('#exam-dlg:not([hidden])');
    const box = await page.$eval('#exam-dlg .ask-box', (el) => { const r = el.getBoundingClientRect(); return { w: r.width, top: r.top, bottom: r.bottom, sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight }; });
    assert(box.top >= 0 && box.bottom <= h + 1 && box.sw <= box.cw + 1, `${w}x${h}: 시험 편집 창이 화면 안, 가로로 안 넘침`);
    const save = await page.$eval('#exam-edit-form button[type="submit"]', (el) => { const r = el.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { bottom: r.bottom, hit: !!t && el.contains(t) }; });
    assert(save.bottom <= h && save.hit, `${w}x${h}: 일차가 많아도 저장 단추가 스크롤 없이 보이고 눌림`);
    await page.tap('#ee-cancel');
    await page.evaluate(() => App.go('home'));
    await page.waitForTimeout(200);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert(over <= 0, `${w}x${h}: 홈 가로 넘침 없음`);
    await page.evaluate(() => App.go('board'));
    await page.waitForTimeout(200);
  }

  /* ===== ⑧ 키보드: 과목 고르기 창을 Esc로 닫은 뒤 Esc 한 번 더 → 시험 창도 닫힘 ===== */
  await page.setViewportSize({ width: 390, height: 844 });
  await page.tap('#bb-dday');
  await page.waitForSelector('#exam-dlg:not([hidden])');
  await page.tap('#ee-days [data-ed-add]');
  await page.waitForSelector('.ui-back.in .ui-ee-pick');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  assert(!(await page.$('.ui-back.in .ui-ee-pick')) && await page.isVisible('#exam-dlg') && await page.evaluate(() => !!document.activeElement.closest('#exam-dlg')), 'Esc: 고르기 창만 닫히고 초점은 시험 창 안');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  assert(!(await page.isVisible('#exam-dlg')), 'Esc 한 번 더: 시험 창도 닫힘');

  assert(!errors.length, '페이지 오류 없음 ' + errors.join(' | '));
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
