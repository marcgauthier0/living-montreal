import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import type {LineString} from 'geojson';

type XY=[number,number];
type Edge={coords:XY[];a:string;b:string;length:number};
type Graph=Map<string,Map<string,Edge[]>>;
const name=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const metres=(a:XY,b:XY)=>Math.hypot((a[0]-b[0])*0.078,(a[1]-b[1])*0.111);
let network:Graph;
function streets():Graph{
  if(network)return network;
  const rows:[string,XY[]][]=JSON.parse(gunzipSync(readFileSync(new URL('../../../atlas/street-network.json.gz',import.meta.url))).toString());
  const all:Graph=new Map();
  for(const [label,coords] of rows){
    if(coords.length<2)continue;
    const key=name(label),nodes=all.get(key)??new Map<string,Edge[]>();
    all.set(key,nodes);
    const a=coords[0].join(','),b=coords.at(-1)!.join(',');
    const edge={a,b,coords,length:coords.reduce((sum,p,i)=>sum+(i?metres(coords[i-1],p):0),0)};
    for(const node of [a,b]){const links=nodes.get(node)??[];links.push(edge);nodes.set(node,links);}
  }
  network=all;return all;
}

/** Follow only the named street between its two published cross streets.
 * Disconnected, ambiguous and substantially different-length matches stay point-only. */
export function permitSection(street:string,from:string,to:string,length:number,lon:number,lat:number):LineString|undefined{
  if(!street||!from||!to||!(length>0)||length>5000)return;
  const graph=streets(),road=graph.get(name(street)),starts=graph.get(name(from)),ends=graph.get(name(to));
  if(!road||!starts||!ends||starts===ends)return;
  const anchor:XY=[lon*1e6,lat*1e6],matches:{coords:XY[];error:number}[]=[];
  const tolerance=Math.max(20,length*.16);
  function walk(node:string,path:XY[],visited:Set<string>,distance:number){
    if(path.length&&ends!.has(node)){
      const error=Math.abs(distance-length);
      if(error<=tolerance)matches.push({coords:path,error});
      return;
    }
    for(const edge of road!.get(node)??[]){
      const forward=edge.a===node,next=forward?edge.b:edge.a;
      if(visited.has(next)||distance+edge.length>length+tolerance||matches.length>12)continue;
      const coords=forward?edge.coords:[...edge.coords].reverse();
      visited.add(next);walk(next,path.concat(path.length?coords.slice(1):coords),visited,distance+edge.length);visited.delete(next);
    }
  }
  for(const node of road.keys()){
    if(!starts.has(node)||ends.has(node)||metres(node.split(',').map(Number) as XY,anchor)>length+500)continue;
    walk(node,[],new Set([node]),0);
  }
  matches.sort((a,b)=>a.error-b.error);
  const [best,other]=matches;
  // A divided cross street can intersect twice. Use the published length only
  // when it clearly identifies one of the two paths sharing an endpoint.
  if(!best||other&&!(matches.length===2&&best.error<Math.max(2,length*.015)&&other.error-best.error>5&&
    [0,-1].some(i=>best.coords.at(i)!.join(',')===other.coords.at(i)!.join(','))))return;
  return {type:'LineString',coordinates:best.coords.map(([x,y])=>[x/1e6,y/1e6])};
}
