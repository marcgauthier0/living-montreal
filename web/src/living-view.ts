import {StreetPreview} from './street-preview.ts';
import type {HarbourModels,Miniature} from './harbour-models.ts';
import type {Map as CityMap,GeoJSONSource} from 'maplibre-gl';
import type {Feature,FeatureCollection,Point,LineString} from 'geojson';
import type {Entity} from '../../shared/model.ts';
import type {Live} from './live/store.ts';
import {english,locale} from './language.ts';
import {MetroClock,type Schedule} from './metro-clock.ts';

const colors:Record<string,string>={'1':'#00a54c','2':'#df6820','4':'#ffcb23','5':'#138fd4',vessel:'#ad7551',bus:'#185e7a',aircraft:'#7151a8',bike:'#b7475c'};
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
  private streets:StreetPreview;
  private cars=document.getElementById('preview-cars') as HTMLInputElement;
  private models?:HarbourModels;
  private loadingModels?:Promise<void>;
  private shipIndex=0;
  private ships:Entity[]=[];
  private shipButton=document.getElementById('find-ship') as HTMLButtonElement;
  private trails=new Map<string,{coords:[number,number][];times:number[]}>();
  private traces=document.getElementById('motion-trails') as HTMLInputElement;
  private visible=new Set(['vessel','aircraft','bus','metro','bike']);
  private sourceId='living-motion';
  private status=document.getElementById('living-status')!;
  constructor(private map:CityMap,private live:Live,selectVessel:(entity:Entity)=>void){
    this.streets=new StreetPreview(map);
    this.cars.onchange=()=>this.streets.set(this.active&&this.cars.checked);
    this.traces.onchange=()=>{if(this.active)this.tick();};
    this.shipButton.onclick=()=>{
      const e=this.ships[this.shipIndex++%this.ships.length];
      if(e){
        selectVessel(e);
        this.map.flyTo({center:[e.lon,e.lat],pitch:65,zoom:16.5,bearing:-35,duration:900});
      }
    };
    const filters=document.getElementById('motion-filters')!;
    for(const [key,fr,en] of [['metro','Métro à l’horaire','Scheduled metro'],['vessel','Navires AIS','AIS vessels'],['aircraft','Avions','Aircraft'],['bus','Autobus GPS','GPS buses'],['bike','Variations BIXI','BIXI changes']]){
      const label=document.createElement('label'),box=document.createElement('input');
      box.type='checkbox';box.checked=true;box.dataset.motion=key;
      box.onchange=()=>{if(box.checked)this.visible.add(key);else this.visible.delete(key);if(this.active)this.tick();};
      label.append(box,english?en:fr);filters.append(label);
    }
    live.onStatic.push(()=>{if(this.active)this.observe();});
  }
  open(){
    this.active=true;this.streets.set(this.cars.checked);
    if(!this.models&&!this.loadingModels)this.loadingModels=import('./harbour-models.ts').then(({HarbourModels})=>{
      this.models=new HarbourModels(this.map);
      this.map.moveLayer(this.sourceId);
      this.map.setPaintProperty(this.sourceId,'icon-opacity',['step',['zoom'],1,13,['case',['in',['get','icon'],['literal',['vessel','bus']]],.02,1]]);
    }).catch(()=>{}).finally(()=>{this.loadingModels=undefined;});
    if(!this.map.getSource(this.sourceId)){
      this.map.addSource('motion-trails',{type:'geojson',data:fc([])});
      this.map.addLayer({id:'motion-trails',source:'motion-trails',type:'line',paint:{'line-color':['match',['get','kind'],'vessel','#66bfc2','bus','#49a4a6','#bba1d2'],'line-width':2,'line-opacity':.8}});
      this.map.addSource(this.sourceId,{type:'geojson',data:fc([]),attribution:'STM · BIXI · <a href="https://openwaters.io/ais/">Open Waters AIS</a> · <a href="https://www.adsb.lol/docs/open-data/api/">adsb.lol / ODbL</a>'});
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
    this.active=false;this.streets.set(false);window.clearInterval(this.timer);
    this.map.setLayoutProperty(this.sourceId,'visibility','none');
    this.models?.update([]);this.ships=[];this.trails.clear();
    (this.map.getSource('motion-trails') as GeoJSONSource).setData(fc([]));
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
      }else if(e.kind==='aircraft'||e.kind==='bus'||e.kind==='vessel'){
        const last=this.fixes.get(e.id);
        if(!last||last.to.t<e.t){
          let trail=this.trails.get(e.id);
          if(!trail||e.t-(trail.times.at(-1)??0)>600000){trail={coords:[],times:[]};this.trails.set(e.id,trail);}
          trail.coords.push([e.lon,e.lat]);trail.times.push(e.t);
          while(trail.times.length>24||trail.times[0]<e.t-600000){trail.times.shift();trail.coords.shift();}
          this.fixes.set(e.id,{to:{...e},from:last?[last.to.lon,last.to.lat]:[e.lon,e.lat],began:now,duration:last?Math.min(12000,Math.max(0,e.t-last.to.t)):0});
        }
      }
    }
    for(const id of this.fixes.keys())if(!this.live.entities.has(id)){this.fixes.delete(id);this.trails.delete(id);}
  }
  private tick(){
    const now=this.live.now(),features:Feature<Point>[]=[];
    const add=(coordinates:number[],icon:string,heading:number,name:string,value:string,source:string,id='')=>features.push({type:'Feature',geometry:{type:'Point',coordinates},properties:{icon,heading,name,value,origin:source,id}});
    const scheduled=this.visible.has('metro')?this.metro?.positions(now)??[]:[];
    for(const train of scheduled)add(train.coordinates,train.route,train.heading,(english?'Metro line ':'Métro · ligne ')+train.route,english?'Position estimated from the STM schedule.':'Position estimée selon l’horaire de la STM.','metro-stm');
    let buses=0,planes=0;
    const models:Miniature[]=this.streets.positions(now);this.ships=[];
    for(const {to,from,began,duration} of this.fixes.values()){
      if(!this.visible.has(to.kind)||!this.live.connected||(to.expires&&to.expires<=now))continue;
      const ratio=duration?Math.min(1,Math.max(0,(now-began)/duration)):1;
      const x=from[0]+(to.lon-from[0])*ratio,y=from[1]+(to.lat-from[1])*ratio;
      add([x,y],to.kind,to.heading??0,to.label,(english?'Observed at ':'Observé à ')+date.format(to.t),to.source,to.id);
      if(to.kind==='vessel')this.ships.push(to);
      if(to.kind==='aircraft')planes++;
      else{
        if(to.kind==='bus')buses++;
        models.push({id:to.id,type:to.kind==='bus'?'bus':String(to.props.class),lon:x,lat:y,heading:to.heading??0,length:Number(to.props.length)||undefined});
      }
    }
    const paths:Feature<LineString>[]=[];
    if(this.traces.checked&&this.live.connected)for(const [id,trail] of this.trails){
      const entity=this.fixes.get(id)?.to;
      if(!entity||!this.visible.has(entity.kind)||(entity.expires??0)<now)continue;
      const coords=trail.coords.filter((_,i)=>now-trail.times[i]<600000);
      if(coords.length>1)paths.push({type:'Feature',properties:{kind:entity.kind},geometry:{type:'LineString',coordinates:coords}});
    }
    (this.map.getSource('motion-trails') as GeoJSONSource).setData({type:'FeatureCollection',features:paths});
    this.models?.update(models);
    this.shipButton.disabled=!this.ships.length;
    for(const [id,p] of this.pulses){
      if(p.until<now||!this.live.connected){this.pulses.delete(id);continue;}
      if(!this.visible.has('bike'))continue;
      add([p.e.lon,p.e.lat],'bike',0,p.e.label,(p.change>0?'+':'')+p.change+(english?' available bikes':' vélos disponibles'),'bixi',id);
    }
    (this.map.getSource(this.sourceId) as GeoJSONSource).setData(fc(features));
    const busStatus=this.live.health.get('stm')?.state==='dormant'?(english?'bus GPS key required':'clé GPS autobus requise'):(english?buses+' live buses':buses+' autobus en direct');
    const rail=this.metro?(this.metro.inPeriod?(english?scheduled.length+' scheduled trains':scheduled.length+' rames à l’horaire'):(english?'outside the published timetable':'hors période d’horaire')):(english?'timetable unavailable':'horaire indisponible');
    const text=[rail,this.live.connected?(english?planes+' observed flights':planes+(planes===1?' vol observé':' vols observés')):(english?'live feeds offline':'flux déconnectés'),busStatus,this.ships.length+(english?' AIS vessels':' navires AIS'),'BIXI · '+this.pulses.size+(english?' changes':' variations')].join(' · ')+(this.cars.checked?(english?' · simulated street traffic':' · circulation simulée'):'');
    if(this.status.textContent!==text)this.status.textContent=text;
  }
}
