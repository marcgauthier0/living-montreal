"""Shared geographic mask and navigation bounds for Montréal's 34 official territories."""
import json
from pathlib import Path
from shapely.geometry import shape,mapping
from shapely.ops import unary_union

features=json.loads(Path(".geo/atlas/raw/territoires").read_bytes())["features"]
out=Path("cities/montreal/static/territoires.json")
regions=[{"name":r["properties"]["NOM"],"type":r["properties"]["TYPE"],"bounds":list(shape(r["geometry"]).bounds)} for r in features]
out.write_text(json.dumps(sorted(regions,key=lambda r:r["name"]),ensure_ascii=False,separators=(",",":")),encoding="utf-8")
mask=unary_union([shape(r["geometry"]) for r in features]).simplify(.000015)
polygons=list(mask.geoms) if mask.geom_type=="MultiPolygon" else [mask]
rings=[[[[round(x,6),round(y,6)] for x,y in ring.coords] for ring in [p.exterior,*p.interiors]] for p in polygons]
Path("shared/territory-mask.json").write_text(json.dumps(rings,separators=(",",":")),encoding="utf-8")
