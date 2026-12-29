// 개발자 폰 캐릭터: 적은 픽셀(큰 블록)로 만든 체스 폰. 가로 6칸 × 세로 10칸.
// 블록 한 칸 = U(2.2) 세계 단위. 장면이 쓰는 좌표(손 위치·머리 높이)는 예전 단위 그대로 받는다.
(function (global) {
  'use strict';
  const { Vox, buildMesh, boxesToArray, M4 } = global.Vox3D;

  const U = 2.2;
  const C = {
    ivory: 0xf6f1e6, base: 0xd9d1bf, rim: 0xc8bfac,
    teal: 0x04becd, tealDark: 0x0398a5, mitt: 0x22b8c6,
    eye: 0x1c1f26, shine: 0xffffff, blush: 0xff9aa2, mouth: 0x5b2f33, tongue: 0xff7f8a,
    sweat: 0x8fd8ff,
  };

  // 몸: 칸 좌표 x,z는 -3..2 (가운데가 0), y는 0부터
  //  y0 받침 6×6(모서리 깎음) · y1 4×4 · y2~3 목 2×2 · y4 청록 목도리 6×6(모서리 깎음)
  function bodyVox(scarf) {
    const v = new Vox({ jitter: 0.03 });
    const sc = scarf || [C.teal, C.tealDark];
    const corner = (x, z, n) => (x === -n || x === n - 1) && (z === -n || z === n - 1);
    for (let x = -3; x <= 2; x++) for (let z = -3; z <= 2; z++) if (!corner(x, z, 3)) v.set(x, 0, z, C.base);
    v.box(-2, 1, -2, 1, 1, 1, C.ivory);
    v.box(-1, 2, -1, 0, 3, 0, C.ivory);
    // 목도리는 머리만큼 넓게 (머리 밑으로 청록 띠가 보이게)
    for (let x = -3; x <= 2; x++) for (let z = -3; z <= 2; z++) if (!corner(x, z, 3)) v.set(x, 4, z, (x + z + 6) % 3 ? sc[0] : sc[1]);
    return v;
  }
  const BODY_TOP = 5; // 칸

  // 머리: 6×5×6 네모 상자 (모서리를 깎으면 작은 칸에서는 모자처럼 보여서 깎지 않는다). 가운데 = (0, 2.5, 0)
  function headVox() {
    return new Vox({ jitter: 0.02 }).box(-3, 0, -3, 2, 4, 2, C.ivory);
  }
  const HEAD_H = 5, FACE_Z = 3; // 앞면은 z = 3

  // 얼굴: 반 칸(0.5) 격자에 [열, 행, 색]. 열 -6..5, 행은 머리 가운데 기준 (0이 가운데 바로 위)
  function face(px, depth = 0.05) { // 얇게: 옆면이 어두운 테두리로 보이지 않게
    const boxes = [];
    for (const [c, r, col] of px) {
      const x = c * 0.5, y = HEAD_H / 2 + r * 0.5;
      boxes.push([x, y, FACE_Z, x + 0.5, y + 0.5, FACE_Z + depth, col]);
    }
    return new Float32Array(boxesToArray(boxes));
  }
  const K = C.eye, W = C.shine;
  const sq = (c, r, col = K) => [[c, r, col], [c + 1, r, col], [c, r + 1, col], [c + 1, r + 1, col]];
  const EYES = {
    normal: [...sq(-4, 0), ...sq(2, 0)],
    sparkle: [...sq(-4, 0), ...sq(2, 0)].map(([c, r, col]) => [c, r, (c === -4 || c === 2) && r === 1 ? W : col]),
    blink: [[-4, 0, K], [-3, 0, K], [2, 0, K], [3, 0, K]],
    happy: [[-4, 1, K], [-3, 1, K], [2, 1, K], [3, 1, K]],
    squeeze: [[-4, 1, K], [-3, 0, K], [3, 1, K], [2, 0, K]], // 바깥이 높고 안쪽이 낮은 \ /
    worried: [[-4, 0, K], [3, 0, K]], // 멍: 콩알
    wide: [...sq(-4, -1), ...sq(2, -1), [-4, 1, W], [-3, 1, K], [2, 1, W], [3, 1, K], [-4, 2, K], [-3, 2, K], [2, 2, K], [3, 2, K]], // 놀람: 세로로 큰 눈 + 반짝
  };
  const M = C.mouth;
  const MOUTHS = {
    closed: [[-1, -2, M], [0, -2, M]],
    smile: [[-2, -1, M], [-1, -2, M], [0, -2, M], [1, -1, M]],
    open: [[-1, -2, M], [0, -2, M], [-1, -3, C.tongue], [0, -3, C.tongue]],
    o: [...sq(-1, -3, M)],
    wavy: [[-2, -2, M], [-1, -3, M], [0, -2, M], [1, -3, M]],
    flat: [[-2, -2, M], [-1, -2, M], [0, -2, M], [1, -2, M]],
  };
  const BLUSH = [[-6, -1, C.blush], [-5, -1, C.blush], [4, -1, C.blush], [5, -1, C.blush]];

  // 손: 한 칸짜리 청록 블록. 가리키기·엄지는 작은 막대 하나
  function handMesh(extra) {
    const boxes = [[0, 0, 0, 1, 1, 1, C.mitt]];
    if (extra === 'point') boxes.push([0.3, 0.3, 1, 0.7, 0.7, 1.6, C.mitt]);
    if (extra === 'thumb') boxes.push([0.3, 1, 0.3, 0.7, 1.5, 0.7, C.mitt]);
    return new Float32Array(boxesToArray(boxes));
  }
  const FINGER = (0.5 + 0.6) * U; // 손 가운데에서 손가락 끝까지 (세계 단위)

  // 땀방울: 반 칸 두 개
  function sweatMesh() {
    return new Float32Array(boxesToArray([[0, 0, 0, 0.5, 0.5, 0.4, C.sweat], [0, 0.5, 0, 0.5, 0.9, 0.4, 0xd6f3ff]]));
  }


  // 시즌 등급 머리 장식 (2026-12 겨울 시즌). 반 칸 격자: 머리 x -6..5, y 0..9, z -6..5 (앞이 +z), 머리 위가 y 10
  const G = { ink: 0x2a2f38, steel: 0xaab2bb, steelD: 0x7f8994, white: 0xffffff, stone: 0xb3ada2, stoneD: 0x8f897e, gold: 0xf2c14e, goldD: 0xd29a2a };
  const per = (x, z, n = 6) => x === -n || x === n - 1 || z === -n || z === n - 1;
  const GEAR = {
    knight() { // 은색 투구 + 검은 말 머리 장식, 청록 갈기
      const v = new Vox({ jitter: 0.04 });
      v.box(-6, 10, -6, 5, 11, 5, G.steel);
      for (let x = -7; x <= 6; x++) for (let z = -7; z <= 6; z++) if (per(x, z, 7)) { v.set(x, 8, z, G.steelD); v.set(x, 9, z, G.steelD); }
      const prof = { 12: [-4, 2], 13: [-3, 1], 14: [-3, 0], 15: [-3, 1], 16: [-3, 3], 17: [-3, 4], 18: [-3, 4], 19: [-3, 2], 20: [-2, 1], 21: [-2, -1], 22: [-2, -2] };
      for (const y in prof) for (let z = prof[y][0]; z <= prof[y][1]; z++) { v.set(-1, +y, z, G.ink); v.set(0, +y, z, G.ink); }
      for (let y = 14; y <= 20; y++) { v.set(-1, y, -4, C.teal); v.set(0, y, -4, C.teal); }
      v.set(-2, 19, 1, G.white); v.set(1, 19, 1, G.white);
      return v;
    },
    bishop() { // 검은 주교 모자, 흰 빗금, 청록 구슬
      const v = new Vox({ jitter: 0.03 });
      for (const [y0, y1, h] of [[10, 11, 5], [12, 13, 4], [14, 15, 3], [16, 17, 2], [18, 18, 1]]) v.box(-h, y0, -h, h - 1, y1, h - 1, G.ink);
      v.box(-1, 19, -1, 0, 20, 0, C.teal);
      for (let y = 11; y <= 17; y++) { const x = Math.round(2 - (y - 11) * 4 / 6); const h = y <= 11 ? 5 : y <= 13 ? 4 : y <= 15 ? 3 : 2; if (x >= -h && x <= h - 1) v.set(x, y, h - 1, G.white); }
      return v;
    },
    rook() { // 돌 성벽 왕관
      const v = new Vox({ jitter: 0.07 });
      v.box(-6, 10, -6, 5, 10, 5, G.stone);
      for (let x = -6; x <= 5; x++) for (let z = -6; z <= 5; z++) if (per(x, z)) {
        v.set(x, 11, z, (x + z) % 4 === 0 ? G.stoneD : G.stone); v.set(x, 12, z, G.stone);
        const seg = (z === -6 || z === 5) ? Math.floor((x + 6) / 2) : Math.floor((z + 6) / 2);
        if (seg % 2 === 0) { v.set(x, 13, z, G.stone); v.set(x, 14, z, G.stone); }
      }
      return v;
    },
    queen() { // 금 왕관, 청록 안감·보석
      const v = new Vox({ jitter: 0.03 });
      for (let x = -6; x <= 5; x++) for (let z = -6; z <= 5; z++) if (per(x, z)) { v.set(x, 10, z, G.gold); v.set(x, 11, z, G.goldD); }
      v.box(-5, 10, -5, 4, 12, 4, C.tealDark); v.box(-3, 13, -3, 2, 13, 2, C.tealDark);
      for (let x = -6; x <= 5; x++) for (let z = -6; z <= 5; z++) if (per(x, z)) {
        const a = (z === -6 || z === 5) ? x + 6 : z + 6;
        if (a % 3 === 0 || a === 11) { v.set(x, 12, z, G.gold); v.set(x, 13, z, G.gold); if (a % 6 === 0 || a === 11) v.set(x, 14, z, G.gold); }
      }
      v.box(-1, 14, -1, 0, 16, 0, G.gold);
      v.set(-1, 10, 6, C.teal); v.set(0, 10, 6, C.teal); v.set(-1, 11, 6, C.teal); v.set(0, 11, 6, C.teal);
      return v;
    },
  };
  const GEAR_TOP = { knight: 22, bishop: 20, rook: 14, queen: 16 }; // 장식 꼭대기 (반 칸)

  // opts.scarf: [색, 어두운 색] 목도리 색 (겨울 시즌의 다른 폰들)
  function create(R, opts = {}) {
    const P = {
      body: R.mesh(buildMesh(bodyVox(opts.scarf), { ao: 0.9 })),
      head: R.mesh(buildMesh(headVox(), { ao: 0.7 })),
      hand: R.mesh(handMesh()),
      point: R.mesh(handMesh('point')),
      thumb: R.mesh(handMesh('thumb')),
      sweat: R.mesh(sweatMesh()),
      eyes: {}, mouths: {},
      blush: R.mesh(face(BLUSH, 0.03)),
    };
    for (const k in EYES) P.eyes[k] = R.mesh(face(EYES[k]));
    for (const k in MOUTHS) P.mouths[k] = R.mesh(face(MOUTHS[k]));
    P.gear = {};
    P.R = R;
    return P;
  }

  const AXIS = [0.5, 0, 0.5]; // 예전 단위에서 몸 가운데 축
  const HEAD_AT = [0.5, BODY_TOP * U + (HEAD_H / 2) * U, 0.5]; // = 16.5
  const DEFAULT = {
    pos: [0, 0, 0], rotY: 0, lean: [0, 0], squash: 1,
    head: [0, 0, 0], bob: 0,
    handL: [-7.6, 8.5, 2.5], handR: [8.6, 8.5, 2.5], handRotL: [0, 0, 0], handRotR: [0, 0, 0],
    eyes: 'normal', mouth: 'closed', blush: true, sweat: 0, tint: null, hidden: false,
    gear: null, gearPop: 1, // 머리 장식: knight·bishop·rook·queen, gearPop은 쓸 때 커지는 정도(0~1.x)
  };
  function rootOf(s) {
    const sq = s.squash, wide = 1 + (1 - sq) * 0.6;
    return M4.compose(s.pos, [s.lean[0], s.rotY, s.lean[1]], [wide, sq, wide], AXIS);
  }

  // 자세 → 그릴 것 목록. 손 좌표는 예전 몸 단위(가운데 0.5, 바닥 0)
  function items(P, pose) {
    const s = Object.assign({}, DEFAULT, pose);
    if (s.hidden) return [];
    const root = rootOf(s);
    const bm = M4.mul(root, M4.compose(AXIS, [0, 0, 0], [U, U, U], [0, 0, 0]));
    const hm = M4.mul(root, M4.compose([HEAD_AT[0], HEAD_AT[1] + s.bob, HEAD_AT[2]], s.head, [U, U, U], [0, HEAD_H / 2, 0]));
    const tint = s.tint || undefined;
    // 머리(얼굴)는 그림자를 받지 않고, 눈·입·볼은 그림자를 만들지 않는다 (2026-11-24 사용자: 얼굴의 그림자가 부자연스러움)
    const out = [
      { mesh: P.body, m: bm, tint },
      { mesh: P.head, m: hm, tint, recv: false },
      { mesh: P.eyes[s.eyes] || P.eyes.normal, m: hm, tint, shadow: false, recv: false },
      { mesh: P.mouths[s.mouth] || P.mouths.closed, m: hm, tint, shadow: false, recv: false },
    ];
    if (s.blush) out.push({ mesh: P.blush, m: hm, tint, shadow: false, recv: false });
    if (s.gear && GEAR[s.gear] && s.gearPop > 0) {
      if (!P.gear[s.gear]) P.gear[s.gear] = P.R.mesh(buildMesh(GEAR[s.gear](), { ao: 0.8 }));
      const k = 0.5 * s.gearPop; // 머리 위(반 칸 y=10)를 기준으로 커진다
      out.push({ mesh: P.gear[s.gear], m: M4.mul(hm, M4.compose([0, 5, 0], [0, 0, 0], [k, k, k], [0, 10, 0])), tint, recv: false });
    }
    if (s.sweat > 0) {
      const k = s.sweat;
      const sm = M4.mul(hm, M4.compose([3.05, 3.4 - (1 - k) * 0.8, 1.6], [0, 0, 0], [k, k, 1], [0.25, 0.45, 0.2]));
      out.push({ mesh: P.sweat, m: sm, shadow: false, recv: false, emit: 0.35 });
    }
    for (const [hp, hr, pt, th] of [[s.handL, s.handRotL, s.pointL, s.thumbL], [s.handR, s.handRotR, s.pointR, false]]) {
      if (!hp) continue;
      out.push({ mesh: pt ? P.point : th ? P.thumb : P.hand, m: M4.mul(root, M4.compose(hp, hr, [U, U, U], [0.5, 0.5, 0.5])), tint });
    }
    return out;
  }

  // 세계 좌표 구하기 (말풍선 위치 등)
  function headTop(pose) {
    const s = Object.assign({}, DEFAULT, pose);
    return M4.apply(rootOf(s), [0.5, HEAD_AT[1] + 6.5 + s.bob, 0.5]);
  }
  function handWorld(pose, which) {
    const s = Object.assign({}, DEFAULT, pose);
    return M4.apply(rootOf(s), which === 'L' ? s.handL : s.handR);
  }

  global.Pawn = { create, items, headTop, handWorld, C, DEFAULT, EYES, MOUTHS, FINGER, U, GEAR_TOP };
})(typeof window !== 'undefined' ? window : globalThis);
