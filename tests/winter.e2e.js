// 5.0 겨울방학 모드·겨울 시즌 (js/season.js, js/winter.js, 서버 worker/src/season.js)
//  1) 방학 날짜를 안 넣었을 때 홈 안내 → 방학 날짜 창: 추천(대일외고) 날짜 쓰기 → 저장 → 개학 D-day, 오늘 '방학 목표'
//  2) 방학 목표 만들기 → 시험 범위의 시험(vac) 하나, 홈 '시험 준비'에는 안 보이고 겨울방학 칸에 진행 칸
//  3) 등교일에는 목표가 방학 목표의 3분의 2, 결산 카드·인증 이미지
//  4) 시즌 화면: 등급 사다리, 이번 주 도전 과제, 주마다 돌아보기, 뒤로 가기 → 홈
//  5) 겨울 꾸밈: 처음부터 켜짐(목도리·눈), 설정에서 끄면 다음에 열 때도 꺼짐, 3월 2일부터는 저절로 없음
//  6) '안 쓸래요' → 홈에서 겨울방학 칸 빼기
//  7) 전체 순위: 앱(github.io 주소처럼)과 진짜 서버 코드(/season)를 이어서 참여 → 타이머·스톱워치 기록만 올라감 → 새 기록 저절로 올림 → 별명 바꾸기 → 빠지기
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
const HOME = 'https://mjleo6278-thecreater.github.io';
const APP = HOME + '/studypromotion/';
const API = 'https://studypromotion-ai.mj-leo6278.workers.dev';
const PROJECT = 'studypromotionbyleo';
const DAY = 864e5;
const NOW = '2027-01-20T21:00:00+09:00'; // 방학 20일째, 시즌 중

// 1월 1일부터 어제까지: 아침(사흘에 한 번 8시 시작) 스톱워치 2시간 30분 + 오후 집중 타이머 3~4시간 + 나흘에 한 번 직접 기록 1시간
function seed(settings) {
  const sessions = [];
  const t0 = Date.parse('2027-01-01T00:00:00+09:00');
  let i = 0;
  for (let d = 0; d < 19; d++) {
    if (d % 6 === 5) continue;
    const day = t0 + d * DAY;
    sessions.push({ id: 'a' + i++, subjectId: ['s1', 's2', 's3'][d % 3], minutes: 150, endedAt: day + ((d % 3 === 0 ? 8 : 10) * 60 + 150) * 60000, kind: 'stopwatch' });
    sessions.push({ id: 'a' + i++, subjectId: ['s2', 's3', 's1'][d % 3], minutes: 180 + (d % 4) * 30, endedAt: day + (14 * 60 + 200) * 60000 });
    if (d % 4 === 0) sessions.push({ id: 'a' + i++, subjectId: 's1', minutes: 60, endedAt: day + 20 * 3600000, manual: true });
  }
  // 시즌 첫 주(12/20~)에도 조금
  sessions.push({ id: 'z1', subjectId: 's2', minutes: 120, endedAt: Date.parse('2026-12-29T22:00:00+09:00'), kind: 'stopwatch' });
  return {
    subjects: [{ id: 's1', name: '수학', color: '#3d96e0' }, { id: 's2', name: '영어', color: '#45a865' }, { id: 's3', name: '스페인어', color: '#e05a4f' }],
    sessions, tasks: [], exams: [{ id: 'e1', name: '3학년 1학기 중간', date: '2027-04-27', createdAt: Date.parse('2027-01-02') }], topics: [], activeExamId: null,
    settings: Object.assign({ dailyGoalMin: 240 }, settings || {}),
  };
}
const minutes = (list, only) => list.filter((s) => s.endedAt >= Date.parse('2026-12-20T00:00:00+09:00') && (!only || only(s))).reduce((a, s) => a + s.minutes, 0);

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const assert = (c, msg) => { if (!c) throw new Error('실패: ' + msg); console.log('ok -', msg); };
  const browser = await chromium.launch();
  const errors = [];
  const newPage = async (data, when, opts) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 }, opts || {}));
    await ctx.addInitScript((d) => {
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      localStorage.setItem('studypromotion.welcomeClosed', '1');
      // 방학 준비(js/ot.js) 띠는 숨긴 사람으로: 띠가 보이는 동안에는 겨울방학 안내 칸이 숨기 때문 (방학 준비는 tests/ot.e2e.js)
      localStorage.setItem('studypromotion.ot', JSON.stringify({ s: 'w2027', step: 0, off: true }));
      localStorage.setItem('studypromotion.v1', JSON.stringify(Object.assign({ cards: [], reviewLog: [], strokes: [], boardView: {}, events: [], decks: [] }, d)));
    }, data);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|status of (400|401|403)/.test(m.text()) && errors.push(m.text()));
    await page.clock.install({ time: new Date(when || NOW) });
    return page;
  };
  const shot = async (page, name, sel) => { if (!SHOTS) return; if (sel) await page.locator(sel).screenshot({ path: path.join(SHOTS, name + '.png') }); else await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  const tap = async (page, sel) => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await l.tap(); };
  const text = (page, sel) => page.$eval(sel, (e) => e.textContent.replace(/\s+/g, ' ').trim());

  /* ===== 1) 방학 날짜 넣기 (추천: 대일외고) ===== */
  let page = await newPage(seed());
  await page.goto(base + '#home');
  await page.waitForFunction(() => window.Season && !document.getElementById('h-vac-panel').hidden);
  assert(/방학 날짜를 넣으면/.test(await text(page, '#h-vac')) && /추천: 대일외고 1월 1일 ~ 3월 1일/.test(await text(page, '#h-vac')), '방학 날짜가 없으면 홈에 겨울방학 모드 안내와 추천 날짜');
  assert(/목표 4시간 중/.test(await text(page, '#h-goal')) && !/방학/.test(await text(page, '#h-goal')), "방학 모드 전에는 '오늘 공부' 목표가 평소 목표");
  await shot(page, '1-home-intro', '#h-vac-panel');
  await tap(page, '#h-vac-panel [data-wv="vac"]');
  await page.waitForSelector('#wv-dlg:not([hidden])');
  const sug = await text(page, '.wv-sug');
  assert(/추천 · 대일외고 겨울방학/.test(sug) && /1월 1일\(금\) ~ 3월 1일\(월\) · 60일/.test(sug) && /개학 3월 2일\(화\)/.test(sug) && /1\/18 · 1\/19 · 2\/16 · 2\/17 · 2\/18/.test(sug), '추천 칸: 대일외고 방학 1/1~3/1(60일), 개학 3/2, 등교일 5일 ' + sug);
  assert(await page.$eval('#wv-start', (i) => i.value) === '' && /없음/.test(await text(page, '#wv-chips')), '추천은 보여 주기만 하고 날짜 칸은 비어 있음 (각자 넣기)');
  await tap(page, '#wv-dlg-ok');
  assert(/첫날과 마지막 날을 골라/.test(await text(page, '#wv-dlg-err')), '날짜 없이 저장하면 알려 줌');
  await tap(page, '#wv-use');
  assert(await page.$eval('#wv-start', (i) => i.value) === '2027-01-01' && await page.$eval('#wv-end', (i) => i.value) === '2027-03-01', "'이 날짜 쓰기' → 날짜 칸에 추천 날짜");
  assert((await page.$$('#wv-chips .wv-chip')).length === 5 && /방학 60일 · 개학 3월 2일\(화\)/.test(await text(page, '#wv-span')), '등교일 5개와 방학 길이');
  await shot(page, '2-vac-dialog');
  await tap(page, '#wv-chips [data-wv-rm="2027-02-18"]');
  assert((await page.$$('#wv-chips .wv-chip')).length === 4, '등교일 하나 빼기');
  await page.selectOption('#wv-goal', '360');
  await tap(page, '#wv-dlg-ok');
  await page.waitForSelector('#wv-dlg', { state: 'hidden' });
  const vac = await page.evaluate(() => App.store.get().settings.vac);
  assert(vac.start === '2027-01-01' && vac.end === '2027-03-01' && vac.school.join() === '2027-01-18,2027-01-19,2027-02-16,2027-02-17' && vac.goal === 360 && vac.morning === 540 && !('schoolGoal' in vac), '저장: 방학 날짜·등교일·방학 하루 목표 6시간 ' + JSON.stringify(vac));
  const vh = await text(page, '#h-vac');
  assert(/개학 D-41/.test(vh) && /방학 20일째 \/ 60일/.test(vh) && /오늘 목표 6시간/.test(vh) && /다음 등교일 2월 16일\(화\)/.test(vh), '홈: 개학 D-41, 방학 20일째, 오늘 목표, 다음 등교일 ' + vh);
  assert(/오늘 목표 6시간 중/.test(await text(page, '#h-goal')), "'오늘 공부' 카드도 방학 하루 목표로 ('오늘 목표')");
  assert(/아침 도장 1/.test(vh) && await page.$$eval('#h-vac .wv-m.on', (l) => l.length) === 1, '아침 도장: 이번 주(1/18~) 9시 전에 시작한 날 하루');

  /* ===== 2) 방학 목표 ===== */
  await tap(page, '#h-vac-panel [data-wv="goals"]');
  // 5.2: 줄글 창 대신 범위 탭의 '겨울방학 목표'를 열고 목표 종류를 고른다 (자세한 것은 tests/course.e2e.js)
  await page.waitForSelector('.ui-back.in .ch-opt');
  assert(await page.evaluate(() => App.view) === 'board' && !(await page.$('#wv-goals')), '방학 목표 만들기 → 범위 탭 + 목표 종류 고르기 (줄글 창 없음)');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  await page.evaluate(() => App.store.update((s) => { const e = s.exams.find((x) => x.vac); Scope.addOutline(s.topics, e.id, Scope.parseOutline('수학 기출 3회독\n  수1\n  수2\n영어 단어 2000개\n스페인어 DELE B1'), App.uid); }));
  await page.evaluate(() => App.go('home'));
  await page.waitForTimeout(200);
  const ex = await page.evaluate(() => { const s = App.store.get(); const e = s.exams.find((x) => x.vac); return { e, cards: s.topics.filter((t) => t.examId === e.id && !t.parentId).map((t) => t.title), all: s.topics.filter((t) => t.examId === e.id).length }; });
  assert(ex.e.name === '겨울방학 목표' && ex.e.date === '2027-03-01' && ex.cards.join('|') === '수학 기출 3회독|영어 단어 2000개|스페인어 DELE B1' && ex.all === 5, '방학 목표 = 시험 범위의 시험 하나 (마감 방학 마지막 날, 목표 3개·작은 단계 2개)');
  assert(!/겨울방학 목표/.test(await text(page, '#h-exams')) && /3학년 1학기 중간/.test(await text(page, '#h-exams')), "홈 '시험 준비'에는 방학 목표가 안 보임");
  assert(await page.$('#h-vac .wv-goal .pawn-track') && /0\/4 · 0%/.test(await text(page, '#h-vac .wv-goal')), '겨울방학 칸에 방학 목표 진행 칸');
  await page.evaluate(() => App.store.update((s) => { s.topics.filter((t) => t.parentId).forEach((t) => { t.done = true; t.doneAt = Date.now(); }); }));
  assert(/2\/4 · 50%/.test(await text(page, '#h-vac .wv-goal')), '체크하면 진행이 올라감 (작은 단계 2개 = 4칸 중 2칸)');
  await page.evaluate(() => { document.querySelectorAll('.toast').forEach((t) => t.classList.remove('show')); });
  await shot(page, '4-home-vac', '#h-vac-panel');
  // 방학 날짜를 바꾸면 방학 목표 마감도 따라감
  await tap(page, '#h-vac-panel [data-wv="vac"]');
  await page.waitForSelector('#wv-dlg:not([hidden])');
  await page.evaluate(() => { document.getElementById('wv-end').value = '2027-02-28'; document.getElementById('wv-end').dispatchEvent(new Event('change', { bubbles: true })); });
  await tap(page, '#wv-dlg-ok');
  assert(await page.evaluate(() => App.store.get().exams.find((x) => x.vac).date) === '2027-02-28', '방학 날짜를 바꾸면 방학 목표 마감도 바뀜');

  /* ===== 3) 결산 카드 + 인증 이미지 ===== */
  await tap(page, '#h-vac-panel [data-wv="report"]');
  await page.waitForSelector('#wv-report:not([hidden])');
  const rep = await text(page, '#wv-report-body');
  const all = seed().sessions;
  const vacMin = all.filter((s) => s.endedAt >= Date.parse('2027-01-01T00:00:00+09:00')).reduce((a, s) => a + s.minutes, 0);
  assert(/겨울방학 중간 결산/.test(rep) && rep.includes(`${Math.floor(vacMin / 60)}시간`) && /16일\s?공부한 날/.test(rep) && /7번\s?아침 도장/.test(rep) && /가장 긴 연속/.test(rep), '결산: 방학 동안 공부 시간, 공부한 날, 아침 도장 ' + rep.slice(0, 160));
  assert(/겨울방학 목표 50%/.test(rep) && /겨울 시즌 등급/.test(rep), '결산: 방학 목표 진행과 시즌 등급');
  await shot(page, '5-report');
  await tap(page, '#wv-report-share');
  await page.waitForFunction(() => !document.getElementById('share-img').hidden, null, { timeout: 8000 });
  const img = await page.$eval('#share-img', (i) => ({ w: i.naturalWidth, h: i.naturalHeight }));
  assert(img.w === 1080 && img.h === 1920 && /studypromotion-winter-2027-01-20\.png/.test(await page.$eval('#share-save', (a) => a.download)), '결산 인증 이미지 1080×1920');
  if (SHOTS) {
    const b64 = await page.evaluate(async () => { const b = await (await fetch(document.getElementById('share-img').src)).blob(); return await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); });
    fs.writeFileSync(path.join(SHOTS, '6-share.png'), Buffer.from(b64.split(',')[1], 'base64'));
  }
  await page.evaluate(() => history.back());
  await page.waitForSelector('#share-dlg', { state: 'hidden' });

  /* ===== 4) 시즌 화면 ===== */
  await tap(page, '#h-season-panel [data-go="season"]');
  await page.waitForSelector('#view-season.active');
  assert(await page.$eval('.tab[data-view="home"]', (t) => t.classList.contains('active')), '시즌 화면에서는 홈 탭이 켜져 있음');
  const tier = await text(page, '#ss-tier');
  const total = minutes(all), ranked = minutes(all, (s) => !s.manual);
  const T = (m) => `${Math.floor(m / 60)}시간${m % 60 ? ' ' + (m % 60) + '분' : ''}`;
  assert(tier.includes(T(total)) && tier.includes(`순위에 쓰는 시간 ${T(ranked)}`), `등급: 시즌 공부 ${T(total)} (직접 기록 포함), 순위용 ${T(ranked)}`);
  const ladder = await page.$$eval('#ss-tier .ss-ladder li', (ls) => ls.map((l) => l.textContent.replace(/\s+/g, '')));
  assert(ladder.length === 5 && /^폰시작/.test(ladder[0]) && /^퀸\d+시간하루8시간$/.test(ladder[4]), '등급 사다리 폰→나이트→비숍→룩→퀸 ' + ladder.join(','));
  const wk = await page.$$eval('#ss-week .ss-chal li', (ls) => ls.length);
  assert(wk === 3 && /1\/18 ~ 1\/24/.test(await text(page, '#ss-week .panel-head')) && /눈송이 도장/.test(await text(page, '#ss-week')), '이번 주 도전 과제 3개와 눈송이 도장');
  const rows = await page.$$eval('#ss-vac tbody tr', (ls) => ls.map((l) => l.textContent.replace(/\s+/g, ' ').trim()));
  assert(rows.length === 4 && /^4주/.test(rows[0]) && /^1주\s?1\/1~1\/3/.test(rows[3]), '내 겨울방학: 주마다 돌아보기 (이번 주가 맨 위) ' + rows.join(' / '));
  assert(/앱 주소/.test(await text(page, '#ss-rank')), '앱 주소(github.io)가 아니면 전체 순위는 안내만');
  await shot(page, '7-season', null);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '7-season-full.png'), fullPage: true });
  await page.evaluate(() => history.back());
  await page.waitForSelector('#view-home.active');
  assert(true, "시즌 화면에서 '뒤로' → 홈");

  /* ===== 5) 겨울 꾸밈 ===== */
  const scarfShown = () => page.$eval('#h-season-panel .tier-pc .scarf', (e) => getComputedStyle(e).display !== 'none');
  assert(await page.evaluate(() => document.documentElement.classList.contains('winter')) && await scarfShown(), '겨울 꾸밈은 처음부터 켜짐 (체스 말 목도리)');
  await page.evaluate(() => App.go('account'));
  assert(await page.$eval('#set-winter', (i) => i.checked) && await page.$eval('.wv-deco', (r) => !r.hidden), '설정에 겨울 꾸밈 스위치 (켜짐)');
  await page.locator('#set-winter').click();
  assert(await page.evaluate(() => document.documentElement.classList.contains('off-winter') && localStorage.getItem('studypromotion.winter') === 'off' && App.store.get().settings.layout.off.includes('winter')), '끄면 기능 목록에서도 꺼지고 첫 화면용 사본을 남김');
  await page.evaluate(() => App.go('home'));
  assert(!(await scarfShown()), '끄면 목도리가 사라짐');
  await page.reload();
  await page.waitForFunction(() => window.Season);
  assert(await page.evaluate(() => !document.documentElement.classList.contains('winter') || document.documentElement.classList.contains('off-winter')), '다시 열어도 꺼져 있음');
  await page.evaluate(() => App.go('layout'));
  assert(/겨울 꾸밈/.test(await text(page, '#lay-subs')) && /겨울방학/.test(await text(page, '#lay-home')) && /겨울 시즌/.test(await text(page, '#lay-home')), '기능과 탭 편집: 겨울 꾸밈 · 홈 칸 겨울방학·겨울 시즌');
  await page.evaluate(() => { Features.set('winter', true); App.go('home'); });
  assert(await scarfShown() && await page.evaluate(() => localStorage.getItem('studypromotion.winter') === null), '다시 켜면 목도리가 돌아옴');
  await page.context().close();

  // 시작 화면: 눈 + 목도리 (자동화 브라우저는 ?splash일 때만 보임)
  page = await newPage(seed(), '2026-12-20T08:00:00+09:00');
  await page.goto(base + '?splash#home');
  await page.waitForTimeout(1400);
  assert(await page.$eval('.sp-snow', (e) => getComputedStyle(e).display === 'block') && await page.$eval('.sp-pawn .scarf', (e) => getComputedStyle(e).display !== 'none'), '시작 화면: 눈 내림 + 폰 목도리');
  await shot(page, '8-splash');
  await page.context().close();

  // 3월 2일부터는 꾸밈이 저절로 없음, 시즌은 끝 (결과는 2주 동안)
  page = await newPage(seed({ vac: { start: '2027-01-01', end: '2027-03-01', school: [] } }), '2027-03-02T09:00:00+09:00');
  await page.goto(base + '#home');
  await page.waitForFunction(() => window.Season);
  assert(await page.evaluate(() => !document.documentElement.classList.contains('winter')), '3월 2일부터 겨울 꾸밈은 없음');
  assert(/겨울방학 끝!/.test(await text(page, '#h-vac')) && /최종 등급/.test(await text(page, '#h-season')), '개학 날: 겨울방학 끝, 시즌 최종 등급');
  assert(await page.evaluate(() => { App.go('account'); return document.querySelector('.wv-deco').hidden; }), '설정의 겨울 꾸밈 스위치도 숨음');
  await page.context().close();

  /* ===== 6) 등교일 · 안 쓸래요 ===== */
  page = await newPage(seed({ vac: { start: '2027-01-01', end: '2027-03-01', school: ['2027-01-18', '2027-01-19'], goal: 360 } }), '2027-01-19T21:00:00+09:00');
  await page.goto(base + '#home');
  await page.waitForFunction(() => window.Season && !document.getElementById('h-vac-panel').hidden);
  assert(/등교일 오늘 목표 4시간/.test(await text(page, '#h-vac')) && /등교일 목표 4시간 중/.test(await text(page, '#h-goal')), '등교일: 목표가 방학 목표(6시간)의 3분의 2');
  await page.context().close();
  page = await newPage(seed());
  await page.goto(base + '#home');
  await page.waitForFunction(() => window.Season && !document.getElementById('h-vac-panel').hidden);
  await tap(page, '#h-vac [data-wv="skip"]');
  assert(await page.$eval('#h-vac-panel', (p) => getComputedStyle(p).display === 'none') && await page.evaluate(() => App.store.get().settings.layout.off.includes('home-vac')), "'안 쓸래요' → 홈에서 겨울방학 칸을 뺌 (기능과 탭 편집에서 다시 켤 수 있음)");
  await page.context().close();

  /* ===== 7) 전체 순위: 앱 + 진짜 서버 코드 ===== */
  const Wk = await import('../worker/src/index.js');
  const SS = await import('../worker/src/season.js');
  const clock0 = Date.now();
  const srvNow = () => Date.parse(NOW) + (Date.now() - clock0); // 서버도 앱과 같은 날
  const b64 = (bytes) => Buffer.from(bytes).toString('base64url');
  const b64json = (o) => b64(Buffer.from(JSON.stringify(o)));
  const ALG = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
  const pair = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const sign = async (sub, email) => {
    const t = Math.floor(srvNow() / 1000);
    const first = b64json({ alg: 'RS256', kid: 'k1', typ: 'JWT' }) + '.' + b64json({
      iss: 'https://securetoken.google.com/' + PROJECT, aud: PROJECT, sub, iat: t - 60, exp: t + 3600, auth_time: t - 60,
      email, email_verified: true, firebase: { sign_in_provider: 'google.com' },
    });
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(first));
    return first + '.' + b64(new Uint8Array(sig));
  };
  const TOK = { g1: await sign('g1', 'student@gmail.com') };
  const jwks = async () => new Response(JSON.stringify({ keys: [{ kty: jwk.kty, n: jwk.n, e: jwk.e, kid: 'k1', alg: 'RS256', use: 'sig' }] }), { headers: { 'cache-control': 'max-age=3600' } });
  const stores = new Map();
  const storage = (id) => {
    if (!stores.has(id)) stores.set(id, new Map());
    const m = stores.get(id);
    return { get: async (k) => m.get(k), put: async (k, v) => { m.set(k, JSON.parse(JSON.stringify(v))); }, list: async () => new Map(m), delete: async (ks) => { for (const k of [].concat(ks)) m.delete(k); } };
  };
  const t1 = Date.parse('2027-01-19T12:00:00+09:00');
  await storage(SS.SEASON_STORE).put('list', [
    { id: 'aaaaaaaaaaaaaaaa', n: '새벽반장', m: 9000, k: 1, t: t1 }, // 150시간 → 나이트(115시간~)
    { id: 'bbbbbbbbbbbbbbbb', n: '<b>민지</b>', m: 4000, k: 0, t: t1 + 1000 }, // 별명 규칙을 건너뛴 값도 글자로만 보이는지
    { id: 'cccccccccccccccc', n: 'Kai', m: 600, k: 0, t: t1 + 2000 },
  ]);
  const seasonList = () => stores.get(SS.SEASON_STORE).get('list');
  const env = {
    FIREBASE_PROJECT_ID: PROJECT, ALLOWED_ORIGINS: HOME, OWNER_EMAILS: 'owner@example.com', OPEN_TO: 'all', DAILY_LIMIT: '20',
    AI: { run: async () => { throw new Error('이 시험에서는 모델을 부르지 않는다'); } },
    COUNTER: { idFromName: (n) => n, get: (id) => ({ fetch: (url, init) => new Wk.Counter({ storage: storage(id) }).fetch(new Request(url, init)) }) },
  };
  const calls = [];
  const FAKE = `(function(){
    const u0 = { uid: 'g1', email: 'student@gmail.com' };
    const cur = Object.assign({ getIdToken: async () => (window.__TOK || {}).g1 }, u0);
    const auth = { onAuthStateChanged(f) { setTimeout(() => f(cur), 0); }, getRedirectResult: async () => null, signInWithPopup: async () => {}, signOut: async () => {} };
    const authFn = () => auth; authFn.GoogleAuthProvider = function () { this.setCustomParameters = () => {}; };
    const doc = () => ({ get: async () => ({ exists: false, data: () => null }), set: async () => {}, onSnapshot() { return () => {}; } });
    window.firebase = { apps: [], initializeApp() { this.apps.push(1); }, auth: authFn, firestore: () => ({ enablePersistence: async () => {}, collection: () => ({ doc }) }) };
  })();`;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.addInitScript(([tok, d]) => {
    window.__TOK = tok;
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.setItem('studypromotion.welcomeClosed', '1');
    localStorage.setItem('studypromotion.eggName', JSON.stringify({ n: '공부왕', u: 'g1' }));
    localStorage.setItem('studypromotion.cloud', JSON.stringify({ uid: 'g1' })); // 전에 로그인한 기기 (열면 바로 로그인 상태)
    localStorage.setItem('studypromotion.v1', JSON.stringify(Object.assign({ cards: [], reviewLog: [], strokes: [], boardView: {}, events: [], decks: [] }, d)));
  }, [TOK, seed()]);
  await ctx.route(HOME + '/**', (route) => {
    let p = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/studypromotion/, '');
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(root, p);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ contentType: types[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
  });
  await ctx.route('https://www.gstatic.com/firebasejs/**', (r) => r.fulfill({ contentType: 'text/javascript', body: r.request().url().includes('app-compat') ? FAKE : '' }));
  await ctx.route(API + '/**', async (route) => {
    const req = route.request();
    const init = { method: req.method(), headers: await req.allHeaders() };
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method())) init.body = req.postData() || '';
    if (new URL(req.url()).pathname === '/season' && req.method() !== 'OPTIONS') calls.push({ method: req.method(), auth: !!init.headers.authorization, body: init.body ? JSON.parse(init.body) : null });
    const res = await Wk.handle(new Request(req.url(), init), env, { now: srvNow(), fetch: jwks });
    const headers = {};
    res.headers.forEach((v, k) => { headers[k] = v; });
    route.fulfill({ status: res.status, headers, body: Buffer.from(await res.arrayBuffer()) });
  });
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/status of (400|401|403)/.test(m.text()) && errors.push(m.text()));
  await page.clock.install({ time: new Date(NOW) });
  await page.goto(APP + '#home');
  await page.waitForFunction(() => window.Season && window.Cloud && window.Cloud.user);
  await page.clock.runFor(4000);
  await page.waitForFunction(() => /지금 3명이 겨루는 중/.test(document.querySelector('#h-season').textContent));
  assert(calls.length === 1 && calls[0].method === 'GET' && /전체 순위에 참여해 보세요/.test(await text(page, '#h-season .ss-cta')), "참여 권하기: 홈 겨울 시즌 칸에 '지금 3명이 겨루는 중' (참여자 수만 한 번 물음)");
  await shot(page, '9a-home-cta', '#h-season-panel');
  await page.reload();
  await page.waitForFunction(() => window.Season && window.Cloud && window.Cloud.user);
  await page.clock.runFor(4000);
  assert(calls.length === 1 && /지금 3명이 겨루는 중/.test(await text(page, '#h-season')), '참여자 수는 6시간에 한 번만 묻고 그 사이엔 기억한 수');
  await tap(page, '#h-season [data-ss="go-join"]');
  await page.waitForSelector('#view-season.active');
  await page.waitForFunction(() => document.querySelector('#ss-rank .ss-list'));
  let rk = await page.$$eval('#ss-rank .ss-list li', (ls) => ls.map((l) => l.textContent.replace(/\s+/g, ' ').trim()));
  assert(calls.length === 2 && calls[1].method === 'GET' && rk.length === 3 && /^1\s?새벽반장\s?150시간/.test(rk[0]) && rk[1].includes('<b>민지</b>') && !(await page.$('#ss-rank .ss-list b')), '시즌 화면을 열면 전체 순위 (별명은 글자로만) ' + rk.join(' / '));
  assert(await page.$eval('#ss-nick', (i) => i.value) === '공부왕' && /직접 기록은 빼요/.test(await text(page, '#ss-rank')), '별명 칸에 벽 튕기기 별명을 미리 넣어 두고, 순위에 세는 기록을 알려 줌');
  assert(/지금 참여하면 2위예요\. 참여는 자유예요/.test(await text(page, '#ss-rank .ss-join')), "참여 칸: '지금 참여하면 2위예요' + 자유 참여·언제든 빠질 수 있음");
  await shot(page, '9-rank-join', '#ss-rank');
  await page.fill('#ss-nick', '겨울왕');
  await tap(page, '#ss-rank [data-ss="join"]');
  await page.waitForFunction(() => document.querySelector('#ss-rank .ss-list li.me'));
  const sent = calls[calls.length - 1].body;
  const sentSum = Object.values(sent.d).reduce((a, v) => a + v, 0);
  assert(calls[calls.length - 1].auth && sent.name === '겨울왕' && sentSum === ranked && sent.k >= 0, `참여: 별명과 함께 타이머·스톱워치로 잰 ${ranked}분만 보냄 (직접 기록 빼고)`);
  let me = (await seasonList()).find((e) => e.n === '겨울왕');
  assert(me && me.m === ranked && !('d' in me), '서버에는 합계만 남음 (날짜별 기록은 저장하지 않음)');
  rk = await page.$$eval('#ss-rank .ss-list li', (ls) => ls.map((l) => ({ t: l.textContent.replace(/\s+/g, ' ').trim(), me: l.classList.contains('me') })));
  assert(rk.length === 4 && rk[1].me && !rk[0].me && /^2\s?.*겨울왕 나/.test(rk[1].t), '내 줄이 2위에 보이고 강조됨 ' + rk[1].t);
  assert(/내 별명 겨울왕 · 2위/.test(await text(page, '#ss-rank .ss-mine')), '내 별명·등수, 별명 바꾸기·빠지기 단추');
  await shot(page, '10-rank-me', '#ss-rank');
  // 새 기록 → 몇 초 뒤 저절로 올림 (직접 기록은 순위에 안 들어감)
  const before = calls.length;
  await page.evaluate(() => App.store.update((s) => {
    s.sessions.push({ id: 'n1', subjectId: 's1', minutes: 50, endedAt: Date.now() - 60000, kind: 'stopwatch' });
    s.sessions.push({ id: 'n2', subjectId: 's1', minutes: 300, endedAt: Date.now() - 30000, manual: true });
  }));
  await page.clock.runFor(5000);
  await page.waitForFunction(() => window.Season.net.busy === false);
  me = (await seasonList()).find((e) => e.n === '겨울왕');
  assert(calls.length === before + 1 && me.m === ranked + 50, '새 스톱워치 기록은 저절로 올라가고 직접 기록 300분은 빠짐');
  await page.clock.runFor(5000);
  assert(calls.length === before + 1, '기록이 그대로면 다시 보내지 않음');
  // 홈 시즌 칸에 등수
  await page.evaluate(() => App.go('home'));
  assert(/전체 2위 \/ 4명/.test(await text(page, '#h-season')) && !(await page.$('#h-season .ss-cta')), '홈 겨울 시즌 칸에 전체 등수 (참여 권하기는 사라짐)');
  assert(await page.evaluate(() => Season.joined() && Season.count().then((n) => n === 4)), 'OT가 쓰는 Season.joined()·Season.count()');
  await page.evaluate(() => App.go('season'));
  // 별명 바꾸기
  await tap(page, '#ss-rank [data-ss="rename"]');
  await page.waitForSelector('#wv-dlg:not([hidden]) #wv-nick');
  await page.fill('#wv-nick', '<script>');
  await tap(page, '#wv-dlg-ok');
  assert(/12글자까지/.test(await text(page, '#wv-dlg-err')), '이상한 별명은 거절');
  await page.fill('#wv-nick', '눈사람');
  await tap(page, '#wv-dlg-ok');
  await page.waitForSelector('#wv-dlg', { state: 'hidden' });
  assert((await seasonList()).some((e) => e.n === '눈사람') && /내 별명 눈사람/.test(await text(page, '#ss-rank .ss-mine')), '별명 바꾸기');
  // 빠지기
  await tap(page, '#ss-rank [data-ss="leave"]');
  await page.waitForSelector('#ask:not([hidden])');
  await page.locator('#ask-ok').click();
  await page.waitForFunction(() => document.querySelector('#ss-rank [data-ss="join"]'));
  assert((await seasonList()).length === 3 && await page.evaluate(() => JSON.parse(localStorage.getItem('studypromotion.season')).joined === false), '순위에서 빠지면 서버 줄이 지워지고 다시 참여 단추');
  const n2 = calls.length;
  await page.evaluate(() => App.store.update((s) => { s.sessions.push({ id: 'n3', subjectId: 's1', minutes: 30, endedAt: Date.now(), kind: 'stopwatch' }); }));
  await page.clock.runFor(6000);
  assert(calls.length === n2, '빠진 뒤에는 기록을 올리지 않음');

  if (errors.length) throw new Error('페이지 오류: ' + errors.join(' | '));
  console.log('# 겨울방학·겨울 시즌 시험 모두 통과');
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
