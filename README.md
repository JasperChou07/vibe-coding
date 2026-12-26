# Vibe Coding

两个彼此独立的小项目：一个像素机甲格斗游戏，一个「地铁蛛网指数」数据可视化流水线。

## 1. MECHA CLASH · 像素机甲对战（`mecha-battle/`）

Canvas 绘制的 480×270 像素风格斗游戏，纯前端、无依赖。

- **模式**：1V1 闯关、2V2 组队
- **难度**：简单 / 普通 / 困难（AI 的决策间隔、出招欲望、格挡频率与血量倍率随之变化，并随关卡递增强度）
- **场景**：夜城街道、熔炉工厂、霓虹雨夜，各有独立配色与粒子氛围（雨、余烬等）
- **战斗**：轻攻击 / 重攻击、格挡、热量消耗、硬直与顿帧、三关递进对手

直接用浏览器打开 `mecha-battle/index.html` 即玩。

代码分层：`js/config.js` 数值与场景配置、`js/game.js` 主循环、`js/mech.js` 角色与招式、`js/ai.js` 对手决策、`js/render.js` 与 `js/sprites.js` 绘制、`js/effects.js` 特效、`js/audio.js` 音效。

## 2. 地铁蛛网（`metro_web/` + 根目录脚本）

把城市地铁的**真实线路几何**叠成一张网，用 5 个维度算出「蛛网指数 WI」，输出城市卡片与排名，并可合成竖屏视频。

```
WI = 0.30·R + 0.25·L + 0.20·M + 0.15·C + 0.10·S
```

| 脚本 | 作用 |
| --- | --- |
| `run_pipeline.py` | 主入口：抓取 → 拓扑 → 指标 → 归一化 → 出图 |
| `prefetch.py` | 预先拉取城市数据缓存 |
| `sensitivity.py` | 权重扰动下的排名敏感性分析 |
| `video_build.py` | 把卡片与排名合成为视频 |

`metro_web/` 内部分模块：`osm.py` 拉 OSM 数据、`graph.py` 建图、`metrics.py` 计算指标、`basemap.py` 底图、`render.py` 出图、`cities.py` 城市清单。

### 环境与运行

```bash
pip install numpy pillow networkx shapely matplotlib imageio-ffmpeg
python run_pipeline.py
python video_build.py
```

产出写入 `output/`（约 41MB 的视频、切片与原始数据），已加入 `.gitignore`，不入库。

选题与指标口径的完整说明见 [地铁蛛网_内容方案.md](地铁蛛网_内容方案.md)。

## 说明

- 两个项目互不依赖，可以分别单独使用。
- `output/` 为生成物，随时可由脚本重新产出。
