// 5.4 인강 날짜 자동으로 나누기 (js/lecplan.js, js/course.js openDates)
//  진도표 '날짜 나누기' → 창(끝낼 날·요일·복습 간격) → 진도표 날짜·플래너·달력 → 플래너에서 끝내기 → 밀림 띠·다시 나누기 → 되돌리기·지우기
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
const NOW = '2026-12-28T15:00:00+09:00'; // 월요일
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

  const course = await (async () => { const u = (() => { let q = 0; return () => 'n' + ++q; })(); const Scope = require('../js/scope.js'); const topics = [{ id: 'card', examId: 'v', parentId: null, kind: 'topic', title: '수학', order: 0, color: '#3d96e0', flags: {} }]; const c = Scope.addCourse(topics, 'v', 'card', { title: '수1 개념 완성', n: 48, start: 4 }, u); return { topics, c }; })();
  const data = () => seed({ topics: course.topics, exams: [{ id: 'v', name: '겨울방학 목표', date: '2027-03-01', vac: true }], activeExamId: 'v' });
  const lecId = (no) => course.topics.find((x) => x.lec === no).id;
  let page = await newPage(data());
  await page.evaluate(() => App.go('board'));
  await tap(page, '[data-crs-dates="open"]');
  assert(await page.isVisible('#cd-dlg') && await page.$eval('#cd-end', (e) => e.value) === '2027-03-01' && (await page.$$('[data-cd-wd].active')).length === 7, '창: 끝낼 날은 방학 끝, 모든 요일이 골라져 있음');
  await page.tap('#cd-dlg .date-btn');
  await page.waitForTimeout(350);
  await shot(page, '1b-date');
  assert(await page.isVisible('.ui-back.in') && await page.isVisible('#cd-dlg'), '달력을 열어도 창이 남아 있음');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  assert(await page.isVisible('#cd-dlg'), '달력만 닫힘');
  await page.$eval('#cd-end', (e) => { e.value = '2027-01-31'; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await tap(page, '[data-cd-wd="0"]');
  assert(/45강을 \d+일에 나누면 하루 1~2강이고, 1월 30일 \(토\)에 끝나요/.test(await text(page, '#cd-prev')), '미리 보기: ' + await text(page, '#cd-prev'));
  await page.waitForTimeout(200);
  await shot(page, '1-dialog');
  await tap(page, '[data-cd-gap="7"]');
  assert(await page.$eval('[data-cd-gap="7"]', (e) => e.classList.contains('active')), '복습 간격 고르기');
  await tap(page, '[data-cd-gap="0"]');
  await tap(page, '[data-cd-mode="per"]');
  await page.fill('#cd-per', '');
  assert(await page.$eval('[data-cd-ok]', (e) => e.disabled), '하루 강 수가 비면 넣을 수 없음');
  await page.fill('#cd-per', '3');
  assert(/하루 3강/.test(await text(page, '#cd-prev')) && !(await page.isVisible('#cd-end-f')), '하루 몇 강씩: ' + await text(page, '#cd-prev'));
  await tap(page, '[data-cd-mode="end"]');
  await tap(page, '[data-cd-ok]');
  let s = await state(page);
  assert(s.tasks.length === 90 && s.tasks.every((t) => t.auto && new Date(t.due + 'T12:00').getDay() !== 0), '플래너에 강 45 + 복습 45, 일요일은 없음');
  await page.waitForTimeout(200);
  assert(/오늘: 4·5강/.test(await text(page, '.crs-meta')) && /일요일은 쉬어요/.test(await text(page, '.crs-plan')) && (await page.$$('.crs-date')).length >= 8, '진도표: ' + await text(page, '.crs-meta') + ' / ' + await text(page, '.crs-plan'));
  await page.waitForTimeout(6000);
  await page.$eval('.crs', (e) => { e.scrollIntoView(); scrollBy(0, -190); });
  await shot(page, '2-grid');

  // 플래너: 하루·주간·달력
  await page.evaluate(() => App.go('plan'));
  await shot(page, '3-day');
  await page.tap('[data-pl-mode=week]');
  await shot(page, '3-week');
  await page.tap('[data-pl-mode=month]');
  await tap(page, '[data-pl-mnav="1"]');
  await shot(page, '3-month');
  assert(/^\d+(·\d+)*강/.test(await text(page, '#pl-month .pl-chip')), '달력 칸은 강 번호부터: ' + await text(page, '#pl-month .pl-chip'));
  await tap(page, '[data-pl-today]');
  await page.tap('[data-pl-mode=day]');
  const l4 = s.tasks.find((t) => t.topicId === lecId(4));
  await tap(page, `#pl-list [data-pl-id="${l4.id}"] [data-pl-mark]`);
  s = await state(page);
  const cells = (no) => s.topics.filter((x) => x.parentId === lecId(no)).map((x) => !!x.done);
  assert(JSON.stringify(cells(4)) === '[true,false,true,true]', '플래너에서 4강을 끝내면 진도표는 복습만 남음');
  const cellId = s.topics.find((x) => x.parentId === lecId(4) && x.title === '복습').id;
  await page.evaluate(() => App.go('board'));
  await tap(page, `[data-crs-cell="${cellId}"]`);
  s = await state(page);
  assert(s.tasks.find((t) => t.topicId === cellId).done, '진도표에서 복습을 체크하면 플래너 할 일도 끝남');

  // 사흘 뒤: 밀림 → 다시 나누기 → 되돌리기 → 지우기
  const later = Object.assign(data(), { topics: s.topics, tasks: s.tasks, sessions: s.sessions });
  page = await newPage(later);
  await page.clock.setFixedTime(new Date('2026-12-31T15:00:00+09:00'));
  await page.evaluate(() => { App.go('board'); Board.render(); });
  await page.waitForTimeout(300);
  assert(/강 \d+개, 복습 \d+개 밀렸어요/.test(await text(page, '.crs-plan.late')), '띠: ' + await text(page, '.crs-plan.late'));
  await page.$eval('.crs', (e) => { e.scrollIntoView(); scrollBy(0, -190); });
  await shot(page, '4-late');
  const dueBefore = (await state(page)).tasks.map((t) => t.due).join();
  await tap(page, '[data-crs-dates="again"]');
  assert(!(await page.$('.crs-plan.late')) && /다시 나눴어요/.test(await toastOf(page)) && (await state(page)).tasks.every((t) => t.done || t.due >= '2026-12-31'), '다시 나누면 밀린 것이 없음: ' + await toastOf(page));
  await page.tap('#toast .toast-act');
  assert((await state(page)).tasks.map((t) => t.due).join() === dueBefore, '되돌리기');
  await tap(page, '[data-crs-dates="open"]');
  await tap(page, '[data-cd-clear]');
  assert((await state(page)).tasks.every((t) => t.done) && /날짜 나누기/.test(await text(page, '.crs-plan')), '계획 지우기: 끝낸 것만 남음');
  await page.tap('#toast .toast-act');
  // 강좌를 지우면 할 일도
  await page.evaluate((id) => App.store.update((x) => { x.topics = Scope.removeSubtree(x.topics, id); }, { undoable: true }), course.c.id);
  assert((await state(page)).tasks.every((t) => t.done), '강좌를 지우면 안 끝낸 배정 할 일도 없어짐');

  // 어두운 화면·패드·작은 폰
  for (const [name, o] of [['dark', { colorScheme: 'dark' }], ['pad', { viewport: { width: 820, height: 1180 } }], ['small', { viewport: { width: 320, height: 568 } }]]) {
    page = await newPage(later, o);
    await page.evaluate(() => App.go('board'));
    await page.$eval('.crs', (e) => { e.scrollIntoView(); scrollBy(0, -190); });
    await shot(page, '5-' + name);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ': 옆으로 넘치지 않음');
    await tap(page, '[data-crs-dates="open"]');
    await shot(page, '5-' + name + '-dialog');
    const over = await page.$eval('#cd-dlg .ask-box', (e) => e.scrollWidth - e.clientWidth);
    assert(over <= 0, name + ': 창 안도 넘치지 않음 ' + over);
  }
  assert(!errors.length, '오류 없음 ' + errors.join(' | '));
  await browser.close();
  server.close();
  console.log('모두 통과');
})().catch((e) => { console.error(e); process.exit(1); });
