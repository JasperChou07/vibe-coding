"""OSM / Overpass 抓取（带本地缓存）。"""
import hashlib
import json
import os
import time
import urllib.parse
import urllib.request

ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

UA = "metro-web-research/1.0 (data-visualization study)"


def build_query(bbox):
    s, w, n, e = bbox
    return (
        "[out:json][timeout:240];\n"
        "(\n"
        f'  way["railway"~"^(subway|light_rail)$"]({s},{w},{n},{e});\n'
        f'  node["railway"="station"]["station"="subway"]({s},{w},{n},{e});\n'
        ");\n"
        "out geom;"
    )


def _download(query, retries=2):
    last_err = None
    for _ in range(retries):
        for ep in ENDPOINTS:
            try:
                body = urllib.parse.urlencode({"data": query}).encode("utf-8")
                req = urllib.request.Request(ep, data=body, headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=300) as r:
                    return json.loads(r.read().decode("utf-8"))
            except Exception as exc:  # noqa: BLE001
                last_err = exc
                time.sleep(4)
    raise RuntimeError(f"Overpass failed: {last_err}")


def load_city(city, cache_dir):
    """优先读缓存；没有则抓取并落盘。缓存键包含 bbox，改范围会自动重抓。"""
    os.makedirs(cache_dir, exist_ok=True)
    tag = hashlib.md5(json.dumps(city["bbox"]).encode()).hexdigest()[:8]
    path = os.path.join(cache_dir, f"{city['id']}_{tag}.json")
    if os.path.exists(path) and os.path.getsize(path) > 1024:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    data = _download(build_query(city["bbox"]))
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    return data