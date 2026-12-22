// 5.1 연말 리캡 '2026 나의 기보' (js/recapyear.js + 재생기 js/recap.js + 계산 RecapCore.year)
//  1) 12월 31일: 홈 맨 위 칸 + 처음 한 번 저절로 열림 → 9장 넘겨 보기(오른쪽 누름·왼쪽 누름·밀기 없이) → 장마다 내용
//  2) 마지막 장: 폰→퀸 승급, '처음부터', '공부 인증 이미지 만들기'(리캡이 닫히고 인증 이미지 창)
//  3) 한 번 본 뒤에는 저절로 안 열림, 홈 칸은 '다시 보기'(퀸), ✕로 숨기기 → 되돌리기
//  4) 통계 탭 '다시 보기' / 12월(31일 전)엔 지금까지 리캡이 홈 칸·통계 탭에, 처음 한 번 저절로 → 12월 31일엔 다시 안 열림
//     / 11월 30일엔 아무것도 없음 / 2월엔 홈 칸 없이 통계 탭만
//  5) 기록이 적으면 짧은 판(3장), 미리 보기 ?yearrecap, 폰 가로(800×380)에서도 장이 화면 안에
// 스크린샷: SHOTS=폴더 를 주면 그 폴더에 찍어 둔다
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const SHOTS = process.env.SHOTS || '';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
const NOW = '2026-12-31T10:00:00+09:00';
const KST = (s) => Date.parse(s + '+09:00');

// 11월 8일 ~ 12월 30일: 쉬는 날을 빼고 날마다 타이머·스톱워치·직접 기록, 12월 3일이 가장 많이 한 날(시험 D-4)
function seed() {
  const subjects = [
    { id: 'en', name: '영어', color: '#3fa774' }, { id: 'ma', name: '수학', color: '#4a7fd4' }, { id: 'ko', name: '국어', color: '#e86a5c' },
    { id: 'hi', name: '한국사', color: '#c99a2e' }, { id: 'sp', name: '스페인어', color: '#cc5588' }, { id: 'sc', name: '과학', color: '#8855cc' },
    { id: 'mu', name: '음악', color: '#111111' },
  ];
  const off = new Set(['11-10', '11-12', '11-15', '11-19', '11-21', '11-24', '11-28', '11-29', '12-01', '12-16', '12-19', '12-25', '12-27']);
  const sessions = [], reviewLog = [], tasks = [], topics = [];
  let i = 0;
  const day0 = KST('2026-11-08T00:00:00');
  for (let d = 0; d < 53; d++) {
    const t = day0 + d * 864e5;
    const dt = new Date(t + 9 * 3600e3);
    const k = String(dt.getUTCMonth() + 1).padStart(2, '0') + '-' + String(dt.getUTCDate()).padStart(2, '0');
    if (off.has(k)) continue;
    const at = (h, m) => t + (h * 60 + (m || 0)) * 60000;
    const sub = subjects[d % 5].id;
    const big = k >= '12-02' && k <= '12-14';
    // 저녁 스톱워치 (밤 9~11시가 가장 많게)
    sessions.push({ id: 'n' + i++, subjectId: 'en', minutes: big ? 120 : 90, sec: (big ? 120 : 90) * 60, endedAt: at(23, 0), kind: 'stopwatch' });
    // 오후 집중 타이머 25분 × 2~4
    for (let j = 0; j < (big ? 4 : 2); j++) sessions.push({ id: 'f' + i++, subjectId: sub, minutes: 25, endedAt: at(15 + j, 30) });
    if (d % 4 === 0) sessions.push({ id: 'm' + i++, subjectId: 'ko', minutes: 60, endedAt: at(21), manual: true, label: '직접 기록' });
    if (d % 9 === 0) sessions.push({ id: 'h' + i++, subjectId: d % 2 ? 'sc' : 'mu', minutes: 30, endedAt: at(11), kind: 'stopwatch', sec: 1800 });
    for (let r = 0; r < 20; r++) reviewLog.push({ cardId: 'c' + r, grade: r % 6 ? 'good' : 'again', at: at(8, r) });
    tasks.push({ id: 't' + i++, title: '할 일', done: true, doneAt: at(17), due: '' });
  }
  // 12월 3일: 가장 많이 한 날 (수학 아침 + 오후 + 밤)
  const d3 = KST('2026-12-03T00:00:00');
  sessions.push({ id: 'b1', subjectId: 'ma', minutes: 150, sec: 9000, endedAt: d3 + 9.5 * 3600e3, kind: 'stopwatch' });
  sessions.push({ id: 'b2', subjectId: 'ma', minutes: 120, sec: 7200, endedAt: d3 + 14 * 3600e3, kind: 'stopwatch' });
  sessions.push({ id: 'b3', subjectId: 'hi', minutes: 6, endedAt: d3 + 6.2 * 3600e3 }); // 6:06~6:12 (가장 이른 시작)
  // 새벽 1시 40분에 끝난 공부 (가장 늦게 끝)
  sessions.push({ id: 'late', subjectId: 'en', minutes: 40, sec: 2400, endedAt: KST('2026-12-10T01:40:00'), kind: 'stopwatch' });
  for (let k = 0; k < 132; k++) topics.push({ id: 'tp' + k, examId: 'e1', parentId: 'root', title: '범위 ' + k, done: true, doneAt: KST('2026-11-20T20:00:00') + k * 3600e3 });
  topics.push({ id: 'root', examId: 'e1', title: '과목' });
  return {
    subjects, sessions, reviewLog, tasks, topics,
    exams: [{ id: 'e1', name: '2학기 기말고사', date: '2026-12-07', promotedAt: KST('2026-12-06T22:00:00') }, { id: 'e2', name: '모의고사', date: '2026-11-19', promotedAt: KST('2026-11-18T22:00:00') }],
    activeExamId: null, cards: [], decks: [], events: [], strokes: [], boardView: {}, planner: {},
    settings: { dailyGoalMin: 180 },
  };
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const assert = (c, msg) => { if (!c) throw new Error('실패: ' + msg); console.log('ok -', msg); };
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  const errors = [];
  const newPage = async (data, when, opts) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 }, opts || {}));
    await ctx.addInitScript((d) => {
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      localStorage.setItem('studypromotion.welcomeClosed', '1');
      localStorage.setItem('studypromotion.ot', JSON.stringify({ s: 'w2027', step: 0, off: true }));
      localStorage.setItem('studypromotion.v1', JSON.stringify(d));
    }, data);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|status of (400|401|403)|jsdelivr|net::ERR/.test(m.text()) && errors.push(m.text()));
    await page.clock.install({ time: new Date(when || NOW) });
    return page;
  };
  // 장 넘김·막대 움직임(CSS)은 진짜 시간으로 돌아서 조금 기다렸다 찍는다
  const shot = async (page, name) => { if (!SHOTS) return; await page.waitForTimeout(1300); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  const text = (page, sel) => page.$eval(sel, (e) => e.textContent.replace(/\s+/g, ' ').trim());
  const cur = (page) => page.evaluate(() => Recap.index());
  const pgText = (page) => page.$eval('#recap-dlg .recap-pg:not([hidden])', (e) => e.innerText.replace(/\s+/g, ' ').trim());
  // 화면 오른쪽(3분의 2 쪽)을 누르면 다음 장
  const tapRight = async (page) => { await page.touchscreen.tap(330, 600); await page.clock.runFor(400); };
  const tapLeft = async (page) => { await page.touchscreen.tap(40, 600); await page.clock.runFor(400); };

  /* ===== 1) 12월 31일: 홈 칸 + 처음 한 번 저절로 ===== */
  let page = await newPage(seed());
  await page.goto(base + '?yrauto#home');
  await page.waitForFunction(() => window.RecapYear && document.getElementById('yr-strip') && !document.getElementById('yr-strip').hidden);
  assert(/2026 나의 기보가 왔어요/.test(await text(page, '#yr-strip')), "홈 맨 위 칸 '2026 나의 기보가 왔어요'");
  await page.clock.runFor(2500);
  await page.waitForSelector('#recap-dlg.recap-year');
  assert(await cur(page) === 0 && /2026 나의 기보 · 올해 리캡/.test(await text(page, '#recap-dlg .recap-title')), '처음 한 번은 저절로 열림 (머리줄 2026 나의 기보 · 올해 리캡)');
  const r = await page.evaluate(() => RecapCore.year(App.store.get(), 2026, App.now()));
  const n = await page.$$eval('#recap-dlg .recap-bars i', (l) => l.length);
  assert(n === 9, '9장 (진행 막대 9칸) ' + n);
  await page.clock.runFor(1500);
  let t = await pgText(page);
  assert(/11월 8일 첫 수부터 12월 31일까지/.test(t) && new RegExp(`함께한 ${r.span}일`).test(t) && r.span === 54, '1 표지: 11월 8일 첫 수부터 12월 31일까지 · 함께한 54일 ' + t);
  await shot(page, 'y1-cover');

  await tapRight(page); await page.clock.runFor(1200);
  t = await pgText(page);
  const h = Math.floor(r.total / 60), m = r.total % 60;
  assert(await cur(page) === 1 && t.includes(`${h}시간`) && t.includes(`${m}분`) && t.includes(`공부한 날 ${r.studied}일`) && t.includes(`${r.games}판`), `2 쌓은 시간: ${h}시간 ${m}분, 공부한 날 ${r.studied}일, ${r.games}판`);
  assert(/타이머·스톱워치·잠금/.test(t) && /직접 기록·끝낸 할 일/.test(t), '2 잰 기록과 손으로 적은 기록을 나눠 보여 줌');
  await shot(page, 'y2-total');
  await tapLeft(page);
  assert(await cur(page) === 0, '왼쪽을 누르면 앞 장');
  await tapRight(page); await tapRight(page); await page.clock.runFor(1000);

  t = await pgText(page);
  assert(await cur(page) === 2 && t.includes(`${r.streak.days}일`) && /12월 2일 ~ 12월 15일/.test(t), '3 가장 긴 연속 ' + r.streak.days + '일 (12월 2일 ~ 12월 15일) ' + t.slice(0, 60));
  const cells = await page.$$eval('#recap-dlg .recap-pg:not([hidden]) .ry-cal i:not(.no)', (l) => l.length);
  const runs = await page.$$eval('#recap-dlg .recap-pg:not([hidden]) .ry-cal i.run', (l) => l.length);
  assert(cells === 54 && runs === r.streak.days, `3 달력: 함께한 54일 한 칸씩, 연속 ${runs}칸 흰 테두리`);
  await shot(page, 'y3-calendar');

  await tapRight(page); await page.clock.runFor(1000);
  t = await pgText(page);
  const names = await page.$$eval('#recap-dlg .recap-pg:not([hidden]) .ry-sub-t b', (l) => l.map((e) => e.textContent.trim()));
  assert(/^가장 많이 둔 과목은 ?영어/.test(t) && names.length === 6 && /^그 밖/.test(names[5]) && /과목 2개/.test(names[5]), '4 과목: 영어가 1등, 5개 + 그 밖(과목 2개) ' + names.join(','));
  assert(await page.$eval('#recap-dlg .ry-name', (e) => e.style.color) !== '', '4 과목 이름은 과목 색');
  await shot(page, 'y4-subjects');

  await tapRight(page); await page.clock.runFor(1000);
  t = await pgText(page);
  assert(/주로 공부한 시간 밤 9시 ~ 11시/.test(t) && /가장 이른 시작 오전 6:06/.test(t) && /가장 늦게 끝 새벽 1:40/.test(t), '5 시간대: 밤 9시 ~ 11시, 가장 이른 시작 오전 6:06, 가장 늦게 끝 새벽 1:40 ' + t);
  assert(await page.$$eval('#recap-dlg .recap-pg:not([hidden]) .ry-hist i.pk', (l) => l.length) === 2, '5 두 시간 막대가 밝게');
  await shot(page, 'y5-hours');

  await tapRight(page); await page.clock.runFor(1000);
  t = await pgText(page);
  assert(/가장 불태운 날 12월 3일 목요일/.test(t) && t.includes(`${Math.floor(r.best.minutes / 60)}시간`) && /2학기 기말고사 D-4/.test(t) && /이날 가장 많이 한 과목 수학/.test(t), '6 가장 많이 한 날: 12월 3일 목요일, 기말고사 D-4, 수학 ' + t);
  assert(await page.$$eval('#recap-dlg .recap-pg:not([hidden]) .ry-tl i', (l) => l.length) >= 5, '6 그날 흐름 띠');
  await shot(page, 'y6-best');

  await tapRight(page); await page.clock.runFor(1200);
  t = await pgText(page);
  assert(t.includes(`플래시카드 복습 ${r.done.reviews.toLocaleString('ko-KR')}번`) && t.includes(`끝낸 할 일 ${r.done.tasks}개`) && /체크한 시험 범위 132칸/.test(t) && /프로모션 \(범위 100%\) 2번/.test(t), '7 복습·할 일·범위 132칸·프로모션 2번 ' + t);
  await shot(page, 'y7-done');

  await tapRight(page); await page.clock.runFor(1200);
  t = await pgText(page);
  assert(new RegExp(`올해 나의 말은 ${r.piece.name} · ${r.piece.kind}`).test(t) && await page.$$eval('#recap-dlg .ry-styles li.on', (l) => l.length) === 1, `8 올해의 말: ${r.piece.name} · ${r.piece.kind}`);
  await shot(page, 'y8-piece');

  await tapRight(page); await page.clock.runFor(1500);
  t = await pgText(page);
  assert(await cur(page) === 8 && /2026 나의 기보/.test(t) && /2027년에도 한 칸씩 전진/.test(t) && await page.$eval('#recap-dlg .ry-crown', (e) => e.classList.contains('go')), '9 퀸 승급 요약 (폰→퀸 움직임)');
  assert(await page.$eval('#recap-dlg .recap-tap', (e) => e.hidden), '9 마지막 장엔 눌러서 다음 안내 없음');
  await shot(page, 'y9-final');
  await page.touchscreen.tap(330, 815); await page.clock.runFor(400); // 카드 아래 빈 곳
  assert(await cur(page) === 8, '마지막 장에서 오른쪽을 눌러도 그대로');
  await page.locator('#recap-dlg [data-recap="restart"]').tap();
  assert(await cur(page) === 0, "'처음부터' → 첫 장");
  await page.evaluate(() => Recap.go(8));
  await page.locator('#recap-dlg [data-ry="share"]').tap();
  await page.waitForSelector('#share-dlg:not([hidden])');
  await page.clock.runFor(4000);
  await page.waitForFunction(() => !document.getElementById('share-img').hidden, null, { timeout: 15000 });
  assert(!(await page.$('#recap-dlg')) && await page.$eval('#share-save', (a) => a.download) === 'studypromotion-2026-recap.png', "'공부 인증 이미지 만들기' → 리캡이 닫히고 인증 이미지 (studypromotion-2026-recap.png)");
  if (SHOTS) {
    const src = await page.$eval('#share-img', (i) => i.src);
    const b64 = await page.evaluate(async (u) => { const b = await (await fetch(u)).blob(); return await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result.split(',')[1]); fr.readAsDataURL(b); }); }, src);
    fs.writeFileSync(path.join(SHOTS, 'y10-share.png'), Buffer.from(b64, 'base64'));
  }
  await page.locator('#share-close').tap();

  /* ===== 3) 한 번 본 뒤 ===== */
  assert(/2026 나의 기보/.test(await text(page, '#yr-strip')) && /다시 보기/.test(await text(page, '#yr-strip')), "홈 칸은 '올해 공부 리캡 다시 보기'");
  await shot(page, 'y11-home');
  await page.reload();
  await page.waitForFunction(() => window.RecapYear && document.getElementById('yr-strip'));
  await page.clock.runFor(4000);
  assert(!(await page.$('#recap-dlg')), '한 번 본 뒤에는 저절로 안 열림');
  await page.locator('#yr-strip .yr-x').tap();
  assert(await page.$eval('#yr-strip', (e) => e.hidden) && /통계 탭에서 다시 볼 수 있어요/.test(await text(page, '#toast')), '✕ → 홈 칸 숨김 + 알림');
  await page.locator('#toast button').tap();
  assert(!(await page.$eval('#yr-strip', (e) => e.hidden)), '되돌리기 → 홈 칸 다시');
  await page.locator('#yr-strip .yr-go').tap();
  await page.waitForSelector('#recap-dlg.recap-year');
  assert(await cur(page) === 0, '홈 칸 누르면 처음부터 다시');
  await page.keyboard.press('Escape');
  await page.clock.runFor(400);
  assert(!(await page.$('#recap-dlg')), 'Esc로 닫힘');

  /* ===== 4) 통계 탭 ===== */
  await page.evaluate(() => App.go('stats'));
  await page.waitForSelector('#yr-stats:not([hidden])');
  assert(/2026 나의 기보/.test(await text(page, '#yr-stats')), "통계 탭 맨 위 '2026 나의 기보 · 다시 보기'");
  await page.locator('#yr-stats').tap();
  await page.waitForSelector('#recap-dlg.recap-year');
  await page.evaluate(() => Recap.close());
  await page.context().close();

  /* 12월(31일 전): 지금까지 리캡이 홈 칸·통계 탭에, 업데이트 뒤 홈에 처음 오면 한 번 저절로 (2026-12-22 사용자 결정) */
  const dec = seed();
  dec.sessions = dec.sessions.filter((s) => s.endedAt < KST('2026-12-22T00:00:00'));
  page = await newPage(dec, '2026-12-22T21:00:00+09:00');
  await page.goto(base + '?yrauto#home');
  await page.waitForFunction(() => window.RecapYear && document.getElementById('yr-strip') && !document.getElementById('yr-strip').hidden);
  t = await text(page, '#yr-strip');
  assert(/2026 나의 기보가 왔어요/.test(t) && /지금까지 올해 공부를 돌아봐요/.test(t), "12월 22일: 홈 맨 위 칸 '2026 나의 기보가 왔어요 · 지금까지 올해 공부를 돌아봐요' " + t);
  await shot(page, '20-dec-home');
  await page.clock.runFor(2500);
  await page.waitForSelector('#recap-dlg.recap-year');
  t = await pgText(page);
  assert(/11월 8일 첫 수부터 오늘까지/.test(t) && /함께한 45일/.test(t), '12월에도 처음 한 번 저절로 열림, 표지는 11월 8일 첫 수부터 오늘까지 · 함께한 45일 ' + t);
  await shot(page, '21-dec-cover');
  await page.evaluate(() => Recap.go(document.querySelectorAll('#recap-dlg .recap-bars i').length - 1));
  await page.clock.runFor(400);
  t = await pgText(page);
  assert(/11월 8일 ~ 12월 22일/.test(t), '12월 마지막 장 범위는 오늘(12월 22일)까지 ' + t.slice(0, 80));
  await page.evaluate(() => Recap.close());
  await page.clock.runFor(500);
  t = await text(page, '#yr-strip');
  assert(/12월 31일까지 날마다 채워져요/.test(t) && !(await page.$('#recap-dlg')), "열어 본 뒤 홈 칸 '12월 31일까지 날마다 채워져요' " + t);
  await shot(page, '22-dec-home-seen');
  await page.evaluate(() => App.go('stats'));
  await page.waitForSelector('#yr-stats:not([hidden])');
  await shot(page, '23-dec-stats');
  assert(/지금까지 올해 공부 · 날마다 채워져요/.test(await text(page, '#yr-stats')), "12월엔 통계 탭 맨 위에도 '지금까지 올해 공부 · 날마다 채워져요'");
  await page.evaluate(() => App.go('home'));
  await page.clock.runFor(3000);
  assert(!(await page.$('#recap-dlg.recap-year')), '12월에 한 번 본 뒤에는 홈에 와도 다시 저절로 안 열림');
  // 12월 31일이 되면: 칸은 '다 채워졌어요', 12월에 이미 봤으니 저절로 다시 열지 않음 (사용자 결정)
  await page.clock.setSystemTime(new Date('2026-12-31T10:00:00+09:00'));
  await page.evaluate(() => { App.go('stats'); App.go('home'); });
  await page.clock.runFor(3000);
  t = await text(page, '#yr-strip');
  assert(/2026 나의 기보 완성/.test(t) && /한 해를 다 채운 리캡이에요/.test(t) && !(await page.$('#recap-dlg.recap-year')), "12월 31일: '2026 나의 기보 완성 · 한 해를 다 채운 리캡이에요', 저절로 다시 열지 않음 " + t);
  await shot(page, '24-dec31-home');
  await page.locator('#yr-strip .yr-go').tap();
  await page.waitForSelector('#recap-dlg.recap-year');
  assert(/12월 31일까지/.test(await pgText(page)), '12월 31일에 열면 12월 31일까지 다 채운 리캡');
  await page.evaluate(() => Recap.close());
  await page.clock.runFor(500);
  assert(/올해 공부 리캡 다시 보기/.test(await text(page, '#yr-strip')), "다 채운 것을 본 뒤 홈 칸은 '다시 보기'(퀸)");
  await page.context().close();

  page = await newPage(seed(), '2026-11-30T21:00:00+09:00');
  await page.goto(base + '?yrauto#home');
  await page.waitForFunction(() => window.RecapYear);
  await page.clock.runFor(3000);
  const s30 = await page.evaluate(() => { const h = document.getElementById('yr-strip'); App.go('stats'); const st = document.getElementById('yr-stats'); return [!h || h.hidden, !st || st.hidden]; });
  assert(s30[0] && s30[1] && !(await page.$('#recap-dlg')), '11월 30일엔 홈 칸·통계 탭 단추·저절로 열기 모두 없음');
  await page.context().close();

  page = await newPage(seed(), '2027-02-05T21:00:00+09:00');
  await page.goto(base + '?yrauto#home');
  await page.waitForFunction(() => window.RecapYear);
  await page.clock.runFor(3000);
  const hFeb = await page.evaluate(() => { const h = document.getElementById('yr-strip'); return !h || h.hidden; });
  await page.evaluate(() => App.go('stats'));
  assert(hFeb && !(await page.$('#recap-dlg')) && /2026 나의 기보/.test(await text(page, '#yr-stats')), '2월엔 홈 칸 없이 통계 탭에서만 다시 보기');
  await page.locator('#yr-stats').tap();
  await page.waitForSelector('#recap-dlg.recap-year');
  assert(/12월 31일까지/.test(await pgText(page)), '2월에 봐도 12월 31일까지의 기록');
  await page.context().close();

  /* ===== 5) 짧은 판 · 미리 보기 · 가로 화면 ===== */
  const few = seed();
  few.sessions = few.sessions.filter((s) => s.endedAt < KST('2026-11-10T00:00:00'));
  page = await newPage(few);
  await page.goto(base + '?yearrecap#home');
  await page.waitForSelector('#recap-dlg.recap-year');
  assert(await page.$$eval('#recap-dlg .recap-bars i', (l) => l.length) === 3, '공부한 날이 3일보다 적으면 3장 (표지·쌓은 시간·요약)');
  await page.evaluate(() => Recap.go(2));
  t = await pgText(page);
  assert(/공부한 날 평균/.test(t) && /체스로 치면/.test(t), '짧은 판 요약: 가장 긴 연속·올해의 말 대신 평균·체스 판 수');
  await page.context().close();

  page = await newPage(seed(), '2026-12-21T01:00:00+09:00');
  await page.goto(base + '?yearrecap#home');
  await page.waitForSelector('#recap-dlg.recap-year');
  assert(/12월 20일까지|오늘까지/.test(await pgText(page)), '미리 보기(?yearrecap): 12월 31일 전에도 지금까지의 리캡');
  await page.context().close();

  page = await newPage(seed(), NOW, { viewport: { width: 800, height: 380 } });
  await page.goto(base + '?yearrecap#home');
  await page.waitForSelector('#recap-dlg.recap-year');
  const fits = [];
  for (let i = 0; i < 9; i++) {
    await page.evaluate((k) => Recap.go(k), i);
    await page.clock.runFor(1200);
    fits.push(await page.evaluate(() => { const p = document.querySelector('#recap-dlg .recap-pg:not([hidden])'); const b = p.getBoundingClientRect(); return [...p.querySelectorAll('*')].every((e) => { const r = e.getBoundingClientRect(); return r.width === 0 || (r.left >= b.left - 1 && r.right <= b.right + 1); }); }));
    if (i === 0 || i === 8) await shot(page, `y-land-${i + 1}`);
  }
  assert(fits.every(Boolean), '폰 가로(800×380): 모든 장이 옆으로 넘치지 않음 ' + fits.join(','));
  await page.context().close();

  assert(!errors.length, '페이지 오류 없음 ' + errors.join(' / '));
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
