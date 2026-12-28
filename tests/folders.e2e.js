// 덱 폴더 (v4.7): 묶기 제안 → 폴더 펼치기 → 덱 옮기기 → 정리 → 새 폴더 → 폴더 메뉴 → 링크 folder= 까지 폰 화면에서 눌러 본다
// SHOTS=폴더 를 주면 화면 사진을 남긴다
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const CardLink = require('../js/cardlink.js');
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
const SHOTS = process.env.SHOTS;

let pass = 0, fail = 0;
function assert(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }

// 지금 쓰는 덱과 비슷한 이름 (카드 수는 아무렇게나)
const NAMES = [
  '영어II 중간 선지 어휘', '심화영어작문II 중간 선지 어휘', '수특 5·6강 어휘', '수특 7·8강 어휘', '수특 Mini Test 1 어휘', '수특 Mini Test 2 어휘',
  '심화영어작문II 기말 1쪽 낱말 001~039', '심화영어작문II 기말 2쪽 낱말', '심화영어작문II 기말 파생어',
  '스페인어 표현 1 F·G·H', '스페인어 표현 2 I·J', '스페인어 표현 3 L', '스페인어 표현 5 O', '함수 넓이 공식',
];
function seed() {
  const now = Date.now(), DAY = 864e5, decks = [], cards = [];
  NAMES.forEach((n, i) => {
    decks.push({ id: 'd' + i, name: n, createdAt: now - (30 - i) * DAY });
    for (let j = 0; j < 3 + (i % 4); j++) cards.push({ id: `d${i}c${j}`, deckId: 'd' + i, front: 'w' + j, back: '뜻' + j, ease: 2.5, interval: 1, reps: 1, lapses: 0, due: j % 2 ? now + 3 * DAY : now - DAY, createdAt: now });
  });
  return { version: 2, subjects: [], tasks: [], sessions: [], decks, cards, settings: {} };
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const errors = [];
  async function open(o = {}) {
    const ctx = await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: (o.w || 390) < 700, colorScheme: o.dark ? 'dark' : 'light' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::/.test(m.text())) errors.push(m.text()); });
    const data = o.data === undefined ? seed() : o.data;
    await page.addInitScript((d) => {
      try {
        localStorage.setItem('studypromotion.welcomeClosed', '1');
        if (d && !localStorage.getItem('studypromotion.v1')) localStorage.setItem('studypromotion.v1', JSON.stringify(d));
      } catch (e) { /* 무시 */ }
    }, data);
    await page.goto(o.url || base + '#review');
    await page.waitForFunction(() => window.App && window.Folders && !document.getElementById('splash'));
    await page.evaluate(() => document.fonts.ready);
    return page;
  }
  const shot = async (page, name, full) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: !!full }); } };
  const tap = async (page, sel) => { const el = page.locator(sel).first(); await el.scrollIntoViewIfNeeded(); await el.tap(); await page.waitForTimeout(250); };
  const st = (page) => page.evaluate(() => App.store.get());
  const toastOf = (page) => page.$eval('#toast', (t) => t.textContent);
  const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const sheet = (page, cls) => page.waitForSelector(`.ui-back.in .${cls}`);
  const pickOpt = async (page, label) => { const b = page.locator('.ui-back.in .ch-opt', { hasText: label }).first(); await b.scrollIntoViewIfNeeded(); await b.tap(); await page.waitForTimeout(300); };
  const typeName = async (page, name) => { await sheet(page, 'ui-fd-name'); await page.fill('.ui-back.in .fd-name-in', name); await page.tap('.ui-back.in [data-fd-ok]'); await page.waitForTimeout(300); };
  const folderId = (s, name) => (s.folders.find((f) => f.name === name) || {}).id;

  console.log('1) 처음 열면: 비슷한 덱 묶기 제안');
  let page = await open();
  assert(await page.isVisible('#fd-suggest'), '묶기 제안 칸이 보임');
  const rows = await page.$$eval('#fd-suggest .fd-sg-row', (els) => els.map((r) => [r.querySelector('.fd-sg-name').value, r.querySelector('.fd-sg-n').textContent]));
  assert(JSON.stringify(rows) === JSON.stringify([['심화영어작문II', '덱 4개'], ['수특', '덱 4개'], ['스페인어 표현', '덱 4개']]), '제안: 심화영어작문II 4 · 수특 4 · 스페인어 표현 4 (' + JSON.stringify(rows) + ')');
  assert(/5·6강 어휘/.test(await page.textContent('#fd-suggest [data-sg="1"] .fd-sg-decks')), '줄 아래에 묶일 덱(짧은 이름)이 보임');
  assert(await page.textContent('#fd-suggest [data-sg-ok]') === '폴더 3개 만들기', '단추: 폴더 3개 만들기');
  assert(await noSideScroll(page), '옆으로 밀리지 않음 (390px)');
  await shot(page, 'fd1-suggest');
  // 이름 고치기 · 하나 빼기
  await page.fill('#fd-suggest [data-sg="0"] .fd-sg-name', '영작 II');
  await tap(page, '#fd-suggest [data-sg="1"] [data-sg-toggle]');
  assert(await page.$eval('#fd-suggest [data-sg="1"]', (r) => r.classList.contains('off')) && await page.textContent('#fd-suggest [data-sg-ok]') === '폴더 2개 만들기', '하나를 빼면 단추가 ‘폴더 2개 만들기’');
  assert(await page.$eval('#fd-suggest [data-sg="0"] .fd-sg-name', (i) => i.value) === '영작 II', '고친 이름이 다시 그려도 남음');
  await tap(page, '#fd-suggest [data-sg-ok]');
  let s = await st(page);
  assert(s.folders.map((f) => f.name).join(',') === '영작 II,스페인어 표현', '폴더 2개 생김 (고친 이름 그대로): ' + s.folders.map((f) => f.name).join(','));
  assert(s.decks.filter((d) => d.folderId === folderId(s, '영작 II')).length === 4 && s.decks.filter((d) => d.folderId === folderId(s, '스페인어 표현')).length === 4, '덱 4개씩 폴더에 들어감');
  assert(JSON.stringify(s.settings.folderSkip) === '["수특"]', '뺀 ‘수특’은 다시 묻지 않게 남김');
  assert(/폴더 2개를 만들어 덱 8개를 넣었어요/.test(await toastOf(page)) && await page.isHidden('#fd-suggest'), '알림 · 제안 칸이 사라짐');
  // 되돌리기
  await page.tap('#toast .toast-act, #toast button');
  await page.waitForTimeout(300);
  s = await st(page);
  assert(s.folders.length === 0 && s.decks.every((d) => !d.folderId), '되돌리기: 폴더와 폴더 칸이 모두 원래대로');
  assert(await page.isVisible('#fd-suggest') && (await page.$$('#fd-suggest .fd-sg-row')).length === 2, '되돌리면 남은 제안(뺀 ‘수특’ 빼고)이 다시 보임');
  // 이번엔 그대로 묶기
  await tap(page, '#fd-suggest [data-sg-ok]');
  s = await st(page);
  assert(s.folders.map((f) => f.name).join(',') === '심화영어작문II,스페인어 표현', '다시 묶기');

  console.log('2) 폴더 줄: 접힘 → 펼침 (짧은 이름), 펼친 폴더 기억');
  const list1 = await page.$$eval('#deck-list > li', (els) => els.map((l) => l.className + ':' + (l.querySelector('.fd-name, .deck-name') || l).textContent.trim()));
  assert(list1[0] === 'fd-folder:심화영어작문II' && list1[1] === 'fd-folder:스페인어 표현' && list1[2] === 'fd-loose:폴더 밖', '폴더 두 줄 → ‘폴더 밖’ 제목 → 폴더 밖 덱');
  assert(!(await page.$('#deck-list [data-deck="d9"]')), '접힌 폴더 안 덱은 안 보임');
  assert(/덱 4개 · 카드 \d+장/.test(await page.textContent('[data-folder] small')) && /복습 \d+장/.test(await page.textContent('[data-folder] .badge')), '폴더 줄에 덱 수 · 카드 수 · 오늘 복습할 수');
  await shot(page, 'fd2-closed');
  const spId = folderId(s, '스페인어 표현');
  await tap(page, `[data-folder="${spId}"]`);
  const inside = await page.$$eval('.fd-in .deck-name', (els) => els.map((e) => e.textContent));
  assert(JSON.stringify(inside) === JSON.stringify(['1 F·G·H', '2 I·J', '3 L', '5 O']), '펼치면 짧은 이름: ' + inside.join(', '));
  assert(await page.getAttribute(`[data-folder="${spId}"]`, 'aria-expanded') === 'true' && await page.isVisible('.fd-in [data-fd-new]'), '펼침 표시 · ‘새 덱’ 단추');
  await shot(page, 'fd3-open');
  await page.reload();
  await page.waitForFunction(() => window.App && window.Folders);
  assert(await page.isVisible('.fd-in [data-deck="d9"]'), '다시 열어도 펼쳐져 있음 (이 기기에 기억)');
  await tap(page, `[data-folder="${spId}"]`);
  assert(!(await page.$('.fd-in')), '다시 누르면 접힘');
  await tap(page, `[data-folder="${spId}"]`);

  console.log('3) 덱 화면: 폴더 단추로 옮기기');
  await tap(page, '.fd-in [data-deck="d9"]');
  assert(await page.isVisible('#deck-detail') && await page.textContent('#deck-title') === '스페인어 표현 1 F·G·H', '덱을 누르면 덱 화면 (제목은 원래 이름)');
  assert(await page.textContent('#deck-folder span') === '스페인어 표현', '제목 아래 폴더 단추: 스페인어 표현');
  await tap(page, '#deck-folder');
  await sheet(page, 'ui-choose');
  const opts = await page.$$eval('.ui-back.in .ch-opt b', (els) => els.map((e) => e.textContent));
  assert(JSON.stringify(opts) === JSON.stringify(['폴더 밖', '심화영어작문II', '스페인어 표현', '＋ 새 폴더 만들기']), '고르기: 폴더 밖 · 폴더들 · 새 폴더 (' + opts.join(', ') + ')');
  assert(/지금 여기/.test(await page.textContent('.ui-back.in .ch-opt:nth-of-type(3)')), '지금 폴더에 ‘지금 여기’');
  await shot(page, 'fd4-pick');
  await pickOpt(page, '＋ 새 폴더 만들기');
  await typeName(page, '스페인어 표현');
  assert(/이미 있어요/.test(await page.textContent('.ui-back.in .fd-name-err')), '같은 이름 폴더는 막음');
  await typeName(page, '스페인어 시험');
  s = await st(page);
  const exId = folderId(s, '스페인어 시험');
  assert(exId && s.decks.find((d) => d.id === 'd9').folderId === exId, '새 폴더 ‘스페인어 시험’을 만들고 덱을 옮김');
  assert(await page.textContent('#deck-folder span') === '스페인어 시험' && /‘스페인어 시험’ 폴더에 넣었어요/.test(await toastOf(page)), '폴더 단추 · 알림이 바뀜');
  await tap(page, '#deck-folder');
  await pickOpt(page, '폴더 밖');
  s = await st(page);
  assert(!s.decks.find((d) => d.id === 'd9').folderId && await page.textContent('#deck-folder span') === '폴더에 넣기', '폴더 밖으로 빼기 → 단추 ‘폴더에 넣기’');
  await page.tap('#toast .toast-act, #toast button');
  await page.waitForTimeout(300);
  s = await st(page);
  assert(s.decks.find((d) => d.id === 'd9').folderId === exId, '되돌리기로 다시 폴더에');
  await tap(page, '#deck-back');
  assert(await page.isVisible(`[data-folder="${exId}"][aria-expanded="true"]`), '덱 목록으로 오면 그 덱이 든 폴더가 펼쳐져 있음');

  console.log('4) 정리: 여러 덱 골라 한 번에 옮기기');
  await tap(page, '#deck-sort');
  assert(await page.textContent('#deck-head-title') === '덱 정리' && await page.isVisible('#deck-sort-done') && await page.isHidden('#deck-form') && await page.isVisible('#fd-bar'), '정리 화면: 제목 · 닫기 · 아래 막대, 새 덱 칸은 숨김');
  assert(await page.$eval('#fd-bar [data-fd-move]', (b) => b.disabled), '고르기 전에는 옮기기 단추가 꺼짐');
  await tap(page, '[data-sel-deck="d0"]');
  await tap(page, '[data-sel-deck="d1"]');
  assert(await page.textContent('#fd-bar b') === '덱 2개 고름' && await page.getAttribute('[data-sel-deck="d0"]', 'aria-checked') === 'true', '두 개 고름');
  const bar = await page.$eval('#fd-bar', (b) => { const r = b.getBoundingClientRect(), t = document.querySelector('.tabs').getBoundingClientRect(); return { above: r.bottom <= t.top + 1, vis: r.top < innerHeight }; });
  assert(bar.vis && bar.above, '아래 막대가 탭 바 위에 보임');
  await shot(page, 'fd5-select');
  await tap(page, '#fd-bar [data-fd-move]');
  await sheet(page, 'ui-choose');
  await pickOpt(page, '＋ 새 폴더 만들기');
  await typeName(page, '영어 중간');
  s = await st(page);
  const midId = folderId(s, '영어 중간');
  assert(['d0', 'd1'].every((id) => s.decks.find((d) => d.id === id).folderId === midId), '두 덱이 새 폴더 ‘영어 중간’으로');
  assert(await page.textContent('#deck-head-title') === '덱 정리' && await page.textContent('#fd-bar b') === '덱을 고르세요', '옮긴 뒤에도 정리는 이어짐 (고른 것만 비움)');
  // 폴더 제목을 누르면 묶음을 모두 고름
  await tap(page, `[data-sel-grp="${midId}"]`);
  assert(await page.textContent('#fd-bar b') === '덱 2개 고름' && /모두 빼기/.test(await page.textContent(`[data-sel-grp="${midId}"]`)), '폴더 제목 누르기 = 모두 고르기');
  await tap(page, `[data-sel-grp="${midId}"]`);
  assert(await page.textContent('#fd-bar b') === '덱을 고르세요', '한 번 더 = 모두 빼기');
  await tap(page, '#deck-sort-done');
  assert(await page.textContent('#deck-head-title') === '덱' && await page.isHidden('#fd-bar') && await page.isVisible('#deck-form'), '닫기 → 원래 목록');
  // 휴대폰 뒤로 가기로도 끝남
  await tap(page, '#deck-sort');
  await page.goBack();
  await page.waitForTimeout(300);
  assert(await page.textContent('#deck-head-title') === '덱' && await page.evaluate(() => App.view) === 'review', '뒤로 가기 = 정리 닫기 (복습 탭에 그대로)');

  console.log('5) ＋ 폴더: 만들고 바로 넣을 덱 고르기');
  await tap(page, '#deck-newfolder');
  await typeName(page, '수학');
  assert(await page.textContent('#deck-head-title') === '덱 정리' && /‘수학’ 폴더에 넣을 덱을 고르세요/.test(await page.textContent('#fd-sel-hint')), '새 폴더를 만들면 바로 넣을 덱 고르기');
  await tap(page, '[data-sel-deck="d13"]');
  assert(await page.textContent('#fd-bar [data-fd-move] span') === '‘수학’에 넣기', '단추: ‘수학’에 넣기');
  await tap(page, '#fd-bar [data-fd-move]');
  s = await st(page);
  const mathId = folderId(s, '수학');
  assert(s.decks.find((d) => d.id === 'd13').folderId === mathId && await page.textContent('#deck-head-title') === '덱', '넣고 정리가 끝남');
  assert(await page.isVisible(`[data-folder="${mathId}"][aria-expanded="true"]`), '넣은 폴더가 펼쳐져 있음');

  console.log('6) 폴더 안에 새 덱 · 폴더 메뉴 (이름 바꾸기 · 맨 위로 · 지우기)');
  await tap(page, `[data-fd-new="${mathId}"]`);
  await typeName(page, '미적분 공식');
  s = await st(page);
  const nd = s.decks.find((d) => d.name === '미적분 공식');
  assert(nd && nd.folderId === mathId && await page.isVisible('#deck-detail') && await page.textContent('#deck-folder span') === '수학', '폴더 안에 새 덱을 만들고 바로 덱 화면');
  await tap(page, '#deck-back');
  await tap(page, `[data-fd-menu="${mathId}"]`);
  await sheet(page, 'ui-choose');
  await pickOpt(page, '이름 바꾸기');
  await typeName(page, '수학 공식');
  s = await st(page);
  assert(s.folders.find((f) => f.id === mathId).name === '수학 공식', '이름 바꾸기');
  await tap(page, `[data-fd-menu="${mathId}"]`);
  await pickOpt(page, '맨 위로 올리기');
  s = await st(page);
  assert(s.folders[0].id === mathId && (await page.getAttribute('#deck-list > li.fd-folder', 'data-folder')) === mathId, '맨 위로 올리기');
  await tap(page, `[data-fd-menu="${mathId}"]`);
  await pickOpt(page, '폴더 지우기');
  assert(/덱 2개와 카드는 지워지지 않고 폴더 밖으로/.test(await page.textContent('#ask-msg')), '지우기 전에 덱은 남는다고 알려 줌');
  await page.tap('#ask-ok');
  await page.waitForTimeout(300);
  s = await st(page);
  assert(!s.folders.some((f) => f.id === mathId) && s.decks.some((d) => d.id === 'd13' && !d.folderId) && s.cards.some((c) => c.deckId === 'd13'), '폴더만 지워지고 덱·카드는 폴더 밖으로');
  await page.tap('#toast .toast-act, #toast button');
  await page.waitForTimeout(300);
  s = await st(page);
  assert(s.folders[0] && s.folders[0].id === mathId && s.decks.find((d) => d.id === 'd13').folderId === mathId, '되돌리기: 같은 자리에 폴더와 덱이 돌아옴');

  console.log('6-1) 폴더째 복습: 폴더 안 모든 덱의 오늘 카드를 한 번에');
  const dueIn = (fid) => page.evaluate((id) => { const s = App.store.get(), t = Date.now(), ids = new Set(s.decks.filter((d) => d.folderId === id).map((d) => d.id)); return s.cards.filter((c) => ids.has(c.deckId) && c.due <= t).length; }, fid);
  const otherDue = await dueIn(folderId(s, '심화영어작문II'));
  if (!(await page.isVisible(`[data-folder="${spId}"][aria-expanded="true"]`))) await tap(page, `[data-folder="${spId}"]`);
  const spDue = await dueIn(spId);
  const goBtn = `[data-fd-study="${spId}"]`;
  assert(spDue > 3 && await page.textContent(goBtn) === `폴더째 복습 ${spDue}장`, `펼친 폴더에 ‘폴더째 복습 ${spDue}장’`);
  assert(await page.$eval(goBtn, (b) => b.closest('.fd-in').firstElementChild === b.closest('li')), '단추는 펼친 폴더 맨 위 (덱이 많아도 안 내려도 됨)');
  await shot(page, 'fd8-folder-study-btn');
  const logBefore = (await st(page)).reviewLog.length;
  await tap(page, goBtn);
  assert(await page.isVisible('#study') && await page.isHidden('#deck-home'), '누르면 복습 화면');
  assert(await page.textContent('#study-meta') === `‘스페인어 표현’ 폴더 · 남은 카드 ${spDue}장 · 복습 0회`, '위에 폴더 이름 · 남은 카드: ' + await page.textContent('#study-meta'));
  const tags = new Set();
  const gradeOne = async (g) => {
    tags.add(await page.textContent('#study-deck span'));
    await tap(page, '#flash');
    await tap(page, `#grades [data-grade="${g}"]`);
  };
  assert(await page.isVisible('#study-deck'), '카드 위에 어느 덱 카드인지 보임');
  await shot(page, 'fd9-folder-study');
  for (let i = 0; i < 3; i++) await gradeOne('good');
  assert([...tags].every((x) => ['2 I·J', '3 L', '5 O'].includes(x)), '덱 표시는 폴더 안 짧은 이름: ' + [...tags].join(', '));
  // 휴대폰 뒤로 가기 = 그만하기 → 덱 목록 (펼친 폴더 그대로)
  await page.goBack();
  await page.waitForTimeout(300);
  assert(await page.isVisible('#deck-home') && await page.evaluate(() => App.view) === 'review' && await page.isVisible(`[data-folder="${spId}"][aria-expanded="true"]`), '뒤로 가기 → 덱 목록, 폴더는 펼친 채');
  s = await st(page);
  assert(s.reviewLog.length === logBefore + 3 && await page.textContent(goBtn) === `폴더째 복습 ${spDue - 3}장`, '복습한 3장이 기록되고 남은 수가 줄어듦');
  // 다시 시작해서 끝까지 ('다시'를 누른 카드는 몇 장 뒤에 또 나옴)
  await tap(page, goBtn);
  await gradeOne('again');
  assert(/남은 카드 \d+장/.test(await page.textContent('#study-meta')) && +(await page.textContent('#study-meta')).match(/남은 카드 (\d+)장/)[1] === spDue - 3, '‘다시’는 다시 나오므로 남은 카드 수가 그대로');
  for (let i = 0; i < 40 && await page.isHidden('#study-done'); i++) await gradeOne('good');
  assert(await page.isVisible('#study-done') && /‘스페인어 표현’ 폴더에서 \d+번 복습했어요/.test(await page.textContent('#study-done-text')), '끝: ‘스페인어 표현’ 폴더에서 N번 복습했어요');
  assert(await page.textContent('#study-finish') === '덱 목록으로 돌아가기' && await page.isHidden('#study-deck'), '끝 화면 단추는 ‘덱 목록으로 돌아가기’');
  await shot(page, 'fd10-folder-done');
  await tap(page, '#study-finish');
  assert(await page.isVisible('#deck-home') && await page.$eval(goBtn, (b) => b.disabled && /오늘 카드 없음/.test(b.textContent)), '덱 목록으로 돌아오면 폴더째 복습은 꺼짐 (오늘 카드 없음)');
  assert(await dueIn(spId) === 0 && await dueIn(folderId(s, '심화영어작문II')) === otherDue, '그 폴더 카드만 복습됨 (다른 폴더는 그대로)');
  // 덱 하나 복습은 지금처럼 덱 화면으로 돌아감
  await tap(page, '#deck-list [data-deck="d2"]');
  await tap(page, '#deck-study');
  assert(await page.isHidden('#study-deck') && !/폴더/.test(await page.textContent('#study-meta')), '덱 하나 복습엔 폴더·덱 표시 없음');
  await tap(page, '#study-back');
  assert(await page.isVisible('#deck-detail') && await page.textContent('#deck-title') === '수특 5·6강 어휘', '덱 하나 복습을 그만두면 덱 화면');
  await tap(page, '#deck-back');

  console.log('7) 링크 folder=: 없는 폴더는 새로, 같은 이름 덱이 있으면 그 덱');
  const cards = [['hola', '안녕'], ['adiós', '잘 가']];
  await page.goto(CardLink.build({ folder: '스페인어 동사', deck: '스페인어 동사 1', cards }, base));
  await sheet(page, 'ui-cardlink');
  assert(await page.isVisible('.ui-back.in .cl-folders') && await page.$eval('.ui-back.in [data-cl-folder="new"]', (b) => b.classList.contains('active')), '넣을 폴더: ‘＋ 새 폴더’가 골라져 있음');
  assert(await page.$eval('.ui-back.in .cl-fname-in', (i) => i.value) === '스페인어 동사' && /링크에 적힌 폴더: ‘스페인어 동사’ \(새로 만들어요\)/.test(await page.textContent('.ui-back.in .cl-fhint')), '새 폴더 이름 칸 · 안내');
  assert((await page.$$eval('.ui-back.in [data-cl-in]', (els) => els.filter((b) => !b.hidden).length)) === 0, '새 폴더면 넣을 덱은 ‘새 덱 만들기’만');
  await shot(page, 'fd6-link-new');
  await page.fill('.ui-back.in .cl-fname-in', '');
  assert(await page.$eval('.ui-back.in [data-cl-ok]', (b) => b.disabled && /새 폴더 이름/.test(b.textContent)), '폴더 이름을 지우면 추가 단추가 꺼짐');
  await page.fill('.ui-back.in .cl-fname-in', '스페인어 동사');
  await page.tap('.ui-back.in [data-cl-ok]');
  await page.waitForFunction(() => !document.querySelector('.ui-back:not(.out) .ui-cardlink'));
  s = await st(page);
  const vbId = folderId(s, '스페인어 동사');
  const vd = s.decks.find((d) => d.name === '스페인어 동사 1');
  assert(vbId && vd && vd.folderId === vbId && s.cards.filter((c) => c.deckId === vd.id).length === 2, '새 폴더를 만들고 새 덱을 그 안에, 카드 2장');
  assert(await page.textContent('#deck-folder span') === '스페인어 동사', '넣은 덱 화면에 폴더 단추');
  await page.tap('#toast .toast-act, #toast button');
  await page.waitForTimeout(300);
  s = await st(page);
  assert(!s.folders.some((f) => f.id === vbId) && !s.decks.some((d) => d.name === '스페인어 동사 1'), '되돌리기: 새로 만든 덱과 폴더도 빠짐');
  // 이름 앞부분이 같은 폴더가 저절로 골라짐 (folder= 없음)
  await page.goto(CardLink.build({ deck: '스페인어 표현 6 P', cards }, base));
  await sheet(page, 'ui-cardlink');
  assert(await page.$eval(`.ui-back.in [data-cl-folder="${spId}"]`, (b) => b.classList.contains('active')), 'folder= 없이도 덱 이름 앞부분이 같은 ‘스페인어 표현’ 폴더가 골라짐');
  const shown = await page.$$eval('.ui-back.in [data-cl-in]', (els) => els.filter((b) => !b.hidden).map((b) => b.querySelector('b').textContent));
  assert(JSON.stringify(shown) === JSON.stringify(['2 I·J', '3 L', '5 O']), '넣을 덱은 그 폴더 덱만 짧은 이름으로: ' + shown.join(', '));
  await tap(page, '.ui-back.in [data-cl-folder=""]');
  const loose = await page.$$eval('.ui-back.in [data-cl-in]', (els) => els.filter((b) => !b.hidden).length);
  assert(loose === s.decks.filter((d) => !d.folderId).length, '폴더 밖을 누르면 폴더 밖 덱만');
  await tap(page, '.ui-back.in [data-cl-cancel]');
  // 같은 이름 덱이 있으면 그 덱과 그 폴더
  await page.goto(CardLink.build({ folder: '아무 폴더', deck: '스페인어 표현 2 I·J', cards }, base));
  await sheet(page, 'ui-cardlink');
  assert(await page.$eval(`.ui-back.in [data-cl-folder="${spId}"]`, (b) => b.classList.contains('active')) && await page.$eval('.ui-back.in [data-cl-deck="d10"]', (b) => b.classList.contains('on')), '같은 이름 덱이 있으면 그 덱 · 그 폴더 (링크의 폴더 이름보다 먼저)');
  await page.tap('.ui-back.in [data-cl-ok]');
  await page.waitForFunction(() => !document.querySelector('.ui-back:not(.out) .ui-cardlink'));
  s = await st(page);
  assert(!s.folders.some((f) => f.name === '아무 폴더') && s.cards.filter((c) => c.deckId === 'd10').length > 3, '있는 덱에 넣고 새 폴더는 만들지 않음');

  console.log('8) 폴더를 하나도 안 쓰면 지금과 같음 · 옛 기록');
  await page.context().close();
  page = await open({ data: { version: 2, decks: [{ id: 'a', name: '영단어 Day 1', createdAt: 1 }, { id: 'b', name: '단어', createdAt: 2 }], cards: [] } });
  assert(await page.isHidden('#fd-suggest') && !(await page.$('.fd-folder, .fd-loose')) && (await page.$$('#deck-list [data-deck]')).length === 2, '폴더가 없으면 덱만 (제안·제목 없음)');
  assert(await page.isVisible('#deck-sort') && await page.isVisible('#deck-newfolder'), '정리 · ＋ 폴더 단추');
  s = await st(page);
  assert(Array.isArray(s.folders) && s.folders.length === 0, '옛 기록을 읽으면 folders: []');
  await page.context().close();
  page = await open({ data: null });
  assert(/덱이 없어요/.test(await page.textContent('#deck-list')) && await page.isHidden('#deck-sort'), '덱이 없으면 ‘덱이 없어요’, 정리 단추 숨김');
  await page.context().close();

  console.log('9) 다크 · 좁은 폭 · 넓은 화면');
  for (const [w, h, dark] of [[360, 740, true], [390, 844, true], [1100, 800, false]]) {
    page = await open({ w, h, dark });
    await tap(page, '#fd-suggest [data-sg-ok]');
    await page.evaluate(() => { const f = App.store.get().folders[1]; document.querySelector(`[data-folder="${f.id}"]`).click(); });
    await page.waitForTimeout(250);
    const fit = await page.evaluate(() => [...document.querySelectorAll('.fd-folder, .fd-in .deck, .fd-tools, .fd-study .btn')].every((el) => { const r = el.getBoundingClientRect(); return r.right <= innerWidth + 1 && r.left >= -1; }));
    assert(fit && await noSideScroll(page), `${w}×${h}${dark ? ' 다크' : ''}: 폴더 줄과 덱이 화면 안, 옆으로 밀리지 않음`);
    await shot(page, `fd7-${w}${dark ? '-dark' : ''}`);
    await page.context().close();
  }

  console.log('10) 끝낸 덱 (5.6): 정리 → 복습 끝내기 → 복습할 카드에서 빠짐 → 다시 복습하기');
  for (const [w, dark] of [[390, false], [320, true]]) {
    const n = (x) => x.evaluate(() => document.querySelector('#h-due').textContent);
    const goHome = async () => { await page.evaluate(() => App.go('home')); await page.waitForTimeout(200); return +(await n(page)); };
    const goReview = async () => { await page.evaluate(() => App.go('review')); await page.waitForTimeout(200); };
    page = await open({ w, dark });
    await tap(page, '#fd-suggest [data-sg-ok]');
    const before = await goHome();
    await goReview();
    await tap(page, '#deck-sort');
    assert(await page.isDisabled('[data-fd-finish]'), `${w}: 아무것도 안 고르면 ‘복습 끝내기’는 못 누름`);
    const su = await st(page), fid = folderId(su, '수특');
    await tap(page, `[data-sel-grp="${fid}"]`);
    await tap(page, '[data-sel-deck="d0"]');
    assert(await noSideScroll(page) && await page.evaluate(() => [...document.querySelectorAll('#fd-bar .btn')].every((b) => { const r = b.getBoundingClientRect(), q = b.querySelector('span'); return r.right <= innerWidth && q.scrollWidth <= q.clientWidth + 1; })), '아래 막대 단추 두 개가 잘리지 않음');
    if (SHOTS) await page.evaluate(() => { document.querySelector('#toast').style.display = 'none'; });
    await shot(page, `done1-sort-${w}`);
    await tap(page, '[data-fd-finish]');
    let x = await st(page);
    const ids = x.decks.filter((d) => d.doneAt).map((d) => d.id);
    const lost = x.cards.filter((c) => ids.includes(c.deckId) && c.due <= Date.now()).length;
    assert(ids.length === 5 && ids.includes('d0') && x.cards.length === su.cards.length, '고른 덱 5개가 끝나고 카드는 그대로 남음');
    assert(await page.textContent('#deck-head-title') === '덱' && !(await page.$(`[data-folder="${fid}"]`)) && /끝낸 덱 5개/.test(await page.textContent('[data-fd-done]')), '정리가 닫히고, 다 끝낸 폴더는 숨고, 맨 아래 ‘끝낸 덱 5개’');
    assert(lost > 0 && await goHome() === before - lost, `홈 ‘복습할 카드’ ${before} → ${before - lost}`);
    await goReview();
    await tap(page, '[data-fd-done]');
    if (SHOTS) await page.evaluate(() => { document.querySelector('#toast').style.display = 'none'; });
    await shot(page, `done2-list-${w}`, true);
    await tap(page, '[data-deck="d0"]');
    assert(await page.isVisible('#deck-resume') && await page.isHidden('#deck-study') && await page.isHidden('#deck-voice') && await page.isHidden('#deck-finish') && /복습을 끝낸 덱/.test(await page.textContent('#deck-summary')), '끝낸 덱 화면: 다시 복습하기만');
    if (SHOTS) await page.evaluate(() => { document.querySelector('#toast').style.display = 'none'; });
    await shot(page, `done3-deck-${w}`);
    if (SHOTS) await page.evaluate(() => { document.querySelector('#toast').style.display = ''; });
    await tap(page, '#deck-resume');
    assert(await page.isVisible('#deck-study') && await page.isEnabled('#deck-study') && !(await st(page)).decks.find((d) => d.id === 'd0').doneAt, '다시 복습하기 → 복습 시작이 돌아옴');
    await tap(page, '#deck-finish');
    assert((await st(page)).decks.find((d) => d.id === 'd0').doneAt > 0, '덱 화면에서도 복습 끝내기');
    await tap(page, '#toast .toast-act');
    assert(!(await st(page)).decks.find((d) => d.id === 'd0').doneAt, '되돌리기');
    await tap(page, '#deck-finish');
    await page.fill('#c-front', '새 단어'); await page.fill('#c-back', '뜻');
    await page.locator('#card-form button').tap(); await page.waitForTimeout(200);
    assert(!(await st(page)).decks.find((d) => d.id === 'd0').doneAt && await page.isVisible('#deck-study'), '끝낸 덱에 카드를 넣으면 다시 복습');
    // 링크로 넣어도 다시 복습, 되돌리면 다시 끝난 덱
    await page.evaluate(() => { App.store.update((s) => { s.decks.find((d) => d.id === 'd1').doneAt = 77; }); CardLink.apply({ cards: [['q', 'a']] }, { deckId: 'd1' }); });
    const mid = (await st(page)).decks.find((d) => d.id === 'd1').doneAt;
    await tap(page, '#toast .toast-act');
    assert(!mid && (await st(page)).decks.find((d) => d.id === 'd1').doneAt === 77, '링크로 카드를 넣으면 다시 복습, 되돌리면 끝낸 덱으로');
    await page.evaluate(() => { App.store.update((s) => s.decks.forEach((d) => { d.doneAt = 1; })); });
    await goReview();
    await tap(page, '#deck-back').catch(() => {});
    assert(await goHome() === 0, '모두 끝내면 복습할 카드 0');
    await goReview();
    assert(/복습 중인 덱이 없어요/.test(await page.textContent('#deck-list')) && await page.isHidden('#deck-sort'), '모두 끝낸 목록');
    await page.context().close();
  }

  assert(errors.length === 0, '화면 오류 없음' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  server.close();
  console.log(`\n덱 폴더: ${pass}개 통과, ${fail}개 실패`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
