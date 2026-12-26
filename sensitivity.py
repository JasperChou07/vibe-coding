"""敏感性测试：换乘半径 / 权重 / 口径 / 归一化 / 算法细节 + 蒙特卡洛数据扰动。

用法：python sensitivity.py
输出：output/sensitivity.csv、output/sensitivity_summary.json、output/sensitivity.png
"""
import json
import os
import random
import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

from metro_web.cities import BY_ID
from metro_web.graph import build_graph
from metro_web.metrics import compute

plt.rcParams["font.sans-serif"] = ["Microsoft YaHei", "SimHei", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "output")
RAW = os.path.join(OUT, "raw")
TAGS = {"both": ("subway", "light_rail"), "subway": ("subway",)}
DIMS = ["R", "L", "M", "C_score", "S"]
WEIGHTS = {
    "base": {"R": 0.30, "L": 0.25, "M": 0.20, "C_score": 0.15, "S": 0.10},
    "equal": {"R": 0.20, "L": 0.20, "M": 0.20, "C_score": 0.20, "S": 0.20},
    "shape": {"R": 0.40, "L": 0.30, "M": 0.20, "C_score": 0.05, "S": 0.05},
    "nosym": {"R": 0.35, "L": 0.30, "M": 0.22, "C_score": 0.13, "S": 0.0},
}


def load_elements():
    with open(os.path.join(OUT, "scores.json"), encoding="utf-8") as f:
        rows = json.load(f)
    rows.sort(key=lambda r: r["rank"])
    ids = [r["id"] for r in rows]
    els = {}
    for cid in ids:
        fn = sorted(p for p in os.listdir(RAW) if p.startswith(cid + "_"))[-1]
        with open(os.path.join(RAW, fn), encoding="utf-8") as f:
            els[cid] = json.load(f)["elements"]
    return ids, rows, els


def normalize(scores, mode):
    """scores: {cid: {dim: raw}} -> {cid: {dim100: v}}"""
    out = {cid: {} for cid in scores}
    for d in DIMS:
        vals = np.array([scores[c][d] for c in scores], dtype=float)
        if mode == "minmax":
            lo, hi = vals.min(), vals.max()
            for c in scores:
                out[c][d + "100"] = 50.0 if hi - lo < 1e-9 else (scores[c][d] - lo) / (hi - lo) * 100
        elif mode == "z":
            mu, sd = vals.mean(), vals.std() or 1.0
            for c in scores:
                out[c][d + "100"] = float(np.clip(50 + 15 * (scores[c][d] - mu) / sd, 0, 100))
        else:  # rank
            keys = list(scores.keys())
            order = np.argsort([scores[c][d] for c in keys])
            for pos, idx in enumerate(order):
                out[keys[idx]][d + "100"] = pos / max(len(keys) - 1, 1) * 100
    return out


def score_all(scores, mode, wkey):
    norm = normalize(scores, mode)
    w = WEIGHTS[wkey]
    wi = {c: sum(norm[c][d + "100"] * w[d] for d in DIMS) for c in scores}
    order = sorted(wi, key=lambda c: -wi[c])
    rank = {c: i + 1 for i, c in enumerate(order)}
    return wi, rank, norm


def kendall(a, b, ids):
    conc = disc = 0
    for i in range(len(ids)):
        for j in range(i + 1, len(ids)):
            x1, x2 = a[ids[i]] - a[ids[j]], b[ids[i]] - b[ids[j]]
            if x1 * x2 > 0:
                conc += 1
            elif x1 * x2 < 0:
                disc += 1
    return (conc - disc) / (conc + disc) if conc + disc else 1.0


def main():
    ids, rows, els = load_elements()
    gcache, rcache = {}, {}

    def graph_for(cid, radius, tagkey):
        key = (cid, radius, tagkey)
        if key not in gcache:
            gcache[key] = build_graph(els[cid], hub_radius=radius, rail_types=TAGS[tagkey])[:2]
        return gcache[key]

    def res_for(cid, radius, tagkey, area, core, mu):
        key = (cid, radius, tagkey, area, core, mu)
        if key not in rcache:
            G, st = graph_for(cid, radius, tagkey)
            rcache[key] = compute(G, st, area_min=area, core_mode=core, mu_mode=mu)
        return rcache[key]

    def make_exp(name, radius=250, tags="both", weights="base", norm="minmax",
                 area=300, core="degree", mu="station"):
        return dict(name=name, radius=radius, tags=tags, weights=weights, norm=norm,
                    area=area, core=core, mu=mu)

    exps = [
        make_exp("baseline"),
        make_exp("radius150", radius=150),
        make_exp("radius350", radius=350),
        make_exp("weights_equal", weights="equal"),
        make_exp("weights_shape", weights="shape"),
        make_exp("weights_nosym", weights="nosym"),
        make_exp("subway_only", tags="subway"),
        make_exp("norm_z", norm="z"),
        make_exp("norm_rank", norm="rank"),
        make_exp("core_betw", core="betweenness"),
        make_exp("core_geom", core="geom"),
        make_exp("area100", area=100),
        make_exp("area1000", area=1000),
        make_exp("mu_per_km", mu="km"),
        make_exp("extreme_A", radius=350, weights="equal"),
        make_exp("extreme_B", radius=150, tags="subway", weights="shape"),
        make_exp("extreme_C", weights="nosym", norm="rank", core="geom"),
    ]

    # 蒙特卡洛：删除 5% 站点 + 坐标抖动 ±30m
    rng = random.Random(20261130)
    base_G, base_st = graph_for(ids[0], 250, "both")
    mc_stations = {}
    for cid in ids:
        G, st = graph_for(cid, 250, "both")
        mc_stations[cid] = st

    records = []
    results = {}

    def run(exp, mc_stations_override=None, tag=""):
        scores = {}
        G_map, st_map, res_map = {}, {}, {}
        for cid in ids:
            if mc_stations_override is not None:
                G, st, _ = build_graph(els[cid], hub_radius=exp["radius"],
                                       rail_types=TAGS[exp["tags"]],
                                       stations_override=mc_stations_override[cid])
                res = compute(G, st, area_min=exp["area"], core_mode=exp["core"], mu_mode=exp["mu"])
            else:
                G, st = graph_for(cid, exp["radius"], exp["tags"])
                res = res_for(cid, exp["radius"], exp["tags"], exp["area"], exp["core"], exp["mu"])
            scores[cid] = {d: res[d] for d in DIMS}
            G_map[cid], st_map[cid], res_map[cid] = G, st, res
        wi, rank, norm = score_all(scores, exp["norm"], exp["weights"])
        name = exp["name"] + tag
        for cid in ids:
            records.append(dict(exp=name, city=cid, wi=round(wi[cid], 2), rank=rank[cid],
                                **{d + "100": round(norm[cid][d + "100"], 2) for d in DIMS}))
        results[name] = dict(wi=wi, rank=rank, scores=scores,
                             res={c: {k: v for k, v in res_map[c].items() if k != "ring_segments"}
                                  for c in ids})
        champ = min(rank, key=rank.get)
        detail = "  ".join(BY_ID[c]["cn"] + str(rank[c]) for c in ids)
        print(f"  {name:<16} 冠军={BY_ID[champ]['cn']:<4} {detail}", flush=True)

    print(f"运行 {len(exps)} 组单因素/极端组合...", flush=True)
    for e in exps:
        run(e)

    print("运行 30 次蒙特卡洛扰动...", flush=True)
    for it in range(30):
        pert = {}
        for cid in ids:
            keep = [s for s in mc_stations[cid] if rng.random() > 0.05]
            pert[cid] = [(la + rng.uniform(-0.00027, 0.00027),
                          lo + rng.uniform(-0.00027, 0.00027)) for la, lo in keep]
        run(make_exp("mc", radius=250), mc_stations_override=pert, tag=f"_{it + 1:02d}")

    # ---- 汇总 ----
    base = results["baseline"]
    champs = {}
    top3_hits = []
    taus = []
    for name, r in results.items():
        if name.startswith("mc_"):
            pass
        ch = min(r["rank"], key=r["rank"].get)
        champs[ch] = champs.get(ch, 0) + 1
        top3 = {c for c in ids if r["rank"][c] <= 3}
        base3 = {c for c in ids if base["rank"][c] <= 3}
        top3_hits.append(len(top3 & base3) / len(top3 | base3))
        taus.append(kendall(base["wi"], r["wi"], ids))

    total = len(results)
    top1 = max(champs, key=champs.get)
    winner_rate = champs[top1] / total
    jacc = float(np.mean(top3_hits))
    tau_mean = float(np.mean(taus))

    city_summary = {}
    for cid in ids:
        wis = [results[n]["wi"][cid] for n in results]
        ranks = [results[n]["rank"][cid] for n in results]
        city_summary[cid] = dict(
            cn=BY_ID[cid]["cn"], wi_base=round(base["wi"][cid], 2),
            rank_base=base["rank"][cid],
            wi_min=round(min(wis), 2), wi_max=round(max(wis), 2),
            rank_min=min(ranks), rank_max=max(ranks),
            first=sum(1 for r in ranks if r == 1),
        )

    summary = dict(
        n_experiments=total,
        champion=dict(cn=BY_ID[top1]["cn"], id=top1, count=champs[top1], rate=round(winner_rate, 3)),
        champion_counts={BY_ID[k]["cn"]: v for k, v in champs.items()},
        top3_jaccard=round(jacc, 3),
        kendall_tau=round(tau_mean, 3),
        cities=city_summary,
    )
    with open(os.path.join(OUT, "sensitivity_summary.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)

    keys = ["exp", "city", "wi", "rank", "R100", "L100", "M100", "C_score100", "S100"]
    with open(os.path.join(OUT, "sensitivity.csv"), "w", encoding="utf-8-sig") as f:
        f.write(",".join(keys) + "\n")
        for rec in records:
            f.write(",".join(str(rec.get(k, "")) for k in keys) + "\n")

    # ---- 排名区间图 ----
    order = sorted(ids, key=lambda c: -base["wi"][c])
    fig, ax = plt.subplots(figsize=(10.8, 9.0), dpi=100)
    fig.patch.set_facecolor("#0B0E14")
    ax.set_facecolor("#0B0E14")
    for i, cid in enumerate(order):
        s = city_summary[cid]
        y = len(order) - i - 1
        ax.plot([s["wi_min"], s["wi_max"]], [y, y], color="#4CC9F0", lw=10, alpha=0.28,
                solid_capstyle="round")
        ax.scatter([s["wi_base"]], [y], color="#FFD166", s=170, zorder=4,
                   edgecolors="#0B0E14", linewidths=1.5)
        ax.text(s["wi_min"] - 1.2, y, f"{s['wi_min']:.1f}", ha="right", va="center",
                color="#7A8494", fontsize=11)
        ax.text(s["wi_max"] + 1.2, y, f"{s['wi_max']:.1f}", ha="left", va="center",
                color="#7A8494", fontsize=11)
        ax.text(-6, y, f"{s['cn']}", ha="right", va="center", color="#E8E6E3", fontsize=15)
        ax.text(104, y, f"第1 {s['first']}/{total} 次", ha="left", va="center",
                color="#FFD166" if s["first"] == total else "#6B7280", fontsize=11)
    ax.set_xlim(0, 100)
    ax.set_ylim(-0.8, len(order) - 0.2)
    ax.set_yticks([])
    ax.set_xticks([0, 20, 40, 60, 80, 100])
    ax.tick_params(colors="#6B7280", labelsize=11)
    for sp in ax.spines.values():
        sp.set_visible(False)
    ax.grid(axis="x", color="#1B2130", lw=0.8)
    fig.text(0.055, 0.955, "47 种口径下的蛛网指数区间", fontsize=24, color="#E8E6E3",
             fontweight="bold")
    fig.text(0.055, 0.918, f"金色 = 主方案 · 冠军 {summary['champion']['cn']} "
             f"{summary['champion']['count']}/{total} 次 · 前三重合 {jacc:.0%} · Kendall τ {tau_mean:.2f}",
             fontsize=12, color="#7A8494")
    fig.subplots_adjust(left=0.20, right=0.86, top=0.88, bottom=0.08)
    fig.savefig(os.path.join(OUT, "sensitivity.png"), facecolor="#0B0E14")
    plt.close(fig)

    print("\n=== 汇总 ===")
    print(f"试验数 {total}，冠军 {summary['champion']['cn']} {summary['champion']['count']}/{total}")
    print(f"Top3 平均 Jaccard {jacc:.3f}，Kendall τ {tau_mean:.3f}")
    for cid in order:
        s = city_summary[cid]
        print(f"  {s['cn']:<5} WI {s['wi_min']:5.1f}-{s['wi_max']:5.1f} "
              f"(主 {s['wi_base']:5.1f}) 名次 {s['rank_min']}-{s['rank_max']} 第一 {s['first']} 次")
    print(f"已保存 {OUT}\\sensitivity.csv / sensitivity_summary.json / sensitivity.png")


if __name__ == "__main__":
    main()