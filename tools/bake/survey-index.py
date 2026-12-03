"""Check contiguous GLBs before publishing a content-addressed index of municipal vintages."""
import argparse
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import struct
from shapely.geometry import box, mapping
from shapely.ops import unary_union

OUT=Path("atlas/photo-surveys.json")
PACKS=Path(".geo/photo-atlas/packs")
YEARS=[2009,2013,2016,2020]
DISTRICTS={"vm":"Ville-Marie","pmr":"Le Plateau-Mont-Royal","cdn":"Côte-des-Neiges–Notre-Dame-de-Grâce",
    "cnndg":"Côte-des-Neiges–Notre-Dame-de-Grâce","so":"Le Sud-Ouest","s0":"Le Sud-Ouest","o":"Outremont","v":"Verdun"}


def district(title):
    for prefix,name in DISTRICTS.items():
        if title.lower().startswith(prefix):return name
    raise ValueError("Nom de tuile inconnu : "+title)


def main(cache,partial):
    sources={r["id"]:r for r in json.loads((cache/"sources.json").read_text("utf8"))}
    packs=[]; seen=Counter()
    for path in sorted(PACKS.glob("*.json")):
        tile=json.loads(path.read_text("utf8"))
        src=sources[tile["source"]]; pack=path.with_suffix(".pack")
        digest=hashlib.sha256();size=0;chunks=[]
        with pack.open("rb") as stream:
            for x,y,w,s,e,n,offset,length,count in tile["chunks"]:
                if stream.tell()!=offset:raise ValueError("Mauvais décalage : "+tile["key"])
                data=stream.read(length); digest.update(data);size+=len(data)
                glb=gzip.decompress(data)
                if glb[:4]!=b"glTF" or len(glb)!=struct.unpack_from("<I",glb,8)[0]:
                    raise ValueError("GLB invalide : "+tile["key"])
                chunks.append([x,y,w,s,e,n,offset,length,count,hashlib.sha256(data).hexdigest()[:24]])
            if stream.read(1):raise ValueError("Fin d’archive inattendue")
        shapes=[box(*c[2:6]) for c in chunks]
        cover=unary_union(shapes).simplify(.00010)
        geom=json.loads(json.dumps(mapping(cover)),parse_float=lambda n:round(float(n),6))
        packs.append({"key":tile["key"],"sha":digest.hexdigest(),"size":size,"year":src["year"],
            "district":district(tile["name"]),"name":tile["name"],"source":src["id"],
            "buildings":tile["counts"][1],"textures":tile["counts"][2],"coverage":geom,"chunks":chunks})
        seen[src["id"]]+=1
    if not partial:
        for k,src in sources.items():
            if not seen[k] or not (PACKS/(k+".ok")).exists():raise ValueError("Source incomplète : "+src["name"])
    # A Ville-Marie delivery also contains byte-identical copies of Outremont's 2016 tiles.
    # Keep the originating district when two resources carry the same tile.
    unique={}
    for tile in packs:
        name=(tile["year"],tile["name"],tile["sha"])
        if name not in unique or tile["district"].casefold() in sources[tile["source"]]["name"].casefold():
            unique[name]=tile
    packs=sorted(unique.values(),key=lambda p:p["key"])
    doc={"version":1,"release":"photos-montreal-v1","years":YEARS,"sources":list(sources.values()),"packs":packs}
    tmp=OUT.with_suffix(".part");tmp.write_text(json.dumps(doc,ensure_ascii=False,separators=(",",":")),encoding="utf8")
    tmp.replace(OUT)
    print(len(packs),"tuiles",dict(Counter(p["year"] for p in packs)),sum(p["textures"] for p in packs),"textures")


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("cache",type=Path);parser.add_argument("--partial",action="store_true")
    args=parser.parse_args();main(args.cache,args.partial)
