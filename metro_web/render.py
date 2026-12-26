"""渲染：每城一张「地图 + 线网 + 指标」竖版卡片，外加总排名图。"""
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.collections import LineCollection
from matplotlib.patches import Rectangle

from .basemap import build_basemap, lonlat_to_px

BG = "#0B0E14"
INK = "#E8E6E3"
CYAN = "#4CC9F0"
GOLD = "#FFD166"
DIM = "#6B7280"
TRACK = "#191E29"

plt.rcParams["font.sans-serif"] = ["Microsoft YaHei", "SimHei", "Noto Sans CJK SC", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False

DIMS = [("R100", "放射", CYAN), ("L100", "环", GOLD), ("M100", "网眼", "#8ECAE6"),
        ("C_score100", "冗余", "#A5D6A7"), ("S100", "向心", "#F4A261")]


def _segments(G, z, origin, node_filter=None):
    ox, oy = origin
    segs = []
    for u, v, d in G.edges(data=True):
        if d.get("kind") == "transfer":
            continue
        if node_filter is not None and tuple(sorted((u, v))) not in node_filter:
            continue
        lats = [u[0], v[0]]
        lons = [u[1], v[1]]
        px = [lonlat_to_px(lats[i], lons[i], z) for i in range(2)]
        segs.append([(px[0][0] - ox, px[0][1] - oy), (px[1][0] - ox, px[1][1] - oy)])
    return segs


def render_card(city, G, res, stations, wi, rank, total, out_path, tiles_dir, zoom=None):
    fig = plt.figure(figsize=(10.8, 19.2), dpi=100, facecolor=BG)
    ax = fig.add_axes([0.04, 0.315, 0.92, 0.585])
    ax.set_facecolor(BG)
    ax.set_xticks([])
    ax.set_yticks([])
    for sp in ax.spines.values():
        sp.set_visible(False)

    out_size = (994, 1123)
    canvas, z, (tx0, ty0), (cx0, cy0, cx1, cy1) = build_basemap(city["bbox"], out_size, tiles_dir, zoom)
    origin = (tx0 * 256, ty0 * 256)

    ax.imshow(canvas, extent=[0, canvas.shape[1], canvas.shape[0], 0],
              interpolation="lanczos", zorder=0, aspect="auto")
    ax.set_xlim(cx0, cx1)
    ax.set_ylim(cy1, cy0)
    ax.set_aspect("auto")

    segs = _segments(G, z, origin)
    glow = LineCollection(segs, colors=CYAN, linewidths=4.6, alpha=0.10, zorder=2)
    glow.set_clip_path(ax.patch)
    ax.add_collection(glow)
    lc = LineCollection(segs, colors=INK, linewidths=1.15, alpha=0.92,
                        zorder=3, capstyle="round")
    lc.set_clip_path(ax.patch)
    ax.add_collection(lc)

    ring = set(tuple(sorted(e)) for e in res["ring_segments"])
    rsegs = _segments(G, z, origin, ring)
    if rsegs:
        rc = LineCollection(rsegs, colors=GOLD, linewidths=1.9, alpha=0.95, zorder=4)
        rc.set_clip_path(ax.patch)
        ax.add_collection(rc)

    if stations:
        sp = [lonlat_to_px(a, b, z) for a, b in stations]
        sx = [p[0] - origin[0] for p in sp]
        sy = [p[1] - origin[1] for p in sp]
        sc = ax.scatter(sx, sy, s=4.5, c="#FFFFFF", alpha=0.55, linewidths=0, zorder=5)
        sc.set_clip_path(ax.patch)

    core = res["core"]
    cpx = lonlat_to_px(core[0], core[1], z)
    ax.scatter([cpx[0] - origin[0]], [cpx[1] - origin[1]], s=300, marker="*",
               c=GOLD, edgecolors=BG, linewidths=1.6, zorder=6)

    ax.text(0.012, 0.018, f"OSM 实测几何 · {res['V']} 节点 / {res['E']} 段",
            transform=ax.transAxes, ha="left", va="bottom", fontsize=8, color="#6E7A8A", zorder=7)

    # ---- 标题 ----
    fig.text(0.045, 0.968, city["cn"], fontsize=44, fontweight="bold", color=INK, va="top")
    fig.text(0.047, 0.928, city["en"].upper(), fontsize=15, color=DIM, va="top")
    fig.text(0.955, 0.968, f"No.{rank} / {total}", fontsize=19, color=GOLD,
             ha="right", va="top", fontweight="bold")
    fig.text(0.955, 0.934, "蛛网指数排名", fontsize=11, color=DIM, ha="right", va="top")

    # ---- 大分数 ----
    fig.text(0.045, 0.281, "蛛网指数 WI", fontsize=14, color=DIM, va="bottom")
    fig.text(0.043, 0.190, f"{wi:.1f}", fontsize=82, fontweight="bold", color=GOLD, va="bottom")
    fig.text(0.255, 0.198, "/ 100", fontsize=18, color=DIM, va="bottom")
    fig.text(0.955, 0.215, f"环向 {res['ring_share'] * 100:.0f}% · 网眼/站 {res['F'] / max(res['stations'], 1):.1f}",
             fontsize=11, color=DIM, ha="right", va="bottom")

    # ---- 五维条 ----
    y = 0.163
    for key, label, color in DIMS:
        val = float(res.get(key, 0.0))
        fig.text(0.045, y, label, fontsize=12.5, color=INK, va="center")
        fig.patches.append(Rectangle((0.155, y - 0.0075), 0.64, 0.015,
                                     transform=fig.transFigure, color=TRACK, zorder=1))
        fig.patches.append(Rectangle((0.155, y - 0.0075), 0.64 * val / 100.0, 0.015,
                                     transform=fig.transFigure, color=color, zorder=2))
        fig.text(0.815, y, f"{val:.0f}", fontsize=12, color=color, va="center")
        y -= 0.030

    fig.text(0.045, 0.022,
             "数据：OpenStreetMap 实测线网几何 · 仅计地铁/轻轨，不含通勤铁路与市域快线",
             fontsize=8.5, color="#5C6675", va="bottom")

    fig.savefig(out_path, facecolor=BG)
    plt.close(fig)


def render_ranking(rows, out_path, title="哪座城市的地铁最像一张蛛网"):
    rows = sorted(rows, key=lambda r: -r["WI"])
    n = len(rows)
    fig = plt.figure(figsize=(10.8, 13.5), dpi=100, facecolor=BG)
    ax = fig.add_axes([0.30, 0.06, 0.64, 0.80])
    ax.set_facecolor(BG)
    for s in ax.spines.values():
        s.set_visible(False)
    ax.tick_params(colors=DIM, labelsize=12, length=0)

    names = [r["city"]["cn"] for r in rows][::-1]
    vals = [r["WI"] for r in rows][::-1]
    colors = [GOLD if i == n - 1 else CYAN for i in range(n)]
    bars = ax.barh(range(n), vals, color=colors, height=0.62, alpha=0.9)
    ax.set_yticks(range(n))
    ax.set_yticklabels(names, color=INK, fontsize=13)
    ax.set_xlim(0, 100)
    ax.set_xticks([])
    for b, v in zip(bars, vals):
        ax.text(v + 1.2, b.get_y() + b.get_height() / 2, f"{v:.1f}",
                va="center", color=INK, fontsize=12)
    ax.grid(False)

    fig.text(0.06, 0.935, title, fontsize=30, fontweight="bold", color=INK, va="top")
    fig.text(0.06, 0.888, "WI = 0.30·放射 + 0.25·环 + 0.20·网眼 + 0.15·冗余 + 0.10·向心",
             fontsize=12, color=DIM, va="top")
    fig.text(0.06, 0.035, "数据：OpenStreetMap · 仅计地铁/轻轨", fontsize=9, color="#5C6675")
    fig.savefig(out_path, facecolor=BG)
    plt.close(fig)