// 업데이트 이야기 #2 겨울 컷씬(cutscene/winter.html) 눌러 보기: 두 편(업데이트 편, ?ed=new 새로 설치한 분 편)
//  1) 폰 세로·작은 폰·가로·태블릿에서 시작 → 소리 끄기·켜기 → 건너뛰기 → 끝 화면 → 다시 보기 → 끝에서 멈춤, 단추 44px 이상
//  2) 장면마다 그리기 부담(삼각형·그리기 호출)이 정한 만큼 안, 숫자가 깨지지 않음(NaN)
//  3) 겹침 없음: 0.05초마다 캐릭터(몸·머리·손)가 방의 벽·바닥·침대·머리판·책상·달력 속으로 들어가지 않음
//  4) 소리: 소리 일정이 비어 있지 않고 오프라인으로 만든 소리가 너무 크지 않음
// 실행: node tests/winter-cutscene.e2e.js   (저장소 루트를 띄운다)
const { chromium } = require('playwright');
const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const b = await chromium.launch();
  for (const ed of ['up', 'new']) {
    const q = ed === 'new' ? '?ed=new' : '';
    for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 844, height: 390 }, { width: 768, height: 1024 }]) {
      const p = await b.newPage({ viewport: vp, hasTouch: true });
      const errs = [];
      p.on('pageerror', (e) => errs.push(String(e)));
      await p.goto(BASE + '/cutscene/winter.html' + q);
      await p.waitForFunction(() => window.Cutscene && window.CutsceneScene);
      const dur = await p.evaluate(() => window.CutsceneScene.duration);
      await p.waitForTimeout(400);
      let s = await p.evaluate(() => window.Cutscene.state());
      assert.strictEqual(s.playing, false, '누르기 전엔 재생하지 않음');
      await p.touchscreen.tap(vp.width / 2, vp.height / 2);
      await p.waitForTimeout(700);
      s = await p.evaluate(() => window.Cutscene.state());
      assert.ok(s.playing && s.t > 0.2, '누르면 재생: ' + JSON.stringify(s));
      assert.deepStrictEqual(s.buttons.sort(), ['skip', 'sound'], '재생 중 단추: 소리, 건너뛰기');
      const sizes = await p.$$eval('.hit', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.id, Math.round(r.width), Math.round(r.height), Math.round(r.left), Math.round(r.right)]; }));
      for (const [id, w, h, l, r] of sizes) {
        assert.ok(w >= 44 && h >= 44, `${id} 단추가 44px보다 작음 ${w}x${h}`);
        assert.ok(l >= 0 && r <= vp.width, `${id} 단추가 화면 밖 ${l}~${r}`);
      }
      await p.click('.hit[data-id="sound"]');
      assert.strictEqual((await p.evaluate(() => window.Cutscene.state())).muted, true, '소리 끄기');
      await p.click('.hit[data-id="sound"]');
      assert.strictEqual((await p.evaluate(() => window.Cutscene.state())).muted, false, '소리 켜기');
      await p.click('.hit[data-id="skip"]');
      await p.waitForTimeout(900);
      s = await p.evaluate(() => window.Cutscene.state());
      const END = await p.evaluate(() => window.CutsceneScene.SHOT.END);
      assert.ok(s.t >= END, '건너뛰기 → 끝 화면: ' + s.t);
      assert.ok(s.buttons.includes('replay') && !s.buttons.includes('skip') && !s.buttons.includes('ot'), '끝 화면 단추(앱 밖에서는 다시 보기만): ' + s.buttons);
      await p.click('.hit[data-id="replay"]');
      await p.waitForTimeout(500);
      s = await p.evaluate(() => window.Cutscene.state());
      assert.ok(s.playing && s.t < 2, '다시 보기 → 처음부터: ' + s.t);
      await p.evaluate((d) => window.Cutscene.play(d - 0.5), dur);
      await p.waitForTimeout(1200);
      s = await p.evaluate(() => window.Cutscene.state());
      assert.ok(!s.playing && Math.abs(s.t - dur) < 0.01 && s.buttons.includes('replay'), '끝에서 멈춤: ' + JSON.stringify(s));
      assert.deepStrictEqual(errs, [], '페이지 오류');
      console.log(`ok ${ed} ${vp.width}x${vp.height}: 시작·소리·건너뛰기·다시 보기·끝 (${dur}초)`);
      await p.close();
    }
    // 장면마다 그리기 부담과 깨진 숫자
    {
      const p = await b.newPage({ viewport: { width: 390, height: 844 } });
      await p.goto(BASE + '/cutscene/winter.html?still' + (q ? '&ed=new' : ''));
      await p.waitForFunction(() => window.Cutscene && window.CutsceneScene);
      const r = await p.evaluate(() => {
        const S = window.CutsceneScene, out = [];
        for (let t = 0; t <= S.duration; t += 0.5) {
          const st = window.Cutscene.renderAt(t).stats;
          out.push({ t, tris: st.tris, calls: st.calls });
        }
        const nan = [];
        // 숫자가 NaN·무한이 된 곳 (손을 이불 속에 숨길 때의 null은 일부러)
        const broken = (v) => (typeof v === 'number' ? !Number.isFinite(v) : Array.isArray(v) ? v.some(broken) : v && typeof v === 'object' ? Object.values(v).some(broken) : false);
        if (S.poseRoom) for (let t = 0; t <= S.duration; t += 0.1) { if (broken(S.poseRoom(t))) nan.push(t.toFixed(1)); }
        if (S.poseTrack) for (let u = 0; u <= 1; u += 0.02) { if (broken(S.poseTrack(u))) nan.push('길 ' + u.toFixed(2)); }
        return { out, nan };
      });
      const maxTris = Math.max(...r.out.map((x) => x.tris)), maxCalls = Math.max(...r.out.map((x) => x.calls));
      assert.ok(maxTris < 90000 && maxCalls < 90, `그리기 부담: 삼각형 최대 ${maxTris}, 호출 최대 ${maxCalls}`);
      assert.ok(r.out.every((x) => x.tris > 500), '모든 장면이 그려짐');
      assert.deepStrictEqual(r.nan.slice(0, 5), [], '자세 숫자가 깨진 순간');
      console.log(`ok ${ed} 그리기 부담: 삼각형 최대 ${maxTris}, 호출 최대 ${maxCalls}`);
      // 소리
      const peak = await p.evaluate(() => window.Cutscene.renderAudio().then((a) => a.peak));
      assert.ok(peak > 0.05 && peak <= 1, '소리 크기 ' + peak);
      console.log(`ok ${ed} 소리 최고 ${peak.toFixed(2)}`);
      await p.close();
    }
  }
  // 겹침 없음 (업데이트 편의 방 장면 A~D)
  {
    const q = await b.newPage({ viewport: { width: 390, height: 844 } });
    await q.goto(BASE + '/cutscene/winter.html?still');
    await q.waitForFunction(() => window.CutsceneScene && window.WinterSets);
    const r = await q.evaluate(() => {
      const S = window.CutsceneScene, M4 = window.Vox3D.M4, Pawn = window.Pawn, WS = window.WinterSets;
      const R = WS.ROOM, B = WS.BED, D = WS.DESK, C = WS.CAL;
      const dummy = { body: 'body', head: 'head', hand: 'hand', point: 'hand', thumb: 'hand', sweat: 'x', eyes: { normal: 'x' }, mouths: { closed: 'x' }, blush: 'x', gear: {} };
      const shapes = { body: [[-3, 0, -3, 3, 1, 3], [-2, 1, -2, 2, 2, 2], [-1, 2, -1, 1, 4, 1], [-3, 4, -3, 3, 5, 3]], head: [[-3, 0, -3, 3, 5, 3]], hand: [[0, 0, 0, 1, 1, 1]] };
      const pts = (bx, n = 4) => { const o = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) for (let k = 0; k <= n; k++) o.push([bx[0] + (bx[3] - bx[0]) * i / n, bx[1] + (bx[4] - bx[1]) * j / n, bx[2] + (bx[5] - bx[2]) * k / n]); return o; };
      const tol = 0.2; // 닿는 것은 괜찮고, 파고드는 것만
      const inBox = (w, x0, x1, y0, y1, z0, z1) => w[0] > x0 + tol && w[0] < x1 - tol && w[1] > y0 + tol && w[1] < y1 - tol && w[2] > z0 + tol && w[2] < z1 - tol;
      const hitsOf = (w) => {
        const h = [];
        if (w[2] < -R.back - tol) h.push('뒷벽');
        if (w[0] < -R.left - tol) h.push('왼벽');
        if (w[1] < -tol) h.push('바닥');
        if (inBox(w, B.x0, B.x1 + 1, 0, 7, B.z0, B.z1 + 1)) h.push('침대');
        if (inBox(w, B.x0, B.x1 + 1, 0, 8, B.z0 + 10, B.z1 + 1)) h.push('이불');
        if (inBox(w, B.x0 + 4, B.x1 - 3, 0, 9, B.z0 + 1, B.z0 + 7)) h.push('베개');
        if (inBox(w, B.x0, B.x1 + 1, 0, 16, -R.back, -R.back + 2)) h.push('머리판');
        if (inBox(w, D.x0, D.x1 + 1, D.top - 1, D.top, D.z0, D.z1 + 1)) h.push('책상');
        if (inBox(w, C.x0, C.x1 + 1, C.y0, C.y1 + 3, -R.back - 1, -R.back + 1)) h.push('달력');
        return h;
      };
      const bad = [];
      let n = 0;
      for (let t = S.SHOT.A; t < S.SHOT.E; t += 0.05) {
        n++;
        const pose = S.poseRoom(t), seen = new Set();
        for (const it of Pawn.items(dummy, pose)) {
          if (!shapes[it.mesh]) continue;
          for (const bx of shapes[it.mesh]) for (const p of pts(bx)) for (const h of hitsOf(M4.apply(it.m, p))) seen.add(it.mesh + '→' + h);
        }
        if (seen.size) bad.push(t.toFixed(2) + 's ' + [...seen].join(','));
      }
      return { bad, n };
    });
    assert.deepStrictEqual(r.bad.slice(0, 8), [], '겹치는 순간 ' + r.bad.length + '번');
    console.log(`ok 겹침 없음 (방 장면 0.05초마다 ${r.n}장면)`);
    await q.close();
  }
  await b.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
