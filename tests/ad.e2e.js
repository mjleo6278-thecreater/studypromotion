// 광고(js/ad.js): 배포본(dist/web)을 띄워 집중 타이머를 끝내고 쉬기를 고른 뒤 광고를 끝까지 눌러 본다
// 실행: node tests/ad.e2e.js   (SHOTS=폴더 를 주면 화면을 찍어 둔다)
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const repo = path.resolve(__dirname, '..');
if (!process.env.NOBUILD) execFileSync(process.execPath, [path.join(repo, 'tools/build.js')], { stdio: 'ignore' });
const root = path.join(repo, 'dist/web');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4' };
const server = http.createServer((req, res) => { // GitHub Pages처럼 조각(Range) 요청에 206으로 답한다
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  const buf = fs.readFileSync(file), h = { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Accept-Ranges': 'bytes' };
  const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  if (!m) { res.writeHead(200, h); return res.end(buf); }
  const a = +m[1], b = m[2] ? +m[2] : buf.length - 1;
  res.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${b}/${buf.length}` });
  res.end(buf.subarray(a, b + 1));
});
const SHOTS = process.env.SHOTS;
const URL_KBO = 'https://kbo-manager-94cbe.web.app/';

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const assert = (c, msg) => { if (!c) throw new Error('실패: ' + msg); console.log('ok -', msg); };
  const browser = await chromium.launch();
  const errors = [];
  async function open(o = {}) {
    const ctx = await browser.newContext({ viewport: o.wide ? { width: 844, height: 390 } : { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: SHOTS ? 2 : 1 });
    await ctx.route(URL_KBO + '**', (r) => r.fulfill({ contentType: 'text/html', body: 'KBO' }));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base + (o.q === undefined ? '?ad' : o.q) + '#timer');
    await page.waitForFunction(() => window.App && window.Ad);
    return page;
  }
  // 1초짜리 집중을 끝까지 → 이어서 할 일 고르기
  async function finish(page, label) {
    assert(await page.evaluate(() => App.startFocus({ seconds: 1 })), '집중 타이머 시작');
    await page.tap(`.next-sheet .ch-opt:has-text("${label}")`);
  }
  const t = (page) => page.evaluate(() => document.querySelector('.ad-video').currentTime);
  const paused = (page) => page.evaluate(() => document.querySelector('.ad-video').paused);
  const gone = (page) => page.waitForSelector('.ad', { state: 'detached', timeout: 3000 });
  const shot = async (page, n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };

  /* ① 세로 폰: 누르면 묻기 → 아니요 → 이어서, 네 → 새 창 */
  let page = await open();
  await finish(page, '휴식 타이머');
  await page.waitForSelector('.ad');
  await page.waitForFunction(() => document.querySelector('.ad-video').currentTime > 0.8);
  assert(/kbo-portrait/.test(await page.getAttribute('.ad-video', 'src')) && await page.evaluate(() => document.querySelector('.ad-video').muted), '세로 화면에는 세로 영상, 소리 꺼진 채 재생');
  assert(await page.isDisabled('.ad-skip') && /초 뒤 건너뛰기/.test(await page.textContent('.ad-skip')), '5초 동안은 건너뛰기 잠김');
  assert(await page.evaluate(() => App.timerRunning()), '휴식 타이머는 뒤에서 그대로 돎');
  await page.evaluate(() => history.back());
  await page.waitForTimeout(300);
  assert(await page.isVisible('.ad'), '5초 전에는 뒤로 가기로 닫히지 않고 앱도 나가지 않음');
  await shot(page, '1-portrait');
  await page.touchscreen.tap(195, 500);
  assert(await page.textContent('#ad-ask-msg') === '다음 웹으로 이동할까요?' && await paused(page), '영상을 누르면 멈추고 묻기');
  await shot(page, '2-ask');
  const at = await t(page);
  await page.tap('.ad-no');
  await page.waitForFunction((a) => document.querySelector('.ad-video').currentTime > a + 0.3, at);
  assert(await page.isHidden('.ad-ask'), '아니요 → 보던 곳부터 이어서 재생');
  await page.tap('.ad-sound');
  assert(await page.evaluate(() => !document.querySelector('.ad-video').muted) && await page.textContent('.ad-sound') === '소리 끄기' && await page.isHidden('.ad-ask'), '소리 켜기 (묻는 창은 안 뜸)');
  const before = await t(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction((b) => /landscape/.test(document.querySelector('.ad-video').src) && document.querySelector('.ad-video').currentTime > b, before);
  assert(!(await paused(page)), '폰을 돌리면 가로 영상으로 이어서');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.touchscreen.tap(195, 500);
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.tap('.ad-yes')]);
  await pop.waitForLoadState();
  assert(pop.url() === URL_KBO, '네 → KBO 매니저 웹이 새 창으로 열림');
  await gone(page);
  assert(await page.evaluate(() => !document.querySelector('main').closest('[inert]') && !document.documentElement.classList.contains('ad-on')), '광고가 닫히고 앱을 다시 쓸 수 있음');
  await pop.close();
  /* ② 하루 한 번 */
  await page.evaluate(() => App.stopTimer());
  await finish(page, '그냥 끄기');
  await page.waitForTimeout(500);
  assert(!(await page.$('.ad')), '같은 날에는 다시 안 나옴');
  await page.evaluate(() => localStorage.setItem('studypromotion.adSeen', '2020-01-01'));
  await finish(page, '스톱워치 켜고');
  await page.waitForTimeout(500);
  assert(!(await page.$('.ad')), '이어서 공부하기를 고르면 안 나옴');

  /* ③ 가로 폰: 건너뛰기 */
  page = await open({ wide: true });
  await finish(page, '그냥 끄기');
  await page.waitForFunction(() => document.querySelector('.ad-video') && document.querySelector('.ad-video').currentTime > 1);
  assert(/kbo-landscape/.test(await page.getAttribute('.ad-video', 'src')), '가로 화면에는 가로 영상');
  await shot(page, '3-landscape');
  await page.touchscreen.tap(420, 200);
  const box = await page.locator('.ad-ask .ask-box').boundingBox();
  assert(box.y >= 0 && box.y + box.height <= 390, '가로에서도 묻는 창이 화면 안에 다 보임');
  await shot(page, '4-landscape-ask');
  await page.keyboard.press('Escape');
  assert(await page.isHidden('.ad-ask') && await page.isVisible('.ad'), 'Esc는 묻는 창만 닫음');
  await page.waitForSelector('.ad-skip:not([disabled])', { timeout: 8000 });
  assert(await page.textContent('.ad-skip') === '건너뛰기', '5초 뒤 건너뛰기 열림');
  await page.tap('.ad-skip');
  await gone(page);

  /* ④ 끝까지 보면 마지막 장면에 멈추고 닫기 */
  page = await open();
  await finish(page, '그냥 끄기');
  await page.waitForFunction(() => document.querySelector('.ad-video') && document.querySelector('.ad-video').currentTime > 0.2);
  await page.evaluate(() => { document.querySelector('.ad-video').currentTime = 23.8; });
  await page.waitForFunction(() => document.querySelector('.ad-skip').textContent === '닫기');
  await shot(page, '5-end');
  await page.touchscreen.tap(195, 500);
  assert(await page.isVisible('.ad-ask'), '끝난 뒤에도 누르면 묻기');
  await page.tap('.ad-no');
  await page.evaluate(() => history.back());
  await gone(page);
  assert(true, '뒤로 가기로 닫힘');

  /* ⑤ 영상을 못 불러오면 그냥 지나가고, 본 것으로 치지 않음 */
  page = await open();
  await page.context().route('**/ads/*.mp4', (r) => r.abort());
  await finish(page, '그냥 끄기');
  await page.waitForTimeout(800);
  assert(!(await page.$('.ad')) && await page.evaluate(() => !localStorage.getItem('studypromotion.adSeen') && !document.querySelector('main').closest('[inert]')), '영상을 못 불러오면 광고 없이 지나감');
  /* ⑥ 서비스 워커 아래에서도 재생되고, 영상은 저장하지 않음 */
  page = await open();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => window.Ad && navigator.serviceWorker.controller);
  await finish(page, '그냥 끄기');
  await page.waitForFunction(() => document.querySelector('.ad-video') && document.querySelector('.ad-video').currentTime > 0.5);
  assert(!(await page.evaluate(async () => { for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (/\.mp4/.test(r.url)) return true; return false; })), '서비스 워커 아래에서 재생, 저장 안 함');

  assert(!errors.length, '페이지 오류 없음 ' + errors.join(' | '));
  await browser.close();
  server.close();
  console.log('광고 화면 시험 통과');
})().catch((e) => { console.error(e); process.exit(1); });
