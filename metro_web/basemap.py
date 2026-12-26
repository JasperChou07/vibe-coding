"""城市底图：抓 OSM France 瓦片、拼图、压暗成深色底图。"""
import math
import os
import time
import urllib.request

import numpy as np
from PIL import Image

SUBS = ["a", "b", "c"]
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36"


def lonlat_to_px(lat, lon, z):
    n = 256.0 * (2 ** z)
    x = (lon + 180.0) / 360.0 * n
    y = (1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0 * n
    return x, y


def _tile(z, x, y, tiles_dir):
    os.makedirs(tiles_dir, exist_ok=True)
    path = os.path.join(tiles_dir, f"{z}_{x}_{y}.png")
    if os.path.exists(path) and os.path.getsize(path) > 2000:
        try:
            return Image.open(path).convert("RGB")
        except Exception:  # noqa: BLE001
            pass
    for attempt in range(3):
        sub = SUBS[(x + y + attempt) % len(SUBS)]
        url = f"https://{sub}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Referer": "https://www.openstreetmap.fr/"})
            with urllib.request.urlopen(req, timeout=25) as r:
                raw = r.read()
            with open(path, "wb") as f:
                f.write(raw)
            img = Image.open(path).convert("RGB")
            time.sleep(0.03)
            return img
        except Exception:  # noqa: BLE001
            time.sleep(0.6)
    return None


def pick_zoom(bbox, target_px=1400):
    s, w, n, e = bbox
    span = max(e - w, 1e-4)
    z = math.log2(target_px / (span / 360.0 * 256.0))
    return int(max(10, min(13, round(z))))


def build_basemap(bbox, out_size, tiles_dir, zoom=None):
    """返回 (画布 ndarray, z, 瓦片原点像素, 裁剪框)。"""
    s, w, n, e = bbox
    z = zoom or pick_zoom(bbox)
    x0, y0 = lonlat_to_px(n, w, z)
    x1, y1 = lonlat_to_px(s, e, z)
    tx0, ty0 = int(x0 // 256), int(y0 // 256)
    tx1, ty1 = int(x1 // 256), int(y1 // 256)
    W = (tx1 - tx0 + 1) * 256
    H = (ty1 - ty0 + 1) * 256
    canvas = Image.new("RGB", (W, H), (18, 22, 28))
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            img = _tile(z, tx, ty, tiles_dir)
            if img is not None:
                canvas.paste(img, ((tx - tx0) * 256, (ty - ty0) * 256))

    cx0, cy0 = x0 - tx0 * 256, y0 - ty0 * 256
    cx1, cy1 = x1 - tx0 * 256, y1 - ty0 * 256
    tw, th = out_size
    bw, bh = cx1 - cx0, cy1 - cy0
    if bw / max(bh, 1) < tw / th:
        need = bh * tw / th
        pad = (need - bw) / 2
        cx0, cx1 = cx0 - pad, cx1 + pad
    else:
        need = bw * th / tw
        pad = (need - bh) / 2
        cy0, cy1 = cy0 - pad, cy1 + pad

    arr = np.asarray(canvas).astype(np.float32) / 255.0
    gray = arr @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    graded = np.stack([
        np.clip(gray * 0.26 + 0.020, 0, 1),
        np.clip(gray * 0.30 + 0.026, 0, 1),
        np.clip(gray * 0.40 + 0.038, 0, 1),
    ], axis=-1) ** 1.10
    graded = np.clip(graded * 0.90 + arr * 0.10, 0, 1)

    # 暗角：让视线聚焦到线网中心
    h, w = graded.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.hypot((xx - w / 2) / (w / 2), (yy - h / 2) / (h / 2)) / 1.4142
    vig = (1.0 - 0.50 * d ** 2.2)[..., None]
    graded = np.clip(graded * vig, 0, 1)
    return (graded * 255).astype(np.uint8), z, (tx0, ty0), (cx0, cy0, cx1, cy1)