import {AmbientLight,Camera,Color,ConeGeometry,CylinderGeometry,DirectionalLight,IcosahedronGeometry,InstancedMesh,Matrix4,MeshLambertMaterial,Object3D,Scene,Vector3,WebGLRenderer} from 'three';
import {MercatorCoordinate,type Map as CityMap} from 'maplibre-gl';

// One trunk and one crown per municipal inventory point, batched by crown shape.
export function addStreetTrees(map:CityMap){
  const limit=map.getCanvas().clientWidth<761?3200:7500;
  const material=new MeshLambertMaterial({flatShading:true});
  const trunk=new InstancedMesh(new CylinderGeometry(.11,.16,1,5),material,limit);
  const crown=new InstancedMesh(new IcosahedronGeometry(1,0),material,limit);
  const conifer=new InstancedMesh(new ConeGeometry(1,1,7),material,limit);
  const meshes=[trunk,crown,conifer],world=new Scene(),camera=new Camera();
  for(const mesh of meshes){mesh.count=0;mesh.frustumCulled=false;world.add(mesh);}
  const sun=new DirectionalLight(0xffefd5,1.9),ambient=new AmbientLight(0xffffff,1.4);
  sun.position.set(-4,8,-3);world.add(sun,ambient);
  const origin=MercatorCoordinate.fromLngLat([-73.57,45.51]),unit=origin.meterInMercatorCoordinateUnits();
  const anchor=new Matrix4().makeTranslation(origin.x,origin.y,0).scale(new Vector3(unit,-unit,unit)).multiply(new Matrix4().makeRotationX(Math.PI/2));
  const model=new Object3D(),col=new Color();
  let renderer:WebGLRenderer,dirty=true,timer=0,lastStyle='';
  function invalidate(){dirty=true;}
  const schedule=()=>{if(!timer)timer=window.setTimeout(()=>{timer=0;invalidate();map.triggerRepaint();},230);};
  map.on('moveend',invalidate);
  map.on('sourcedata',e=>{if((e.sourceId==='tree-sites'||e.sourceId==='elevation')&&(e.tile||e.sourceDataType==='content'))schedule();});
  function populate(season:string,light:string){
    for(const mesh of meshes)mesh.count=0;
    const bounds=map.getBounds(),center=map.getCenter(),points=new Map<string,{lon:number;lat:number;name:string;distance:number}>();
    for(const f of map.queryRenderedFeatures(undefined,{layers:['tree-inventory-points']})){
      if(f.geometry.type!=='Point')continue;
      const [lon,lat]=f.geometry.coordinates;
      if(!bounds.contains([lon,lat]))continue;
      points.set(lon.toFixed(5)+','+lat.toFixed(5),{lon,lat,name:String(f.properties.name),distance:((lon-center.lng)*.7)**2+(lat-center.lat)**2});
    }
    const trees=[...points.values()].sort((a,b)=>a.distance-b.distance).slice(0,limit);
    for(const tree of trees){
      const seed=Math.abs(Math.sin(tree.lon*898.31+tree.lat*276.53)),height=6+seed*6;
      const pine=/épinette|pin (blanc|rouge|gris|noir|sylvestre)|sapin|thuya|pruche/i.test(tree.name);
      const c=MercatorCoordinate.fromLngLat([tree.lon,tree.lat]),x=(c.x-origin.x)/unit,z=(c.y-origin.y)/unit;
      const ground=map.queryTerrainElevation([tree.lon,tree.lat])??0;
      model.rotation.set(0,seed*5,0);
      model.position.set(x,ground+height*.23,z);model.scale.set(1.2,height*.46,1.2);model.updateMatrix();
      trunk.setMatrixAt(trunk.count,model.matrix);trunk.setColorAt(trunk.count++,col.set('#665441'));
      const mesh=pine?conifer:crown,r=height*(pine?.25:.33);
      model.position.y=ground+height*(pine?.59:.68);model.scale.set(r,height*(pine?.84:.34),r*.94);model.updateMatrix();
      const hue=pine?.36:season==='autumn'?.075+seed*.055:.23+seed*.055;
      col.setHSL(hue,pine?.20:season==='autumn'?.51:.24,.23+seed*.11);
      mesh.setMatrixAt(mesh.count,model.matrix);mesh.setColorAt(mesh.count++,col);
    }
    for(const mesh of meshes){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
    ambient.intensity=light==='night'?.42:1.4;sun.intensity=light==='night'?.23:light==='dusk'?1.25:1.9;
  }
  map.addSource('tree-sites',{type:'vector',tiles:[location.origin+'/atlas/arbres/{z}/{x}/{y}.pbf'],minzoom:12,maxzoom:13,
    bounds:[-74.01,45.37,-73.45,45.73],attribution:'<a href="https://donnees.montreal.ca/dataset/arbres">Arbres · Ville de Montréal</a>'});
  map.addLayer({id:'tree-inventory-points',type:'circle',source:'tree-sites','source-layer':'data',minzoom:14,paint:{'circle-opacity':0,'circle-radius':1}});
  map.addLayer({id:'street-tree-models',type:'custom',renderingMode:'3d',
    onAdd:(_,gl)=>{renderer=new WebGLRenderer({canvas:map.getCanvas(),context:gl as WebGL2RenderingContext});renderer.autoClear=false;},
    render:(_,args)=>{
      const {light,season,survey}=map.getContainer().dataset;
      if(map.getZoom()<14||!light||light==='atlas'||survey)return;
      const style=light+'/'+season;
      if(!map.isMoving()&&(dirty||lastStyle!==style)){populate(season??'',light);dirty=false;lastStyle=style;}
      if(!trunk.count)return;
      camera.projectionMatrix.fromArray(args.defaultProjectionData.mainMatrix).multiply(anchor);
      renderer.resetState();renderer.render(world,camera);
    },onRemove:()=>{clearTimeout(timer);map.off('moveend',invalidate);for(const mesh of meshes){mesh.geometry.dispose();mesh.dispose();}material.dispose();renderer.dispose();}
  },'rues-label');
}
