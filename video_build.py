"""把 6 城数据渲染成竖版短视频（1080x1920 / 30fps）。

用法：python video_build.py
输出：output/video/metro_web.mp4 + cover.jpg
"""
import json
import math
import os
import subprocess
import sys

import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.stdout.reconfigure(encoding="utf-8")

from metro_web.basemap import build_basemap, lonlat_to_px
from metro_web.cities import BY_ID
from metro_web.graph import build_graph
from metro_web.metrics import compute

W, H = 1080, 1920
FPS = 30
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "output")
TILES = os.path.join(OUT, "tiles")

BG = (11, 14, 20)
INK = (232, 230, 227)
CYAN = (76, 201, 240)
GOLD = (255, 209, 102)
DIM = (122, 132, 148)
BLUE = (142, 202, 230)
GREEN = (165, 214, 167)
ORANGE = (244, 162, 97)

MSYH = r"C:\Windows\Fonts\msyh.ttc"
MSYHBD = r"C:\Windows\Fonts\msyhbd.ttc"
NUMF = r"C:\Windows\Fonts\bahnschrift.ttf"

F = {}
for name, path, size in [
    ("cn_xl", MSYHBD, 96), ("cn_l", MSYHBD, 64), ("cn_m", MSYHBD, 44),
    ("cn_s", MSYH, 30), ("cn_xs", MSYH, 24), ("num_xl", NUMF, 150),
    ("num_l", NUMF, 96), ("num_m", NUMF, 52), ("num_s", NUMF, 34),
]:
    F[name] = ImageFont.truetype(path, size)

DIMS = [("R100", "放射", CYAN), ("L100", "环", GOLD), ("M100", "网眼", BLUE),
        ("C_score100", "冗余", GREEN), ("S100", "向心", ORANGE)]
WEIGHTS = {"R": 0.30, "L": 0.25, "M": 0.20, "C_score": 0.15, "S": 0.10}


def ease(x):
    x = min(max(x, 0.0), 1.0)
    return 1 - (1 - x) ** 3


def sstep(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * (3 - 2 * x)


def txt(d, xy, s, font, fill, anchor="la", shadow=True):
    if shadow:
        d.text((xy[0] + 3, xy[1] + 3), s, font=font, fill=(0, 0, 0, 170), anchor=anchor)
    d.text(xy, s, font=font, fill=fill, anchor=anchor)


def scrim(img, top_h=420, bot_h=620, top_a=0.92, bot_a=0.96):
    arr = np.asarray(img).astype(np.float32)
    alpha = np.zeros((H, 1, 1), dtype=np.float32)
    ys = np.arange(H)
    a_top = np.clip((top_h - ys) / top_h, 0, 1) ** 1.6 * top_a
    a_bot = np.clip((ys - (H - bot_h)) / bot_h, 0, 1) ** 1.5 * bot_a
    alpha[:, 0, 0] = np.clip(a_top + a_bot, 0, 1)
    out = arr * (1 - alpha) + np.array(BG, dtype=np.float32) * alpha
    return Image.fromarray(out.astype(np.uint8))


def load_rows():
    with open(os.path.join(OUT, "scores.json"), encoding="utf-8") as f:
        rows = json.load(f)
    return sorted(rows, key=lambda r: r["rank"])


def prepare(city, row):
    files = [p for p in os.listdir(os.path.join(OUT, "raw")) if p.startswith(city["id"] + "_")]
    raw_path = max((os.path.join(OUT, "raw", p) for p in files), key=os.path.getsize)
    with open(raw_path, encoding="utf-8") as f:
        data = json.load(f)
    G, stations, _ = build_graph(data["elements"])
    res = compute(G, stations)

    canvas, z, (tx0, ty0), (cx0, cy0, cx1, cy1) = build_basemap(city["bbox"], (W, H), TILES)
    crop = canvas[0:int(canvas.shape[0]), 0:int(canvas.shape[1])]
    img = Image.fromarray(crop).crop((int(cx0), int(cy0), int(cx1), int(cy1))).resize((W, H), Image.LANCZOS)
    img = scrim(img)
    base = np.asarray(img).astype(np.float32)

    sx, sy = W / (cx1 - cx0), H / (cy1 - cy0)
    ox, oy = tx0 * 256, ty0 * 256

    def to_px(lat, lon):
        px, py = lonlat_to_px(lat, lon, z)
        return ((px - ox - cx0) * sx, (py - oy - cy0) * sy)

    SS = 2

    def draw_layer(pairs, width, color, blur=0, scale=1.0):
        layer = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
        dd = ImageDraw.Draw(layer)
        for u, v in pairs:
            (x1, y1), (x2, y2) = to_px(u[0], u[1]), to_px(v[0], v[1])
            dd.line([x1 * SS, y1 * SS, x2 * SS, y2 * SS], fill=color,
                    width=max(1, int(width * SS)))
        layer = layer.resize((W, H), Image.LANCZOS)
        if blur:
            layer = layer.filter(ImageFilter.GaussianBlur(blur))
        return layer

    nw = {(u, v) for u, v, d in G.edges(data=True) if d.get("kind") != "transfer"}
    glow = draw_layer(nw, 10, (76, 201, 240, 90), blur=14)
    lines = draw_layer(nw, 2.6, (232, 230, 227, 238))
    ring = set(tuple(sorted(e)) for e in res["ring_segments"])
    rl = draw_layer(ring, 4.0, (255, 209, 102, 245))

    net = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    net = Image.alpha_composite(net, glow)
    net = Image.alpha_composite(net, lines)
    net = Image.alpha_composite(net, rl)

    dnet = ImageDraw.Draw(net)
    for a, b in stations:
        x, y = to_px(a, b)
        dnet.ellipse([x - 3, y - 3, x + 3, y + 3], fill=(255, 255, 255, 170))

    arr = np.asarray(net).astype(np.float32)
    net_rgb = arr[..., :3]
    net_a = arr[..., 3:4] / 255.0

    cpx, cpy = to_px(*res["core"])
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    dist = np.hypot(xx - cpx, yy - cpy)
    rmax = float(dist.max())

    return {"row": row, "city": city, "base": base, "net_rgb": net_rgb,
            "net_a": net_a, "dist": dist, "rmax": rmax, "core": (cpx, cpy)}


def compose(asset, reveal=1.0, dim=0.0):
    a = asset["net_a"] * sstep(reveal)
    if dim:
        base = asset["base"] * (1 - dim)
        rgb = asset["net_rgb"]
        out = base * (1 - a) + rgb * a
    else:
        out = asset["base"] * (1 - a) + asset["net_rgb"] * a
    return out


def city_frame(asset, lt, seg):
    r0 = 1.95
    reveal = ease(lt / r0) if lt < r0 else 1.0
    out = compose(asset, reveal)
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)

    row = asset["row"]
    cn, en = row["cn"], row["en"].upper()
    idx = row["rank"]
    total = 6

    txt(d, (64, 150), cn, F["cn_xl"], INK)
    txt(d, (68, 268), en, F["cn_s"], DIM)
    txt(d, (1016, 152), f"{idx:02d} / {total:02d}", F["num_m"], GOLD, anchor="ra")

    k = ease((lt - 0.35) / 1.5) if lt > 0.35 else 0.0
    wi = row["WI"] * k
    txt(d, (64, 1508), "蛛网指数", F["cn_s"], DIM)
    txt(d, (58, 1536), f"{wi:.1f}", F["num_l"], GOLD)
    txt(d, (306, 1596), "/ 100", F["cn_s"], DIM)

    y = 1668
    for key, label, color in DIMS:
        val = row.get(key, 0) * ease((lt - 1.25) / 0.8)
        txt(d, (64, y), label, F["cn_xs"], INK, anchor="lm")
        d.rounded_rectangle([170, y - 7, 770, y + 7], 7, fill=(25, 30, 41, 230))
        d.rounded_rectangle([170, y - 7, 170 + max(2, 600 * val / 100), y + 7], 7, fill=color)
        txt(d, (790, y), f"{val:.0f}", F["num_s"], color, anchor="lm")
        y += 36

    fade = min(lt, seg - lt) / 0.18
    if fade < 1:
        arr = np.asarray(img).astype(np.float32)
        arr = arr * max(0.0, fade) + np.array(BG, dtype=np.float32) * (1 - max(0.0, fade))
        img = Image.fromarray(arr.astype(np.uint8))
    return img


def hook(assets, t):
    m = assets[0]
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    if t < 0.9:
        p = ease(t / 0.9)
        y1, y2 = 960 - 260 * p, 960 + 260 * p
        d.line([W // 2, y1, W // 2, y2], fill=CYAN, width=6)
        d.line([W // 2, y1, W // 2, y2], fill=INK, width=2)
        txt(d, (W // 2, 1290), "这不是蜘蛛网", F["cn_l"], INK, anchor="ma")
        txt(d, (W // 2, 1370), "THIS IS NOT A SPIDER WEB", F["cn_xs"], DIM, anchor="ma")
        return img
    reveal = ease((t - 0.9) / 1.3)
    out = compose(m, reveal)
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    txt(d, (64, 150), "莫斯科地铁", F["cn_xl"], INK)
    txt(d, (68, 268), "MOSCOW METRO", F["cn_s"], DIM)
    if t > 2.0:
        txt(d, (W // 2, 1660), "地铁，也会结网", F["cn_m"], GOLD, anchor="ma")
    return img


def rules(t):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    txt(d, (72, 300), "蛛网，有三个特征", F["cn_l"], INK)
    txt(d, (74, 390), "A WEB HAS THREE THINGS", F["cn_xs"], DIM)

    items = [("放射", "从中心甩出去的辐条", CYAN), ("环", "一圈一圈闭合的线", GOLD),
             ("网眼", "被切出来的小格子", BLUE)]
    y = 640
    for i, (name, desc, color) in enumerate(items):
        k = ease((t - (3.9 + i * 0.5)) / 0.5)
        if k <= 0:
            continue
        txt(d, (72, y), name, F["cn_l"], color)
        txt(d, (74, y + 92), desc, F["cn_s"], INK)
        d.rounded_rectangle([72, y + 150, 72 + 420 * k, y + 154], 2, fill=color)
        y += 300

    if t > 6.2:
        txt(d, (W // 2, 1600), "只看形状，不看大小", F["cn_m"], INK, anchor="ma")
        txt(d, (W // 2, 1680), "每 100 座车站归一化", F["cn_s"], DIM, anchor="ma")
    return img


def ranking(rows, t):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    txt(d, (72, 180), "蛛网指数排行", F["cn_l"], INK)
    txt(d, (74, 270), "WI / 100 · 只看形状", F["cn_xs"], DIM)

    x0, maxw = 360, 570
    ytop, step = 430, 200
    order = list(rows)
    for i, row in enumerate(order):
        y = ytop + i * step
        delay = 0.5 + i * 0.22
        k = ease((t - delay) / 1.1)
        v = row["WI"] * k
        color = GOLD if row["rank"] == 1 else (60, 110, 135)
        is_top = row["rank"] == 1
        txt(d, (96, y), str(row["rank"]), F["num_m"],
            (GOLD if is_top else (74, 84, 98)), anchor="lm")
        txt(d, (330, y), row["cn"], (F["cn_m"] if is_top else F["cn_s"]),
            (INK if is_top else (200, 204, 210)), anchor="rm")
        d.rounded_rectangle([x0, y - 26, x0 + maxw, y + 26], 26, fill=(23, 28, 38))
        if v > 1:
            d.rounded_rectangle([x0, y - 26, x0 + maxw * v / 100, y + 26], 26, fill=color)
        txt(d, (x0 + maxw + 22, y), f"{v:.1f}", F["num_s"],
            (GOLD if is_top else INK), anchor="lm")

    if t > 8.5:
        txt(d, (W // 2, 1660), "环 · 莫斯科　放射 · 北京　网眼 · 东京", F["cn_m"], INK, anchor="ma")
    return img


def champion(assets, t):
    m = assets[0]
    out = compose(m, 1.0)
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    txt(d, (72, 150), "47 种算法", F["cn_s"], GOLD)
    txt(d, (64, 196), "没有唯一冠军", F["cn_l"], INK)

    txt(d, (64, 1400), "莫斯科", F["cn_m"], INK)
    txt(d, (64, 1462), "68.6", F["num_l"], GOLD)
    txt(d, (470, 1400), "北京", F["cn_m"], INK)
    txt(d, (470, 1462), "66.4", F["num_l"], CYAN)

    txt(d, (72, 1640), "换一组权重，冠军就换人", F["cn_m"], INK)
    txt(d, (74, 1722), "环 · 莫斯科　放射 · 北京　网眼 · 东京", F["cn_s"], DIM)
    return img


def cta():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    txt(d, (W // 2, 720), "你的城市", F["cn_xl"], INK, anchor="ma")
    txt(d, (W // 2, 850), "像什么？", F["cn_xl"], GOLD, anchor="ma")
    txt(d, (W // 2, 1080), "评论区见", F["cn_m"], CYAN, anchor="ma")
    txt(d, (W // 2, 1700), "数据：OpenStreetMap · 仅计地铁/轻轨 · 不含通勤铁路",
        F["cn_xs"], (92, 102, 117), anchor="ma")
    return img


def main():
    rows = load_rows()
    print("preparing assets...", flush=True)
    assets = []
    for row in rows:
        assets.append(prepare(BY_ID[row["id"]], row))
        print(f"  {row['cn']} ok", flush=True)

    HOOK_END, RULES_END = 3.0, 7.2
    CITIES_START, SEG = 7.2, 4.2
    CITIES_END = CITIES_START + SEG * 6
    RANK_END, CHAMP_END, END = CITIES_END + 13.2, CITIES_END + 24.0, CITIES_END + 30.0

    def render(t):
        if t < HOOK_END:
            return hook(assets, t)
        if t < RULES_END:
            return rules(t)
        if t < CITIES_END:
            x = t - CITIES_START
            i = min(int(x // SEG), 5)
            lt = x - i * SEG
            return city_frame(assets[i], lt, SEG)
        if t < RANK_END:
            return ranking(rows, t - CITIES_END)
        if t < CHAMP_END:
            return champion(assets, t - RANK_END)
        return cta()

    total = int(END * FPS)
    out_dir = os.path.join(OUT, "video")
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, "metro_web.mp4")

    ff = imageio_ffmpeg.get_ffmpeg_exe()
    cmd = [ff, "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
           "-r", str(FPS), "-i", "-", "-an", "-c:v", "libx264", "-preset", "medium",
           "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", path]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL)

    cover_t = RANK_END + 2.0
    for i in range(total):
        t = i / FPS
        img = render(t)
        if i % 150 == 0:
            print(f"  frame {i}/{total}  t={t:.1f}s", flush=True)
        if abs(t - cover_t) < 1 / FPS:
            img.save(os.path.join(out_dir, "cover.jpg"), quality=92)
        proc.stdin.write(img.tobytes())
    proc.stdin.close()
    proc.wait()
    print(f"done: {path}", flush=True)


if __name__ == "__main__":
    main()