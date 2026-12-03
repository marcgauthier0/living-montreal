"""Convert all catalogued CityGML source ZIPs to indexed packs of gzip-compressed GLBs."""
import argparse
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor, as_completed
import gzip
import io
import json
import math
import os
from pathlib import Path, PurePosixPath
import shutil
import struct
import sys
import tempfile
from zipfile import ZipFile

import mapbox_earcut
import numpy as np
from lxml import etree as ET
from PIL import Image
from pyproj import Transformer
from shapely.geometry import MultiPoint, mapping
from shapely.ops import transform, unary_union

GID = "{http://www.opengis.net/gml}id"
# The licensed municipal archives include 16384 × 16384 JPEG atlases. Decode at reduced resolution.
Image.MAX_IMAGE_PIXELS = 268435456
WGS = Transformer.from_crs(32188,4326,always_xy=True)
WEB = Transformer.from_crs(32188,3857,always_xy=True)
CELL = 160
FOLDER = Path(".geo/photo-atlas/packs")


def objects(z, name, tags):
    # CityGML 1 stores appearances at document level; CityGML 2 also nests them in buildings.
    with z.open(name) as src:
        for _, el in ET.iterparse(src,events=("end",),tag=tags,huge_tree=True,no_network=True):
            yield el
            el.clear()
            parent=el.getparent()
            while el.getprevious() is not None:
                del parent[0]


def photo_coords(z,gml):
    rings={}
    for texture in objects(z,gml,("{*}ParameterizedTexture",)):
        image=texture.findtext("{*}imageURI","").strip().replace("\\","/")
        for ring in texture.iterfind(".//{*}textureCoordinates"):
            key=ring.get("ring","").lstrip("#")
            if key and ring.text:rings[key]=(image,ring.text)
    return rings


def surfaces(building,textures):
    groups=defaultdict(list)
    for poly in building.iterfind(".//{*}Polygon"):
        rings=[]; uvs=[]; image=None
        for ring in poly.iterfind("./*/{*}LinearRing"):
            item=textures.get(ring.get(GID))
            if not item:break
            uri,raw=item
            # Some municipal rings contain Microsoft's indefinite-number sentinel in their UVs.
            if "#" in raw:break
            ps=np.fromstring(ring.findtext("{*}posList",""),sep=" ")
            uv=np.fromstring(raw,sep=" ")
            if not np.isfinite(uv).all() or not np.isfinite(ps).all():break
            if len(ps)<12 or len(ps)%3 or len(uv)*3!=len(ps)*2 or (image and image!=uri):break
            image=uri
            rings.append(ps.reshape(-1,3)[:-1]);uvs.append(uv.reshape(-1,2)[:-1])
        else:
            if not rings:continue
            xyz=rings[0] if len(rings)==1 else np.concatenate(rings)
            uv=uvs[0] if len(uvs)==1 else np.concatenate(uvs)
            if len(xyz)==3:
                groups[image].append((xyz,uv));continue
            a=rings[0]-rings[0][0]
            normal=np.cross(a,np.roll(a,-1,axis=0)).sum(axis=0)
            xy=np.delete(xyz,int(np.argmax(abs(normal))),axis=1)
            idx=mapbox_earcut.triangulate_float64(xy,np.cumsum([len(r) for r in rings],dtype=np.uint32))
            if len(idx):groups[image].append((xyz[idx],uv[idx]))
    return groups


def thumbnail(z,name,height):
    size=640 if height>55 else 320
    with Image.open(io.BytesIO(z.read(name))) as im:
        im.draft("RGB",(size,size))
        im.thumbnail((size,size),Image.Resampling.LANCZOS)
        stream=io.BytesIO()
        im.convert("RGB").save(stream,"JPEG",quality=81)
    return stream.getvalue()


def pack_cell(cell,parts):
    origin=((cell[0]+.5)*CELL,(cell[1]+.5)*CELL)
    lon,lat=WGS.transform(*origin)
    ox,oy=WEB.transform(*origin); scale=math.cos(math.radians(lat))
    buf=bytearray();views=[];access=[];images=[];materials=[];prims=[]; masks=[]
    def view(blob):
        buf.extend(b"\0"*(-len(buf)%4))
        views.append({"buffer":0,"byteOffset":len(buf),"byteLength":len(blob)})
        buf.extend(blob)
        return len(views)-1
    def accessor(matrix,kind):
        data=matrix.astype("<f4")
        access.append({"bufferView":view(data.tobytes()),"componentType":5126,"count":len(data),
            "type":kind,"min":data.min(axis=0).tolist(),"max":data.max(axis=0).tolist()})
        return len(access)-1
    for xyz,uv,jpg,hull in parts:
        x,y=WEB.transform(xyz[:,0],xyz[:,1])
        pos=np.column_stack(((x-ox)*scale,xyz[:,2],-(y-oy)*scale))
        uv[:,1]=1-uv[:,1]
        i=len(images)
        images.append({"bufferView":view(jpg),"mimeType":"image/jpeg"})
        materials.append({"extensions":{"KHR_materials_unlit":{}},"doubleSided":True,
            "pbrMetallicRoughness":{"baseColorTexture":{"index":i},"metallicFactor":0}})
        prims.append({"material":i,"attributes":{"POSITION":accessor(pos,"VEC3"),"TEXCOORD_0":accessor(uv,"VEC2")}})
        masks.append(hull)
    mask=transform(WGS.transform,unary_union(masks).simplify(1.5))
    buf.extend(b"\0"*(-len(buf)%4))
    doc={"asset":{"version":"2.0","copyright":"Ville de Montréal · CC BY 4.0",
        "extras":{"mask":mapping(mask)}},"extensionsUsed":["KHR_materials_unlit"],
        "scenes":[{"nodes":[0]}],"scene":0,"nodes":[{"mesh":0}],"meshes":[{"primitives":prims}],
        "images":images,"textures":[{"source":i} for i in range(len(images))],"materials":materials,
        "bufferViews":views,"accessors":access,"buffers":[{"byteLength":len(buf)}]}
    head=json.dumps(doc,separators=(",",":"),ensure_ascii=False).encode()
    head+=b" "*(-len(head)%4)
    glb=struct.pack("<4sIII4s",b"glTF",2,28+len(head)+len(buf),len(head),b"JSON")+head+struct.pack("<I4s",len(buf),b"BIN\0")+buf
    return gzip.compress(glb,compresslevel=1,mtime=0),[round(lon,7),round(lat,7)],[round(a,7) for a in mask.bounds]


def bake(z,gml,row,key):
    info=FOLDER/(key+".json")
    if info.is_file():return
    lookup={name.lower().replace("\\","/"):name for name in z.namelist()}
    leaves={PurePosixPath(k).name:v for k,v in lookup.items()}
    tex=photo_coords(z,gml)
    buckets=defaultdict(list);counts=[0,0,0];chunks=[]
    tmp=FOLDER/(key+"."+str(os.getpid())+".part")
    with tmp.open("wb") as out:
        def flush(cell):
            parts=buckets.pop(cell)
            data,center,bounds=pack_cell(cell,parts)
            chunks.append([*center,*bounds,out.tell(),len(data),len(parts)])
            out.write(data)
        for b in objects(z,gml,("{*}Building",)):
            counts[0]+=1
            groups=surfaces(b,tex)
            if not groups:continue
            geometries=[(uri,np.concatenate([p for p,_ in items]),np.concatenate([u for _,u in items])) for uri,items in groups.items()]
            bottom=min(float(xyz[:,2].min()) for _,xyz,_ in geometries)
            added=False
            for uri,xyz,uv in geometries:
                name=lookup.get(uri.lower().lstrip("./")) or leaves.get(PurePosixPath(uri.lower()).name)
                if not name:raise ValueError("Image manquante "+uri+" dans "+key)
                bbox=(xyz[:,:2].min(axis=0)+xyz[:,:2].max(axis=0))/2
                cell=tuple(np.floor(bbox/CELL).astype(int))
                xyz[:,2]-=bottom
                jpg=thumbnail(z,name,float(xyz[:,2].max()))
                hull=MultiPoint(xyz[:,:2]).convex_hull.buffer(6,quad_segs=2)
                buckets[cell].append((xyz,uv,jpg,hull))
                added=True; counts[2]+=1
                if len(buckets[cell])>=24:flush(cell)
            counts[1]+=int(added)
        for cell in list(buckets):flush(cell)
    if not chunks:raise ValueError("Aucun objet texturé dans "+key)
    tmp.replace(FOLDER/(key+".pack"))
    meta={"key":key,"source":row["id"],"year":row["year"],"name":PurePosixPath(gml).stem,
          "counts":counts,"chunks":chunks}
    metadata_tmp=info.with_suffix("."+str(os.getpid())+".tmp")
    metadata_tmp.write_text(json.dumps(meta,separators=(",",":")),encoding="utf8")
    metadata_tmp.replace(info)
    print(key,counts,len(chunks),flush=True)


def process_one(job):
    cache,row,member=job; src=cache/(row["id"]+".zip")
    def process(z,prefix):
        names=sorted(n for n in z.namelist() if n.lower().endswith((".gml",".citygml")) and "__MACOSX" not in n)
        if not names:raise ValueError("Archive sans CityGML "+prefix)
        for i,name in enumerate(names):
            bake(z,name,row,prefix+"-"+str(i))
    key=str(row["year"])+"-"+row["id"][:8]
    with ZipFile(src) as outer:
        nested=[m for m in outer.infolist() if m.filename.lower().endswith(".zip") and "__MACOSX" not in m.filename]
        if not nested:process(outer,key)
        for i,m in enumerate(nested):
            if member is not None and i!=member:continue
            prefix=key+"-"+str(i)
            with tempfile.TemporaryFile(dir=cache) as inner,outer.open(m) as stream:
                shutil.copyfileobj(stream,inner,1024*1024)
                with ZipFile(inner) as z:process(z,prefix)
    if not list(FOLDER.glob(key+"-*.json")):raise ValueError("Archive sans CityGML "+key)
    return row["id"]


if __name__=="__main__":
    cli=argparse.ArgumentParser()
    cli.add_argument("cache",type=Path);cli.add_argument("--workers",type=int,default=5)
    cli.add_argument("--years",type=int,nargs="+",default=[2009,2013,2016,2020])
    args=cli.parse_args();FOLDER.mkdir(exist_ok=True,parents=True)
    rows=json.loads((args.cache/"sources.json").read_text("utf8"))
    jobs=[];remaining=defaultdict(int)
    for row in rows:
        path=args.cache/(row["id"]+".zip")
        if row["year"] not in args.years or not path.is_file() or (FOLDER/(row["id"]+".ok")).exists():continue
        with ZipFile(path) as archive:
            nested=[m for m in archive.infolist() if m.filename.lower().endswith(".zip") and "__MACOSX" not in m.filename]
        members=list(range(len(nested))) or [None]
        remaining[row["id"]]=len(members)
        jobs.extend((args.cache,row,i) for i in members)
    errors=[]
    with ProcessPoolExecutor(args.workers) as pool:
        futures={pool.submit(process_one,j):j[1]["name"] for j in jobs}
        for fut in as_completed(futures):
            try:
                source=fut.result()
                remaining[source]-=1
                if remaining[source]==0:(FOLDER/(source+".ok")).touch()
            except Exception as e:errors.append(futures[fut]);print("ERREUR",futures[fut],repr(e),flush=True)
    if errors:sys.exit(1)
