import type {GeoJSONSource,Map as CityMap} from 'maplibre-gl';
import type {Feature,MultiPolygon} from 'geojson';

/** Sweep the visible footprints away from the sun by height / tan(solar altitude).
 * A shared fill layer keeps overlapping silhouettes at the same opacity. */
export function buildingShadows(map:CityMap){
  const source='building-shadows',empty={type:'FeatureCollection',features:[]} as const;
  map.addSource(source,{type:'geojson',data:{...empty,features:[]}});
  map.addLayer({id:source,type:'fill',source,minzoom:13.5,paint:{'fill-color':'#293641','fill-opacity':.16,'fill-antialias':false}},'toits-osm');
  let az=0,alt=0,active=false,timer=0;
  function update(){
    timer=0;
    if(map.isMoving())return;
    const features:Feature<MultiPolygon>[]=[];
    if(active&&map.getZoom()>=13.5&&map.getLayoutProperty('toits-osm','visibility')!=='none'){
      const center=map.getCenter(),rad=Math.PI/180;
      const dx=-Math.sin(az*rad)/(111320*Math.cos(center.lat*rad)),dy=-Math.cos(az*rad)/111320;
      const tangent=Math.tan(Math.max(12,alt)*rad);
      for(const f of map.queryRenderedFeatures(undefined,{layers:['toits-osm']})){
        if(f.geometry.type!=='Polygon'&&f.geometry.type!=='MultiPolygon')continue;
        const distance=Math.min(200,Number(f.properties.render_height??8)/tangent);
        const polygons:MultiPolygon['coordinates']=[];
        for(const rings of f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates){
          const shifted=rings.map(r=>r.map(([x,y])=>[x+dx*distance,y+dy*distance]));
          polygons.push(shifted);
          for(let k=0;k<rings.length;k++){
            const r=rings[k],s=shifted[k];
            for(let i=1;i<r.length;i++){
              polygons.push([[r[i-1],r[i],s[i],s[i-1],r[i-1]]]);
            }
          }
        }
        features.push({type:'Feature',properties:{},geometry:{type:'MultiPolygon',coordinates:polygons}});
      }
    }
    (map.getSource(source) as GeoJSONSource)?.setData({type:'FeatureCollection',features});
  }
  function schedule(){if(!timer)timer=window.setTimeout(update,190);}
  map.on('moveend',schedule);
  map.on('sourcedata',e=>{if(e.sourceId==='osm'&&e.tile)schedule();});
  map.on('remove',()=>clearTimeout(timer));
  return (enabled:boolean,azimuth:number,altitude:number)=>{
    active=enabled;az=azimuth;alt=altitude;
    map.setLayoutProperty(source,'visibility',enabled?'visible':'none');
    schedule();
  };
}
