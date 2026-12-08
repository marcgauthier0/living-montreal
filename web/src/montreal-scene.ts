import {english,tr} from './language.ts';
import {streetSign} from './street-signs.ts';
import {materials} from './harbour-light.ts';
import { Map as CityMap, NavigationControl, ScaleControl, setWorkerUrl, Popup } from 'maplibre-gl';
import type { FilterSpecification, LayerSpecification, MapGeoJSONFeature, GeoJSONSource, RasterTileSource, StyleSpecification } from 'maplibre-gl';
import type {Feature,FeatureCollection,LineString,MultiLineString} from 'geojson';
import type {CityEvent} from '../../shared/model.ts';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { BOUNDS } from '../../shared/model.ts';
import type {PhotoSurveys,SurveyState} from './photo-block.ts';

setWorkerUrl(workerUrl);
export type Entry = {id:string;minzoom:number;maxzoom:number;count:number;geometry:string;retrieved:string;technologyCounts?:Record<string,number>};
const area:[number,number,number,number]=[BOUNDS.west,BOUNDS.south,BOUNDS.east,BOUNDS.north];
const font=['Noto Sans Regular'];
const base='osm';
const palette=materials.day;
const dem={type:'raster-dem' as const,tiles:[location.origin+'/atlas/relief/{z}/{x}/{y}.png'],tileSize:256,encoding:'terrarium' as const,
  minzoom:6,maxzoom:12,bounds:[-74.22,45.23,-73.22,45.87] as [number,number,number,number]};
const vector=(key:string,minzoom:number,maxzoom:number)=>({
  type:'vector' as const, tiles:[location.origin+'/atlas/'+key+'/{z}/{x}/{y}.pbf'],minzoom,maxzoom,bounds:area
});
function basemap(): StyleSpecification {
  const layers:LayerSpecification[]=[
    {id:'paper',type:'background',paint:{'background-color':palette.land}},
    {id:'forest',source:base,'source-layer':'landcover',type:'fill',filter:['in','class','wood','grass'],paint:{'fill-color':palette.park,'fill-opacity':.65}},
    {id:'greens',source:base,'source-layer':'park',type:'fill',paint:{'fill-color':palette.park}},
    {id:'institution',source:base,'source-layer':'landuse',type:'fill',filter:['in','class','school','hospital','university','industrial'],paint:{'fill-color':palette.institution,'fill-opacity':.6}},
    {id:'terrain-shading',type:'hillshade',source:'slopes',paint:{'hillshade-exaggeration':.32,'hillshade-shadow-color':'#344239','hillshade-highlight-color':'#fff3d8','hillshade-accent-color':'#717864','hillshade-illumination-anchor':'map'}},
    {id:'water',source:base,'source-layer':'water',type:'fill',paint:{'fill-color':palette.water}},
    {id:'waterways',source:base,'source-layer':'waterway',type:'line',paint:{'line-color':palette.water,'line-width':1.7}},
    {id:'roads',source:base,'source-layer':'transportation',type:'line',filter:['!in','class','rail','ferry','transit','aerialway'],paint:{'line-color':palette.road,'line-width':['interpolate',['linear'],['zoom'],8,.25,13,1.5,16,7]}},
    {id:'arteries',source:base,'source-layer':'transportation',type:'line',filter:['in','class','motorway','trunk','primary'],paint:{'line-color':palette.artery,'line-width':['interpolate',['linear'],['zoom'],8,.75,13,2.4,16,8]}},
    {id:'rail',source:base,'source-layer':'transportation',type:'line',filter:['==','class','rail'],paint:{'line-color':'#84908d','line-dasharray':[2,2],'line-width':1}},
    {id:'toits-osm',source:base,'source-layer':'building',type:'fill-extrusion',minzoom:13,
      paint:{'fill-extrusion-color':palette.stone,
      'fill-extrusion-height':['coalesce',['get','render_height'],8],'fill-extrusion-base':['coalesce',['get','render_min_height'],0],'fill-extrusion-opacity':.97}},
    {id:'rues-label',filter:['!=','class','ferry'],source:base,'source-layer':'transportation_name',type:'symbol',minzoom:13,layout:{'symbol-placement':'line','text-field':['coalesce',['get','name:fr'],['get','name']],'text-font':font,'text-size':10.5,'text-max-angle':32},paint:{'text-color':'#e7e4dd','text-halo-color':'#2c383a','text-halo-width':1.05}},
    {id:'lieux',source:base,'source-layer':'place',type:'symbol',layout:{'text-field':['coalesce',['get','name:fr'],['get','name']],'text-font':font,'text-size':['interpolate',['linear'],['zoom'],8,11,13,15],'symbol-sort-key':['coalesce',['get','rank'],12]},paint:{'text-color':'#f7f0e5','text-halo-color':'#2c383a','text-halo-width':1.3}},
  ];
  return {version:8,glyphs:location.origin+'/glyphs/{fontstack}/{range}.pbf',sources:{
    elevation:{...dem,attribution:'<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles · Mapzen and contributors</a>'},slopes:dem,
    osm:{...vector(base,7,14),attribution:'<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}},layers};
}
export class MontrealScene {
  map: CityMap;
  ready:Promise<void>;
  private drawn=new Set<string>(['toits-osm']);
  private popup?:Popup;
  viewLayers?:()=>string[]|undefined;
  clearPopup(){this.popup?.remove();}
  clearStreet(){(this.map.getSource('selected-street') as GeoJSONSource|undefined)?.setData(collection([]));}
  selectStreet(event:CityEvent){
    this.clearPopup();this.clearStreet();
    const section=event.props.section as LineString|MultiLineString|undefined;
    const isRoad=event.kind==='road-closure'||event.kind==='traffic';
    if(!isRoad||!section&&event.lon==null)return;
    if(!this.map.getSource('selected-street')){
      this.map.addSource('selected-street',{type:'geojson',data:collection([])});
      for(const [id,color,width] of [['outline','#fff3df',9],['line','#db282d',5]] as const){
        this.map.addLayer({id:'selected-street-'+id,source:'selected-street',type:'line',filter:['==',['geometry-type'],'LineString'],
          layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':color,'line-width':width,'line-opacity':.98}});
      }
      this.map.addLayer({id:'selected-street-point',source:'selected-street',type:'circle',filter:['==',['geometry-type'],'Point'],
        paint:{'circle-radius':7,'circle-color':'#db282d','circle-stroke-color':'#fff3df','circle-stroke-width':2}});
    }
    const data=this.map.getSource('selected-street') as GeoJSONSource;
    data.setData({type:'Feature',properties:{},geometry:section??{type:'Point',coordinates:[event.lon!,event.lat!]}});
    if(section){
      const points=section.type==='LineString'?section.coordinates:section.coordinates.flat();
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
      const mobile=this.map.getContainer().clientWidth<761;
      this.map.fitBounds([Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],{
        padding:{top:85,bottom:mobile?Math.min(245,this.map.getContainer().clientHeight*.32):65,left:35,right:mobile?35:Math.min(350,this.map.getContainer().clientWidth*.32)},maxZoom:17,pitch:35,duration:650});
    }
  }
  private photos?:PhotoSurveys;
  async surveys(report:(s:SurveyState)=>void){
    if(!this.photos){
      const [module,response]=await Promise.all([import('./photo-block.ts'),fetch('/api/photo-surveys')]);
      if(!response.ok)throw Error('Catalogue photo indisponible');
      this.photos=new module.PhotoSurveys(this.map,await response.json(),report);
    }
    return this.photos;
  }
  constructor(host:HTMLElement, private selected:(f:MapGeoJSONFeature)=>void){
    this.map=new CityMap({container:host,style:basemap(),bounds:area,fitBoundsOptions:{padding:25},
      maxBounds:[[-74.22,45.23],[-73.22,45.87]],locale:english?undefined:{'NavigationControl.ZoomIn':'Zoom avant','NavigationControl.ZoomOut':'Zoom arrière','NavigationControl.ResetBearing':'Orienter vers le nord'},maxZoom:19,minZoom:7,attributionControl:{compact:true},maxPitch:70});
    this.ready=new Promise(resolve=>this.map.once('load',()=>{
      if(matchMedia('(max-width:760px)').matches){
        host.querySelector<HTMLElement>('.maplibregl-compact-show > summary')?.click();
      }
      resolve();
    }));
    this.map.addControl(new NavigationControl({visualizePitch:true}),'top-right');
    this.map.addControl(new ScaleControl({unit:'metric'}),'bottom-left');
    this.map.on('click',e=>{
      const view=this.viewLayers?.();
      const baseHits=[...this.drawn].filter(id=>this.map.getLayer(id));
      const available=view?.includes('living-motion')?[...view,...baseHits]:view??baseHits;
      const {x,y}=e.point;
      const hits=this.map.queryRenderedFeatures(view?[[x-4,y-4],[x+4,y+4]]:e.point,{layers:available});
      const f=hits.find(item=>item.source!=='territoire')??hits[0];
      if(f){
        const source=this.map.getSource(f.source);
        if(f.properties.cluster && source?.type==='geojson'){
          (source as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id).then(zoom=>this.map.easeTo({center:e.lngLat,zoom}));return;
        }
        selected(f);
        this.popup?.remove();
        const title=document.createElement('strong');
        title.textContent=tr(String(f.properties.name||(f.source==='osm'?'Bâtiment OpenStreetMap':'Élément cartographique')));
        this.popup=new Popup({closeButton:false,maxWidth:'280px'}).setLngLat(e.lngLat).setDOMContent(title).addTo(this.map);
      }
    });
  }
  home(){this.map.fitBounds(area,{padding:25,pitch:0,bearing:0,duration:450});}
  district(bounds:[number,number,number,number]){this.map.fitBounds(bounds,{padding:35,pitch:32,bearing:-15,duration:650});}
  zoomDetail(lon:number,lat:number){this.map.easeTo({center:[lon,lat],zoom:16,pitch:55,bearing:-25,duration:650});}
  tilt(){this.map.easeTo({pitch:this.map.getPitch()>10?0:53,duration:450});}
  private geometry(id:string,source:string,kind:string,color:string,vectorLayer=false){
    const common=vectorLayer?{source,'source-layer':'data'}:{source};
    let layer:LayerSpecification;
    if(id==='arrets'||id==='feux'){
      this.map.addImage(id,streetSign(id),{pixelRatio:2});
      layer={...common,id,type:'symbol',layout:{'icon-image':id,'icon-size':['interpolate',['linear'],['zoom'],8,.22,14,.36,17,1],'icon-padding':1,'icon-ignore-placement':true},paint:{'icon-opacity':['interpolate',['linear'],['zoom'],12,.62,16,1]}};
    } else if(kind==='Polygon' && id==='lod2'){
      layer={...common,id,type:'fill-extrusion',paint:{'fill-extrusion-color':'#a7b8b3','fill-extrusion-height':['get','height'],'fill-extrusion-opacity':.98}};
    } else if(id==='territoire'){
      layer={...common,id,type:'fill',paint:{'fill-color':'#4c8b78','fill-opacity':.11,'fill-outline-color':'#286148'}};
    } else if(id==='collisions-2021'){
      layer={...common,id,type:'fill',paint:{'fill-color':['interpolate',['linear'],['get','count'],1,'#f6d586',10,'#ef9e54',30,'#c35647',75,'#7c324d'],'fill-opacity':.64,'fill-outline-color':'#976d5d'}};
    } else if(kind==='Polygon'){
      layer={...common,id,type:'fill',paint:{'fill-color':color,'fill-opacity':.35,'fill-outline-color':color}};
    } else if(kind==='LineString'){
      layer={...common,id,type:'line',paint:{'line-color':color,'line-width':['interpolate',['linear'],['zoom'],9,1.4,16,4.5],'line-opacity':.83}};
    } else{
      layer={...common,id,type:'circle',paint:{'circle-color':color,'circle-radius':['interpolate',['linear'],['zoom'],9,['case',['has','point_count'],10,3],15,['case',['has','point_count'],12,6]],'circle-stroke-width':1,'circle-stroke-color':'#ffffff','circle-opacity':.94}};
    }
    this.map.addLayer(layer,id==='territoire'?'roads':'rues-label');
    this.drawn.add(id);
  }
  tiles(key:string,entry:Entry,color:string,provider?:string){
    if(this.map.getSource(key))return;
    this.map.addSource(key,{...vector(key,entry.minzoom,entry.maxzoom),attribution:provider});
    this.geometry(key,key,entry.geometry,color,true);
    if(key==='lod2')this.photos?.applyMask();
  }
  geo(id:string,data:FeatureCollection,color:string,cluster=false){
    const src=this.map.getSource(id) as GeoJSONSource|undefined;
    if(src){src.setData(data);return;}
    this.map.addSource(id,{type:'geojson',data,cluster,clusterRadius:38,clusterMaxZoom:13});
    if(cluster){
      this.geometry(id,id,'Point',color);
      this.map.addLayer({id:id+'-clusters',type:'symbol',source:id,filter:['has','point_count'],
        layout:{'text-field':['get','point_count_abbreviated'],'text-font':font,'text-size':10,'text-allow-overlap':true},
        paint:{'text-color':'#fff'}},'rues-label');
      return;
    }
    // Feeds can report points, lines or polygons on different days.
    for(const kind of ['Polygon','LineString','Point']){
      const lid=id+'-'+kind;
      this.geometry(lid,id,kind,color);
      this.map.setFilter(lid,['==',['geometry-type'],kind] as FilterSpecification);
    }
  }
  radar(){
    const url='https://geo.weather.gc.ca/geomet?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=RADAR_1KM_RRAI&STYLES=&CRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=TRUE&_='+Math.floor(Date.now()/360000);
    const source=this.map.getSource('radar') as RasterTileSource|undefined;
    if(source){source.setTiles([url]);return;}
    this.map.addSource('radar',{type:'raster',tiles:[url],tileSize:256,bounds:area,attribution:'Radar · ECCC'});
    this.map.addLayer({id:'radar',type:'raster',source:'radar',paint:{'raster-opacity':.65}},'rues-label');
  }
  visible(key:string,on:boolean){
    for(const id of [key,...['Polygon','LineString','Point','clusters'].map(k=>key+'-'+k)]){
      if(this.map.getLayer(id))this.map.setLayoutProperty(id,'visibility',on?'visible':'none');
    }
  }
}
export const collection=(features:Feature[]):FeatureCollection=>({type:'FeatureCollection',features});
