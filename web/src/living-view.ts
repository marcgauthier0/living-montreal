import type {Map as CityMap,GeoJSONSource} from 'maplibre-gl';
import type {Feature,FeatureCollection,Point} from 'geojson';
import type {Entity} from '../../shared/model.ts';
import type {Live} from './live/store.ts';
import {english,locale} from './language.ts';
import {MetroClock,type Schedule} from './metro-clock.ts';

const colors:Record<string,string>={'1':'#00a54c','2':'#df6820','4':'#ffcb23','5':'#138fd4',bus:'#185e7a',aircraft:'#7151a8',bike:'#b7475c'};
function sprite(kind:string){
  const canvas=document.createElement('canvas');canvas.width=48;canvas.height=48;
  const g=canvas.getContext('2d')!;
  g.translate(24,24);g.fillStyle=colors[kind];g.strokeStyle='#fff';g.lineWidth=2.5;
  g.beginPath();
  if(kind==='aircraft'){
    const outline=[[0,-21],[3,-15],[3,-5],[18,6],[18,9],[3,5],[3,13],[8,17],[8,19],[0,17],[-8,19],[-8,17],[-3,13],[-3,5],[-18,9],[-18,6],[-3,-5],[-3,-15]];
    outline.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();
  }else if(kind==='bike'){g.arc(0,0,10,0,2*Math.PI);}
  else{g.roundRect(-8,-17,16,34,6);}
  g.fill();g.stroke();
  if(kind!=='aircraft'&&kind!=='bike'){g.fillStyle='#f8fbef';g.fillRect(-4,-11,8,5);g.fillRect(-4,1,8,5);}
  return g.getImageData(0,0,48,48);
}
const fc=(features:Feature<Point>[]):FeatureCollection<Point>=>({type:'FeatureCollection',features});
type Fix={to:Entity;from:[number,number];began:number;duration:number};
const date=new Intl.DateTimeFormat(locale,{timeZone:'America/Toronto',hour:'2-digit',minute:'2-digit',second:'2-digit'});

export class LivingView{
  private metro?:MetroClock;
  private lastBikes=new Map<string,number>();
  private pulses=new Map<string,{e:Entity;change:number;until:number}>();
  private fixes=new Map<string,Fix>();
  private timer?:number;
  private request?:Promise<void>;
  private active=false;
  private sourceId='living-motion';
  private status=document.getElementById('living-status')!;
  constructor(private map:CityMap,private live:Live){
    live.onStatic.push(()=>{if(this.active)this.observe();});
  }
  open(){
    this.active=true;
    if(!this.map.getSource(this.sourceId)){
      this.map.addSource(this.sourceId,{type:'geojson',data:fc([]),attribution:'STM · BIXI · <a href="https://www.adsb.lol/docs/open-data/api/">adsb.lol / ODbL</a>'});
      for(const key of Object.keys(colors))this.map.addImage('motion-'+key,sprite(key),{pixelRatio:2});
      this.map.addLayer({id:this.sourceId,type:'symbol',source:this.sourceId,layout:{'icon-image':['concat','motion-',['get','icon']],'icon-allow-overlap':true,'icon-ignore-placement':true,'icon-rotation-alignment':'map','icon-rotate':['get','heading'],'icon-size':['interpolate',['linear'],['zoom'],9,.72,14,1.25,17,1.6]}});
    }
    this.map.setLayoutProperty(this.sourceId,'visibility','visible');
    if(!this.request&&!this.metro)this.request=fetch('/views/metro-schedule.json').then(async r=>{
      if(!r.ok)throw Error('GTFS '+r.status);
      this.metro=new MetroClock(await r.json() as Schedule);
    }).catch(()=>{}).finally(()=>{this.request=undefined;});
    this.observe();this.tick();
    this.timer=window.setInterval(()=>{if(!document.hidden)this.tick();},matchMedia('(prefers-reduced-motion: reduce)').matches?1500:350);
  }
  close(){
    this.active=false;window.clearInterval(this.timer);
    this.map.setLayoutProperty(this.sourceId,'visibility','none');
    this.fixes.clear();this.pulses.clear();this.lastBikes.clear();
  }
  private observe(){
    const now=this.live.now();
    for(const e of this.live.entities.values()){
      if(e.expires&&e.expires<now)continue;
      if(e.source==='bixi'){
        const count=Number(e.props.bikes),previous=this.lastBikes.get(e.id);
        if(previous!==undefined&&count!==previous&&Math.abs(now-e.t)<600000)this.pulses.set(e.id,{e,change:count-previous,until:now+65000});
        this.lastBikes.set(e.id,count);
      }else if(e.kind==='aircraft'||e.kind==='bus'){
        const last=this.fixes.get(e.id);
        if(!last||last.to.t!==e.t){
          this.fixes.set(e.id,{to:{...e},from:last?[last.to.lon,last.to.lat]:[e.lon,e.lat],began:now,duration:last?Math.min(12000,Math.max(0,e.t-last.to.t)):0});
        }
      }
    }
    for(const id of this.fixes.keys())if(!this.live.entities.has(id))this.fixes.delete(id);
  }
  private tick(){
    const now=this.live.now(),features:Feature<Point>[]=[];
    const add=(coordinates:number[],icon:string,heading:number,name:string,value:string,source:string,id='')=>features.push({type:'Feature',geometry:{type:'Point',coordinates},properties:{icon,heading,name,value,origin:source,id}});
    const scheduled=this.metro?.positions(now)??[];
    for(const train of scheduled)add(train.coordinates,train.route,train.heading,(english?'Metro line ':'Métro · ligne ')+train.route,english?'Position estimated from the STM schedule.':'Position estimée selon l’horaire de la STM.','metro-stm');
    let buses=0,planes=0;
    for(const {to,from,began,duration} of this.fixes.values()){
      if(!this.live.connected||(to.expires&&to.expires<=now))continue;
      const ratio=duration?Math.min(1,Math.max(0,(now-began)/duration)):1;
      const x=from[0]+(to.lon-from[0])*ratio,y=from[1]+(to.lat-from[1])*ratio;
      add([x,y],to.kind,to.heading??0,to.label,(english?'Observed at ':'Observé à ')+date.format(to.t),to.source,to.id);
      if(to.kind==='bus')buses++;else planes++;
    }
    for(const [id,p] of this.pulses){
      if(p.until<now||!this.live.connected){this.pulses.delete(id);continue;}
      add([p.e.lon,p.e.lat],'bike',0,p.e.label,(p.change>0?'+':'')+p.change+(english?' available bikes':' vélos disponibles'),'bixi',id);
    }
    (this.map.getSource(this.sourceId) as GeoJSONSource).setData(fc(features));
    const busStatus=this.live.health.get('stm')?.state==='dormant'?(english?'bus GPS key required':'clé GPS autobus requise'):(english?buses+' live buses':buses+' autobus en direct');
    const rail=this.metro?(this.metro.inPeriod?(english?scheduled.length+' scheduled trains':scheduled.length+' rames à l’horaire'):(english?'outside the published timetable':'hors période d’horaire')):(english?'timetable unavailable':'horaire indisponible');
    const text=[rail,this.live.connected?(english?planes+' observed flights':planes+' vols observés'):(english?'live feeds offline':'flux déconnectés'),busStatus,'BIXI · '+this.pulses.size+(english?' changes':' variations')].join(' · ');
    if(this.status.textContent!==text)this.status.textContent=text;
  }
}
