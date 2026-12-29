// 겨울 이야기 무대: 방(침대·책상·창문·달력), 창밖 풍경(밤·낮), 눈 덮인 체스 길, 깃발, 이불
// 방 좌표: 바닥 윗면 y = 0, 뒷벽 안쪽 z = -16, 왼벽 안쪽 x = -44. 한 칸 = 세계 1단위 (캐릭터 한 블록 = 2.2)
// 체스 길(snowField)은 반 해상도로 만든다: 한 칸 = 세계 2단위 (그릴 때 ×2). 삼각형 수를 줄이려고.
(function (global) {
  'use strict';
  const { Vox } = global.Vox3D;

  const W = {
    wood: 0xc99a6a, woodAlt: 0xbb8b5c, woodGap: 0x9a6c46,
    wall: 0xf3e6cf, wallAlt: 0xeadabf, wains: 0xb48357, wainsAlt: 0xa77751, trim: 0xe2c49c,
    frame: 0xf6f1e8, frameD: 0xd9d2c4,
    night: 0x1e2b4c, nightAlt: 0x223258, moon: 0xfff1bd, star: 0xffffff,
    day: 0x9fd0f2, dayAlt: 0xb3dbf6, sun: 0xffe58a, cloud: 0xffffff,
    roof: 0x5a4a63, roofD: 0x4a3c52, house: 0x3b4a6b, houseD: 0x33405e, lit: 0xffd36b,
    bedWood: 0x8f5d3d, bedWoodD: 0x7a4e33, sheet: 0xf7f4ee, blanket: 0x8db6de, blanketAlt: 0x77a4d2, pillow: 0xffffff,
    desk: 0xa06d48, deskD: 0x8a5c3c, book1: 0x04becd, book2: 0xff9aa2, book3: 0xffd23f, lampBase: 0x2a2f38, lampShade: 0xfff3d6,
    calBoard: 0xfffdf8, calRing: 0x2a2f38, calRed: 0xe8505b, rug: 0x7fcfd6, rugAlt: 0x66bcc4,
    snow: 0xf7fbff, snowB: 0xe3edf6, sqLight: 0xf4f8fc, sqDark: 0xbfd0e2, sqRim: 0x9fb3c9, pine: 0x2f6b55, pineD: 0x245a47, trunk: 0x6b4a33,
    pole: 0xd9d2c4, flag: 0x04becd, flagD: 0x0398a5,
  };

  // ---------- 방 ----------
  const ROOM = { left: 44, right: 64, back: 16, front: 36, height: 50 };
  const BED = { x0: -43, x1: -15, z0: -15, z1: 14, top: 8 }; // 이불 윗면 높이 8 (z >= -5)
  const WINDOW = { x0: 6, x1: 32, y0: 22, y1: 46 };          // 뒷벽 창 (안쪽은 뚫려 있고 뒤에 바깥 풍경)
  const CAL = { x0: -11, x1: 1, y0: 17, y1: 33 };            // 뒷벽 달력 판 (종이는 텍스처로 앞에 붙인다)
  const DESK = { x0: 38, x1: 62, z0: -15, z1: -3, top: 14 };

  function room() {
    const v = new Vox({ jitter: 0.05 });
    const { left, right, back, front, height } = ROOM;
    // 나무 바닥 (판자는 x 방향으로 길게, z 4칸마다 틈)
    for (let x = -left; x <= right; x++) for (let z = -back; z <= front; z++) {
      const row = Math.floor((z + back) / 4), gap = (z + back) % 4 === 0;
      const joint = (x + left + row * 9) % 23 === 0;
      v.set(x, -1, z, gap || joint ? W.woodGap : row % 2 ? W.woodAlt : W.wood);
    }
    // 뒷벽·왼벽: 아래는 나무 판, 위는 줄무늬 벽지
    const wallCol = (a, y) => y <= 9 ? ((a % 8 === 0) ? W.wainsAlt : W.wains) : y === 10 ? W.trim : (Math.floor(a / 3) % 2 ? W.wallAlt : W.wall);
    const { x0, x1, y0, y1 } = WINDOW;
    for (let x = -left - 1; x <= right; x++) for (let y = 0; y < height; y++) {
      const inWin = x >= x0 && x <= x1 && y >= y0 && y <= y1;
      if (!inWin) { v.set(x, y, -back - 1, wallCol(x + left, y)); continue; }
      // 창: 테두리와 가운데 십자만 남기고 뚫는다 (뒤에 바깥 풍경 메시)
      const edge = x <= x0 + 1 || x >= x1 - 1 || y <= y0 + 1 || y >= y1 - 1;
      const mull = Math.abs(x - (x0 + x1) / 2) < 1 || Math.abs(y - (y0 + y1) / 2) < 1;
      if (edge || mull) v.set(x, y, -back - 1, W.frame);
    }
    for (let z = -back; z <= front; z++) for (let y = 0; y < height; y++) v.set(-left - 1, y, z, wallCol(z + back, y));
    // 창턱
    v.box(x0 - 1, y0 - 1, -back, x1 + 1, y0 - 1, -back + 2, W.frame);
    v.box(x0 - 1, y0 - 2, -back, x1 + 1, y0 - 2, -back, W.frameD);
    // 달력 판 + 빨간 머리 + 고리
    v.box(CAL.x0, CAL.y0, -back, CAL.x1, CAL.y1, -back, W.calBoard);
    v.box(CAL.x0, CAL.y1 + 1, -back, CAL.x1, CAL.y1 + 2, -back, W.calRed);
    for (let x = CAL.x0 + 2; x <= CAL.x1 - 2; x += 3) v.set(x, CAL.y1 + 3, -back + 1, W.calRing);
    v.set((CAL.x0 + CAL.x1) >> 1, CAL.y1 + 5, -back, W.calRing); // 못
    // 침대: 나무 틀, 머리판, 매트리스, 베개, 이불(아래쪽)
    const B = BED;
    v.box(B.x0, 0, B.z0, B.x1, 3, B.z1, W.bedWood);
    v.box(B.x0, 0, -back, B.x1, 15, -back + 1, W.bedWood);
    v.box(B.x0 + 1, 14, -back, B.x1 - 1, 15, -back + 1, W.bedWoodD);
    v.box(B.x0 + 1, 4, B.z0 + 1, B.x1 - 1, 6, B.z1 - 1, W.sheet);
    v.box(B.x0 + 4, 7, B.z0 + 1, B.x1 - 4, 8, B.z0 + 6, W.pillow);
    for (let x = B.x0; x <= B.x1; x++) for (let z = B.z0 + 10; z <= B.z1; z++) {
      v.set(x, 7, z, Math.floor((z - B.z0) / 3) % 2 ? W.blanketAlt : W.blanket);
      if (x === B.x0 || x === B.x1 || z === B.z1) for (let y = 4; y <= 6; y++) v.set(x + (x === B.x0 ? -1 : x === B.x1 ? 1 : 0), y, z + (z === B.z1 ? 1 : 0), W.blanketAlt);
    }
    // 책상 + 책 + 스탠드
    const D = DESK;
    v.box(D.x0, D.top - 1, D.z0, D.x1, D.top - 1, D.z1, W.desk);
    for (const [x, z] of [[D.x0, D.z1], [D.x1, D.z1], [D.x0, D.z0], [D.x1, D.z0]]) v.box(x, 0, z, x, D.top - 2, z, W.deskD);
    v.box(D.x0 + 3, D.top, D.z0 + 2, D.x0 + 9, D.top + 1, D.z0 + 7, W.book1);
    v.box(D.x0 + 4, D.top + 2, D.z0 + 2, D.x0 + 9, D.top + 2, D.z0 + 6, W.book2);
    v.box(D.x0 + 3, D.top + 3, D.z0 + 3, D.x0 + 8, D.top + 3, D.z0 + 6, W.book3);
    v.box(D.x1 - 6, D.top, D.z0 + 2, D.x1 - 3, D.top, D.z0 + 5, W.lampBase);
    v.box(D.x1 - 5, D.top + 1, D.z0 + 3, D.x1 - 4, D.top + 7, D.z0 + 4, W.lampBase);
    v.box(D.x1 - 8, D.top + 8, D.z0 + 1, D.x1 - 1, D.top + 10, D.z0 + 6, W.lampShade);
    // 둥근 깔개
    for (let x = -12; x <= 18; x++) for (let z = 4; z <= 26; z++) {
      const dx = (x - 3) / 15, dz = (z - 15) / 11;
      if (dx * dx + dz * dz <= 1) v.set(x, 0, z, (Math.round(Math.hypot(dx, dz) * 4) % 2) ? W.rugAlt : W.rug);
    }
    return v;
  }
  // 방 메시에서 안 보이는 면 빼기 (벽 뒷면, 바닥 아랫면)
  const roomSkip = (nx, ny, nz, x, y, z) => (nz < 0 && z <= -ROOM.back - 1) || (ny < 0 && y <= -1) || (nx < 0 && x <= -ROOM.left - 1);

  // 창밖 풍경: 하늘 판(z = -38)과 눈 덮인 지붕 줄(z = -28). day = 낮(꿈에서 날이 지나갈 때)
  function outside(day) {
    const v = new Vox({ jitter: 0.04 });
    const zs = -38, zh = -28;
    for (let x = -14; x <= 52; x++) for (let y = 4; y <= 66; y++) {
      let c = day ? ((x + y) % 9 === 0 ? W.dayAlt : W.day) : ((x + y) % 7 === 0 ? W.nightAlt : W.night);
      if (!day && (x * 7 + y * 13) % 31 === 0) c = W.star;
      v.set(x, y, zs, c);
    }
    // 달 / 해
    const [mx, my] = day ? [12, 50] : [26, 50];
    for (let x = -4; x <= 4; x++) for (let y = -4; y <= 4; y++) if (x * x + y * y <= 14) v.set(mx + x, my + y, zs + 1, day ? W.sun : W.moon);
    if (day) for (const [cx, cy] of [[30, 54], [40, 46]]) { v.box(cx - 4, cy, zs + 1, cx + 4, cy + 1, zs + 1, W.cloud); v.box(cx - 2, cy + 2, zs + 1, cx + 2, cy + 2, zs + 1, W.cloud); }
    // 지붕 줄: 집 몸통 + 세모 지붕 + 지붕 위 눈 + 불 켜진 창
    const houses = [[-12, 10, 16], [0, 12, 20], [14, 9, 14], [25, 13, 22], [40, 11, 17]];
    for (const [hx, hw, hh] of houses) {
      v.box(hx, 4, zh, hx + hw, hh, zh, day ? W.houseD : W.house);
      for (let k = 0; k <= Math.ceil(hw / 2) + 1; k++) {
        const y = hh + 1 + k;
        for (let x = hx - 1 + k; x <= hx + hw + 1 - k; x++) v.set(x, y, zh, k === 0 ? W.roofD : W.roof);
        // 지붕 끝에 쌓인 눈
        v.set(hx - 1 + k, y + 1, zh, W.snow); v.set(hx + hw + 1 - k, y + 1, zh, W.snow);
      }
      for (let x = hx + 2; x <= hx + hw - 2; x += 4) v.box(x, hh - 5, zh + 1, x + 1, hh - 3, zh + 1, day ? W.frameD : W.lit);
    }
    // 아래 눈 덮인 땅
    v.box(-14, 2, zh - 1, 52, 5, zh + 2, W.snow);
    return v;
  }

  // ---------- 눈 덮인 체스 길 (E·F 장면) ----------
  // 세계 좌표: 칸 i는 x ∈ [i*14, i*14+14], 줄 k(0이 카메라 쪽)는 z = -k*18 가운데 폭 14
  const TRACK = { SQ: 14, N: 8, LANE: 18, LANES: 4, SCALE: 2 };
  function snowField() {
    const v = new Vox({ jitter: 0.05 });
    const S = TRACK.SCALE, sq = TRACK.SQ / S, lane = TRACK.LANE / S, N = TRACK.N, L = TRACK.LANES;
    const xA = -22, xB = N * sq + 70, zA = -(L - 1) * lane - 26, zB = 20;
    for (let x = xA; x <= xB; x++) for (let z = zA; z <= zB; z++) v.set(x, -1, z, (x * 3 + z * 7) % 11 === 0 ? W.snowB : W.snow);
    // 줄마다 8칸, 칸 테두리
    for (let k = 0; k < L; k++) {
      const zc = -k * lane;
      for (let i = 0; i < N; i++) for (let a = 0; a < sq; a++) for (let b = -sq / 2 + 0.5; b < sq / 2; b++) {
        const x = i * sq + a, z = Math.floor(zc + b);
        const rim = a === 0 || a === sq - 1 || b === -sq / 2 + 0.5 || b === sq / 2 - 0.5;
        v.set(x, 0, z, rim ? W.sqRim : (i + k) % 2 ? W.sqDark : W.sqLight);
      }
    }
    // 결승선: 8번째 칸 바로 뒤, 모든 줄을 가로지르는 청록·흰 체크 띠 (세계 x 112~118)
    for (let x = N * sq; x < N * sq + 3; x++) for (let z = -(L - 1) * lane - sq / 2 - 1; z <= sq / 2; z++) v.set(x, 0, z, (x + z) % 2 ? W.flag : W.snow);
    // 길 사이 눈 둔덕
    for (let k = 0; k < L - 1; k++) for (let x = -3; x < N * sq + 3; x += 5) {
      const zc = Math.floor(-k * lane - lane / 2), h = (x + k * 3) % 3 === 0 ? 1 : 0;
      v.box(x, 0, zc, x + 2, h, zc, W.snowB);
    }
    // 뒤쪽 눈 쌓인 소나무
    const trees = [[-10, zA + 6], [4, zA + 2], [18, zA + 5], [33, zA + 1], [47, zA + 4], [60, zA + 2], [74, zA + 6], [-19, zA + 14], [-17, zA + 30], [-20, -8], [-16, 6], [-19, 16], [-13, 12]];
    for (const [tx, tz] of trees) {
      v.box(tx, 0, tz, tx, 1, tz, W.trunk);
      for (let k = 0; k < 3; k++) {
        const r = 3.4 - k * 0.9, y = 2 + k * 2;
        for (let dy = 0; dy < 2; dy++) v.disc(y + dy, r - dy * 0.5, dy === 0 && k > 0 ? W.snow : (k + dy) % 2 ? W.pine : W.pineD, tx, tz);
      }
      v.set(tx, 8, tz, W.snow);
    }
    return v;
  }
  // '기본 + 겨울' 편 무대: 책상 위 체스 길 한 줄 (반 해상도, 체스 길과 같은 칸 크기)
  const BOARD_COL = { light: 0xefeae0, dark: 0x86979a, rim: 0x5f6c70, desk: 0xa06d48, deskAlt: 0x96653f, deskGap: 0x7e5434 };
  function boardStage() {
    const v = new Vox({ jitter: 0.05 });
    const S = TRACK.SCALE, sq = TRACK.SQ / S, N = TRACK.N;
    for (let x = -16; x <= N * sq + 16; x++) for (let z = -22; z <= 14; z++) {
      const row = Math.floor((z + 22) / 3), gap = (z + 22) % 3 === 0 || (x + row * 7) % 19 === 0;
      v.set(x, -1, z, gap ? BOARD_COL.deskGap : row % 2 ? BOARD_COL.deskAlt : BOARD_COL.desk);
    }
    for (let i = 0; i < N; i++) for (let a = 0; a < sq; a++) for (let b = -sq / 2 + 0.5; b < sq / 2; b++) {
      const x = i * sq + a, z = Math.floor(b);
      const rim = a === 0 || a === sq - 1 || b === -sq / 2 + 0.5 || b === sq / 2 - 0.5;
      v.set(x, 0, z, rim ? BOARD_COL.rim : i % 2 ? BOARD_COL.dark : BOARD_COL.light);
    }
    return v;
  }
  // 결승 깃발 (반 해상도로 그린다): 아래 가운데가 (0,0,0), 깃발은 +x쪽
  function flag() {
    const v = new Vox({ jitter: 0.02 });
    v.box(0, 0, 0, 0, 13, 0, W.pole);
    v.box(-1, 0, -1, 1, 0, 1, W.pole);
    v.box(1, 8, 0, 7, 12, 0, (x, y) => ((x + y) % 2 ? W.flag : W.flagD));
    v.set(0, 14, 0, 0xffd23f);
    return v;
  }
  // 꿈 장면에서 캐릭터를 덮는 이불: x -9..9, z -7..7, 높이 0..15 (가운데가 볼록)
  function blanket() {
    const v = new Vox({ jitter: 0.04 });
    for (let x = -9; x <= 9; x++) for (let z = -7; z <= 7; z++) {
      // 누운 몸 위에 덮은 이불: 윗면은 평평하고(몸 자리만 한 칸 볼록 + 주름 두 줄), 가장자리는 두 단으로 둥글게 침대로 흘러내린다
      // (예전 모양은 꼭대기로 갈수록 좁아져서 계단 피라미드처럼 보였다)
      const ax = Math.abs(x), az = Math.abs(z);
      const rim = Math.max(ax >= 9 ? 2 : ax >= 8 ? 1 : 0, az >= 7 ? 2 : az >= 6 ? 1 : 0);
      let h = [12, 10, 6][rim];
      if (!rim && ax <= 4) h += 1; // 몸 자리
      if (!rim && (z === 2 || z === -3) && ax >= 2) h -= 1; // 주름
      for (let y = 0; y <= Math.max(1, h); y++) v.set(x, y, z, Math.floor((z + 7) / 3) % 2 ? W.blanketAlt : W.blanket);
    }
    return v;
  }

  global.WinterSets = { W, ROOM, BED, WINDOW, CAL, DESK, TRACK, room, roomSkip, outside, snowField, boardStage, flag, blanket };
})(typeof window !== 'undefined' ? window : globalThis);
