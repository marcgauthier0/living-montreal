import polygons from './territory-mask.json' with { type: 'json' };
import { inBounds } from './model.ts';
const regions = polygons.map(rings=>{
  const shell=rings[0], bounds=[Infinity,Infinity,-Infinity,-Infinity];
  for(const [x,y] of shell){bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.min(bounds[1],y);bounds[2]=Math.max(bounds[2],x);bounds[3]=Math.max(bounds[3],y);}
  return {bounds,rings};
});
function inRing(x:number,y:number,ring:number[][]){
  let hit=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [ax,ay]=ring[i],[bx,by]=ring[j];
    if((ay>y)!==(by>y) && x<(bx-ax)*(y-ay)/(by-ay)+ax)hit=!hit;
  }
  return hit;
}
export function inMontreal(lat:number,lon:number){
  return inBounds(lat,lon)&&regions.some(({bounds:[w,s,e,n],rings})=>lon>=w&&lon<=e&&lat>=s&&lat<=n&&inRing(lon,lat,rings[0])&&!rings.slice(1).some(r=>inRing(lon,lat,r)));
}
