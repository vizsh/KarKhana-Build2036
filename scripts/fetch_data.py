"""
Offline data preparation for the Karkhana AI demo.

Fetches small, openly available datasets and writes compact JSON into public/data:
  - CWRU Bearing Data Center: one healthy and one outer-race fault recording (12 kHz, drive end)
  - OpenStreetMap buildings (Overpass API) for the demo industrial area (fallback cache)
  - PVGIS 5.3 PVcalc result for the demo location (fallback cache)

Run:  python -I scripts/fetch_data.py   (from the karkhana folder)
Raw downloads go to scripts/.raw/ (gitignored). Outputs are deterministic.
"""
import json
import os
import sys
import urllib.parse
import urllib.request

import numpy as np
from scipy.io import loadmat

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "scripts", ".raw")
OUT = os.path.join(ROOT, "public", "data")
os.makedirs(RAW, exist_ok=True)
os.makedirs(OUT, exist_ok=True)

UA = {"User-Agent": "karkhana-ai-demo/0.1 (hackathon prototype)"}


def get(url, dest=None, data=None):
    req = urllib.request.Request(url, headers=UA, data=data)
    with urllib.request.urlopen(req, timeout=90) as r:
        body = r.read()
    if dest:
        with open(dest, "wb") as f:
            f.write(body)
    return body


# ---------- CWRU ----------
CWRU = {
    # file id -> (label, condition)
    "97": ("cwru-normal-0hp", "Normal baseline, 0 hp load, ~1797 rpm"),
    "130": ("cwru-or007-0hp", "Outer race fault 0.007 in at 6 o'clock, drive end, 0 hp, ~1797 rpm"),
}


def cwru():
    out = []
    for fid, (name, cond) in CWRU.items():
        dest = os.path.join(RAW, f"{fid}.mat")
        if not os.path.exists(dest):
            print("downloading CWRU", fid)
            get(f"https://engineering.case.edu/sites/default/files/{fid}.mat", dest)
        m = loadmat(dest)
        key = next(k for k in m if k.endswith("_DE_time"))
        rpm_key = next((k for k in m if k.endswith("RPM")), None)
        x = np.asarray(m[key]).ravel()
        seg = x[:16384].astype(float)  # ~1.37 s at 12 kHz
        rec = {
            "id": name,
            "source": "Case Western Reserve University Bearing Data Center",
            "url": f"https://engineering.case.edu/sites/default/files/{fid}.mat",
            "condition": cond,
            "sensor": "Drive-end accelerometer",
            "unit": "g",
            "fs": 12000,
            "rpm": float(np.asarray(m[rpm_key]).ravel()[0]) if rpm_key else 1797.0,
            "bearing": {"model": "SKF 6205-2RS JEM", "n": 9, "d_in": 0.3126, "D_in": 1.537, "contact_deg": 0},
            "samples": [round(float(v), 5) for v in seg],
        }
        with open(os.path.join(OUT, f"{name}.json"), "w") as f:
            json.dump(rec, f, separators=(",", ":"))
        out.append(name)
        print("wrote", name, len(seg))
    return out


# ---------- Location: demo industrial area ----------
# Sanwer Road industrial area, Indore (approximate centre; verified via Nominatim below)
LAT, LON = 22.7660, 75.8470


def geocode():
    q = urllib.parse.urlencode({"q": "Sanwer Road Industrial Area, Indore", "format": "json", "limit": 1})
    try:
        body = get(f"https://nominatim.openstreetmap.org/search?{q}")
        res = json.loads(body)
        if res:
            print("nominatim:", res[0]["display_name"], res[0]["lat"], res[0]["lon"])
            return float(res[0]["lat"]), float(res[0]["lon"])
    except Exception as e:  # noqa: BLE001
        print("geocode failed:", e)
    return LAT, LON


def overpass(lat, lon):
    d = 0.0045  # ~500 m
    bbox = f"{lat - d},{lon - d},{lat + d},{lon + d}"
    query = f'[out:json][timeout:60];(way["building"]({bbox}););out geom;'
    body = get("https://overpass-api.de/api/interpreter", data=urllib.parse.urlencode({"data": query}).encode())
    data = json.loads(body)
    feats = []
    for el in data.get("elements", []):
        if el.get("type") != "way" or "geometry" not in el:
            continue
        ring = [[round(p["lon"], 7), round(p["lat"], 7)] for p in el["geometry"]]
        if len(ring) < 4:
            continue
        if ring[0] != ring[-1]:
            ring.append(ring[0])
        tags = el.get("tags", {})
        h = tags.get("height")
        lv = tags.get("building:levels")
        feats.append({
            "type": "Feature",
            "id": el["id"],
            "properties": {
                "osm_id": el["id"],
                "building": tags.get("building", "yes"),
                "name": tags.get("name"),
                "height": float(h) if h and h.replace(".", "", 1).isdigit() else None,
                "levels": float(lv) if lv and lv.replace(".", "", 1).isdigit() else None,
            },
            "geometry": {"type": "Polygon", "coordinates": [ring]},
        })
    fc = {
        "type": "FeatureCollection",
        "attribution": "© OpenStreetMap contributors, ODbL",
        "center": [lon, lat],
        "features": feats,
    }
    with open(os.path.join(OUT, "osm-buildings-demo.json"), "w") as f:
        json.dump(fc, f, separators=(",", ":"))
    print("wrote", len(feats), "buildings")


def pvgis(lat, lon):
    q = urllib.parse.urlencode({
        "lat": lat, "lon": lon, "peakpower": 1, "loss": 14, "angle": 20, "aspect": 0, "outputformat": "json",
    })
    body = get(f"https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?{q}")
    data = json.loads(body)
    keep = {
        "inputs": data.get("inputs", {}).get("location"),
        "monthly": data["outputs"]["monthly"]["fixed"],
        "totals": data["outputs"]["totals"]["fixed"],
        "source": "PVGIS 5.3, European Commission Joint Research Centre",
        "query": {"lat": lat, "lon": lon, "peakpower_kWp": 1, "loss_pct": 14, "tilt_deg": 20, "azimuth_deg": 0},
    }
    with open(os.path.join(OUT, "pvgis-demo.json"), "w") as f:
        json.dump(keep, f, indent=1)
    print("PVGIS E_y per kWp:", keep["totals"]["E_y"])


if __name__ == "__main__":
    step = sys.argv[1] if len(sys.argv) > 1 else "all"
    if step in ("all", "cwru"):
        cwru()
    if step in ("all", "geo"):
        lat, lon = geocode()
        overpass(lat, lon)
        pvgis(lat, lon)
