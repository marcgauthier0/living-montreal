import {AmbientLight,BufferAttribute,Camera,DirectionalLight,Matrix4,Mesh,MeshLambertMaterial,Scene,Vector3,WebGLRenderer} from 'three';
import {MercatorCoordinate,type Map as CityMap} from 'maplibre-gl';
import {MODELS} from './live/models.ts';

export type Miniature={id:string;type:string;lon:number;lat:number;heading:number;length?:number};
const origin=MercatorCoordinate.fromLngLat([-73.55,45.51]);
const unit=origin.meterInMercatorCoordinateUnits();
const anchor=new Matrix4().makeTranslation(origin.x,origin.y,0).scale(new Vector3(unit,-unit,unit)).multiply(new Matrix4().makeRotationX(Math.PI/2));
const modelNames:Record<string,string>={cargo:'container',container:'container',tanker:'tanker',tug:'tug',passenger:'ferry',cruise:'cruise',pilot:'boat',ferry:'ferry',fishing:'fishing',bus:'bus',car:'car'};
export class HarbourModels{
  private scene=new Scene();
  private meshes=new Map<string,Mesh>();
  private material=new MeshLambertMaterial({vertexColors:true});
  constructor(private map:CityMap){
    const camera=new Camera(),sun=new DirectionalLight(0xffeed2,2);
    sun.position.set(-200,380,-240);
    this.scene.add(new AmbientLight(0xffffff,1.55),sun);
    let renderer:WebGLRenderer;
    map.addLayer({id:'harbour-miniatures',type:'custom',renderingMode:'3d',onAdd:(_,gl)=>{
      renderer=new WebGLRenderer({canvas:map.getCanvas(),context:gl as WebGL2RenderingContext});renderer.autoClear=false;
    },render:(_,args)=>{
      if(map.getZoom()<13||!this.meshes.size)return;
      camera.projectionMatrix.fromArray(args.defaultProjectionData.mainMatrix).multiply(anchor);
      renderer.resetState();renderer.render(this.scene,camera);
    },onRemove:()=>{this.material.dispose();renderer.dispose();}});
  }
  update(items:Miniature[]){
    const keep=new Set<string>();
    for(const item of items){
      const template=MODELS[modelNames[item.type]??'boat'];
      const geo=template.geo;
      if(!geo.getAttribute('color')){
        const col=geo.getAttribute('col'),rgb=new Float32Array(col.count*3);
        for(let i=0;i<col.count;i++)rgb.set([col.getX(i),col.getY(i),col.getZ(i)],i*3);
        geo.setAttribute('color',new BufferAttribute(rgb,3));
      }
      let mesh=this.meshes.get(item.id);
      if(!mesh){mesh=new Mesh(geo,this.material);mesh.frustumCulled=false;this.scene.add(mesh);this.meshes.set(item.id,mesh);}
      mesh.geometry=geo;
      const coord=MercatorCoordinate.fromLngLat([item.lon,item.lat]);
      const ground=this.map.queryTerrainElevation([item.lon,item.lat])??0;
      mesh.position.set((coord.x-origin.x)/unit,ground+.35,(coord.y-origin.y)/unit);
      mesh.rotation.y=-item.heading*Math.PI/180;
      const metres=item.length&&item.length>=5&&item.length<=420?item.length:template.len;
      mesh.scale.setScalar(metres/template.len);keep.add(item.id);
    }
    for(const [id,mesh] of this.meshes)if(!keep.has(id)){this.scene.remove(mesh);this.meshes.delete(id);}
  }
}
