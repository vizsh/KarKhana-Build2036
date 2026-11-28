"""
Download the CC0 Poly Haven assets used by the 3D scenes into public/assets/.
Run: python -I scripts/fetch_assets.py
Every asset is CC0 (https://polyhaven.com/license). Attribution is listed in
docs/context/03-tech-stack.md and public/assets/ASSETS.json anyway.
"""
import json
import pathlib
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "assets"
UA = {"User-Agent": "karkhana-asset-fetch/1.0"}

HDRIS = ["empty_warehouse_01", "kloofendal_43d_clear_puresky"]
TEXTURES = {
    # asset id: maps to fetch (Poly Haven map names)
    "concrete_floor_painted": ["Diffuse", "nor_gl", "Rough"],
    "metal_plate": ["Diffuse", "nor_gl", "Rough", "Metal"],
    "box_profile_metal_sheet": ["Diffuse", "nor_gl", "Rough"],
}


def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def main():
    manifest = []
    (OUT / "hdri").mkdir(parents=True, exist_ok=True)
    (OUT / "textures").mkdir(parents=True, exist_ok=True)
    for h in HDRIS:
        files = json.loads(get(f"https://api.polyhaven.com/files/{h}"))
        info = json.loads(get(f"https://api.polyhaven.com/info/{h}"))
        url = files["hdri"]["1k"]["hdr"]["url"]
        dest = OUT / "hdri" / f"{h}_1k.hdr"
        dest.write_bytes(get(url))
        manifest.append({"asset": h, "type": "hdri", "file": str(dest.relative_to(ROOT / "public")).replace("\\", "/"), "authors": list(info.get("authors", {}).keys()), "source": f"https://polyhaven.com/a/{h}", "license": "CC0"})
        print("hdri", h, dest.stat().st_size)
    for t, maps in TEXTURES.items():
        files = json.loads(get(f"https://api.polyhaven.com/files/{t}"))
        info = json.loads(get(f"https://api.polyhaven.com/info/{t}"))
        for m in maps:
            if m not in files:
                print("missing map", t, m)
                continue
            url = files[m]["1k"]["jpg"]["url"]
            dest = OUT / "textures" / t / f"{m.lower()}.jpg"
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(get(url))
            print("tex", t, m, dest.stat().st_size)
        manifest.append({"asset": t, "type": "texture", "file": f"assets/textures/{t}/", "maps": maps, "authors": list(info.get("authors", {}).keys()), "source": f"https://polyhaven.com/a/{t}", "license": "CC0"})
    (OUT / "ASSETS.json").write_text(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
