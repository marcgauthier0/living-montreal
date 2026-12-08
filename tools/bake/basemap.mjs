// Bounded regional extract of the OpenFreeMap planet. Retain the ODbL credits in the map.
import Database from 'better-sqlite3';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const root='atlas/base';
mkdirSync(root,{recursive:true});
const metadata=root+'/source.json';
let template;
if(existsSync(metadata)){
  template=JSON.parse(readFileSync(metadata)).template;
}else{
  const tilejson=await (await fetch('https://tiles.openfreemap.org/backup_planet')).json();
  template=tilejson.tiles[0];
  writeFileSync(metadata,JSON.stringify({template,attribution:tilejson.attribution,coverage:[-74.01,45.37,-73.45,45.73]},null,2));
}
const x=(lon,z)=>Math.floor((lon+180)/360*2**z);
const y=(lat,z)=>Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z);
const packs=new Map();
function pack(z,col){
  const name=z<14?'overview':'detail-'+(col%4);
  if(!packs.has(name)){
    const db=new Database(root+'/'+name+'.mtiles');
    db.exec('CREATE TABLE IF NOT EXISTS tiles(z INTEGER,x INTEGER,y INTEGER,body BLOB,PRIMARY KEY(z,x,y)) WITHOUT ROWID');
    packs.set(name,db);
  }
  return packs.get(name);
}
const jobs=[];
for(let z=7; z<=14; z++){
  for(let i=x(-74.01,z);i<=x(-73.45,z);i++)for(let j=y(45.73,z);j<=y(45.37,z);j++){
    if(!pack(z,i).prepare('SELECT 1 FROM tiles WHERE z=? AND x=? AND y=?').get(z,i,j))jobs.push([z,i,j]);
  }
}
console.log(jobs.length+' regional tiles to fetch');
async function loadTile([z,x,y]){
  const url=template.replace('{z}',z).replace('{x}',x).replace('{y}',y);
  const r=await fetch(url,{signal:AbortSignal.timeout(45000)});
  if(!r.ok)throw Error('Tile HTTP '+r.status);
  const bytes=Buffer.from(await r.arrayBuffer());
  if(!bytes.length)throw Error('Empty base tile');
  pack(z,x).prepare('INSERT OR REPLACE INTO tiles VALUES(?,?,?,?)').run(z,x,y,gzipSync(bytes));
}
await Promise.all(Array.from({length:5},async()=>{
  for(let job; (job=jobs.shift());){
    let success=false;
    for(let attempt=0;attempt<3 && !success;attempt++){
      try{await loadTile(job);success=true;}catch(e){if(attempt===2)throw e;await new Promise(r=>setTimeout(r,1000*(attempt+1)));}
    }
  }
}));
for(const db of packs.values())db.close();
const font='Noto Sans Regular', dir='cities/montreal/static/glyphs/'+font;
mkdirSync(dir,{recursive:true});
for(const range of ['0-255','256-511','768-1023','8192-8447']){
  const res=await fetch('https://tiles.openfreemap.org/fonts/'+encodeURIComponent(font)+'/'+range+'.pbf');
  if(!res.ok)throw Error('Glyphs HTTP '+res.status);
  writeFileSync(dir+'/'+range+'.pbf',Buffer.from(await res.arrayBuffer()));
}
console.log('Montréal regional basemap ready.');
