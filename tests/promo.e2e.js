// 4.9 테스트: 시험범위 프로모션 (js/promo.js) + 과목 승급 도장 + 퀸 이모지 → 앱 퀸 그림
//  ① 예전에 끝낸 시험은 열어도 안 뜸  ② 과목 하나 100%: 카드 반짝 + 도장·알림에 앱 퀸 그림, 장면은 안 뜸
//  ③ 시험 100%: 폰이 끝 칸까지 전진 → 퀸 승급 → '프로모션!' 카드 (끝낸 항목·범위 공부·걸린 날), 진동, 시험마다 한 번
//  ④ 다시 끝내면 알림만  ⑤ 누르면 건너뛰기·Esc·뒤로 가기  ⑥ 동작 줄이기  ⑦ 가로 화면  ⑧ 자동화 브라우저는 ?promo 없으면 안 뜸
//  ⑨ 이스터에그 이름
// 스크린샷: PROMO_SHOTS=폴더 를 주면 그 폴더에 장면을 찍어 둔다
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const shots = process.env.PROMO_SHOTS || '';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});

const DAY = 86400000;
function seed() {
  const now = Date.now(), old = now - 3 * DAY;
  const T = (id, examId, parentId, title, done, est, extra) => Object.assign({ id, examId, parentId, kind: 'topic', title, order: 0, done, pct: done ? 100 : 0, doneAt: done ? old : null, est: est || null, flags: {} }, extra || {});
  return {
    subjects: [{ id: 's1', name: '국어', color: '#e05a4f' }, { id: 's2', name: '영어', color: '#45a865' }],
    topics: [
      T('k', 'e1', null, '국어', false, 0, { x: 0, y: 0, color: '#e05a4f' }), T('k1', 'e1', 'k', '현대시 3편', true, 60), T('k2', 'e1', 'k', '문법 · 음운 변동', true, 50),
      T('m', 'e1', null, '수학', false, 0, { x: 320, y: 0, color: '#3d96e0', order: 1 }), T('m1', 'e1', 'm', '정적분 넓이', false, 40),
      T('y', 'e1', null, '영어', false, 0, { x: 640, y: 0, color: '#45a865', order: 2 }), T('y1', 'e1', 'y', '본문 7과', true, 50), T('y2', 'e1', 'y', '본문 8과 · 서술형', false, 30, { order: 1 }),
      // 예전에 다 끝낸 시험 (promotedAt 없음): 열어도 장면이 뜨면 안 됨
      T('o', 'e2', null, '사회', false, 0, { x: 0, y: 0 }), T('o1', 'e2', 'o', '1단원', true, 30),
    ],
    sessions: [
      { id: 'w1', subjectId: 's1', minutes: 120, endedAt: old, topicId: 'k1', kind: 'stopwatch' },
      { id: 'w2', subjectId: 's2', minutes: 95, endedAt: old, topicId: 'y1', kind: 'stopwatch' },
    ],
    tasks: [],
    exams: [{ id: 'e1', name: '2학기 기말고사', date: '2026-12-20', createdAt: now - 17 * DAY }, { id: 'e2', name: '1학기 중간', date: '2026-05-01', createdAt: now - 200 * DAY }],
    activeExamId: 'e1',
    settings: {},
  };
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const assert = (c, msg) => { if (!c) throw new Error('실패: ' + msg); console.log('ok -', msg); };
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block', deviceScaleFactor: shots ? 2 : 1 });
  await ctx.addInitScript((data) => {
    window.__buzz = [];
    try { Object.defineProperty(navigator, 'vibrate', { value: (p) => { window.__buzz.push(p); return true; }, configurable: true }); } catch (e) { /* 무시 */ }
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.setItem('studypromotion.welcomeClosed', '1');
    localStorage.setItem('studypromotion.v1', JSON.stringify(Object.assign({ cards: [], reviewLog: [], strokes: [], boardView: {}, events: [], decks: [] }, data)));
  }, seed());
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = async (name) => { if (shots) await page.screenshot({ path: path.join(shots, name + '.png') }); };
  await page.goto(base + '?promo#board');
  await page.waitForFunction(() => window.App && window.Promo);
  await page.waitForTimeout(400);
  const state = () => page.evaluate(() => JSON.parse(JSON.stringify(App.store.get())));
  const toastText = () => page.textContent('#toast');
  const check = async (id) => { const b = page.locator(`[data-check="${id}"]`).first(); await b.scrollIntoViewIfNeeded(); await b.tap(); };
  const reset = () => page.evaluate(() => { localStorage.removeItem('studypromotion.promoted'); App.store.update((s) => { s.exams.forEach((e) => { delete e.promotedAt; }); }); });

  /* ① 예전에 끝낸 시험 */
  assert(!(await page.$('.promo')), '예전에 끝낸 시험(1학기 중간)은 앱을 열어도 장면이 안 뜸');

  /* ② 과목 하나 100% */
  await check('m1');
  await page.waitForTimeout(120);
  assert(await page.$('.bcard.just-promoted[data-id="m"]'), '수학 카드가 반짝 (just-promoted)');
  assert(await page.$('.bcard[data-id="m"] .bstamp svg.chess-ic') && /승급/.test(await page.textContent('.bcard[data-id="m"] .bstamp')), '승급 도장에 앱의 퀸 그림');
  assert(!/♛/.test(await page.textContent('.bcard[data-id="m"] .bstamp')), '도장에 ♛ 이모지 없음');
  assert(/'수학' 승급/.test(await toastText()) && await page.$('#toast svg.chess-ic') && !/♛/.test(await toastText()), '알림도 앱 퀸 그림: ' + await toastText());
  assert(!(await page.$('.promo')), '과목 하나만 끝냈을 땐 장면이 안 뜸');
  await page.waitForTimeout(250);
  await shot('1-subject-stamp');
  await page.waitForTimeout(1500);

  /* ③ 시험 100% */
  await check('y2');
  await page.waitForSelector('.promo');
  assert(!/프로모션/.test(await toastText()) && /30분/.test(await toastText()), '알림은 공부 시간만 (축하는 장면이): ' + await toastText());
  await page.waitForTimeout(800);
  const mid = await page.evaluate(() => { const p = document.querySelector('.promo-piece').getBoundingClientRect(), t = document.querySelector('.promo-track').getBoundingClientRect(); return Math.round((p.left - t.left) / (t.width / 8)); });
  assert(mid >= 1 && mid <= 6, '폰이 한 칸씩 전진하는 중 (지금 ' + mid + '칸)');
  await shot('2-march');
  await page.waitForSelector('.promo.promoted', { timeout: 3000 });
  await page.waitForTimeout(350);
  const end = await page.evaluate(() => { const p = document.querySelector('.promo-piece').getBoundingClientRect(), t = document.querySelector('.promo-track').getBoundingClientRect(); return Math.round((p.left - t.left) / (t.width / 8)); });
  assert(end === 7 && await page.isVisible('.promo-title') && /프로모션!/.test(await page.textContent('.promo-title')), '끝 칸에서 퀸으로 승급, 프로모션! 글자');
  assert(await page.evaluate(() => getComputedStyle(document.querySelector('.promo-queen')).opacity) > 0.5, '퀸이 보임');
  assert(await page.$$eval('.promo-burst i', (a) => a.length) > 30, '종이조각');
  assert((await page.evaluate(() => window.__buzz)).length === 1, '진동 한 번 (소리 없음)');
  await shot('3-promoted');
  await page.waitForSelector('.promo-card:not([hidden])', { timeout: 3000 });
  await page.waitForTimeout(500);
  const card = await page.textContent('.promo-card');
  assert(/프로모션!/.test(card) && /2학기 기말고사/.test(card) && /범위를 모두 끝냈어요/.test(card), '프로모션! 카드: ' + card.replace(/\s+/g, ' ').slice(0, 80));
  assert(/끝낸 항목\s*5개/.test(card) && /범위 공부\s*4시간 45분/.test(card) && /걸린 날\s*18일/.test(card), '끝낸 항목·범위 공부·걸린 날: ' + (await page.textContent('.promo-stats')).replace(/\s+/g, ' '));
  assert(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('promo-close')), '닫기에 초점');
  const box = await page.$eval('.promo-card', (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
  assert(box, '카드가 화면 안에');
  await shot('4-card');
  let st = await state();
  assert(st.exams.find((e) => e.id === 'e1').promotedAt > 0 && (await page.evaluate(() => localStorage.getItem('studypromotion.promoted'))) === 'e1', '시험에 promotedAt + 이 기기 기록');
  await page.tap('.promo-close');
  await page.waitForTimeout(350);
  assert(!(await page.$('.promo')), '닫기');

  /* ④ 다시 끝내면 알림만 */
  await check('y2'); await page.waitForTimeout(200);
  await check('y2'); await page.waitForTimeout(300);
  assert(!(await page.$('.promo')) && /프로모션! 2학기 기말고사 범위를 모두 끝냈어요/.test(await toastText()) && await page.$('#toast svg.chess-ic'), '시험마다 한 번: 다시 끝내면 알림만 ' + await toastText());

  /* ⑤ 건너뛰기·Esc·뒤로 */
  await reset(); await check('y2'); await page.waitForTimeout(200);
  await check('y2'); await page.waitForSelector('.promo'); await page.waitForTimeout(500);
  await page.tap('.promo', { position: { x: 30, y: 120 } });
  await page.waitForTimeout(200);
  const skip = await page.evaluate(() => { const p = document.querySelector('.promo-piece').getBoundingClientRect(), t = document.querySelector('.promo-track').getBoundingClientRect(); return { sq: Math.round((p.left - t.left) / (t.width / 8)), card: !document.querySelector('.promo-card').hidden }; });
  assert(skip.card && skip.sq === 7, '움직이는 중에 누르면 바로 카드 (폰은 끝 칸, 퀸)');
  await page.keyboard.press('Escape'); await page.waitForTimeout(350);
  assert(!(await page.$('.promo')), 'Esc로 닫기');
  await reset(); await check('y2'); await page.waitForTimeout(200);
  await check('y2'); await page.waitForSelector('.promo-card:not([hidden])', { timeout: 5000 });
  await page.goBack(); await page.waitForTimeout(400);
  assert(!(await page.$('.promo')) && await page.evaluate(() => App.view) === 'board', '뒤로 가기는 장면만 닫고 범위 화면 그대로');

  /* ⑥ 동작 줄이기 */
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await reset(); await check('y2'); await page.waitForTimeout(200);
  await check('y2'); await page.waitForTimeout(150);
  assert(await page.isVisible('.promo-card') && await page.$$eval('.promo-burst i', (a) => a.length) === 0, '동작 줄이기: 움직임·종이조각 없이 바로 카드');
  await page.tap('.promo-close'); await page.waitForTimeout(100);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  /* ⑦ 가로 화면 */
  await page.setViewportSize({ width: 800, height: 380 });
  await reset(); await check('y2'); await page.waitForTimeout(200);
  await check('y2'); await page.waitForSelector('.promo.promoted', { timeout: 4000 }); await page.waitForTimeout(300);
  await shot('5-landscape-stage');
  await page.waitForSelector('.promo-card:not([hidden])', { timeout: 4000 }); await page.waitForTimeout(500);
  const land = await page.$eval('.promo-card', (e) => { const r = e.getBoundingClientRect(); const b = e.querySelector('.promo-close').getBoundingClientRect(); return { fit: r.top >= 0 && r.bottom <= innerHeight, btn: b.bottom <= innerHeight && b.height > 20 }; });
  assert(land.fit && land.btn, '가로 화면(800x380)에서도 카드·닫기 버튼이 화면 안에');
  await shot('6-landscape-card');
  await page.tap('.promo-close'); await page.waitForTimeout(300);
  await page.setViewportSize({ width: 390, height: 844 });

  /* ⑧ 자동화 브라우저는 ?promo 없으면 안 뜸 (다른 시험이 가리지 않게) */
  await page.goto(base + '#board'); await page.waitForFunction(() => window.Promo); await page.waitForTimeout(300);
  await reset(); await check('y2'); await page.waitForTimeout(200);
  await check('y2'); await page.waitForTimeout(400);
  assert(!(await page.$('.promo')) && /프로모션!/.test(await toastText()), '?promo 없으면 알림만');

  /* ⑨ 이스터에그 */
  await page.goto(base + '#about'); await page.waitForTimeout(300);
  await page.fill('#egg-input', '김윤기'); await page.press('#egg-input', 'Enter'); await page.waitForTimeout(300);
  const egg = await page.textContent('#egg-out');
  assert(/시험범위 프로모션/.test(egg) && /아이디어/.test(egg), '이스터에그: 시험범위 프로모션 아이디어');
  await page.fill('#egg-input', '윤기'); await page.press('#egg-input', 'Enter'); await page.waitForTimeout(300);
  assert(/시험범위 프로모션/.test(await page.textContent('#egg-out')), '이름만 넣어도');

  assert(errors.length === 0, '오류 없음 ' + errors.join(' | '));
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
