// Download the catalogue inputs once. The raw sources stay outside Git.
import { readFile, mkdir, rename, stat } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {downloadRoads} from '../../cities/montreal/bake/internet-routes.mjs';
const catalog = JSON.parse(await readFile('cities/montreal/registry/catalogue-montreal.json', 'utf8'));
const extras = {
  territoires: 'https://donnees.montreal.ca/dataset/9797a946-9da8-41ec-8815-f6b276dec7e9/resource/e18bfd07-edc8-4ce8-8a5a-3b617662a794/download/limites-administratives-agglomeration.geojson',
  comptages: 'https://donnees.montreal.ca/dataset/584de76b-13b9-47ea-af12-0c37b8eb5de5/resource/7c521d09-7e84-4759-856e-b5a04b95330a/download/comptages_vehicules_cyclistes_pietons.geojson',
};
const ids = process.argv.slice(2);
const selected = ids.length ? ids : Object.keys(JSON.parse(await readFile('cities/montreal/bake/atlas-inputs.json','utf8')));
const folder = '.geo/atlas/raw';
await mkdir(folder,{recursive:true});
async function download(id) {
  const path = folder + '/' + id;
  if (await stat(path).catch(()=>null)) return;
  if(id==='desserte-rues-isde'){await downloadRoads(path);return;}
  const url = extras[id] ?? catalog.find(r=>r.id===id)?.endpoint;
  if (!url) throw Error('Aucune ressource pour ' + id);
  const r = await fetch(url,{signal:AbortSignal.timeout(900000)});
  if (!r.ok || !r.body) throw Error(id+' HTTP '+r.status);
  await pipeline(Readable.fromWeb(r.body),createWriteStream(path+'.part'));
  await rename(path+'.part',path);
  console.log(id, (await stat(path)).size);
}
const pending = [...selected];
await Promise.all(Array.from({length:4}, async()=>{
  while(pending.length) { const id=pending.shift(); try{await download(id)}catch(e){console.error(id,e.message);process.exitCode=1;} }
}));
