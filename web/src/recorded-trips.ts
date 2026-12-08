import type {Map as CityMap,GeoJSONSource} from 'maplibre-gl';
import type {FeatureCollection,Point} from 'geojson';
import {locale,tr} from './language.ts';

const empty=():FeatureCollection<Point>=>({type:'FeatureCollection',features:[]});
type Frame={t:number;rows:[string,string,number,number,number,number,number,string,string][]};
export class RecordedTrips {
  private request=0;
  private slider=document.getElementById('record-time') as HTMLInputElement;
  private state=document.getElementById('record-status')!;
  private label=document.getElementById('record-date')!;
  private clock=new Intl.DateTimeFormat(locale,{timeZone:'America/Toronto',dateStyle:'medium',timeStyle:'short'});
  constructor(private map:CityMap){
    this.slider.oninput=()=>{this.request++;this.clear();this.label.textContent=this.clock.format(Number(this.slider.value));};
    this.slider.onchange=()=>void this.seek(Number(this.slider.value));
  }
  close(){this.request++;this.clear();}
  private clear(){(this.map.getSource('view-history') as GeoJSONSource|undefined)?.setData(empty());}
  async open(){
    const req=++this.request;
    this.state.textContent=tr('Chargement…');this.slider.disabled=true;this.label.textContent='';
    try{
      const reply=await fetch('/api/history/range');
      if(!reply.ok)throw Error();
      const range=await reply.json();
      if(req!==this.request)return;
      if(!range.frames){this.state.textContent=tr('Aucune position de véhicule archivée.');return;}
      this.slider.min=String(range.from);this.slider.max=String(range.to);this.slider.value=String(range.to);
      this.slider.disabled=false;await this.seek(range.to);
    }catch{if(req===this.request)this.state.textContent=tr('Archives temporairement indisponibles.');}
  }
  private async seek(t:number){
    const req=++this.request;
    this.label.textContent=this.clock.format(t);this.state.textContent=tr('Chargement…');this.clear();
    try{
      const reply=await fetch('/api/history/block?b='+Math.floor(t/300000));
      if(!reply.ok)throw Error();
      const frames:Frame[]=await reply.json();
      if(req!==this.request)return;
      const frame=frames.sort((a,b)=>Math.abs(t-a.t)-Math.abs(t-b.t))[0];
      if(!frame){this.state.textContent=tr('Aucun véhicule enregistré à cette heure.');return;}
      const data=empty();
      for(const [id,,lat,lon,,,,label] of frame.rows){
        data.features.push({type:'Feature',geometry:{type:'Point',coordinates:[lon,lat]},properties:{name:label||id,origin:id.split(':')[0],stamp:this.clock.format(frame.t)}});
      }
      (this.map.getSource('view-history') as GeoJSONSource).setData(data);
      this.label.textContent=this.clock.format(frame.t);this.state.textContent=tr('Positions archivées pendant l’exploitation du serveur.');
    }catch{if(req===this.request)this.state.textContent=tr('Archives temporairement indisponibles.');}
  }
}
