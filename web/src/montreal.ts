import './montreal.css';
import {Live} from './live/store.ts';
import {MontrealScene,collection,type Entry} from './montreal-scene.ts';
import {mapFeedIds} from '../../shared/map-feeds.ts';
import type {Entity,SourceRecord} from '../../shared/model.ts';
import type {FeatureCollection,Feature} from 'geojson';

const $=(id:string)=>document.getElementById(id)!;
const live=new Live(), enabled=new Set(['bixi','territoires']), states=new Map<string,HTMLElement>();
const rows=new Map<string,HTMLLabelElement>(), colors=new Map<string,string>();
const feeds=new Set<string>(mapFeedIds), liveIds=new Set(['bixi','stm','travaux','meteo']);
const catalog=new Map<string,SourceRecord>(),tileLayers=new Map<string,[string,Entry]>();
const loaded=new Set<string>(),refreshing=new Set<string>();
const date=new Intl.DateTimeFormat('fr-CA',{timeZone:'America/Toronto',dateStyle:'short',timeStyle:'short'});
const time=new Intl.DateTimeFormat('fr-CA',{timeZone:'America/Toronto',hour:'2-digit',minute:'2-digit'});
let scene:MontrealScene,selected='';
const total=(n:number)=>n.toLocaleString('fr-CA');
const districts=new Map<string,[number,number,number,number]>();
let serviceTechnology='';
function filterBroadband(){
  if(scene?.map.getLayer('internet-rues')){
    scene.map.setFilter('internet-rues',serviceTechnology?['==',['get',serviceTechnology],1]:null);
  }
}
const names:Record<string,string>={bixi:'Stations BIXI',stm:'Autobus STM',travaux:'Permis de travaux',meteo:'Météo de Montréal',jetee:'Niveau du fleuve · Jetée nº 1',osm:'Bâtiments OpenStreetMap',lod2:'Bâtiments municipaux 3D · 2020',comptages:'Comptages aux intersections',territoires:'Limites administratives','rsqa-indice-qualite-air':'Qualité de l’air · mesures','segments-routiers-de-collecte-des-temps-de-parcours':'Segments de mesure Bluetooth','temps-de-parcours-sur-des-segments-routiers-historique':'Temps de parcours · 2019','batiment-2d':'Empreintes de toits · 2016','grands-parcs-parcs-d-arrondissements-et-espaces-publics':'Parcs et espaces publics','base-de-donnees-des-zones-inondables':'Zones inondables recensées'};
function title(id:string){return names[id]??catalog.get(id)?.name??id;}
function text(tag:string,value:string){const el=document.createElement(tag);el.textContent=value;return el;}
function display(id:string,name:string,value:string,stamp:string){
  const body=$('selection');body.replaceChildren(text('strong',name||title(id)),text('span',value),text('span',stamp));
  const row=catalog.get(id);
  if(row?.category==='Réseaux et services publics')body.append(text('span',row.limitations));
  if(row?.docs){const a=document.createElement('a');a.href=row.docs;a.target='_blank';a.rel='noreferrer';a.textContent=row.provider;body.append(a);}
  $('detail').hidden=false;
}
function inspectEntity(e:Entity){
  const p=e.props;let value:string;
  if(e.source==='bixi')value=p.bikes+' vélos · '+p.docks+' bornes libres'+(p.renting?'':' · Location fermée')+(p.returning?'':' · Retour fermé');
  else if(e.source==='travaux')value='Permis '+p.permit+' · '+p.status+' · '+p.reason;
  else value='Véhicule '+p.vehicle;
  display(e.source,e.label,value,e.source==='travaux'?'Du '+date.format(Number(p.start))+' au '+date.format(Number(p.end)):'Relevé du '+date.format(e.t));
}
function findEntities(){
  const query=($('find-entity') as HTMLInputElement).value.trim().toLocaleLowerCase('fr');
  const list=$('matches');list.replaceChildren();
  if(!query)return;
  const matches=[...live.entities.values()].filter(e=>(!e.expires||e.expires>Date.now())&&(e.label+' '+e.id).toLocaleLowerCase('fr').includes(query)).slice(0,20);
  if(!matches.length){list.append(text('small','Aucun résultat courant.'));return;}
  for(const e of matches){
    const button=document.createElement('button');button.textContent=e.label;
    button.onclick=()=>{const box=document.getElementById(e.source) as HTMLInputElement;box.checked=true;void toggle(e.source,true);selected=e.id;scene.zoomDetail(e.lon,e.lat);inspectEntity(e);if(innerWidth<=740)collapse(true);};
    list.append(button);
  }
}
$('find-entity').oninput=findEntities;
function state(id:string,value:string){const el=states.get(id);if(el)el.textContent=value;}
function refreshLive(){
  if(!scene)return;
  for(const id of liveIds){
    const h=live.health.get(id);
    const records=[...live.entities.values()].filter(e=>e.source===id&&(!e.expires||e.expires>Date.now()));
    const obs=live.env.get('meteo');
    const count=id==='meteo'&&obs?1:records.length;
    state(id,!live.connected?'Hors connexion':h?.state==='dormant'?'Clé requise':h?.state==='ok'?total(count):h?.state==='stale'?'Ancien':h?.state==='error'?'Indisponible':'Connexion…');
    if(!enabled.has(id))continue;
    const points:Feature[]=records.map(e=>({type:'Feature',geometry:{type:'Point',coordinates:[e.lon,e.lat]},properties:{id:e.id,name:e.label}}));
    if(id==='meteo'&&obs){
      const w=obs.value as {temp:number;station:string;lon?:number;lat?:number;condition?:string};
      if(w.lat!=null&&w.lon!=null)points.push({type:'Feature',geometry:{type:'Point',coordinates:[w.lon,w.lat]},properties:{name:w.station,value:w.temp+' °C · '+(w.condition??''),stamp:date.format(obs.t)}});
    }
    scene.geo(id,collection(points),colors.get(id)??'#ab512b',id!=='meteo');
    scene.visible(id,true);
  }
  if(selected){const e=live.entities.get(selected);if(e&&(!e.expires||e.expires>Date.now()))inspectEntity(e);else{selected='';$('detail').hidden=true;}}
}
async function toggle(id:string,on:boolean){
  if(on)enabled.add(id);else enabled.delete(id);
  const tile=tileLayers.get(id),key=tile?.[0]??id;
  if(!scene)return;
  await scene.ready;
  if(!enabled.has(id)){scene.visible(key,false);if(id==='osm')scene.visible('toits-osm',false);return;}
  if(id==='osm'){scene.visible('toits-osm',true);return;}
  if(tile){
    scene.tiles(key,tile[1],colors.get(id)!);scene.visible(key,true);
    if(key==='internet-rues')filterBroadband();
    state(id,tileState(tile[1]));return;
  }
  if(liveIds.has(id)){refreshLive();return;}
  if(id==='radar'){scene.radar();scene.visible(id,true);state(id,'Radar ECCC');return;}
  if(refreshing.has(id))return;
  refreshing.add(id);state(id,'Chargement…');
  try {
    const r=await fetch('/api/layers/'+encodeURIComponent(id));
    if(!r.ok)throw Error();
    const data:FeatureCollection=await r.json();
    if(!enabled.has(id)){state(id,'');return;}
    scene.geo(id,data,colors.get(id)!);scene.visible(id,true);
    loaded.add(id);state(id,total(data.features.length));
  }catch{state(id,loaded.has(id)?'Ancien':'Indisponible');}
  finally{refreshing.delete(id);}
}
function groupFor(id:string,cat:string){
  if(id==='bornes-recharge-publiques')return 'Réseaux et services publics';
  if(['bixi','stm','travaux','exo'].includes(id))return 'Mobilité en direct';
  if(['osm','lod2','territoires','batiment-2d','geobase'].includes(id))return 'Maquette et territoire';
  if(id==='comptages'||id==='cifs')return 'Voirie et circulation';
  return cat;
}
function tileState(entry:Entry){
  return scene && scene.map.getZoom()<entry.minzoom?'Zoom '+entry.minzoom+'+':total(entry.technologyCounts?.[serviceTechnology]??entry.count);
}
function panel(){
  const groups=new Map<string,HTMLDetailsElement>();
  const hues=['#147359','#b85826','#4f68ae','#9873ab','#346e91','#8c663a','#6a7d36'];
  for(const r of catalog.values()){
    // The four photo campaigns share the timeline and its year-specific source links.
    if(r.id.startsWith('photos-'))continue;
    const mappable=tileLayers.has(r.id)||liveIds.has(r.id)||feeds.has(r.id)||['osm','radar'].includes(r.id);
    if(!mappable){
      if(r.docs){const a=document.createElement('a');a.className='info';a.href=r.docs;a.target='_blank';a.rel='noreferrer';a.textContent=r.name+' · '+(r.status==='unavailable'?'flux indisponible':r.auth.includes('Clé')?'clé requise':'fiche officielle');$('links').append(a);}
      continue;
    }
    const cat=groupFor(r.id,r.category);
    let section=groups.get(cat);
    if(!section){section=document.createElement('details');section.open=cat==='Mobilité en direct'||cat==='Maquette et territoire';section.append(text('summary',cat));groups.set(cat,section);$('layers').append(section);}
    const label=document.createElement('label');label.className='row';label.title=r.limitations;
    const box=document.createElement('input');box.type='checkbox';box.id=r.id;box.checked=enabled.has(r.id);box.onchange=()=>void toggle(r.id,box.checked);
    const color=({bixi:'#a44b2c',travaux:'#77529e',stm:'#157fa2',lod2:'#627c71','desserte-rues-isde':'#79538e','couverture-du-reseau-wifi-mtlwifi':'#177d77'} as Record<string,string>)[r.id]??hues[rows.size%hues.length];
    colors.set(r.id,color);
    const dot=document.createElement('i');dot.className='dot';dot.style.background=color;
    const st=text('small',tileLayers.has(r.id)?total(tileLayers.get(r.id)![1].count):'');st.className='state';
    label.append(box,dot,text('span',title(r.id)),st);section.append(label);states.set(r.id,st);rows.set(r.id,label);
    if(r.id==='desserte-rues-isde'){
      const choice=document.createElement('select');choice.id='internet-tech';choice.setAttribute('aria-label','Technologie Internet par rue');
      choice.add(new Option('Fibre ou câble coaxial',''));choice.add(new Option('Fibre','fibre'));choice.add(new Option('Câble coaxial','cable'));
      choice.onchange=()=>{serviceTechnology=choice.value;box.checked=true;void toggle(r.id,true);};
      section.append(choice);
    }
  }
  const filter=$('filter') as HTMLInputElement;
  filter.oninput=()=>{
    const query=filter.value.toLocaleLowerCase('fr');
    for(const [id,row] of rows)row.style.display=title(id).toLocaleLowerCase('fr').includes(query)?'':'none';
    const tech=$('internet-tech');
    if(tech)tech.hidden=rows.get('desserte-rues-isde')?.style.display==='none';
    for(const section of groups.values()){const found=[...section.querySelectorAll('label')].some(el=>el.style.display!=='none');section.hidden=!found;if(query&&found)section.open=true;}
  };
}
async function start(){
  const [sources,entries,areas]=await Promise.all(['/api/sources','/api/atlas','/territoires.json'].map(async url=>{const r=await fetch(url);if(!r.ok)throw Error(url);return r.json();}));
  for(const r of sources as SourceRecord[])catalog.set(r.id,r);
  const used=[...catalog.values()].filter(r=>['baked','integrated','on-demand'].includes(r.status)).length;
  $('about-count').textContent=used+' sources intégrées ou disponibles sur demande, sur '+catalog.size+' recensées.';
  for(const [key,e] of Object.entries(entries as Record<string,Entry>))tileLayers.set(e.id,[key,e]);
  for(const region of areas as {name:string;bounds:[number,number,number,number]}[]){
    districts.set(region.name,region.bounds);($('district') as HTMLSelectElement).add(new Option(region.name,region.name));
  }
  enabled.add('osm');panel();
  scene=new MontrealScene($('canvas'),f=>{
    const entity=live.entities.get(f.properties.id);
    selected=entity?.id??'';
    if(entity){inspectEntity(entity);return;}
    const id=(entries[f.source]?.id??f.source) as string;
    const capture=entries[f.source]?.retrieved;
    if(id==='osm'){display(id,f.properties.name||'Bâtiment OpenStreetMap','Hauteur de rendu · '+(f.properties.render_height??8)+' m','Source OpenStreetMap / OpenFreeMap');return;}
    display(id,f.properties.name||title(id),String(f.properties.value??''),String(f.properties.stamp??(capture?'Extrait du '+capture:'')));
  });
  await scene.ready;
  scene.map.on('zoomend',()=>{for(const [id,[,entry]] of tileLayers)if(enabled.has(id))state(id,tileState(entry));});
  ($('photo-view') as HTMLButtonElement).disabled=false;
  scene.map.on('error',e=>{if('sourceId' in e && e.sourceId==='radar')state('radar','Indisponible');else console.error(e.error);});
  setInterval(()=>{if(enabled.has('radar'))scene.radar();},360000);
  $('message').textContent='';
  live.onStatic.push(refreshLive);live.onState.push(refreshLive);live.onEnv.push(()=>{updateClock();refreshLive();});live.start();
  for(const id of enabled)void toggle(id,true);
  setInterval(()=>{for(const id of feeds)if(enabled.has(id))void toggle(id,true);},300000);
  setInterval(refreshLive,30000);
}
function updateClock(){const r=live.env.get('meteo');if(r){const w=r.value as {temp:number;station:string};$('weather').textContent=w.temp.toLocaleString('fr-CA')+' °C';$('weather').title=w.station+' · '+date.format(r.t)+' · ECCC';}$('clock').textContent=time.format(Date.now())+' · Montréal';}
$('district').onchange=()=>{
  const name=($('district') as HTMLSelectElement).value;
  if(!$('time-dock').hidden && photos?.districts().includes(name)){
    sector.value=name;photos.focus(name);return;
  }
  const bounds=districts.get(name);
  if(bounds)scene?.district(bounds);else scene?.home();
};
$('downtown').onclick=()=>{($('district') as HTMLSelectElement).value='Ville-Marie';scene?.zoomDetail(-73.5681,45.5008);};
$('home').onclick=()=>{($('district') as HTMLSelectElement).value='';scene?.home();};
$('tilt').onclick=()=>scene?.tilt();
$('about-open').onclick=()=>($('about-city') as HTMLDialogElement).showModal();
const photoButton=$('photo-view') as HTMLButtonElement;
const slider=$('time-slider') as HTMLInputElement;
const sector=$('photo-sector') as HTMLSelectElement;
let photos:Awaited<ReturnType<MontrealScene['surveys']>>|undefined;
function selectYear(){
  if(!photos)return;
  const year=photos.index.years[Number(slider.value)];
  $('time-year').textContent=String(year);
  slider.setAttribute('aria-valuetext',String(year));
  const previous=sector.value;
  photos.setYear(year);
  sector.replaceChildren(new Option('Explorer un secteur…',''));
  for(const name of photos.districts())sector.add(new Option(name,name));
  if(photos.districts().includes(previous))sector.value=previous;
  for(const tick of $('time-ticks').querySelectorAll('button'))tick.setAttribute('aria-pressed',String(tick.textContent===String(year)));
  const source=photos.index.sources.find(s=>s.year===year);
  if(source)($('photo-credit') as HTMLAnchorElement).href='https://donnees.montreal.ca/dataset/'+source.slug;
}
function closeTime(){
  photos?.stop();$('time-dock').hidden=true;
  photoButton.setAttribute('aria-pressed','false');
  photoButton.focus({preventScroll:true});
}
photoButton.onclick=async()=>{
  if(!$('time-dock').hidden){closeTime();return;}
  photoButton.disabled=true;
  try{
    photos=await scene.surveys(({text,retry})=>{
      if($('time-status').textContent!==text)$('time-status').textContent=text;
      $('photo-retry').hidden=!retry;
    });
    if(!$('time-ticks').childElementCount){
      slider.max=String(photos.index.years.length-1);slider.value=slider.max;
      for(const [i,year] of photos.index.years.entries()){
        const tick=document.createElement('button');tick.textContent=String(year);
        tick.onclick=()=>{slider.value=String(i);selectYear();};
        $('time-ticks').append(tick);
      }
    }
    $('time-dock').hidden=false;photoButton.setAttribute('aria-pressed','true');
    $('message').textContent='';selectYear();
    if(scene.map.getZoom()<13){
      const area=($('district') as HTMLSelectElement).value||'Ville-Marie';
      if(photos.districts().includes(area)){sector.value=area;photos.focus(area);}
    }
    if(innerWidth<=740)collapse(true);
    slider.focus({preventScroll:true});
  }catch(e){console.error(e);$('message').textContent='Catalogue photo indisponible. Cliquez pour réessayer.';}
  finally{photoButton.disabled=false;}
};
slider.oninput=selectYear;
sector.onchange=()=>{if(sector.value)photos?.focus(sector.value);};
$('time-close').onclick=closeTime;
$('photo-retry').onclick=()=>photos?.retry();
$('close').onclick=()=>{selected='';$('detail').hidden=true;};
function collapse(value:boolean){$('sidebar').classList.toggle('collapsed',value);$('panel-toggle').setAttribute('aria-expanded',String(!value));requestAnimationFrame(()=>scene?.map.resize());}
collapse(innerWidth<=740);$('panel-toggle').onclick=()=>collapse(!$('sidebar').classList.contains('collapsed'));
updateClock();setInterval(updateClock,30000);
start().catch(e=>{console.error(e);$('message').textContent='Impossible de charger la carte. Vérifiez le serveur local et WebGL 2, puis rechargez.';});
