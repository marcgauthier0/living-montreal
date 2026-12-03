import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {open} from 'node:fs/promises';
import {join} from 'node:path';
import type {IncomingMessage,ServerResponse} from 'node:http';
import type {SurveyIndex,SurveyPack} from '../../../shared/photo-surveys.ts';
import {ROOT} from './load.ts';
import {BodyCache,Gate} from './guard.ts';

export const surveys:SurveyIndex=JSON.parse(readFileSync(join(ROOT,'atlas/photo-surveys.json'),'utf8'));
const packs=new Map(surveys.packs.map(p=>[p.key,p]));
const cache=new BodyCache(40e6), gate=new Gate(8,64);
const pending=new Map<string,Promise<Buffer>>();

async function readChunk(pack:SurveyPack,i:number){
  const chunk=pack.chunks[i],start=chunk[6],size=chunk[7];
  const folder=process.env.PHOTO_PACK_DIR||join(ROOT,'.geo/photo-atlas/packs');
  const name=pack.key+'-'+pack.sha.slice(0,12)+'.pack';
  let data:Buffer;
  try{
    const file=await open(join(folder,pack.key+'.pack'),'r').catch(e=>{
      if(e.code!=='ENOENT')throw e;
      return open(join(folder,name),'r');
    });
    try{
      data=Buffer.alloc(size);let position=0;
      while(position<size){
        const {bytesRead}=await file.read(data,position,size-position,start+position);
        if(!bytesRead)throw Error('Archive locale incomplète');
        position+=bytesRead;
      }
    }finally{await file.close();}
  }catch(e){
    if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;
    const url='https://github.com/marcgauthier0/living-montreal/releases/download/'+surveys.release+'/'+name;
    const upstream=await fetch(url,{headers:{Range:'bytes='+start+'-'+(start+size-1)},signal:AbortSignal.timeout(40000)});
    if(upstream.status!==206||upstream.headers.get('content-range')!=='bytes '+start+'-'+(start+size-1)+'/'+pack.size){
      await upstream.body?.cancel();throw Error('Plage photographique indisponible');
    }
    data=Buffer.from(await upstream.arrayBuffer());
  }
  if(data.length!==size||!createHash('sha256').update(data).digest('hex').startsWith(chunk[9]))throw Error('Tuile photographique invalide');
  return data;
}

export async function photoTile(req:IncomingMessage,res:ServerResponse,path:string){
  const match=/^\/api\/photo-surveys\/([a-z0-9-]+)\/(\d{1,5})-([0-9a-f]{24})\.glb$/.exec(path);
  const pack=match?packs.get(match[1]):undefined;
  const index=Number(match?.[2]),chunk=pack?.chunks[index];
  if(!match||!pack||!chunk||match[3]!==chunk[9]){res.writeHead(404).end();return;}
  let data=cache.get(path);
  if(!data){
    let job=pending.get(path);
    if(!job){
      job=gate.run(()=>readChunk(pack,index)).then(body=>{cache.set(path,body);return body;}).finally(()=>pending.delete(path));
      pending.set(path,job);
    }
    try{data=await job;}catch{res.writeHead(503,{'retry-after':'5','cache-control':'no-store'}).end();return;}
  }
  res.writeHead(200,{'content-type':'model/gltf-binary','content-encoding':'gzip','content-length':data.length,
    'cache-control':'public, max-age=31536000, immutable','x-content-type-options':'nosniff'});
  res.end(req.method==='HEAD'?undefined:data);
}
