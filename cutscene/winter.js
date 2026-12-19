// 컷씬 #2 "눈 속에 묻힌 방학" (5.0 겨울방학 모드·겨울 시즌)
//  업데이트 편: 방학식 날 신남 → 시험이 없어 텅 빈 홈 → 꿈: 눈에 파묻힌 채 개학 → 번뜩 '한 칸씩' → 눈 덮인 체스 길 승급 → 모두 함께 3월 1일까지
//  ?ed=new: 새로 설치한 사람용 '기본 + 겨울' 편 (앞부분이 앱 기본 소개, 뒷부분 E·F·끝 화면은 같음)
// 모든 그림은 시간 t의 함수다 (renderAt(t)가 늘 같은 그림을 낸다).
(function (global) {
  'use strict';
  const { M4, E, buildMesh, boxesToArray, Vox } = global.Vox3D;
  const { seg, clamp, lerp, lerp3, inOut, rand } = E;
  const back = E.back;
  const WS = global.WinterSets;

  const INK = '#1c1f26', PAPER = '#fffdf8', TEAL = '#04becd', TEAL_TEXT = '#058a96', CORAL = '#e8505b', MUTED = '#4f545b', GOLD = '#ffd23f';
  const ED = global.location && /[?&]ed=new\b/.test(global.location.search) ? 'new' : 'up';

  // 장면 시각. E(승급)부터는 두 편이 같은 장면을 쓴다 (E 기준 상대 시각으로 그림)
  const SHOTS = {
    up: { title: 0, A: 3.0, B: 8.0, C: 13.0, D: 18.5, E: 21.5, F: 27.5, END: 31.5, DUR: 34 },
    new: { title: 0, N1: 3.0, N2: 8.5, N3: 13.0, BR: 17.0, E: 20.0, F: 26.0, END: 30.0, DUR: 32.5 },
  };
  const SHOT = SHOTS[ED];
  const DUR = SHOT.DUR;
  const SUBS = ED === 'up' ? [
    { t0: 3.3, t1: 7.8, text: '드디어\n[겨울방학]이에요!' },
    { t0: 8.3, t1: 12.8, text: '그런데 시험이 없으니\n할 게 {안 보여요}' },
    { t0: 13.4, t1: 18.2, text: '정신 차려 보니\n벌써 {개학}…?!' },
    { t0: 18.9, t1: 21.3, text: '…이번 방학은\n[한 칸씩] 가 보자!' },
    { t0: SHOT.E + 0.5, t1: SHOT.F - 0.2, text: '공부한 시간만큼\n[퀸]까지 승급해요' },
    { t0: SHOT.F + 0.3, t1: SHOT.END - 0.2, text: '모두 같은 [겨울 시즌]\n3월 1일까지 함께!' },
  ] : [
    { t0: 3.3, t1: 8.3, text: '공부한 범위만큼\n[한 칸씩] 전진해요' },
    { t0: 8.8, t1: 12.8, text: '타이머로 재면\n공부 시간이 [쌓여요]' },
    { t0: 13.3, t1: 16.8, text: '끝 칸에 닿으면\n[퀸]으로 승급!' },
    { t0: 17.3, t1: 19.8, text: '그리고 지금은\n[겨울 시즌]!' },
    { t0: SHOT.E + 0.5, t1: SHOT.F - 0.2, text: '방학에 공부한 시간만큼\n시즌 등급이 올라가요' },
    { t0: SHOT.F + 0.3, t1: SHOT.END - 0.2, text: '모두 같은 [겨울 시즌]\n3월 1일까지 함께!' },
  ];
  const CPS = 15; // 자막 글자/초

  // ---------- 방 자리 ----------
  // 달력 종이(텍스처 판): 판 앞면 z = -15
  const CALP = { cx: -4.5, cy: 25.5, z: -14.93, w: 12, h: 16 };
  const calPoint = (u, v, off = 0) => [CALP.cx + (u - 0.5) * CALP.w, CALP.cy + (0.5 - v) * CALP.h, CALP.z + off];
  const MONTHS = { 12: { first: 2, days: 31 }, 1: { first: 5, days: 31 }, 2: { first: 1, days: 28 } }; // first: 1일의 요일(일=0)
  const CAL_COLS = 7, CAL_TOP = 18, CAL_ROW = 7.6, CW = 48, CH = 64;
  const cellUV = (m, d) => { const i = MONTHS[m].first + d - 1, c = i % 7, r = Math.floor(i / 7); return [((c + 0.5) * CW / CAL_COLS) / CW, (CAL_TOP + (r + 0.5) * CAL_ROW) / CH]; };
  const C31 = cellUV(12, 31);
  const CIRCLE = { t0: 3.95, t1: 4.95, r: 0.085 }; // 31일 동그라미 (u 기준 반지름)

  const POS_A = [7, 0, -6.5], ROT_A = -1.2;          // 달력 옆 (왼손이 벽 쪽)
  const BED_SIT = [-29, 8, 4], ROT_BED = 0.5;        // 침대 위 이불
  const BED_LIE = [-29, 15.4, 9];                     // 누우면 머리가 베개 쪽(-z)
  const POS_D = [-4, 0, 6];                           // 깨어나 바닥에
  const BLANKET_AT = [-29, 7.6, 3.5];

  // 꿈에서 달력 넘기는 시각 (12월 → 1월 → 2월 → 3월 2일 개학)
  const FLIPS = [{ t: 14.3, m: 1 }, { t: 15.2, m: 2 }, { t: 16.05, m: 3 }];
  const DREAM = { t0: 12.95, t1: 18.5 };

  const faceDir = (rotY) => [Math.sin(rotY), 0, Math.cos(rotY)];
  const frac = (x) => x - Math.floor(x);
  const AXIS = [0.5, 0, 0.5];
  function rootOf(p) {
    const sq = p.squash == null ? 1 : p.squash, wide = 1 + (1 - sq) * 0.6, ln = p.lean || [0, 0];
    return M4.compose(p.pos, [ln[0], p.rotY, ln[1]], [wide, sq, wide], AXIS);
  }
  // 세계 좌표 → 몸 좌표 (기울기 없이 rotY만)
  function toLocal(pose, w) {
    const dx = w[0] - pose.pos[0], dy = w[1] - pose.pos[1], dz = w[2] - pose.pos[2];
    const c = Math.cos(pose.rotY), s = Math.sin(pose.rotY);
    return [c * dx - s * dz + 0.5, dy, s * dx + c * dz + 0.5];
  }
  // 손가락(손의 +z)이 세계 방향 w를 가리키게 하는 손 회전 (몸 좌표)
  function handYaw(rotY, w) {
    const c = Math.cos(rotY), s = Math.sin(rotY);
    return Math.atan2(c * w[0] - s * w[2], s * w[0] + c * w[2]);
  }
  function hop(t, t0, dur, from, to, h) {
    const k = clamp((t - t0) / dur);
    const p = lerp3(from, to, inOut(k));
    p[1] += Math.sin(k * Math.PI) * h;
    return p;
  }
  const REST_L = [-7.6, 8.5, 2.5], REST_R = [8.6, 8.5, 2.5];

  // ---------- 휴대폰 (B 장면) ----------
  // 몸 좌표의 화면 가운데 c, 기울기 th. 화면은 캐릭터 쪽(몸의 -z)을 본다
  const PH_EYE = [0.5, 19.5, 8.3]; // 1인칭으로 볼 때 눈 자리 (얼굴 앞면 z = 7.1 바로 앞)
  const PH_POV = [0.5, 14, 24];
  const PH_LAP = [0.5, 6.5, 12.5];
  function phonePlace(t) {
    if (t < 10.9) {
      const th = -Math.atan2(PH_EYE[1] - PH_POV[1], PH_POV[2] - PH_EYE[2]);
      const pop = back(clamp((t - 9.0) / 0.3));
      return { c: PH_POV, th, s: pop, on: t >= 9.0 };
    }
    if (t < 12.3) return { c: PH_LAP, th: -1.05, s: 1, on: true };
    return { world: true, on: true };
  }
  function phoneMatrix(t, pose) {
    const pl = phonePlace(t);
    if (!pl.on) return null;
    if (pl.world) return M4.compose([-17.6, 8.02, 9.5], [-Math.PI / 2, 0.4, 0], [1, 1, 1], [4, 7, 0.5]); // 침대 위에 화면을 위로 놓임
    const local = M4.compose(pl.c, [pl.th, Math.PI, 0], [pl.s, pl.s, pl.s], [4, 7, 0.5]);
    return M4.mul(rootOf(pose), local);
  }
  // 화면 위 점(u: 왼→오, v: 위→아래) → 세계 좌표
  function screenPoint(m, u, v, off = 0.05) { return M4.apply(m, [0.8 + 6.4 * u, 13 - 12 * v, 1 + off]); }
  // 화면 점 → 몸 좌표 (손을 둘 때)
  function screenLocal(u, v, off) {
    const pl = phonePlace(9.5);
    const m = M4.compose(pl.c, [pl.th, Math.PI, 0], [1, 1, 1], [4, 7, 0.5]);
    return M4.apply(m, [0.8 + 6.4 * u, 13 - 12 * v, 1 + off]);
  }
  const SWIPE = { t0: 9.85, t1: 10.45 }; // 엄지로 끌어내려 새로고침 (그래도 그대로)

  // ---------- 캐릭터 (방: A~D) ----------
  function poseRoom(t) {
    const p = { pos: POS_A.slice(), rotY: ROT_A, lean: [0, 0], squash: 1, head: [0, 0, 0], bob: 0, eyes: 'normal', mouth: 'smile', sweat: 0, handL: REST_L.slice(), handR: REST_R.slice() };
    const blink = (t % 3.1) > 2.98;
    if (t < SHOT.B) {
      // A: 달력 31일에 동그라미 → 돌아서 만세
      p.eyes = blink ? 'blink' : 'normal';
      const FT = global.Pawn.FINGER + 0.15;
      const reach = inOut(seg(t, 3.35, 3.85)) * (1 - inOut(seg(t, 5.0, 5.35)));
      if (reach > 0) {
        const a = -Math.PI / 2 + 2.15 * Math.PI * clamp((t - CIRCLE.t0) / (CIRCLE.t1 - CIRCLE.t0));
        const u = C31[0] + Math.cos(a) * CIRCLE.r, v = C31[1] - Math.sin(a) * CIRCLE.r * (CW / CH);
        const tgt = calPoint(u, v, FT);
        p.handL = lerp3(REST_L, toLocal(p, tgt), reach);
        p.handRotL = [0, handYaw(p.rotY, [0, 0, -1]), 0];
        p.pointL = reach > 0.5;
        p.head = [-0.12 * reach, -0.15 * reach, 0];
      }
      if (t > 4.95) { p.eyes = 'happy'; p.mouth = 'open'; }
      if (t >= 5.1) {
        const k = inOut(seg(t, 5.1, 5.6));
        p.rotY = lerp(ROT_A, 0.15, k);
        const up = inOut(seg(t, 5.5, 5.75));
        const w = Math.sin((t - 5.5) * 9);
        p.handL = lerp3(p.handL, [-8.6, 19.5 + w * 0.8, 2], up); p.handR = lerp3(REST_R, [9.6, 19.5 - w * 0.8, 2], up);
        for (const h0 of [5.75, 6.55, 7.35]) {
          const q = (t - h0) / 0.45;
          if (q > 0 && q < 1) p.pos[1] = Math.sin(q * Math.PI) * 3.2;
          if (q > 1 && q < 1.25) p.squash = 0.9;
        }
        p.eyes = 'happy'; p.mouth = Math.floor(t * 6) % 2 ? 'open' : 'smile';
      }
    } else if (t < SHOT.C) {
      // B: 침대로 깡충 → 휴대폰 → 멍 → 뒤로 벌렁
      const mid = [-4, 0, 1];
      if (t < 8.42) p.pos = hop(t, 8.0, 0.42, POS_A, mid, 5);
      else if (t < 9.0) p.pos = hop(t, 8.42, 0.55, mid, BED_SIT, 13);
      else p.pos = BED_SIT.slice();
      p.rotY = lerp(0.15, ROT_BED, inOut(seg(t, 8.0, 8.9)));
      for (const land of [8.42, 8.97]) { const q = t - land; if (q > 0 && q < 0.14) p.squash = 0.86 + q; }
      p.eyes = blink ? 'blink' : 'normal'; p.mouth = 'smile';
      const pl = phonePlace(t);
      if (pl.on && !pl.world) {
        // 휴대폰 양옆을 잡는다 (화면은 캐릭터 쪽)
        const side = (sx) => { const m = M4.compose(pl.c, [pl.th, Math.PI, 0], [1, 1, 1], [4, 7, 0.5]); return M4.apply(m, [sx, 6, 0.3]); };
        const hl = side(9.2), hr = side(-1.2); // 폰이 돌아서 폰의 +x가 몸의 -x
        const k = inOut(seg(t, 8.95, 9.25));
        p.handL = lerp3(REST_L, hl, k); p.handR = lerp3(REST_R, hr, k);
        if (t < 10.9) {
          // 엄지로 화면을 끌어내림
          const sw = seg(t, SWIPE.t0 - 0.2, SWIPE.t0) * (1 - seg(t, SWIPE.t1, SWIPE.t1 + 0.2));
          if (sw > 0) {
            const v = 0.42 + 0.3 * inOut(seg(t, SWIPE.t0, SWIPE.t1));
            const tip = screenLocal(0.6, v, global.Pawn.FINGER + 0.2);
            p.handR = lerp3(hr, tip, inOut(sw));
            p.handRotR = [0.5 * inOut(sw), 0, 0];
            p.pointR = sw > 0.5;
          }
          p.head = [0.35, 0, 0];
        } else {
          // 멍: 고개를 들고 콩알 눈
          p.eyes = t > 11.0 ? 'worried' : 'normal'; p.mouth = 'flat';
          p.head = [lerp(0.2, -0.05, inOut(seg(t, 10.95, 11.4))), 0, 0.06 * Math.sin(t * 1.3)];
        }
      }
      if (t >= 12.2) {
        // 뒤로 벌렁 (몸의 등이 이불에 닿게: 바닥 가운데를 축으로 -90도)
        const k = inOut(seg(t, 12.2, 12.65));
        p.lean = [-Math.PI / 2 * k, 0];
        p.pos = lerp3(BED_SIT, BED_LIE, k);
        p.pos[1] += Math.sin(k * Math.PI) * 2;
        p.eyes = t > 12.4 ? 'blink' : 'worried'; p.mouth = 'flat';
        p.handL = lerp3(p.handL, [-8.2, 10, 1.5], k); p.handR = lerp3(p.handR, [9.2, 10, 1.5], k);
        p.head = [0, 0, 0];
      }
    } else if (t < SHOT.D) {
      // C: 꿈 (누워서 잠 → 눈이 쌓임 → 3월 2일에 번쩍 눈을 뜸)
      p.pos = BED_LIE.slice(); p.lean = [-Math.PI / 2, 0]; p.rotY = 0;
      p.eyes = 'blink'; p.mouth = 'closed';
      p.handL = null; p.handR = null; // 이불 속
      if (t > 16.55) {
        p.eyes = 'wide'; p.mouth = 'o';
        p.sweat = clamp((t - 16.8) * 4);
        if (t > 17.3) p.head = [0, 0, Math.sin(t * 38) * 0.05];
      }
    } else {
      // D: 이불 걷어차고 일어나 바닥으로 → 번뜩
      const k = inOut(seg(t, 18.5, 18.85));
      p.lean = [-Math.PI / 2 * (1 - k), 0];
      if (t < 19.3) {
        const q = clamp((t - 18.55) / 0.75);
        p.pos = lerp3(BED_LIE, POS_D, inOut(q));
        p.pos[1] += Math.sin(q * Math.PI) * 11;
      } else p.pos = POS_D.slice();
      p.rotY = lerp(0, -0.25, inOut(seg(t, 18.6, 19.2)));
      const land = t - 19.3; if (land > 0 && land < 0.15) p.squash = 0.84 + land;
      p.eyes = t < 19.55 ? 'wide' : t < 19.7 ? 'blink' : 'sparkle';
      p.mouth = t < 19.55 ? 'o' : t < 20.5 ? 'open' : 'smile';
      p.handL = [-8.6, 14 - 4 * seg(t, 19.3, 19.6), 2.5]; p.handR = [9.6, 14 - 4 * seg(t, 19.3, 19.6), 2.5];
      if (t > 19.7) {
        // 주먹 불끈 (두 손을 가슴 앞에서 위로)
        const u = back(clamp((t - 19.7) / 0.3));
        p.handL = lerp3([-8.6, 10, 2.5], [-6.5, 13.5, 6], u); p.handR = lerp3([9.6, 10, 2.5], [7.5, 13.5, 6], u);
        p.rotY = lerp(-0.25, 0.2, inOut(seg(t, 19.7, 20.2)));
        const q = (t - 19.72) / 0.4; if (q > 0 && q < 1) p.pos[1] = Math.sin(q * Math.PI) * 3;
        p.head = [-0.12, 0, 0];
      }
      if (t > 20.5) p.eyes = blink ? 'blink' : 'sparkle';
    }
    return p;
  }

  // ---------- 체스 길 (E·F, E 기준 상대 시각 u) ----------
  const TR = WS.TRACK;
  const sqX = (i) => i * TR.SQ + TR.SQ / 2;
  const laneZ = (k) => -k * TR.LANE;
  const MAIN_HOPS = [0.75, 1.6, 2.45, 3.3, 4.15, 5.0, 6.75]; // 칸 i → i+1 시작 (E 기준)
  const HOP_D = 0.42;
  const GEAR_AT = [[7, 'queen'], [6, 'rook'], [4, 'bishop'], [2, 'knight']];
  const gearOf = (sq) => { for (const [n, g] of GEAR_AT) if (sq >= n) return g; return null; };
  const TIER_NAME = { knight: '나이트', bishop: '비숍', rook: '룩', queen: '퀸' };
  const OTHERS = [ // 이름 없는 폰들 (전체 유저): 줄 k, 목도리 색, 시작 칸, 첫 깡충, 간격
    { k: 1, scarf: [0xff9aa2, 0xe67a85], start: 1, t0: 0.4, every: 1.7 },
    { k: 2, scarf: [0xffd23f, 0xe0b520], start: 3, t0: 1.1, every: 2.1 },
    { k: 3, scarf: [0x769656, 0x5e7d45], start: 0, t0: 0.2, every: 1.45 },
    { k: 4, scarf: [0xa78bfa, 0x8b6fe0], start: 2, t0: 0.8, every: 1.9 },
  ];
  function trackState(u, hops) {
    let sq = 0, x = sqX(0), y = 0, hopK = -1;
    for (let i = 0; i < hops.length; i++) {
      const h = hops[i];
      if (u >= h + HOP_D) { sq = i + 1; continue; }
      if (u >= h) { hopK = (u - h) / HOP_D; const a = sqX(i), b = sqX(i + 1); x = lerp(a, b, inOut(hopK)); y = Math.sin(hopK * Math.PI) * 5; return { sq: i, x, y, hopK, landAt: null }; }
      break;
    }
    x = sqX(sq);
    const landAt = sq > 0 ? hops[sq - 1] + HOP_D : null;
    return { sq, x, y, hopK, landAt };
  }
  const othersHops = (o) => { const n = 6 - o.start, out = []; for (let i = 0; i < n; i++) out.push(o.t0 + i * o.every); return out; };
  function poseTrack(u, which) {
    const isMain = which == null;
    const o = isMain ? null : OTHERS[which];
    const hops = isMain ? MAIN_HOPS : othersHops(o);
    const st = trackState(u, hops);
    const start = isMain ? 0 : o.start;
    const sq = start + st.sq;
    const z = laneZ(isMain ? 0 : o.k);
    const p = { pos: [st.x + (isMain ? 0 : sqX(start) - sqX(0)), 2 + st.y, z], rotY: 1.05, lean: [0, 0], squash: 1, head: [0, 0, 0], bob: 0, eyes: 'normal', mouth: 'smile', handL: REST_L.slice(), handR: REST_R.slice() };
    if (!isMain) p.pos[0] = sqX(start + Math.min(st.sq, hops.length)) + (st.hopK >= 0 ? (inOut(st.hopK)) * TR.SQ - TR.SQ * 0 : 0) - (st.hopK >= 0 ? TR.SQ * 0 : 0);
    if (!isMain && st.hopK >= 0) p.pos[0] = lerp(sqX(start + st.sq), sqX(start + st.sq + 1), inOut(st.hopK));
    const blink = ((u + (which || 0) * 0.7) % 2.9) > 2.78;
    p.eyes = blink ? 'blink' : 'normal';
    if (st.hopK >= 0) {
      p.handL = [-8.2, 11 + 3 * Math.sin(st.hopK * Math.PI), 2]; p.handR = [9.2, 11 + 3 * Math.sin(st.hopK * Math.PI), 2];
      p.eyes = 'happy'; p.mouth = 'open';
    } else if (st.landAt != null && u - st.landAt < 0.14) p.squash = 0.86 + (u - st.landAt);
    // 머리 장식: 칸 2·4·6·7에서 바뀜. 바뀌는 순간 톡 커진다
    const effSq = st.hopK >= 0 ? sq : sq;
    p.gear = gearOf(effSq);
    if (p.gear && st.landAt != null) {
      const prev = gearOf(effSq - 1);
      if (prev !== p.gear) {
        const q = (u - st.landAt) / 0.35;
        p.gearPop = q < 1 ? 0.2 + 1.05 * back(clamp(q)) : 1;
        if (q < 2.2) { p.eyes = 'happy'; p.mouth = 'open'; }
      }
    }
    if (isMain && sq >= 7 && st.hopK < 0) {
      // 퀸! 보는 사람 쪽으로 돌아 신나서 제자리 깡충
      const k = u - (MAIN_HOPS[6] + HOP_D);
      p.rotY = lerp(1.05, 0.35, inOut(clamp(k / 0.5)));
      const q = ((k - 0.5) % 0.75) / 0.4;
      if (k > 0.5 && q < 1) p.pos[1] = 2 + Math.sin(q * Math.PI) * 2.5;
      const up = inOut(clamp((k - 0.3) / 0.3));
      p.handL = lerp3(REST_L, [-8.6, 19, 2], up); p.handR = lerp3(REST_R, [9.6, 19, 2], up);
      p.eyes = 'happy'; p.mouth = 'open';
    }
    if (!isMain) p.rotY = 1.05 + (which % 2 ? 0.08 : -0.05);
    return p;
  }

  // ---------- 카메라 ----------
  function S(aspect, target, rw, rh, yaw, pitch, extra = {}) {
    const portrait = aspect < 1;
    const e = Object.assign({ shiftY: portrait ? -0.12 : -0.05 }, extra);
    if (!portrait) { rh *= 1.3; if (extra.shiftY != null) e.shiftY = extra.shiftY * 0.4; }
    return global.fitCam(target, rw, rh, yaw, pitch, extra.fov || 0.55, aspect, e);
  }
  function camRoom(t, aspect, pose) {
    if (t < SHOT.B) {
      // A: 달력·창문·캐릭터 → 만세에 조금 다가감
      const k = inOut(seg(t, 5.2, 6.0));
      return S(aspect, lerp3([1, 21, -9], [4, 17, -7], k), lerp(22, 18, k), lerp(18, 16, k), lerp(-0.12, 0.05, k), lerp(0.16, 0.14, k));
    }
    if (t < 9.2) {
      const k = inOut(seg(t, 8.0, 9.2));
      return S(aspect, lerp3([-6, 16, -4], [-24, 19, 2], k), lerp(26, 20, k), 18, lerp(0.05, 0.35, k), 0.2);
    }
    if (t < 10.9) {
      // 1인칭: 캐릭터 눈으로 휴대폰 화면 보기
      const root = rootOf(pose);
      const eye = M4.apply(root, PH_EYE);
      const m = phoneMatrix(t, pose);
      const tgt = screenPoint(m, 0.5, 0.48, 0);
      const d = Math.hypot(tgt[0] - eye[0], tgt[1] - eye[1], tgt[2] - eye[2]);
      const tv = Math.max(7.8 / d, 3.9 / (d * aspect));
      return { eye, target: tgt, fov: Math.min(1.35, 2 * Math.atan(tv)), near: 0.3, far: 400 };
    }
    if (t < SHOT.C) {
      // 멍한 얼굴 → 벌렁
      const k = inOut(seg(t, 12.15, 12.8));
      const head = [BED_SIT[0] + 0.5, BED_SIT[1] + 15.5, BED_SIT[2] + 0.5];
      return S(aspect, lerp3(head, [-27, 16, 2], k), lerp(12.5, 18, k), lerp(12, 15, k), lerp(0.55, 0.45, k), lerp(0.12, 0.45, k));
    }
    if (t < 16.0) {
      // C1: 꿈 전체 (침대·달력·창)
      const k = inOut(seg(t, 13.0, 16.0));
      return S(aspect, lerp3([-17, 22, -6], [-16, 22, -7], k), lerp(30, 28, k), 20, 0.22, lerp(0.5, 0.45, k));
    }
    if (t < 17.0) {
      // C2: 달력 3월 2일 '개학'
      const k = inOut(seg(t, 16.0, 17.0));
      const c = [CALP.cx, CALP.cy - 0.5, CALP.z];
      return S(aspect, c, lerp(8.5, 7.6, k), lerp(10, 9.2, k), -0.05, 0.05, { shiftY: -0.02 });
    }
    if (t < SHOT.D) {
      // C3: 눈에 파묻힌 얼굴 (위에서)
      let j = 0; if (t > 17.3) j = Math.sin(t * 46) * 0.12;
      const face = [BED_LIE[0] + 0.5 + j, BED_LIE[1] + 6.6, BED_LIE[2] - 16];
      const k = inOut(seg(t, 17.0, 18.4));
      return S(aspect, face, lerp(12, 10.5, k), lerp(10, 9, k), 0.1, 1.05);
    }
    // D: 깨어남 → 번뜩
    const k = inOut(seg(t, 18.5, 19.3)), k2 = inOut(seg(t, 19.5, 20.1));
    const tg = lerp3(lerp3([-16, 17, 0], [-6, 14, 3], k), [POS_D[0] + 0.5, 15, POS_D[2]], k2);
    return S(aspect, tg, lerp(lerp(26, 22, k), 15, k2), lerp(18, 15, k2), lerp(0.18, 0.12, k2), lerp(0.25, 0.14, k2), { shiftY: aspect < 1 ? lerp(-0.12, -0.28, k2) : -0.18 });
  }
  function camTrack(u, aspect, main) {
    const follow = [main.pos[0] + 5, 13, -3];
    const fe = 6.0; // F 시작 (E 기준)
    if (u < fe) return S(aspect, follow, 22, 20, 0.58, 0.3);
    const k = inOut(clamp((u - fe) / 1.6));
    const wide = [62, 4, -42];
    const drift = clamp((u - fe - 1.6) / 6) * 4;
    return S(aspect, lerp3(follow, [wide[0] + drift, wide[1], wide[2]], k), lerp(22, 66, k), lerp(20, 50, k), lerp(0.58, 0.42 + drift * 0.01, k), lerp(0.3, 0.52, k), { shiftY: aspect < 1 ? lerp(-0.12, -0.2, k) : -0.1 });
  }

  // ---------- 입자 ----------
  function snowOutside(t, out) {
    for (let i = 0; i < 70; i++) {
      const sp = 5 + rand(i + 11) * 4;
      const y = 52 - frac(t * sp / 38 + rand(i)) * 38 + 12;
      const x = 2 + rand(i + 21) * 34 + Math.sin(t * 1.3 + i) * 1.2, z = -35 + rand(i + 31) * 14;
      const s = 0.32 + rand(i + 41) * 0.25;
      out.push([x - s, y - s, z - s, x + s, y + s, z + s, 0xffffff]);
    }
  }
  function snowDream(t, out) {
    const k = clamp((t - 13.3) / 0.6) * (1 - clamp((t - 18.48) / 0.05));
    if (k <= 0) return;
    for (let i = 0; i < 90; i++) {
      if (rand(i + 500) > k) continue;
      const sp = 7 + rand(i + 501) * 5;
      const y = 48 - frac(t * sp / 46 + rand(i + 502)) * 46;
      const x = -44 + rand(i + 503) * 40 + Math.sin(t * 1.1 + i) * 1.5, z = -14 + rand(i + 504) * 34;
      const s = 0.38 + rand(i + 505) * 0.3;
      out.push([x - s, y - s, z - s, x + s, y + s, z + s, i % 4 ? 0xffffff : 0xe8f1fa]);
    }
  }
  // 이불·머리 둘레에 쌓이는 눈 (2×2 기둥). 머리(얼굴) 자리는 비워 둔다
  function snowPile(t, out) {
    const g = inOut(seg(t, 13.6, 16.6)) * (1 - clamp((t - 18.48) / 0.05));
    if (g <= 0) return;
    const fx = BED_LIE[0] + 0.5, fz = BED_LIE[2] - 16.5; // 얼굴 가운데 (x, z)
    for (let x = -42; x <= -17; x += 2) for (let z = -13; z <= 14; z += 2) {
      const dx = x + 1 - fx, dz = z + 1 - fz;
      const inFace = Math.abs(dx) < 7.2 && Math.abs(dz) < 6.4;
      if (inFace) continue;
      const nearFace = Math.max(0, 1 - (Math.hypot(dx / 9, dz / 8) - 0.8) * 1.6);
      const body = Math.abs(x + 1 - fx) < 10 && z + 1 > -2;
      const base = body ? 22 : 8;
      const top = base + (body ? 2.5 : 10 * clamp(nearFace) + 3) * g + rand(x * 31 + z * 7) * 1.2 * g;
      const h0 = body ? 8 : 8;
      const ht = lerp(h0, top, g);
      if (ht <= h0 + 0.3 && !body) continue;
      out.push([x, body ? 8 : 8, z, x + 2, ht, z + 2, (x + z) % 4 === 0 ? 0xe9f1f9 : 0xf8fbff]);
    }
  }
  function snowFall(u, cam, out) {
    const c = cam.target;
    for (let i = 0; i < 150; i++) {
      const sp = 6 + rand(i + 700) * 4;
      const y = 46 - frac(u * sp / 50 + rand(i + 701)) * 50;
      const x = c[0] - 70 + rand(i + 702) * 140 + Math.sin(u * 1.2 + i) * 1.5;
      const z = c[2] - 60 + rand(i + 703) * 110;
      const s = 0.35 + rand(i + 704) * 0.3;
      out.push([x - s, y - s, z - s, x + s, y + s, z + s, 0xffffff]);
    }
  }
  function sparkleBurst(center, age, out, n = 12) {
    if (age < 0 || age > 0.9) return;
    const COLS = [0xffd23f, 0x04becd, 0xffffff, 0xff9aa2];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r = 3 + age * 16;
      const x = center[0] + Math.cos(a) * r, z = center[2] + Math.sin(a) * r * 0.6, y = center[1] + 2 + age * 10 - age * age * 10;
      const s = 0.5 * (1 - age);
      out.push([x - s, y - s, z - s, x + s, y + s, z + s, COLS[i % COLS.length]]);
    }
  }

  // ---------- 텍스처: 달력 ----------
  function drawCal(px, st) {
    const g = px.ctx;
    g.clearRect(0, 0, CW, CH);
    px.rect(0, 0, CW, CH, '#fffdf8');
    if (st.month === 3) {
      px.rect(0, 0, CW, 13, CORAL);
      px.text('3월', CW / 2, 1, 10, '#ffffff', { align: 'center' });
      px.text('2', CW / 2, 15, 30, INK, { align: 'center' });
      px.text('화요일', CW / 2, 47, 6, MUTED, { align: 'center', weight: 700 });
      // 빨간 동그라미 + '개학' 도장
      if (st.stamp > 0) {
        g.strokeStyle = CORAL; g.lineWidth = 2.2; g.lineCap = 'round';
        g.beginPath(); g.arc(CW / 2, 31, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(st.stamp * 1.6)); g.stroke();
        if (st.stamp > 0.55) {
          const s = 1 + 0.6 * (1 - clamp((st.stamp - 0.55) / 0.2));
          const bw = 30 * s, bh = 12 * s;
          px.round(CW / 2 - bw / 2, 52 - bh / 2, bw, bh, CORAL, 2);
          px.text('개학', CW / 2, 52 - 5 * s, 8 * s, '#ffffff', { align: 'center' });
        }
      }
      return;
    }
    const M = MONTHS[st.month];
    px.rect(0, 0, CW, 13, CORAL);
    px.text(st.month + '월', CW / 2, 1, 10, '#ffffff', { align: 'center' });
    // 요일 줄 (일요일 빨강)
    for (let c = 0; c < 7; c++) px.rect(c * CW / 7 + 2, 14.5, CW / 7 - 4, 1.4, c === 0 ? CORAL : '#d8d3c8');
    for (let d = 1; d <= M.days; d++) {
      const [u, v] = cellUV(st.month, d);
      const i = M.first + d - 1;
      const col = i % 7 === 0 ? CORAL : INK;
      px.text(String(d), u * CW, v * CH - 2.6, 4.6, col, { align: 'center', weight: 700 });
    }
    if (st.month === 12 && st.circle > 0) {
      const [u, v] = C31;
      g.strokeStyle = TEAL; g.lineWidth = 1.6; g.lineCap = 'round';
      g.beginPath(); g.arc(u * CW, v * CH, CIRCLE.r * CW, -Math.PI / 2, -Math.PI / 2 - Math.PI * 2.15 * st.circle, true); g.stroke();
    }
  }
  // ---------- 텍스처: 휴대폰 홈 화면 ----------
  function drawPhone(px, st) {
    const g = px.ctx, W = 48, H = 88;
    g.clearRect(0, 0, W, H);
    px.rect(0, 0, W, H, '#f6f5f2');
    px.rect(0, 0, W, 6, INK);
    px.rect(3, 2, 6, 2, '#ffffff'); px.rect(W - 9, 2, 6, 2, '#ffffff');
    const off = Math.round(st.pull * 10);
    if (st.pull > 0.15) { // 새로고침 동그라미
      g.strokeStyle = TEAL; g.lineWidth = 1.2;
      g.beginPath(); g.arc(W / 2, 11 + off / 2, 3, st.t * 9, st.t * 9 + 4.5); g.stroke();
    }
    g.save(); g.translate(0, off);
    px.text('홈', 4, 8, 10, INK, { weight: 800 });
    // 시험 준비 카드: 끝남
    px.panel(4, 23, W - 8, 22, { fill: '#ffffff', border: '#d6d2c8', r: 2 });
    px.text('시험 준비', 7, 25, 5, MUTED, { weight: 700 });
    px.round(W - 19, 25, 13, 7, '#e4e2dc', 2);
    px.text('끝남', W - 12.5, 25.6, 4.4, MUTED, { align: 'center', weight: 800 });
    px.text('2학기 기말고사', 7, 34, 5, '#9aa0a8', { weight: 700 });
    px.rect(7, 37.2, 30, 0.8, '#9aa0a8');
    // 다가오는 시험: 비어 있음
    px.text('다가오는 시험', 5, 49, 5, INK, { weight: 800 });
    g.strokeStyle = '#c9c4b8'; g.lineWidth = 0.8; g.setLineDash([2, 1.6]);
    g.strokeRect(4.5, 56.5, W - 9, 26); g.setLineDash([]);
    px.icon('pawn', W / 2 - 6, 59, '#c9c4b8', 2);
    px.text('다가오는 시험이', W / 2, 70, 5, '#8d939b', { align: 'center', weight: 700 });
    px.text('없어요', W / 2, 75.6, 5, '#8d939b', { align: 'center', weight: 700 });
    g.restore();
    g.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 10; i++) g.fillRect(W - 14 + i, i * 2, 3, 2);
  }
  function calState(t) {
    if (ED !== 'up') return { month: 12, circle: 1 };
    if (t < SHOT.C || t >= SHOT.D) return { month: 12, circle: t >= SHOT.D ? 1 : clamp((t - CIRCLE.t0) / (CIRCLE.t1 - CIRCLE.t0)) };
    let m = 12;
    for (const f of FLIPS) if (t >= f.t) m = f.m;
    return { month: m, circle: m === 12 ? 1 : 0, stamp: m === 3 ? clamp((t - 16.25) / 0.7) : 0 };
  }

  // ---------- 장면 ----------
  const scene = {
    duration: DUR,
    ed: ED,
    title: ED === 'up' ? '눈 속에 묻힌 방학' : '스터디 프로모션',
    endText: '새 시즌: 겨울 시즌. 방학에 공부한 시간만큼 승급해요.',
    init(st) {
      const R = st.R;
      this.P = global.Pawn.create(R);
      this.others = OTHERS.map((o) => global.Pawn.create(R, { scarf: o.scarf }));
      this.room = R.mesh(buildMesh(WS.room(), { ao: 0.9, skip: WS.roomSkip }));
      this.night = R.mesh(buildMesh(WS.outside(false), { ao: 0.6, skip: (nx, ny, nz) => nz < 0 }));
      this.day = R.mesh(buildMesh(WS.outside(true), { ao: 0.6, skip: (nx, ny, nz) => nz < 0 }));
      this.field = R.mesh(buildMesh(WS.snowField(), { ao: 0.8, skip: (nx, ny, nz, x, y) => ny < 0 && y <= -1 }));
      this.flag = R.mesh(buildMesh(WS.flag()));
      this.blanket = R.mesh(buildMesh(WS.blanket(), { ao: 0.8 }));
      this.phone = R.mesh(buildMesh(global.Sets.phone()));
      const blob = new Vox(); blob.disc(0, 7.2, 0x000000);
      this.blob = R.mesh(buildMesh(blob, { noAO: true }));
      // 달력 종이 텍스처 2장 (지금 장, 넘어가는 장): 48×64칸 × 8픽셀
      const mk = (w, h, sk, cw, ch) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const p = new global.Pix(c); p.fixed(w, h, sk); return { c, p, tex: R.texture(c, { smooth: true }), key: '' }; };
      this.cal = mk(CW, CH, 8, 512, 512);
      this.calOld = mk(CW, CH, 8, 512, 512);
      this.calQuad = R.quad(CALP.w, CALP.h, (CW * 8 - 0.5) / 512, (CH * 8 - 0.5) / 512);
      this.scr = mk(48, 88, 10, 512, 1024);
      this.scrQuad = R.quad(6.4, 12, (48 * 10 - 0.5) / 512, (88 * 10 - 0.5) / 1024);
    },
    frame(t, st) {
      if (t < SHOT.E) return this.frameRoom(t, st);
      return this.frameTrack(t - SHOT.E, st);
    },
    frameRoom(t, st) {
      const pose = poseRoom(t);
      this.pose = pose; this.mode = 'room';
      const dream = t >= DREAM.t0 && t < DREAM.t1;
      const tint = dream ? [0.8, 0.86, 1.04] : undefined;
      if (dream) pose.tint = tint;
      const items = [{ mesh: this.room, m: M4.ident(), shadow: false, tint }];
      // 창밖: 꿈에서는 낮·밤이 휙휙
      const dayNow = dream && t > 13.5 && t < 16.4 && Math.floor((t - 13.5) / 0.32) % 2 === 0;
      items.push({ mesh: dayNow ? this.day : this.night, m: M4.ident(), shadow: false, recv: false, emit: 0.35, tint });
      // 이불 (꿈: 몸을 덮음 → 깨면 날아감)
      if (t >= DREAM.t0 && t < 19.0) {
        const k = clamp((t - 18.5) / 0.5);
        const p = [BLANKET_AT[0] + k * 10, BLANKET_AT[1] + Math.sin(k * Math.PI) * 16, BLANKET_AT[2] + k * 14];
        items.push({ mesh: this.blanket, m: M4.compose(p, [k * 1.2, 0, k * 0.8], [1, 1, 1], [0, 0, 0]), tint });
      }
      const pm = t >= 9.0 && t < SHOT.C + 0.0 ? phoneMatrix(t, pose) : null;
      if (pm) items.push({ mesh: this.phone, m: pm, tint });
      items.push(...global.Pawn.items(this.P, pose));
      const boxes = [];
      snowOutside(t, boxes);
      snowDream(t, boxes);
      snowPile(t, boxes);
      const dyn = boxesToArray(boxes);
      // 발밑 그림자 (서 있을 때)
      const glass = [];
      if (Math.abs(pose.lean[0]) < 0.3) {
        const fy = t >= 8.42 && t < 12.3 && pose.pos[1] > 6 ? 8.03 : 0.03, lift = Math.max(0, pose.pos[1] - (fy > 1 ? 8 : 0));
        glass.push({ mesh: this.blob, m: M4.compose([pose.pos[0], fy, pose.pos[2]], [0, 0, 0], [1 - lift * 0.03, 0.05, 1 - lift * 0.03], [0.5, 0, 0.5]), alpha: 0.3 * Math.max(0, 1 - lift * 0.06), tint: [0, 0, 0], emit: 1 });
      }
      // 달력 종이 + 넘어가는 장
      const cs = calState(t);
      const key = cs.month + '|' + (cs.circle || 0).toFixed(2) + '|' + (cs.stamp || 0).toFixed(2);
      if (key !== this.cal.key) { drawCal(this.cal.p, cs); this.cal.tex.update(); this.cal.key = key; }
      const bright = dream ? 0.86 : 1;
      const planes = [{ quad: this.calQuad, tex: this.cal.tex, m: M4.compose([CALP.cx, CALP.cy, CALP.z], [0, 0, 0], [1, 1, 1], [0, 0, 0]), bright }];
      for (let i = 0; i < FLIPS.length; i++) {
        const f = FLIPS[i], k = (t - f.t) / 0.42;
        if (ED !== 'up' || k < 0 || k >= 1) continue;
        const prevM = i === 0 ? 12 : FLIPS[i - 1].m;
        const okey = 'old' + prevM;
        if (this.calOld.key !== okey) { drawCal(this.calOld.p, { month: prevM, circle: prevM === 12 ? 1 : 0 }); this.calOld.tex.update(); this.calOld.key = okey; }
        const a = inOut(k) * 2.3;
        planes.push({ quad: this.calQuad, tex: this.calOld.tex, m: M4.compose([CALP.cx + k * 3, CALP.cy + CALP.h / 2 + k * 4, CALP.z + 0.06 + k * 3], [-a, 0, k * 0.4], [1, 1, 1], [0, CALP.h / 2, 0]), bright, alpha: 1 - clamp((k - 0.6) / 0.4) });
      }
      // 휴대폰 화면
      if (pm) {
        const pull = inOut(seg(t, SWIPE.t0, SWIPE.t1)) * (1 - inOut(seg(t, SWIPE.t1 + 0.1, SWIPE.t1 + 0.5)));
        const sst = { pull, t };
        const skey = pull.toFixed(2) + (pull > 0.15 ? Math.floor(t * 20) : '');
        if (skey !== this.scr.key) { drawPhone(this.scr.p, sst); this.scr.tex.update(); this.scr.key = skey; }
        planes.push({ quad: this.scrQuad, tex: this.scr.tex, m: M4.mul(pm, M4.compose([4, 7, 1.04], [0, 0, 0], [1, 1, 1], [0, 0, 0])), bright: dream ? 0.86 : 1 });
      }
      const cam = camRoom(t, st.aspect, pose);
      this.cam = cam;
      const d = Math.hypot(cam.eye[0] - cam.target[0], cam.eye[1] - cam.target[1], cam.eye[2] - cam.target[2]);
      return {
        cam, items, dyn, glass, planes, dynShadow: false,
        bg: [0.1, 0.11, 0.16],
        light: { dir: [-0.35, 1, 0.75], center: [-6, 14, -2], radius: 58, shadow: !global.NO_SHADOW },
        lightCol: dream ? [0.78, 0.82, 0.98] : [0.95, 0.82, 0.66],
        sky: dream ? [0.62, 0.68, 0.9] : [0.52, 0.55, 0.68], ground: dream ? [0.42, 0.44, 0.58] : [0.38, 0.32, 0.28],
        fogCol: [0.1, 0.11, 0.16], fog: [d + 60, d + 200],
      };
    },
    frameTrack(u, st) {
      this.mode = 'track';
      const main = poseTrack(u);
      this.pose = main;
      const items = [{ mesh: this.field, m: M4.compose([0, 0, 0], [0, 0, 0], [2, 2, 2], [0, 0, 0]), shadow: false }];
      items.push({ mesh: this.flag, m: M4.compose([sqX(7) + 18, 0, laneZ(2)], [0, -0.35, 0], [2, 2, 2], [0, 0, 0]) });
      items.push(...global.Pawn.items(this.P, main));
      this.otherPoses = OTHERS.map((o, i) => poseTrack(u, i));
      this.otherPoses.forEach((p, i) => items.push(...global.Pawn.items(this.others[i], p)));
      const cam = camTrack(u, st.aspect, main);
      this.cam = cam;
      const boxes = [];
      snowFall(u, cam, boxes);
      // 승급 반짝이
      for (const [p, hops, start] of [[main, MAIN_HOPS, 0]].concat(this.otherPoses.map((p, i) => [p, othersHops(OTHERS[i]), OTHERS[i].start]))) {
        hops.forEach((h, i) => { const sq = start + i + 1; if (gearOf(sq) !== gearOf(sq - 1)) sparkleBurst([p.pos[0], 26, p.pos[2]], u - (h + HOP_D), boxes); });
      }
      const dyn = boxesToArray(boxes);
      const glass = [main].concat(this.otherPoses).map((p) => ({ mesh: this.blob, m: M4.compose([p.pos[0], 2.03, p.pos[2]], [0, 0, 0], [1, 0.05, 1], [0.5, 0, 0.5]), alpha: 0.22 * Math.max(0, 1 - (p.pos[1] - 2) * 0.08), tint: [0.1, 0.15, 0.3], emit: 1 }));
      const d = Math.hypot(cam.eye[0] - cam.target[0], cam.eye[1] - cam.target[1], cam.eye[2] - cam.target[2]);
      const sky = [0.72, 0.82, 0.93];
      return {
        cam, items, dyn, glass, planes: [], dynShadow: false,
        bg: sky,
        light: { dir: [-0.4, 1, 0.6], center: [cam.target[0], 8, cam.target[2]], radius: Math.max(50, d * 0.55), shadow: !global.NO_SHADOW },
        lightCol: [0.9, 0.9, 0.95], sky: [0.66, 0.74, 0.9], ground: [0.7, 0.74, 0.82],
        fogCol: sky, fog: [d + 30, d + 170],
      };
    },
    hud(t, px, frame, st) { drawHud(this, t, px, st); },
  };

  // ---------- 화면 위 픽셀 층 ----------
  function layoutSub(px, text, landscape) {
    let lines = text.split('\n');
    const size = landscape || px.w < 190 ? 11 : 12;
    const maxW = Math.min(px.w - 12, landscape ? 330 : 210);
    if (landscape) {
      const one = lines.join(' ');
      if (px.textWidth(global.Pix.plain(one), size) <= maxW - 20) lines = [one];
    }
    const widths = lines.map((l) => px.textWidth(global.Pix.plain(l), size));
    const w = Math.min(maxW, Math.max(...widths) + 24);
    const lh = size + 5;
    return { lines, size, w, h: lines.length * lh + (landscape ? 9 : 14), lh, pad: landscape ? 4 : 7 };
  }
  function bubble(px, x, y, w, h, text, size = 12) {
    px.panel(x, y, w, h, { fill: PAPER, border: INK, shadow: 'rgba(0,0,0,.35)' });
    px.text(text, x + w / 2, y + Math.round((h - size) / 2) - 1, size, INK, { align: 'center' });
  }
  function drawHud(sc, t, px, st) {
    const W = px.w, H = px.h, landscape = st.aspect > 1.2;
    const proj = (p) => { const s = st.R.project(p); return [Math.round(s[0] * W), Math.round(s[1] * H)]; };
    scene.buttons = [];
    const head = proj(global.Pawn.headTop(sc.pose));

    if (sc.mode === 'room' && ED === 'up') {
      // A: 날짜 배지
      if (t > SHOT.A + 0.2 && t < SHOT.B - 0.2) {
        const y = 30;
        px.panel(8, y, 74, 17, { fill: INK, border: TEAL });
        px.text('12.31 방학식', 14, y + 3, 10, '#ffffff');
      }
      // A: 만세 반짝이
      if (t > 5.7 && t < 7.9) for (let i = 0; i < 5; i++) { const ph = frac(t * 1.2 + i / 5); px.sparkle(head[0] - 34 + i * 17, head[1] - 8 - Math.round(ph * 18), ph < 0.5 ? 2 : 1, i % 2 ? GOLD : '#ffffff'); }
      // B: '…' (멍)
      if (t > 11.15 && t < 12.25) {
        const n = 1 + Math.min(2, Math.floor((t - 11.15) / 0.3));
        const bx = Math.min(W - 44, head[0] + 12), by = Math.max(30, head[1] - 28);
        bubble(px, bx, by, 38, 22, '.'.repeat(n).padEnd(3, ' '), 13);
        px.rect(bx + 3, by + 21, 3, 2, INK); px.rect(bx + 1, by + 23, 2, 2, INK);
      }
      // C: 꿈 테두리 + Zzz
      const dream = t >= DREAM.t0 && t < DREAM.t1;
      if (dream) {
        if (t < 16.4) for (let i = 0; i < 3; i++) {
          const k = frac((t - 13.1) / 1.4 + i / 3);
          if (t - 13.1 < i * 0.45) continue;
          const z = proj([BED_LIE[0] + 4, BED_LIE[1] + 8 + k * 10, BED_LIE[2] - 16]);
          px.text('Z', z[0] + 8 + i * 6 + Math.round(Math.sin(k * 6) * 3), z[1] - Math.round(k * 10), 9 + i * 2, '#ffffff', { outline: INK });
        }
        drawDreamFrame(px, t);
      }
      // C3: 놀람 '?!'
      if (t > 17.15 && t < SHOT.D) {
        const k = back(clamp((t - 17.15) / 0.25));
        const sz = Math.round(4 * k);
        if (sz > 0) {
          const bx = Math.round(W / 2 + 28), by = Math.max(34, Math.round(H * 0.22));
          px.icon('ques', bx + 1, by + 1, INK, sz); px.icon('ques', bx, by, '#ffffff', sz);
          px.icon('bang', bx + 6 * sz + 1, by + 1, INK, sz); px.icon('bang', bx + 6 * sz, by, GOLD, sz);
        }
      }
      // D: 번뜩 '!' + 생각 풍선 (8칸 체스판에서 폰이 한 칸 전진)
      if (t > 19.7 && t < 20.4) {
        const k = t - 19.7, s3 = k < 0.12 ? 5 : 4;
        const bx = head[0] - s3, by = head[1] - 14 - s3 * 6 - Math.round(Math.sin(Math.min(1, k * 3) * Math.PI) * 4);
        px.icon('bang', bx + 1, by + 1, INK, s3); px.icon('bang', bx, by, GOLD, s3);
      }
      if (t > 20.2 && t < SHOT.E) {
        const k = t - 20.2, pop = back(clamp(k / 0.25));
        const bw = Math.round(86 * pop), bh = Math.round(30 * pop);
        if (bw > 8) {
          const cx = Math.max(bw / 2 + 6, Math.min(W - bw / 2 - 6, head[0] + 10)), cy = Math.max(bh / 2 + 34, head[1] - bh / 2 - 22);
          px.round(head[0] - 4, head[1] - 9, 6, 6, INK, 2); px.round(head[0] - 3, head[1] - 8, 4, 4, '#ffffff', 1);
          px.round(head[0] + 1, head[1] - 18, 8, 8, INK, 2); px.round(head[0] + 2, head[1] - 17, 6, 6, '#ffffff', 2);
          px.panel(Math.round(cx - bw / 2), Math.round(cy - bh / 2), bw, bh, { fill: '#ffffff', border: INK, shadow: 'rgba(0,0,0,.35)', r: 3 });
          if (pop > 0.9) {
            const sq = 9, x0 = Math.round(cx - 4 * sq), y0 = Math.round(cy - sq / 2 + 3);
            for (let i = 0; i < 8; i++) px.rect(x0 + i * sq, y0, sq, sq, i % 2 ? '#b9c7c5' : '#efeae0');
            const step = Math.min(7, Math.floor(k / 0.16));
            px.icon('pawn', x0 + step * sq + 1, y0 - 4, TEAL_TEXT);
            px.icon('queen', x0 + 7 * sq + 1, y0 - 4, step >= 7 ? GOLD : '#c9c4b8');
          }
        }
      }
    }
    if (sc.mode === 'track') drawTrackHud(sc, t - SHOT.E, px, st, proj);

    // 자막
    if (t < SHOT.END) {
      for (const s of SUBS) {
        if (t < s.t0 || t > s.t1) continue;
        const L = layoutSub(px, s.text, landscape);
        const appear = clamp((t - s.t0) / 0.15);
        const x = Math.round((W - L.w) / 2), y = H - L.h - (landscape ? 6 : 12) + Math.round((1 - appear) * 6);
        px.panel(x, y, L.w, L.h, { fill: PAPER, border: INK, shadow: 'rgba(0,0,0,.4)', sy: 2 });
        px.round(x + 6, y - 5, 12, 11, INK, 2);
        px.round(x + 7, y - 4, 10, 9, TEAL, 2);
        px.icon('pawn', x + 9, y - 4, '#ffffff');
        let shown = Math.floor((t - s.t0) * CPS) + 1;
        L.lines.forEach((line, i) => {
          const n = global.Pix.plain(line).length;
          px.rich(line, W / 2, y + L.pad + i * L.lh, L.size, { base: INK, hl: TEAL_TEXT, hl2: CORAL }, { align: 'center', chars: shown });
          shown -= n;
        });
      }
    }
    if (t >= SHOT.END) drawEnd(t, px, st);
    if (t < SHOT.A) drawTitle(t, px);
    // E로 넘어갈 때 체스판 무늬로 닫혔다 열기
    if (ED === 'up' ? (t > SHOT.E - 0.4 && t < SHOT.E + 0.5) : (t > SHOT.E - 0.4 && t < SHOT.E + 0.5)) drawWipe(px, t - SHOT.E);
    drawTop(t, px, st);
    // 흰 번쩍: 꿈에서 깸
    if (ED === 'up' && t > 18.5 && t < 18.75) { px.ctx.globalAlpha = 0.85 * (1 - (t - 18.5) / 0.25); px.rect(0, 0, W, H, '#ffffff'); px.ctx.globalAlpha = 1; }
  }
  // 꿈 테두리: 가장자리에 흰 구름 + 옅은 푸른빛
  function drawDreamFrame(px, t) {
    const W = px.w, H = px.h, g = px.ctx;
    const a = clamp((t - DREAM.t0) / 0.35) * (1 - clamp((t - (DREAM.t1 - 0.05)) / 0.05));
    if (a <= 0) return;
    g.globalAlpha = 0.12 * a; px.rect(0, 0, W, H, '#7fa6ff'); g.globalAlpha = 0.92 * a;
    const r = 13;
    const puff = (x, y, rr) => { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, rr, 0, 6.283); g.fill(); };
    for (let x = 0; x <= W + r; x += r * 1.3) { const w = Math.sin(x * 0.3 + t * 2) * 2; puff(x, -2 + w, r); puff(x + r * 0.6, H + 2 - w, r); }
    for (let y = 0; y <= H + r; y += r * 1.3) { const w = Math.sin(y * 0.3 + t * 2) * 2; puff(-2 + w, y, r); puff(W + 2 - w, y + r * 0.6, r); }
    g.globalAlpha = 1;
  }
  function drawWipe(px, k) {
    // k: E 기준 상대 시각 (-0.4 → 0 닫힘, 0 → 0.5 열림)
    const W = px.w, H = px.h, cell = 12, nx = Math.ceil(W / cell), ny = Math.ceil(H / cell);
    const close = k < 0 ? seg(k, -0.4, -0.02) : 1 - seg(k, 0.02, 0.5);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const th = ((i + j) / (nx + ny)) * 0.7 + ((i + j) % 2 ? 0.3 : 0);
      if (close < 1 - th * 0.999 && !(close >= 1)) { if (close <= th) continue; }
      if (close <= th) continue;
      px.rect(i * cell, j * cell, cell, cell, (i + j) % 2 ? '#f4f8fc' : '#bfd0e2');
    }
  }
  function drawTrackHud(sc, u, px, st, proj) {
    const W = px.w;
    const all = [[sc.pose, MAIN_HOPS, 0, true]].concat((sc.otherPoses || []).map((p, i) => [p, othersHops(OTHERS[i]), OTHERS[i].start, false]));
    for (const [p, hops, start, isMain] of all) {
      const ht = proj(global.Pawn.headTop(p));
      hops.forEach((h, i) => {
        const age = u - (h + HOP_D);
        if (age < 0 || age > 0.9) return;
        const sq = start + i + 1;
        if (isMain) {
          // 칸마다 공부 시간이 쌓임
          const y = ht[1] - 18 - Math.round(age * 16);
          px.icon('clock', ht[0] + 16, y + 3, TEAL_TEXT);
          px.text('+2시간', ht[0] + 24, y, 10, '#ffffff', { outline: INK });
        }
        const g = gearOf(sq);
        if (g && g !== gearOf(sq - 1) && (isMain || age < 0.8)) {
          const k = back(clamp(age / 0.2));
          const name = TIER_NAME[g];
          const size = isMain ? 13 : 9;
          const tw = px.textWidth(name, size), bw = Math.round((tw + 14) * k), bh = size + 8;
          if (bw > 6) {
            const gearTop = proj([p.pos[0], p.pos[1] + 32, p.pos[2]]);
            const bx = Math.max(4, Math.min(W - bw - 4, gearTop[0] - bw / 2)), by = Math.max(30, gearTop[1] - bh - (isMain ? 6 : 2));
            px.panel(bx, by, bw, bh, { fill: isMain ? INK : 'rgba(28,31,38,.85)', border: g === 'queen' ? GOLD : TEAL });
            if (k > 0.9) px.text(name, bx + bw / 2, by + 3, size, g === 'queen' ? GOLD : '#ffffff', { align: 'center' });
          }
        }
      });
    }
    // 결승 깃발 '3월 1일'
    if (u > 6.3) {
      const k = back(clamp((u - 6.3) / 0.3));
      const ft = proj([sqX(7) + 18 + 4, 30, laneZ(2)]);
      const bw = Math.round(54 * k), bh = 17;
      if (bw > 6) {
        px.panel(Math.round(ft[0] - bw / 2), ft[1] - bh - 4, bw, bh, { fill: PAPER, border: INK, shadow: 'rgba(0,0,0,.3)' });
        if (k > 0.9) px.text('3월 1일', ft[0], ft[1] - bh - 1, 10, INK, { align: 'center' });
      }
    }
  }

  function drawTitle(t, px) {
    const W = px.w, H = px.h;
    const cell = 12, nx = Math.ceil(W / cell), ny = Math.ceil(H / cell);
    const k = seg(t, 2.35, 3.0);
    const BG = '#16181d';
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const th = ((i + j) / (nx + ny)) * 0.7 + ((i + j) % 2 ? 0.3 : 0);
      if (k > th) continue;
      px.rect(i * cell, j * cell, cell, cell, (i + j) % 2 ? BG : '#1b1e24');
    }
    if (k > 0.05) return;
    // 눈송이
    for (let i = 0; i < 26; i++) {
      const x = Math.round(rand(i + 60) * W + Math.sin(t * 1.4 + i) * 4), y = Math.round(frac(t * (0.08 + rand(i + 61) * 0.06) + rand(i + 62)) * H);
      px.rect(x, y, i % 3 ? 2 : 3, i % 3 ? 2 : 3, i % 2 ? '#ffffff' : '#9fc6e8');
    }
    const cy = Math.round(H * 0.42);
    const a = clamp(t / 0.4);
    px.icon('pawn', W / 2 - 6, cy - 46 + Math.round((1 - a) * 6), TEAL, 2);
    px.text(ED === 'up' ? '업데이트 이야기 #2' : '처음 오신 분께', W / 2, cy - 22, 10, TEAL, { align: 'center' });
    const title = scene.title;
    const n = Math.floor(seg(t, 0.4, 1.3) * title.length);
    px.text(title, W / 2, cy - 4, 16, '#ffffff', { align: 'center', chars: n, shadow: '#000000' });
    if (t > 1.4) px.text(ED === 'up' ? '개발자 폰의 이야기' : '개발자 폰이 알려 드려요', W / 2, cy + 22, 10, '#9aa0a8', { align: 'center' });
    if (scene.waiting && Math.floor(t * 2) % 2 === 0) {
      px.icon('play', W / 2 - 34, cy + 52, '#ffffff');
      px.text('눌러서 보기', W / 2 + 6, cy + 49, 10, '#ffffff', { align: 'center' });
    }
  }

  function drawTop(t, px, st) {
    const W = px.w;
    const ui = scene.ui || {};
    const n = 8, sq = 7, x0 = Math.round(W / 2 - (n * sq) / 2), y0 = 13;
    const pos = Math.min(n - 1, Math.floor((t / DUR) * n));
    px.rect(x0 - 1, y0 - 1, n * sq + 2, sq + 2, 'rgba(0,0,0,.45)');
    for (let i = 0; i < n; i++) px.rect(x0 + i * sq, y0, sq, sq, i <= pos ? (i % 2 ? '#7fd8de' : '#bfeef2') : (i % 2 ? '#3a3f47' : '#5a606a'));
    const end = t >= DUR - 0.6;
    px.icon(end ? 'queen' : 'pawn', x0 + pos * sq + 1, y0 - 9, '#ffffff');
    px.icon(end ? 'queen' : 'pawn', x0 + pos * sq, y0 - 10, INK);
    if (ui.hideButtons) return;
    px.panel(6, 4, 20, 18, { fill: 'rgba(28,31,38,.85)', border: '#ffffff', r: 2 });
    px.icon(ui.muted ? 'soundOff' : 'soundOn', 12, 9, '#ffffff');
    scene.buttons.push({ id: 'sound', x: 6, y: 4, w: 20, h: 18, label: ui.muted ? '소리 켜기' : '소리 끄기' });
    if (ui.embed && (scene.waiting || t >= SHOT.END)) {
      const tw = px.textWidth('닫기', 10), bw = 6 + tw + 5 + 5 + 6;
      px.panel(W - bw - 6, 4, bw, 18, { fill: 'rgba(28,31,38,.85)', border: '#ffffff', r: 2 });
      px.text('닫기', W - bw - 6 + 6, 7, 10, '#ffffff');
      px.icon('cross', W - 6 - 6 - 5, 10, '#ffffff');
      scene.buttons.push({ id: 'close', x: W - bw - 6, y: 4, w: bw, h: 18, label: '닫기' });
    } else if (t < SHOT.END) {
      const bw = 58;
      px.panel(W - bw - 6, 4, bw, 18, { fill: 'rgba(28,31,38,.85)', border: '#ffffff', r: 2 });
      px.text('건너뛰기', W - bw - 6 + 6, 7, 10, '#ffffff');
      px.icon('skip', W - 16, 10, '#ffffff');
      scene.buttons.push({ id: 'skip', x: W - bw - 6, y: 4, w: bw, h: 18, label: '건너뛰기' });
    }
  }

  function drawEnd(t, px, st) {
    const W = px.w, H = px.h;
    const ui = scene.ui || {};
    const k = back(clamp((t - SHOT.END - 0.1) / 0.45));
    const two = !!ui.tryOn; // 앱 안: '방학 준비 시작' + '다시 보기'
    const cw = Math.min(W - 16, 204), ch = two ? 132 : 104;
    const x = Math.round((W - cw) / 2), y = Math.round(H - ch - 14 + (1 - k) * (ch + 20));
    px.panel(x, y, cw, ch, { fill: PAPER, border: INK, shadow: 'rgba(0,0,0,.45)', sy: 3 });
    px.round(x + 10, y + 10, 40, 14, TEAL, 2);
    px.text('새 시즌', x + 30, y + 12, 10, '#ffffff', { align: 'center' });
    px.text(ED === 'up' ? '그래서 만들었어요' : '3월 1일까지', x + 56, y + 12, 10, MUTED, { weight: 700 });
    px.text('겨울 시즌', x + cw / 2, y + 32, 16, INK, { align: 'center' });
    px.text('방학에 공부한 시간만큼 승급해요', x + cw / 2, y + 54, 10, MUTED, { align: 'center', weight: 700 });
    const button = (id, label, icon, bx, by, bw, primary) => {
      px.panel(bx, by, bw, 20, primary ? { fill: INK, border: INK, shadow: 'rgba(0,0,0,.3)' } : { fill: PAPER, border: INK });
      const [iw, ih] = px.iconSize(icon);
      const cw2 = iw + 5 + px.textWidth(label, 10);
      const ix = Math.round(bx + (bw - cw2) / 2);
      px.icon(icon, ix, by + Math.round((20 - ih) / 2), primary ? TEAL : INK);
      px.text(label, ix + iw + 5, by + 4, 10, primary ? '#ffffff' : INK);
      if (k > 0.9) scene.buttons.push({ id, x: bx, y: by, w: bw, h: 20, label });
    };
    if (two) {
      const bw = cw - 24, bx = x + 12;
      button('ot', '방학 준비 시작', 'play', bx, y + ch - 56, bw, true);
      button('replay', '다시 보기', 'replay', bx, y + ch - 30, bw, false);
    } else {
      const bw = 76;
      button('replay', '다시 보기', 'replay', Math.round(x + (cw - bw) / 2), y + ch - 30, bw, true);
    }
    for (let i = 0; i < 6; i++) {
      const ph = frac(t * 0.8 + i / 6);
      px.sparkle(x + 12 + ((i * 37) % (cw - 24)), y - 6 - Math.round(ph * 20), ph < 0.5 ? 2 : 1, i % 2 ? GOLD : '#ffffff');
    }
  }

  // ---------- 소리 일정 ----------
  function cues() {
    const q = [];
    q.push({ t: 0.35, s: 'wipe' }, { t: 2.4, s: 'wipe' });
    for (const s of SUBS) {
      const n = global.Pix.plain(s.text).replace(/\s/g, '').length;
      for (let i = 0; i < n; i += 2) q.push({ t: s.t0 + i / CPS, s: 'blip', f: 620 + (i % 4) * 40 });
    }
    const E0 = SHOT.E;
    if (ED === 'up') {
      q.push({ t: 3.0, s: 'wind', dur: 10, vol: 0.05 });
      q.push({ t: CIRCLE.t0, s: 'marker', dur: CIRCLE.t1 - CIRCLE.t0 });
      for (const h of [5.75, 6.55, 7.35]) q.push({ t: h, s: 'hop' });
      q.push({ t: 5.2, s: 'jingleS' });
      q.push({ t: 8.0, s: 'hop' }, { t: 8.42, s: 'hop' }, { t: 8.97, s: 'thud' });
      q.push({ t: 9.0, s: 'pop', f: 700 });
      q.push({ t: SWIPE.t0, s: 'swipe' }, { t: SWIPE.t1 + 0.1, s: 'tap' });
      q.push({ t: 11.2, s: 'blank' });
      q.push({ t: 12.25, s: 'whoosh' }, { t: 12.6, s: 'thud' });
      q.push({ t: 13.0, s: 'dreamIn' });
      for (let tt = 13.6; tt < 16.4; tt += 0.32) q.push({ t: tt, s: 'tick' });
      for (const f of FLIPS) q.push({ t: f.t, s: 'flip' });
      q.push({ t: 16.3, s: 'stamp' });
      q.push({ t: 16.55, s: 'shock' }, { t: 17.15, s: 'shock' });
      q.push({ t: 18.45, s: 'whoosh' }, { t: 18.5, s: 'poof' }, { t: 19.3, s: 'thud' });
      q.push({ t: 19.65, s: 'whoosh' }, { t: 19.7, s: 'idea' });
      for (let i = 0; i < 8; i++) q.push({ t: 20.2 + i * 0.16, s: 'blip', f: 520 + i * 60 });
    }
    // E·F (두 편 같음)
    q.push({ t: E0 - 0.4, s: 'wipe' }, { t: E0, s: 'wind', dur: DUR - E0, vol: 0.04 });
    MAIN_HOPS.forEach((h, i) => {
      q.push({ t: E0 + h, s: 'hop' }, { t: E0 + h + HOP_D, s: 'crunch' });
      const sq = i + 1, g = gearOf(sq);
      if (g && g !== gearOf(sq - 1)) q.push({ t: E0 + h + HOP_D + 0.02, s: 'rank', n: { knight: 72, bishop: 76, rook: 79, queen: 84 }[g] });
    });
    OTHERS.forEach((o) => othersHops(o).forEach((h) => q.push({ t: E0 + h + HOP_D, s: 'crunch', v: 0.5 })));
    q.push({ t: SHOT.END, s: 'wipe' }, { t: SHOT.END + 0.3, s: 'winter' });
    return q.filter((x) => x.t < DUR).sort((a, b) => a.t - b.t);
  }

  scene.cues = cues;
  scene.SHOT = SHOT;
  scene.SUBS = SUBS;
  scene.poseRoom = poseRoom;
  scene.poseTrack = poseTrack;
  scene.LAYOUT = { POS_A, BED_SIT, BED_LIE, POS_D, CALP, TRACK: TR };
  global.CutsceneScene = scene;
})(typeof window !== 'undefined' ? window : globalThis);
