'use strict';

/* ===== 全局配置：所有数值都基于 480x270 的逻辑像素坐标 ===== */
const CFG = {
  W: 480,
  H: 270,
  GROUND: 224,        // 地面高度（脚底 y）
  WALL_L: 44,         // 场地左边界
  WALL_R: 436,        // 场地右边界
  GRAVITY: 1500,
  MOVE_SPEED: 104,
  JUMP_V: -415,
  MAX_HP: 100,
  MAX_HEAT: 100,
  MAX_GUARD: 100,
  ROUND_TIME: 60,
  WIN_ROUNDS: 2,
};

/* ===== 招式数据：帧数用秒表示，便于按 dt 推进 ===== */
const ATTACKS = {
  light: {
    name: 'light',
    damage: 7,
    windup: 0.09,
    active: 0.08,
    recover: 0.15,
    reach: 26,
    height: 24,
    kb: 72,
    hitstun: 0.20,
    heatCost: 0,
    hitstop: 0.045,
    shake: 2,
  },
  heavy: {
    name: 'heavy',
    damage: 19,
    windup: 0.26,
    active: 0.10,
    recover: 0.34,
    reach: 32,
    height: 28,
    kb: 195,
    hitstun: 0.38,
    heatCost: 32,
    hitstop: 0.10,
    shake: 5,
  },
};

/* ===== 机甲配色 ===== */
const PALETTES = {
  p1: {
    main: '#5b8fd6',
    light: '#a9d4ff',
    dark: '#2b4670',
    accent: '#5ff2d0',
    visor: '#c8fff0',
    glow: '#5ff2d0',
    thruster: '#86ecff',
    aura: '95, 242, 208',
    hp: '#3fe0c0',
    hpLight: '#a9fff0',
  },
  p2: {
    main: '#d1674a',
    light: '#ffb48c',
    dark: '#6f2f24',
    accent: '#ffcf5c',
    visor: '#ffe9a8',
    glow: '#ffb03a',
    thruster: '#ffc46b',
    aura: '255, 176, 58',
    hp: '#ff6b4a',
    hpLight: '#ffc2ad',
  },
  ally: {
    main: '#4fb96f',
    light: '#a9f5c4',
    dark: '#245c3b',
    accent: '#9bff6b',
    visor: '#d8ffca',
    glow: '#7dff9a',
    thruster: '#a9ffcf',
    aura: '125, 255, 160',
    hp: '#4fe08d',
    hpLight: '#c2ffdd',
  },
  enemy2: {
    main: '#9a63d4',
    light: '#d3b0ff',
    dark: '#4a2a70',
    accent: '#ff7fd6',
    visor: '#f6d9ff',
    glow: '#c77dff',
    thruster: '#e0a9ff',
    aura: '199, 125, 255',
    hp: '#b06bff',
    hpLight: '#e0c2ff',
  },
  boss: {
    main: '#c23c4f',
    light: '#ff9aa4',
    dark: '#631a29',
    accent: '#ffd24a',
    visor: '#ffe9a8',
    glow: '#ffd24a',
    thruster: '#ffb35c',
    aura: '255, 110, 110',
    hp: '#ff4d5e',
    hpLight: '#ffb3ba',
  },
};

/* ===== 场景：背景主题 + 地图（平台层高、地面陷阱） ===== */
const SCENES = [
  {
    key: 'city',
    name: '夜城街道',
    sky: ['#07080f', '#0a0c19', '#0e1122', '#12152b', '#161a34', '#1a1d3c', '#1e2042', '#222347'],
    starColor: '#cfe3ff',
    farColor: '#101528', farTop: '#1b2440', farSide: '#0c1120',
    nearColor: '#0a0d18', nearTop: '#16203a', nearSide: '#070a12',
    windowMain: '#ffd98a', windowAlt: '#33527f',
    signColors: ['#ff4d7d', '#35d6ff'],
    ground: '#0c1120', groundTop: '#3d5885', groundGap: 'rgba(72,112,176,0.12)',
    wallL: '#5ff2d0', wallR: '#ffb03a',
    moteColor: '#9fc4ff',
    moon: true, rain: false, embers: false,
    platform: { top: '#9fc0ff', body: '#3a4a70', dark: '#1c2540', glow: '#5ff2d0' },
    trap: { base: '#3a4a70', metal: '#9fb6dd', tip: '#ff6b5a' },
    map: {
      platforms: [
        { x: 46, y: 182, w: 44 },
        { x: 390, y: 182, w: 42 },
        { x: 206, y: 176, w: 68 },
        { x: 58, y: 138, w: 34 },
        { x: 398, y: 138, w: 32 },
      ],
      traps: [
        { x: 216, y: CFG.GROUND, w: 44 },
      ],
    },
  },
  {
    key: 'foundry',
    name: '熔炉工厂',
    sky: ['#0e0907', '#140b08', '#1a0d0a', '#21100d', '#291411', '#301714', '#371b16', '#3d1f19'],
    starColor: '#ffc08a',
    farColor: '#22120f', farTop: '#3a1e17', farSide: '#190d0b',
    nearColor: '#170d0b', nearTop: '#2f1a15', nearSide: '#120908',
    windowMain: '#ffb03a', windowAlt: '#5a2418',
    signColors: ['#ff6b3a', '#ffd24a'],
    ground: '#140b09', groundTop: '#7a3a22', groundGap: 'rgba(255,120,60,0.10)',
    wallL: '#ffb03a', wallR: '#ff6b4a',
    moteColor: '#ff9a4a',
    moon: false, rain: false, embers: true,
    platform: { top: '#ffb86b', body: '#4a2a1e', dark: '#2a1712', glow: '#ff8a3a' },
    trap: { base: '#4a2a1e', metal: '#ffcf9a', tip: '#ff5a3a' },
    map: {
      platforms: [
        { x: 44, y: 194, w: 46 },
        { x: 56, y: 148, w: 38 },
        { x: 204, y: 186, w: 72 },
        { x: 394, y: 194, w: 42 },
        { x: 386, y: 152, w: 48 },
      ],
      traps: [
        { x: 48, y: CFG.GROUND, w: 38 },
        { x: 216, y: CFG.GROUND, w: 48 },
        { x: 400, y: CFG.GROUND, w: 32 },
      ],
    },
  },
  {
    key: 'neon',
    name: '霓虹雨夜',
    sky: ['#0b0713', '#100a1b', '#150d23', '#1a102c', '#201334', '#26163c', '#2c1944', '#331c4c'],
    starColor: '#e0c8ff',
    farColor: '#181026', farTop: '#2a1b42', farSide: '#120b1c',
    nearColor: '#130c1e', nearTop: '#261838', nearSide: '#0e0816',
    windowMain: '#ff7fd6', windowAlt: '#35d6ff',
    signColors: ['#ff4d9d', '#35d6ff'],
    ground: '#0f0a18', groundTop: '#5a3a78', groundGap: 'rgba(190,120,255,0.10)',
    wallL: '#ff7fd6', wallR: '#35d6ff',
    moteColor: '#c8a8ff',
    moon: false, rain: true, embers: false,
    platform: { top: '#ffb0e8', body: '#3b2a55', dark: '#221632', glow: '#c77dff' },
    trap: { base: '#3b2a55', metal: '#e0b0ff', tip: '#ff5a9d' },
    map: {
      platforms: [
        { x: 46, y: 190, w: 50 },
        { x: 52, y: 142, w: 40 },
        { x: 204, y: 198, w: 72 },
        { x: 396, y: 192, w: 40 },
        { x: 344, y: 150, w: 72 },
      ],
      traps: [
        { x: 216, y: CFG.GROUND, w: 46 },
        { x: 400, y: CFG.GROUND, w: 30 },
      ],
    },
  },
];

/* 当前生效的地图（由 game.js 在换关/换场景时更新） */
let ACTIVE_MAP = SCENES[0].map;

/* ===== 关卡 ===== */
const STAGES = [
  { title: '初级机兵' },
  { title: '精英卫兵' },
  { title: '王牌机师' },
];

/* ===== AI 难度档案：决策快慢、出招欲望、格挡反应、血量倍率 ===== */
const AI_PROFILES = {
  easy: {
    thinkMin: 0.34, thinkMax: 0.58,
    attackChance: 0.36,
    heavyChance: 0.16,
    guardRate: 2.6,
    coolLight: 1.5, coolHeavy: 2.2,
    jumpChance: 0.06,
    hpMul: 0.85,
  },
  normal: {
    thinkMin: 0.20, thinkMax: 0.48,
    attackChance: 0.56,
    heavyChance: 0.32,
    guardRate: 6.5,
    coolLight: 1.0, coolHeavy: 1.5,
    jumpChance: 0.10,
    hpMul: 1.0,
  },
  hard: {
    thinkMin: 0.12, thinkMax: 0.30,
    attackChance: 0.80,
    heavyChance: 0.50,
    guardRate: 10.5,
    coolLight: 0.55, coolHeavy: 0.95,
    jumpChance: 0.14,
    hpMul: 1.12,
  },
};

const DIFF_KEYS = ['easy', 'normal', 'hard'];
const DIFF_LABELS = ['简单', '普通', '困难'];

/* 在所选难度基础上，按关卡序号再递增强度 */
function makeAIProfile(diffKey, stage) {
  const base = AI_PROFILES[diffKey] || AI_PROFILES.normal;
  const k = stage || 0;
  const p = {};
  for (const key in base) p[key] = base[key];
  p.attackChance = clamp(base.attackChance + k * 0.07, 0, 0.95);
  p.heavyChance = clamp(base.heavyChance + k * 0.05, 0, 0.9);
  p.guardRate = base.guardRate * (1 + k * 0.18);
  p.coolLight = base.coolLight * (1 - k * 0.10);
  p.coolHeavy = base.coolHeavy * (1 - k * 0.10);
  p.thinkMin = base.thinkMin * (1 - k * 0.10);
  p.thinkMax = base.thinkMax * (1 - k * 0.10);
  p.hpMul = base.hpMul * (1 + k * 0.08);
  return p;
}

const OUTLINE = '#080c14';

/* ===== 通用小工具 ===== */
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function rand(a, b) { return a + Math.random() * (b - a); }
function moveToward(v, target, step) {
  if (v < target) return Math.min(v + step, target);
  return Math.max(v - step, target);
}
function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/* 以整数坐标绘制像素矩形 */
function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/* ===== 3x5 像素数字字体（HUD 计时 / 伤害数字） ===== */
const DIGIT_FONT = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  '+': ['000', '010', '111', '010', '000'],
  '-': ['000', '000', '111', '000', '000'],
  ':': ['000', '010', '000', '010', '000'],
};

function drawDigits(ctx, text, x, y, color, scale, align) {
  scale = scale || 1;
  align = align || 'left';
  const cw = 3 * scale;
  const gap = scale;
  const total = text.length * cw + (text.length - 1) * gap;
  let ox = x;
  if (align === 'center') ox = x - total / 2;
  else if (align === 'right') ox = x - total;
  ctx.fillStyle = color;
  for (let i = 0; i < text.length; i++) {
    const glyph = DIGIT_FONT[text[i]];
    if (!glyph) { ox += cw + gap; continue; }
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 3; c++) {
        if (glyph[r][c] === '1') {
          ctx.fillRect(
            Math.round(ox + c * scale),
            Math.round(y + r * scale),
            scale, scale
          );
        }
      }
    }
    ox += cw + gap;
  }
  return total;
}
