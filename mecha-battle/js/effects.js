'use strict';

/* 粒子、伤害数字、震屏、顿帧等打击反馈 */
class FX {
  constructor() {
    this.parts = [];
    this.texts = [];
    this.rings = [];
    this.slashes = [];
    this.shakeAmt = 0;
    this.shakeT = 0;
    this.hitstop = 0;
  }

  clear() {
    this.parts.length = 0;
    this.texts.length = 0;
    this.rings.length = 0;
    this.slashes.length = 0;
    this.shakeAmt = 0;
    this.shakeT = 0;
    this.hitstop = 0;
  }

  spark(x, y, dir, color, n, spread) {
    n = n || 8;
    spread = spread || 1;
    for (let i = 0; i < n; i++) {
      this.parts.push({
        x: x,
        y: y + rand(-6, 6),
        vx: dir * rand(30, 170) * spread + rand(-40, 40),
        vy: rand(-150, 40),
        life: rand(0.16, 0.42),
        t: 0,
        color: color,
        size: Math.random() < 0.28 ? 2 : 1,
        grav: 620,
      });
    }
  }

  dust(x, y, n, dir) {
    n = n || 6;
    dir = dir || 0;
    for (let i = 0; i < n; i++) {
      this.parts.push({
        x: x + rand(-10, 10),
        y: y - rand(0, 3),
        vx: dir * rand(10, 60) + rand(-45, 45),
        vy: rand(-70, -15),
        life: rand(0.2, 0.45),
        t: 0,
        color: '#4a5a78',
        size: Math.random() < 0.4 ? 2 : 1,
        grav: -20,
      });
    }
  }

  smoke(x, y, color) {
    this.parts.push({
      x: x + rand(-8, 8),
      y: y - rand(0, 6),
      vx: rand(-18, 18),
      vy: rand(-46, -18),
      life: rand(0.5, 1.1),
      t: 0,
      color: color || '#5a6478',
      size: Math.random() < 0.5 ? 3 : 2,
      grav: -14,
    });
  }

  ring(x, y, color, maxR) {
    this.rings.push({ x: x, y: y, r: 2, maxR: maxR || 20, t: 0, life: 0.26, color: color });
  }

  damage(x, y, value, color) {
    this.texts.push({
      x: x + rand(-4, 4),
      y: y,
      vy: -34,
      t: 0,
      life: 0.75,
      text: String(value),
      color: color || '#ffffff',
    });
  }

  slash(x, y, dir, color, scale) {
    this.slashes.push({ x: x, y: y, dir: dir, color: color, t: 0, life: 0.14, scale: scale || 1 });
  }

  addShake(a) {
    this.shakeAmt = Math.max(this.shakeAmt, a);
    this.shakeT = 0.2;
  }

  addHitstop(t) {
    this.hitstop = Math.max(this.hitstop, t);
  }

  getShakeOffset() {
    if (this.shakeT <= 0) return { x: 0, y: 0 };
    const k = this.shakeT / 0.2;
    return {
      x: Math.round(rand(-this.shakeAmt, this.shakeAmt) * k),
      y: Math.round(rand(-this.shakeAmt, this.shakeAmt) * k),
    };
  }

  update(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.t += dt;
      if (p.t >= p.life) { this.parts.splice(i, 1); continue; }
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.t += dt;
      if (t.t >= t.life) { this.texts.splice(i, 1); continue; }
      t.y += t.vy * dt;
      t.vy += 48 * dt;
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      if (r.t >= r.life) { this.rings.splice(i, 1); continue; }
      r.r = r.maxR * (r.t / r.life);
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.t += dt;
      if (s.t >= s.life) this.slashes.splice(i, 1);
    }
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      if (this.shakeT <= 0) this.shakeAmt = 0;
    }
  }

  draw(ctx) {
    /* 刀光：几根递减的竖条，形成弧线残影 */
    for (const s of this.slashes) {
      const k = 1 - s.t / s.life;
      ctx.globalAlpha = 0.75 * k;
      for (let i = 0; i < 5; i++) {
        const bx = s.x + s.dir * (i * 4) * s.scale;
        const bh = (13 - Math.abs(i - 2) * 3.4) * s.scale * (0.5 + k * 0.5);
        px(ctx, bx, s.y - bh / 2, 2, bh, s.color);
      }
      ctx.globalAlpha = 1;
    }

    /* 爆发环：像素点围成的圆 */
    for (const r of this.rings) {
      const k = 1 - r.t / r.life;
      ctx.globalAlpha = 0.9 * k;
      const steps = 14;
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const x = r.x + Math.cos(a) * r.r;
        const y = r.y + Math.sin(a) * r.r * 0.85;
        px(ctx, x, y, 2, 2, r.color);
      }
      ctx.globalAlpha = 1;
    }

    /* 火花粒子 */
    for (const p of this.parts) {
      const k = 1 - p.t / p.life;
      ctx.globalAlpha = Math.max(0, Math.min(1, k * 1.4));
      px(ctx, p.x, p.y, p.size, p.size, p.color);
    }
    ctx.globalAlpha = 1;

    /* 伤害数字 */
    for (const t of this.texts) {
      const k = 1 - t.t / t.life;
      const scale = t.t < 0.12 ? 2 : 1;
      ctx.globalAlpha = k > 0.25 ? 1 : k / 0.25;
      drawDigits(ctx, t.text, t.x, t.y, '#080c14', scale, 'center');
      drawDigits(ctx, t.text, t.x - 1, t.y - 1, t.color, scale, 'center');
      ctx.globalAlpha = 1;
    }
  }
}
