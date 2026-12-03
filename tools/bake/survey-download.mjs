// Fetch the official CityGML vintages. Keep original ZIPs in a separate build cache.
import fs from 'node:fs';
import path from 'node:path';
import {pipeline} from 'node:stream/promises';
const dirs=['maquette-numerique-batiments-citygml-lod2-avec-textures','maquette-numerique-plateau-mont-royal-batiments-lod2-avec-textures','batiment-3d-2016-maquette-citygml-lod2-avec-textures2','batiments-3d-2020-maquette-lod2-avec-textures'];
const cache=process.argv[2]||'.geo/photo-atlas/raw';
fs.mkdirSync(cache,{recursive:true});
const records=[];
for(const [i,slug] of dirs.entries()){
  const r=await fetch('https://donnees.montreal.ca/api/3/action/package_show?id='+slug);
  if(!r.ok)throw Error(r.status+' '+slug);
  const {result}=await r.json();
  for(const {id,url,name,format} of result.resources){
    if(format?.toUpperCase()==='GML')records.push({id,url,name,year:[2009,2013,2016,2020][i],slug});
  }
}
fs.writeFileSync(path.join(cache,'sources.json'),JSON.stringify(records,null,2));
const queue=[...records].sort((a,b)=>Number(!a.name.includes('VM04'))-Number(!b.name.includes('VM04'))||a.year-b.year);
let bytes=0;
await Promise.all(Array.from({length:5},async()=>{
  for(let row;(row=queue.shift());){
    const dest=path.join(cache,row.id+'.zip');
    if(fs.existsSync(dest))continue;
    for(let attempt=1;attempt<=4;attempt++){
      try{
        const offset=fs.existsSync(dest+'.part')?fs.statSync(dest+'.part').size:0;
        const res=await fetch(row.url,{headers:offset?{Range:'bytes='+offset+'-'}:{},signal:AbortSignal.timeout(900000)});
        if(!res.ok)throw Error('HTTP '+res.status);
        const append=offset>0 && res.status===206;
        if(append&&!res.headers.get('content-range')?.startsWith('bytes '+offset+'-'))throw Error('Invalid range');
        const expected=Number(res.headers.get('content-length'));
        await pipeline(res.body,fs.createWriteStream(dest+'.part',{flags:append?'a':'w'}));
        const size=fs.statSync(dest+'.part').size;
        if(expected && size!==expected+(append?offset:0))throw Error('Incomplete ZIP');
        fs.renameSync(dest+'.part',dest);bytes+=size;
        console.log(row.year,row.name,size,Math.round(bytes/1e6)+' MB');break;
      }catch(e){
        if(attempt===4){console.error(row.name,e.message);process.exitCode=1;}
        else await new Promise(done=>setTimeout(done,1000*attempt));
      }
    }
  }
}));
