// 계정 동기화 테스트: 가짜 Firebase(로그인·Firestore)로 두 기기 사이 동기화를 확인한다
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const docs = {}; // 가짜 Firestore 저장소 (두 기기가 공유)
const users = {}; // email → { uid, pass }
let hold = false; // true면 저장 요청은 받아 두고 답을 보내지 않는다 (아이폰이 올리는 도중에 앱을 멈춘 것처럼)
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/__fake/')) {
    let body = ''; req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
      const q = JSON.parse(body || '{}');
      if (u.pathname === '/__fake/signup') { if (users[q.email]) return send(400, { code: 'auth/email-already-in-use' }); users[q.email] = { uid: 'u' + Object.keys(users).length, pass: q.pass }; return send(200, { uid: users[q.email].uid, email: q.email }); }
      if (u.pathname === '/__fake/login') { const x = users[q.email]; if (!x || x.pass !== q.pass) return send(400, { code: 'auth/invalid-credential' }); return send(200, { uid: x.uid, email: q.email }); }
      if (u.pathname === '/__fake/get') return send(200, { doc: docs[q.id] || null });
      if (u.pathname === '/__fake/set') { docs[q.id] = q.data; if (hold) return; return send(200, {}); }
      send(404, {});
    });
    return;
  }
  let p = decodeURIComponent(u.pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  let body = fs.readFileSync(file);
  if (p === '/js/cloud.js') body = body.toString();
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  res.end(body);
});

const FAKE = `
(function(){
  const post = (p, b) => fetch('/__fake/' + p, { method: 'POST', body: JSON.stringify(b) }).then(async (r) => { const j = await r.json(); if (!r.ok) { const e = new Error(j.code); e.code = j.code; throw e; } return j; });
  let cur = null; const subs = [];
  const setUser = (u) => { cur = u; try { localStorage.setItem('fakeUser', JSON.stringify(u)); } catch (e) {} subs.forEach((f) => f(u)); };
  try { cur = JSON.parse(localStorage.getItem('fakeUser')); } catch (e) {}
  const auth = {
    onAuthStateChanged(f) { subs.push(f); setTimeout(() => f(cur), 0); },
    getRedirectResult: async () => null,
    signInWithPopup: async () => setUser({ uid: 'g1', email: 'student@gmail.com' }),
    createUserWithEmailAndPassword: async (email, pass) => setUser(await post('signup', { email, pass })),
    signInWithEmailAndPassword: async (email, pass) => setUser(await post('login', { email, pass })),
    signOut: async () => setUser(null),
    sendPasswordResetEmail: async () => {},
  };
  const authFn = () => auth; authFn.GoogleAuthProvider = function () { this.setCustomParameters = () => {}; };
  const doc = (id) => ({
    get: async () => { const r = await post('get', { id }); return { exists: !!r.doc, data: () => r.doc }; },
    set: async (data) => post('set', { id, data }),
    onSnapshot(cb) { let last = null; const t = setInterval(async () => { const r = await post('get', { id }); const s = JSON.stringify(r.doc); if (r.doc && s !== last) { if (last !== null) cb({ exists: true, data: () => r.doc, metadata: { hasPendingWrites: false } }); } last = s; }, 300); return () => clearInterval(t); },
  });
  window.firebase = { apps: [], initializeApp() { this.apps.push(1); }, auth: authFn, firestore: () => ({ enablePersistence: async () => {}, collection: () => ({ doc }) }) };
})();`;

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const assert = (c, msg) => { if (!c) throw new Error('실패: ' + msg); console.log('ok -', msg); };
  const browser = await chromium.launch();
  const errors = [];
  async function device() {
    const ctx = await browser.newContext();
    await ctx.route('https://www.gstatic.com/firebasejs/**', (r) => r.fulfill({ contentType: 'text/javascript', body: r.request().url().includes('app-compat') ? FAKE : '' }));
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
    return p;
  }

  // 기기 A: 이메일로 가입 → 기록이 계정에 올라감
  const a = await device();
  await a.goto(base + '#account');
  assert(await a.isVisible('#acc-google') && await a.isVisible('#acc-form'), '로그인 화면 보임');
  await a.evaluate(() => App.store.update((s) => s.tasks.push({ id: 'x1', title: '수학 1단원', done: false })));
  await a.fill('#acc-email', 'me@test.com'); await a.fill('#acc-pass', 'secret12');
  await a.click('#acc-form [data-mode="signup"]');
  await a.waitForFunction(() => /me@test.com 로그인됨/.test(document.querySelector('#acc-status').textContent));
  await a.waitForFunction(() => Cloud.meta.remoteAt && !Cloud.meta.dirty);
  assert(await a.evaluate(() => document.querySelector('#account-btn').classList.contains('on') && /me 님/.test(document.querySelector('#acc-title').textContent)), '로그인하면 계정 아이콘·이름 표시');
  assert(JSON.parse(docs.u0.data).tasks[0].title === '수학 1단원', '가입하면 기록이 계정에 저장됨');

  // 같은 이메일로 또 가입하면 안내
  const b = await device();
  await b.goto(base + '#account');
  await b.fill('#acc-email', 'me@test.com'); await b.fill('#acc-pass', 'secret12');
  await b.click('#acc-form [data-mode="signup"]');
  await b.waitForFunction(() => /이미 가입된/.test(document.querySelector('#toast').textContent));
  assert(true, '중복 가입 안내');
  await b.fill('#acc-pass', 'wrong999'); await b.click('#acc-form [data-mode="login"]');
  await b.waitForFunction(() => /맞지 않아요/.test(document.querySelector('#toast').textContent));
  assert(true, '틀린 비밀번호 안내');

  // 기기 B: 로그인하면 A의 기록을 받음
  await b.fill('#acc-pass', 'secret12'); await b.click('#acc-form [data-mode="login"]');
  await b.waitForFunction(() => App.store.get().tasks.some((t) => t.title === '수학 1단원'));
  assert(true, '다른 기기에서 로그인하면 기록을 받아 옴');

  // A에서 바꾸면 B에 자동으로 나타남
  await a.evaluate(() => App.store.update((s) => s.tasks.push({ id: 'x2', title: '영어 단어', done: false })));
  await b.waitForFunction(() => App.store.get().tasks.some((t) => t.title === '영어 단어'), null, { timeout: 15000 });
  assert(true, '한 기기에서 바꾸면 다른 기기에 자동 반영');

  // B 다시 열어도 로그인 유지
  await b.reload();
  await b.waitForFunction(() => /로그인됨/.test(document.querySelector('#acc-status').textContent));
  assert(true, '다시 열어도 로그인 유지');

  // 로그아웃: 바꾼 직후 바로 로그아웃해도 그 변경은 계정에 올라간다
  await b.evaluate(() => App.store.update((s) => s.tasks.push({ id: 'x3', title: '로그아웃 직전에 적은 일', done: false })));
  await b.click('#acc-logout'); await b.click('#ask-ok');
  await b.waitForFunction(() => !document.querySelector('#acc-out').hidden);
  assert(Object.values(docs).some((d) => d && String(d.data).includes('로그아웃 직전에 적은 일')), '바꾼 직후 로그아웃해도 그 변경이 계정에 저장됨');
  assert(await b.evaluate(() => App.store.get().tasks.length) === 3, '로그아웃해도 이 기기 기록은 남음');
  assert(await b.evaluate(() => !JSON.parse(localStorage.getItem('studypromotion.cloud') || '{}').uid), '로그아웃하면 연결 정보가 지워짐');

  // 구글 로그인 버튼
  const c = await device();
  await c.goto(base + '#account');
  await c.click('#acc-google');
  await c.waitForFunction(() => /student@gmail.com 로그인됨/.test(document.querySelector('#acc-status').textContent));
  await c.waitForFunction(() => Cloud.meta.remoteAt);
  assert(docs.g1, '구글 로그인 후 계정에 저장');

  // 이 기기에도 기록이 있고 계정에도 기록이 있으면: 어느 쪽을 쓸지 버튼에 그대로 적혀 있고, 꼭 골라야 한다
  const d = await device();
  await d.goto(base + '#account');
  await d.evaluate(() => App.store.update((s) => s.tasks.push({ id: 'local1', title: '이 기기에서 적은 일', done: false })));
  await d.fill('#acc-email', 'me@test.com'); await d.fill('#acc-pass', 'secret12');
  await d.click('#acc-form [data-mode="login"]');
  await d.waitForSelector('#ask:not([hidden])');
  const choice = await d.evaluate(() => ({ msg: document.querySelector('#ask-msg').textContent, ok: document.querySelector('#ask-ok').textContent, cancel: document.querySelector('#ask-cancel').textContent }));
  assert(choice.ok === '계정 기록 불러오기' && choice.cancel === '이 기기 기록 올리기' && !/취소를 누르면/.test(choice.msg), "기록 고르기 창의 버튼에 하는 일이 적혀 있음 (전에는 '확인'/'취소')");
  await d.keyboard.press('Escape');
  assert(await d.isVisible('#ask'), 'Esc로 닫히지 않음 (실수로 계정 기록을 덮어쓰지 않게)');
  await d.click('#ask-ok');
  await d.waitForFunction(() => App.store.get().tasks.some((t) => t.title === '수학 1단원'));
  assert(!(await d.evaluate(() => App.store.get().tasks.some((t) => t.id === 'local1'))), '계정 기록 불러오기를 고르면 계정 기록으로 바뀜');

  // 4.7.1 (안준형 님 신고, 아이폰 설치 앱): 바꾼 직후 화면을 끄면 계정에 올리는 도중에 앱이 멈추고, 아이폰이 앱을 꺼 버린다.
  // 다시 열면 앱이 꺼진 동안 끝난 집중 타이머가 조용히 기록되는데, 전에는 자기가 올린 계정 기록을 다른 기기 것으로 보고
  // '어느 쪽 기록을 쓸까요?'를 물었고 '계정 기록 불러오기'를 고르면 그 타이머 기록이 지워졌다
  {
    const ictx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ictx.route('https://www.gstatic.com/firebasejs/**', (r) => r.fulfill({ contentType: 'text/javascript', body: r.request().url().includes('app-compat') ? FAKE : '' }));
    let ip = await ictx.newPage(); ip.on('pageerror', (e) => errors.push(e.message));
    await ip.goto(base + '#account');
    await ip.evaluate(() => App.store.update((s) => s.tasks.push({ id: 'jh1', title: '국어 문학', done: false })));
    await ip.fill('#acc-email', 'phone@test.com'); await ip.fill('#acc-pass', 'secret12');
    await ip.click('#acc-form [data-mode="signup"]');
    await ip.waitForFunction(() => Cloud.meta.remoteAt && !Cloud.meta.dirty);
    const uid = await ip.evaluate(() => Cloud.meta.uid);
    // 집중 시간을 1분으로 고르고(기록이 바뀜) 바로 시작 → 곧바로 화면 끔
    await ip.goto(base + '#timer');
    await ip.waitForFunction(() => window.App && window.Cloud && Cloud.user);
    await ip.tap('#len-chips [data-len-edit]'); await ip.fill('#len-input', '1'); await ip.tap('#len-chips button[type=submit]');
    await ip.tap('#timer-start');
    hold = true;
    await ip.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    await ip.waitForTimeout(600);
    const stale = await ip.evaluate(() => JSON.parse(localStorage.getItem('studypromotion.cloud')));
    assert(docs[uid].updatedAt !== stale.remoteAt && stale.dirty && JSON.parse(docs[uid].data).settings.focusMin === 1, '화면을 끄는 순간 올린 기록은 계정에 들어갔지만, 앱은 답을 못 받아 시각을 못 적음');
    await ip.close(); // 아이폰이 앱을 꺼 버림
    hold = false;
    // 1분 넘게 지나 다시 엶
    await ictx.addInitScript(() => { try { const t = JSON.parse(localStorage.getItem('studypromotion.timer')); if (t && t.running) { t.endAt = Date.now() - 60000; localStorage.setItem('studypromotion.timer', JSON.stringify(t)); } } catch (e) { /* 무시 */ } });
    ip = await ictx.newPage(); ip.on('pageerror', (e) => errors.push(e.message));
    await ip.goto(base);
    await ip.waitForFunction(() => window.Cloud && Cloud.meta.remoteAt && !Cloud.syncing && !Cloud.meta.dirty, null, { timeout: 8000 });
    await ip.waitForTimeout(400);
    const after = await ip.evaluate(() => ({ ask: !document.querySelector('#ask').hidden, focus: App.store.get().sessions.filter((x) => /^focus-/.test(x.id)).map((x) => x.minutes) }));
    assert(!after.ask && after.focus.join() === '1', "다시 열면 '어느 쪽 기록을 쓸까요?'를 묻지 않고, 앱이 꺼진 동안 끝난 집중 1분이 남음");
    assert(JSON.parse(docs[uid].data).sessions.some((x) => /^focus-/.test(x.id) && x.minutes === 1), '그 기록이 계정에도 올라감');
    await ictx.close();
  }

  assert(errors.length === 0, '페이지 오류 없음 ' + errors.join(' | '));
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
