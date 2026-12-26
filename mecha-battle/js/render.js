'use strict';

/* ===== 场景背景：按场景预生成夜空、楼群、霓虹与雨雪粒子 ===== */

function makeCity(minW, maxW, minH, maxH, windowChance, winMain, winAlt) {
  const list = [];
  let x = -14;
  while (x < CFG.W + 14) {
    const w = minW + Math.floor(Math.random() * (maxW - minW));
    const h = minH + Math.floor(Math.random() * (maxH - minH));
    const b = { x: x, w: w, h: h, windows: [] };
    for (let wy = CFG.GROUND - h + 8; wy < CFG.GROUND - 10; wy += 9) {
      for (let wx = x + 5; wx < x + w - 4; wx += 7) {
        if (Math.random() < windowChance) {
          b.windows.push({
            x: wx,
            y: wy,
            c: Math.random() < 0.35 ? winMain : winAlt,
          });
        }
      }
    }
    list.push(b);
    x += w + 2 + Math.floor(Math.random() * 9);
  }
  return list;
}

function buildSceneBG(scene) {
  const tall = scene.key === 'neon';
  const stars = [];
  const starCount = scene.key === 'city' ? 70 : 44;
  for (let i = 0; i < starCount; i++) {
    stars.push({
      x: Math.floor(Math.random() * CFG.W),
      y: Math.floor(Math.random() * 132),
      p: Math.random() * Math.PI * 2,
      b: Math.random() < 0.2 ? 2 : 1,
    });
  }

  const far = makeCity(16, 42, tall ? 30 : 26, tall ? 96 : 84, 0.2, scene.windowMain, scene.windowAlt);
  const near = makeCity(tall ? 24 : 22, tall ? 60 : 56, tall ? 52 : 44, tall ? 126 : 110, 0.13, scene.windowMain, scene.windowAlt);

  const signs = [];
  const signChance = scene.key === 'neon' ? 0.65 : 0.45;
  for (const b of near) {
    if (Math.random() < signChance) {
      signs.push({
        x: b.x + 3,
        y: CFG.GROUND - b.h + 10,
        h: 12 + Math.random() * 26,
        color: scene.signColors[Math.random() < 0.5 ? 0 : 1],
        phase: Math.random() * 6.28,
      });
    }
  }

  const motes = [];
  for (let i = 0; i < 22; i++) {
    motes.push({
      x: Math.random() * CFG.W,
      y: 120 + Math.random() * 100,
      sp: 4 + Math.random() * 10,
      ph: Math.random() * 6.28,
    });
  }

  const rain = [];
  if (scene.rain) {
    for (let i = 0; i < 90; i++) {
      rain.push({
        x: Math.random() * CFG.W,
        y: Math.random() * (CFG.GROUND + 20),
        sp: 140 + Math.random() * 170,
        len: 4 + Math.random() * 7,
      });
    }
  }

  const embers = [];
  if (scene.embers) {
    for (let i = 0; i < 30; i++) {
      embers.push({
        x: Math.random() * CFG.W,
        y: Math.random() * 160,
        sp: 18 + Math.random() * 30,
        ph: Math.random() * 6.28,
        b: Math.random() < 0.4 ? 2 : 1,
      });
    }
  }

  return { stars: stars, far: far, near: near, signs: signs, motes: motes, rain: rain, embers: embers };
}

const SCENE_BG = SCENES.map((s) => buildSceneBG(s));

function pixelDisc(ctx, cx, cy, r, color) {
  for (let y = -r; y <= r; y++) {
    const w = Math.floor(Math.sqrt(r * r - y * y));
    px(ctx, cx - w, cy + y, w * 2 + 1, 1, color);
  }
}

function drawBackground(ctx, sceneIdx, time) {
  const scene = SCENES[sceneIdx] || SCENES[0];
  const bg = SCENE_BG[sceneIdx] || SCENE_BG[0];
  const W = CFG.W;
  const G = CFG.GROUND;

  /* 夜空色带 */
  for (let i = 0; i < scene.sky.length; i++) {
    px(ctx, 0, i * 28, W, 28, scene.sky[i]);
  }

  /* 星星 */
  for (const s of bg.stars) {
    const a = 0.35 + 0.55 * Math.abs(Math.sin(time * 1.6 + s.p));
    ctx.globalAlpha = scene.key === 'foundry' ? a * 0.45 : a;
    px(ctx, s.x, s.y, s.b, s.b, scene.starColor);
  }
  ctx.globalAlpha = 1;

  /* 月亮 + 光晕（夜城专属） */
  if (scene.moon) {
    ctx.globalAlpha = 0.08;
    pixelDisc(ctx, 388, 50, 27, '#9fc0ff');
    ctx.globalAlpha = 0.12;
    pixelDisc(ctx, 388, 50, 22, '#cfe0ff');
    ctx.globalAlpha = 1;
    pixelDisc(ctx, 388, 50, 17, '#e8efff');
    pixelDisc(ctx, 394, 44, 4, '#c8d4ee');
    pixelDisc(ctx, 382, 56, 3, '#c8d4ee');
    px(ctx, 380, 44, 3, 2, '#c8d4ee');
  }

  /* 熔炉底部的炉火辉光 */
  if (scene.embers) {
    const g = ctx.createRadialGradient(W / 2, G - 8, 8, W / 2, G - 8, 175);
    g.addColorStop(0, 'rgba(255,130,60,0.24)');
    g.addColorStop(1, 'rgba(255,130,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, G);
  }

  /* 远景楼群 */
  for (const b of bg.far) {
    px(ctx, b.x, G - b.h, b.w, b.h, scene.farColor);
    px(ctx, b.x, G - b.h, b.w, 1, scene.farTop);
    px(ctx, b.x, G - b.h, 1, b.h, scene.farSide);
    for (const w of b.windows) {
      ctx.globalAlpha = 0.55;
      px(ctx, w.x, w.y, 2, 2, w.c);
    }
    ctx.globalAlpha = 1;
  }

  /* 近景楼群 */
  for (const b of bg.near) {
    px(ctx, b.x, G - b.h, b.w, b.h, scene.nearColor);
    px(ctx, b.x, G - b.h, b.w, 1, scene.nearTop);
    px(ctx, b.x, G - b.h, 2, b.h, scene.nearSide);
    for (const w of b.windows) {
      ctx.globalAlpha = 0.7;
      px(ctx, w.x, w.y, 2, 2, w.c);
    }
    ctx.globalAlpha = 1;
  }

  /* 霓虹竖条 */
  for (const s of bg.signs) {
    const blink = 0.45 + 0.35 * Math.sin(time * 2.4 + s.phase);
    ctx.globalAlpha = blink;
    px(ctx, s.x, s.y, 2, s.h, s.color);
    ctx.globalAlpha = blink * 0.35;
    px(ctx, s.x - 2, s.y, 6, s.h, s.color);
    ctx.globalAlpha = 1;
  }

  /* 雨丝（霓虹雨夜） */
  if (bg.rain.length) {
    ctx.globalAlpha = 0.22;
    for (const d of bg.rain) {
      const y = (d.y + time * d.sp) % (G + 14);
      const x = ((d.x - y * 0.25) % W + W) % W;
      px(ctx, x, y, 1, d.len, scene.starColor);
    }
    ctx.globalAlpha = 1;
  }

  /* 地面 */
  px(ctx, 0, G, W, CFG.H - G, scene.ground);
  px(ctx, 0, G, W, 2, scene.groundTop);
  px(ctx, 0, G + 2, W, 1, 'rgba(0,0,0,0.35)');

  for (let x = 0; x < W; x += 20) {
    px(ctx, x, G + 3, 1, CFG.H - G - 3, scene.groundGap);
  }
  px(ctx, 0, G + 18, W, 1, scene.groundGap);
  px(ctx, 0, G + 34, W, 1, scene.groundGap);

  /* 场地边界光柱 */
  ctx.globalAlpha = 0.28;
  px(ctx, CFG.WALL_L - 3, G - 16, 2, 16, scene.wallL);
  px(ctx, CFG.WALL_R + 1, G - 16, 2, 16, scene.wallR);
  ctx.globalAlpha = 1;

  /* 空中尘埃 */
  for (const mo of bg.motes) {
    const x = (mo.x + time * mo.sp) % W;
    const y = mo.y + Math.sin(time * 0.8 + mo.ph) * 8;
    ctx.globalAlpha = 0.18;
    px(ctx, x, y, 1, 1, scene.moteColor);
  }
  ctx.globalAlpha = 1;

  /* 上升的炉火火星 */
  for (const e of bg.embers) {
    const y = G - ((e.y + time * e.sp) % 150);
    const x = e.x + Math.sin(time * 0.8 + e.ph) * 10;
    ctx.globalAlpha = 0.25 + 0.3 * Math.abs(Math.sin(time * 3 + e.ph));
    px(ctx, x, y, e.b, e.b, scene.moteColor);
  }
  ctx.globalAlpha = 1;
}

/* ===== 地图道具：平台与陷阱 ===== */

function drawTrap(ctx, scene, t, time) {
  const G = CFG.GROUND;
  const tp = scene.trap;
  const pulse = 0.5 + 0.5 * Math.sin(time * 6 + t.x);

  px(ctx, t.x - 1, G - 3, t.w + 2, 3, '#05080f');
  px(ctx, t.x, G - 3, t.w, 3, tp.base);

  ctx.globalAlpha = 0.10 + 0.10 * pulse;
  px(ctx, t.x, G - 9, t.w, 7, tp.tip);
  ctx.globalAlpha = 1;

  for (let x = t.x + 1; x + 8 <= t.x + t.w; x += 8) {
    for (let i = 0; i < 8; i++) {
      const w = i + 1;
      px(ctx, x + (8 - w) / 2, G - 8 + i, w, 1, i < 2 ? tp.tip : tp.metal);
    }
  }

  ctx.globalAlpha = 0.35 + 0.25 * pulse;
  px(ctx, t.x, G - 1, t.w, 1, tp.tip);
  ctx.globalAlpha = 1;
}

function drawSceneProps(ctx, scene, time) {
  const map = scene.map;
  const plat = scene.platform;

  for (const p of map.platforms) {
    /* 底部能量辉光 */
    ctx.globalAlpha = 0.10 + 0.05 * Math.sin(time * 3 + p.x * 0.1);
    px(ctx, p.x, p.y + 8, p.w, 4, plat.glow);
    ctx.globalAlpha = 1;

    px(ctx, p.x - 1, p.y - 1, p.w + 2, 1, '#05080f');
    px(ctx, p.x - 1, p.y + 8, p.w + 2, 1, '#05080f');
    px(ctx, p.x, p.y, p.w, 2, plat.top);
    px(ctx, p.x, p.y + 2, p.w, 6, plat.body);
    px(ctx, p.x, p.y + 7, p.w, 1, plat.dark);

    for (let x = p.x + 4; x + 2 < p.x + p.w - 3; x += 10) {
      px(ctx, x, p.y + 4, 2, 2, plat.dark);
    }

    /* 吊挂支臂 */
    px(ctx, p.x + 2, p.y + 8, 2, 7, plat.dark);
    px(ctx, p.x + p.w - 4, p.y + 8, 2, 7, plat.dark);
  }

  for (const t of map.traps) drawTrap(ctx, scene, t, time);
}

/* ===== HUD ===== */

function drawHeadIcon(ctx, x, y, pal) {
  px(ctx, x, y, 12, 12, '#05080f');
  px(ctx, x + 1, y + 1, 10, 10, pal.main);
  px(ctx, x + 2, y + 1, 8, 1, pal.light);
  px(ctx, x + 2, y + 4, 8, 3, pal.visor);
  px(ctx, x + 3, y + 5, 2, 1, '#ffffff');
  px(ctx, x + 9, y + 2, 2, 2, pal.dark);
}

function drawHealthBar(ctx, x, y, w, h, m, flip, time, mini) {
  px(ctx, x - 2, y - 2, w + 4, h + 4, '#05080f');
  px(ctx, x - 1, y - 1, w + 2, h + 2, '#33456a');
  px(ctx, x, y, w, h, '#141b2b');

  const maxHp = m.maxHp || CFG.MAX_HP;
  const ratio = clamp(m.hp / maxHp, 0, 1);
  const ghost = clamp(m.hpGhost / maxHp, 0, 1);
  const gw = Math.round(w * ghost);
  const fw = Math.round(w * ratio);

  if (gw > fw) {
    px(ctx, flip ? x + w - gw : x, y, gw, h, '#eef5ff');
  }
  if (fw > 0) {
    const fillX = flip ? x + w - fw : x;
    px(ctx, fillX, y, fw, h, m.palette.hp);
    px(ctx, fillX, y, fw, 2, m.palette.hpLight);
    px(ctx, fillX, y + h - 2, fw, 2, 'rgba(0,0,0,0.28)');
  }

  for (let i = 1; i < 10; i++) {
    px(ctx, x + Math.round((w * i) / 10), y, 1, h, 'rgba(0,0,0,0.45)');
  }

  if (ratio > 0 && ratio <= 0.3) {
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(time * 12);
    px(ctx, x - 1, y - 1, w + 2, 1, '#ff5a4a');
    px(ctx, x - 1, y + h, w + 2, 1, '#ff5a4a');
    ctx.globalAlpha = 1;
  }

  if (mini) return;

  /* 热量条 */
  const hy = y + h + 5;
  px(ctx, x, hy, w, 3, '#171008');
  const hw = Math.round(w * (m.heat / CFG.MAX_HEAT));
  if (hw > 0) px(ctx, flip ? x + w - hw : x, hy, hw, 3, '#ffa63d');
  px(ctx, x, hy + 2, w, 1, 'rgba(0,0,0,0.35)');

  /* 护盾条 */
  const gy = hy + 5;
  px(ctx, x, gy, w, 2, '#08161c');
  const guw = Math.round(w * (m.guardMeter / CFG.MAX_GUARD));
  const guardColor = m.guardBrokenT > 0 ? '#ff5a4a' : '#58d6ff';
  if (guw > 0) px(ctx, flip ? x + w - guw : x, gy, guw, 2, guardColor);
}

function drawRoundDots(ctx, st, p1, p2, cx, y) {
  for (let i = 0; i < CFG.WIN_ROUNDS; i++) {
    const on = st.pWins > i;
    px(ctx, cx - 12 - i * 7, y, 4, 4, on ? p1.palette.hp : '#26314d');
    const on2 = st.eWins > i;
    px(ctx, cx + 8 + i * 7, y, 4, 4, on2 ? p2.palette.hp : '#26314d');
  }
}

function drawHUD(ctx, st, allies, enemies, time) {
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(3,5,10,0.85)');
  g.addColorStop(1, 'rgba(3,5,10,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CFG.W, 64);

  const sec = Math.max(0, Math.ceil(st.timer));
  const secColor = sec <= 10 ? '#ff6b5a' : '#e6f2ff';

  if (allies.length <= 1 && enemies.length <= 1) {
    /* ---- 1V1 ---- */
    const p1 = allies[0];
    const p2 = enemies[0];
    const barW = 156;
    const barH = 9;
    const barY = 15;

    drawHeadIcon(ctx, 12, barY - 2, p1.palette);
    drawHealthBar(ctx, 30, barY, barW, barH, p1, false, time, false);

    drawHeadIcon(ctx, CFG.W - 24, barY - 2, p2.palette);
    drawHealthBar(ctx, CFG.W - 30 - barW, barY, barW, barH, p2, true, time, false);

    drawDigits(ctx, String(sec).padStart(2, '0'), CFG.W / 2, barY - 3, secColor, 2, 'center');
    drawRoundDots(ctx, st, p1, p2, CFG.W / 2, barY + 15);
    return;
  }

  /* ---- 2V2：左右各两条堆叠血条 ---- */
  const barW = 122;
  const barH = 7;
  const xL = 30;
  const xR = CFG.W - 30 - barW;
  const y1 = 10;
  const y2 = 30;

  const a0 = allies[0];
  const a1 = allies[1] || allies[0];
  const e0 = enemies[0];
  const e1 = enemies[1] || enemies[0];

  drawHeadIcon(ctx, 12, y1 - 2, a0.palette);
  drawHealthBar(ctx, xL, y1, barW, barH, a0, false, time, false);

  drawHeadIcon(ctx, 12, y2 - 2, a1.palette);
  drawHealthBar(ctx, xL, y2, barW, barH, a1, false, time, true);

  drawHeadIcon(ctx, CFG.W - 24, y1 - 2, e0.palette);
  drawHealthBar(ctx, xR, y1, barW, barH, e0, true, time, true);

  drawHeadIcon(ctx, CFG.W - 24, y2 - 2, e1.palette);
  drawHealthBar(ctx, xR, y2, barW, barH, e1, true, time, true);

  drawDigits(ctx, String(sec).padStart(2, '0'), CFG.W / 2, 3, secColor, 2, 'center');
  drawRoundDots(ctx, st, a0, e0, CFG.W / 2, 24);
}
