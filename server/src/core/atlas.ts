import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ServerResponse } from 'node:http';
import Database from 'better-sqlite3';
import { ROOT } from './load.ts';

export interface TileLayer { id: string; minzoom: number; maxzoom: number; count: number; geometry: string; retrieved: string }
export const atlas: Record<string,TileLayer> = JSON.parse(readFileSync(join(ROOT,'atlas/manifest.json'),'utf8'));
const packs = new Map<string, Database.Database>();
export function serveTile(path: string, res: ServerResponse) {
  const m = /^\/atlas\/([a-z0-9-]+)\/(\d{1,2})\/(\d{1,6})\/(\d{1,6})\.(pbf|png)$/.exec(path);
  const dem=m?.[1]==='relief';
  const layer = dem?{minzoom:6,maxzoom:12}:m?.[1]==='osm' ? {minzoom:7,maxzoom:14} : m && Object.hasOwn(atlas,m[1]) ? atlas[m[1]] : undefined;
  if (!m || !layer || dem!==(m[5]==='png')) { res.writeHead(404).end(); return; }
  const [,name,z,x,y] = m;
  if (+z<layer.minzoom || +z>layer.maxzoom || +x>=2**+z || +y>=2**+z) { res.writeHead(404).end(); return; }
  const file = name==='osm' ? 'base/'+(+z<14?'overview':'detail-'+(+x%4)) : name;
  let db=packs.get(file);
  if(!db){db=new Database(join(ROOT,'atlas',file+'.mtiles'),{readonly:true,fileMustExist:true});packs.set(file,db);}
  const row=db.prepare('SELECT body FROM tiles WHERE z=? AND x=? AND y=?').get(+z,+x,+y) as {body:Buffer}|undefined;
  const headers={'cache-control':'public, max-age=3600','content-type':dem?'image/png':'application/vnd.mapbox-vector-tile'};
  if(!row){res.writeHead(204,headers).end();return;}
  res.writeHead(200,{...headers,...(dem?{}:{'content-encoding':'gzip'}),'content-length':row.body.length}).end(row.body);
}
