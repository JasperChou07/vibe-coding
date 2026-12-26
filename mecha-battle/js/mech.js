'use strict';

/* 机甲实体：移动、跳跃、攻击、格挡、受击与物理 */
class Mech {
  constructor(x, facing, palette, team, maxHp) {
    this.palette = palette;
    this.team = team || 0;
    this.spawnX = x;
    this.spawnFacing = facing;
    this.sfx = null;
    this.reset(x, facing, maxHp);
  }

  reset(x, facing, maxHp) {
    this.x = x;
    this.y = CFG.GROUND;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.maxHp = maxHp || CFG.MAX_HP;
    this.hp = this.maxHp;
    this.hpGhost = this.maxHp;
    this.heat = 40;
    this.guardMeter = CFG.MAX_GUARD;
    this.guardBrokenT = 0;
    this.attack = null;
    this.attackT = 0;
    this.attackHit = false;
    this.attackFxDone = false;
    this.hurtT = 0;
    this.flashT = 0;
    this.guarding = false;
    this.onGround = true;
    this.walkPhase = 0;
    this.lastStepFrame = -1;
    this.landT = 0;
    this.idleSeed = Math.random() * 6.28;
    this.dead = false;
    this.deadT = 0;
    this.trapCd = 0;
  }

  bodyBox() {
    return { x: this.x - 12, y: this.y - 46, w: 24, h: 46 };
  }

  hitbox(spec) {
    const x = this.facing > 0 ? this.x + 6 : this.x - 6 - spec.reach;
    return { x: x, y: this.y - 42, w: spec.reach, h: spec.height };
  }

  startAttack(spec, fx) {
    this.attack = spec;
    this.attackT = 0;
    this.attackHit = false;
    this.attackFxDone = false;
    this.heat = clamp(this.heat - spec.heatCost, 0, CFG.MAX_HEAT);
    this.guarding = false;
    if (this.sfx) this.sfx.attack();
    if (fx) fx.spark(this.x + this.facing * 10, this.y - 32, this.facing * 0.4, this.palette.accent, 3, 0.4);
  }

  nearestTarget(list) {
    let best = null;
    let bd = Infinity;
    for (const t of list) {
      if (!t || t.dead) continue;
      const d = Math.abs(t.x - this.x);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  update(dt, intent, foes, fx) {
    const targets = Array.isArray(foes) ? foes : (foes ? [foes] : []);
    const foe = this.nearestTarget(targets);

    this.flashT = Math.max(0, this.flashT - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.guardBrokenT = Math.max(0, this.guardBrokenT - dt);
    this.landT = Math.max(0, this.landT - dt);
    this.trapCd = Math.max(0, this.trapCd - dt);

    /* 血量残影条：缓慢下降 */
    if (this.hpGhost > this.hp) {
      this.hpGhost = Math.max(this.hp, this.hpGhost - 62 * dt);
    } else {
      this.hpGhost = this.hp;
    }

    if (this.dead) {
      this.deadT += dt;
      this.vx = moveToward(this.vx, 0, 420 * dt);
      this.physics(dt, fx);
      return;
    }

    /* 资源恢复 */
    this.heat = clamp(this.heat + 18 * dt, 0, CFG.MAX_HEAT);
    if (!this.guarding) this.guardMeter = clamp(this.guardMeter + 15 * dt, 0, CFG.MAX_GUARD);

    const canAct = !this.attack && this.hurtT <= 0 && this.guardBrokenT <= 0;

    if (canAct && foe) {
      this.facing = foe.x >= this.x ? 1 : -1;
    }

    /* 格挡：按住防御键，仅限地面 */
    this.guarding = !!(intent.guard && canAct && this.onGround && this.guardMeter > 0);

    /* 出招 */
    if (canAct && !this.guarding) {
      if (intent.light) {
        this.startAttack(ATTACKS.light, fx);
      } else if (intent.heavy && this.heat >= ATTACKS.heavy.heatCost) {
        this.startAttack(ATTACKS.heavy, fx);
      }
    }

    /* 跳跃 */
    if (canAct && !this.guarding && !this.attack && intent.jump && this.onGround) {
      this.vy = CFG.JUMP_V;
      this.onGround = false;
      if (this.sfx) this.sfx.jump();
      fx.dust(this.x, this.y, 6, 0);
    }

    /* 水平移动 */
    if (this.hurtT > 0) {
      this.vx = moveToward(this.vx, 0, 620 * dt);
    } else if (this.attack) {
      if (this.onGround) this.vx = moveToward(this.vx, 0, 1400 * dt);
    } else if (this.guarding) {
      this.vx = moveToward(this.vx, 0, 1400 * dt);
    } else if (canAct) {
      this.vx = clamp(intent.dir, -1, 1) * CFG.MOVE_SPEED;
    }

    if (this.onGround && Math.abs(this.vx) > 12 && !this.attack) {
      this.walkPhase += dt * 10;

      /* 每个落脚帧扬起少量尘土 */
      const stepFrame = Math.floor(this.walkPhase / (Math.PI / 2)) % 4;
      if (stepFrame !== this.lastStepFrame) {
        this.lastStepFrame = stepFrame;
        if (stepFrame === 0 || stepFrame === 2) {
          const d = Math.sign(this.vx) || 1;
          fx.dust(this.x - d * 7, this.y, 2, -d * 0.4);
        }
      }
    }

    /* 招式推进与命中判定 */
    if (this.attack) {
      const s = this.attack;
      this.attackT += dt;

      if (!this.attackFxDone && this.attackT >= s.windup) {
        this.attackFxDone = true;
        fx.slash(
          this.x + this.facing * 20,
          this.y - 30,
          this.facing,
          this.palette.glow,
          s.name === 'heavy' ? 1.7 : 1
        );
      }

      const activeStart = s.windup;
      const activeEnd = s.windup + s.active;
      if (this.attackT >= activeStart && this.attackT < activeEnd && !this.attackHit) {
        const hb = this.hitbox(s);
        for (const t of targets) {
          if (!t || t.dead) continue;
          if (overlap(hb, t.bodyBox())) {
            this.attackHit = true;
            t.takeHit(this, s, fx);
            break;
          }
        }
      }

      if (this.attackT >= s.windup + s.active + s.recover) {
        this.attack = null;
      }
    }

    this.physics(dt, fx);
  }

  physics(dt, fx) {
    const wasAir = !this.onGround;
    const prevY = this.y;

    this.vy += CFG.GRAVITY * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.x = clamp(this.x, CFG.WALL_L, CFG.WALL_R);

    /* 寻找本帧可落脚的支撑面：地面 + 单向平台（只从上方落下时生效） */
    let surface = null;
    if (this.vy >= 0) {
      if (prevY <= CFG.GROUND + 0.01) surface = CFG.GROUND;
      const plats = (ACTIVE_MAP && ACTIVE_MAP.platforms) || [];
      for (const p of plats) {
        if (this.x + 8 <= p.x || this.x - 8 >= p.x + p.w) continue;
        if (prevY <= p.y + 0.01 && this.y >= p.y) {
          if (surface === null || p.y < surface) surface = p.y;
        }
      }
    }

    if (surface !== null && this.y >= surface) {
      const impact = this.vy;
      this.y = surface;
      this.vy = 0;
      if (wasAir) {
        this.landT = clamp(impact / 1100, 0.05, 0.16);
        if (impact > 220) {
          fx.dust(this.x, surface, impact > 520 ? 9 : 5, 0);
          fx.addShake(1);
        }
      }
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    if (this.y > CFG.GROUND) {
      this.y = CFG.GROUND;
      this.onGround = true;
    }
  }

  /* 陷阱灼伤：短冷却、轻微击退，不受格挡影响 */
  hitTrap(trap, fx) {
    if (this.dead || this.trapCd > 0) return;
    this.trapCd = 0.75;
    this.hp = Math.max(0, this.hp - 5);
    this.flashT = 0.07;
    this.hurtT = Math.max(this.hurtT, 0.14);
    this.attack = null;
    this.guarding = false;

    const dir = this.x < trap.x + trap.w / 2 ? -1 : 1;
    this.vx = dir * 110;
    if (!this.onGround) this.vy = Math.min(this.vy, -80);

    fx.spark(this.x, this.y - 4, 0, '#ffb03a', 8, 1.1);
    fx.damage(this.x, this.y - 52, 5, '#ff9a5c');
    fx.addShake(2);
    if (this.sfx) this.sfx.hitLight();
    if (this.hp <= 0) this.kill(fx);
  }

  takeHit(attacker, spec, fx) {
    if (this.dead) return;

    const front = (attacker.x - this.x) * this.facing >= 0;
    const dir = this.x >= attacker.x ? 1 : -1;
    const hx = (this.x + attacker.x) / 2;

    /* ---- 格挡成功 ---- */
    if (this.guarding && front && this.guardBrokenT <= 0) {
      const dmg = Math.max(1, Math.round(spec.damage * 0.15));
      this.hp = Math.max(0, this.hp - dmg);
      this.guardMeter -= 24;
      this.vx = dir * spec.kb * 0.4;
      this.flashT = 0.05;

      fx.spark(hx, this.y - 30, -dir, this.palette.accent, 8, 1.1);
      fx.ring(hx, this.y - 30, '#dff6ff', 18);
      fx.damage(this.x, this.y - 54, dmg, '#bfefff');
      fx.addShake(2);
      fx.addHitstop(0.035);
      if (this.sfx) this.sfx.block();

      /* 格挡值耗尽 → 破防硬直 */
      if (this.guardMeter <= 0) {
        this.guardMeter = 0;
        this.guardBrokenT = 1.25;
        this.hurtT = 0.6;
        this.vx = dir * 120;
        fx.ring(this.x, this.y - 28, this.palette.accent, 36);
        fx.spark(this.x, this.y - 28, dir, this.palette.accent, 14, 1.4);
        fx.addShake(7);
        fx.addHitstop(0.09);
        if (this.sfx) this.sfx.guardBreak();
      }
      if (this.hp <= 0) this.kill(fx);
      return;
    }

    /* ---- 被击中 ---- */
    this.hp = Math.max(0, this.hp - spec.damage);
    this.hurtT = Math.max(this.hurtT, spec.hitstun);
    this.flashT = 0.09;
    this.attack = null;
    this.guarding = false;
    this.vx = dir * spec.kb;
    if (!this.onGround) this.vy = Math.min(this.vy, -90);

    const heavy = spec.name === 'heavy';
    fx.spark(hx, this.y - 28, dir, heavy ? '#ffd86b' : '#ffe2b0', heavy ? 18 : 10, 1.25);
    fx.ring(hx, this.y - 28, '#fff2c8', heavy ? 26 : 16);
    fx.damage(this.x, this.y - 56, spec.damage, heavy ? '#ffcf5c' : '#ffffff');
    fx.addShake(spec.shake);
    fx.addHitstop(spec.hitstop);

    if (this.sfx) {
      if (heavy) this.sfx.hitHeavy();
      else this.sfx.hitLight();
    }

    if (this.hp <= 0) this.kill(fx);
  }

  kill(fx) {
    this.hp = 0;
    this.dead = true;
    this.deadT = 0;
    this.attack = null;
    fx.addShake(10);
    fx.addHitstop(0.16);
    fx.ring(this.x, this.y - 26, this.palette.accent, 46);
    fx.spark(this.x, this.y - 26, 0, '#ffd86b', 22, 1.6);
    fx.spark(this.x, this.y - 26, 0, this.palette.glow, 16, 1.2);
    if (this.sfx) this.sfx.ko();
  }
}
