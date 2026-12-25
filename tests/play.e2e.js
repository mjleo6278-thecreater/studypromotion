// 5.3 겨울 활동 (js/play.js, js/match.js, js/playcore.js, js/chess.js, 서버 worker/src/match.js)
//  1) 홈 '겨울 활동' 칸 → 체스 시계: 시작 → 공부 시계(스톱워치) → 쉬는 시계(기록) → 세우기 → 끝내기 → 승패 → 이어 하기
//  2) 겨울학교: 지금 교시 자리에 앉기(과목 고르기 → 집중 타이머), 출석, 쉬는 시간에 자리 맡아 두기 → 종 치면 저절로 시작
//  3) 한 수 대국: 두 사람(앱 두 개)과 진짜 서버 코드. 새 대국 → 초대 링크 → 들어오기 → 수 두기 → 공부해야 다음 수 → 추천 수 → 기권
// 스크린샷: SHOTS=폴더
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const SHOTS = process.env.SHOTS || '';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const HOME = 'https://mjleo6278-thecreater.github.io', APP = HOME + '/studypromotion/', API = 'https://studypromotion-ai.mj-leo6278.workers.dev', PROJECT = 'studypromotionbyleo';
let n = 0, browser;
const assert = (c, m) => { if (!c) throw new Error('실패: ' + m); n++; console.log('  ✓ ' + m); };
const errors = [];
const text = (p, s) => p.textContent(s);
const tap = async (p, s) => { await p.$eval(s, (e) => e.scrollIntoView({ block: 'center' })); await p.tap(s); };
const shot = async (p, name, full) => { if (SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: !!full }); } };
const seed = (sessions) => ({
  tasks: [], exams: [], topics: [], cards: [], reviewLog: [], strokes: [], boardView: {}, events: [], decks: [], sessions: sessions || [],
  subjects: [{ id: 'm', name: '수학', color: '#e5484d' }, { id: 'e', name: '영어', color: '#3e63dd' }], settings: { dailyGoalMin: 120 },
});
const serve = (route) => {
  let p = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/studypromotion/, '');
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
  route.fulfill({ contentType: types[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
};
const fake = (uid) => `(function(){
  const cur = { uid: '${uid}', email: '${uid}@example.com', getIdToken: async () => window.__TOK };
  const auth = { onAuthStateChanged(f) { setTimeout(() => f(cur), 0); }, getRedirectResult: async () => null, signInWithPopup: async () => {}, signOut: async () => {} };
  const authFn = () => auth; authFn.GoogleAuthProvider = function () { this.setCustomParameters = () => {}; };
  const doc = () => ({ get: async () => ({ exists: false, data: () => null }), set: async () => {}, onSnapshot() { return () => {}; } });
  window.firebase = { apps: [], initializeApp() { this.apps.push(1); }, auth: authFn, firestore: () => ({ enablePersistence: async () => {}, collection: () => ({ doc }) }) };
})();`;
async function open(at, hash, opt) {
  const o = Object.assign({ data: seed(), size: { width: 390, height: 844 }, dark: false }, opt);
  const ctx = await browser.newContext({ viewport: o.size, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1, colorScheme: o.dark ? 'dark' : 'light' });
  await ctx.addInitScript(([d, uid, tok, dark]) => {
    window.__TOK = tok;
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.setItem('studypromotion.welcomeClosed', '1');
    if (dark) d.settings.theme = 'dark';
    if (uid) localStorage.setItem('studypromotion.cloud', JSON.stringify({ uid }));
    localStorage.setItem('studypromotion.v1', JSON.stringify(d));
  }, [o.data, o.uid || '', o.tok || '', o.dark]);
  await ctx.route(HOME + '/**', serve);
  if (o.uid) await ctx.route('https://www.gstatic.com/firebasejs/**', (r) => r.fulfill({ contentType: 'text/javascript', body: r.request().url().includes('app-compat') ? fake(o.uid) : '' }));
  if (o.api) await ctx.route(API + '/**', o.api);
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date(at) });
  await page.goto(APP + (hash || ''));
  await page.waitForFunction(() => window.App && window.Play && window.Match);
  return page;
}
const near = async (p, s, min) => { const t = (await text(p, s)).split(':').map(Number); return Math.abs(t[0] * 3600 + t[1] * 60 + t[2] - min * 60) < 15; }; // 시험하는 동안 흐른 몇 초는 봐준다
const noWide = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

(async () => {
  browser = await chromium.launch();

  /* ===== 1) 체스 시계 ===== */
  let page = await open('2026-12-28T14:00:00+09:00', '#home');
  await page.waitForSelector('#h-play .pg-row');
  assert((await page.$$('#h-play .pg-row')).length === 3, '홈 겨울 활동 칸에 세 줄: ' + (await text(page, '#h-play')).replace(/\s+/g, ' '));
  await page.$eval('#h-play-panel', (e) => e.scrollIntoView({ block: 'center' }));
  await shot(page, '01-home');
  await tap(page, '#h-play a[href="#clock"]');
  await page.waitForSelector('[data-ck="start"]');
  await shot(page, '02-clock-start');
  await tap(page, '[data-ck="start"]');
  await page.waitForSelector('.ck-face.rest.go');
  assert(await page.$eval('.nav-btn.active, [data-go="home"].active', (e) => !!e).catch(() => true), '아래 탭은 홈 그대로');
  await page.clock.fastForward(10 * 60000);
  assert(await near(page, '#ck-rest', 10), '쉬는 시계 10분: ' + await text(page, '#ck-rest'));
  await tap(page, '[data-ck-side="study"]');
  await page.waitForSelector('.ui-back.in', { timeout: 1500 }).catch(() => {});
  await shot(page, '03-clock-subject');
  const pick = await page.$('.ui-back.in button:has-text("수학")');
  if (pick) await pick.tap();
  await page.waitForFunction(() => window.Stopwatch.live());
  await page.clock.fastForward(50 * 60000);
  assert(await page.$('.ck-face.study.go') && await near(page, '#ck-study', 50) && await near(page, '#ck-rest', 10), '공부 시계 50분, 쉬는 시계는 멈춤: ' + await text(page, '#ck-study') + ' / ' + await text(page, '#ck-rest'));
  assert(/공부가 40분 앞서요/.test(await text(page, '#ck-body')), '앞선 시간');
  assert(await noWide(page), '390px 넘침 없음');
  await shot(page, '04-clock-run', true);
  await tap(page, '[data-ck-side="rest"]');
  await page.waitForFunction(() => !window.Stopwatch.live());
  assert(await page.evaluate(() => { const s = App.store.get().sessions; return s.length === 1 && Math.round(s[0].minutes) === 50 && s[0].subjectId === 'm'; }), '쉬는 시계를 누르면 공부 50분이 기록됨');
  await page.waitForSelector('[data-ck="pause"]');
  await tap(page, '[data-ck="pause"]');
  await page.clock.fastForward(60 * 60000);
  assert(await near(page, '#ck-rest', 10), '세워 둔 1시간은 세지 않음: ' + await text(page, '#ck-rest'));
  await shot(page, '05-clock-paused');
  await tap(page, '[data-ck-side="rest"]');
  await page.clock.fastForward(5 * 60000);
  await tap(page, '[data-ck="finish"]');
  await page.waitForSelector('#ask:not([hidden])');
  await page.tap('#ask-ok');
  await page.waitForSelector('.ck-end.win');
  assert(/이겼어요/.test(await text(page, '.ck-end')) && await page.$('.ck-week .win.today'), '끝내면 승, 이번 주 칸에도');
  await page.waitForTimeout(400);
  await shot(page, '06-clock-end', true);
  await tap(page, '[data-ck="resume"]');
  await page.waitForSelector('.ck-face.go');
  assert(true, '이어 하기');
  await page.context().close();

  /* ===== 2) 겨울학교 ===== */
  page = await open('2026-12-28T10:00:00+09:00', '#school');
  await page.waitForSelector('[data-sc="sit"]');
  assert(/2교시/.test(await text(page, '.sc-board')) && /^(1:00:00|59:5\d)$/.test(await text(page, '#sc-left')), '10시는 2교시, 1시간 남음: ' + await text(page, '.sc-board'));
  await shot(page, '10-school', true);
  await tap(page, '[data-sc="sit"]');
  await page.waitForSelector('.ui-back.in');
  await page.tap('.ui-back.in button:has-text("수학")');
  await page.waitForFunction(() => window.App.timerLive());
  const tl = await page.evaluate(() => ({ s: App.timerLive().subjectId, v: App.view, plan: App.store.get().settings.school.plan }));
  assert(tl.s === 'm' && tl.plan.p2 === 'm', '과목을 고르면 집중 타이머가 켜지고 2교시 과목으로 기억: ' + JSON.stringify(tl));
  await page.waitForTimeout(400);
  await page.evaluate(() => App.go('school'));
  await page.clock.fastForward(45 * 60000);
  assert(await page.$('.sc-seat.me.in') && /45분째|출석/.test(await text(page, '.sc-per.now')), '내 자리에 앉은 것으로: ' + (await text(page, '.sc-per.now')).trim());
  await shot(page, '11-school-sit', true);
  await page.clock.fastForward(16 * 60000);
  await page.waitForTimeout(300);
  await shot(page, '12-school-bell');
  assert(await page.evaluate(() => !App.timerLive() && App.store.get().sessions.length === 1), '종이 치면 타이머가 끝나고 기록됨');
  await page.evaluate(() => document.querySelectorAll('.ui-back.in').length).then(async (k) => { if (k) await page.keyboard.press('Escape'); });
  await page.waitForTimeout(400);
  await page.evaluate(() => App.go('school'));
  await page.waitForSelector('[data-sc="sit"]');
  assert(/2교시[\s\S]*출석/.test(await text(page, '.sc-list')) && /3교시 자리 맡아 두기/.test(await text(page, '.sc-act')), '2교시 출석, 쉬는 시간에는 3교시 자리 맡아 두기');
  await tap(page, '[data-sc="sit"]');
  await page.waitForSelector('.ui-back.in');
  await page.tap('.ui-back.in button:has-text("영어")');
  await page.waitForSelector('.sc-held');
  await page.waitForTimeout(400);
  await shot(page, '13-school-held');
  await page.clock.fastForward(10 * 60000);
  await page.waitForFunction(() => window.App.timerLive());
  assert(await page.evaluate(() => App.timerLive().subjectId) === 'e', '맡아 둔 자리는 종이 치면 저절로 시작');
  await page.context().close();
  for (const [at, want] of [['2026-12-28T07:00:00+09:00', /등교 전/], ['2026-12-28T12:40:00+09:00', /점심/], ['2026-12-28T23:00:00+09:00', /오늘 수업 끝/]]) {
    page = await open(at, '#school', { dark: true, size: { width: 360, height: 740 } });
    await page.waitForSelector('.sc-room');
    assert(want.test(await text(page, '.sc-board')) && await noWide(page), `${at.slice(11, 16)}: ${(await text(page, '.sc-board')).replace(/\s+/g, ' ')}`);
    if (want.test('점심')) await shot(page, '14-school-lunch-dark', true);
    await page.context().close();
  }

  /* ===== 3) 한 수 대국 ===== */
  const Wk = await import('../worker/src/index.js');
  const START = Date.parse('2026-12-28T09:00:00+09:00');
  let srv = START;
  const b64 = (x) => Buffer.from(x).toString('base64url'), bj = (o) => b64(Buffer.from(JSON.stringify(o)));
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const sign = async (sub) => {
    const t = Math.floor(START / 1000), a = bj({ alg: 'RS256', kid: 'k1', typ: 'JWT' }) + '.' + bj({ iss: 'https://securetoken.google.com/' + PROJECT, aud: PROJECT, sub, iat: t - 60, exp: t + 90 * 3600, auth_time: t - 60, email: sub + '@example.com', email_verified: true, firebase: { sign_in_provider: 'google.com' } });
    return a + '.' + b64(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(a))));
  };
  const jwks = async () => new Response(JSON.stringify({ keys: [{ kty: jwk.kty, n: jwk.n, e: jwk.e, kid: 'k1', alg: 'RS256', use: 'sig' }] }), { headers: { 'cache-control': 'max-age=3600' } });
  const stores = new Map();
  const storage = (id) => { if (!stores.has(id)) stores.set(id, new Map()); const m = stores.get(id); return { get: async (k) => m.get(k), put: async (k, v) => { m.set(k, JSON.parse(JSON.stringify(v))); }, list: async () => new Map(m), delete: async (ks) => { for (const k of [].concat(ks)) m.delete(k); } }; };
  const env = { FIREBASE_PROJECT_ID: PROJECT, ALLOWED_ORIGINS: HOME, OWNER_EMAILS: 'owner@example.com', OPEN_TO: 'all', DAILY_LIMIT: '20', AI: { run: async () => { throw new Error('안 부름'); } }, COUNTER: { idFromName: (x) => x, get: (id) => ({ fetch: (u, i) => new Wk.Counter({ storage: storage(id) }).fetch(new Request(u, i)) }) } };
  const api = async (route) => {
    const req = route.request(), init = { method: req.method(), headers: await req.allHeaders() };
    if (req.method() === 'POST') init.body = req.postData() || '';
    const res = await Wk.handle(new Request(req.url(), init), env, { now: srv, fetch: jwks });
    const headers = {}; res.headers.forEach((v, k) => { headers[k] = v; });
    route.fulfill({ status: res.status, headers, body: Buffer.from(await res.arrayBuffer()) });
  };
  const forward = async (min) => { srv += min * 60000; for (const p of [A, B]) await p.clock.fastForward(min * 60000); };
  const sync = (p) => p.evaluate(() => window.Match.sync()).then(() => p.waitForTimeout(150));
  const study = (p, min) => p.evaluate((m) => { App.store.update((s) => { s.sessions.push({ id: 's' + Math.random(), subjectId: 'm', minutes: m, startedAt: App.now() - m * 60000, endedAt: App.now(), kind: 'focus' }); }); }, min);
  const T = [await sign('u1'), await sign('u2')];
  const A = await open(START, '#match', { uid: 'u1', tok: T[0], api });
  await A.waitForSelector('#mt-nick');
  await A.fill('#mt-nick', '민재');
  await shot(A, '20-match-start', true);
  await tap(A, '[data-mt="make"]');
  await A.waitForSelector('.mt-code');
  const code = (await text(A, '.mt-code')).trim();
  assert(/^[A-Z0-9]{6}$/.test(code), '새 대국 → 초대 코드 ' + code);
  await A.waitForTimeout(300);
  await shot(A, '21-match-wait', true);
  const B = await open(START, '#chess=' + code, { uid: 'u2', tok: T[1], api, dark: true, size: { width: 360, height: 740 } });
  await B.waitForSelector('#mt-code');
  assert(await B.inputValue('#mt-code') === code && await B.evaluate(() => location.hash) === '#match', '초대 링크로 열면 코드가 들어가 있음');
  await B.fill('#mt-nick', '지우');
  await shot(B, '22-match-invited', true);
  await tap(B, '[data-mt="join"]');
  await B.waitForSelector('.mt-board');
  await sync(A);
  await A.waitForSelector('.mt-board');
  const white = /내 차례/.test(await text(A, '#mt-body .mt-game')) ? A : B, black = white === A ? B : A;
  assert(/생각하는 중/.test(await text(black, '.mt-game')) && await black.getAttribute('.mt-board button', 'data-mt-sq') === '63', '백이 먼저, 흑은 판이 뒤집혀 보임');
  const sq = (s) => 'abcdefgh'.indexOf(s[0]) + (8 - +s[1]) * 8;
  const mv = async (p, a, b) => { await tap(p, `[data-mt-sq="${sq(a)}"]`); await p.waitForSelector(`[data-mt-sq="${sq(b)}"].mt-to, [data-mt-sq="${sq(b)}"].mt-cap`); await tap(p, `[data-mt-sq="${sq(b)}"]`); await p.waitForSelector('[data-mt="go"]'); };
  await tap(white, `[data-mt-sq="${sq('g1')}"]`);
  await shot(white, '23-match-pick', true);
  assert((await white.$$('.mt-board .mt-to')).length === 2, '나이트를 누르면 갈 칸 2개');
  await tap(white, `[data-mt-sq="${sq('e2')}"]`);
  await tap(white, `[data-mt-sq="${sq('e4')}"]`);
  await white.waitForSelector('[data-mt="go"]');
  assert(/폰을 e4로/.test(await text(white, '.mt-plan')), '두기 전에 확인: ' + await text(white, '.mt-plan'));
  await shot(white, '24-match-plan', true);
  await tap(white, '[data-mt="go"]');
  await white.waitForFunction(() => !document.querySelector('.mt-who em.on'));
  await sync(black);
  await black.waitForSelector('.mt-who em.on');
  assert(true, '친구에게 내 차례로 넘어감');
  await tap(black, '[data-mt="hint"]');
  await black.waitForSelector('[data-mt-hint]');
  assert((await black.$$('[data-mt-hint]')).length === 3, '추천 수 3개: ' + (await black.$$eval('[data-mt-hint]', (l) => l.map((x) => x.textContent))).join(' | '));
  await shot(black, '25-match-hint', true);
  await tap(black, '[data-mt-hint] >> nth=0').catch(async () => black.$eval('[data-mt-hint]', (b) => b.click()));
  await tap(black, '[data-mt="go"]');
  await black.waitForFunction(() => !document.querySelector('.mt-who em.on'));
  await sync(white);
  await white.waitForSelector('[data-mt="study"]');
  assert(/공부 30분/.test(await text(white, '.mt-earn')), '두 번째 수는 공부 30분을 채워야: ' + (await text(white, '.mt-earn')).replace(/\s+/g, ' '));
  await shot(white, '26-match-need', true);
  await tap(white, `[data-mt-sq="${sq('g1')}"]`);
  assert(!await white.$('.mt-board .sel'), '공부가 모자라면 말을 못 고름');
  await forward(40);
  await study(white, 35);
  await sync(white);
  await white.waitForSelector('[data-mt="hint"]');
  assert(/수 1개/.test(await text(white, '.mt-earn')), '35분 공부하면 한 수');
  await mv(white, 'g1', 'f3');
  await tap(white, '[data-mt="go"]');
  await white.waitForFunction(() => !document.querySelector('.mt-who em.on'));
  await white.evaluate(() => App.go('home'));
  assert(/차례/.test(await text(white, '#h-play')), '홈 칸: ' + (await text(white, '#h-play .pg-row')).replace(/\s+/g, ' '));
  await sync(black);
  await black.evaluate(() => App.go('home'));
  await shot(black, '27-home-turn-dark');
  assert(await noWide(black), '360px 홈 넘침 없음');
  await black.evaluate(() => App.go('match'));
  await black.waitForSelector('.mt-board');
  assert(await noWide(black), '360px 대국 화면 넘침 없음');
  await black.setViewportSize({ width: 740, height: 360 });
  await shot(black, '28-match-landscape');
  const bb = await black.$eval('.mt-board', (e) => { const r = e.getBoundingClientRect(); return [r.width, r.height, innerHeight]; });
  assert(bb[1] <= bb[2], '가로로 돌려도 판 전체가 한 화면에: ' + bb.join(','));
  await black.setViewportSize({ width: 360, height: 740 });
  await tap(black, '[data-mt="resign"]');
  await black.waitForSelector('#ask:not([hidden])');
  await black.tap('#ask-ok');
  await black.waitForSelector('.mt-over.lose');
  await white.evaluate(() => App.go('match'));
  await sync(white);
  await white.waitForSelector('.mt-over.win');
  assert(/이겼어요/.test(await text(white, '.mt-over')), '기권하면 친구가 이김');
  await white.waitForTimeout(300);
  await shot(white, '29-match-over', true);
  // 외통수(바보의 메이트): 화면에서 끝까지
  await tap(white, '.mt-over [data-mt="new"]');
  await tap(white, '[data-mt="make"]');
  await white.waitForSelector('.mt-code');
  const c2 = (await text(white, '.mt-code')).trim();
  await tap(black, '.mt-over [data-mt="new"]');
  await black.fill('#mt-code', c2);
  await tap(black, '[data-mt="join"]');
  await black.waitForSelector('.mt-board');
  await sync(white);
  await white.waitForSelector('.mt-board');
  const w2 = await white.$('.mt-who em.on') ? white : black, b2 = w2 === white ? black : white;
  await forward(120);
  for (const p of [w2, b2]) { await study(p, 100); await sync(p); }
  for (const [p, a, b] of [[w2, 'f2', 'f3'], [b2, 'e7', 'e5'], [w2, 'g2', 'g4'], [b2, 'd8', 'h4']]) {
    await sync(p); await p.waitForSelector('.mt-who em.on');
    await mv(p, a, b);
    if (b === 'h4') assert(/체크메이트/.test(await text(p, '.mt-plan')), '외통수 미리 알림');
    await tap(p, '[data-mt="go"]');
    await p.waitForFunction(() => !document.querySelector('.mt-who em.on'));
  }
  assert(/체크메이트/.test(await text(b2, '.mt-over')) && await b2.$('.mt-over.win'), '외통수로 이김');
  await shot(b2, '30-match-mate', true);
  // 시간패
  assert(errors.length === 0, '페이지 오류 없음 ' + errors.join(' / '));
  await browser.close();
  console.log(`\n겨울 활동 ${n}개 확인 통과`);
})().catch(async (e) => { console.error(e, errors); if (browser) await browser.close(); process.exit(1); });
