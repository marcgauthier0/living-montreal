import type {Map as CityMap} from 'maplibre-gl';
import type {Live} from './live/store.ts';
import {english,locale} from './language.ts';

/** The feed describes successive observations, never inferring individual trips. */
export function cityActivity(live:Live,map:CityMap){
  const list=document.getElementById('city-activity-list')!;
  const stamp=new Intl.DateTimeFormat(locale,{timeZone:'America/Toronto',hour:'2-digit',minute:'2-digit'});
  const seen=new Map<string,{time:number;value:number}>();
  function add(t:number,label:string,lon?:number,lat?:number){
    const row=document.createElement('li'),time=document.createElement('time');
    time.textContent=stamp.format(t);row.append(time);
    if(lon!==undefined&&lat!==undefined){
      const go=document.createElement('button');go.textContent=label;go.onclick=()=>map.easeTo({center:[lon,lat],zoom:15,pitch:48});row.append(go);
    }else row.append(document.createTextNode(label));
    list.prepend(row);while(list.children.length>6)list.lastElementChild!.remove();
  }
  live.onStatic.push(()=>{
    for(const e of live.entities.values()){
      if(e.source!=='bixi'&&e.source!=='marine')continue;
      if((e.expires??Infinity)<live.now()||Math.abs(live.now()-e.t)>600000)continue;
      const value=e.source==='bixi'?Number(e.props.bikes):Math.round((e.speed??0)/.514444);
      const prev=seen.get(e.id);if(prev&&e.t<=prev.time)continue;
      seen.set(e.id,{time:e.t,value});
      if(!prev||prev.value===value)continue;
      if(e.source==='bixi')add(e.t,e.label+' · '+value+(english?' bikes available':' vélos disponibles'),e.lon,e.lat);
      else if(Math.abs(value-prev.value)>=2)add(e.t,e.label+' · '+value+(english?' kn (AIS)':' nd (AIS)'),e.lon,e.lat);
    }
    for(const id of seen.keys())if(id!=='@weather'&&!live.entities.has(id))seen.delete(id);
  });
  live.onEnv.push(key=>{
    if(key!=='meteo')return;
    const reading=live.env.get(key);
    const wx=reading?.value as {temp?:number;station?:string}|undefined;
    if(reading&&Number.isFinite(wx?.temp)&&reading.t>(seen.get('@weather')?.time??0)){
      add(reading.t,(wx?.station??'Montréal')+' · '+wx?.temp+' °C · ECCC');seen.set('@weather',{time:reading.t,value:Number(wx?.temp)});
    }
  });
}
