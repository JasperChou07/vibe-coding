'use strict';

/* 机甲像素绘制：全部由整数像素矩形拼装，支持朝向翻转与逐帧姿态动画 */

function mechPhase(m) {
  if (!m.attack) return { name: 'none', t: 0 };
  const s = m.attack;
  const at = m.attackT;
  if (at < s.windup) return { name: 'windup', t: s.windup > 0 ? at / s.windup : 1 };
  if (at < s.windup + s.active) return { name: 'active', t: (at - s.windup) / s.active };
  return { name: 'recover', t: (at - s.windup - s.active) / s.recover };
}

/* 4 帧行走循环：抬腿、落地、身体起伏、手臂反向摆动 */
const WALK_FRAMES = [
  { legF: -3, legB: 3, liftF: 0, liftB: 0, bob: 0, arm: 2 },
  { legF: 0, legB: 0, liftF: 2, liftB: 0, bob: -1, arm: 0 },
  { legF: 3, legB: -3, liftF: 0, liftB: 0, bob: 0, arm: -2 },
  { legF: 0, legB: 0, liftF: 0, liftB: 2, bob: -1, arm: 0 },
];

function drawShadow(ctx, m) {
  const h = CFG.GROUND - m.y;
  const k = clamp(1 - h / 150, 0.35, 1);
  const w = Math.max(8, Math.round(30 * k));
  const hh = Math.max(2, Math.round(6 * k));
  ctx.globalAlpha = 0.4 * k;
  px(ctx, m.x - w / 2, CFG.GROUND - hh + 1, w, hh, '#03060c');
  ctx.globalAlpha = 1;
}

/* 机甲背后的柔光，让角色从深色场景里跳出来 */
function drawAura(ctx, m) {
  if (m.dead) return;
  const color = m.palette.aura || '120, 180, 255';
  const cx = m.x;
  const cy = m.y - 24;
  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 46);
  g.addColorStop(0, 'rgba(' + color + ',0.18)');
  g.addColorStop(1, 'rgba(' + color + ',0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - 48, cy - 48, 96, 96);
}

function drawMech(ctx, m, time) {
  const p = m.palette;
  const hitFlash = m.flashT > 0 && !m.dead;
  const col = (c) => (hitFlash ? '#ffffff' : c);

  const ph = mechPhase(m);
  const heavy = !!(m.attack && m.attack.name === 'heavy');
  const moving = m.onGround && Math.abs(m.vx) > 10 && !m.attack && !m.guarding;

  /* ---- 姿态参数 ---- */
  let crouch = 0;
  let lean = 0;
  let bob = 0;
  let armExt = 0;
  let armExtBack = 0;
  let fistGlow = 0;
  let legF = 0;
  let legB = 0;
  let liftF = 0;
  let liftB = 0;
  let armSwing = 0;
  let headTilt = 0;

  if (m.dead) {
    /* 倒地：0.3 秒内逐渐瘫软下蹲 */
    const d = Math.min(1, m.deadT / 0.3);
    crouch = Math.round(12 * d);
    lean = Math.round(-5 * d);
    headTilt = Math.round(2 * d);
    armSwing = Math.round(1 * d);
  } else if (m.hurtT > 0) {
    lean = -3;
    headTilt = -2;
    armSwing = -1;
  } else if (m.guarding) {
    crouch = 2;
    lean = 1;
    headTilt = 1;
  } else if (!m.onGround) {
    if (m.vy < 0) {
      legF = 3;
      legB = -2;
      liftF = 2;
    } else {
      legF = -2;
      legB = 2;
    }
    armSwing = -1;
  } else if (moving) {
    const frame = WALK_FRAMES[Math.floor(m.walkPhase / (Math.PI / 2)) % 4];
    legF = frame.legF;
    legB = frame.legB;
    liftF = frame.liftF;
    liftB = frame.liftB;
    bob = frame.bob;
    armSwing = frame.arm;
    lean = 1;
  } else {
    /* 待机呼吸 + 偶尔偏头 */
    bob = Math.round(Math.sin(time * 2.1 + m.idleSeed) * 0.8);
    if (Math.sin(time * 1.3 + m.idleSeed) > 0.93) headTilt = 1;
  }

  /* 落地缓冲：短暂下蹲 */
  if (m.landT > 0) {
    const k = clamp(m.landT / 0.16, 0, 1);
    crouch += Math.round(1 + 2 * k);
    lean += 1;
  }

  /* ---- 攻击姿态 ---- */
  if (ph.name === 'windup') {
    armExt = -5 * ph.t;
    if (heavy) {
      armExtBack = -4 * ph.t;
      lean -= 2 * ph.t;
      crouch += Math.round(ph.t * 1.6);
      /* 蓄力时轻微颤抖 */
      if (ph.t > 0.55) lean += Math.random() < 0.5 ? 1 : -1;
    }
    fistGlow = ph.t;
  } else if (ph.name === 'active') {
    const e = Math.min(1, ph.t * 4.5);
    if (heavy) {
      armExt = lerp(-5, 22, e);
      armExtBack = lerp(-4, 22, e);
      lean = 3;
    } else {
      armExt = lerp(-6, 15, Math.min(1, ph.t * 6));
      lean = 1.5;
    }
    fistGlow = 1;
  } else if (ph.name === 'recover') {
    const e = 1 - ph.t;
    if (heavy) {
      armExt = 22 * e;
      armExtBack = 22 * e;
      lean = 2 * e;
    } else {
      armExt = 15 * e;
      lean = 1 * e;
    }
    fistGlow = e * 0.5;
  }

  const gy = Math.round(crouch + bob);
  const lx = Math.round(lean);
  const hx = Math.round(headTilt);

  const box = (x, y, w, h, c) => {
    px(ctx, x - 1, y - 1, w + 2, h + 2, OUTLINE);
    px(ctx, x, y, w, h, c);
  };

  ctx.save();
  ctx.translate(Math.round(m.x), Math.round(m.y));
  ctx.scale(m.facing, 1);

  /* ---- 后腿（会随步伐抬起） ---- */
  box(-9 + legB, -15, 6, 13 - liftB, col(p.dark));
  box(-10 + legB, -4 - liftB, 9, 4, col(p.dark));
  if (liftB === 0) px(ctx, -9 + legB, -13, 4, 2, col(p.light));

  /* ---- 推进器（背后） ---- */
  box(-17 + lx, -26 + gy, 6, 8, col(p.dark));
  px(ctx, -16 + lx, -24 + gy, 4, 2, col(p.accent));
  if (!m.onGround && !m.dead) {
    const fl = 4 + Math.floor(Math.random() * 5);
    px(ctx, -16 + lx, -18 + gy, 3, fl, col(p.thruster));
    px(ctx, -15 + lx, -18 + gy, 1, fl + 2, '#ffffff');
  }

  /* ---- 后臂 ---- */
  box(-19 + lx, -33 + gy + armSwing, 5, 12, col(p.dark));

  /* ---- 躯干 ---- */
  box(-11 + lx, -35 + gy, 22, 21, col(p.main));
  px(ctx, -9 + lx, -33 + gy, 18, 3, col(p.light));
  box(-8 + lx, -28 + gy, 16, 9, col(p.dark));
  px(ctx, -7 + lx, -23 + gy, 4, 1, col(p.main));
  px(ctx, 3 + lx, -23 + gy, 4, 1, col(p.main));

  /* 能量核心：呼吸脉冲，热量足够时四角亮起（重击就绪） */
  const pulse = 0.5 + 0.5 * Math.sin(time * 4 + m.idleSeed);
  px(ctx, -3 + lx, -27 + gy, 6, 6, col(p.accent));
  px(ctx, -1 + lx, -25 + gy, 2, 2, '#ffffff');
  ctx.globalAlpha = 0.35 + 0.35 * pulse;
  px(ctx, -4 + lx, -28 + gy, 8, 1, col(p.glow));
  px(ctx, -4 + lx, -22 + gy, 8, 1, col(p.glow));
  ctx.globalAlpha = 1;
  if (m.heat >= ATTACKS.heavy.heatCost && !m.dead) {
    ctx.globalAlpha = 0.45 + 0.3 * Math.sin(time * 6 + m.idleSeed);
    px(ctx, -5 + lx, -29 + gy, 2, 2, col(p.glow));
    px(ctx, 3 + lx, -29 + gy, 2, 2, col(p.glow));
    px(ctx, -5 + lx, -21 + gy, 2, 2, col(p.glow));
    px(ctx, 3 + lx, -21 + gy, 2, 2, col(p.glow));
    ctx.globalAlpha = 1;
  }

  px(ctx, -8 + lx, -18 + gy, 16, 2, col(p.light));
  px(ctx, -7 + lx, -16 + gy, 14, 2, col(p.dark));

  /* ---- 肩甲 ---- */
  box(-17 + lx, -37 + gy, 9, 10, col(p.main));
  box(9 + lx, -37 + gy, 9, 10, col(p.main));
  px(ctx, -16 + lx, -36 + gy, 7, 2, col(p.accent));
  px(ctx, 10 + lx, -36 + gy, 7, 2, col(p.accent));
  px(ctx, -15 + lx, -32 + gy, 5, 1, col(p.dark));
  px(ctx, 11 + lx, -32 + gy, 5, 1, col(p.dark));

  /* ---- 头部（受击时后仰，待机时轻微偏头） ---- */
  box(-6 + lx + hx, -47 + gy, 12, 12, col(p.main));
  const visorColor = m.dead
    ? (Math.sin(time * 14) > 0.2 ? p.accent : p.dark)
    : p.visor;
  px(ctx, -5 + lx + hx, -44 + gy, 10, 4, col(visorColor));
  px(ctx, -4 + lx + hx, -43 + gy, 3, 2, '#ffffff');
  px(ctx, -8 + lx + hx, -42 + gy, 2, 4, col(p.dark));
  px(ctx, -1 + lx + hx, -49 + gy, 2, 3, col(p.accent));
  px(ctx, 6 + lx + hx, -45 + gy, 2, 1, col(p.light));

  /* ---- 前腿 ---- */
  box(2 + legF, -15, 7, 13 - liftF, col(p.main));
  box(2 + legF, -4 - liftF, 10, 4, col(p.main));
  if (liftF === 0) px(ctx, 3 + legF, -13, 4, 2, col(p.light));

  /* ---- 前臂 ---- */
  if (m.guarding) {
    /* 立臂顶盾 */
    box(10 + lx, -35 + gy, 6, 7, col(p.main));
    box(11 + lx, -29 + gy, 6, 13, col(p.main));
    px(ctx, 13 + lx, -34 + gy, 2, 5, col(p.light));
    box(11 + lx, -37 + gy, 8, 4, col(p.light));
  } else if (armExt > 0) {
    /* 出拳：肩膀 → 前臂 → 拳头，附加速度残影 */
    box(9 + lx, -31 + gy, 7, 7, col(p.main));

    if (ph.name === 'active' && armExt > 8) {
      ctx.globalAlpha = 0.22;
      px(ctx, 15 + lx - 7, -31 + gy, 9, 6, col(p.glow));
      ctx.globalAlpha = 1;
    }

    const ax = 15 + lx;
    const aw = 6 + armExt;
    box(ax, -32 + gy, aw, 8, col(p.main));
    px(ctx, ax + 2, -31 + gy, Math.max(2, aw - 4), 2, col(p.light));

    const fist = ax + aw;
    box(fist, -34 + gy, 8, 11, col(p.light));

    if (fistGlow > 0) {
      ctx.globalAlpha = Math.min(1, fistGlow) * 0.85;
      px(ctx, fist + 1, -32 + gy, 6, 7, col(p.glow));
      px(ctx, fist + 2, -30 + gy, 4, 3, '#ffffff');
      ctx.globalAlpha = 1;
    }
  } else {
    /* 垂臂；蓄力时拳头聚能并有像素环绕 */
    const armX = 10 + lx + Math.min(0, armExt);
    const armY = -28 + gy + armSwing;
    box(armX, armY, 6, 12, col(p.main));
    box(armX, armY + 11, 7, 4, col(p.light));

    if (fistGlow > 0) {
      const fxp = armX + 3;
      const fyp = armY + 13;
      ctx.globalAlpha = Math.min(1, fistGlow) * 0.9;
      px(ctx, fxp - 2, fyp - 2, 5, 5, col(p.glow));
      px(ctx, fxp - 1, fyp - 1, 3, 3, '#ffffff');
      ctx.globalAlpha = 1;
      for (let i = 0; i < 3; i++) {
        const a = time * 9 + i * 2.09;
        px(
          ctx,
          fxp + Math.cos(a) * 6 - 1,
          fyp + Math.sin(a) * 6 - 1,
          2, 2,
          col(p.accent)
        );
      }
    }
  }

  /* 重击时的副拳（略微靠后的第二只拳） */
  if (armExtBack > 0) {
    const bx = -15 + lx;
    box(bx, -38 + gy, 5 + armExtBack, 7, col(p.dark));
    box(bx + 5 + armExtBack, -39 + gy, 7, 9, col(p.dark));
    if (fistGlow > 0) {
      ctx.globalAlpha = Math.min(1, fistGlow) * 0.6;
      px(ctx, bx + 6 + armExtBack, -37 + gy, 5, 5, col(p.glow));
      ctx.globalAlpha = 1;
    }
  }

  /* ---- 格挡力场：贴手的弧形能量盾 + 扫描线 ---- */
  if (m.guarding) {
    /* 半透明能量面 */
    ctx.globalAlpha = 0.10 + 0.04 * Math.sin(time * 9);
    px(ctx, 14 + lx, -41 + gy, 10, 34, p.accent);
    ctx.globalAlpha = 1;

    /* 弧形外缘（亮色，形成轮廓） */
    ctx.globalAlpha = 0.55 + 0.25 * Math.sin(time * 14);
    const edge = [
      [0, -41, 2, 7],
      [2, -35, 2, 12],
      [4, -31, 2, 18],
      [6, -35, 2, 12],
      [8, -41, 2, 7],
    ];
    for (const e of edge) {
      px(ctx, 14 + e[0] + lx, e[1] + gy, e[2], e[3], p.visor);
    }
    ctx.globalAlpha = 1;

    /* 中央束能 + 上下端点 */
    px(ctx, 16 + lx, -30 + gy, 2, 12, p.visor);
    px(ctx, 17 + lx, -41 + gy, 2, 2, '#ffffff');
    px(ctx, 17 + lx, -10 + gy, 2, 2, '#ffffff');

    /* 循环扫描线 */
    const scanY = -39 + ((time * 34) % 30);
    ctx.globalAlpha = 0.6;
    px(ctx, 14 + lx, scanY + gy, 10, 1, '#ffffff');
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}
