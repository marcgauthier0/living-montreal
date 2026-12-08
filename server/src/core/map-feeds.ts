import type { Feature, FeatureCollection, Geometry, Position } from 'geojson';
import { BOUNDS, inBounds, type SourceRecord, type CityEvent } from '../../../shared/model.ts';
import {inMontreal} from '../../../shared/territory.ts';
import type { MapFeedId } from '../../../shared/map-feeds.ts';
import { bostonTime, csv, plain, ts, xmlAll, xmlText } from './adapter.ts';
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
  const s=String(value??'').replaceAll('/','-');
  return /Z$|[+-]\d\d:\d\d$/.test(s)?Date.parse(s):bostonTime(s);
};

function localCoordinate(coords:Position|Position[]|Position[][]|Position[][][]):Position|undefined{
  if(typeof coords[0]==='number')return inMontreal(Number(coords[1]),Number(coords[0]))?coords as Position:undefined;
  for(const part of coords as Position[]){const found=localCoordinate(part);if(found)return found;}
}
function withActivity(f:Feature,event:CityEvent){
  if((event.kind==='road-closure'||event.kind==='traffic')&&(f.geometry.type==='LineString'||f.geometry.type==='MultiLineString')){
    event.props.section=f.geometry;
  }
  f.properties={...f.properties,activity:event};
  return f;
}
export async function mapFeed(id:MapFeedId, sources:SourceRecord[], client:Pick<Http,'text'|'json'>=http):Promise<FeatureCollection> {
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
    const readings=await client.json<{eventDate:string;value:number}[]>(url.href);
    const last=readings.filter(r=>Number.isFinite(r.value)).sort((a,b)=>b.eventDate.localeCompare(a.eventDate))[0];
    if(last) features.push(feature(point(-73.552528,45.5035),'Montréal · Jetée nº 1',last.value+' m par rapport au zéro des cartes',last.eventDate));
  } else if(id==='rsqa-indice-qualite-air'){
    const [stations,readings]=await Promise.all([client.text(endpoint('rsqa-liste-des-stations')),client.text(endpoint(id))]);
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
      if(!station || !inMontreal(+station.latitude,+station.longitude))continue;
      const f=feature(point(+station.longitude,+station.latitude),station.nom,'Sous-indices · '+r.values.join(' / '),r.stamp+' Montréal');
      const t=municipalTime(r.stamp.replace(' h',':00'));
      if(t && t<=now && now-t<3*3600000)withActivity(f,{id:id+':'+key,source:id,kind:'air-quality',basis:'observed',t,expires:t+3*3600000,
        lon:+station.longitude,lat:+station.latitude,severity:1,title:'Qualité de l’air · '+station.nom,detail:r.values.join(' / '),
        props:{titleEn:'Air quality · '+station.nom},url:'https://donnees.montreal.ca/dataset/rsqa-indice-qualite-air'});
      features.push(f);
    }
  } else if(id==='seismes'){
    const atom=await client.text(endpoint(id));
    for(const entry of xmlAll(atom,'entry')){
      const [lat,lon]=xmlText(entry.inner,'georss:point').split(/\s+/).map(Number);
      if(inBounds(lat,lon))features.push(feature(point(lon,lat),xmlText(entry.inner,'title'),'Séismes Canada · 30 derniers jours'));
    }
  } else if(id==='alertes-cap'){
    const data=await client.json<FeatureCollection>(endpoint(id));
    for(const f of data.features){
      const p=f.properties??{},t=ts(p.publication_datetime),end=ts(p.expiration_datetime);
      if(f.id==null||!t||!end||end<=now||!f.geometry||!p.alert_name_fr)continue;
      features.push(withActivity(feature(f.geometry,p.alert_name_fr,plain(p.alert_text_fr),iso(t)),{
        id:id+':'+f.id,source:id,kind:'weather-alert',title:plain(p.alert_name_fr),detail:plain(p.alert_text_fr,900),
        t,end,expires:end,basis:'observed',severity:p.alert_type==='warning'?2:1,url:'https://meteo.gc.ca/',
        props:{titleEn:plain(p.alert_name_en),detailEn:plain(p.alert_text_en,900)}}));
    }
  } else {
    const url=new URL(endpoint(id));
    if(id==='travaux-routiers')url.searchParams.set('bbox',[BOUNDS.south,BOUNDS.west,BOUNDS.north,BOUNDS.east,'EPSG:4326'].join(','));
    const observation=['hydrometrie','swob','aqhi','aqhi-previsions'].includes(id);
    if(observation){
      url.searchParams.set('bbox',[BOUNDS.west,BOUNDS.south,BOUNDS.east,BOUNDS.north].join(','));
      const forecast=id==='aqhi-previsions';
      url.searchParams.set('datetime',iso(now-(forecast?0:3*3600000))+'/'+iso(now+(forecast?24*3600000:0)));
      url.searchParams.set('limit','1000');
    }
    const feed=await client.json<FeatureCollection>(url.href);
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
        const loc=localCoordinate(f.geometry.coordinates);
        if(!start||start>now||(end && end<=now)||!p.titre||!loc)continue;
        const url=String(p.lien??'');
        const category=String(p.type??'');
        const noticeKinds:Record<string,CityEvent['kind']>={'Circulation et transport':'traffic','Eau et aqueduc':'water-main','Urgence':'emergency-alert','Séances publiques':'public-meeting'};
        const type=noticeKinds[category]??'public-works';
        features.push(withActivity(feature(f.geometry,p.titre,category,String(p.date_debut??'')+' → '+String(p.date_fin??'')),{
          id:id+':'+(url||p.titre),source:id,kind:type,title:plain(p.titre,250),detail:category,
          t:start,end,expires:end,basis:'observed',severity:type==='emergency-alert'?2:1,lon:loc[0],lat:loc[1],
          url:url.startsWith('https://montreal.ca/')?url:'https://montreal.ca/avis-et-alertes',props:{}}));
      } else if(id==='travaux-routiers'){
        const start=municipalTime(p.debut),end=municipalTime(p.fin),t=municipalTime(p.miseAJour)??start;
        const loc=localCoordinate(f.geometry.coordinates);
        if(!loc||!t||!p.identifiant||(end&&end<=now))continue;
        const title=[plain(p.entrave,65),plain(p.localisation,105)].filter(Boolean).join(' · ')||plain(p.identificationDesTravaux);
        features.push(withActivity(feature(f.geometry,title,p.descriptionFrancais,String(p.debut??'')+' → '+String(p.fin??'')),{
          id:id+':'+p.identifiant,source:id,kind:/ferm[ée]|barr[ée]/i.test(String(p.entrave))?'road-closure':'traffic',title,
          detail:plain(p.descriptionFrancais,750),lon:loc[0],lat:loc[1],start,end,t,expires:end,
          basis:'scheduled',severity:/majeure/i.test(String(p.entraveType))?2:1,
          props:{titleEn:plain(p.descriptionAnglais,190),detailEn:plain(p.descriptionAnglais,750)},url:'https://www.quebec511.info/'}));
      } else {
        features.push(feature(f.geometry,p.NomRoute,p.DescriptionEtatChausseeFR,p.EnVigueurDepuis as string));
      }
    }
    features.push(...perStation.values());
  }
  return {type:'FeatureCollection',features};
}
