// Each SQLite pack contains independently compressed MVT tiles for one public source.
import { readFileSync, existsSync, mkdirSync, renameSync, writeFileSync, rmSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import Database from 'better-sqlite3';
import geojsonvt from 'geojson-vt';
import vtpbf from 'vt-pbf';

const inputs = JSON.parse(readFileSync('cities/montreal/bake/atlas-inputs.json','utf8'));
inputs.lod2=['lod2'];
const folder = 'atlas';
mkdirSync(folder,{recursive:true});
const indexFile = folder+'/manifest.json';
const manifest = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile,'utf8')) : {};
const keys = process.argv.slice(2);
const west=-74.01, east=-73.45, south=45.37, north=45.73;
const xTile=(lon,z)=>Math.floor((lon+180)/360*2**z);
const yTile=(lat,z)=>Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z);
for(const [id,[key]] of Object.entries(inputs)){
  if(keys.length && !keys.includes(key)) continue;
  const file='.geo/atlas/normalized/'+key+'.json';
  if(!existsSync(file)) throw Error('Missing '+file);
  const data=JSON.parse(readFileSync(file,'utf8'));
  if(!data.features.length) throw Error('Empty layer '+id);
  const minzoom = key==='arrets' ? 15 : ['arbres','empreintes','canopee','lod2','mobilier-parcs','arceaux','parcometres'].includes(key) ? 12 : 8;
  const maxzoom = Math.max(minzoom,['empreintes','lod2'].includes(key) ? 14 : 13);
  const idx=new geojsonvt(data,{maxZoom:maxzoom,tolerance:1,indexMaxZoom:7,extent:4096,buffer:48});
  const tmp=folder+'/'+key+'.part',path=folder+'/'+key+'.mtiles';
  if(existsSync(tmp)) rmSync(tmp);
  const db=new Database(tmp);
  db.exec('PRAGMA journal_mode=OFF; CREATE TABLE tiles (z INTEGER,x INTEGER,y INTEGER,body BLOB,PRIMARY KEY(z,x,y)) WITHOUT ROWID');
  const insert=db.prepare('INSERT INTO tiles VALUES(?,?,?,?)');
  db.transaction(()=>{
    for(let z=minzoom;z<=maxzoom;z++){
      for(let x=xTile(west,z);x<=xTile(east,z);x++){
        for(let y=yTile(north,z);y<=yTile(south,z);y++){
          const tile=idx.getTile(z,x,y);
          if(tile?.features.length) insert.run(z,x,y,gzipSync(vtpbf.fromGeojsonVt({data:tile},{version:2})));
        }
      }
    }
  })();
  db.close();renameSync(tmp,path);
  manifest[key]={id,minzoom,maxzoom,count:data.features.length,geometry:data.features[0].geometry.type.replace('Multi',''),
    retrieved:new Date().toISOString().slice(0,10)};
  if(key==='internet-rues'){
    manifest[key].technologyCounts=Object.fromEntries(['fibre','cable'].map(tech=>
      [tech,data.features.filter(f=>f.properties[tech]===1).length]));
  }
  writeFileSync(indexFile+'.part',JSON.stringify(manifest,null,2)+'\n');
  renameSync(indexFile+'.part',indexFile);
  console.log(key,manifest[key].count);
}
