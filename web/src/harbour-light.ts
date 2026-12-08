import type {ExpressionSpecification,Map as CityMap} from 'maplibre-gl';
import {sunMoon} from '../../shared/sun-moon.ts';
import {buildingShadows} from './building-shadows.ts';

type Light='day'|'dusk'|'night';
export const materials={
  day:{land:'#9d9b90',water:'#4c7881',stone:'#c2b6a6',artery:'#85817a',road:'#686967',park:'#7f906f',roof:'#a49f97',institution:'#97978e'},
  dusk:{land:'#817e79',water:'#3f6570',stone:'#b1a197',artery:'#777373',road:'#54565a',park:'#69775e',roof:'#888684',institution:'#787774'},
  night:{land:'#303840',water:'#254951',stone:'#646571',artery:'#796f63',road:'#53555b',park:'#3e534d',roof:'#484c55',institution:'#393f47'}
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
  private lighting='auto';
  private shadows:ReturnType<typeof buildingShadows>;
  private reduced=matchMedia('(prefers-reduced-motion: reduce)');
  private flakes=document.createElement('div');
  private fields=[['paper','background-color'],['roads','line-color'],['arteries','line-color'],['greens','fill-color'],['forest','fill-color'],['water','fill-color'],['waterways','line-color'],['institution','fill-color'],['toits-osm','fill-extrusion-color']] as const;
  constructor(private map:CityMap){
    this.shadows=buildingShadows(map);
    void import('./street-trees.ts').then(({addStreetTrees})=>{if(map.getLayer('roads'))addStreetTrees(map);});
    map.addImage('river-wave',this.frames[0]);
    map.addLayer({id:'river-ripples',source:'osm','source-layer':'water',type:'fill',minzoom:11,layout:{visibility:'none'},paint:{'fill-pattern':'river-wave','fill-opacity':.72}},'waterways');
    this.flakes.setAttribute('data-light','day');
    for(const key of ['day','dusk','night'] as const){
      for(const roof of ['gravel','metal'] as const){
        map.addImage('roof-'+roof+'-'+key,image(64,g=>{
          g.fillStyle=roof==='metal'?materials[key].roof:key==='night'?'#45474a':key==='dusk'?'#776e68':'#968a7e';g.fillRect(0,0,64,64);
          let n=107;
          for(let i=0;i<430;i++){
            n=n*16807%2147483647;const x=n%64,y=Math.floor(n/64)%64;
            g.fillStyle=i%2?'#ffffff1a':'#18212a25';g.fillRect(x,y,1,1);
          }
          if(roof==='metal')for(let x=0;x<64;x+=8){g.fillStyle='#e4e7e42a';g.fillRect(x,0,1,64);g.fillStyle='#32393735';g.fillRect(x+1,0,1,64);}
        }));
      }
      for(const style of ['brick','glass'] as const){
        map.addImage(style+'-'+key,image(64,g=>{
          const night=key==='night',brick=style==='brick';
          g.fillStyle=brick?(night?'#514247':'#a57d69'):(night?'#34444f':'#84999d');g.fillRect(0,0,64,64);
          g.fillStyle=brick?(night?'#625151':'#b89c88'):'#697e83';
          for(let y=0;y<64;y+=4){
            g.fillRect(0,y,64,1);
            if(brick)for(let x=(y%8?4:0);x<64;x+=8)g.fillRect(x,y,1,4);
          }
          for(let y=2;y<64;y+=brick?16:8)for(let x=2;x<64;x+=brick?16:8){
            const lit=night&&(x*17+y*13)%7<2;
            g.fillStyle=lit?'#efd295':brick?(night?'#353b43':'#565f66'):(night?'#46505b':'#afbec1');
            g.fillRect(x,y,brick?7:5,brick?9:5);
            if(brick){g.fillStyle=night?'#685955':'#c5b3a2';g.fillRect(x-1,y+9,9,2);}
          }
        }));
      }
      map.addImage('facade-'+key,image(64,g=>{
        const m=materials[key];g.fillStyle=m.stone;g.fillRect(0,0,64,64);
        let n=121;
        for(let y=4;y<64;y+=8)for(let x=2;x<64;x+=6){
          n=(n*16807)%2147483647;
          g.fillStyle=key==='night'?(n%5===0?'#efd9a4':'#4b4d58'):key==='dusk'?(n%7===0?'#d9c5a3':'#948b84'):'#aa9f91';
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
  set(mode:string,season:string,condition:string,time:number,lighting:string){
    this.lighting=lighting;
    this.scene=mode;this.season=season;this.condition=condition;this.conditionTime=time;this.apply();
  }
  private apply(){
    const enabled=this.enabled();
    const sun=sunMoon(Date.now(),45.51,-73.55).sun,alt=sun.alt;
    const light:Light=this.lighting==='day'||this.lighting==='night'||this.lighting==='dusk'?this.lighting:alt< -6?'night':alt<5?'dusk':'day';
    const snow=this.season==='snow'||(!this.season&&Date.now()-this.conditionTime<3*3600000&&/neige|flocon|snow/i.test(this.condition));
    const roofs=enabled&&this.map.getLayoutProperty('toits-osm','visibility')!=='none';
    const azimuth=this.lighting==='auto'?sun.az:light==='dusk'?262:145;
    const altitude=this.lighting==='auto'?alt:light==='dusk'?12:50;
    const survey=!!this.map.getContainer().dataset.survey;
    const terrain=enabled&&!survey;
    if(terrain!==!!this.map.getTerrain())this.map.setTerrain(terrain?{source:'elevation',exaggeration:1}:null);
    const state=[enabled,light,snow,roofs,this.season,survey,Math.round(azimuth/3),Math.round(altitude/3)].join('/');
    if(state===this.last)return;this.last=state;
    const m=materials[light];
    this.map.getContainer().dataset.light=enabled?light:'atlas';
    this.map.getContainer().dataset.season=this.season;
    this.map.setLayoutProperty('terrain-shading','visibility',terrain?'visible':'none');
    this.map.setPaintProperty('terrain-shading','hillshade-illumination-direction',azimuth);
    this.shadows(terrain&&roofs&&light!=='night'&&altitude>0,azimuth,altitude);
    if(enabled)this.map.setLight({anchor:'map',color:light==='night'?'#aab6ce':light==='dusk'?'#f3e1d3':'#fff4e5',intensity:light==='night'?.18:.49,position:[1.4,azimuth,Math.max(10,Math.min(80,90-altitude))]});
    this.flakes.hidden=!enabled||!snow;
    this.map.setLayoutProperty('river-ripples','visibility',enabled?'visible':'none');
    this.map.setLayoutProperty('buildings-roof','visibility',roofs?'visible':'none');
    this.map.setPaintProperty('toits-osm','fill-extrusion-pattern',enabled?['step',['coalesce',['get','render_height'],8],
      'brick-'+light,15,'facade-'+light,43,'glass-'+light]:undefined);
    this.map.setPaintProperty('buildings-roof','fill-extrusion-color',snow?'#ebeef0':
      ['interpolate',['linear'],['coalesce',['get','render_height'],8],4,m.roof,85,m.stone,180,m.roof]);
    this.map.setPaintProperty('buildings-roof','fill-extrusion-pattern',snow||!enabled?undefined:
      ['step',['coalesce',['get','render_height'],8],'roof-gravel-'+light,20,'roof-metal-'+light]);
    const seasonal:Record<string,string[]>={
      spring:['#eef1df','#bbd79f'],summer:['#e9e6cc','#97b07e'],autumn:['#ead8c2','#c49c68'],
      rain:['#acb8b5','#819986'],fog:['#dfe4df','#c4d0c5']
    };
    const palette=seasonal[this.season];
    for(const layer of ['lieux','rues-label'])this.map.setPaintProperty(layer,'text-halo-color',snow?'#343c40':'#2c383a');
    const values:Record<string,string>={institution:snow?'#dee4e5':m.institution,paper:snow?'#e3e7e8':palette?.[0]??m.land,roads:snow?'#7f888e':m.road,arteries:m.artery,greens:snow?'#d4dedb':palette?.[1]??m.park,forest:snow?'#b8c9c1':palette?.[1]??m.park,water:m.water,waterways:m.water,'toits-osm':m.stone};
    if(enabled)for(const [id,field] of this.fields)this.map.setPaintProperty(id,field,values[id]);
  }
}
