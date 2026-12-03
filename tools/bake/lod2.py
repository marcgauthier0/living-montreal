"""Derive untextured building volumes from the official 2020 CityGML surfaces."""
from pathlib import Path
from xml.etree.ElementTree import iterparse
import json
from pyproj import Transformer
from shapely.geometry import Polygon, mapping
from shapely.ops import unary_union
from shapely import transform

def volumes(files):
    ns={"b":"http://www.opengis.net/citygml/building/2.0","g":"http://www.opengis.net/gml"}
    proj=Transformer.from_crs(32188,4326,always_xy=True)
    seen=set()
    for path in files:
        for _,b in iterparse(path,events=("end",)):
            if b.tag!="{"+ns["b"]+"}Building":continue
            key=b.get("{"+ns["g"]+"}id","")
            low=b.findtext("./g:boundedBy/g:Envelope/g:lowerCorner",namespaces=ns)
            high=b.findtext("./g:boundedBy/g:Envelope/g:upperCorner",namespaces=ns)
            if not high or not low or key in seen:
                b.clear()
                continue
            height=round(float(high.split()[2])-float(low.split()[2]),1)
            rings=b.findall(".//b:GroundSurface//g:exterior//g:posList",ns) or b.findall(".//b:RoofSurface//g:exterior//g:posList",ns)
            polys=[]
            for ring in rings:
                vals=[float(n) for n in (ring.text or "").split()]
                if len(vals)<9 or len(vals)%3:continue
                poly=Polygon(zip(vals[::3],vals[1::3])).buffer(0)
                if not poly.is_empty:polys.append(poly)
            b.clear()
            if not polys or not 0<height<500:continue
            footprint=unary_union(polys).simplify(.22)
            if footprint.geom_type not in ("Polygon","MultiPolygon"):continue
            seen.add(key)
            yield {"type":"Feature","geometry":mapping(transform(footprint,proj.transform,interleaved=False)),
                "properties":{"name":"Bâtiment "+key,"height":height,"value":str(height)+" m · hauteur tirée du CityGML municipal 2020"}}

if __name__=="__main__":
    target=Path(".geo/atlas/normalized/lod2.json")
    files=sorted(Path(".geo/atlas/gml").rglob("*.gml"))
    if len(files)!=42:raise ValueError("Les 42 tuiles municipales sont requises pour cette édition.")
    with target.with_suffix(".part").open("w",encoding="utf-8") as f:
        f.write('{"type":"FeatureCollection","features":[')
        count=0
        for feature in volumes(files):
            if count:f.write(",")
            json.dump(feature,f,separators=(",",":"),ensure_ascii=False)
            count+=1
        f.write("]}")
    if not count:raise ValueError("Aucun bâtiment")
    target.with_suffix(".part").replace(target)
    print(count,"bâtiments municipaux")
