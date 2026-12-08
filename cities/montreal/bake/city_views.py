"""Bake public map overlays. Arguments: STM GTFS ZIP, regional OSM PBF, municipal boundaries GeoJSON."""
import csv
import io
import json
import sys
import zipfile
from collections import defaultdict
from datetime import datetime, timedelta
from math import hypot
from pathlib import Path


OUT = Path(__file__).resolve().parents[1] / "static" / "views"


def feature(geometry, **props):
    return {"type": "Feature", "geometry": geometry, "properties": props}


def save(name, features, **meta):
    OUT.mkdir(exist_ok=True)
    data = dict(type="FeatureCollection", features=features, **meta)
    (OUT / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(name, len(features), flush=True)


def metro(path):
    with zipfile.ZipFile(path) as archive:
        def rows(table):
            with archive.open(table + ".txt") as raw:
                yield from csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig"))

        feed = next(rows("feed_info"))
        routes = {r["route_id"]: r for r in rows("routes") if r["route_type"] == "1"}
        route_shapes = defaultdict(set)
        trips = {}
        service_trips = {}
        for trip in rows("trips"):
            rid = trip["route_id"]
            if rid in routes:
                route_shapes[trip["shape_id"]].add(rid)
                trips[trip["trip_id"]] = rid
                service_trips[trip["trip_id"]] = (trip["service_id"], trip["shape_id"])
        coords = defaultdict(list)
        for p in rows("shapes"):
            if p["shape_id"] in route_shapes:
                coords[p["shape_id"]].append((int(p["shape_pt_sequence"]), [float(p["shape_pt_lon"]), float(p["shape_pt_lat"])]))
        features = []
        for sid, route_ids in sorted(route_shapes.items()):
            points = [p for _, p in sorted(coords[sid])]
            if len(points) < 2:
                raise ValueError("Tracé STM absent pour " + sid)
            for rid in sorted(route_ids):
                r = routes[rid]
                features.append(feature({"type": "LineString", "coordinates": points}, name=r["route_long_name"],
                                        route=rid, color="#" + r["route_color"], value="Parcours publié par la STM"))
        stop_routes = defaultdict(set)
        calls = defaultdict(list)
        for call in rows("stop_times"):
            if call["trip_id"] in trips:
                stop_routes[call["stop_id"]].add(trips[call["trip_id"]])
                def seconds(key):
                    h, m, s = map(int, call[key].split(":"))
                    return h*3600 + m*60 + s
                calls[call["trip_id"]].append((int(call["stop_sequence"]), call["stop_id"], seconds("arrival_time"), seconds("departure_time")))
        stops = {r["stop_id"]: r for r in rows("stops")}
        stations = defaultdict(set)
        station_routes = defaultdict(set)
        for sid, lines in stop_routes.items():
            stop = stops[sid]
            parent = stop.get("parent_station") or sid
            station = stops[parent]
            name = station["stop_name"].removeprefix("Station ").split(" (")[0]
            stations[name].add((float(station["stop_lon"]), float(station["stop_lat"])))
            station_routes[name].update(lines)
        for name, positions in sorted(stations.items()):
            center = [round(sum(v) / len(v), 6) for v in zip(*sorted(positions))]
            labels = sorted(station_routes[name])
            features.append(feature({"type": "Point", "coordinates": center}, name=name, routes=" / ".join(labels),
                                    value="Station de métro · " + " / ".join(routes[r]["route_long_name"] for r in labels)))
        save("metro.geojson", features, feedVersion=feed["feed_version"], start=feed["feed_start_date"], end=feed["feed_end_date"])
        # Store each stopping pattern once. Trips reference it by index and service day.
        patterns = {}
        departures = defaultdict(list)
        fractions = {}
        for tid, entries in calls.items():
            service, sid = service_trips[tid]
            ordered = sorted(entries)
            first = ordered[0][2]
            path = [p for _, p in sorted(coords[sid])]
            stops_and_times = []
            for _, stop, arrival, departure in ordered:
                key = (sid, stop)
                if key not in fractions:
                    # Project the scheduled platform onto the nearest segment in the GTFS shape.
                    x, y = float(stops[stop]["stop_lon"]), float(stops[stop]["stop_lat"])
                    closest, along, distance = float("inf"), 0, 0
                    for (ax, ay), (bx, by) in zip(path, path[1:]):
                        dx, dy = (bx-ax)*.70, by-ay
                        length = hypot(dx, dy)
                        if not length:
                            continue
                        t = max(0, min(1, (((x-ax)*.70)*dx+(y-ay)*dy)/(length*length)))
                        gap = hypot((x-ax)*.70-t*dx, y-ay-t*dy)
                        if gap < closest:
                            closest, along = gap, distance+t*length
                        distance += length
                    fractions[key] = round(along/distance, 5)
                stops_and_times.extend([arrival-first, departure-first, fractions[key]])
            pattern = (sid, *stops_and_times)
            index = patterns.setdefault(pattern, len(patterns))
            departures[service].append([first, index])
        active = defaultdict(set)
        for row in rows("calendar"):
            day = datetime.strptime(row["start_date"], "%Y%m%d").date()
            end = datetime.strptime(row["end_date"], "%Y%m%d").date()
            weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
            while day <= end:
                if row[weekdays[day.weekday()]] == "1" and row["service_id"] in departures:
                    active[day.strftime("%Y%m%d")].add(row["service_id"])
                day += timedelta(days=1)
        for row in rows("calendar_dates"):
            if row["service_id"] in departures:
                day = active[row["date"]]
                (day.add if row["exception_type"] == "1" else day.discard)(row["service_id"])
        tracks = {sid: {"route": sorted(route_shapes[sid])[0], "points": [p for _, p in sorted(points)]} for sid, points in coords.items()}
        schedule = {"version": feed["feed_version"], "tracks": tracks, "patterns": list(patterns),
                    "runs": {s: sorted(v) for s, v in departures.items()}, "days": {d: sorted(v) for d, v in active.items()}}
        (OUT / "metro-schedule.json").write_text(json.dumps(schedule, separators=(",", ":"))+"\n", encoding="utf-8")


def waterways(pbf, boundary_file):
    import osmium
    from shapely.geometry import LineString, mapping, shape
    from shapely.ops import unary_union

    areas = json.loads(Path(boundary_file).read_text(encoding="utf-8-sig"))
    boundary = unary_union([shape(f["geometry"]).buffer(0) for f in areas["features"]])
    found = []
    substances = {"water": "Conduite d’eau · usage non précisé", "drinking_water": "Eau potable",
                  "potable_water": "Eau potable", "sewage": "Eaux usées", "wastewater": "Eaux usées",
                  "stormwater": "Eaux pluviales", "rainwater": "Eaux pluviales"}

    class Reader(osmium.SimpleHandler):
        def way(self, way):
            tags = way.tags
            kind = None
            if tags.get("man_made") == "pipeline" and (tags.get("location") == "underground" or tags.get("underground") == "yes"):
                kind = substances.get(tags.get("substance") or tags.get("content"))
            elif tags.get("waterway") in ("drain", "ditch", "stream", "river") and tags.get("tunnel") in ("culvert", "yes"):
                kind = "Drain ou ponceau" if tags.get("waterway") in ("drain", "ditch") else "Cours d’eau couvert"
            if not kind or len(way.nodes) < 2 or any(not n.location.valid() for n in way.nodes):
                return
            line = LineString([(n.lon, n.lat) for n in way.nodes])
            if not boundary.intersects(line):
                return
            clipped = line.intersection(boundary)
            for part in getattr(clipped, "geoms", [clipped]):
                if part.geom_type == "LineString" and part.length:
                    found.append(feature(mapping(part.simplify(0.000015)), name=tags.get("name") or kind,
                                         value=kind, osm=way.id))
    reader = Reader()
    reader.apply_file(pbf, locations=True)
    save("hydro.geojson", found)


if __name__ == "__main__":
    metro(sys.argv[1])
    if len(sys.argv) > 2:
        waterways(sys.argv[2], sys.argv[3])
