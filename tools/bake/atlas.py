"""Normalize public Montréal data to WGS84 before tiling. Run from the repository root."""
import csv
import json
import math
import sys
import zipfile
from collections import Counter, defaultdict
from pathlib import Path
from datetime import datetime, timezone

import fiona
import ijson
import rasterio
from pyproj import Transformer
from shapely import force_2d, get_coordinates, to_geojson, transform, union_all
from shapely.geometry import box, mapping, shape

RAW = Path(".geo/atlas/raw")
OUT = Path(".geo/atlas/normalized")
OUT.mkdir(parents=True, exist_ok=True)
INPUTS = json.loads(Path("cities/montreal/bake/atlas-inputs.json").read_text("utf-8"))
WEST, SOUTH, EAST, NORTH = -74.01, 45.37, -73.45, 45.73
REGION = box(WEST, SOUTH, EAST, NORTH)
MTM = Transformer.from_crs(32188, 4326, always_xy=True)
POLYGONS = json.loads((RAW / "territoires").read_bytes())["features"]
CENTRES = {r["properties"]["NOM"]: shape(r["geometry"]).representative_point() for r in POLYGONS}

def number(v):
    try:
        return float(str(v).replace(",", "."))
    except (TypeError, ValueError):
        return math.nan

def point(x,y):
    x, y = number(x), number(y)
    if WEST <= x <= EAST and SOUTH <= y <= NORTH:
        return {"type":"Point","coordinates":[round(x,5),round(y,5)]}

def feature(g, name, value=""):
    return {"type":"Feature","properties":{"name":str(name or ""), "value":"" if value is None else str(value)},"geometry":g}

def read_csv(p):
    with p.open("rb") as b:
        try:
            b.read(50000).decode("utf-8-sig")
            encoding = "utf-8-sig"
        except UnicodeDecodeError:
            encoding = "cp1252"
    with p.open(encoding=encoding,errors="replace",newline="") as f:
        yield from csv.DictReader(f)

def features(p):
    with p.open("rb") as f:
        yield from ijson.items(f,"features.item",use_float=True)

def first(props, keys):
    for k in keys.split("|"):
        v = props.get(k)
        if v is not None and v != "":
            return str(v)
    return ""

def trimmed(g, tolerance=0):
    if not g: return None
    obj = force_2d(shape(g))
    if obj.is_empty or not REGION.intersects(obj): return None
    if not REGION.covers(obj): obj = obj.intersection(REGION)
    if tolerance: obj = obj.simplify(tolerance)
    if obj.is_empty or obj.geom_type=="GeometryCollection": return None
    return json.loads(to_geojson(obj))

def csv_point(r):
    return point(first(r,"Longitude|longitude|LONGITUDE|LOC_LONG|CoordonneeLongitude"),
                 first(r,"Latitude|latitude|LATITUDE|LOC_LAT|CoordonneeLatitude"))

def street_segments():
    for r in read_csv(RAW/"segments-routiers-de-collecte-des-temps-de-parcours"):
        a,b=point(r["SrcLongitude"],r["SrcLatitude"]),point(r["DestLongitude"],r["DestLatitude"])
        if a and b:
            yield r,{"type":"LineString","coordinates":[a["coordinates"],b["coordinates"]]}

def unpack(p, suffixes):
    directory=OUT.parent/"extract"/p.name
    with zipfile.ZipFile(p) as z:
        for n in z.namelist():
            if n.endswith("/") or not any(n.lower().endswith(s.lower()) for s in suffixes): continue
            dest=(directory/n).resolve()
            if not dest.is_relative_to(directory.resolve()): raise ValueError(n)
            if not dest.exists(): z.extract(n,directory)
    return directory

def native(id,p):
    if id=="empreintes":
        folder=unpack(p,["TOIT."+x for x in ["shp","shx","dbf","prj"]])
        with fiona.open(next(folder.glob("*TOIT.shp"))) as s:
            proj=Transformer.from_crs(s.crs,4326,always_xy=True)
            for r in s:
                g=transform(force_2d(shape(r.geometry)),proj.transform,interleaved=False)
                yield feature(mapping(g),"Toit municipal","Empreinte du relevé 2016")
    elif id=="inondations":
        with zipfile.ZipFile(p) as z:
            # The FileGDB is a directory whose internal files have multiple extensions.
            folder=unpack(p,[Path(n).suffix for n in z.namelist() if not n.endswith("/")])
        db=next(folder.glob("*.gdb"))
        for layer in fiona.listlayers(db):
            with fiona.open(db, layer=layer) as s:
                if not s.crs or "Polygon" not in s.schema["geometry"]:continue
                proj=Transformer.from_crs(s.crs,4326,always_xy=True)
                bounds=Transformer.from_crs(4326,s.crs,always_xy=True).transform_bounds(*REGION.bounds)
                for r in s.filter(bbox=bounds):
                    g=trimmed(mapping(transform(force_2d(shape(r.geometry)),proj.transform,interleaved=False)),.00003)
                    if g:yield feature(g,layer,"Zone cartographiée · consulter le millésime officiel")
    elif id=="surface":
        folder=unpack(p,[".tif"])
        with rasterio.open(next(folder.rglob("*.tif"))) as ds:
            w,h=120,120
            a=ds.read(1,out_shape=(h,w),resampling=rasterio.enums.Resampling.average,masked=True)
            tr=ds.transform*ds.transform.scale(ds.width/w,ds.height/h)
            proj=Transformer.from_crs(ds.crs,4326,always_xy=True)
            for j in range(h):
                for i in range(w):
                    if a.mask is not False and bool(a.mask[j,i]):continue
                    xy=proj.transform(*(tr*(i+.5,j+.5)))
                    g=point(*xy)
                    if g:yield feature(g,"Altitude de surface",f"{a[j,i]:.1f} m · moyenne de cellule, 2015")
    elif id=="canopee":
        with zipfile.ZipFile(p) as z, z.open(next(n for n in z.namelist() if n.endswith(".geojson"))) as f:
            for r in ijson.items(f,"features.item",use_float=True):
                polygon=shape(r["geometry"]).simplify(2.5)
                g=trimmed(mapping(transform(polygon,MTM.transform,interleaved=False)))
                if g:yield feature(g,"Couvert arboré","Canopée 2019")

def convert(id,p,fields):
    name_key, value_key=(list(fields)+["",""])[:2]
    if id=="arrets":
        # Physical stop signs only. Supplementary plates, advance warnings and bus stops have other codes.
        codes={"RA-A","RA-A-3","RA-A-4","RA-A-1O","RA-A-0","ANJ-33","OUT-PR-19","SLR-RA-HDC"}
        seen=set()
        for r in read_csv(p):
            sign=r["PANNEAU_ID_PAN"]
            if not sign or sign in seen or r["DESCRIPTION_REP"]!="Réel" or r["CODE_RPA"] not in codes:continue
            g=csv_point(r)
            if g:
                seen.add(sign)
                label="Arrêt · voie cyclable" if r["CODE_RPA"]=="RA-A-0" else "Panneau d’arrêt"
                yield feature(g,label,r["NOM_ARROND"]+" · "+r["CODE_RPA"])
    elif id=="collisions-2021":
        cells=Counter()
        for r in read_csv(p):
            if r["AN"]!="2021" or not csv_point(r):continue
            x,y=number(r["LOC_X"]),number(r["LOC_Y"])
            if math.isfinite(x) and math.isfinite(y):cells[math.floor(x/500),math.floor(y/500)]+=1
        for (x,y),n in sorted(cells.items()):
            cell=box(x*500,y*500,(x+1)*500,(y+1)*500)
            g=trimmed(mapping(transform(cell,MTM.transform,interleaved=False)))
            if g:
                record=feature(g,"Collisions · 2021",str(n)+" · 500 m × 500 m")
                record["properties"]["count"]=n
                yield record
    elif id=="parcometres":
        for r in read_csv(p):
            g=point(r["nLongitude"],r["nLatitude"])
            if g and r["sStatut"]=="A":yield feature(g,r["sNomRue"],"№ "+r["nNoBorne"])
    elif id=="arceaux":
        for r in read_csv(p):
            g=point(r["LONG"],r["LAT"])
            if g and r["STATUT"]=="Actif":yield feature(g,r["MARQ"] or r["ELEMENT"],r["PARC"])
    elif id=="mobilier-parcs":
        for r in features(p):
            a=r["properties"]
            if a.get("Actif")!="O":continue
            g=trimmed(r["geometry"])
            if g:yield feature(g,a["ElementDes"],a["Nom_parc"])
    elif id=="internet":
        folder=unpack(p,["ISP_Hex_FSI."+ext for ext in ("SHP","SHX","DBF","PRJ")])
        labels={"Fibre to the home":"fibre jusqu’au domicile","Coaxial Cable":"câble coaxial","DSL":"DSL"}
        coverage=defaultdict(set)
        geometry={}
        territory=union_all([shape(r["geometry"]) for r in POLYGONS])
        with fiona.open(folder/"ISP_Hex_FSI.SHP") as s:
            project=Transformer.from_crs(s.crs,4326,always_xy=True)
            bounds=Transformer.from_crs(4326,s.crs,always_xy=True).transform_bounds(*REGION.bounds)
            for row in s.filter(bbox=bounds):
                attrs=row.properties
                tech=labels.get(attrs["Technology"])
                key=attrs["HEXuid_HEX"]
                if not tech:continue
                coverage[key].add(tech)
                if key not in geometry:
                    geometry[key]=transform(shape(row.geometry),project.transform,interleaved=False).intersection(territory)
        for key,tech in sorted(coverage.items()):
            cell=geometry[key]
            if cell.geom_type in ("Polygon","MultiPolygon") and cell.area>0:
                yield feature(mapping(cell),"Couverture Internet · "+key,", ".join(sorted(tech))+" · technologies déclarées dans la maille de 25 km²")
    elif id in ("regards","puisards","hydrants"):
        # Municipal X/Y are metres in MTM zone 8. Count existing assets once per grid cell.
        counts=Counter()
        for row in read_csv(p):
            if row.get("STATUT_ACTIF")!="EXISTANT" or not csv_point(row):continue
            x,y=(number(row.get("COORDONNEE_SPATIALE_"+axis)) for axis in ("X","Y"))
            if math.isfinite(x) and math.isfinite(y):counts[math.floor(x/250),math.floor(y/250)]+=1
        label={"regards":"regards d’égout","puisards":"puisards","hydrants":"bornes d’incendie"}[id]
        for (x,y),n in sorted(counts.items()):
            g=point(*MTM.transform((x+.5)*250,(y+.5)*250))
            if g:yield feature(g,f"{n} {label}","Inventaire municipal · maille de 250 m")
    elif id=="electricite-batiments":
        aliases={"CDN - NDG":"Côte-des-Neiges-Notre-Dame-de-Grâce","Sud-Ouest":"Le Sud-Ouest",
                 "Plateau Mont-Royal":"Le Plateau-Mont-Royal","RDP - PAT":"Rivière-des-Prairies-Pointe-aux-Trembles",
                 "Rosemont - Petite-Patrie":"Rosemont-La Petite-Patrie"}
        groups=defaultdict(list)
        for row in read_csv(p):
            area=row["Arrondissement"]
            name=aliases.get(area,area.replace(" - ","-"))
            if name not in CENTRES:raise ValueError("Arrondissement énergétique inconnu : "+area)
            gj=number(row["Electricite (GJ)"])
            if math.isfinite(gj):groups[name].append(gj)
        for area in POLYGONS:
            name=area["properties"]["NOM"]
            if name in groups:
                values=groups[name]
                yield feature(area["geometry"],name,f"{sum(values):,.0f} GJ d’électricité · {len(values)} déclarations municipales en 2023".replace(","," "))
    elif id=="recharges2025":
        stations=defaultdict(dict)
        for row in read_csv(p):
            g=csv_point(row);month=row["mois"].strip().lower();n=number(row["NOMBRE DE RECHARGE"])
            if g and month and math.isfinite(n):
                stations[(row["Borne"],*g["coordinates"])][month]=int(n)
        for (station,x,y),months in sorted(stations.items()):
            yield feature(point(x,y),"Recharge · "+station,f"{sum(months.values())} recharges en 2025 · {len(months)} mois renseignés")
    elif id in ("aqueduc-reparations","fontaines"):
        for row in read_csv(p):
            g=csv_point(row)
            if g:yield feature(g,first(row,name_key),first(row,value_key))
    elif id=="internet-rues":
        territory=union_all([shape(r["geometry"]) for r in POLYGONS])
        for road in json.loads(p.read_bytes()):
            coords=[list(map(float,pair.split(","))) for pair in road["coords"].split()]
            if len(coords)<2:continue
            line=shape({"type":"LineString","coordinates":coords}).intersection(territory)
            if line.is_empty or line.geom_type not in ("LineString","MultiLineString"):continue
            tech=", ".join(t for key,t in [("fibre","fibre"),("cable","câble coaxial")] if road[key])
            item=feature(mapping(line),"Desserte · segment "+str(road["id"]),tech+" · disponibilité déclarée sur ce tronçon")
            item["properties"].update(fibre=int(road["fibre"]),cable=int(road["cable"]))
            yield item
    elif id=="electricite":
        with fiona.open(p,layer="carto_ser_ele_tel_aerien") as src:
            project=Transformer.from_crs(src.crs,4326,always_xy=True)
            for row in src:
                geom=trimmed(mapping(transform(force_2d(shape(row.geometry)),project.transform,interleaved=False)))
                if geom:yield feature(geom,"Ligne de transport électrique","Tracé aérien symbolique · compilation municipale 2020")
    elif id=="eau-voirie":
        for row in features(p):
            props=row["properties"]
            systems=[name for column,name in [("EP_NB_CND","eau potable"),("EU_NB_CND","eaux usées"),("EPL_NB_CND","eaux pluviales")] if (props.get(column) or 0)>0]
            geom=trimmed(row["geometry"]) if systems else None
            if geom:yield feature(geom,props.get("RUE"),"Réseaux associés au tronçon de rue · "+", ".join(systems)+" · plan 2023–2027")
    elif id in ("empreintes","inondations","surface","canopee"):
        yield from native(id,p)
    elif id in ("segments","trajets2019"):
        totals=defaultdict(lambda:[0,0.])
        if id=="trajets2019":
            for r in read_csv(p):
                value=number(r["TravelTime_s"])
                if math.isfinite(value) and value>=0:
                    acc=totals[r["LinkId"]];acc[0]+=1;acc[1]+=value
        for r,g in street_segments():
            n,seconds=totals[r["LinkID"]]
            if id=="segments" or n:
                info=f"{seconds/n:.0f} s en moyenne · {n:,} passages en 2019" if n else r["LinkID"]
                yield feature(g,r["LinkName"],info+" · liaison entre capteurs")
    elif id in ("sim","appels311","permis","tournages"):
        counts=Counter()
        if id in ("permis","sim"):
            rows=(r["properties"] for r in features(p))
        else:rows=read_csv(p)
        for r in rows:
            if id=="tournages":
                key=r["Arrondissement"].strip()
                counts[key]+=1
            else:
                g=csv_point(r)
                if g:
                    x,y=g["coordinates"];counts[(math.floor(x*100),math.floor(y*100))]+=1
        for k,n in counts.items():
            if id=="tournages":
                center=CENTRES.get(k)
                if center:yield feature(point(center.x,center.y),k,f"{n} permis · saison 2026")
            else:
                label={"sim":"Interventions passées","appels311":"Requêtes 311","permis":"Permis de construction"}[id]
                yield feature(point((k[0]+.5)/100,(k[1]+.5)/100),label,f"{n:,} dans la maille de 0,01° · cumul du fichier")
    elif id in ("comptages","compteurs","qualo","gel"):
        latest={}
        for row in read_csv(p) if id=="compteurs" else features(p):
            r=row.get("properties",row)
            if id=="compteurs":
                key=r["instance"];t=r["periode"];g=csv_point(r);name=r["rue_1"]+" / "+r["rue_2"];v=r["volume"]+" passages"
            elif id=="comptages":
                key=r["Id_Intersection"];t=r["Date"]+" "+r["Periode"];g=row["geometry"];name=r["Nom_Intersection"]
                v=str(sum(r.get("Approche_"+s) or 0 for s in ["Nord","Sud","Est","Ouest"]))+" · "+str(r["Description_Code_Banque"])
            elif id=="qualo":
                key=r["point_echantillonnage"];t=r.get("date_heure") or "";g=row["geometry"];name=r["nom"]
                v="Coliformes fécaux : "+str(r.get("signe") or "")+str(r.get("coliformes_fecaux") if r.get("coliformes_fecaux") is not None else "non renseigné")
            else:
                key=r["station_id"];t=r["date_texte"];g=row["geometry"];name=r["statio_nom"];v="Gel : "+str(r["prof_gel"])+" "+str(r["unit_gel"])
            if g and (key not in latest or t>latest[key][0]):
                latest[key]=t,feature(g,name,str(v)+" · "+t)
        for t,r in latest.values():
            g=trimmed(r["geometry"])
            if g: yield {**r,"geometry":g}
    elif id=="lidar":
        for r in read_csv(p):
            tile=r["tuile_lidar"];x,y=[int(k)*1000 for k in tile.split("-")]
            g=trimmed(mapping(transform(box(x,y,x+1000,y+1000),MTM.transform,interleaved=False)))
            if g:yield feature(g,tile,"Index du relevé LiDAR 2015")
    elif id in ("culture","rsqa","arbres","stations-eau","oeuvres"):
        rows=json.loads(p.read_bytes()) if id=="oeuvres" else read_csv(p)
        for r in rows:
            g=csv_point(r)
            if not g:continue
            yield feature(g,first(r,name_key or "Essence_fr|nom"),first(r,value_key or "ARROND_NOM|cours_eau"))
    else:
        for r in features(p):
            a=r["properties"]
            g=trimmed(r["geometry"],.00001)
            if not g and id=="stationnements" and a.get("X") and a.get("Y"):
                g=point(*MTM.transform(number(a["X"]),number(a["Y"])))
            if g: yield feature(g,first(a,name_key),first(a,value_key))

def run(slug):
    key,*fields=INPUTS[slug]
    p=RAW/slug
    target=OUT/(key+".json")
    temp=target.with_suffix(".part")
    count=0
    with temp.open("w",encoding="utf-8") as f:
        f.write('{"type":"FeatureCollection","features":[')
        for r in convert(key,p,fields):
            if not r["geometry"]:continue
            if count:f.write(",")
            json.dump(r,f,separators=(",",":"),ensure_ascii=False,allow_nan=False)
            count+=1
        f.write("]}")
    temp.replace(target)
    print(key,count,flush=True)

if __name__=="__main__":
    for slug in sys.argv[1:] or INPUTS:
        run(slug)
