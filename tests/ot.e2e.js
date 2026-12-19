// 5.0 겨울 컷씬(업데이트 이야기 #2)과 방학 준비(처음 안내, js/ot.js)를 사용자처럼 끝까지 눌러 본다
//  1) 업데이트한 사람(4.9 → 5.0): 이야기 #2가 저절로 뜸 → 끝 화면 '방학 준비 시작' → 카드 4장
//     ① 방학 날짜(추천 쓰기) ② 목표 등급(룩 = 하루 6시간, 등교일 4시간) ③ 겨울 시즌·순위 참여 ④ 겨울 꾸밈 → 홈 두 곳 짚어 주기
//  2) 설정의 '방학 준비 다시 하기', 뒤로 가기로 닫기
//  3) 중간에 닫으면 홈 띠 '방학 준비 마저 하기 (n/4)'로 이어 하기, 날짜 없이 고른 목표는 날짜를 넣을 때 들어감, 띠 숨기기
//  4) 새로 설치한 사람: '기본 + 겨울' 편(?ed=new)이 저절로 뜸 (화면 시험에서는 주소에 ?newstory가 있을 때만)
//  5) 시즌이 끝나면(3월 2일부터): 띠·설정 단추 숨김, 컷씬 끝 화면에 '방학 준비 시작' 없음(try=0)
//  6) 작은 폰(360×640)·어두운 화면: 카드가 화면 안에 들어오고 단추가 손가락 크기
// 실행: node tests/ot.e2e.js   (SHOTS=폴더 를 주면 화면을 찍어 둔다)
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
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
const SEASON_ON = '2026-12-30T20:00:00+09:00'; // 시즌 중, 방학 전
const SEASON_OFF = '2027-03-05T20:00:00+09:00'; // 시즌 끝

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const assert = (c, msg) => { if (!c) throw new Error('실패: ' + msg); console.log('ok -', msg); };
  const browser = await chromium.launch();
  const errors = [];
  async function open(o = {}) {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 }, o.ctx || {}));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/fonts|jsdelivr|ERR_/.test(m.text())) errors.push('console: ' + m.text()); });
    await page.clock.setFixedTime(new Date(o.when || SEASON_ON));
    await page.addInitScript(([prev, seen]) => {
      if (sessionStorage.getItem('t.seeded')) return;
      sessionStorage.setItem('t.seeded', '1');
      localStorage.setItem('studypromotion.welcomeClosed', '1');
      if (prev) localStorage.setItem('studypromotion.appVersion', prev);
      if (seen) localStorage.setItem('studypromotion.storySeen', seen);
    }, [o.prev === undefined ? '5.0' : o.prev, o.seen === undefined ? 'shower-1,winter-2,winter-new' : o.seen]);
    await page.goto(base + (o.query || '') + (o.hash || '#home'));
    await page.waitForFunction(() => window.App && window.Story && window.OT && window.Season);
    return { ctx, page };
  }
  const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
  const tap = async (page, sel) => { await page.$eval(sel, (el) => el.scrollIntoView({ block: 'center' })); await page.tap(sel); };
  const text = (page, sel) => page.$eval(sel, (e) => e.textContent.replace(/\s+/g, ' ').trim());
  const mem = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('studypromotion.ot') || 'null'));
  const vac = (page) => page.evaluate(() => App.store.get().settings.vac || null);
  const card = (page) => page.$eval('#ot-count', (e) => e.textContent);
  const frameOf = async (page) => {
    const el = await page.waitForSelector('.story.in iframe', { timeout: 8000 });
    const f = await el.contentFrame();
    await f.waitForFunction(() => window.Cutscene && document.fonts.status === 'loaded');
    return f;
  };

  /* ===== 1) 업데이트한 사람: 이야기 #2 → 방학 준비 카드 4장 → 홈 짚어 주기 ===== */
  {
    const { ctx, page } = await open({ prev: '4.9', seen: '' });
    const f = await frameOf(page);
    assert(/cutscene\/winter\.html\?embed$/.test(f.url()), '업데이트하고 처음 열면 이야기 #2가 화면 전체로 (' + f.url().replace(base, '') + ')');
    await f.click('#start');
    await f.waitForFunction(() => window.Cutscene.state().playing);
    await f.click('.hit[data-id="skip"]');
    await f.waitForFunction(() => { const b = window.Cutscene.state().buttons; return b.includes('ot') && b.includes('replay') && b.includes('close'); }, null, { timeout: 6000 });
    const boxes = await f.$$eval('.hit', (l) => l.map((b) => { const r = b.getBoundingClientRect(); return { id: b.dataset.id, x: r.left, y: r.top, w: r.width, h: r.height }; }));
    const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    assert(boxes.every((b) => b.w >= 44 && b.h >= 44) && boxes.every((a, i) => boxes.every((b, j) => i === j || !over(a, b))), "끝 화면: '방학 준비 시작' · 다시 보기 · 닫기, 44px 이상·안 겹침");
    await page.waitForTimeout(500);
    await shot(page, '1-story-end');
    await f.click('.hit[data-id="ot"]');
    await page.waitForSelector('#ot.in', { timeout: 4000 });
    await page.waitForFunction(() => !document.querySelector('.story'));
    assert(await card(page) === '1/4' && await page.evaluate(() => document.activeElement && document.activeElement.id === 'ot-h'), "'방학 준비 시작' → 방학 준비 1/4, 제목에 초점");
    assert(await page.evaluate(() => [...document.body.children].filter((e) => e.id !== 'ot' && e.id !== 'toast').every((e) => e.inert)), '뒤의 앱은 눌리지 않음 (inert)');
    const seen = await page.evaluate(() => Story.seen());
    assert(seen.includes('winter-2') && seen.includes('winter-new'), '이야기 #2는 본 것으로, 새로 설치한 분 편은 업데이트한 사람에게 안 띄움');

    // ① 방학 날짜
    await tap(page, '[data-ot="next"]');
    assert(await card(page) === '1/4' && /골라 주세요/.test(await text(page, '#ot-err')), '날짜 없이 다음 → 알려 주고 그대로');
    await shot(page, '2-card1');
    await tap(page, '#ot-sug');
    assert(await page.$eval('#ot-start', (i) => i.value) === '2027-01-01' && await page.$eval('#ot-end', (i) => i.value) === '2027-03-01', "추천 '이 날짜 쓰기' → 대일외고 방학 날짜");
    const span = await text(page, '#ot-span');
    assert(/방학 60일/.test(span) && /개학 3월 2일\(화\)/.test(span) && /등교일 5일/.test(span), '방학 60일 · 개학 3월 2일(화) · 등교일 5일 ' + span);
    const lab = await page.evaluate(() => ['#ot-start', '#ot-end'].map((s) => document.querySelector(s).closest('label').querySelector('.sel-label').textContent));
    assert(lab[0] === '1월 1일(금)' && lab[1] === '3월 1일(월)', "날짜 칸도 추천 상자·홈과 같은 '1월 1일(금)' 꼴 " + lab.join(' / '));
    await shot(page, '3-card1-sug');
    await tap(page, '[data-ot="next"]');
    let v = await vac(page);
    assert(v && v.start === '2027-01-01' && v.end === '2027-03-01' && v.school.length === 5, '다음 → 방학 날짜·등교일 저장 ' + JSON.stringify(v));
    assert(/겨울방학/.test(await page.$eval('#h-vac-title', (e) => e.textContent)), '홈 겨울방학 칸도 바로 바뀜');

    // ② 목표 등급
    assert(await card(page) === '2/4' && (await page.$$('[data-ot-tier]')).length === 4, '2/4 목표 등급: 나이트·비숍·룩·퀸');
    await tap(page, '[data-ot-tier="rook"]');
    const gl = await text(page, '#ot-goal-line');
    assert(/방학 하루 목표 6시간/.test(gl) && /등교일 4시간/.test(gl), '룩 → 방학 하루 6시간 · 등교일 3분의 2인 4시간 ' + gl);
    await shot(page, '4-card2');
    await tap(page, '[data-ot="next"]');
    v = await vac(page);
    assert(v.goal === 360 && await page.evaluate(() => Winter.goalFor(App.store.get().settings, '2027-01-18')) === 240, '방학 목표 360분 저장, 등교일(1/18) 목표 240분');
    await tap(page, '[data-ot="prev"]');
    assert(await page.$eval('[data-ot-tier="rook"]', (b) => b.getAttribute('aria-checked')) === 'true', '이전으로 오면 고른 등급이 그대로');
    await tap(page, '[data-ot="next"]');

    // ③ 겨울 시즌 · 전체 순위 (로그인 안 함 → 로그인 단추, 로그인함 → 별명 + 참여)
    assert(await card(page) === '3/4' && (await page.$$('.ot-ladder .tier-pc')).length === 5, '3/4 겨울 시즌: 폰부터 퀸까지 사다리');
    assert(!!(await page.$('#ot-rank [data-ot="login"]')) && !(await page.$eval('[data-ot="next"]', (b) => b.classList.contains('primary'))), "로그인 전: '로그인하고 참여하기', 참여 전에는 '다음'이 보조 단추 (참여를 권함)");
    await shot(page, '5-card3');
    await page.evaluate(() => {
      localStorage.setItem('studypromotion.eggName', JSON.stringify({ n: '공부왕', u: 'g1' }));
      Object.defineProperty(window.Cloud, 'user', { configurable: true, get: () => ({ uid: 'g1', email: 'a@example.com' }) });
      let who = null;
      Season.join = async (n) => { window.__joinedAs = n; who = n; return true; };
      Season.joined = () => !!who;
      Season.count = async () => 7;
      OT.close(); OT.open();
    });
    await page.waitForFunction(() => /지금 7명이 겨루는 중/.test(document.querySelector('#ot-rank').textContent));
    assert(await card(page) === '3/4' && await page.$eval('#ot-nick', (i) => i.value) === '공부왕', "닫았다 열면 보던 3/4부터, 로그인하면 별명 칸(벽 튕기기 별명 미리) + '지금 7명이 겨루는 중'");
    await page.fill('#ot-nick', '겨울왕');
    await tap(page, '[data-ot="join"]');
    await page.waitForSelector('.ot-joined');
    assert(await page.evaluate(() => window.__joinedAs) === '겨울왕' && await page.$eval('[data-ot="next"]', (b) => b.classList.contains('primary')), "'순위에 참여하기' → 참여 중, 이제 '다음'이 주 단추");
    await tap(page, '[data-ot="next"]');

    // ④ 겨울 꾸밈
    assert(await card(page) === '4/4' && await page.$eval('#ot-winter', (i) => i.checked) && /준비 끝/.test(await text(page, '[data-ot="next"]')), '4/4 겨울 꾸밈: 켜져 있음, 마지막 단추는 준비 끝');
    await shot(page, '6-card4');
    await page.click('#ot-winter');
    assert(await page.evaluate(() => document.documentElement.classList.contains('off-winter') && !Features.on('winter') && localStorage.getItem('studypromotion.winter') === 'off'), '스위치를 끄면 겨울 꾸밈이 바로 꺼짐 (미리 보기 목도리·눈도)');
    await page.click('#ot-winter');
    assert(await page.evaluate(() => !document.documentElement.classList.contains('off-winter') && Features.on('winter')), '다시 켜면 켜짐');
    await tap(page, '[data-ot="next"]');

    // 홈 두 곳 짚어 주기
    await page.waitForSelector('.ot-spot.in');
    assert(await page.evaluate(() => App.view === 'home' && !document.getElementById('ot')) && (await mem(page)).done === true, "'준비 끝' → 카드 닫히고 홈, 끝난 것으로 적어 둠");
    const fit = async (sel) => page.evaluate((sel) => { const a = document.querySelector('.ot-hole').getBoundingClientRect(), b = document.querySelector(sel).getBoundingClientRect(); return Math.abs(a.top + 6 - b.top) < 3 && Math.abs(a.height - 12 - b.height) < 3 && a.top >= 0 && a.bottom <= innerHeight; }, sel);
    await page.waitForTimeout(350);
    assert(await fit('#h-vac-panel') && /겨울방학 칸/.test(await text(page, '.ot-tip')) && /1\/2/.test(await text(page, '#ot-tip-n')), '1/2 겨울방학 칸을 짚음 (화면 안)');
    assert(/방학이 시작되면 개학 D-day/.test(await text(page, '#ot-tip-d')) && /방학까지 D-/.test(await text(page, '#h-vac-panel')), '방학 전: 칸에는 방학까지 D-n만 있으니 설명도 \'방학이 시작되면 …\'');
    await shot(page, '7-spot1');
    await tap(page, '#ot-tip-ok');
    await page.waitForTimeout(350);
    assert(await fit('#h-season-panel') && /겨울 시즌 칸/.test(await text(page, '.ot-tip')) && /알겠어요/.test(await text(page, '#ot-tip-ok')), '2/2 겨울 시즌 칸을 짚음');
    await shot(page, '8-spot2');
    await tap(page, '#ot-tip-ok');
    await page.waitForFunction(() => !document.querySelector('.ot-spot'));
    assert(/방학 준비 끝/.test(await text(page, '#toast')) && await page.$eval('#ot-strip', (s) => s.hidden), "끝: '방학 준비 끝!' 알림, 홈 띠는 사라짐");
    assert(await page.evaluate(() => [...document.body.children].every((e) => !e.inert)), '앱이 다시 눌림');

    // 2) 설정의 '방학 준비 다시 하기' → 처음 카드부터(넣은 날짜 그대로), 뒤로 가기로 닫힘
    await page.evaluate(() => App.go('account'));
    await page.waitForSelector('#ot-again:not([hidden])');
    await tap(page, '[data-ot="again"]');
    await page.waitForSelector('#ot.in');
    assert(await card(page) === '1/4' && await page.$eval('#ot-start', (i) => i.value) === '2027-01-01' && /넣었어요/.test(await text(page, '#ot-sug')), "설정 '방학 준비 다시 하기' → 1/4부터, 넣은 날짜 그대로");
    await page.goBack();
    await page.waitForFunction(() => !document.getElementById('ot'), null, { timeout: 3000 });
    assert(await page.evaluate(() => App.view === 'account'), '폰의 뒤로 가기: 카드만 닫히고 그 화면 그대로');
    await page.reload();
    await page.waitForTimeout(2000);
    assert(!(await page.$('.story')), '한 번 본 이야기는 다시 열어도 안 뜸');
    await ctx.close();
  }

  /* ===== 3) 띠로 이어 하기 · 날짜 없이 고른 목표 · 띠 숨기기 ===== */
  {
    const { ctx, page } = await open();
    await page.waitForSelector('#ot-strip:not([hidden])');
    assert(/방학 준비하기/.test(await text(page, '#ot-strip')) && await page.evaluate(() => { const s = document.getElementById('ot-strip'); return s.previousElementSibling.classList.contains('tagline'); }), "홈 맨 위(인사말 아래)에 '방학 준비하기' 띠");
    const sm = await page.evaluate(() => {
      const s = document.getElementById('ot-strip').getBoundingClientRect(), g = document.querySelector('.ot-strip-go').getBoundingClientRect(), x = document.querySelector('.ot-strip-x').getBoundingClientRect(), small = document.querySelector('.ot-strip-go small');
      return { text: small.textContent, oneLine: small.getBoundingClientRect().height < 22, full: g.width >= s.width - 4 && g.height >= s.height - 4, x: [Math.round(x.width), Math.round(x.height), Math.round(s.right - x.right), Math.round(x.top - s.top)] };
    });
    assert(sm.text === '4단계 · 1분이면 끝' && sm.oneLine, "띠 작은 글 한 줄: '4단계 · 1분이면 끝' " + JSON.stringify(sm));
    assert(sm.full && sm.x[0] >= 44 && sm.x[1] >= 44 && sm.x[2] <= 2 && sm.x[3] <= 2, '띠 전체가 여는 단추, ✕는 오른쪽 위 모서리에 44px ' + JSON.stringify(sm));
    assert(await page.$eval('#h-vac-panel', (p) => p.hidden), '띠가 보이는 동안 겨울방학 안내 칸(날짜 넣기)은 숨김 — 안내는 한 번에 하나');
    await shot(page, '9-strip');
    await tap(page, '[data-ot="open"]');
    await page.waitForSelector('#ot.in');
    await tap(page, '[data-ot="skip"]');
    assert(await card(page) === '2/4' && !(await vac(page)) && /아직 안 넣었어요/.test(await text(page, '#ot-body')), "'나중에 넣기' → 날짜 없이 2/4, 날짜를 넣으면 목표가 들어간다고 알림");
    await tap(page, '[data-ot-tier="knight"]');
    await tap(page, '[data-ot="next"]');
    assert((await mem(page)).goal === 120 && !(await vac(page)), '날짜 없이 고른 목표(나이트 = 2시간)는 기억만');
    await tap(page, '.ot-x');
    await page.waitForFunction(() => !document.getElementById('ot'));
    const st = await text(page, '#ot-strip');
    assert(/방학 준비 마저 하기 \(2\/4\)/.test(st) && /겨울 시즌부터/.test(st), "닫으면 띠가 '방학 준비 마저 하기 (2/4) · 겨울 시즌부터 이어서' " + st);
    await shot(page, '10-strip-resume');
    await tap(page, '[data-ot="open"]');
    await page.waitForSelector('#ot.in');
    assert(await card(page) === '3/4', '띠를 누르면 3/4부터 이어서');
    await tap(page, '[data-ot="prev"]');
    await tap(page, '[data-ot="prev"]');
    await tap(page, '#ot-sug');
    await tap(page, '[data-ot="next"]');
    const v = await vac(page);
    assert(v && v.goal === 120 && (await mem(page)).goal === 0, '날짜를 넣으면 기억해 둔 목표가 방학 하루 목표로 ' + JSON.stringify(v));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('ot'));
    assert(/마저 하기 \(1\/4\)/.test(await text(page, '#ot-strip')), 'Esc로 닫힘 → 띠 (1/4)');
    await tap(page, '[data-ot="hide"]');
    assert(await page.$eval('#ot-strip', (s) => s.hidden) && /방학 준비 다시 하기/.test(await text(page, '#toast')), "띠 ✕ → 띠 숨김, '방학 준비 다시 하기'로 열 수 있다고 알림");
    await page.reload();
    await page.waitForFunction(() => window.OT);
    await page.waitForTimeout(500);
    assert(!(await page.$('#ot-strip:not([hidden])')), '숨긴 띠는 다시 열어도 안 보임');
    await ctx.close();
  }
  {
    // 날짜 없이 띠 ✕ → 겨울방학 안내 칸이 바로(다시 열지 않아도) 나타남
    const { ctx, page } = await open();
    await page.waitForSelector('#ot-strip:not([hidden])');
    await tap(page, '[data-ot="hide"]');
    await page.waitForTimeout(100);
    assert(await page.$eval('#h-vac-panel', (p) => !p.hidden && /방학 날짜 넣기/.test(p.textContent)), '띠 ✕ → 겨울방학 안내 칸이 바로 나타남');
    await ctx.close();
  }

  /* ===== 4) 새로 설치한 사람: '기본 + 겨울' 편 ===== */
  {
    const { ctx, page } = await open({ prev: null, seen: null, query: '?newstory', ctx: { viewport: { width: 360, height: 640 } } });
    const f = await frameOf(page);
    assert(/winter\.html\?embed&ed=new$/.test(f.url()), "새로 설치: '기본 + 겨울' 편이 저절로 (" + f.url().replace(base, '') + ')');
    const seen = await page.evaluate(() => Story.seen());
    assert(seen.includes('winter-2') && seen.includes('shower-1'), '업데이트 이야기들은 저절로 안 띄움 (본 것으로)');
    const b = (await f.evaluate(() => window.Cutscene.renderAt(31))).buttons;
    assert(b.includes('ot') && b.includes('replay'), "끝 화면에 '방학 준비 시작' " + JSON.stringify(b));
    await f.click('.hit[data-id="close"]');
    await page.waitForFunction(() => !document.querySelector('.story'));
    await page.evaluate(() => App.go('about'));
    await page.waitForSelector('[data-story="winter-new"]', { state: 'visible' });
    assert(true, "앱 소개에 '소개 영상 보기' (다시 보기)");
    await ctx.close();
  }

  /* ===== 5) 시즌이 끝나면 ===== */
  {
    const { ctx, page } = await open({ when: SEASON_OFF });
    await page.waitForTimeout(600);
    assert(!(await page.$('#ot-strip:not([hidden])')) && await page.evaluate(() => OT.open() === false && !document.getElementById('ot')), '시즌이 끝나면 띠 없음, 방학 준비도 안 열림');
    await page.evaluate(() => App.go('account'));
    assert(await page.$eval('#ot-again', (e) => e.hidden), "설정 '방학 준비 다시 하기'도 숨김");
    await page.evaluate(() => Story.open('winter-2'));
    const f = await frameOf(page);
    assert(/try=0/.test(f.url()) && !(await f.evaluate(() => window.Cutscene.renderAt(33).buttons)).includes('ot'), "소식에서 이야기를 보면 끝 화면에 '방학 준비 시작' 없음 (try=0)");
    await f.click('.hit[data-id="close"]');
    await page.evaluate(() => App.go('about'));
    await page.waitForTimeout(400);
    assert(await page.$eval('[data-story="winter-new"]', (b) => b.closest('.ver-story').hidden), "앱 소개 '소개 영상 보기'(겨울 시즌 이야기)도 숨김");
    await ctx.close();
  }

  /* ===== 6) 작은 폰 · 어두운 화면 · 가로 ===== */
  for (const vp of [{ width: 360, height: 640, dark: true }, { width: 800, height: 380 }]) {
    const { ctx, page } = await open({ ctx: { viewport: { width: vp.width, height: vp.height }, colorScheme: vp.dark ? 'dark' : 'light' } });
    await page.evaluate(() => OT.open());
    await page.waitForSelector('#ot.in');
    await page.waitForTimeout(300); // 올라오는 움직임(0.2초)이 끝난 뒤
    for (let i = 0; i < 4; i++) {
      const m = await page.evaluate(() => {
        const body = document.getElementById('ot-body'), foot = document.getElementById('ot-foot').getBoundingClientRect();
        const btns = [...document.querySelectorAll('#ot-foot .btn, .ot-x')].map((b) => b.getBoundingClientRect());
        return { wide: body.scrollWidth <= body.clientWidth + 1, foot: foot.bottom <= innerHeight + 1 && foot.top > 0, tall: btns.every((r) => r.height >= 44), sizes: btns.map((r) => Math.round(r.height)), sw: [body.scrollWidth, body.clientWidth], fb: [Math.round(foot.top), Math.round(foot.bottom), innerHeight] };
      });
      assert(m.wide && m.foot && m.tall, JSON.stringify(m) + ` ${vp.width}×${vp.height}${vp.dark ? ' 어두운 화면' : ''} ${i + 1}/4: 옆으로 안 넘침, 아래 단추가 화면 안, 단추 44px 이상`);
      await page.waitForTimeout(120); // 다음 그림(requestAnimationFrame)에서 '더 있어요' 표시를 맞춘다
      const fitAll = await page.evaluate(() => { const b = document.getElementById('ot-body'); return { over: b.scrollHeight - b.clientHeight, more: document.getElementById('ot').classList.contains('more') }; });
      if (vp.width > vp.height) assert(fitAll.over <= 1 && !fitAll.more, `가로 ${i + 1}/4: 내리지 않아도 카드가 다 보임 (넘친 ${fitAll.over}px)`);
      else if (fitAll.over > 6) {
        assert(fitAll.more, `세로 ${i + 1}/4: 카드가 길면 아래 단추 줄 위에 '더 있어요' 표시`);
        await page.$eval('#ot-body', (b) => { b.scrollTop = b.scrollHeight; });
        await page.waitForTimeout(150);
        assert(await page.$eval('#ot', (o) => !o.classList.contains('more')), `세로 ${i + 1}/4: 끝까지 내리면 표시가 사라짐`);
        await page.$eval('#ot-body', (b) => { b.scrollTop = 0; });
        await page.waitForTimeout(100);
      }
      if (vp.width > vp.height && i === 1) assert(await page.evaluate(() => { const b = document.getElementById('ot-body').getBoundingClientRect(); const t = [...document.querySelectorAll('.ot-tier')].map((x) => x.getBoundingClientRect()); return t.length === 4 && t.every((r) => r.bottom <= b.bottom && Math.abs(r.top - t[0].top) < 1); }), '가로 2/4: 네 등급이 한 줄, 잘리지 않음');
      await shot(page, `11-${vp.width}x${vp.height}-${i + 1}`);
      if (i === 0) await tap(page, '#ot-sug');
      if (i < 3) await tap(page, '[data-ot="next"]');
    }
    await ctx.close();
  }

  assert(errors.length === 0, '페이지 오류 없음 ' + errors.join(' | '));
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
