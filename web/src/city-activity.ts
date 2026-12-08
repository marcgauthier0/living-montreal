import type {Map as CityMap} from 'maplibre-gl';
import type {Live} from './live/store.ts';
import {english,locale} from './language.ts';
import type {CityEvent} from '../../shared/model.ts';

type Item={id:string;t:number;label:string;group:string;severity:number;lon?:number;lat?:number;event?:CityEvent;expires?:number};
export function cityActivity(live:Live,map:CityMap,openEvent:(event:CityEvent)=>void){
  const list=document.getElementById('city-activity-list')!;
  list.dataset.empty=english?'Waiting for local observations…':'En attente d’observations locales…';
  const seen=new Map<string,{time:number;value:number}>();
  const recent=new Map<string,Item>();
  let key='';
  function render(){
    const now=live.now(),items:Item[]=[];
    for(const [id,item] of recent){if((item.expires??0)<=now)recent.delete(id);else items.push(item);}
    for(const e of live.events.values()){
      if(e.basis==='historical'||e.t>now+60000||(e.start??0)>now+3*3600000||Math.min(e.end??Infinity,e.expires??Infinity)<=now)continue;
      const label=String(english&&e.props.titleEn||e.title);
      items.push({id:e.id,t:Math.max(e.t,(e.start??0)<=now?e.start??0:0),label,group:e.source+':'+e.kind,
        severity:e.severity,lon:e.lon,lat:e.lat,event:e});
    }
    items.sort((a,b)=>b.severity-a.severity||b.t-a.t||a.id.localeCompare(b.id));
    const groups=new Set<string>(),labels=new Set<string>(),first:Item[]=[],rest:Item[]=[];
    for(const item of items){
      if(labels.has(item.label))continue;
      labels.add(item.label);
      (groups.has(item.group)?rest:first).push(item);groups.add(item.group);
    }
    const visible=[...first,...rest].slice(0,24);
    const next=JSON.stringify(visible.map(i=>[i.id,i.t,i.label,i.severity]));
    if(next!==key){
      key=next;
      list.replaceChildren(...visible.map(i=>{
        const row=document.createElement('li'),time=document.createElement('time'),label=document.createElement('span');
        time.dateTime=new Date(i.t).toISOString();time.title=new Date(i.t).toLocaleString(locale,{timeZone:'America/Toronto'});
        label.textContent=i.label;row.className='sev'+i.severity;row.append(time);
        if(i.event||i.lon!==undefined&&i.lat!==undefined){
          const button=document.createElement('button');button.append(label);button.onclick=()=>{
            if(i.lon!==undefined&&i.lat!==undefined)map.easeTo({center:[i.lon,i.lat],zoom:15,pitch:48});
            const event=live.events.get(i.id);if(event)openEvent(event);
          };row.append(button);
        }else row.append(label);
        return row;
      }));
    }
    Array.from(list.querySelectorAll('time')).forEach((el,index)=>{
      const minutes=Math.floor((now-visible[index].t)/60000);
      el.textContent=minutes<1?(english?'now':'à l’instant'):minutes<60?minutes+' min':minutes<1440?Math.floor(minutes/60)+' h':Math.floor(minutes/1440)+(english?' d':' j');
    });
  }
  live.onEvents.push(render);
  const timer=setInterval(render,60000);map.on('remove',()=>clearInterval(timer));
  live.onStatic.push(()=>{
    let changed=false;
    for(const e of live.entities.values()){
      if(e.source!=='bixi'&&e.source!=='marine')continue;
      if((e.expires??Infinity)<live.now()||Math.abs(live.now()-e.t)>600000)continue;
      const value=e.source==='bixi'?Number(e.props.bikes):Math.round((e.speed??0)/.514444);
      const prev=seen.get(e.id);if(prev&&e.t<=prev.time)continue;
      seen.set(e.id,{time:e.t,value});
      if(!prev||prev.value===value)continue;
      if(e.source==='marine'&&Math.abs(value-prev.value)<2)continue;
      const unit=e.source==='bixi'?(english?' bikes available':' vélos disponibles'):(english?' kn (AIS)':' nd (AIS)');
      recent.set(e.id,{id:e.id,t:e.t,label:e.label+' · '+value+unit,lon:e.lon,lat:e.lat,group:e.source,severity:0,expires:e.t+600000});
      changed=true;
    }
    for(const id of seen.keys())if(id!=='@weather'&&!live.entities.has(id))seen.delete(id);
    if(changed)render();
  });
  live.onEnv.push(key=>{
    if(key!=='meteo')return;
    const reading=live.env.get(key);
    const wx=reading?.value as {temp?:number;station?:string}|undefined;
    if(reading&&Number.isFinite(wx?.temp)&&reading.t>(seen.get('@weather')?.time??0)){
      recent.set('@weather',{id:'@weather',t:reading.t,label:(wx?.station??'Montréal')+' · '+wx?.temp+' °C · ECCC',group:'weather',severity:0,expires:reading.t+3*3600000});
      seen.set('@weather',{time:reading.t,value:Number(wx?.temp)});render();
    }
  });
}
