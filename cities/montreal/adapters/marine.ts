import {defineAdapter,ts,MPS_PER_KNOT} from '../../../server/src/core/adapter.ts';
import {clean,shipClass} from '../../../server/src/adapters/sea/_ais.ts';
import type {Entity} from '../../../shared/model.ts';
import type {FeatureCollection,Point} from 'geojson';

const bounds=[45.38,-73.93,45.72,-73.43];
const lifetime=600000;
const permitted=new Set(['tug','container','cargo','tanker','passenger','cruise','ferry','pilot','fishing']);
export const endpoint='https://ais.openwaters.io/v1/vessels?bbox='+bounds.join(',')+'&max_age=10m&kind=vessel';
export function vessels(feed:FeatureCollection<Point>,now:number):Entity[]{
  if(feed.type!=='FeatureCollection'||!Array.isArray(feed.features))throw Error('Invalid AIS snapshot');
  const list=new Map<string,Entity>();
  for(const feature of feed.features){
    const p=feature.properties;
    if(!p||feature.geometry?.type!=='Point')continue;
    const [lon,lat]=feature.geometry.coordinates;
    if(!(lat>=bounds[0]&&lat<=bounds[2]&&lon>=bounds[1]&&lon<=bounds[3]))continue;
    const t=ts(p.seen),mmsi=String(p.mmsi??'');
    const classification=shipClass({type:Number(p.type),name:clean(p.name),length:Number(p.length)});
    if(!permitted.has(classification.class)||!/^\d{9}$/.test(mmsi)||!t||t>now+5000||t+lifetime<=now)continue;
    const id='marine:'+mmsi;
    if((list.get(id)?.t??0)>=t)continue;
    const degrees=(v:unknown)=>typeof v==='number'&&v>=0&&v<360?v:undefined;
    list.set(id,{id,kind:'vessel',source:'marine',label:clean(p.name)||classification.kindName,lat,lon,t,
      expires:t+lifetime,basis:'observed',heading:degrees(p.heading)??degrees(p.cog),
      speed:typeof p.sog==='number'&&p.sog>=0&&p.sog<102?p.sog*MPS_PER_KNOT:undefined,
      props:{class:classification.class,length:p.length,beam:p.beam,provider:p.source}});
  }
  return [...list.values()];
}
export default defineAdapter({id:'marine',intervalMs:60000,
  async poll(ctx){ctx.setEntities(vessels(await ctx.json<FeatureCollection<Point>>(endpoint),Date.now()));}
});
