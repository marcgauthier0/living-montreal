"""Read only CityGML members of Montréal's LOD2 archives using HTTP range requests."""
import io
import json
import os
import shutil
import sys
import zipfile
from pathlib import Path
from urllib.request import Request, urlopen
from concurrent.futures import ThreadPoolExecutor

class RemoteArchive(io.RawIOBase):
    def __init__(self, url):
        self.url=url
        with urlopen(Request(url,headers={"Range":"bytes=0-0"}),timeout=90) as response:
            self.size=int(response.headers["Content-Range"].split("/")[-1])
            self.url=response.geturl()
        self.pos=0
    def tell(self):return self.pos
    def seek(self,offset,whence=0):
        self.pos=max(0,offset+(self.pos if whence==1 else self.size if whence==2 else 0))
        return self.pos
    def seekable(self):return True
    def read(self,n=-1):
        end=self.size if n<0 else min(self.size,self.pos+n)
        if end<=self.pos:return b""
        with urlopen(Request(self.url,headers={"Range":f"bytes={self.pos}-{end-1}"}),timeout=90) as response:
            if response.status!=206:raise IOError("HTTP range required")
            data=response.read()
        if len(data)!=end-self.pos:raise IOError("Incomplete ZIP range")
        self.pos=end
        return data

def fetch(resource):
    key=resource["id"]
    dest=Path(".geo/atlas/gml")/key
    dest.mkdir(parents=True,exist_ok=True)
    if (dest/"complete").exists():return
    archive=RemoteArchive(resource["url"])
    with zipfile.ZipFile(archive) as z:
        import struct
        import tempfile
        import zlib
        for i,m in enumerate(z.infolist()):
            if not m.filename.lower().endswith(".zip"):continue
            marker=dest/f"{i}.ok"
            if marker.exists():continue
            archive.seek(m.header_offset)
            head=archive.read(30)
            length,extra=struct.unpack_from("<HH",head,26)
            start=m.header_offset+30+length+extra
            request=Request(archive.url,headers={"Range":f"bytes={start}-{start+m.compress_size-1}"})
            with tempfile.TemporaryFile(dir=dest) as inner, urlopen(request,timeout=120) as src:
                if src.status!=206:raise IOError("HTTP range required")
                decomp=zlib.decompressobj(-15) if m.compress_type==8 else None
                while chunk:=src.read(1024*1024):
                    inner.write(decomp.decompress(chunk) if decomp else chunk)
                if inner.tell()!=m.file_size:raise IOError("Incomplete member")
                with zipfile.ZipFile(inner) as tile:
                    xml=[e for e in tile.infolist() if e.filename.lower().endswith((".gml",".citygml"))]
                    if not xml:
                        raise ValueError("Aucune géométrie CityGML dans "+m.filename)
                    for j,e in enumerate(xml):
                        part=dest/f"{i}-{j}.part"
                        with tile.open(e) as data,part.open("wb") as target:shutil.copyfileobj(data,target)
                        part.replace(dest/f"{i}-{j}.gml")
                marker.touch()
                print(m.filename,len(xml),flush=True)
        if list(dest.glob("*.gml")):(dest/"complete").touch()

if __name__=="__main__":
    url="https://donnees.montreal.ca/api/3/action/package_show?id=batiments-3d-2020-maquette-lod2-avec-textures"
    with urlopen(url,timeout=30) as response: rows=json.load(response)["result"]["resources"]
    selected=[r for r in rows if "_GML_" in r["name"].upper()]
    with ThreadPoolExecutor(max_workers=3) as pool:list(pool.map(fetch,selected))
