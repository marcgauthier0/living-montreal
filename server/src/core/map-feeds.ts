import type { Feature, FeatureCollection, Geometry, Position } from 'geojson';
import { BOUNDS, inBounds, type SourceRecord } from '../../../shared/model.ts';
import type { MapFeedId } from '../../../shared/map-feeds.ts';
import { bostonTime, csv, xmlAll, xmlText } from './adapter.ts';
import { Http } from './http.ts';

type Props = Record<string, unknown>;
const http = new Http(new AbortController().signal);
function feature(geometry: Geometry, name: unknown, value: unknown, stamp = ''): Feature {
  return {type:'Feature',geometry,properties:{name:String(name ?? ''),value:String(value ?? ''),stamp}};
}
function hasLocalPoint(coords: Position | Position[] | Position[][] | Position[][][]): boolean {
  if (!Array.isArray(coords[0])) return inBounds(Number(coords[1]),Number(coords[0]));
  return (coords as Position[]).some(hasLocalPoint);
}
const point = (lon:number,lat:number): Geometry => ({type:'Point',coordinates:[lon,lat]});
const iso = (t:number)=>new Date(t).toISOString();
const municipalTime = (value:unknown) => {
  const s=String(value??'');
  return /Z$|[+-]\d\d:\d\d$/.test(s)?Date.parse(s):bostonTime(s);
};

export async function mapFeed(id:MapFeedId, sources:SourceRecord[]):Promise<FeatureCollection> {
  const endpoint = (key:string) => {
    const url=sources.find(s=>s.id===key)?.endpoint;
    if(!url)throw Error('Source sans adresse');
    return url;
  };
  const now=Date.now();
  let features:Feature[]=[];
  if(id==='jetee'){
    const url=new URL('https://api-sine.dfo-mpo.gc.ca/api/v1/stations/5cebf1e03d0f4a073c4bbdd7/data');
    url.search=new URLSearchParams({'time-series-code':'wlo',from:iso(now-86400000),to:iso(now)}).toString();
    const readings=await http.json<{eventDate:string;value:number}[]>(url.href);
    const last=readings.filter(r=>Number.isFinite(r.value)).sort((a,b)=>b.eventDate.localeCompare(a.eventDate))[0];
    if(last) features.push(feature(point(-73.552528,45.5035),'Montréal · Jetée nº 1',last.value+' m par rapport au zéro des cartes',last.eventDate));
  } else if(id==='rsqa-indice-qualite-air'){
    const [stations,readings]=await Promise.all([http.text(endpoint('rsqa-liste-des-stations')),http.text(endpoint(id))]);
    const locations=new Map(csv(stations).map(r=>[Number(r.numero_station),r]));
    const latest=new Map<number,{stamp:string;values:string[]}>();
    for(const r of csv(readings)){
      const key=Number(r.stationId),stamp=r.date+' '+r.heure.padStart(2,'0')+' h';
      const old=latest.get(key);
      if(!old || old.stamp<stamp)latest.set(key,{stamp,values:[]});
      if(latest.get(key)!.stamp===stamp)latest.get(key)!.values.push(r.pollutant+' '+r.valeur);
    }
    for(const [key,r] of latest){
      const station=locations.get(key);
      if(station && inBounds(+station.latitude,+station.longitude))
        features.push(feature(point(+station.longitude,+station.latitude),station.nom,'Sous-indices · '+r.values.join(' / '),r.stamp+' Montréal'));
    }
  } else if(id==='seismes'){
    const atom=await http.text(endpoint(id));
    for(const entry of xmlAll(atom,'entry')){
      const [lat,lon]=xmlText(entry.inner,'georss:point').split(/\s+/).map(Number);
      if(inBounds(lat,lon))features.push(feature(point(lon,lat),xmlText(entry.inner,'title'),'Séismes Canada · 30 derniers jours'));
    }
  } else if(id==='alertes-cap'){
    // Citypage exposes the official warnings for the entire Montréal forecast region.
    const page=await http.json<{properties:{warnings: {description?:{fr?:string};type?:{fr?:string};url?:{fr?:string}}[]}}>(endpoint('meteo'));
    features=(page.properties.warnings??[]).map(w=>feature(point(-73.57,45.51),w.description?.fr||w.type?.fr||'Alerte météo pour Montréal',w.url?.fr||'Avis régional ECCC'));
  } else {
    const url=new URL(endpoint(id));
    const observation=['hydrometrie','swob','aqhi','aqhi-previsions'].includes(id);
    if(observation){
      url.searchParams.set('bbox',[BOUNDS.west,BOUNDS.south,BOUNDS.east,BOUNDS.north].join(','));
      const forecast=id==='aqhi-previsions';
      url.searchParams.set('datetime',iso(now-(forecast?0:3*3600000))+'/'+iso(now+(forecast?24*3600000:0)));
      url.searchParams.set('limit','1000');
    }
    const feed=await http.json<FeatureCollection>(url.href);
    if(!Array.isArray(feed.features))throw Error('Collection géographique invalide');
    const perStation=new Map<string,Feature>();
    for(const f of feed.features){
      if(!f.geometry || f.geometry.type==='GeometryCollection' || !hasLocalPoint(f.geometry.coordinates))continue;
      const p:Props=f.properties??{};
      if(observation){
        const key=String(p.STATION_NUMBER??p['msc_id-value']??p['tc_id-value']??p['stn_id-value']??p.location_id??JSON.stringify(f.geometry.coordinates));
        const stamp=String(p.DATETIME??p.obs_date_tm??p.forecast_datetime??p.observation_datetime??'');
        const prev=perStation.get(key);
        if(prev && (id==='aqhi-previsions'?prev.properties!.stamp<=stamp:prev.properties!.stamp>=stamp))continue;
        const label=p.STATION_NAME??p['stn_nam-value']??p.location_name_fr??key;
        const values = id==='hydrometrie'?[p.LEVEL!=null?p.LEVEL+' m':null,p.DISCHARGE!=null?p.DISCHARGE+' m³/s':null]:
          id==='swob'?[p.air_temp!=null?p.air_temp+' °C':null,'Observation météo']:['Cote air santé '+(p.aqhi??'indisponible')];
        const credit=p['data_attrib_not-value'];
        if(credit)values.push(String(credit).split(' | ').at(-1)??'');
        perStation.set(key,feature(f.geometry,label,values.filter(Boolean).join(' · '),stamp));
      } else if(id==='avis-alertes'){
        const start=municipalTime(p.date_debut),end=municipalTime(p.date_fin);
        if((start && start>now)||(end && end<now))continue;
        features.push(feature(f.geometry,p.titre,p.type,String(p.date_debut??'')+' → '+String(p.date_fin??'')));
      } else if(id==='travaux-routiers'){
        features.push(feature(f.geometry,p.identificationDesTravaux??p.localisation,p.entrave,String(p.debut??'')+' → '+String(p.fin??'')));
      } else {
        features.push(feature(f.geometry,p.NomRoute,p.DescriptionEtatChausseeFR,p.EnVigueurDepuis as string));
      }
    }
    features.push(...perStation.values());
  }
  return {type:'FeatureCollection',features};
}
