"""蛛网指数 WI：放射度 R / 环度 L / 网眼密度 M / 连通冗余 C / 向心对称 S。"""
import math
import random

import networkx as nx
import numpy as np
from shapely.geometry import LineString, MultiPoint
from shapely.ops import polygonize, unary_union

EARTH_R = 6371008.8


def _project(lat, lon, lat0, lon0):
    x = np.radians(lon - lon0) * EARTH_R * math.cos(math.radians(lat0))
    y = np.radians(lat - lat0) * EARTH_R
    return x, y


def _clip01(v):
    return float(min(1.0, max(0.0, v)))


def _core(nodes, deg, mode="degree", G=None):
    if mode == "geom":
        lat0 = float(np.mean([n[0] for n in nodes]))
        lon0 = float(np.mean([n[1] for n in nodes]))
        return lat0, lon0
    if mode == "betweenness" and G is not None and G.number_of_nodes() > 10:
        try:
            k = min(100, G.number_of_nodes())
            btw = nx.betweenness_centrality(G, k=k, seed=42)
            n = max(btw, key=btw.get)
            return float(n[0]), float(n[1])
        except Exception:  # noqa: BLE001
            pass
    vals = np.array([deg.get(n, 0) for n in nodes], dtype=float)
    thr = np.percentile(vals, 90) if len(vals) >= 10 else vals.max()
    core = [n for n in nodes if deg.get(n, 0) >= max(thr, 3)]
    if not core:
        core = nodes
    lat0 = float(np.mean([n[0] for n in core]))
    lon0 = float(np.mean([n[1] for n in core]))
    return lat0, lon0


def _angular_profile(th, bins=36):
    hist, _ = np.histogram(th, bins=bins, range=(-math.pi, math.pi))
    hist = hist.astype(float)
    ker = np.array([1.0, 2.0, 3.0, 2.0, 1.0])
    ker /= ker.sum()
    ext = np.r_[hist[-2:], hist, hist[:2]]
    smooth = np.convolve(ext, ker, mode="same")[2:-2]
    return hist, smooth


def _count_arms(smooth):
    thr = smooth.mean() * 0.85
    n = len(smooth)
    peaks = sum(
        1 for i in range(n)
        if smooth[i] >= thr and smooth[i] >= smooth[i - 1] and smooth[i] > smooth[(i + 1) % n]
    )
    return max(peaks, 1)


def compute(G, stations, seed=42, area_min=300, core_mode="degree", mu_mode="station"):
    rng = random.Random(seed)
    nodes = list(G.nodes)
    idx = {n: i for i, n in enumerate(nodes)}
    V = G.number_of_nodes()
    E = G.number_of_edges()
    C = nx.number_connected_components(G)
    deg = dict(G.degree())

    track = [(u, v, d) for u, v, d in G.edges(data=True) if d.get("kind") != "transfer"]
    E_track = max(len(track), 1)

    lat0, lon0 = _core(nodes, deg, core_mode, G)
    lat = np.array([n[0] for n in nodes])
    lon = np.array([n[1] for n in nodes])
    X, Y = _project(lat, lon, lat0, lon0)
    pos = {n: (float(X[i]), float(Y[i])) for i, n in enumerate(nodes)}
    Rr = np.hypot(X, Y)
    Rmax = float(Rr.max()) if len(Rr) else 1.0
    TH = np.arctan2(Y, X)

    n_st = max(len(stations), 1)
    mu = max(E - V + C, 0)
    kbar = 2.0 * E / max(V, 1)

    # ---------- R 放射度 ----------
    ring_sel = (Rr > 0.30 * Rmax) & (Rr < 0.90 * Rmax)
    if ring_sel.sum() >= 36:
        th_sel = TH[ring_sel]
        hist, smooth = _angular_profile(th_sel)
        arms = _count_arms(smooth)
        p = hist / max(hist.sum(), 1)
        nz = p[p > 0]
        entropy = float(-(nz * np.log(nz)).sum() / math.log(len(hist)))
    else:
        arms, entropy = 1, 0.0

    alig = []
    for u, v, d in track:
        (x1, y1), (x2, y2) = pos[u], pos[v]
        dx, dy = x2 - x1, y2 - y1
        L = math.hypot(dx, dy)
        if L < 1e-6:
            continue
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        mr = math.hypot(mx, my)
        if mr < 1e-6:
            continue
        alig.append(abs((dx / L) * (mx / mr) + (dy / L) * (my / mr)))
    mean_a = float(np.mean(alig)) if alig else 0.0
    align_norm = _clip01((mean_a - 0.637) / 0.363)
    arms_norm = _clip01(arms / 14.0)
    R = 0.80 * align_norm + 0.20 * _clip01(entropy)

    # ---------- L 环度 ----------
    mu_per_st = mu / n_st
    track_km = sum(d.get("length", 0.0) for _, _, d in track) / 1000.0
    if mu_mode == "km" and track_km > 0:
        x = mu / track_km
        mu_norm = x / (x + 0.30)
    else:
        mu_norm = mu_per_st / (mu_per_st + 4.0)

    band_total = 0.0
    band_tang = 0.0
    tang_r = []
    for u, v, d in track:
        ru, rv = float(Rr[idx[u]]), float(Rr[idx[v]])
        mr = (ru + rv) / 2
        if not (0.15 * Rmax < mr < 0.90 * Rmax):
            continue
        L = d.get("length", 0.0) or 1e-6
        band_total += L
        if abs(ru - rv) / L < 0.45:
            band_tang += L
            tang_r.extend([ru, rv])
    ring_share = band_tang / band_total if band_total > 0 else 0.0
    ring_cv = float(np.std(tang_r) / np.mean(tang_r)) if len(tang_r) > 2 and np.mean(tang_r) > 0 else 1.0
    ring_circ = 1.0 / (1.0 + 2.0 * ring_cv)
    ring_norm = ring_share / (ring_share + 0.30)
    L = 0.35 * mu_norm + 0.65 * (ring_norm * ring_circ)

    # ---------- M 网眼密度 ----------
    lines = [LineString([pos[u], pos[v]]) for u, v in G.edges]
    try:
        merged = unary_union(lines)
        faces = [poly for poly in polygonize(merged) if poly.area > area_min]
    except Exception:  # noqa: BLE001
        faces = []
    F = len(faces)
    areas = np.array([f.area for f in faces]) if faces else np.array([1.0])
    cv_area = float(np.std(areas) / np.mean(areas)) if np.mean(areas) > 0 else 1.0
    evenness = 1.0 / (1.0 + cv_area)
    eye_per_100 = F / n_st * 100.0
    f_norm = eye_per_100 / (eye_per_100 + 250.0)
    k_norm = _clip01((kbar - 2.0) / 1.5)
    M = 0.55 * f_norm + 0.30 * evenness + 0.15 * k_norm

    # ---------- C 连通冗余 ----------
    bridge_track = sum(1 for u, v in nx.bridges(G) if G[u][v].get("kind") != "transfer")
    nonbridge = 1.0 - bridge_track / E_track

    comp = max(nx.connected_components(G), key=len)
    comp_nodes = list(comp)
    sources = rng.sample(comp_nodes, min(80, len(comp_nodes)))
    ratios, inv_d = [], []
    for s in sources:
        dists = nx.single_source_dijkstra_path_length(G, s, weight="length")
        cand = [t for t in comp_nodes if t != s]
        if not cand:
            continue
        for t in rng.sample(cand, min(40, len(cand))):
            dn = dists.get(t)
            if not dn:
                continue
            de = math.hypot(pos[t][0] - pos[s][0], pos[t][1] - pos[s][1])
            if de < 200:
                continue
            ratios.append(dn / de)
            inv_d.append(1.0 / dn)
    med_ratio = float(np.median(ratios)) if ratios else 3.0
    detour_norm = _clip01((1.45 - med_ratio) / 0.45)
    g_eff = float(np.mean(inv_d)) if inv_d else 0.0
    eff_norm = g_eff / (g_eff + 2.5e-4)

    Cc = 0.45 * _clip01(nonbridge) + 0.35 * detour_norm + 0.20 * eff_norm

    # ---------- S 向心对称 ----------
    track_nodes = {n for u, v, _ in track for n in (u, v)}
    hull = MultiPoint([pos[n] for n in track_nodes]).convex_hull
    hull_circ = _clip01(4 * math.pi * hull.area / (hull.length ** 2)) if hull.length > 0 and hull.area > 0 else 0.0
    med_r = float(np.median(Rr)) / max(Rmax, 1e-6)
    compact = _clip01(1.0 - med_r / 0.65)
    S = 0.45 * hull_circ + 0.25 * ring_circ + 0.30 * compact

    return {
        "V": V, "E": E, "C": C, "mu": mu, "F": F,
        "stations": len(stations), "kbar": round(kbar, 3),
        "arms": arms, "entropy": round(entropy, 4), "align": round(mean_a, 4),
        "eye_per_100": round(eye_per_100, 2), "mu_per_st": round(mu_per_st, 3),
        "ring_share": round(ring_share, 4), "ring_cv": round(ring_cv, 4),
        "med_detour": round(med_ratio, 3),
        "R": round(R, 4), "L": round(L, 4), "M": round(M, 4),
        "C_score": round(Cc, 4), "S": round(S, 4),
        "core": (round(lat0, 6), round(lon0, 6)),
        "ring_segments": _ring_segments(track, pos, Rr, idx, Rmax),
    }


def _ring_segments(track, pos, Rr, idx, Rmax):
    out = []
    for u, v, d in track:
        ru, rv = float(Rr[idx[u]]), float(Rr[idx[v]])
        mr = (ru + rv) / 2
        if not (0.15 * Rmax < mr < 0.90 * Rmax):
            continue
        L = d.get("length", 0.0) or 1e-6
        if L > 60 and abs(ru - rv) / L < 0.40:
            out.append((u, v))
    return out