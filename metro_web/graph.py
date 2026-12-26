"""把 OSM way 几何拼成拓扑图，并在换乘站把不同线路连起来。"""
import math

import networkx as nx

EARTH_R = 6371008.8
SKIP_SERVICE = {"yard", "siding", "spur", "crossover", "depot"}
ROUND = 6          # 约 0.1m，用来合并 OSM 中共享的节点
HUB_RADIUS = 250   # 换乘站连接半径（米）


def haversine(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_R * math.asin(math.sqrt(a))


def _connect_stations(G, stations, radius=HUB_RADIUS):
    """OSM 里不同线路的轨道互不相连，靠车站节点把它们接成一张网。

    每个车站只连到「每个独立线路组件」最近的一个轨道节点，
    否则一个站会把半径内几十个轨道点全接上，凭空造出大量假回路。
    """
    comp_of = {}
    for i, comp in enumerate(nx.connected_components(G)):
        for n in comp:
            comp_of[n] = i

    nodes = [n for n in G.nodes if G.degree(n) >= 2]
    if not nodes:
        return 0
    cell = radius / 111320.0
    grid = {}
    for n in nodes:
        grid.setdefault((int(n[0] / cell), int(n[1] / cell)), []).append(n)

    added = 0
    for st in stations:
        G.add_node(st)
        cx, cy = int(st[0] / cell), int(st[1] / cell)
        best = {}
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for nb in grid.get((cx + dx, cy + dy), ()):
                    d = haversine(st[0], st[1], nb[0], nb[1])
                    if not (0 < d <= radius):
                        continue
                    c = comp_of[nb]
                    if c not in best or d < best[c][0]:
                        best[c] = (d, nb)
        for d, nb in best.values():
            if not G.has_edge(st, nb):
                G.add_edge(st, nb, length=d, kind="transfer")
                added += 1
    return added


def build_graph(elements, hub_radius=HUB_RADIUS, rail_types=("subway", "light_rail"),
                stations_override=None):
    G = nx.Graph()
    stations = []
    way_count = 0
    allowed = set(rail_types)

    for el in elements:
        etype = el.get("type")
        if etype == "node":
            if stations_override is not None:
                continue
            tags = el.get("tags") or {}
            if tags.get("railway") == "station":
                stations.append((round(el["lat"], ROUND), round(el["lon"], ROUND)))
            continue
        if etype != "way":
            continue
        tags = el.get("tags") or {}
        if tags.get("railway") not in allowed:
            continue
        if tags.get("service") in SKIP_SERVICE:
            continue
        geom = el.get("geometry") or []
        if len(geom) < 2:
            continue
        way_count += 1
        prev = None
        for p in geom:
            key = (round(p["lat"], ROUND), round(p["lon"], ROUND))
            if prev is None:
                prev = key
                continue
            if key == prev:
                continue
            length = haversine(prev[0], prev[1], key[0], key[1])
            if length > 0 and not G.has_edge(prev, key):
                G.add_edge(prev, key, length=length, kind="track")
            prev = key

    G.remove_nodes_from([n for n in G if G.degree(n) == 0])
    if stations_override is not None:
        stations = list(stations_override)
    stations = sorted(set(stations))

    if not stations:
        stations = [n for n in G.nodes if G.degree(n) >= 2]

    transfers = _connect_stations(G, stations, hub_radius)
    return G, stations, {"ways": way_count, "transfers": transfers}