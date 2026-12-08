import {english,tr} from './language.ts';
import {HarbourLight} from './harbour-light.ts';
import {fullscreenView} from './fullscreen-view.ts';
import {RecordedTrips} from './recorded-trips.ts';
import {LivingView} from './living-view.ts';
import type {Live} from './live/store.ts';
import type {Entity} from '../../shared/model.ts';
import type {Map as CityMap, LayerSpecification, MapGeoJSONFeature} from 'maplibre-gl';
import type {Entry} from './montreal-scene.ts';

const byId = (id:string) => document.getElementById(id)!;
const modes = ['surface', 'living','harbour', 'metro', 'water', 'wire', 'night', 'dusk', 'history','future'] as const;
type Mode = typeof modes[number];
const places: [string, number, number, number, number][] = [
  ['Mont Royal', -73.5873, 45.5034, 15, 145],
  ['Vieux-Port', -73.5501, 45.5074, 15, -36],
  ['Stade olympique', -73.5539, 45.5579, 15, -22],
  ['Île Sainte-Hélène', -73.5337, 45.5114, 15, 28],
  ['Marché Jean-Talon', -73.6149, 45.5365, 16, -35],
  ['Canal de Lachine', -73.5772, 45.4792, 15, 35],
  ['Aéroport Montréal-Trudeau', -73.7444, 45.4668, 14, -35]
];
const services = [
  {id:'potable', text:'Eau potable', match:'eau potable', color:'#56caff'},
  {id:'sewer', text:'Eaux usées', match:'eaux usées', color:'#ffc47a'},
  {id:'storm', text:'Eaux pluviales', match:'eaux pluviales', color:'#76dfca'}
];
const descriptions: Record<Mode,string> = {
  harbour:'Lumière du soir en aperçu · positions AIS reçues sur le Saint-Laurent.',
  surface:'', metro:'Parcours STM en couleur · points blancs pour les stations. Cliquez sur une ligne ou une station.',
  living:'Métro selon l’horaire STM. Avions et autobus aux positions reçues, avec transition entre relevés. Les points roses indiquent une variation à une station BIXI.',
  water:'Pointillés · rues associées à un réseau. Traits pleins · ouvrages cartographiés. Cliquez sur un trait pour connaître sa source. Profondeur inconnue.',
  wire:'Contours des bâtiments et des rues. Les empreintes apparaissent au zoom de quartier.',
  night:'Aperçu de la ville de nuit.', dusk:'Aperçu de la ville au crépuscule.',
  history:'Positions archivées pendant l’exploitation du serveur.',future:'Projets annoncés · les points indiquent les secteurs des futures stations.'
};

export class CityViews {
  mode: Mode = 'surface';
  private layers: {id:string; modes:Mode[]; selectable:boolean}[] = [];
  private mounted = new Set<string>();
  private interval?: number;
  private opacity = 0.55;
  private labels=true;
  private filter = new Set(services.map(s=>s.id));
  private select = byId('view-mode') as HTMLSelectElement;
  private history:RecordedTrips;
  private living:LivingView;
  private light:HarbourLight;
  private gaugeChecked=0;
  private async gauge(){
    if(Date.now()-this.gaugeChecked<300000)return;
    this.gaugeChecked=Date.now();
    const output=byId('river-level');
    try{
      const r=await fetch('/api/layers/jetee');
      if(!r.ok)throw Error();
      const reading=(await r.json()).features?.[0]?.properties;
      const t=Date.parse(reading?.stamp),level=Number.parseFloat(reading?.value);
      if(!Number.isFinite(t)||!Number.isFinite(level)||Date.now()-t>86400000)throw Error();
      const when=new Intl.DateTimeFormat(english?'en-CA':'fr-CA',{timeZone:'America/Toronto',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(t);
      output.textContent=(english?'Pier No. 1 · ':'Jetée nº 1 · ')+level.toLocaleString(english?'en-CA':'fr-CA')+(english?' m above chart datum · ':' m au-dessus du zéro des cartes · ')+when;
    }catch{output.textContent=english?'Pier No. 1 · reading unavailable':'Jetée nº 1 · relevé indisponible';}
  }
  private syncLight:()=>void;
  constructor(private map: CityMap, private waterEntry:Entry, live:Live, private changing:()=>void, selectVessel:(entity:Entity)=>void){
    this.living=new LivingView(map,live,selectVessel);
    this.history=new RecordedTrips(map);
    const tideTimer=window.setInterval(()=>{if(this.mode==='harbour'&&!document.hidden)void this.gauge();},300000);
    map.on('remove',()=>clearInterval(tideTimer));
    const season=byId('surface-season') as HTMLSelectElement;
    this.light=new HarbourLight(map);
    const lighting=byId('light-mode') as HTMLSelectElement;
    lighting.onchange=()=>{
      const choice=lighting.value;
      if(!['living','harbour','surface','night','dusk'].includes(this.mode))this.show('living');
      lighting.value=choice;
      this.syncLight();
    };
    this.syncLight=()=>{
      const wx=live.env.get('meteo');
      this.light.set(this.mode,season.value,String((wx?.value as {condition?:string})?.condition??''),wx?.t??0,lighting.value);
    };
    live.onEnv.push(this.syncLight);
    season.onchange=()=>{
      if(!['surface','living','harbour','night','dusk'].includes(this.mode))this.show('surface');
      this.syncLight();
    };
    this.select.disabled = false;
    this.select.onchange = ()=>this.show(this.select.value as Mode,true);
    byId('view-close').onclick = ()=>this.show('surface');
    const slider = byId('surface-alpha') as HTMLInputElement;
    const names=byId('view-names') as HTMLInputElement;
    names.onchange=()=>{
      this.labels=names.checked;
      for(const id of ['rues-label','lieux'])this.map.setLayoutProperty(id,'visibility',this.labels?'visible':'none');
      this.updateLayers();
    };
    slider.oninput=()=>{
      this.opacity=Number(slider.value)/100;
      byId('alpha-value').textContent=slider.value+' %';
      this.updateSurface();
    };
    for(const service of services){
      const label=document.createElement('label'), input=document.createElement('input');
      input.type='checkbox'; input.checked=true; input.id='view-'+service.id;
      input.addEventListener('change',()=>{
        if(input.checked)this.filter.add(service.id);else this.filter.delete(service.id);
        this.updateLayers();
      });
      label.style.setProperty('--swatch',service.color);
      label.append(input,tr(service.text));byId('water-filters').append(label);
    }
    const place=byId('view-place') as HTMLSelectElement;
    places.forEach(([name],i)=>place.add(new Option(name,String(i))));
    const visit=(i:number)=>{
      const [,lng,lat,zoom,bearing]=places[i];place.value=String(i);
      this.map.flyTo({center:[lng,lat],zoom,pitch:55,bearing,duration:1800});
    };
    place.onchange=()=>{this.stopTour();if(place.value!=='')visit(Number(place.value));};
    byId('view-tour').onclick=()=>{
      if(this.interval!==undefined){this.stopTour();return;}
      let i=place.value===''?0:Number(place.value);
      visit(i);byId('view-tour').textContent=tr('Arrêter la visite');
      this.interval=window.setInterval(()=>{i=(i+1)%places.length;visit(i);},7500);
    };
    this.map.on('dragstart',()=>this.stopTour());
    fullscreenView(map);
    this.show('living',true);
    this.bindBookmarks();
  }
  stopTour(){
    if(this.interval!==undefined)window.clearInterval(this.interval);
    this.interval=undefined;byId('view-tour').textContent=tr('Visite automatique');
  }
  private add(layer:LayerSpecification, modes:Mode[], selectable=false){
    this.map.addLayer(layer);
    this.layers.push({id:layer.id,modes,selectable});
  }
  private mount(mode:Mode){
    if(mode==='surface')return;
    const all=modes.filter(m=>!['surface','living','harbour','night','dusk'].includes(m));
    if(!this.mounted.has('background')){
      this.add({id:'view-ground',type:'background',paint:{'background-color':'#102630'}},all);
      this.add({id:'view-river',source:'osm','source-layer':'water',type:'fill',paint:{'fill-color':'#204450'}},all);
      this.add({id:'view-streets',source:'osm','source-layer':'transportation',type:'line',paint:{'line-color':'#8da7aa','line-width':['interpolate',['linear'],['zoom'],8,.4,13,1.2,17,4]}},all);
      this.add({id:'view-blocks',source:'osm','source-layer':'building',minzoom:13,type:'line',paint:{'line-color':'#799897','line-width':.9}},all);
      this.add({id:'view-place-label',source:'osm','source-layer':'place',type:'symbol',layout:{'text-field':['coalesce',['get',english?'name:en':'name:fr'],['get','name']],'text-font':['Noto Sans Regular'],'text-size':11},paint:{'text-color':'#9bb9ba','text-halo-color':'#102630','text-halo-width':1}},all);
      this.add({id:'view-street-label',source:'osm','source-layer':'transportation_name',type:'symbol',minzoom:14,layout:{'symbol-placement':'line','text-field':['get','name'],'text-font':['Noto Sans Regular'],'text-size':10},paint:{'text-color':'#a3b7b5','text-halo-color':'#102630','text-halo-width':1.2}},all);
      this.mounted.add('background');
    }
    if((mode==='metro'||mode==='living') && !this.mounted.has('metro')){
      this.map.addSource('metro-stm',{type:'geojson',data:'/views/metro.geojson',attribution:english?'Routes and stations © STM':'Parcours et stations © STM'});
      const source='metro-stm';
      this.add({id:'view-tracks',type:'line',source,filter:['==',['geometry-type'],'LineString'],layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':['get','color'],'line-width':['interpolate',['linear'],['zoom'],8,2.5,12,5,16,8]}},['metro','living'],true);
      this.add({id:'view-stations',type:'circle',source,filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':['interpolate',['linear'],['zoom'],8,2,12,4.3,16,7],'circle-color':'#fff9e8','circle-stroke-color':'#223843','circle-stroke-width':1.2}},['metro'],true);
      this.add({id:'view-station-names',type:'symbol',source,minzoom:11,filter:['==',['geometry-type'],'Point'],layout:{'text-field':['get','name'],'text-font':['Noto Sans Regular'],'text-size':12,'text-anchor':'left','text-offset':[.7,0]},paint:{'text-color':'#fffbef','text-halo-color':'#102630','text-halo-width':1.7}},['metro'],true);
      this.mounted.add('metro');
    }
    if(mode==='water' && !this.mounted.has(mode)){
      this.map.addSource('view-water-roads',{type:'vector',tiles:[location.origin+'/atlas/eau-voirie/{z}/{x}/{y}.pbf'],minzoom:this.waterEntry.minzoom,maxzoom:this.waterEntry.maxzoom,attribution:'Plan d’intervention © Ville de Montréal'});
      services.forEach((service,i)=>{
        this.add({id:'view-road-'+service.id,type:'line',source:'view-water-roads','source-layer':'data',
          filter:['in',service.match,['get','value']],paint:{'line-color':service.color,'line-width':['interpolate',['linear'],['zoom'],9,.6,13,1.5,16,2.6],
          'line-offset':['interpolate',['linear'],['zoom'],9,(i-1)*.6,13,(i-1)*2,16,(i-1)*4],'line-dasharray':[2,2]}},[mode],true);
      });
      this.map.addSource('hydro-osm',{type:'geojson',data:'/views/hydro.geojson',attribution:'© OpenStreetMap contributors'});
      this.add({id:'view-hydro',type:'line',source:'hydro-osm',paint:{'line-color':'#f3eefa','line-width':['interpolate',['linear'],['zoom'],9,2,15,4.5]}},[mode],true);
      this.mounted.add(mode);
    }
    if(mode==='history'&&!this.mounted.has(mode)){
      this.map.addSource('view-history',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
      this.add({id:'view-recorded-buses',source:'view-history',type:'circle',paint:{'circle-radius':6,'circle-color':'#efb45b','circle-stroke-width':1,'circle-stroke-color':'#fff'}},[mode],true);
      this.mounted.add(mode);
    }
    if(mode==='future'&&!this.mounted.has(mode)){
      this.map.addSource('view-future',{type:'geojson',data:'/views/planned.geojson',attribution:'STM'});
      this.add({id:'view-planned',source:'view-future',type:'circle',paint:{'circle-radius':8,'circle-color':'#102630','circle-stroke-color':'#79caff','circle-stroke-width':3}},[mode],true);
      this.add({id:'view-planned-names',source:'view-future',type:'symbol',layout:{'text-field':['get','name'],'text-font':['Noto Sans Regular'],'text-anchor':'bottom','text-offset':[0,-1],'text-size':12},paint:{'text-color':'#fff','text-halo-color':'#102630','text-halo-width':1.5}},[mode],true);
      this.mounted.add(mode);
    }
  }
  private updateSurface(){
    if(!this.map.getLayer('view-ground'))return;
    const dusk=this.mode==='dusk',wire=this.mode==='wire';
    this.map.setPaintProperty('view-ground','background-color',dusk?'#4a3841':wire?'#10241e':'#102630');
    this.map.setPaintProperty('view-streets','line-color',wire?'#62df9c':dusk?'#f4c395':this.mode==='night'?'#ccb58a':'#92b4bb');
    this.map.setPaintProperty('view-blocks','line-color',wire?'#72f5a9':dusk?'#f9cbab':'#94b5af');
    const alpha=this.mode==='metro'||this.mode==='water'?this.opacity:1;
    this.map.setPaintProperty('view-streets','line-opacity',alpha*.77);
    this.map.setPaintProperty('view-blocks','line-opacity',alpha);
    this.map.setPaintProperty('view-river','fill-opacity',alpha);
  }
  private updateLayers(){
    for(const layer of this.layers){
      const nameLayer=layer.id.endsWith('-label')||layer.id.endsWith('-names');
      const active=layer.modes.includes(this.mode)&&(!nameLayer||this.labels)&&(!layer.id.startsWith('view-road-')||this.filter.has(layer.id.slice(10)));
      this.map.setLayoutProperty(layer.id,'visibility',active?'visible':'none');
    }
  }
  show(mode:Mode, focus=false){
    if(!modes.includes(mode))return;
    this.stopTour();this.changing();
    if(this.mode==='history')this.history.close();
    if(this.motion())this.living.close();
    this.mode=mode;this.select.value=mode;
    const lighting=byId('light-mode') as HTMLSelectElement;
    if(mode==='dusk'||mode==='harbour')lighting.value='dusk';
    if(mode==='night')lighting.value='night';
    if(mode==='living')lighting.value='auto';
    this.mount(mode);this.updateLayers();this.updateSurface();
    if(this.map.getLayer('view-tracks'))this.map.setPaintProperty('view-tracks','line-opacity',mode==='living'?.42:1);
    byId('living-status').hidden=!this.motion();
    byId('find-ship').hidden=!this.motion();
    byId('river-level').hidden=mode!=='harbour';
    if(mode==='harbour')void this.gauge();
    if(this.motion())this.living.open();
    this.syncLight();
    byId('view-dock').hidden=mode==='surface';
    byId('view-caption').textContent=mode==='history'?'':tr(descriptions[mode]);
    byId('view-title').textContent=this.select.selectedOptions[0].text;
    byId('alpha-row').hidden=mode!=='metro'&&mode!=='water';
    byId('water-filters').hidden=mode!=='water';
    byId('metro-key').hidden=mode!=='metro';
    byId('history-controls').hidden=mode!=='history';
    byId('project-source').hidden=mode!=='future';
    if(mode==='history')void this.history.open();
    if(focus&&mode==='harbour')this.map.jumpTo({center:[-73.5503,45.5075],zoom:14.85,pitch:66,bearing:-46});
    if(focus&&mode==='future')this.map.fitBounds([[-73.60,45.56],[-73.555,45.613]],{padding:55,duration:650});
    if(focus&&mode==='living'){
      const phone=this.map.getContainer().clientWidth<=760;
      this.map.jumpTo({center:[-73.5554,45.5025],zoom:phone?13.85:14.1,pitch:54,bearing:-35});
    }
    if(focus&&mode==='metro')this.map.fitBounds([[-73.73,45.435],[-73.51,45.616]],{padding:50,duration:650});
      if(focus&&this.map.getZoom()<12&&(mode==='water'||mode==='wire'))this.map.easeTo({center:[-73.572,45.508],zoom:14.6,pitch:32,duration:650});
  }
  private motion(){return ['living','harbour','night','dusk'].includes(this.mode);}
  hitLayers(){
    if(this.mode==='surface')return undefined;
    if(this.motion())return ['living-motion',...(this.map.getLayer('view-tracks')?['view-tracks']:[])];
    return this.layers.filter(l=>l.selectable&&l.modes.includes(this.mode)).map(l=>l.id);
  }
  describe(f:MapGeoJSONFeature){
    if(f.source==='living-motion')return [f.properties.origin,f.properties.name,f.properties.value,''];
    if(f.source==='view-history')return [f.properties.origin||'stm',f.properties.name,tr('Trajets enregistrés'),f.properties.stamp];
    if(f.source==='view-future')return ['projet-ligne-bleue',f.properties.name,'Station projetée · secteur approximatif, selon la STM.','Prolongement de la ligne bleue'];
    if(f.source==='metro-stm')return ['metro-stm',f.properties.name, f.properties.value,'Géométrie GTFS · profondeur et position des rames inconnues.'];
    if(f.source==='hydro-osm')return ['hydro-osm', f.properties.name, f.properties.value,'Tracé cartographié dans OpenStreetMap · profondeur inconnue.'];
    if(f.source==='view-water-roads')return [this.waterEntry.id, f.properties.name||'Tronçon de rue',f.properties.value,'Axe de rue du plan municipal 2023–2027 · emplacement de la conduite inconnu.'];
  }
  private bindBookmarks(){
    const getPose=()=>{const c=this.map.getCenter();return [this.mode,c.lng.toFixed(5),c.lat.toFixed(5),this.map.getZoom().toFixed(2),this.map.getPitch().toFixed(1),this.map.getBearing().toFixed(1)].join(',');};
    byId('language-link').addEventListener('click',()=>{const link=byId('language-link') as HTMLAnchorElement;const url=new URL(link.href);url.hash='vue='+getPose();link.href=url.href;});
    const restore=(value:string|null)=>{
      if(!value)return;
      const [mode,...fields]=value.split(',');
      const [lng,lat,zoom,pitch,bearing]=fields.map(Number);
      if(!modes.includes(mode as Mode)||fields.length!==5||!fields.every(x=>x!==''&&Number.isFinite(Number(x)))||lng< -74.22||lng> -73.22||lat<45.23||lat>45.87||zoom<7||zoom>19||pitch<0||pitch>70)return;
      this.show(mode as Mode);this.map.jumpTo({center:[lng,lat],zoom,pitch,bearing});
    };
    const read=()=>{try{return localStorage.getItem('mtl.view');}catch{return null;}};
    const recall=byId('view-recall') as HTMLButtonElement;recall.disabled=!read();
    byId('view-save').onclick=()=>{try{localStorage.setItem('mtl.view',getPose());recall.disabled=false;byId('view-feedback').textContent=tr('Vue enregistrée sur cet appareil.');}catch{byId('view-feedback').textContent=tr('Enregistrement indisponible sur cet appareil.');}};
    recall.onclick=()=>restore(read());
    byId('view-share').onclick=async()=>{
      const url=new URL(location.href);url.hash='vue='+getPose();
      history.replaceState(null,'',url);
      try{await navigator.clipboard.writeText(url.href);byId('view-feedback').textContent=tr('Lien de la vue copié.');}
      catch{byId('view-feedback').textContent=tr('Le lien de cette vue est dans la barre d’adresse.');}
    };
    const fromUrl=()=>restore(new URLSearchParams(location.hash.slice(1)).get('vue'));
    window.addEventListener('hashchange',fromUrl);fromUrl();
  }
}
