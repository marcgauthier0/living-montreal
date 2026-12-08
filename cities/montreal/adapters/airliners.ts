import {defineAdapter,FT,MPS_PER_KNOT} from '../../../server/src/core/adapter.ts';
import type {Entity} from '../../../shared/model.ts';

const url='https://api.adsb.lol/v2/lat/45.53/lon/-73.68/dist/18';
// Scheduled commercial operators serving the region. Do not import private aircraft registrations.
const airline=/^(?:ACA|ROU|JZA|TSC|POE|WJA|AIE|AFR|KLM|DLH|SWR|BAW|UAL|AAL|DAL|SKW|RPA|EDV|ENY|TAP|THY|QTR|RAM|RJA|SVA|UAE|FLE|SWA)[0-9][A-Z0-9]{0,5}$/;
type Report={flight?:string;lat?:number;lon?:number;seen_pos?:number;track?:number;gs?:number;alt_baro?:number|string;dbFlags?:number};
type Feed={now:number;ac:Report[]};
export default defineAdapter({
  id:'airliners',intervalMs:210000,
  async poll(ctx){
    const feed=await ctx.json<Feed>(url);
    if(!Array.isArray(feed.ac)||!Number.isFinite(feed.now))throw Error('Invalid aircraft snapshot');
    const timestamp=feed.now<1e12?feed.now*1000:feed.now;
    if(Math.abs(Date.now()-timestamp)>240000)throw Error('Aircraft snapshot outside the freshness window');
    const planes:Entity[]=[];
    for(const a of feed.ac){
      const flight=a.flight?.trim()??'';
      const age=a.seen_pos??Infinity;
      if(!airline.test(flight)||((a.dbFlags??0)&7)||!Number.isFinite(a.lat)||!Number.isFinite(a.lon)||!Number.isFinite(age)||age<0||age>60)continue;
      const t=timestamp-age*1000;
      if(Date.now()-t>=240000)continue;
      planes.push({id:'airliners:'+flight,kind:'aircraft',source:'airliners',label:flight,lat:a.lat!,lon:a.lon!,t,
        alt:typeof a.alt_baro==='number'?Math.round(a.alt_baro*FT):undefined,speed:typeof a.gs==='number'?a.gs*MPS_PER_KNOT:undefined,
        heading:a.track,basis:'observed',expires:t+240000,props:{flight}});
    }
    ctx.setEntities(planes);
  }
});
