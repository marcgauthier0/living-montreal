import type {Map as CityMap} from 'maplibre-gl';
import type {Miniature} from './harbour-models.ts';
type Track={points:number[][];distances:number[];length:number};
export class StreetPreview{
  private tracks:Track[]=[];
  private active=false;
  constructor(private map:CityMap){map.on('moveend',()=>{if(this.active)this.prepare();});}
  set(active:boolean){this.active=active;if(active)this.prepare();else this.tracks=[];}
  private prepare(){
    this.tracks=[];
    if(this.map.getZoom()<13)return;
    const seen=new Set<string>();
    const features=this.map.queryRenderedFeatures({layers:['roads']});
    for(const f of features){
      if(!['primary','secondary','tertiary','motorway','trunk','minor'].includes(f.properties.class))continue;
      const lines=f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.type==='MultiLineString'?f.geometry.coordinates:[];
      for(const points of lines){
        if(points.length<2||!this.map.getBounds().contains([points[0][0],points[0][1]]))continue;
        const key=points[0].join(',')+'/'+points.at(-1)!.join(',');
        if(seen.has(key))continue;seen.add(key);
        let length=0;const distances=points.map((p,i)=>{
          if(i)length+=Math.hypot(78000*(p[0]-points[i-1][0]),111000*(p[1]-points[i-1][1]));
          return length;
        });
        if(length>65)this.tracks.push({points,distances,length});
        if(this.tracks.length>=50)return;
      }
    }
  }
  positions(now:number):Miniature[]{
    if(!this.active)return [];
    return this.tracks.map(({points,distances,length},i)=>{
      const d=(now/1000*(5+i%5)+i*301)%length;
      let end=1;while(end<points.length-1&&distances[end]<d)end++;
      const a=points[end-1],b=points[end],k=(d-distances[end-1])/(distances[end]-distances[end-1]||1);
      return {id:'street-preview-'+i,type:'car',length:4.5,lon:a[0]+(b[0]-a[0])*k,lat:a[1]+(b[1]-a[1])*k,heading:Math.atan2((b[0]-a[0])*.7,b[1]-a[1])*180/Math.PI};
    });
  }
}
