import type {ExpressionSpecification,Map as CityMap} from 'maplibre-gl';
import {sunMoon} from '../../shared/sun-moon.ts';

type Light='day'|'dusk'|'night';
const materials={
  day:{land:'#e9e6da',water:'#557f8a',stone:'#cfbba7',tower:'#9baeb4',road:'#fbf5e9',park:'#aabf99',roof:'#c5bba7'},
  dusk:{land:'#a39996',water:'#526678',stone:'#a17c70',tower:'#7c808d',road:'#debc94',park:'#858d79',roof:'#998b91'},
  night:{land:'#262e39',water:'#192f42',stone:'#424754',tower:'#465266',road:'#967c57',park:'#384b48',roof:'#313c4d'}
};
function image(size:number,draw:(ctx:CanvasRenderingContext2D)=>void){
  const c=document.createElement('canvas');c.width=c.height=size;
  const ctx=c.getContext('2d')!;draw(ctx);return ctx.getImageData(0,0,size,size);
}
function ripple(phase:number){
  const size=160, pixels=new ImageData(size,size),tau=Math.PI*2,t=phase*tau;
  for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i+=4){
    const u=x*tau/size,v=y*tau/size;
    const bend=1.25*Math.sin(u+v+t)+.7*Math.cos(2*u-v-t);
    const slope=.55*Math.sin(2*u+7*v+bend+t)+.29*Math.sin(5*u+13*v+2*bend-t)+.16*Math.cos(3*u-21*v+bend+t);
    const glint=Math.pow(Math.max(0,slope),3);
    pixels.data[i]=slope>0?203:12;pixels.data[i+1]=slope>0?214:42;pixels.data[i+2]=slope>0?208:56;
    pixels.data[i+3]=Math.round(slope>0?8+95*glint:34*-slope);
  }
  return pixels;
}
export class HarbourLight{
  private frames=Array.from({length:12},(_,i)=>ripple(i/12));
  private scene='';
  private phase=0;
  private last='';
  private season='';
  private condition='';
  private conditionTime=0;
  private reduced=matchMedia('(prefers-reduced-motion: reduce)');
  private flakes=document.createElement('div');
  private fields=[['paper','background-color'],['roads','line-color'],['arteries','line-color'],['greens','fill-color'],['forest','fill-color'],['water','fill-color'],['waterways','line-color'],['institution','fill-color'],['toits-osm','fill-extrusion-color']] as const;
  constructor(private map:CityMap){
    map.addImage('river-wave',this.frames[0]);
    map.addLayer({id:'river-ripples',source:'osm','source-layer':'water',type:'fill',minzoom:11,layout:{visibility:'none'},paint:{'fill-pattern':'river-wave','fill-opacity':.72}},'waterways');
    this.flakes.setAttribute('data-light','day');
    for(const key of ['day','dusk','night'] as const){
      map.addImage('facade-'+key,image(64,g=>{
        const m=materials[key];g.fillStyle=m.stone;g.fillRect(0,0,64,64);
        let n=121;
        for(let y=4;y<64;y+=8)for(let x=2;x<64;x+=6){
          n=(n*16807)%2147483647;
          g.fillStyle=key==='night'?(n%5===0?'#efd9a4':'#303641'):key==='dusk'?(n%7===0?'#e8c59a':'#897c7b'):'#ad9f92';
          g.fillRect(x,y,3,4);
        }
      }));
    }
    const height:ExpressionSpecification=['coalesce',['get','render_height'],8];
    map.addLayer({id:'buildings-roof',source:'osm','source-layer':'building',type:'fill-extrusion',minzoom:13,layout:{visibility:'none'},paint:{'fill-extrusion-color':'#bbb2a5','fill-extrusion-base':height,'fill-extrusion-height':['+', height,.12]}},'rues-label');
    this.flakes.className='snowfall';this.flakes.hidden=true;this.flakes.setAttribute('aria-hidden','true');map.getCanvasContainer().append(this.flakes);
    const timer=window.setInterval(()=>{
      if(document.hidden||!this.enabled())return;
      this.apply();
      if(!this.reduced.matches&&map.getZoom()>=11){this.phase=(this.phase+1)%this.frames.length;map.updateImage('river-wave',this.frames[this.phase]);}
    },420);
    map.on('remove',()=>{clearInterval(timer);this.flakes.remove();});
  }
  private enabled(){return ['living','harbour','dusk','night','surface'].includes(this.scene);}
  set(mode:string,season:string,condition:string,time:number){
    this.scene=mode;this.season=season;this.condition=condition;this.conditionTime=time;this.apply();
  }
  private apply(){
    const enabled=this.enabled();
    const alt=sunMoon(Date.now(),45.51,-73.55).sun.alt;
    const light:Light=this.scene==='harbour'||this.scene==='dusk'?'dusk':this.scene==='night'?'night':this.scene==='surface'?'day':alt< -6?'night':alt<5?'dusk':'day';
    const snow=this.season==='snow'||(!this.season&&Date.now()-this.conditionTime<3*3600000&&/neige|flocon|snow/i.test(this.condition));
    const roofs=enabled&&this.map.getLayoutProperty('toits-osm','visibility')!=='none';
    const state=[enabled,light,snow,roofs,this.season].join('/');
    if(state===this.last)return;this.last=state;
    const m=materials[light];
    this.map.getContainer().dataset.light=enabled?light:'atlas';
    if(enabled)this.map.setLight({anchor:'map',color:light==='night'?'#aab6ce':light==='dusk'?'#ffddbb':'#fff2df',intensity:light==='night'?.18:.4,position:[1.4,light==='dusk'?262:light==='night'?125:sunMoon(Date.now(),45.51,-73.55).sun.az,light==='dusk'?78:54]});
    this.flakes.hidden=!enabled||!snow;
    this.map.setLayoutProperty('river-ripples','visibility',enabled?'visible':'none');
    this.map.setLayoutProperty('buildings-roof','visibility',roofs?'visible':'none');
    this.map.setPaintProperty('toits-osm','fill-extrusion-pattern',enabled?'facade-'+light:undefined);
    this.map.setPaintProperty('buildings-roof','fill-extrusion-color',snow?'#ebeef0':m.roof);
    const seasonal:Record<string,string[]>={
      spring:['#eef1df','#bbd79f'],summer:['#e9e6cc','#97b07e'],autumn:['#ead8c2','#c49c68'],
      rain:['#acb8b5','#819986'],fog:['#dfe4df','#c4d0c5']
    };
    const palette=seasonal[this.season];
    for(const layer of ['lieux','rues-label']){this.map.setPaintProperty(layer,'text-color',light==='night'?'#d3d6d0':'#526264');this.map.setPaintProperty(layer,'text-halo-color',light==='night'?'#27323d':light==='dusk'?'#d4c7bd':'#f3f1e9');}
    const values:Record<string,string>={institution:snow?'#dee4e5':light==='night'?'#36414b':light==='dusk'?'#a89791':'#dedcd2',paper:snow?'#e3e7e8':palette?.[0]??m.land,roads:snow?'#c4cace':m.road,arteries:light==='night'?'#cea46d':'#d4b58b',greens:snow?'#d4dedb':palette?.[1]??m.park,forest:snow?'#b8c9c1':palette?.[1]??m.park,water:m.water,waterways:m.water,'toits-osm':m.stone};
    if(enabled)for(const [id,field] of this.fields)this.map.setPaintProperty(id,field,values[id]);
  }
}
