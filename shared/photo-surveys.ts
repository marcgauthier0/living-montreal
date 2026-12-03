import type {Polygon,MultiPolygon} from 'geojson';
export type SurveyMask=Polygon|MultiPolygon;
export type SurveyChunk=[lon:number,lat:number,west:number,south:number,east:number,north:number,
  offset:number,bytes:number,textures:number,digest:string];
export interface SurveyPack {
  key:string;sha:string;size:number;year:number;district:string;name:string;source:string;
  buildings:number;textures:number;coverage:SurveyMask;chunks:SurveyChunk[];
}
export interface SurveyIndex {
  version:number;release:string;years:number[];
  sources:{id:string;name:string;year:number;url:string;slug:string}[];
  packs:SurveyPack[];
}
