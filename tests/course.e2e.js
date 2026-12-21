// 5.1 인강 강좌 진도표·방학 목표 넣기 (js/course.js, js/scope.js addCourse 등)
//  1) 홈 겨울방학 칸 '방학 목표 만들기' → 범위 탭 '겨울방학 목표'(줄글 창 없음) + 목표 종류 고르기 → 인강 강좌 넣기 창
//  2) 강좌 넣기: 하루 몇 강 미리 보기 → 진도표(지금 강 둘레만), 개학 D-day
//  3) 칸 누르기 → 체크, 한 강 다 끝내면 지금 강이 다음 강으로, 전체 보기
//  4) 'n강 시작' → 집중 타이머 → 끝나면 '2강, 무엇을 했어요?' → 고른 칸 체크 + ＋1강
//  5) 강좌 고치기(강 수·단계), 교재·기출·단어 목표, 시험 범위에도 '＋ 인강 강좌'
//  6) 공부 시작하기(스톱워치) 고르기에 강좌는 지금 강 하나만, 보드 보기·패드·어두운 화면
// 스크린샷: SHOTS=폴더
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const SHOTS = process.env.SHOTS || '';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
const NOW = '2027-01-05T15:00:00+09:00'; // 방학 5일째
const VAC = { start: '2027-01-01', end: '2027-03-01', school: ['2027-01-18', '2027-01-19'], goal: 360, morning: 540 };
function seed(extra) {
  return Object.assign({
    subjects: [{ id: 's1', name: '수학', color: '#3d96e0' }, { id: 's2', name: '영어', color: '#45a865' }],
    sessions: [], tasks: [], exams: [], topics: [], activeExamId: null,
    settings: { dailyGoalMin: 240, focusMin: 25, breakMin: 5, vac: VAC },
  }, extra || {});
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const assert = (c, msg) => { if (!c) throw new Error('실패: ' + msg); console.log('ok -', msg); };
  const browser = await chromium.launch();
  const errors = [];
  const newPage = async (data, opts) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 }, opts || {}));
    await ctx.addInitScript((d) => {
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      localStorage.setItem('studypromotion.welcomeClosed', '1');
      localStorage.setItem('studypromotion.ot', JSON.stringify({ s: 'w2027', step: 0, off: true }));
      localStorage.setItem('studypromotion.storySeen', 'winter-2,winter-new,shower-1');
      localStorage.setItem('studypromotion.v1', JSON.stringify(Object.assign({ cards: [], reviewLog: [], strokes: [], boardView: {}, events: [], decks: [] }, d)));
    }, data);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|status of (400|401|403|404)|jsdelivr/.test(m.text()) && errors.push(m.text()));
    await page.clock.install({ time: new Date(NOW) });
    await page.goto(base + 'index.html');
    await page.waitForFunction(() => window.App && window.Course && window.Board);
    await page.waitForTimeout(300);
    return page;
  };
  const shot = async (page, name, sel) => { if (!SHOTS) return; await page.waitForTimeout(250); if (sel) await page.locator(sel).first().screenshot({ path: path.join(SHOTS, name + '.png') }); else await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  const tap = async (page, sel) => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await l.tap(); await page.waitForTimeout(120); };
  const text = (page, sel) => page.$eval(sel, (e) => e.textContent.replace(/\s+/g, ' ').trim());
  const state = (page) => page.evaluate(() => App.store.get());
  const toastOf = (page) => page.$eval('#toast', (e) => e.textContent);
  const sheetTitle = (page) => page.$eval('.ui-back.in .ui-sheet-head b', (e) => e.textContent);
  const chooseOpt = async (page, label) => { await page.waitForSelector('.ui-back.in .ch-opt'); await page.locator('.ui-back.in .ch-opt', { hasText: label }).first().tap(); await page.waitForTimeout(250); };

  /* ===== 1) 방학 목표 만들기 → 범위 탭 + 목표 종류 ===== */
  let page = await newPage(seed());
  await page.evaluate(() => App.go('home'));
  await tap(page, '[data-wv="goals"]');
  await page.waitForTimeout(300);
  assert(await page.evaluate(() => App.view) === 'board' && !(await page.$('#wv-goals')), '줄글 창 대신 범위 탭으로');
  let st = await state(page);
  const vacEx = st.exams.find((e) => e.vac);
  assert(vacEx && st.activeExamId === vacEx.id && vacEx.date === '2027-03-01', "'겨울방학 목표'를 만들어 바로 엶");
  assert(/어떤 목표/.test(await sheetTitle(page)), '목표 종류 고르기 창');
  assert(/개학 D-56/.test(await text(page, '#bb-dday')), '시험 대신 개학 D-day (3/2까지 56일)');
  await shot(page, '01-goal-kinds');
  await chooseOpt(page, '인강 강좌');
  assert(!(await page.$eval('#crs-dlg', (d) => d.hidden)), '인강 강좌 넣기 창');

  /* ===== 2) 강좌 넣기 ===== */
  await page.fill('#crs-name', '수1 개념 완성');
  await page.fill('#crs-n', '42');
  await tap(page, '#crs-subj [data-crs-subj="수학"]');
  await page.waitForTimeout(100);
  assert(/하루 1강씩\(4칸\)이면 개학 전에 끝나요/.test(await text(page, '#crs-preview')), '미리 보기: 하루 1강씩(4칸)이면 개학 전에');
  await tap(page, '#crs-steps [data-crs-step="워크북"]');
  await tap(page, '#crs-steps [data-crs-step="__add"]');
  await page.fill('#crs-step-in', '오답 정리');
  await tap(page, '#crs-step-ok');
  assert(/4칸/.test(await text(page, '#crs-preview')) && (await page.$$eval('#crs-steps .crs-step.active', (l) => l.map((b) => b.textContent))).join(',') === '1강 듣기,2복습,3본교재,4오답 정리', '단계 빼고 직접 넣기 (고른 순서대로 번호)');
  await tap(page, '#crs-steps [data-crs-step="오답 정리"]');
  await tap(page, '#crs-steps [data-crs-step="워크북"]');
  await shot(page, '02-course-dialog', '#crs-form');
  await tap(page, '#crs-ok');
  await page.waitForTimeout(300);
  st = await state(page);
  const course = st.topics.find((n) => n.course);
  const card = st.topics.find((n) => n.id === course.parentId);
  assert(course && course.title === '수1 개념 완성' && card.title === '수학' && card.examId === vacEx.id, '수학 카드 아래 강좌');
  assert(st.topics.filter((n) => n.parentId === course.id).length === 42 && st.topics.filter((n) => n.step).length === 168, '42강 × 4칸');
  assert(await page.$$eval('.crs-grid tbody tr', (l) => l.length) === 5 && /오늘: 1강/.test(await text(page, '.crs-meta')) && /하루 1강씩/.test(await text(page, '.crs-meta')), '진도표는 지금 강 둘레 5줄 + 오늘: 1강');
  assert((await page.$$eval('.crs-grid thead th', (l) => l.map((x) => x.textContent))).join('|') === '강|강 듣기|복습|본교재|워크북', '칸 = 강 듣기·복습·본교재·워크북');

  /* ===== 3) 칸 누르기 ===== */
  const cellSel = (row, col) => `.crs-grid tbody tr:nth-child(${row}) td:nth-child(${col + 1}) .crs-cell`;
  for (let c = 1; c <= 4; c++) await tap(page, cellSel(1, c));
  await page.waitForTimeout(150);
  assert(/1강 끝! 폰이 한 칸 전진/.test(await toastOf(page)), '1강 네 칸 다 → 폰 전진');
  assert(/오늘: 2강/.test(await text(page, '.crs-meta')) && /1\/42강/.test(await text(page, '.crs .bcount')), '지금 강 = 2강, 1/42강');
  await tap(page, cellSel(2, 1));
  assert(await page.$eval('.crs-grid tbody tr.cur td:nth-child(2) .crs-cell', (b) => b.classList.contains('on')), '2강 강 듣기 체크');
  await shot(page, '03-course-grid');
  await tap(page, '[data-crs-open]');
  assert(await page.$$eval('.crs-grid tbody tr', (l) => l.length) === 42, '전체 42강 보기');
  await tap(page, '[data-crs-open]');
  assert(await page.$$eval('.crs-grid tbody tr', (l) => l.length) === 5, '다시 지금 강 둘레만');

  /* ===== 4) n강 시작 → 타이머 끝 → 무엇을 했어요? ===== */
  await tap(page, '.crs-play');
  await page.waitForTimeout(200);
  assert(await page.evaluate(() => App.view) === 'timer' && /수1 개념 완성 2강/.test(await text(page, '#timer-topic-text')), "'2강 시작' → 타이머에 '수1 개념 완성 2강'");
  await tap(page, '#timer-start');
  await page.clock.fastForward('25:01');
  await page.waitForTimeout(900);
  await page.waitForSelector('.ui-back.in .crs-ask-row');
  assert(/수1 개념 완성 2강, 무엇을 했어요\?/.test(await sheetTitle(page)), "타이머 끝 → '수1 개념 완성 2강, 무엇을 했어요?'");
  const on = () => page.$$eval('.ui-back.in .crs-ask-row', (rows) => rows.map((r) => [...r.querySelectorAll('.chip.active')].map((c) => c.dataset.step).join('+')));
  assert((await on()).join() === '강 듣기', '이미 한 강 듣기는 골라져 있음');
  await page.locator('.ui-back.in [data-step="복습"]').tap();
  await page.locator('.ui-back.in [data-ca-plus]').tap();
  await page.waitForTimeout(100);
  assert((await on()).join('/') === '강 듣기+복습/강 듣기', '＋1강 → 3강 강 듣기도');
  await shot(page, '04-after-timer');
  await page.locator('.ui-back.in [data-ca-ok]').tap();
  await page.waitForTimeout(400);
  st = await state(page);
  const lec = (no) => st.topics.find((n) => n.parentId === course.id && n.lec === no);
  const cellsOf = (no) => st.topics.filter((n) => n.parentId === lec(no).id).map((n) => (n.done ? 1 : 0)).join('');
  assert(cellsOf(2) === '1100' && cellsOf(3) === '1000', '2강 듣기·복습, 3강 듣기 체크');
  assert(st.sessions.some((s) => s.minutes === 25 && /수1 개념 완성 2강/.test(s.label || '')), '집중 25분 기록 (이름 = 강좌 2강)');
  // 이어서 무엇을 할지 고르는 창은 그대로 나온다
  await page.waitForSelector('.ui-back.in .next-sheet, .ui-back.in .ch-opt', { timeout: 3000 });
  assert(/이어서 무엇을/.test(await sheetTitle(page)), '체크 다음에 이어서 무엇을 할지');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);

  /* ===== 5) 강좌 고치기 · 다른 목표 · 시험 범위 ===== */
  await page.evaluate(() => App.go('board'));
  await page.waitForTimeout(200);
  await tap(page, `.crs[data-id="${course.id}"] .bmenu`);
  await tap(page, '#pop-menu [data-act="course-edit"]');
  assert(await page.$eval('#crs-n', (i) => i.value) === '42' && /강좌 고치기/.test(await text(page, '#crs-title')), '강좌 고치기 창');
  await page.fill('#crs-n', '40');
  await tap(page, '#crs-steps [data-crs-step="워크북"]');
  await tap(page, '#crs-ok');
  await page.waitForTimeout(200);
  assert(!(await page.$eval('#ask', (d) => d.hidden)) && /체크한 것이 있어요/.test(await text(page, '#ask-msg')), '체크한 워크북 칸을 빼면 먼저 물어봄');
  await shot(page, '05a-edit-ask');
  await tap(page, '#ask-ok');
  await page.waitForTimeout(300);
  st = await state(page);
  assert(st.topics.filter((n) => n.parentId === course.id).length === 40 && st.topics.find((n) => n.id === course.id).course.steps.join() === '강 듣기,복습,본교재', '40강 × 3칸으로');
  assert(cellsOf(2) === '110', '고쳐도 체크는 그대로');

  await tap(page, '[data-list-act="goal"]');
  await chooseOpt(page, '교재·개념서');
  await page.fill('.ui-back.in #gc-name', '쎈 수학1');
  await page.fill('.ui-back.in #gc-n', '12');
  await page.waitForTimeout(100);
  assert(/12칸/.test(await text(page, '.ui-back.in #gc-preview')), '교재 미리 보기 12칸');
  await shot(page, '05-book');
  await page.locator('.ui-back.in [data-gc-ok]').tap();
  await page.waitForTimeout(300);
  st = await state(page);
  const book = st.topics.find((n) => n.title === '쎈 수학1');
  assert(book && book.parentId === card.id && st.topics.filter((n) => n.parentId === book.id).map((n) => n.title).slice(0, 2).join() === '1단원,2단원', '쎈 수학1 → 수학 아래 1단원…12단원');
  await tap(page, '[data-list-act="goal"]');
  await chooseOpt(page, '단어 n개');
  await page.fill('.ui-back.in #gc-name', '수능 영단어');
  await page.fill('.ui-back.in #gc-n', '1000');
  await page.locator('.ui-back.in [data-gc-subj="영어"]').tap();
  await page.locator('.ui-back.in [data-gc-ok]').tap();
  await page.waitForTimeout(300);
  st = await state(page);
  const words = st.topics.find((n) => /수능 영단어/.test(n.title));
  assert(words && words.title === '수능 영단어 1000개' && st.topics.filter((n) => n.parentId === words.id).length === 10, '단어 1000개 → 100개씩 10칸 (영어 카드)');
  await page.evaluate(() => { const c = document.querySelector('#board-cards .crs'); if (c) c.scrollIntoView({ block: 'start' }); });
  await shot(page, '06-vac-list');

  // 시험 범위에도 '＋ 인강 강좌'
  const p2 = await newPage(seed({ subjects: [{ id: 's3', name: '국어', color: '#e05a4f' }], exams: [{ id: 'e1', name: '3월 모의고사', date: '2027-03-24' }], activeExamId: 'e1', topics: [{ id: 'k1', examId: 'e1', parentId: null, kind: 'topic', title: '국어', order: 0, flags: {}, color: '#e05a4f' }] }));
  await p2.evaluate(() => App.go('board'));
  await p2.waitForTimeout(200);
  assert(await p2.$('[data-list-act="course"]') && await p2.$('[data-list-act="add-subject"]'), '시험 범위: ＋ 과목과 ＋ 인강 강좌');
  await tap(p2, '[data-list-act="course"]');
  await p2.fill('#crs-name', '수특 문학');
  await p2.fill('#crs-n', '20');
  await p2.fill('#crs-start', '5');
  assert(/시험 전에/.test(await text(p2, '#crs-preview')), '시험이면 "시험 전에"');
  await tap(p2, '#crs-ok');
  await p2.waitForTimeout(300);
  const st2 = await state(p2);
  const c2 = st2.topics.find((n) => n.course);
  assert(c2.parentId === 'k1' && /오늘: 6강/.test(await text(p2, '.crs-meta')), '이미 들은 5강까지는 체크된 채로, 오늘: 6강');

  /* ===== 6) 공부 시작하기 고르기 · 보드 · 패드 · 어두운 화면 ===== */
  p2.evaluate(() => window.Stopwatch.startFlow());
  await chooseOpt(p2, '국어');
  await p2.waitForSelector('.ui-back.in .ch-opt');
  const labels = await p2.$$eval('.ui-back.in .ch-opt b', (l) => l.map((b) => b.textContent));
  assert(labels.includes('6강') && !labels.includes('강 듣기'), '공부 시작하기: 강좌는 지금 강(6강) 하나만');
  await shot(p2, '10-start-flow');
  await p2.keyboard.press('Escape');

  await page.evaluate(() => Board.setMode('board'));
  await page.waitForTimeout(500);
  await shot(page, '07-board');
  assert(await page.$$eval('#board-cards .bcard .crs-grid', (l) => l.length) === 1, '보드 보기에도 진도표');

  const pad = await newPage(seed({ exams: [{ id: 'v', name: '겨울방학 목표', date: '2027-03-01', vac: true }], activeExamId: 'v', topics: [] }), { viewport: { width: 834, height: 1194 }, isMobile: true });
  await pad.evaluate(() => App.go('board'));
  await pad.waitForTimeout(200);
  await shot(pad, '08-pad-empty');
  await tap(pad, '[data-vac-kind="course"]');
  await pad.fill('#crs-name', '수2 개념 완성');
  await pad.fill('#crs-n', '36');
  await tap(pad, '#crs-subj [data-crs-subj="수학"]');
  await tap(pad, '#crs-ok');
  await pad.waitForTimeout(300);
  for (let c = 1; c <= 4; c++) await tap(pad, cellSel(1, c));
  await tap(pad, cellSel(2, 1));
  await pad.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await pad.evaluate(() => { const c = document.querySelector('#board-cards .crs'); if (c) c.scrollIntoView({ block: 'center' }); });
  await shot(pad, '09-pad-dark');
  const w = await pad.$eval('.crs-grid .crs-cell', (b) => b.getBoundingClientRect().width);
  assert(w >= 40, '패드에서는 칸이 넓게 (' + Math.round(w) + 'px)');

  assert(!errors.length, '페이지 오류 없음' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
