// 5.5 방학 하루 일과표 (js/routinecore.js, js/routine.js)
//  ① 방학 날짜 없이도 만들 수 있고 안내가 나옴 ② 하루 채우기 → 일과표 ③ 요일 단추로 묶기·떼기·되돌리기 ④ 한꺼번에 나누기
//  ⑤ 칸 고치기·겹침·지우기·빈 시간에 넣기 ⑥ 등교일 ⑦ 두 가지 보기 ⑧ 홈·타임테이블·공부 시작하기 ⑨ 방학 전·뒤 ⑩ 기능 끄기·과목 지우기 ⑪ 화면 크기
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/json' };
const server = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
let n = 0;
const errors = [];
const assert = (c, m) => { if (!c) throw new Error('실패: ' + m); console.log('✓ ' + ++n + ' ' + m); };
const T = (h, m) => Date.parse(`2027-01-05T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+09:00`); // 화요일
const VAC = { start: '2027-01-01', end: '2027-03-01', school: ['2027-01-18', '2027-01-19'], goal: 480, morning: 540 };
const seed = (vac) => ({
  subjects: [{ id: 'm', name: '수학', color: '#3d96e0' }, { id: 'e', name: '영어', color: '#45a865' }],
  sessions: [{ id: 'a', kind: 'stopwatch', subjectId: 'm', minutes: 85, endedAt: T(9, 58) }],
  tasks: [], topics: [], cards: [], reviewLog: [], strokes: [], boardView: {}, events: [], decks: [], exams: [],
  settings: Object.assign({ dailyGoalMin: 240, focusMin: 25, breakMin: 5 }, vac ? { vac } : {}),
});
(async () => {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch();
  async function open(o) {
    const ctx = await browser.newContext({ viewport: o.vp || { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
    await ctx.addInitScript((d) => {
      localStorage.setItem('studypromotion.welcomeClosed', '1');
      localStorage.setItem('studypromotion.ot', JSON.stringify({ s: 'w2027', step: 0, off: true }));
      localStorage.setItem('studypromotion.storySeen', 'winter-2,winter-new,shower-1');
      if (!localStorage.getItem('studypromotion.v1')) localStorage.setItem('studypromotion.v1', JSON.stringify(d));
    }, o.data || seed(VAC));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: new Date(o.at || T(14, 20)) });
    await page.goto(`http://localhost:${server.address().port}/${o.hash || '#routine'}`);
    await page.waitForFunction(() => window.Routine && window.Season);
    await page.clock.runFor(1500);
    return page;
  }
  const R = (page) => page.evaluate(() => RoutineCore.read(App.store.get().settings));
  const tabs = (page) => page.$$eval('.rt-tablist .chip', (l) => l.map((x) => (x.classList.contains('active') ? '*' : '') + x.firstChild.textContent));
  const rows = (page) => page.$$eval('.rt-list .rt-main', (l) => l.map((x) => x.querySelector('.rt-t').textContent + ' ' + x.querySelector('b').textContent));
  const settle = (page) => page.clock.runFor(400);
  const undo = async (page) => { await page.click('.toast button, #toast button'); await settle(page); };
  const edit = async (page, name, i) => { await page.locator('.rt-list .rt-main', { hasText: name }).nth(i || 0).click(); };
  const time = async (page, a, b) => { const f = (v) => v.split(':'); await page.fill('#rt-sh', f(a)[0]); await page.fill('#rt-sm', f(a)[1]); await page.fill('#rt-eh', f(b)[0]); await page.fill('#rt-em', f(b)[1]); };

  /* ① ② */
  let page = await open({ data: seed(null) });
  assert(await page.isVisible('.rt-note [data-wv=vac]') && await page.isVisible('[data-rt=new]') && await page.isHidden('#rt-view'), '방학 날짜가 없으면 날짜 넣기 안내, 일과표가 없으면 만들기 단추');
  await page.context().close();

  page = await open({});
  assert(await page.isHidden('.rt-note'), '방학 중에는 안내 띠 없음');
  await page.click('[data-rt=new]');
  assert(/8시간/.test(await page.textContent('#rt-prev')) && await page.$$eval('#rt-subs .active', (l) => l.length) === 2, '방학 하루 목표 8시간과 과목이 미리 골라져 있음');
  await page.selectOption('[data-rt-f=wake]', '420');
  assert(await page.$eval('[data-rt-f=meal0]', (x) => x.value) === '420', '일어나는 시각을 바꾸면 그때 먹던 아침도 따라감');
  await page.selectOption('[data-rt-f=study]', '900');
  assert(/까지 들어가요/.test(await page.textContent('#rt-prev')), '다 못 넣는 공부 시간이면 들어가는 만큼을 알려 줌');
  await page.selectOption('[data-rt-f=study]', '480');
  await page.click('#rt-fill [type=submit]');
  await settle(page);
  assert((await tabs(page)).join() === '*평일,주말,등교일' && /공부 8시간/.test(await page.textContent('.rt-sum')) && /목표 8시간을 채워요/.test(await page.textContent('.rt-sum')), '평일·주말·등교일 탭, 오늘(화) 평일이 열림: ' + (await tabs(page)).join());
  let l = await rows(page);
  assert(l[0] === '7:00 ~ 8:00 아침' && l[1] === '8:00 ~ 9:30 수학' && l[l.length - 1] === '23:30 ~ 7:00 잠', '일어난 뒤부터 차례로: ' + l.slice(0, 3).join(' / '));

  /* ③ 요일 */
  await page.click('.rt-days [data-rt-day="3"]');
  await settle(page);
  assert(/수요일은 어떤 일과를/.test(await page.textContent('.ui-sheet')), '켜진 요일을 누르면 어떤 일과를 쓸지 물음');
  assert(!(await page.$eval('#toast', (x) => x.classList.contains('show'))), '창을 열면 되돌리기 알림이 내려가서 고를 것을 가리지 않음');
  await page.click('.ui-back [data-ch="0"]');
  await settle(page);
  assert((await tabs(page)).join() === '월·화·목·금,*수요일,주말,등교일', '수요일만 따로: ' + (await tabs(page)).join());
  await page.click('.rt-days [data-rt-day="5"]');
  await settle(page);
  assert((await tabs(page)).join() === '월·화·목,*수·금,주말,등교일', '꺼진 요일을 누르면 바로 같은 일과: ' + (await tabs(page)).join());
  await undo(page);
  assert((await tabs(page)).includes('월·화·목·금'), '되돌리기');
  await page.click('.rt-tablist .chip:first-child');
  await page.click('.rt-days [data-rt-day="3"]');
  await settle(page);
  assert((await tabs(page)).join() === '*평일,주말,등교일', '마지막 요일이 옮겨 가면 그 일과표는 없어짐');
  /* ④ */
  await page.click('[data-rt=split]');
  await settle(page);
  await page.click('.ui-back [data-ch="2"]');
  await settle(page);
  assert((await tabs(page)).join() === '월·수·금,*화·목,주말,등교일', '월·수·금 / 화·목 / 주말, 오늘 것이 열림: ' + (await tabs(page)).join());

  /* ⑤ 칸 */
  await edit(page, '수학');
  assert(await page.inputValue('#rt-sh') === '8' && await page.isVisible('#rt-del') && /화·목 모두/.test(await page.textContent('#rt-dlg')), '칸을 누르면 고치기 창, 어느 요일이 바뀌는지');
  await page.click('[data-rt-len="120"]');
  assert(/겹치는 칸\(쉬기\)/.test(await page.textContent('#rt-info')) && await page.inputValue('#rt-eh') === '10', '길이 단추, 겹치는 칸 알림: ' + await page.textContent('#rt-info'));
  await page.fill('#rt-name', '인강');
  await page.click('#rt-ok');
  await settle(page);
  l = await rows(page);
  assert(l[1] === '8:00 ~ 10:00 수학 · 인강' && !l.includes('9:30 ~ 10:00 쉬기'), '덮인 쉬기는 없어짐: ' + l.slice(0, 4).join(' / '));
  assert((await R(page)).sets.find((x) => x.days.includes(1)).blocks.some((b) => b.s === 480 && b.e === 570), '다른 요일 일과표는 그대로');
  await edit(page, '점심');
  await page.click('#rt-del');
  await settle(page);
  assert((await rows(page)).some((x) => /빈 시간/.test(x)) && await page.$$eval('.rt-svg .rt-gap', (x) => x.length) === 1, '지우면 빈 시간');
  await edit(page, '빈 시간');
  await page.click('[data-rt-k=life]');
  await page.click('#rt-ok');
  assert(await page.isVisible('#rt-dlg'), '생활 칸은 이름이 있어야 함');
  await page.click('[data-rt-life="운동"]');
  await page.click('#rt-ok');
  await settle(page);
  assert((await rows(page)).includes('12:30 ~ 13:30 운동'), '빈 시간에 넣기');
  await page.click('[data-rt=add]');
  await time(page, '12:00', '12:00');
  assert(/다르게/.test(await page.textContent('#rt-info')), '시작과 끝이 같으면 알림');
  await page.click('#rt-dlg-cancel');
  await page.click('.rt-svg [data-rt-block]', { position: { x: 30, y: 30 }, force: true }).catch(() => {});
  if (await page.$('#rt-dlg')) await page.click('#rt-dlg-cancel');
  await page.evaluate(() => document.querySelector('.rt-svg path[data-rt-block]').dispatchEvent(new MouseEvent('click', { bubbles: true })));
  assert(await page.isVisible('#rt-dlg'), '동그란 그림의 칸을 눌러도 고치기 창');
  await page.evaluate(() => history.back());
  await page.waitForFunction(() => !document.querySelector('#rt-dlg'));
  assert(await page.evaluate(() => App.view) === 'routine', '휴대폰 뒤로 단추는 창만 닫음');

  /* ⑥ 등교일 */
  await page.click('[data-rt-set=school]');
  assert(/1\/18 · 1\/19/.test(await page.textContent('.rt-empty')), '등교일 일과표가 없으면 안내');
  await page.click('[data-rt=school-copy]');
  await settle(page);
  assert((await tabs(page)).includes('*등교일') && await page.$('.rt-days') === null && (await R(page)).school.blocks.length > 5, '복사해서 만들기');

  /* ⑥-2 하루 채우기에서 5분·10분 단위 직접 입력 (5.5.1) */
  const before = await page.evaluate(() => App.store.get().settings.routine);
  await page.click('[data-rt=more]');
  await settle(page);
  await page.locator('.ui-back .ch-opt', { hasText: '채우기' }).first().click();
  await page.waitForSelector('#rt-fill');
  const val = (k) => page.$eval(`[data-rt-f=${k}]`, (x) => x.value + ' ' + x.selectedOptions[0].textContent);
  const type = async (k, h, m, ok) => { await page.locator(`[data-rt-f=${k}] + .sel-btn`).click(); await settle(page); await page.click('.ui-back .ui-opt.type'); await page.waitForSelector('#rt-type'); await page.fill('#rt-type-hour', h); await page.fill('#rt-type-min', m); if (ok !== false) await page.click('#rt-type-ok'); await settle(page); };
  const w0 = await val('wake');
  await type('wake', '7', '10', false);
  assert(/오전 7시 10분/.test(await page.textContent('#rt-type-info')) && await val('wake') === w0, '적는 동안 오전·오후로 보여 주고 아직 바뀌지 않음');
  await page.click('#rt-type-cancel');
  assert(await page.isVisible('#rt-fill') && await val('wake') === w0, '취소하면 작은 창만 닫히고 그대로');
  await type('wake', '7', '10');
  assert(await val('wake') === '430 7:10' && await val('meal0') === '430 7:10', '10분 단위 일어나는 시각, 아침도 같이: ' + await val('meal0'));
  await type('sleep', '0', '25');
  assert(await val('sleep') === '25 밤 0:25', '5분 단위 자는 시각: ' + await val('sleep'));
  assert(await page.$eval('[data-rt-f=sleep]', (x) => { const i = x.selectedIndex; return x.options[i - 1].value + ',' + x.options[i + 1].value; }) === '0,30', '목록에서 제자리에 끼워짐');
  await type('sleep', '7', '10', false);
  await page.click('#rt-type-ok');
  assert(await page.isVisible('#rt-type') && /다르게/.test(await page.textContent('#rt-type-info')), '일어나는 시각과 같으면 막음');
  await page.fill('#rt-type-hour', '25');
  await page.click('#rt-type-ok');
  assert(await page.isVisible('#rt-type'), '없는 시각은 막음');
  await page.keyboard.press('Escape');
  assert(!(await page.$('#rt-type')) && await page.isVisible('#rt-fill'), 'Esc는 작은 창만 닫음');
  await type('meal1', '12', '35');
  await type('study', '7', '40');
  await type('chunk', '', '50');
  assert(await val('chunk') === '50 50분' && /7시간 40분/.test(await page.textContent('#rt-prev')), '공부 시간도 직접 입력: ' + await page.textContent('#rt-prev'));
  await page.locator('[data-rt-f=meal2] + .sel-btn').click();
  await settle(page);
  await page.click('.ui-back .ui-opt >> text=안 넣기');
  await settle(page);
  assert(await val('meal2') === ' 안 넣기', '안 넣기는 그대로');
  await page.click('#rt-fill [type=submit]');
  await settle(page);
  l = await rows(page);
  assert(l.includes('7:10 ~ 8:10 아침') && l.includes('12:35 ~ 13:35 점심') && l.includes('0:25 ~ 7:10 잠') && !l.some((x) => /저녁/.test(x)), '적은 시각대로 채움: ' + l.join(' / '));
  await page.click('[data-rt=more]');
  await settle(page);
  await page.locator('.ui-back .ch-opt', { hasText: '채우기' }).first().click();
  assert(await val('wake') === '430 7:10' && await val('sleep') === '25 밤 0:25' && await val('chunk') === '50 50분', '다시 열어도 적은 값이 남음');
  await page.click('#rt-fill-cancel');
  await page.evaluate((r) => App.store.update((x) => { x.settings.routine = r; }), before); // 다음 시험을 위해 처음 일과표로

  /* ⑦ 보기 */
  await page.click('.rt-tablist .chip:nth-child(2)');
  await page.click('[data-rt-view=col]');
  const boxes = await page.$$eval('.rt-col .rt-bk', (x) => x.map((b) => { const r = b.getBoundingClientRect(); return [r.top, r.bottom]; }).sort((a, b) => a[0] - b[0]));
  assert(boxes.length > 8 && boxes.every((b, i) => !i || b[0] >= boxes[i - 1][1] - 0.5) && /잠/.test(await page.textContent('.rt-night')) && await page.$('.rt-nowline') && await page.$('.rt-act'), '세로 시간표: 칸이 겹치지 않고 지금 줄과 실제 공부');
  await page.click('.rt-col .rt-bk >> nth=1');
  assert(await page.isVisible('#rt-dlg'), '세로 칸을 눌러 고치기');
  await page.click('#rt-dlg-cancel');
  await page.reload();
  await page.waitForFunction(() => window.Routine && document.querySelector('.rt-col'));
  assert(true, '고른 보기를 기억');
  await page.click('[data-rt-view=dial]');
  assert(await page.isVisible('.rt-dial .rt-hand') && /지금/.test(await page.textContent('.rt-center')), '동그란 계획표의 지금 표시');

  /* ⑧ 홈·타임테이블·시작 */
  await page.evaluate(() => App.go('home'));
  let h = await page.textContent('#rt-home');
  assert(/지금/.test(h) && /다음/.test(h) && /\d\/\d 지킴/.test(h), '홈 겨울방학 칸: ' + h);
  assert(/일정|시작/.test(await page.textContent('#h-plan')) && !/일정 추가/.test(await page.textContent('#h-plan')), '홈 타임테이블 칸에도 지금·다음 일과');
  await page.evaluate(() => App.go('timetable'));
  assert(await page.$$eval('#ttv-plans .ev-row', (x) => x.length) === (await R(page)).sets.find((x) => x.days.includes(2)).blocks.filter((b) => b.k === 'study').length && /방학 일과표/.test(await page.textContent('#ttv-plans')), '타임테이블에 오늘 공부 칸');
  assert((await page.evaluate(() => App.store.get().events.length)) === 0, '저장된 일정은 늘지 않음');
  await page.click('#ttv-plans .ev-row [data-ev-edit]');
  assert(await page.evaluate(() => App.view) === 'routine' && await page.isVisible('#rt-dlg'), '타임테이블의 일과를 누르면 일과표에서 고침');
  await page.click('#rt-dlg-cancel');
  await page.evaluate(() => { App.store.update((s) => { const x = s.settings.routine.sets.find((k) => k.days.includes(2)); x.blocks = RoutineCore.put(x.blocks, { id: 'now', s: 855, e: 905, k: 'study', sid: 'e', t: '' }); }); });
  assert(/시작/.test(await page.textContent('.rt-row.now')), '지금 칸에 시작 단추');
  await page.click('.rt-row.now [data-ev-start]');
  await page.waitForFunction(() => Stopwatch.running());
  assert(await page.evaluate(() => Stopwatch.live().subjectId) === 'e', '시작하면 그 과목으로 스톱워치');
  await page.evaluate(() => App.go('routine'));
  assert(/하는 중/.test(await page.textContent('.rt-row.now')), '하는 중 표시');
  await page.clock.runFor(55 * 60000);
  await page.evaluate(() => Stopwatch.stop());
  await settle(page);
  assert(await page.evaluate(() => { const k = RoutineCore.kept(App.store.get().settings, App.todayKey(), App.store.get().sessions, App.now(), null); return k.done; }) >= 1 && /지켰어요/.test(await page.textContent('.rt-list')), '공부한 칸은 지켰어요');
  const keep = JSON.parse(await page.evaluate(() => localStorage.getItem('studypromotion.v1')));
  await page.context().close();

  /* 공부 시작하기에 지금 일과가 먼저 */
  page = await open({ data: keep, hash: '#home' });
  await page.click('#h-start');
  await settle(page);
  assert(/지금 일정/.test(await page.textContent('.ui-sheet')) && /14:15 ~ 15:05/.test(await page.textContent('.ui-sheet')), '공부 시작하기에 지금 일과가 맨 위');
  await page.context().close();

  /* ⑨ 방학 앞뒤 */
  page = await open({ data: keep, at: Date.parse('2026-12-28T15:00:00+09:00') });
  assert(/1월 1일/.test(await page.textContent('.rt-note')) && await page.$('.rt-hand') === null, '방학 전: 언제부터 나오는지 안내, 지금 표시 없음');
  await page.evaluate(() => App.go('home'));
  assert(/1월 1일부터/.test(await page.textContent('#rt-home')), '방학 전 홈');
  await page.evaluate(() => App.go('timetable'));
  assert(await page.$$eval('#ttv-plans .ev-row', (x) => x.length) === 0, '방학 전 타임테이블에는 없음');
  await page.context().close();

  /* ⑩ 끄기, 과목 지우기 */
  page = await open({ data: keep });
  await page.evaluate(() => { Features.set('routine', false); App.go('timetable'); });
  assert(await page.$$eval('#ttv-plans .ev-row', (x) => x.length) === 0, '기능을 끄면 타임테이블에서 빠짐');
  await page.evaluate(() => { Features.set('routine', true); App.go('plan'); });
  await page.evaluate(() => document.querySelector('[data-del-subject="m"]').click());
  await page.click('#ask-ok');
  await settle(page);
  assert(await page.evaluate(() => App.store.get().settings.routine.sets.every((x) => x.blocks.every((b) => b.sid !== 'm')) && App.store.get().settings.routine.sets[0].blocks.some((b) => b.t === '수학')), '과목을 지워도 칸은 이름으로 남음');
  await page.evaluate(() => App.go('routine'));
  await page.click('[data-rt=more]');
  await settle(page);
  await page.locator('.ui-back .ch-opt', { hasText: '전부 지우기' }).click();
  await settle(page);
  assert(await page.isVisible('[data-rt=new]') && await R(page) === null, '전부 지우기');
  await undo(page);
  assert((await R(page)).sets.length === 3, '전부 지운 것도 되돌리기');
  await page.context().close();

  /* ⑪ 화면 크기 */
  for (const vp of [{ width: 320, height: 640 }, { width: 844, height: 390 }, { width: 820, height: 1180 }]) {
    page = await open({ data: keep, vp });
    for (const v of ['dial', 'col']) { await page.click(`[data-rt-view=${v}]`); assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${vp.width}×${vp.height} ${v}: 옆으로 넘치지 않음`); }
    await page.click('[data-rt=add]');
    await page.locator('#rt-ok').scrollIntoViewIfNeeded();
    assert(await page.evaluate(() => { const r = document.querySelector('#rt-ok').getBoundingClientRect(); return r.bottom <= innerHeight && r.right <= innerWidth && r.left >= 0; }), `${vp.width}×${vp.height}: 창의 저장 단추까지 닿음`);
    await page.context().close();
  }
  assert(errors.length === 0, '페이지 오류 없음 ' + errors.join(' | '));
  console.log(`\n방학 하루 일과표 ${n}개 통과`);
  await browser.close();
  server.close();
})().catch((e) => { console.error(e, errors); process.exit(1); });
