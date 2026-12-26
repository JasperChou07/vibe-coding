'use strict';

/* 简易战斗 AI：接近、拉开、抢招、见招格挡；行为节奏由难度档案控制 */
class EnemyAI {
  constructor(mech, profile) {
    this.mech = mech;
    this.profile = profile || AI_PROFILES.normal;
    this.intent = { dir: 0, jump: false, light: false, heavy: false, guard: false };
    this.reset();
  }

  reset() {
    this.timer = 0.3;
    this.mode = 'approach';
    this.modeT = 0;
    this.cool = 0.5;
  }

  pickFoe(foes) {
    let best = null;
    let bd = Infinity;
    for (const t of foes) {
      if (!t || t.dead) continue;
      const d = Math.abs(t.x - this.mech.x);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  update(dt, foes) {
    const m = this.mech;
    const it = this.intent;
    it.dir = 0;
    it.jump = false;
    it.light = false;
    it.heavy = false;
    it.guard = false;

    if (m.dead) return it;

    const list = Array.isArray(foes) ? foes : (foes ? [foes] : []);
    const foe = this.pickFoe(list);
    if (!foe) return it;

    const p = this.profile;
    this.cool = Math.max(0, this.cool - dt);
    this.modeT = Math.max(0, this.modeT - dt);
    this.timer -= dt;

    const dx = foe.x - m.x;
    const dist = Math.abs(dx);
    const toward = dx >= 0 ? 1 : -1;

    const phase = mechPhase(foe);
    const threat = phase.name === 'windup' && dist < 95;
    const foeAbove = foe.y < m.y - 10;

    /* 见招拆招：看到对手起手有概率举盾，难度越高反应越快 */
    if (threat && this.mode !== 'attack' && this.modeT <= 0 && Math.random() < dt * p.guardRate) {
      this.mode = 'guard';
      this.modeT = 0.34;
    }

    /* 周期性决策 */
    if (this.timer <= 0) {
      this.timer = p.thinkMin + Math.random() * (p.thinkMax - p.thinkMin);

      if (dist < 52) {
        if (this.cool <= 0 && Math.random() < p.attackChance) {
          if (m.heat >= ATTACKS.heavy.heatCost && Math.random() < p.heavyChance) {
            it.heavy = true;
            this.cool = p.coolHeavy + Math.random() * 0.5;
          } else {
            it.light = true;
            this.cool = p.coolLight + Math.random() * 0.45;
          }
          this.mode = 'attack';
          this.modeT = 0.45;
        } else if (Math.random() < 0.5) {
          this.mode = 'guard';
          this.modeT = 0.42;
        } else {
          this.mode = 'retreat';
          this.modeT = 0.32;
        }
      } else if (dist < 125) {
        this.mode = 'approach';
        this.modeT = 0.42;
        if (Math.random() < (foeAbove ? 0.55 : p.jumpChance)) it.jump = true;
      } else {
        this.mode = 'approach';
        this.modeT = 0.5;
        if (Math.random() < (foeAbove ? 0.35 : p.jumpChance * 0.7)) it.jump = true;
      }
    }

    if (this.modeT <= 0 && (this.mode === 'guard' || this.mode === 'retreat')) {
      this.mode = 'idle';
    }

    if (this.mode === 'approach') it.dir = toward;
    else if (this.mode === 'retreat') it.dir = -toward;
    else if (this.mode === 'guard') it.guard = true;

    return it;
  }
}
