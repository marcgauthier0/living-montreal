// Upload complete local packs to the GitHub release. Assets are immutable by content.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const tag='photos-montreal-v1',repo='marcgauthier0/living-montreal';
const packs='.geo/photo-atlas/packs',stage='release/photo-surveys';
fs.mkdirSync(stage,{recursive:true});
const gh=(...args)=>execFileSync('gh',args,{encoding:'utf8',maxBuffer:8e6}).trim();
const id=gh('release','view',tag,'--repo',repo,'--json','databaseId','--jq','.databaseId');
const assets=gh('api','--paginate','repos/'+repo+'/releases/'+id+'/assets?per_page=100','--jq','.[] | [.name,.size,.state] | @tsv');
const uploaded=new Set(assets.split('\n').filter(s=>s.endsWith('\tuploaded')).map(s=>s.split('\t').slice(0,2).join(':')));
const pending=[];
function flush(){
  if(!pending.length)return;
  gh('release','upload',tag,...pending,'--repo',repo);
  console.log('Téléversé',pending.map(p=>path.basename(p)).join(' '));pending.length=0;
}
const index=JSON.parse(fs.readFileSync('atlas/photo-surveys.json','utf8'));
for(const {key,sha,size} of index.packs){
  const file=path.join(packs,key+'.pack'),stat=fs.statSync(file);
  const hash=createHash('sha256');
  for await(const block of fs.createReadStream(file))hash.update(block);
  if(hash.digest('hex')!==sha||size!==stat.size)throw Error('Archive modifiée depuis l’indexation : '+key);
  const name=key+'-'+sha.slice(0,12)+'.pack';
  if(uploaded.has(name+':'+stat.size))continue;
  const asset=path.join(stage,name);
  if(!fs.existsSync(asset))fs.linkSync(file,asset);
  pending.push(asset);
  if(pending.length===5)flush();
}
flush();
