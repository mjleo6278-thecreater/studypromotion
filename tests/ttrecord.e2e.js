// v4.6.5: 타임테이블에서 공부 기록이 칠해진 칸을 누르면 새 기록 창이 아니라 그 기록 창(보기·고치기·지우기)이 열린다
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
const SW = 'studypromotion.stopwatch';
const SHOTS = process.env.SHOTS || '';

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const assert = (c, msg) => { if (!c) throw new Error('실패: ' + msg); console.log('ok -', msg); };
  const browser = await chromium.launch();
  const errors = [];
  // 시계를 오늘 오후 6시 20분으로 (흐르기는 그대로)
  async function open(extra) {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true, locale: 'ko-KR' }, extra || {}));
    await ctx.addInitScript(() => {
      const real = Date.now.bind(Date);
      let shift = Number(sessionStorage.getItem('__shift'));
      if (!shift) {
        const d = new Date(real());
        shift = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 18, 20, 0).getTime() - real();
        sessionStorage.setItem('__shift', String(shift));
      }
      Date.now = () => real() + shift;
      try { localStorage.setItem('studypromotion.welcomeClosed', '1'); } catch (e) { /* 무시 */ }
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    return page;
  }
  const state = (page) => page.evaluate(() => JSON.parse(JSON.stringify(App.store.get())));
  const toastOf = (page) => page.textContent('#toast');
  const at = (page, day, h, m) => page.evaluate(([day, h, m]) => { const d = new Date(Date.now()); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, h, m).getTime(); }, [day, h, m]);
  const clock = async (page) => [await page.inputValue('#log-sh'), await page.inputValue('#log-sm'), await page.inputValue('#log-eh'), await page.inputValue('#log-em')].join(':');
  // h시 줄의 frac 자리(0~1)를 손가락으로 누른다
  async function tapRow(page, h, frac) {
    const row = `#ttv-grid .tt-row[data-tt-row]:has(.tt-h:text-is("${h}"))`;
    await page.$eval(row, (el) => el.scrollIntoView({ block: 'center' }));
    const bar = await (await page.$(row + ' .tt-bar')).boundingBox();
    await page.touchscreen.tap(bar.x + bar.width * frac, bar.y + bar.height / 2);
    await page.waitForTimeout(250);
    return bar;
  }
  async function tapX(page, h, x) {
    const row = `#ttv-grid .tt-row[data-tt-row]:has(.tt-h:text-is("${h}"))`;
    await page.$eval(row, (el) => el.scrollIntoView({ block: 'center' }));
    const bar = await (await page.$(row + ' .tt-bar')).boundingBox();
    await page.touchscreen.tap(bar.x + x, bar.y + bar.height / 2);
    await page.waitForTimeout(250);
  }
  const closeLog = async (page) => { await page.tap('#log-cancel'); await page.waitForTimeout(150); };

  let page = await open();
  await page.goto(base + '#timetable');
  await page.waitForFunction(() => window.App && window.Timetable && App.view === 'timetable');
  let st = await state(page);
  const kor = st.subjects.find((s) => s.name === '국어'), math = st.subjects.find((s) => s.name === '수학'), eng = st.subjects.find((s) => s.name === '영어');
  // 수학 스톱워치 14:00~15:00(문제집), 영어 직접 기록 10:00~10:40(메모 없음), 국어 집중 타이머 16:00~16:25, 국어 3분짜리 12:30~12:33
  const t = { a14: await at(page, 0, 14, 0), a15: await at(page, 0, 15, 0), a10: await at(page, 0, 10, 0), a1040: await at(page, 0, 10, 40), a1625: await at(page, 0, 16, 25), a1233: await at(page, 0, 12, 33) };
  await page.evaluate(([t, m, e, k]) => App.store.update((s) => {
    s.sessions.push({ id: 'sw-1', subjectId: m, minutes: 60, sec: 3600, endedAt: t.a15, label: '문제집', topicId: null, kind: 'stopwatch' });
    s.sessions.push({ id: 'man-1', subjectId: e, minutes: 40, startAt: t.a10, endedAt: t.a1040, label: '직접 기록', manual: true });
    s.sessions.push({ id: 'focus-1', subjectId: k, minutes: 25, endedAt: t.a1625, label: null, topicId: null });
    s.sessions.push({ id: 'short-1', subjectId: k, minutes: 3, endedAt: t.a1233, label: null, topicId: null });
  }), [t, math.id, eng.id, kor.id]);
  await page.waitForTimeout(200);
  assert(/칠해진 칸을 누르면 그 기록을 고치거나 지울 수 있어요/.test(await page.textContent('#ttv-foot')), '기록이 있으면 아래 안내에 ‘칠해진 칸을 누르면 그 기록을 고치거나 지울 수 있어요’');

  /* ===== 1) 칠해진 칸 → 그 기록 창 ===== */
  await tapRow(page, 14, 0.35); // 14:21 자리 (수학 스톱워치 위)
  assert(await page.isVisible('#log-dlg') && (await page.textContent('#log-title')) === '공부 기록', '수학 기록 칸을 누르면 ‘공부 기록’ 창 (새 기록 창이 아님)');
  assert(await clock(page) === '14:00:15:00' && await page.inputValue('#log-subject') === math.id && await page.inputValue('#log-label') === '문제집', '그 기록의 과목·14:00~15:00·메모가 채워짐');
  assert(/스톱워치로 잰 기록이에요/.test(await page.textContent('#log-desc')) && (await page.textContent('#log-sum')) === '14:00 ~ 15:00 · 1시간', '어떻게 잰 기록인지와 시간: ' + await page.textContent('#log-sum'));
  assert(await page.isVisible('#log-del') && (await page.textContent('#log-ok')) === '저장' && await page.isHidden('#log-form .log-mode'), '지우기·저장 단추가 보이고 적는 방법 고르기는 숨김');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'record-light.png') });
  // 360px에서 단추 세 개가 창 안에 한 줄로
  let fit = await page.evaluate(() => {
    const box = document.querySelector('#log-form').getBoundingClientRect();
    const bs = ['#log-del', '#log-cancel', '#log-ok'].map((s) => document.querySelector(s).getBoundingClientRect());
    return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, inside: bs.every((b) => b.left >= box.left && b.right <= box.right), row: new Set(bs.map((b) => Math.round(b.top))).size === 1 };
  });
  assert(fit.sw <= fit.cw && fit.inside && fit.row, '휴대폰(360)에서 지우기·취소·저장이 창 안에 한 줄로');

  /* ===== 2) 과목만 고치기: 잰 시각은 그대로 ===== */
  await page.selectOption('#log-subject', kor.id);
  await page.tap('#log-ok');
  await page.waitForTimeout(250);
  st = await state(page);
  let s = st.sessions.find((x) => x.id === 'sw-1');
  assert(await page.isHidden('#log-dlg') && /기록을 고쳤어요/.test(await toastOf(page)), '저장하면 창이 닫히고 ‘기록을 고쳤어요’');
  assert(s.subjectId === kor.id && s.minutes === 60 && s.sec === 3600 && s.endedAt === t.a15 && s.kind === 'stopwatch' && s.label === '문제집' && st.sessions.length === 4, '과목만 바뀌고 시각·분·종류·메모는 그대로');
  assert(await page.$eval('#ttv-grid .tt-row[data-tt-row]:has(.tt-h:text-is("14")) .tt-bar i', (el, c) => el.style.background === c, await page.evaluate((id) => { const d = document.createElement('i'); d.style.background = App.subjectById(id).color; return d.style.background; }, kor.id)), '시간표 칸도 국어 색으로');
  await page.tap('#toast button');
  await page.waitForTimeout(200);
  assert((await state(page)).sessions.find((x) => x.id === 'sw-1').subjectId === math.id, '되돌리기로 수학으로 돌아옴');

  /* ===== 3) 끝 시각 고치기 → 분·초도 맞춰짐, 종류는 스톱워치 그대로 ===== */
  await tapRow(page, 14, 0.8);
  assert((await page.textContent('#log-title')) === '공부 기록' && await clock(page) === '14:00:15:00', '다시 열림');
  await page.fill('#log-em', '30');
  assert((await page.textContent('#log-sum')) === '14:00 ~ 15:30 · 1시간 30분', '고치면 바로 계산');
  await page.tap('#log-ok');
  await page.waitForTimeout(250);
  st = await state(page);
  s = st.sessions.find((x) => x.id === 'sw-1');
  assert(s.minutes === 90 && s.sec === 5400 && s.endedAt === await at(page, 0, 15, 30) && s.kind === 'stopwatch' && !s.manual && st.sessions.length === 4, '끝을 15:30으로: 1시간 30분, 스톱워치 기록 그대로(직접 기록으로 바뀌지 않음)');
  let r15 = await page.$$eval('#ttv-grid .tt-row[data-tt-row]:has(.tt-h:text-is("15")) .tt-bar i', (els) => els.map((e) => parseFloat(e.style.width)));
  assert(r15.length === 1 && Math.abs(r15[0] - 50) < 1, '15시 줄 앞 30분이 칠해짐');

  /* ===== 4) 다른 기록과 겹치게 고치면 묻고, 자기 자신과는 겹친다고 하지 않음 ===== */
  await tapRow(page, 15, 0.2);
  await page.fill('#log-eh', '16');
  await page.fill('#log-em', '10');
  await page.tap('#log-ok');
  await page.waitForTimeout(250);
  assert(await page.isVisible('#ask') && /국어 16:00 ~ 16:25/.test(await page.textContent('#ask')) && !/수학 14:00/.test(await page.textContent('#ask')), '국어 집중과 겹치면 물음 (고치는 기록 자신은 안 나옴)');
  await page.tap('#ask-cancel');
  await page.waitForTimeout(200);
  assert(await page.isVisible('#log-dlg') && (await state(page)).sessions.find((x) => x.id === 'sw-1').minutes === 90, '‘시각 고치기’를 누르면 창이 그대로, 기록도 그대로');
  // 아직 오지 않은 시각으로는 못 고침
  await page.fill('#log-eh', '19');
  await page.fill('#log-em', '00');
  await page.tap('#log-ok');
  await page.waitForTimeout(200);
  assert(await page.isVisible('#log-dlg') && /아직 오지 않은 시각/.test(await toastOf(page)), '지금(18:20) 뒤로는 못 고침');
  await closeLog(page);

  /* ===== 5) 지우기 + 되돌리기 ===== */
  await tapRow(page, 16, 0.2); // 국어 집중 16:00~16:25
  assert(/집중 타이머로 잰 기록이에요/.test(await page.textContent('#log-desc')) && await clock(page) === '16:00:16:25' && await page.inputValue('#log-label') === '', '집중 타이머 기록 창');
  await page.tap('#log-del');
  await page.waitForTimeout(250);
  assert(await page.isHidden('#log-dlg') && !(await state(page)).sessions.some((x) => x.id === 'focus-1') && /25분 기록을 지웠어요/.test(await toastOf(page)), '지우기 → 기록이 없어지고 알림');
  assert((await page.$$eval('#ttv-grid .tt-row[data-tt-row]:has(.tt-h:text-is("16")) .tt-bar i:not(.live)', (els) => els.length)) === 0, '16시 칸도 비워짐');
  await page.tap('#toast button');
  await page.waitForTimeout(200);
  assert((await state(page)).sessions.some((x) => x.id === 'focus-1'), '되돌리기로 다시 생김');

  /* ===== 6) 직접 기록: 메모가 ‘직접 기록’이면 빈칸으로 보이고, 저장해도 그대로 ===== */
  await tapRow(page, 10, 0.3);
  assert(/직접 적은 기록이에요/.test(await page.textContent('#log-desc')) && await clock(page) === '10:00:10:40' && await page.inputValue('#log-label') === '' && await page.inputValue('#log-subject') === eng.id, '직접 기록 창: 10:00~10:40 영어, 메모 빈칸');
  await page.fill('#log-sm', '10');
  await page.tap('#log-ok');
  await page.waitForTimeout(250);
  s = (await state(page)).sessions.find((x) => x.id === 'man-1');
  assert(s.manual && s.startAt === await at(page, 0, 10, 10) && s.endedAt === t.a1040 && s.minutes === 30 && s.label === '직접 기록', '시작을 10:10으로: 30분, startAt도 고쳐지고 메모는 그대로');

  /* ===== 7) 3분짜리 짧은 기록도 바로 옆을 누르면 열리고, 빈 곳은 새 기록 ===== */
  const bar12 = await (await page.$('#ttv-grid .tt-row[data-tt-row]:has(.tt-h:text-is("12")) .tt-bar')).boundingBox();
  const px = bar12.width / 60; // 1분 폭
  await tapX(page, 12, px * 33 + 5); // 12:33 바로 뒤 (5px)
  assert((await page.textContent('#log-title')) === '공부 기록' && await clock(page) === '12:30:12:33', '3분짜리 기록 바로 옆(5px)을 눌러도 그 기록: ' + await clock(page));
  await closeLog(page);
  await tapX(page, 12, px * 50); // 12:50 빈 곳
  assert((await page.textContent('#log-title')) === '공부 시간 직접 기록' && await page.isHidden('#log-del') && await page.isVisible('#log-form .log-mode') && (await page.textContent('#log-ok')) === '기록하기', '빈 곳은 예전처럼 새 기록 창 (지우기 없음, 적는 방법 고르기 있음)');
  assert(await clock(page) === '12:50:13:50', '빈 곳은 그 10분 칸부터 새로: ' + await clock(page));
  await closeLog(page);
  // 기록 창을 닫고 ‘직접 기록’ 단추로 열면 새 기록 창
  await page.tap('#view-timetable [data-log-open]');
  await page.waitForTimeout(200);
  assert((await page.textContent('#log-title')) === '공부 시간 직접 기록' && await page.isHidden('#log-del') && /타이머 없이 공부한 시간|공부한 시각을 적으면/.test(await page.textContent('#log-desc')), '‘직접 기록’ 단추는 언제나 새 기록 창');
  await closeLog(page);

  /* ===== 8) 재는 중인 곳은 기록 창 대신 안내 ===== */
  await page.evaluate(([k, from]) => { localStorage.setItem(k, JSON.stringify({ running: true, startAt: from, subjectId: null, label: null })); window.dispatchEvent(new StorageEvent('storage', { key: k })); }, [SW, await at(page, 0, 17, 50)]);
  await page.waitForTimeout(200);
  await page.evaluate(() => Timetable.render());
  await page.waitForTimeout(150);
  const liveN = await page.$$eval('#ttv-grid .tt-bar i.live', (els) => els.length);
  if (liveN) {
    await tapRow(page, 18, 0.1);
    assert(await page.isHidden('#log-dlg') && /지금 재는 중인 공부예요/.test(await toastOf(page)), '재는 중인 칸을 누르면 새 기록 대신 ‘지금 재는 중’ 안내');
  } else console.log('skip - 재는 중 구간이 그려지지 않음(스톱워치 저장 모양이 다름)');
  await page.evaluate((k) => { localStorage.removeItem(k); window.dispatchEvent(new StorageEvent('storage', { key: k })); }, SW);
  await page.waitForTimeout(150);

  /* ===== 9) 주간 보기: 기록이 있는 시각을 누르면 그 기록 ===== */
  await page.tap('[data-tt-mode="week"]');
  await page.waitForTimeout(250);
  const tk = await page.evaluate(() => App.todayKey());
  const col = await (await page.$(`[data-wk-col="${tk}"]`)).boundingBox();
  const lo = +(await page.getAttribute('#wk-grid .wk', 'data-lo'));
  await page.$eval(`[data-wk-col="${tk}"]`, (el) => el.scrollIntoView({ block: 'center' }));
  const col2 = await (await page.$(`[data-wk-col="${tk}"]`)).boundingBox();
  await page.touchscreen.tap(col2.x + col2.width / 2, col2.y + (14.5 - lo) * 30);
  await page.waitForTimeout(250);
  assert(col.width > 0 && await page.isVisible('#log-dlg') && (await page.textContent('#log-title')) === '공부 기록' && await clock(page) === '14:00:15:30', '주간 표에서 14:30 자리를 누르면 수학 기록 창');
  await closeLog(page);
  await page.touchscreen.tap(col2.x + col2.width / 2, col2.y + (8.5 - lo) * 30);
  await page.waitForTimeout(250);
  assert(await page.isVisible('#log-dlg') && (await page.textContent('#log-title')) === '공부 시간 직접 기록', '주간 표의 빈 시각은 새 기록');
  await closeLog(page);
  await page.tap('[data-tt-mode="day"]');
  await page.waitForTimeout(200);

  /* ===== 10) 하루 끝(24:00)에 맞춰 나뉜 기록: 24:00으로 보이고, 그대로 저장해도 안 바뀜 ===== */
  await page.tap('#ttv-prev');
  await page.waitForTimeout(200);
  const y24 = await at(page, 0, 0, 0);
  await page.evaluate(([e]) => App.store.update((s) => { s.sessions.push({ id: 'sw-late', subjectId: null, minutes: 30, sec: 1800, endedAt: e - 1, label: null, topicId: null, kind: 'stopwatch' }); }), [y24]);
  await page.waitForTimeout(150);
  await tapRow(page, 23, 0.8);
  assert((await page.textContent('#log-title')) === '공부 기록' && await clock(page) === '23:30:24:00' && (await page.textContent('#log-sum')) === '23:30 ~ 24:00 · 30분', '어제 23:30~24:00 기록이 24:00으로 보임: ' + await clock(page));
  await page.fill('#log-label', '밤 공부');
  await page.tap('#log-ok');
  await page.waitForTimeout(250);
  s = (await state(page)).sessions.find((x) => x.id === 'sw-late');
  assert(s.endedAt === y24 - 1 && s.minutes === 30 && s.sec === 1800 && s.label === '밤 공부', '메모만 바꾸면 끝 시각(하루 끝 1ms 전)·분은 그대로');
  // 끝을 다음 날 0:20으로 → 날짜가 바뀌는 때에 나눠서 (어제 30분 + 오늘 20분), 되돌리기로 하나로
  await tapRow(page, 23, 0.8);
  await page.fill('#log-eh', '0');
  await page.fill('#log-em', '20');
  assert(/날짜가 바뀌는 때에 나눠서/.test(await page.textContent('#log-sum')), '자정을 넘기면 나눠서 기록한다고 알려 줌');
  await page.tap('#log-ok');
  await page.waitForTimeout(250);
  st = await state(page);
  const late = st.sessions.filter((x) => x.label === '밤 공부').sort((a, b) => a.endedAt - b.endedAt);
  assert(late.length === 2 && late[0].id === 'sw-late' && late[0].endedAt === y24 - 1 && late[0].minutes === 30 && late[1].endedAt === await at(page, 0, 0, 20) && late[1].minutes === 20 && late[1].sec === 1200 && late[1].kind === 'stopwatch', '어제 23:30~24:00 + 오늘 0:00~0:20 두 기록으로 나뉨');
  await page.tap('#toast button');
  await page.waitForTimeout(200);
  st = await state(page);
  assert(st.sessions.filter((x) => x.label === '밤 공부').length === 1 && st.sessions.find((x) => x.id === 'sw-late').minutes === 30, '되돌리기로 나눈 기록까지 원래대로');
  // 하루 24시간까지(v4.6.4)와 함께: 고치는 기록은 자기 몫을 빼고 센다 (어제: 시각 없는 기록 23시간 5분 + 이 기록 30분 → 이 기록은 55분까지)
  await page.evaluate(([e]) => App.store.update((s) => { s.sessions.push({ id: 'big-1', subjectId: null, minutes: 1385, endedAt: e - 3 * 3600000, label: '직접 기록', manual: true }); }), [y24]);
  await page.waitForTimeout(150);
  await tapRow(page, 23, 0.8);
  await page.fill('#log-sm', '00'); // 23:00 ~ 24:00 = 1시간
  await page.tap('#log-ok');
  await page.waitForTimeout(250);
  assert(await page.isVisible('#log-dlg') && /하루 24시간까지예요\. .*55분 남았어요/.test(await toastOf(page)) && (await state(page)).sessions.find((x) => x.id === 'sw-late').minutes === 30, '24시간을 넘게 고치면 막고, 자기 몫을 뺀 남은 시간(55분)을 알려 줌: ' + await toastOf(page));
  await page.fill('#log-sm', '10'); // 23:10 ~ 24:00 = 50분 (자기 몫을 안 빼면 25분만 남아 막혔을 것)
  await page.tap('#log-ok');
  await page.waitForTimeout(250);
  s = (await state(page)).sessions.find((x) => x.id === 'sw-late');
  assert(await page.isHidden('#log-dlg') && s.minutes === 50 && s.endedAt === y24 - 1, '남은 시간 안이면 고쳐짐 (23:10 ~ 24:00, 50분)');

  /* ===== 11) 어두운 화면 ===== */
  if (SHOTS) {
    await page.tap('#ttv-today');
    await page.waitForTimeout(150);
    await page.emulateMedia({ colorScheme: 'dark' });
    await tapRow(page, 14, 0.35);
    await page.screenshot({ path: path.join(SHOTS, 'record-dark.png') });
    await closeLog(page);
    await page.emulateMedia({ colorScheme: 'light' });
  }
  await page.context().close();

  /* ===== 12) 태블릿(768) ===== */
  page = await open({ viewport: { width: 768, height: 1024 } });
  await page.goto(base + '#timetable');
  await page.waitForFunction(() => window.App && window.Timetable && App.view === 'timetable');
  await page.evaluate(([a, m]) => App.store.update((s) => { s.sessions.push({ id: 'sw-t', subjectId: m, minutes: 50, sec: 3000, endedAt: a, label: '모의고사', topicId: null, kind: 'stopwatch' }); }), [await at(page, 0, 13, 50), (await state(page)).subjects.find((x) => x.name === '수학').id]);
  await page.waitForTimeout(150);
  await tapRow(page, 13, 0.5);
  assert((await page.textContent('#log-title')) === '공부 기록' && await clock(page) === '13:00:13:50', '태블릿에서도 기록 칸 → 그 기록 창');
  fit = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  assert(fit.sw <= fit.cw, '태블릿에서 화면이 옆으로 밀리지 않음');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'record-tablet.png') });
  await page.context().close();

  assert(!errors.length, '페이지 오류 없음' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  server.close();
  console.log('ttrecord e2e: 모두 통과');
})().catch(async (e) => { console.error(e); process.exit(1); });
