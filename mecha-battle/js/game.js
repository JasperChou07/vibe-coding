'use strict';

(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const annEl = document.getElementById('announce');
  const bigEl = annEl.querySelector('.big');
  const subEl = annEl.querySelector('.sub');
  const menuEl = document.getElementById('menu');
  const menuStartEl = document.getElementById('menu-start');

  const sound = new Sound();
  const fx = new FX();

  const IDLE = { dir: 0, jump: false, light: false, heavy: false, guard: false };

  const state = {
    mode: 'title',        // title | intro | fight | roundover | stageclear | matchover
    t: 0,
    round: 1,
    pWins: 0,
    eWins: 0,
    timer: CFG.ROUND_TIME,
    introStep: 0,
    time: 0,
    gameMode: '1v1',      // 1v1 | 2v2
    diffKey: 'normal',
    diffIdx: 1,
    stage: 0,
    sceneIdx: 0,
    allClear: false,
    menu: { row: 0, mode: 0, diff: 1, scene: 0 },
  };

  let player = null;
  let mate = null;
  let teammateAI = null;
  let enemyAIs = [];
  let allMechs = [];
  let allies = [];
  let enemies = [];

  let announceTimer = 0;

  /* 出生点（避开平台与陷阱） */
  const SPAWN_DUEL = [160, 320];
  const SPAWN_TEAM = [120, 190, 290, 370];

  /* ===== 公告文字 ===== */
  function setAnnounce(big, sub, dur) {
    bigEl.textContent = big;
    subEl.textContent = sub || '';
    annEl.classList.remove('show');
    void annEl.offsetWidth;
    annEl.classList.add('show');
    announceTimer = dur || 1;
  }

  function tickAnnounce(dt) {
    if (announceTimer <= 0) return;
    announceTimer -= dt;
    if (announceTimer <= 0 && state.mode !== 'title' && state.mode !== 'matchover') {
      annEl.classList.remove('show');
    }
  }

  /* ===== 菜单 ===== */
  function syncMenu() {
    menuEl.classList.toggle('show', state.mode === 'title');
    const rows = menuEl.querySelectorAll('.menu-row');
    for (let i = 0; i < rows.length; i++) {
      rows[i].classList.toggle('sel', i === state.menu.row);
    }
    menuEl.querySelectorAll('[data-mode]').forEach((b) => {
      b.classList.toggle('on', Number(b.dataset.mode) === state.menu.mode);
    });
    menuEl.querySelectorAll('[data-diff]').forEach((b) => {
      b.classList.toggle('on', Number(b.dataset.diff) === state.menu.diff);
    });
    menuEl.querySelectorAll('[data-scene]').forEach((b) => {
      b.classList.toggle('on', Number(b.dataset.scene) === state.menu.scene);
    });
    if (state.mode === 'title') {
      state.sceneIdx = state.menu.scene;
      ACTIVE_MAP = SCENES[state.sceneIdx].map;
    }
  }

  function changeMenuRow(d) {
    state.menu.row = (state.menu.row + d + 3) % 3;
    syncMenu();
  }

  function changeMenuValue(d) {
    if (state.menu.row === 0) {
      state.menu.mode = (state.menu.mode + d + 2) % 2;
    } else if (state.menu.row === 1) {
      state.menu.diff = (state.menu.diff + d + 3) % 3;
    } else {
      state.menu.scene = (state.menu.scene + d + SCENES.length) % SCENES.length;
    }
    syncMenu();
  }

  menuEl.querySelectorAll('[data-mode]').forEach((b) => {
    b.addEventListener('click', () => {
      state.menu.mode = Number(b.dataset.mode);
      state.menu.row = 0;
      syncMenu();
    });
  });

  menuEl.querySelectorAll('[data-diff]').forEach((b) => {
    b.addEventListener('click', () => {
      state.menu.diff = Number(b.dataset.diff);
      state.menu.row = 1;
      syncMenu();
    });
  });

  menuEl.querySelectorAll('[data-scene]').forEach((b) => {
    b.addEventListener('click', () => {
      state.menu.scene = Number(b.dataset.scene);
      state.menu.row = 2;
      syncMenu();
    });
  });

  menuStartEl.addEventListener('click', () => {
    if (state.mode === 'title') startFromMenu();
  });

  /* ===== 场景构建 ===== */
  function buildTitleScene() {
    state.sceneIdx = state.menu.scene;
    ACTIVE_MAP = SCENES[state.sceneIdx].map;
    player = new Mech(SPAWN_DUEL[0], 1, PALETTES.p1, 0);
    player.sfx = sound;
    const e = new Mech(SPAWN_DUEL[1], -1, PALETTES.p2, 1);
    e.sfx = sound;
    mate = null;
    teammateAI = null;
    enemyAIs = [];
    allies = [player];
    enemies = [e];
    allMechs = [player, e];
  }

  function startStage(idx) {
    state.gameMode = '1v1';
    state.stage = idx;
    state.sceneIdx = idx;
    ACTIVE_MAP = SCENES[state.sceneIdx].map;
    state.round = 1;
    state.pWins = 0;
    state.eWins = 0;
    state.allClear = false;

    const prof = makeAIProfile(state.diffKey, idx);
    const stagePalette = idx === 1 ? PALETTES.enemy2 : (idx === 2 ? PALETTES.boss : PALETTES.p2);
    player = new Mech(SPAWN_DUEL[0], 1, PALETTES.p1, 0);
    player.sfx = sound;
    const e = new Mech(SPAWN_DUEL[1], -1, stagePalette, 1, Math.round(CFG.MAX_HP * prof.hpMul));
    e.sfx = sound;

    mate = null;
    teammateAI = null;
    enemyAIs = [new EnemyAI(e, prof)];
    allies = [player];
    enemies = [e];
    allMechs = [player, e];

    startRound();
    syncMenu();
  }

  function start2v2Match() {
    state.gameMode = '2v2';
    state.sceneIdx = state.menu.scene;
    ACTIVE_MAP = SCENES[state.sceneIdx].map;
    state.round = 1;
    state.pWins = 0;
    state.eWins = 0;
    state.allClear = false;

    const prof = makeAIProfile(state.diffKey, 0);
    const eHp = Math.round(CFG.MAX_HP * prof.hpMul);

    player = new Mech(SPAWN_TEAM[0], 1, PALETTES.p1, 0);
    player.sfx = sound;
    mate = new Mech(SPAWN_TEAM[1], 1, PALETTES.ally, 0);
    mate.sfx = sound;
    const e1 = new Mech(SPAWN_TEAM[2], -1, PALETTES.p2, 1, eHp);
    const e2 = new Mech(SPAWN_TEAM[3], -1, PALETTES.enemy2, 1, eHp);
    e1.sfx = sound;
    e2.sfx = sound;

    teammateAI = new EnemyAI(mate, AI_PROFILES.normal);
    enemyAIs = [new EnemyAI(e1, prof), new EnemyAI(e2, prof)];
    allies = [player, mate];
    enemies = [e1, e2];
    allMechs = [player, mate, e1, e2];

    startRound();
    syncMenu();
  }

  function startFromMenu() {
    sound.ensure();
    state.diffIdx = state.menu.diff;
    state.diffKey = DIFF_KEYS[state.menu.diff];
    if (state.menu.mode === 0) startStage(0);
    else start2v2Match();
  }

  function retryCurrent() {
    if (state.mode === 'title') return;
    if (state.allClear) {
      startStage(0);
    } else if (state.gameMode === '1v1') {
      startStage(state.stage);
    } else {
      start2v2Match();
    }
  }

  function toTitle() {
    state.mode = 'title';
    state.t = 0;
    state.round = 1;
    state.pWins = 0;
    state.eWins = 0;
    state.stage = 0;
    state.allClear = false;
    announceTimer = 0;
    annEl.classList.remove('show');
    buildTitleScene();
    syncMenu();
  }

  /* ===== 回合流程 ===== */
  function startRound() {
    for (const m of allMechs) m.reset(m.spawnX, m.spawnFacing, m.maxHp);
    for (const ai of enemyAIs) ai.reset();
    if (teammateAI) teammateAI.reset();

    fx.clear();
    state.timer = CFG.ROUND_TIME;
    state.t = 0;
    state.introStep = 0;
    state.mode = 'intro';

    let sub;
    if (state.gameMode === '1v1') {
      sub = '第 ' + (state.stage + 1) + ' 关 · ' + STAGES[state.stage].title +
        ' · ' + DIFF_LABELS[state.diffIdx];
    } else {
      sub = '组队战 · ' + DIFF_LABELS[state.diffIdx] + ' · 第 ' + state.round + ' 回合';
    }
    setAnnounce('ROUND ' + state.round, sub, 0.95);
    sound.countdown();
  }

  function teamHp(list) {
    let hp = 0;
    let max = 0;
    for (const m of list) {
      hp += m.hp;
      max += m.maxHp;
    }
    return max > 0 ? hp / max : 0;
  }

  function endRound(timeout) {
    if (state.mode !== 'fight') return;
    state.mode = 'roundover';
    state.t = 0;

    let winner = 0;
    if (timeout) {
      const a = teamHp(allies);
      const b = teamHp(enemies);
      if (a > b + 1e-6) winner = 1;
      else if (b > a + 1e-6) winner = 2;
    } else {
      const aAlive = allies.some((m) => !m.dead);
      const bAlive = enemies.some((m) => !m.dead);
      if (aAlive && !bAlive) winner = 1;
      else if (bAlive && !aAlive) winner = 2;
    }

    if (winner === 1) {
      state.pWins++;
      setAnnounce(timeout ? 'TIME UP' : 'K.O.', '你拿下本回合', 2.1);
    } else if (winner === 2) {
      state.eWins++;
      setAnnounce(timeout ? 'TIME UP' : 'K.O.', '对手拿下本回合', 2.1);
    } else {
      setAnnounce('DRAW', '双方平局', 2.1);
    }
  }

  function finishMatch(win) {
    state.mode = 'matchover';
    state.t = 0;
    if (win) {
      setAnnounce(state.allClear ? 'ALL CLEAR' : 'VICTORY',
        state.allClear ? '全部关卡通关 · 按 R 重来' : '按 R 再战', 9999);
      sound.victory();
    } else {
      setAnnounce('DEFEAT',
        state.gameMode === '1v1' ? '按 R 重试本关 · ESC 返回菜单' : '按 R 再战 · ESC 返回菜单',
        9999);
      sound.defeat();
    }
  }

  function resolveRound() {
    const need = CFG.WIN_ROUNDS;
    const playerWon = state.pWins > state.eWins;

    if (state.pWins < need && state.eWins < need) {
      state.round++;
      startRound();
      return;
    }

    if (state.gameMode === '2v2') {
      finishMatch(playerWon);
      return;
    }

    if (playerWon) {
      if (state.stage < STAGES.length - 1) {
        state.mode = 'stageclear';
        state.t = 0;
        setAnnounce('STAGE CLEAR', '第 ' + (state.stage + 1) + ' 关完成 · ' + STAGES[state.stage].title, 1.9);
        sound.victory();
      } else {
        state.allClear = true;
        finishMatch(true);
      }
    } else {
      finishMatch(false);
    }
  }

  /* ===== 更新 ===== */
  function idleUpdates(dt) {
    for (const m of allMechs) {
      const targets = m.team === 0 ? enemies : allies;
      m.update(dt, IDLE, targets, fx);
    }
  }

  function separateMechs() {
    for (let i = 0; i < allMechs.length; i++) {
      const a = allMechs[i];
      if (a.dead || !a.onGround) continue;
      for (let j = i + 1; j < allMechs.length; j++) {
        const b = allMechs[j];
        if (b.dead || !b.onGround) continue;
        if (Math.abs(a.y - b.y) > 10) continue;
        const dx = b.x - a.x;
        const dist = Math.abs(dx);
        if (dist >= 18 || dist < 0.01) continue;
        const push = (18 - dist) * 0.5;
        const s = dx >= 0 ? 1 : -1;
        a.x = clamp(a.x - s * push, CFG.WALL_L, CFG.WALL_R);
        b.x = clamp(b.x + s * push, CFG.WALL_L, CFG.WALL_R);
      }
    }
  }

  /* 地面陷阱：只灼伤站在地面上的机体 */
  function applyTraps() {
    if (!ACTIVE_MAP || !ACTIVE_MAP.traps.length) return;
    for (const m of allMechs) {
      if (m.dead || m.y < CFG.GROUND - 1) continue;
      for (const t of ACTIVE_MAP.traps) {
        if (m.x + 6 > t.x && m.x - 6 < t.x + t.w) {
          m.hitTrap(t, fx);
          break;
        }
      }
    }
  }

  function checkRoundEnd(dt) {
    if (allies.every((m) => m.dead) || enemies.every((m) => m.dead)) {
      endRound(false);
      return;
    }
    state.timer -= dt;
    if (state.timer <= 0) {
      state.timer = 0;
      endRound(true);
    }
  }

  function update(dt) {
    tickAnnounce(dt);

    switch (state.mode) {
      case 'title': {
        idleUpdates(dt);
        break;
      }

      case 'intro': {
        state.t += dt;
        idleUpdates(dt);
        if (state.introStep === 0 && state.t > 0.95) {
          state.introStep = 1;
          setAnnounce('FIGHT!', '', 0.8);
          sound.fight();
        }
        if (state.t > 1.75) {
          state.mode = 'fight';
          state.t = 0;
        }
        break;
      }

      case 'fight': {
        const intent = {
          dir: (keys.right ? 1 : 0) - (keys.left ? 1 : 0),
          jump: pressed.jump,
          light: pressed.light,
          heavy: pressed.heavy,
          guard: keys.guard,
        };
        player.update(dt, intent, enemies, fx);
        if (mate && teammateAI) {
          mate.update(dt, teammateAI.update(dt, enemies), enemies, fx);
        }
        for (const ai of enemyAIs) {
          ai.mech.update(dt, ai.update(dt, allies), allies, fx);
        }
        separateMechs();
        applyTraps();
        checkRoundEnd(dt);
        break;
      }

      case 'roundover': {
        state.t += dt;
        idleUpdates(dt);
        if (state.t > 2.35) resolveRound();
        break;
      }

      case 'stageclear': {
        state.t += dt;
        idleUpdates(dt);
        if (state.t > 1.9) startStage(state.stage + 1);
        break;
      }

      case 'matchover': {
        idleUpdates(dt);
        break;
      }
    }

    /* 倒地冒烟 */
    for (const m of allMechs) {
      if (m.dead && Math.random() < dt * 7) {
        fx.smoke(m.x + rand(-8, 8), m.y - 16, m.team === 0 ? '#46618f' : '#7a4033');
      }
    }

    pressed.jump = false;
    pressed.light = false;
    pressed.heavy = false;
  }

  /* ===== 渲染 ===== */
  function render() {
    ctx.clearRect(0, 0, CFG.W, CFG.H);
    drawBackground(ctx, state.sceneIdx, state.time);
    drawSceneProps(ctx, SCENES[state.sceneIdx], state.time);

    const shake = fx.getShakeOffset();
    ctx.save();
    ctx.translate(shake.x, shake.y);

    const order = allMechs.slice().sort((a, b) => (b.team - a.team) || (a.x - b.x));
    for (const m of order) {
      drawShadow(ctx, m);
      drawAura(ctx, m);
    }
    for (const m of order) {
      drawMech(ctx, m, state.time);
    }

    fx.draw(ctx);
    ctx.restore();

    drawHUD(ctx, state, allies, enemies, state.time);
  }

  /* ===== 输入 ===== */
  const keys = { left: false, right: false, guard: false };
  const pressed = { jump: false, light: false, heavy: false };

  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;

    switch (e.code) {
      case 'KeyA':
      case 'ArrowLeft':
        if (state.mode === 'title') changeMenuValue(-1);
        else keys.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        if (state.mode === 'title') changeMenuValue(1);
        else keys.right = true;
        break;
      case 'KeyW':
      case 'ArrowUp':
        if (state.mode === 'title') changeMenuRow(-1);
        else pressed.jump = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        if (state.mode === 'title') changeMenuRow(1);
        break;
      case 'Space':
        if (state.mode !== 'title') pressed.jump = true;
        break;
      case 'KeyJ':
      case 'KeyZ':
        if (state.mode !== 'title') pressed.light = true;
        break;
      case 'KeyK':
      case 'KeyX':
        if (state.mode !== 'title') pressed.heavy = true;
        break;
      case 'KeyL':
      case 'KeyC':
      case 'ShiftLeft':
      case 'ShiftRight':
        if (state.mode !== 'title') keys.guard = true;
        break;
      case 'Enter':
      case 'NumpadEnter':
        if (state.mode === 'title') startFromMenu();
        break;
      case 'KeyR':
        if (state.mode !== 'title') retryCurrent();
        break;
      case 'Escape':
        if (state.mode !== 'title') toTitle();
        break;
      case 'KeyM':
        sound.toggle();
        break;
    }
  });

  window.addEventListener('keyup', (e) => {
    switch (e.code) {
      case 'KeyA':
      case 'ArrowLeft': keys.left = false; break;
      case 'KeyD':
      case 'ArrowRight': keys.right = false; break;
      case 'KeyL':
      case 'KeyC':
      case 'ShiftLeft':
      case 'ShiftRight': keys.guard = false; break;
    }
  });

  window.addEventListener('blur', () => {
    keys.left = keys.right = keys.guard = false;
    pressed.jump = pressed.light = pressed.heavy = false;
  });

  canvas.addEventListener('click', () => {
    sound.ensure();
  });

  /* ===== 自适应缩放（整数倍，保持像素锐利） ===== */
  function fit() {
    const availW = window.innerWidth - 40;
    const availH = window.innerHeight - 110;
    let s = Math.min(availW / CFG.W, availH / CFG.H);
    s = Math.max(1, Math.floor(s));
    canvas.style.width = CFG.W * s + 'px';
    canvas.style.height = CFG.H * s + 'px';
  }
  window.addEventListener('resize', fit);
  fit();

  /* ===== 主循环 ===== */
  let last = performance.now();

  function loop(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;

    state.time += dt;

    if (fx.hitstop > 0) {
      fx.hitstop -= dt;
      fx.update(dt * 0.25);
      tickAnnounce(dt);
    } else {
      update(dt);
      fx.update(dt);
    }

    render();
    requestAnimationFrame(loop);
  }

  /* ===== 初始化 ===== */
  buildTitleScene();
  syncMenu();
  requestAnimationFrame(loop);
})();
