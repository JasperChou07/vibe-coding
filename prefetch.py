import os
import sys

sys.stdout.reconfigure(encoding="utf-8")

from metro_web.cities import BY_ID
from metro_web.osm import load_city

for cid in sys.argv[1:]:
    try:
        data = load_city(BY_ID[cid], os.path.join("output", "raw"))
        print(f"{cid}: {len(data.get('elements', []))} elements", flush=True)
    except Exception as exc:  # noqa: BLE001
        print(f"{cid}: fail {exc}", flush=True)