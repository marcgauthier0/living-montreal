import { Camera, Matrix4, Mesh, Scene, Texture, Vector3, WebGLRenderer, type Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MercatorCoordinate, type Map as CityMap, type GeoJSONSource } from 'maplibre-gl';
import type {FeatureCollection,MultiPolygon} from 'geojson';
import type {SurveyIndex,SurveyMask,SurveyPack,SurveyChunk} from '../../shared/photo-surveys.ts';

interface Candidate {key:string;pack:SurveyPack;index:number;chunk:SurveyChunk}
interface Loaded {scene:Group;matrix:Matrix4;mask:SurveyMask}
export interface SurveyState {text:string;retry:boolean}
const MIN_ZOOM=15.5;
const empty:FeatureCollection={type:'FeatureCollection',features:[]};

function dispose(group:Group){
  const textures=new Set<Texture>();
  group.traverse(object=>{
    if(!(object instanceof Mesh))return;
    object.geometry.dispose();
    for(const material of Array.isArray(object.material)?object.material:[object.material]){
      if(material.map)textures.add(material.map);
      material.dispose();
    }
  });
  for(const texture of textures){
    if(typeof ImageBitmap!=='undefined' && texture.image instanceof ImageBitmap)texture.image.close();
    texture.dispose();
  }
}

export class PhotoSurveys{
  private loader=new GLTFLoader();
  private active=false;
  private current=-1;
  private candidates:Candidate[]=[];
  private wanted=new Map<string,Candidate>();
  private loaded=new Map<string,Loaded>();
  private pending=new Map<string,AbortController>();
  private failed=new Set<string>();
  private maskFrame=0;
  constructor(private map:CityMap,readonly index:SurveyIndex,private report:(s:SurveyState)=>void){
    map.addSource('survey-coverage',{type:'geojson',data:empty});
    map.addLayer({id:'survey-coverage',type:'fill',source:'survey-coverage',maxzoom:MIN_ZOOM,
      paint:{'fill-color':'#b97237','fill-opacity':.2,'fill-outline-color':'#925420'}},'roads');
    const camera=new Camera(), scene=new Scene();
    let renderer:WebGLRenderer;
    map.addLayer({id:'survey-photos',type:'custom',renderingMode:'3d',
      onAdd:(_,gl)=>{renderer=new WebGLRenderer({canvas:map.getCanvas(),context:gl as WebGL2RenderingContext});renderer.autoClear=false;},
      render:(_,args)=>{
        if(!this.active||map.getZoom()<MIN_ZOOM||!this.loaded.size)return;
        renderer.resetState();
        for(const model of this.loaded.values()){
          camera.projectionMatrix.fromArray(args.defaultProjectionData.mainMatrix).multiply(model.matrix);
          scene.add(model.scene);renderer.render(scene,camera);scene.remove(model.scene);
        }
      },
      onRemove:()=>{this.stop();renderer.dispose();}
    },'lieux');
    map.on('moveend',()=>{if(this.active)this.update();});
    map.on('click','survey-coverage',e=>{
      if(this.active&&map.getZoom()<MIN_ZOOM)map.easeTo({center:e.lngLat,zoom:16.8,pitch:50,duration:650});
    });
  }
  setYear(year:number){
    if(!this.index.years.includes(year))return;
    this.active=true;this.current=year;this.failed.clear();
    this.map.getContainer().dataset.survey='active';
    if(this.map.getTerrain())this.map.setTerrain(null);
    const packs=this.index.packs.filter(p=>p.year===year);
    this.candidates=packs.flatMap(pack=>pack.chunks.map((chunk,index)=>({key:pack.key+'/'+index,pack,chunk,index})));
    (this.map.getSource('survey-coverage') as GeoJSONSource).setData({type:'FeatureCollection',
      features:packs.map(p=>({type:'Feature',geometry:p.coverage,properties:{district:p.district}}))});
    this.update();
  }
  districts(){return [...new Set(this.index.packs.filter(p=>p.year===this.current).map(p=>p.district))].sort((a,b)=>a.localeCompare(b,'fr'));}
  focus(district:string){
    const sites=this.candidates.filter(c=>c.pack.district===district);
    if(!sites.length)return;
    // Prefer a central occupied cell so a winding or fragmented survey opens on a building.
    const x=sites.reduce((n,s)=>n+s.chunk[0],0)/sites.length,y=sites.reduce((n,s)=>n+s.chunk[1],0)/sites.length;
    const best=sites.reduce((a,b)=>Math.hypot((a.chunk[0]-x)*.7,a.chunk[1]-y)<Math.hypot((b.chunk[0]-x)*.7,b.chunk[1]-y)?a:b);
    this.map.easeTo({center:[best.chunk[0],best.chunk[1]],zoom:16.8,pitch:52,bearing:18,duration:650});
  }
  stop(){
    delete this.map.getContainer().dataset.survey;
    this.active=false;this.wanted.clear();this.failed.clear();
    for(const controller of this.pending.values())controller.abort();
    for(const model of this.loaded.values())dispose(model.scene);
    this.loaded.clear();this.applyMask();
    (this.map.getSource('survey-coverage') as GeoJSONSource|undefined)?.setData(empty);
    this.map.triggerRepaint();
  }
  retry(){this.failed.clear();this.update();}
  applyMask(){
    const polys:MultiPolygon['coordinates']=[];
    for(const {mask} of this.loaded.values()){
      if(mask.type==='Polygon')polys.push(mask.coordinates);else polys.push(...mask.coordinates);
    }
    for(const id of ['toits-osm','buildings-roof','lod2'])if(this.map.getLayer(id)){
      this.map.setFilter(id,polys.length?['!', ['within',{type:'MultiPolygon',coordinates:polys}]]:null);
    }
  }
  private changed(){
    if(!this.maskFrame)this.maskFrame=requestAnimationFrame(()=>{this.maskFrame=0;this.applyMask();this.map.triggerRepaint();});
  }
  private update(){
    const b=this.map.getBounds(),center=this.map.getCenter();
    const visible=this.map.getZoom()<MIN_ZOOM?[]:this.candidates.filter(({chunk:c})=>
      c[2]<=b.getEast()&&c[4]>=b.getWest()&&c[3]<=b.getNorth()&&c[5]>=b.getSouth());
    const dist=(c:SurveyChunk)=>((c[0]-center.lng)*.7)**2+(c[1]-center.lat)**2;
    visible.sort((a,b)=>dist(a.chunk)-dist(b.chunk));
    this.wanted.clear();let textures=0;
    for(const item of visible){
      if(textures>=200||this.wanted.size>=20)break;
      this.wanted.set(item.key,item);textures+=item.chunk[8];
    }
    for(const [key,job] of this.pending)if(!this.wanted.has(key))job.abort();
    let removed=false;
    for(const [key,model] of this.loaded)if(!this.wanted.has(key)){dispose(model.scene);this.loaded.delete(key);removed=true;}
    if(removed)this.changed();
    this.pump();
  }
  private pump(){
    if(!this.active)return;
    for(const item of this.wanted.values()){
      if(this.pending.size>=3)break;
      if(!this.loaded.has(item.key)&&!this.pending.has(item.key)&&!this.failed.has(item.key))void this.load(item);
    }
    const missing=[...this.wanted.keys()].filter(k=>this.failed.has(k)).length;
    const count=[...this.wanted.keys()].filter(k=>this.loaded.has(k)).length;
    const text=this.map.getZoom()<MIN_ZOOM?'Les zones ambrées indiquent les relevés. Zoomez ou choisissez un secteur.':
      !this.wanted.size?'Aucun bâtiment photographié dans cette vue pour '+this.current+'.':
      missing?'Certaines photos sont indisponibles.':count<this.wanted.size?'Chargement des photos…':
      'Photos de '+this.current+' autour du centre de la vue.';
    this.report({text,retry:missing>0});
  }
  private async load(item:Candidate){
    const ctrl=new AbortController();this.pending.set(item.key,ctrl);
    try{
      const res=await fetch('/api/photo-surveys/'+item.key+'-'+item.chunk[9]+'.glb',{signal:ctrl.signal});
      if(!res.ok)throw Error('Photo HTTP '+res.status);
      const gltf=await this.loader.parseAsync(await res.arrayBuffer(),'');
      if(ctrl.signal.aborted||!this.wanted.has(item.key)){dispose(gltf.scene);return;}
      const origin=MercatorCoordinate.fromLngLat([item.chunk[0],item.chunk[1]]),s=origin.meterInMercatorCoordinateUnits();
      const matrix=new Matrix4().makeTranslation(origin.x,origin.y,0).scale(new Vector3(s,-s,s)).multiply(new Matrix4().makeRotationX(Math.PI/2));
      this.loaded.set(item.key,{scene:gltf.scene,matrix,mask:gltf.parser.json.asset.extras.mask});
      this.changed();
    }catch{if(!ctrl.signal.aborted)this.failed.add(item.key);}
    finally{this.pending.delete(item.key);this.pump();}
  }
}
