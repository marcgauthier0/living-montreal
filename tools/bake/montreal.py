"""Build the Ville-Marie preview from an OSM API 0.6 map extract (Python 3)."""
import argparse
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.request import urlopen


def metres(raw):
    match = re.fullmatch(r"(\d+(?:\.\d+)?)\s*(m)?", raw or "")
    return float(match[1]) if match else None


def convert(root):
    bounds = root.find("bounds").attrib
    west, south, east, north = (float(bounds[k]) for k in ("minlon", "minlat", "maxlon", "maxlat"))
    nodes = {n.get("id"): (float(n.get("lon")), float(n.get("lat"))) for n in root.findall("node")}
    buildings, streets, parks = [], [], []
    for way in root.findall("way"):
        tags = {t.get("k"): t.get("v") for t in way.findall("tag")}
        points = [nodes[n.get("ref")] for n in way.findall("nd")]
        if len(points) < 2:
            continue
        inside = [west <= x <= east and south <= y <= north for x, y in points]
        if points[0] == points[-1] and any(inside):
            if tags.get("building", "no") != "no" or tags.get("building:part", "no") != "no":
                height = metres(tags.get("height"))
                levels = metres(tags.get("building:levels"))
                base = metres(tags.get("min_height")) or 0
                top = height or (levels * 3.2 if levels else 10)
                if top > base:
                    buildings.append(dict(points=points[:-1], name=tags.get("name", ""), height=top,
                                          base=base, estimated=height is None))
            elif tags.get("leisure") in ("park", "garden") or tags.get("landuse") == "grass":
                parks.append(points[:-1])
        road = tags.get("highway")
        if road in ("primary", "secondary", "tertiary", "residential", "unclassified", "service",
                    "living_street", "pedestrian", "cycleway", "footway") and tags.get("tunnel", "no") == "no" and not tags.get("indoor"):
            run = []
            for p, keep in zip(points + [None], inside + [False]):
                if keep:
                    run.append(p)
                else:
                    if len(run) > 1:
                        streets.append(dict(points=run, kind=road))
                    run = []
    return dict(bounds=[west, south, east, north], buildings=buildings, streets=streets, parks=parks)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("extract", nargs="?", help="Existing .osm file; otherwise fetch the pilot area")
    args = parser.parse_args()
    if args.extract:
        root = ET.parse(args.extract).getroot()
    else:
        with urlopen("https://api.openstreetmap.org/api/0.6/map?bbox=-73.5748,45.4957,-73.5620,45.5044", timeout=90) as response:
            root = ET.parse(response).getroot()
    data = convert(root)
    if not data["buildings"] or not data["streets"]:
        raise ValueError("Empty city geometry")
    target = Path(__file__).resolve().parents[2] / "cities/montreal/static/ville-marie.json"
    target.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"{len(data['buildings'])} footprints, {len(data['streets'])} street sections")
