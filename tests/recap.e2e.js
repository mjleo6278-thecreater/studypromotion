// 5.1 하루 공부 리캡 (js/recapday.js 장 · js/recap.js 재생기 · js/recapcore.js 계산)
//  1) 다음 날 홈 맨 위 '어제의 리캡' 띠 → 보기 → 어제 리캡, 본 뒤에는 띠 없음
//  2) '오늘 공부 마치기' → 오늘 리캡 5장: 시간·목표·비교 / 과목별 / 하루 흐름 / 해낸 것 / 마무리
//     오른쪽 누르면 다음, 왼쪽은 앞, 단추는 넘기지 않음, 옆으로 밀기, 키보드, 0부터 올라가는 숫자
//  3) 하루 돌아보기 → 플래너 그날 메모, 공부 인증 이미지 단추, 처음부터, 휴대폰 뒤로 = 닫기
//  4) 스톱워치가 돌면 멈추고 마칠지 묻기
//  5) 통계 달력에서 날짜 → '리캡'으로 그날 리캡, 0분인 날은 단추·띠 없음
//  6) 해낸 것이 없는 날은 4장, 움직임 줄이기, 가로 화면, 넓은 화면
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
const NOW = '2026-12-21T22:30:00+09:00'; // 월요일 밤, 겨울 시즌 중
const T = (d, hm) => Date.parse(`2026-12-${d}T${hm}:00+09:00`);

function seed() {
  const S = (id, sub, min, end, extra) => Object.assign({ id, subjectId: sub, minutes: min, endedAt: end }, extra || {});
  return {
    subjects: [{ id: 'ma', name: '수학', color: '#4a7fd4' }, { id: 'en', name: '영어', color: '#3fa774' }, { id: 'sp', name: '스페인어', color: '#d4a43a' }, { id: 'ko', name: '국어', color: '#e86a5c' }],
    sessions: [
      // 오늘(21일): 아침 8:40부터 밤 10:10까지 5시간 12분
      S('a1', 'ma', 25, T(21, '09:05')), S('a2', 'ma', 25, T(21, '09:35')),
      S('a3', 'ma', 80, T(21, '19:20'), { kind: 'stopwatch', sec: 4800 }),
      S('a4', 'en', 90, T(21, '21:00'), { kind: 'stopwatch', sec: 5400 }),
      S('a5', 'sp', 62, T(21, '22:10'), { lock: true, label: '잠금 모드 완료' }),
      S('a6', 'ko', 30, T(21, '15:00'), { manual: true, label: '직접 기록' }),
      // 어제(20일) 3시간 20분, 그 전
      S('b1', 'en', 200, T(20, '20:00'), { kind: 'stopwatch', sec: 12000 }),
      S('c1', 'ma', 150, T(18, '21:00')), S('c2', 'ko', 90, T(16, '21:00')),
    ],
    tasks: [
      { id: 't1', title: '정적분 문제 30개', subjectId: 'ma', due: '2026-12-21', done: true, doneAt: T(21, '19:21'), createdAt: T(20, '10:00') },
      { id: 't2', title: '영어 단어 Day 12', subjectId: 'en', due: '2026-12-21', done: true, doneAt: T(21, '21:01'), createdAt: T(20, '10:00') },
      { id: 't3', title: '영어 듣기 모의고사', subjectId: 'en', due: '2026-12-21', done: false, createdAt: T(20, '10:00') },
      { id: 't4', title: '스페인어 표현 8번 칸', subjectId: 'sp', due: '2026-12-22', done: false, createdAt: T(20, '10:00') },
    ],
    exams: [{ id: 'v1', name: '겨울방학 목표', vac: true, date: '2027-03-01', createdAt: T(20, '09:00') }],
    topics: [
      { id: 'm', examId: 'v1', parentId: null, kind: 'topic', title: '수학', done: false, order: 0, flags: {} },
      { id: 'm1', examId: 'v1', parentId: 'm', kind: 'topic', title: '수열', done: true, doneAt: T(21, '19:20'), pct: 100, order: 0, flags: {} },
      { id: 'm2', examId: 'v1', parentId: 'm', kind: 'topic', title: '미분', done: true, doneAt: T(20, '19:20'), pct: 100, order: 1, flags: {} },
      { id: 'm3', examId: 'v1', parentId: 'm', kind: 'topic', title: '적분', done: false, order: 2, flags: {} },
      { id: 'm4', examId: 'v1', parentId: 'm', kind: 'topic', title: '확률', done: false, order: 3, flags: {} },
    ],
    cards: [],
    reviewLog: [{ cardId: 'c1', grade: 'good', at: T(21, '08:00') }, { cardId: 'c2', grade: 'again', at: T(21, '08:01') }, { cardId: 'c3', grade: 'easy', at: T(21, '08:02') }],
    planner: { '2026-12-21': { goal: '수학 끝내기' } },
    activeExamId: null,
    settings: { dailyGoalMin: 240 },
  };
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const assert = (c, msg) => { if (!c) throw new Error('실패: ' + msg); console.log('ok -', msg); };
  const browser = await chromium.launch();
  const errors = [];
  const newPage = async (data, opts, init) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 }, opts || {}));
    await ctx.addInitScript(([d, more]) => {
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      localStorage.setItem('studypromotion.welcomeClosed', '1');
      localStorage.setItem('studypromotion.ot', JSON.stringify({ s: 'w2027', step: 0, off: true }));
      localStorage.setItem('studypromotion.v1', JSON.stringify(Object.assign({ strokes: [], boardView: {}, events: [], decks: [] }, d)));
      Object.keys(more || {}).forEach((k) => localStorage.setItem(k, more[k]));
    }, [data, init || {}]);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|status of (400|401|403)|jsdelivr|Failed to load resource/.test(m.text()) && errors.push(m.text()));
    await page.clock.install({ time: new Date(NOW) });
    return page;
  };
  const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  const tap = async (page, sel) => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await l.tap(); };
  const text = (page, sel) => page.$eval(sel, (e) => e.textContent.replace(/\s+/g, ' ').trim());
  const idx = (page) => page.evaluate(() => Recap.index());
  const pageText = (page) => page.$eval('.recap-pg:not([hidden])', (e) => e.innerText.replace(/\s+/g, ' ').trim());
  const tapSide = async (page, side) => {
    const box = await page.locator('.recap-frame').boundingBox();
    await page.touchscreen.tap(box.x + (side === 'left' ? box.width * 0.15 : box.width * 0.8), box.y + box.height * 0.42);
    await page.waitForTimeout(850); // 숫자가 다 올라갈 때까지
  };

  /* ===== 1) 다음 날 '어제의 리캡' 띠 ===== */
  let page = await newPage(seed());
  await page.goto(base + '#home');
  await page.waitForFunction(() => window.RecapDay && window.Recap);
  await page.waitForTimeout(300);
  assert(await page.isVisible('#h-recap-ban') && /12월 20일 \(일\) · 3시간 20분/.test(await text(page, '#h-recap-ban')), "어제 공부하고 리캡을 안 봤으면 홈 맨 위에 '어제의 리캡' 띠: " + await text(page, '#h-recap-ban'));
  const banTop = await page.$eval('#h-recap-ban', (e) => e.getBoundingClientRect().top), sumTop = await page.$eval('[data-home="home-sum"]', (e) => e.getBoundingClientRect().top);
  assert(banTop < sumTop, "띠는 '오늘 공부' 칸보다 위");
  assert(await page.isVisible('#h-recap') && await text(page, '#h-recap') === '오늘 공부 마치기', "'오늘 공부' 칸에 '오늘 공부 마치기' 단추");
  await shot(page, '01-home');
  await tap(page, '#h-recap-ban [data-rd-ban="open"]');
  await page.waitForSelector('#recap-dlg.recap.in');
  assert(/어제의 리캡 · 12월 20일 \(일\)/.test(await text(page, '.recap-title')), '어제 리캡 머리줄: ' + await text(page, '.recap-title'));
  await page.waitForTimeout(900);
  assert(/어제 공부한 시간/.test(await pageText(page)) && /3시간 20분/.test(await pageText(page)), '어제 리캡 첫 장: 어제 공부한 시간 3시간 20분');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#recap-dlg', { state: 'detached' });
  assert(!(await page.isVisible('#h-recap-ban')), '본 뒤에는 띠가 없음');
  assert(await page.evaluate(() => localStorage.getItem('studypromotion.recapSeen')) === '2026-12-20', '본 날짜 저장 (recapSeen)');

  /* ===== 2) 오늘 공부 마치기 → 5장 ===== */
  await tap(page, '#h-recap');
  await page.waitForSelector('#recap-dlg.recap.in');
  assert(/오늘의 리캡 · 12월 21일 \(월\)/.test(await text(page, '.recap-title')), '오늘 리캡 머리줄');
  assert(await page.$$eval('.recap-bars i', (l) => l.length) === 5 && await page.$$eval('.recap-bars i.on', (l) => l.length) === 1, '진행 막대 5개, 첫 장');
  await page.waitForTimeout(120);
  const mid = await page.$$eval('.recap-pg:not([hidden]) .rc-big b', (l) => l.map((b) => b.textContent).join(':'));
  await page.waitForTimeout(900);
  const fin = await page.$$eval('.recap-pg:not([hidden]) .rc-big b', (l) => l.map((b) => b.textContent).join(':'));
  assert(fin === '5:12' && mid !== fin, `숫자가 0부터 올라가 5시간 12분에서 멈춤 (${mid} → ${fin})`);
  let t = await pageText(page);
  assert(/오늘 공부한 시간/.test(t) && /오늘 목표 4시간 · 130%|목표 4시간 · 130%/.test(t) && /어제보다 \+1시간 52분/.test(t), '첫 장: 목표 대비·어제보다: ' + t);
  assert(/지난 7일 평균 1시간 3분보다 4시간 9분 더 했어요/.test(t) && /최근 7일 중에 가장 많이 공부한 날/.test(t), '지난 7일 평균과 비교, 7일 중 최고: ' + t);
  assert(await page.$('.recap-pg:not([hidden]) .rd-track .pt-piece.queen') && /퀸으로 승급/.test(t), '목표를 채워 진행 칸의 폰이 퀸');
  await shot(page, '02-p1-time');

  await tapSide(page, 'right');
  assert(await idx(page) === 1, '오른쪽을 누르면 다음 장');
  t = await pageText(page);
  assert(/수학을 가장 많이 했어요/.test(t) && /수학 2시간 10분 · 42%/.test(t) && /영어 1시간 30분 · 29%/.test(t) && /스페인어 1시간 2분 · 20%/.test(t) && /국어 30분 · 10%/.test(t), '둘째 장: 과목별 많은 순: ' + t);
  assert(/과목 4개를 공부했어요/.test(t) && /최근 7일 동안 수학은 모두 4시간 40분/.test(t), '과목 수와 최근 7일 수학 합계');
  await page.waitForTimeout(700);
  await shot(page, '03-p2-subjects');

  await tapSide(page, 'right');
  t = await pageText(page);
  assert(/아침 8시 40분에 시작해 밤 10시 10분에 마쳤어요/.test(t), '셋째 장: 첫·마지막 공부 시각: ' + t);
  assert(await page.$$eval('.recap-pg:not([hidden]) .rd-strip i', (l) => l.length) === 5, '띠에 시각 있는 기록 5조각 (직접 기록은 빠짐)');
  assert(/시각 없는 기록 30분/.test(t) && /가장 길게 이어서 1시간 30분 영어 · 스톱워치/.test(t) && /집중 타이머 2번/.test(t) && /가장 많이 한 때 저녁 18시~22시/.test(t) && /폰 잠금 1시간 2분/.test(t), '하루 흐름 칸들: ' + t);
  await shot(page, '04-p3-flow');

  await tapSide(page, 'left');
  assert(await idx(page) === 1, '왼쪽을 누르면 앞 장');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(850);
  assert(await idx(page) === 3, '키보드 → 로 넘기기');
  t = await pageText(page);
  assert(/할 일 3개 중 2개를 끝냈어요/.test(t) && /정적분 문제 30개/.test(t) && await page.$$eval('.recap-pg:not([hidden]) .rd-list li.done', (l) => l.length) === 2, '넷째 장: 할 일 3개 중 2개: ' + t);
  assert(/겨울방학 목표 범위 체크 1개/.test(t) && /진행률 25% → 50%/.test(t), '범위 체크와 진행률 전후: ' + t);
  assert(/플래시카드 복습 3번/.test(t) && /알았어요 2번 · 다시 1번 \(67%\)/.test(t), '복습 수와 알았어요 비율');
  await shot(page, '05-p4-done');

  // 옆으로 밀어 다음 장
  const fb = await page.locator('.recap-frame').boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const y = fb.y + fb.height * 0.4;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: fb.x + fb.width * 0.8, y }] });
  for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: fb.x + fb.width * (0.8 - i * 0.1), y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(850);
  assert(await idx(page) === 4, '왼쪽으로 밀면 다음 장 (마지막)');
  t = await pageText(page);
  assert(/연속 학습일 2일째/.test(t) && /겨울 시즌 · /.test(t), '마지막 장: 연속 학습일·겨울 시즌 등급: ' + t);
  assert(/오늘의 한마디 목표를 1시간 12분 넘긴 날이에요\. 내일 할 일 1개가 기다리고 있어요\./.test(t), '오늘의 한마디 (정해진 문장): ' + t);
  assert(!(await page.isVisible('.recap-tap')), "마지막 장에는 '눌러서 다음' 없음");
  await tapSide(page, 'right');
  assert(await idx(page) === 4, '마지막 장에서 더 누르면 그대로');

  /* ===== 3) 하루 돌아보기 · 단추 · 뒤로 ===== */
  await tap(page, '#rd-memo');
  assert(await idx(page) === 4, '입력칸을 눌러도 넘기지 않음');
  await page.keyboard.type('저녁 집중 좋았음');
  await page.keyboard.press('ArrowLeft');
  assert(await idx(page) === 4, '적는 중에는 ← 키로 넘기지 않음');
  await page.waitForTimeout(900);
  let memo = await page.evaluate(() => (App.store.get().planner['2026-12-21'] || {}).memo);
  assert(memo === '저녁 집중 좋았음', '하루 돌아보기 → 플래너 오늘 칸 메모: ' + memo);
  assert(await page.evaluate(() => App.store.get().planner['2026-12-21'].goal) === '수학 끝내기', '그날 목표는 그대로');
  await page.$eval('#rd-memo', (e) => e.blur());
  await shot(page, '06-p5-end');
  await tap(page, '.recap-pg:not([hidden]) [data-recap="restart"]');
  assert(await idx(page) === 0, "'처음부터 다시 보기' → 첫 장");
  await page.evaluate(() => Recap.go(4));
  await tap(page, '.recap-pg:not([hidden]) [data-rd="share"]');
  await page.waitForSelector('#share-dlg:not([hidden])');
  await page.waitForSelector('#recap-dlg', { state: 'detached' });
  assert(!(await page.evaluate(() => Recap.isOpen())), "'공부 인증 이미지 만들기' → 리캡을 닫고 인증 이미지 창");
  await page.waitForSelector('#share-img:not([hidden])', { timeout: 8000 });
  await tap(page, '#share-close');
  assert(await text(page, '#h-recap') === '오늘 리캡 다시 보기', "본 뒤에는 '오늘 리캡 다시 보기'");
  await tap(page, '#h-recap');
  await page.waitForSelector('#recap-dlg.recap.in');
  await page.evaluate(() => Recap.go(4));
  assert(await page.$eval('#rd-memo', (e) => e.value) === '저녁 집중 좋았음', '다시 열면 적어 둔 메모가 그대로');
  await page.goBack();
  await page.waitForSelector('#recap-dlg', { state: 'detached' });
  assert(await page.evaluate(() => App.view) === 'home', '휴대폰 뒤로 = 리캡만 닫힘 (홈 그대로)');

  /* ===== 4) 스톱워치가 돌 때 ===== */
  await page.evaluate(() => Stopwatch.start('ma'));
  await page.clock.runFor(5 * 60000);
  await tap(page, '#h-recap');
  await page.waitForSelector('#ask:not([hidden])');
  assert(/스톱워치가 돌고 있어요/.test(await text(page, '#ask-msg')), '스톱워치가 돌면 멈추고 마칠지 물음');
  await tap(page, '#ask-ok');
  await page.waitForSelector('#recap-dlg.recap.in');
  assert(!(await page.evaluate(() => Stopwatch.running())), '멈추고 리캡 보기 → 스톱워치 멈춤');
  await page.waitForTimeout(900);
  assert(/5시간 17분/.test(await pageText(page)), '방금 잰 5분까지 넣은 리캡: ' + await pageText(page));
  await page.keyboard.press('Escape');
  await page.waitForSelector('#recap-dlg', { state: 'detached' });

  /* ===== 5) 통계 달력 · 0분인 날 ===== */
  await page.evaluate(() => App.go('stats'));
  await page.waitForTimeout(200);
  await tap(page, '[data-cal="2026-12-18"]');
  assert(await page.$('#cal-detail [data-recap-day="2026-12-18"]'), "통계 달력 날짜 → '리캡' 단추");
  await tap(page, '#cal-detail [data-recap-day="2026-12-18"]');
  await page.waitForSelector('#recap-dlg.recap.in');
  assert(/12월 18일 \(금\)의 리캡/.test(await text(page, '.recap-title')) && await page.$$eval('.recap-bars i', (l) => l.length) === 4, '지난날 리캡: 해낸 것이 없으면 4장');
  await page.waitForTimeout(900);
  assert(/12월 18일에 공부한 시간/.test(await pageText(page)) && /전날보다/.test(await pageText(page)) === false, '지난날은 그 날짜로 부름 (17일은 기록 없음 → 전날 비교 없음)');
  await page.evaluate(() => Recap.go(3));
  await page.waitForTimeout(850);
  assert(/이날의 한마디/.test(await pageText(page)) && !/내일 할 일/.test(await pageText(page)), "지난날 한마디는 '이날', 내일 할 일 말 없음: " + await pageText(page));
  await shot(page, '07-past-end');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#recap-dlg', { state: 'detached' });
  await tap(page, '[data-cal="2026-12-17"]');
  assert(!(await page.$('#cal-detail [data-recap-day]')), '기록 없는 날은 리캡 단추 없음');
  assert(await page.evaluate(() => RecapDay.open('2026-12-17')) === false && /공부 기록이 없어요/.test(await text(page, '#toast')), '0분인 날은 리캡을 띄우지 않음');
  await page.context().close();

  // 오늘 0분 + 어제 0분: 단추·띠 없음
  const empty = seed();
  empty.sessions = empty.sessions.filter((s) => s.endedAt < T(19, '00:00'));
  page = await newPage(empty);
  await page.goto(base + '#home');
  await page.waitForFunction(() => window.RecapDay);
  await page.waitForTimeout(200);
  assert(!(await page.isVisible('#h-recap')) && !(await page.isVisible('#h-recap-ban')), '오늘·어제 기록이 없으면 단추도 띠도 없음');
  await page.evaluate(() => Stopwatch.start('ma'));
  await page.waitForTimeout(100);
  assert(await page.isVisible('#h-recap'), '스톱워치를 켜면 0분이어도 단추가 보임');
  await page.context().close();

  /* ===== 6) 움직임 줄이기 · 가로 · 넓은 화면 ===== */
  page = await newPage(seed(), { reducedMotion: 'reduce' }, { 'studypromotion.recapSeen': '2026-12-21' });
  await page.goto(base + '#home');
  await page.waitForFunction(() => window.RecapDay);
  assert(!(await page.isVisible('#h-recap-ban')), '이미 본 날(오늘까지 봄)이면 띠 없음');
  await tap(page, '#h-recap');
  await page.waitForSelector('#recap-dlg');
  assert(await page.$$eval('.recap-pg:not([hidden]) .rc-big b', (l) => l.map((b) => b.textContent).join(':')) === '5:12', '움직임 줄이기: 숫자가 바로 최종 값');
  await page.context().close();

  for (const [w, h, name] of [[800, 380, '08-landscape'], [1280, 800, '09-wide']]) {
    page = await newPage(seed(), { viewport: { width: w, height: h }, isMobile: w < 900, hasTouch: true });
    await page.goto(base + '#home');
    await page.waitForFunction(() => window.RecapDay);
    await page.evaluate(() => RecapDay.open('2026-12-21'));
    await page.waitForSelector('#recap-dlg.recap.in');
    await page.waitForTimeout(900);
    const fr = await page.locator('.recap-frame').boundingBox();
    assert(fr.width <= w && fr.height <= h, `${w}×${h}: 리캡이 화면 안 (${Math.round(fr.width)}×${Math.round(fr.height)})`);
    await shot(page, name + '-p1');
    await page.evaluate(() => Recap.go(4));
    const btn = await page.locator('.recap-pg:not([hidden]) [data-recap="close"]');
    await btn.scrollIntoViewIfNeeded();
    const bb = await btn.boundingBox();
    assert(bb && bb.y + bb.height <= h + 1, `${w}×${h}: 마지막 장 닫기 단추까지 스크롤로 닿음`);
    await shot(page, name + '-p5');
    await btn.click();
    await page.waitForSelector('#recap-dlg', { state: 'detached' });
    await page.context().close();
  }

  assert(errors.length === 0, '페이지 오류 없음 ' + errors.join(' | '));
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
