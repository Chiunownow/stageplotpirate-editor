#!/usr/bin/env python3
"""Build the StagePlotPirate asset catalog, thumbnails and preset previews.

Input : a checkout of https://github.com/Chiunownow/StagePlotPirate (--repo)
Output: <app>/public/assets, <app>/public/thumbs, <app>/src/data/catalog.json,
        <app>/src/data/presets.json
"""
import argparse
import html
import json
import os
import re
import shutil
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image

CATEGORY_NAMES_ZH = {
    "Acoustic Guitar Players": "木吉他手",
    "Arrows and Markers": "箭头与标记",
    "Audio and Video Connectors": "音视频接口",
    "Audio Devices": "音频设备",
    "Bass Equipment": "贝斯设备",
    "Choir and Risers": "合唱与台阶",
    "DJ Equipment": "DJ 设备",
    "Drum Kit": "鼓组",
    "Effects Pedals": "效果器",
    "Electric Guitar Equipment": "电吉他设备",
    "Formatting Icons": "标注图标",
    "Guitar Stands": "吉他架",
    "Keyboards": "键盘",
    "Letters and Characters": "字母",
    "Microphone Stands": "麦克风架",
    "Microphones": "麦克风",
    "Music Stands": "谱架",
    "Numbers": "数字",
    "Percussion Instruments": "打击乐器",
    "Performer Figures": "表演者",
    "Pianos and Organs": "钢琴与风琴",
    "Plucked Strings": "弹拨乐器",
    "Power Symbols": "电源符号",
    "Saxophones": "萨克斯",
    "Seating": "座椅",
    "Singer Figures": "歌手",
    "Speakers": "音箱",
    "Stage Gear and Rigging": "舞台结构与吊挂",
    "Stage Monitors": "返听音箱",
    "String Instruments": "弓弦乐器",
    "Synthesizers": "合成器",
    "Tables and Stage Items": "桌椅与道具",
    "Wind Instruments": "管乐",
}

PRESET_NAMES_ZH = {
    "Keyboard Setup": "键盘位预设",
    "Electric Guitar Setup": "电吉他位预设",
    "Drum Kit Setup": "鼓组预设",
    "Bass Setup": "贝斯位预设",
    "Choir Setup": "合唱预设",
}

LIBRARY_ORDER = [
    "Acoustic Guitar Players", "Arrows and Markers", "Audio and Video Connectors",
    "Audio Devices", "Bass Equipment", "Choir and Risers", "DJ Equipment", "Drum Kit",
    "Effects Pedals", "Electric Guitar Equipment", "Formatting Icons", "Guitar Stands",
    "Keyboards", "Letters and Characters", "Microphone Stands", "Microphones",
    "Music Stands", "Numbers", "Percussion Instruments", "Performer Figures",
    "Pianos and Organs", "Plucked Strings", "Power Symbols", "Saxophones", "Seating",
    "Singer Figures", "Speakers", "Stage Gear and Rigging", "Stage Monitors",
    "Stage Setups", "String Instruments", "Synthesizers", "Tables and Stage Items",
    "Wind Instruments",
]


def slug(name: str) -> str:
    s = name.lower().replace("&", "and")
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s


def load_library(path: Path):
    text = path.read_text(encoding="utf-8")
    inner = text[text.find("["): text.rfind("]") + 1]
    if "&quot;" in inner:
        inner = html.unescape(inner)
    return json.loads(inner)


def asset_path_from_url(url: str) -> str:
    url = html.unescape(url)
    marker = "/src/img/"
    if marker not in url:
        raise ValueError("unexpected asset url: " + url)
    return url.split(marker, 1)[1]


def make_thumb(src: Path, dst: Path, max_side: int = 128) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src) as im:
        im = im.convert("RGBA")
        w, h = im.size
        scale = min(1.0, max_side / max(w, h))
        if scale < 1.0:
            im = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
        im.save(dst, "WEBP", quality=76, method=5)


def make_preset_preview(preset, catalog_assets, img_root: Path, dst: Path) -> None:
    scale = 2.0
    w = max(1, int(round(preset["w"] * scale)))
    h = max(1, int(round(preset["h"] * scale)))
    canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    for item in preset["items"]:
        src = img_root / item["asset"]
        if not src.exists():
            continue
        with Image.open(src) as im:
            im = im.convert("RGBA")
            tw = max(1, int(round(item["w"] * scale)))
            th = max(1, int(round(item["h"] * scale)))
            im = im.resize((tw, th), Image.LANCZOS)
            canvas.alpha_composite(im, (int(round(item["x"] * scale)), int(round(item["y"] * scale))))
    dst.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(dst, "PNG", optimize=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default="../StagePlotPirate")
    ap.add_argument("--app", default=".")
    args = ap.parse_args()
    repo = Path(args.repo)
    app = Path(args.app)
    lib_dir = repo / "scratchpad"
    img_root = repo / "src" / "img"
    pub = app / "public"
    assets_out = pub / "assets"
    thumbs_out = pub / "thumbs"

    for d in (assets_out, thumbs_out):
        if d.exists():
            shutil.rmtree(d)
    shutil.copytree(img_root, assets_out, ignore=shutil.ignore_patterns("genxml.sh"))

    assets = {}
    categories = []
    total_items = 0
    missing = []
    for name in LIBRARY_ORDER:
        f = lib_dir / (name + ".xml")
        if not f.exists():
            continue
        entries = load_library(f)
        if name == "Stage Setups":
            continue
        cat = {"id": slug(name), "name": name, "nameZh": CATEGORY_NAMES_ZH.get(name, name), "items": []}
        for idx, entry in enumerate(entries):
            path = asset_path_from_url(entry["data"])
            src = img_root / path
            if not src.exists():
                missing.append(path)
                continue
            key = path
            if key not in assets:
                if src.stat().st_size <= 6000:
                    thumb_rel = "assets/" + path
                else:
                    thumb_rel = "thumbs/" + re.sub(r"\.[^.]+$", "", path) + ".webp"
                    make_thumb(src, pub / thumb_rel)
                assets[key] = {
                    "key": key,
                    "title": entry["title"],
                    "w": entry["w"],
                    "h": entry["h"],
                    "src": "assets/" + path,
                    "thumb": thumb_rel,
                    "categories": [cat["id"]],
                }
            elif cat["id"] not in assets[key]["categories"]:
                assets[key]["categories"].append(cat["id"])
            cat["items"].append({
                "id": cat["id"] + ":" + str(idx),
                "asset": key,
                "title": entry["title"],
                "w": entry["w"],
                "h": entry["h"],
                "thumb": assets[key]["thumb"],
            })
            total_items += 1
        categories.append(cat)

    # Presets from the composite draw.io setups.
    presets = []
    setups_file = lib_dir / "Stage Setups.xml"
    if setups_file.exists():
        for idx, entry in enumerate(load_library(setups_file)):
            root = ET.fromstring(entry["xml"])
            items = []
            for style, geom in zip(
                [c.get("style", "") for c in root.iter("mxCell")],
                [c.find("mxGeometry") for c in root.iter("mxCell")],
            ):
                m = re.search(r"image=([^;]+)", style)
                if not m or geom is None:
                    continue
                path = asset_path_from_url(m.group(1))
                if path not in assets:
                    continue
                x = float(geom.get("x") or 0)
                y = float(geom.get("y") or 0)
                w = float(geom.get("width") or 40)
                h = float(geom.get("height") or 40)
                items.append({
                    "asset": path,
                    "x": round(x, 2), "y": round(y, 2),
                    "w": round(w, 2), "h": round(h, 2),
                })
            if not items:
                continue
            preset = {
                "id": slug(entry["title"]),
                "name": entry["title"],
                "nameZh": PRESET_NAMES_ZH.get(entry["title"], entry["title"]),
                "w": entry["w"],
                "h": entry["h"],
                "items": items,
                "preview": "preset-previews/" + slug(entry["title"]) + ".png",
            }
            make_preset_preview(preset, assets, img_root, pub / preset["preview"])
            presets.append(preset)

    catalog = {
        "version": 1,
        "source": "https://github.com/Chiunownow/StagePlotPirate",
        "license": "MIT",
        "generatedAt": "2026-11-30",
        "stats": {
            "categories": len(categories),
            "assets": len(assets),
            "libraryEntries": total_items,
            "presets": len(presets),
        },
        "categories": categories,
        "assets": assets,
    }
    data_dir = app / "src" / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    (data_dir / "catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (data_dir / "presets.json").write_text(json.dumps(presets, ensure_ascii=False, indent=2), encoding="utf-8")

    print("categories:", len(categories))
    print("assets:", len(assets), "entries:", total_items)
    print("presets:", len(presets))
    print("missing files:", missing[:5], "count", len(missing))


if __name__ == "__main__":
    main()
