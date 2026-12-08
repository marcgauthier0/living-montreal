"""Bake a georeferenced, textured glTF from the Ville-Marie VM04 CityGML ZIP."""
import io
import json
import math
import struct
import sys
from pathlib import Path
from xml.etree.ElementTree import iterparse
from zipfile import ZipFile

import mapbox_earcut
import numpy as np
from PIL import Image
from pyproj import Transformer
from shapely.geometry import MultiPoint, mapping
from shapely.ops import transform, unary_union

OUT = Path("cities/montreal/static/photo")
CENTER = (299980, 5040400)  # EPSG:32188
TO_WGS = Transformer.from_crs(32188, 4326, always_xy=True)
TO_WEB = Transformer.from_crs(32188, 3857, always_xy=True)
LON, LAT = TO_WGS.transform(*CENTER)
ORIGIN = TO_WEB.transform(*CENTER)
SCALE = math.cos(math.radians(LAT))
GML_ID = "{http://www.opengis.net/gml}id"


def mesh(building, texture):
    uv = {r.get("ring").lstrip("#"): np.fromstring(r.text, sep=" ").reshape(-1, 2)
          for r in texture.findall(".//{*}textureCoordinates")}
    vertices, coords = [], []
    for poly in building.findall(".//{*}Polygon"):
        rings, tex = [], []
        for ring in poly.findall("./*/{*}LinearRing"):
            points = np.fromstring(ring.findtext("{*}posList", ""), sep=" ").reshape(-1, 3)
            u = uv.get(ring.get(GML_ID))
            if u is None or len(u) != len(points) or len(points) < 4:
                rings = []
                break
            rings.append(points[:-1])
            tex.append(u[:-1])
        if not rings:
            continue
        # Project onto the dominant plane to triangulate walls, sloped roofs and holes.
        outer = rings[0] - rings[0][0]
        normal = np.cross(outer, np.roll(outer, -1, axis=0)).sum(axis=0)
        points = np.concatenate(rings)
        flat = np.delete(points, np.argmax(abs(normal)), axis=1)
        idx = mapbox_earcut.triangulate_float64(flat, np.cumsum([len(r) for r in rings], dtype=np.uint32))
        if len(idx):
            vertices.append(points[idx])
            coords.append(np.concatenate(tex)[idx])
    if not vertices:
        return
    xyz, uv_out = np.concatenate(vertices), np.concatenate(coords)
    outline = MultiPoint(xyz[:, :2]).convex_hull.buffer(7)
    x, y = TO_WEB.transform(xyz[:, 0], xyz[:, 1])
    xyz = np.column_stack(((x-ORIGIN[0])*SCALE, xyz[:, 2]-xyz[:, 2].min(), -(y-ORIGIN[1])*SCALE))
    uv_out[:, 1] = 1 - uv_out[:, 1]  # CityGML uses a lower-left image origin, glTF upper-left.
    return xyz.astype("<f4"), uv_out.astype("<f4"), outline


def bake(archive):
    doc = {"asset":{"version":"2.0","copyright":"Ville de Montréal · CC BY 4.0"},
           "scene":0,"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0}],"meshes":[{"primitives":[]}],
           "extensionsUsed":["KHR_materials_unlit"], "materials":[], "textures":[], "images":[],
           "bufferViews":[], "accessors":[]}
    binary = bytearray()
    masks = []

    def view(data):
        binary.extend(b"\0" * (-len(binary) % 4))
        doc["bufferViews"].append({"buffer":0,"byteOffset":len(binary),"byteLength":len(data)})
        binary.extend(data)
        return len(doc["bufferViews"])-1

    def accessor(data):
        idx = view(data.tobytes())
        doc["accessors"].append({"bufferView":idx,"componentType":5126,"count":len(data),
            "type":"VEC"+str(data.shape[1]),"min":data.min(axis=0).tolist(),"max":data.max(axis=0).tolist()})
        return len(doc["accessors"])-1

    with ZipFile(archive) as z, z.open("VM04_2020.gml") as xml:
        for _, b in iterparse(xml, events=("end",)):
            if not b.tag.endswith("}Building"):
                continue
            pos = b.findtext(".//{*}posList", "")
            anchor = np.fromstring(pos, sep=" ")[:2]
            if len(anchor) == 2 and abs(anchor[0]-CENTER[0]) < 220 and abs(anchor[1]-CENTER[1]) < 210:
                for texture in b.findall(".//{*}ParameterizedTexture"):
                    result = mesh(b, texture)
                    if result is None:
                        continue
                    xyz, uv, outline = result
                    name = texture.findtext("{*}imageURI").replace("\\", "/")
                    with Image.open(io.BytesIO(z.read(name))) as image:
                        size = 768 if xyz[:,1].max() > 40 else 384
                        image.thumbnail((size,size), Image.Resampling.LANCZOS)
                        photo = io.BytesIO()
                        image.convert("RGB").save(photo,"JPEG",quality=84,optimize=True)
                    idx = len(doc["images"])
                    doc["images"].append({"bufferView":view(photo.getvalue()),"mimeType":"image/jpeg"})
                    doc["textures"].append({"source":idx})
                    doc["materials"].append({"doubleSided":True,"extensions":{"KHR_materials_unlit":{}},
                        "pbrMetallicRoughness":{"baseColorTexture":{"index":idx},"metallicFactor":0}})
                    doc["meshes"][0]["primitives"].append({"material":idx,"attributes":{
                        "POSITION":accessor(xyz),"TEXCOORD_0":accessor(uv)}})
                    masks.append(outline)
            b.clear()
    if not masks:
        raise ValueError("Aucune surface texturée")
    binary.extend(b"\0" * (-len(binary) % 4))
    doc["buffers"] = [{"byteLength":len(binary)}]
    header = json.dumps(doc,separators=(",",":")).encode()
    header += b" " * (-len(header) % 4)
    OUT.mkdir(parents=True,exist_ok=True)
    with (OUT/"ville-marie.glb").open("wb") as f:
        f.write(struct.pack("<4sII",b"glTF",2,28+len(header)+len(binary)))
        f.write(struct.pack("<I4s",len(header),b"JSON")+header)
        f.write(struct.pack("<I4s",len(binary),b"BIN\0")+binary)
    mask = transform(TO_WGS.transform,unary_union(masks).simplify(1))
    (OUT/"secteur.json").write_text(json.dumps({"center":[LON,LAT],"mask":mapping(mask),"materials":len(masks)},
        separators=(",",":")),encoding="utf8")
    print(len(masks), "textures;", len(binary), "octets")


if __name__ == "__main__":
    bake(sys.argv[1])
