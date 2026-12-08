// Public viewport service used by ISDE's National Broadband Map. It requests smaller
// bounds with zoomRequired where the street network is dense.
import {writeFile,rename} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {readFileSync} from 'node:fs';
const {bounds}=JSON.parse(readFileSync(new URL('../city.json',import.meta.url),'utf8'));
export const roadService='https://ised-isde.canada.ca/app/scr/sittibc/web/api/roadSegment';

async function query(cell){
  const [west,south,east,north]=cell;
  // The official map sends east as minLong and west as maxLong.
  const url=new URL(roadService);
  url.search=new URLSearchParams({minLat:south,maxLat:north,minLong:east,maxLong:west,browserType:'Chrome'});
  for(let attempt=0;;attempt++){
    try{
      const response=await fetch(url,{signal:AbortSignal.timeout(45000)});
      if(!response.ok)throw Error('HTTP '+response.status);
      const data=await response.json();
      if(!data.zoomRequired&&!Array.isArray(data.mapMarkers))throw Error('Réponse ISDE inconnue');
      return data;
    }catch(error){if(attempt>=2)throw error;await delay(1200*(attempt+1));}
  }
}

export async function downloadRoads(path){
  const queue=[],segments=new Map();
  for(let x=0;x<6;x++)for(let y=0;y<4;y++){
    const dx=(bounds.east-bounds.west)/6,dy=(bounds.north-bounds.south)/4;
    queue.push([bounds.west+x*dx,bounds.south+y*dy,bounds.west+(x+1)*dx,bounds.south+(y+1)*dy]);
  }
  async function work(){
    while(queue.length){
      const cell=queue.shift(),[w,s,e,n]=cell,data=await query(cell);
      if(data.zoomRequired){
        if(e-w<0.001)throw Error('Densité excédant la limite du service ISDE');
        const x=(w+e)/2,y=(s+n)/2;
        queue.push([w,s,x,y],[x,s,e,y],[w,y,x,n],[x,y,e,n]);continue;
      }
      for(const r of data.mapMarkers){
        if(!r.rsId||!r.segmentPoints||!r.renderBBSegment)continue;
        // Retail service keys are provider:technology. Codes from the map's
        // selected_area_info.js: 10 = fibre, 2 = cable. Transport codes are separate.
        const types=new Set((r.srvcKeys??[]).map(k=>k.split(':')[1]));
        if(types.has('2')||types.has('10'))segments.set(r.rsId,{
          id:r.rsId,fibre:types.has('10'),cable:types.has('2'),coords:r.segmentPoints
        });
      }
    }
  }
  await Promise.all([work(),work()]);
  if(!segments.size)throw Error('Aucune desserte filaire reçue');
  await writeFile(path+'.part',JSON.stringify([...segments.values()].sort((a,b)=>a.id.localeCompare(b.id))));
  await rename(path+'.part',path);
}
