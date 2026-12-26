"""跑数据主入口：抓取 → 拓扑 → 指标 → 归一化 → 出图。"""
import argparse
import json
import os
import sys

sys.stdout.reconfigure(encoding="utf-8")

from metro_web.basemap import build_basemap  # noqa: E402
from metro_web.cities import BY_ID, CITIES, PILOT  # noqa: E402
from metro_web.graph import build_graph  # noqa: E402
from metro_web.metrics import compute  # noqa: E402
from metro_web.osm import load_city  # noqa: E402
from metro_web.render import render_card, render_ranking  # noqa: E402

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "output")
DIMS = ["R", "L", "M", "C_score", "S"]
WEIGHTS = {"R": 0.30, "L": 0.25, "M": 0.20, "C_score": 0.15, "S": 0.10}


def normalize(rows):
    for d in DIMS:
        vals = [r["res"][d] for r in rows]
        lo, hi = min(vals), max(vals)
        for r in rows:
            v = r["res"][d]
            n = 50.0 if hi - lo < 1e-9 else (v - lo) / (hi - lo) * 100.0
            r["res"][d + "100"] = round(n, 2)
    for r in rows:
        r["WI"] = round(sum(r["res"][d + "100"] * WEIGHTS[d] for d in DIMS), 2)
    rows.sort(key=lambda r: -r["WI"])
    for i, r in enumerate(rows, 1):
        r["rank"] = i
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cities", default=",".join(PILOT))
    ap.add_argument("--no-render", action="store_true")
    ap.add_argument("--zoom", type=int, default=None)
    args = ap.parse_args()

    ids = [c.strip() for c in args.cities.split(",") if c.strip()]
    cities = [BY_ID[i] for i in ids]
    os.makedirs(os.path.join(OUT, "raw"), exist_ok=True)
    os.makedirs(os.path.join(OUT, "cards"), exist_ok=True)
    tiles_dir = os.path.join(OUT, "tiles")

    rows = []
    for i, city in enumerate(cities, 1):
        try:
            data = load_city(city, os.path.join(OUT, "raw"))
            G, stations, info = build_graph(data.get("elements", []))
            if G.number_of_nodes() < 30:
                print(f"[{i}/{len(cities)}] {city['cn']}: 数据过少，跳过")
                continue
            res = compute(G, stations)
            rows.append({"city": city, "G": G, "stations": stations, "res": res})
            print(f"[{i}/{len(cities)}] {city['cn']:<6} V={res['V']:5d} E={res['E']:5d} "
                  f"F={res['F']:4d} mu={res['mu']:4d} 臂={res['arms']:2d} "
                  f"R={res['R']:.3f} L={res['L']:.3f} M={res['M']:.3f} "
                  f"C={res['C_score']:.3f} S={res['S']:.3f}")
        except Exception as exc:  # noqa: BLE001
            print(f"[{i}/{len(cities)}] {city['cn']}: 失败 {exc}")

    if not rows:
        print("没有任何城市成功，退出")
        return

    rows = normalize(rows)
    print("\n=== 蛛网指数排名 ===")
    for r in rows:
        print(f"  {r['rank']:2d}. {r['city']['cn']:<6} {r['WI']:6.2f}")

    payload = []
    for r in rows:
        res = r["res"]
        item = {"id": r["city"]["id"], "cn": r["city"]["cn"], "en": r["city"]["en"],
                "rank": r["rank"], "WI": r["WI"], **{k: v for k, v in res.items() if k != "ring_segments"}}
        payload.append(item)
    with open(os.path.join(OUT, "scores.json"), "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    keys = ["rank", "id", "cn", "WI", "R", "L", "M", "C_score", "S",
            "R100", "L100", "M100", "C_score100", "S100",
            "V", "E", "C", "mu", "F", "stations", "arms", "entropy", "ring_share", "med_detour"]
    with open(os.path.join(OUT, "scores.csv"), "w", encoding="utf-8-sig") as f:
        f.write(",".join(keys) + "\n")
        for p in payload:
            f.write(",".join(str(p.get(k, "")) for k in keys) + "\n")
    print(f"\n已保存 {OUT}\\scores.csv / scores.json")

    if not args.no_render:
        total = len(rows)
        for r in rows:
            path = os.path.join(OUT, "cards", f"{r['rank']:02d}_{r['city']['id']}.png")
            try:
                render_card(r["city"], r["G"], r["res"], r["stations"],
                            r["WI"], r["rank"], total, path, tiles_dir, args.zoom)
                print(f"  出图 {os.path.basename(path)}")
            except Exception as exc:  # noqa: BLE001
                print(f"  出图失败 {r['city']['cn']}: {exc}")
        render_ranking(rows, os.path.join(OUT, "ranking.png"))
        print(f"已保存 {OUT}\\ranking.png")


if __name__ == "__main__":
    main()