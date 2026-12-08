import {readFileSync,writeFileSync} from 'node:fs';
import {rename} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {gzipSync} from 'node:zlib';
import Database from 'better-sqlite3';

// Keep the complete street shapes and shared endpoints for matching permit cross streets.
const roads=JSON.parse(readFileSync('.geo/atlas/raw/geobase','utf8')).features;
const lines=roads.filter(f=>f.geometry?.type==='LineString'&&f.properties.ODONYME)
  .map(f=>[f.properties.ODONYME.trim(),f.geometry.coordinates.map(([x,y])=>[Math.round(x*1e6),Math.round(y*1e6)])]);
writeFileSync('atlas/street-network.json.gz',gzipSync(JSON.stringify(lines),{level:9}));

const box=[-74.22,45.23,-73.22,45.87];
const tileX=(lon,z)=>Math.floor((lon+180)/360*2**z);
const tileY=(lat,z)=>Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z);
const tiles=[];
for(let z=6;z<=12;z++)for(let x=tileX(box[0],z);x<=tileX(box[2],z);x++)
  for(let y=tileY(box[3],z);y<=tileY(box[1],z);y++)tiles.push([z,x,y]);
const db=new Database('atlas/relief.part');
db.exec('DROP TABLE IF EXISTS tiles; CREATE TABLE tiles(z INTEGER,x INTEGER,y INTEGER,body BLOB,PRIMARY KEY(z,x,y)) WITHOUT ROWID');
const insert=db.prepare('INSERT INTO tiles VALUES(?,?,?,?)');
const count=tiles.length;
async function worker(){
  while(tiles.length){
    const [z,x,y]=tiles.pop();
    const url='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+[z,x,y].join('/')+'.png';
    for(let attempt=0;;attempt++){
      try{
        const response=await fetch(url,{signal:AbortSignal.timeout(30000)});
        if(!response.ok)throw Error(url+' HTTP '+response.status);
        const data=Buffer.from(await response.arrayBuffer());
        if(data.readUInt32BE(0)!==0x89504e47)throw Error('Invalid elevation tile');
        insert.run(z,x,y,data);break;
      }catch(e){if(attempt===2)throw e;}
    }
  }
}
await Promise.all(Array.from({length:6},worker));db.close();
for(let i=0;;i++){
  try{await rename('atlas/relief.part','atlas/relief.mtiles');break;}
  catch(e){if(e.code!=='EBUSY'||i>=5)throw e;await delay(300);}
}
console.log(lines.length+' street segments, '+count+' terrain tiles');
