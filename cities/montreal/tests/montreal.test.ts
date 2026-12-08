import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import Database from 'better-sqlite3';
import { describe, expect, it, vi } from 'vitest';
import { inMontreal } from '../../../shared/territory.ts';
import { atlas } from '../../../server/src/core/atlas.ts';
import { loadAdapters, loadRegistry } from '../../../server/src/core/load.ts';
import type { AdapterContext } from '../../../server/src/core/adapter.ts';
import stm from '../adapters/stm.ts';
import travaux from '../adapters/travaux.ts';
import {permitSection} from '../adapters/_street-sections.ts';
import {mapFeed} from '../../../server/src/core/map-feeds.ts';
import type {SurveyIndex} from '../../../shared/photo-surveys.ts';
import {CITY} from '../../../shared/city.ts';
import type {FeatureCollection} from 'geojson';
import enNames from '../../../web/src/layer-names.en.json';
import enNotes from '../../../web/src/layer-notes.en.json';
import {MetroClock,type Schedule} from '../../../web/src/metro-clock.ts';
import airliners from '../adapters/airliners.ts';
import {vessels} from '../adapters/marine.ts';

describe('Montréal', () => {
  it('matches the Mousseau closure to the published block and refuses an unrelated intersection',()=>{
    const args=['rue Mousseau','rue Sherbrooke Est'] as const;
    const section=permitSection(...args,'rue De Forbin-Janson',162.53,-73.5311,45.6056);
    expect(section?.coordinates[0]).toEqual([-73.529893,45.60524]);
    expect(section?.coordinates.at(-1)).toEqual([-73.531821,45.605803]);
    expect(permitSection(...args,'rue Sainte-Catherine Ouest',162.53,-73.5311,45.6056)).toBeUndefined();
  });
  it('includes locally served Terrarium PNG elevation tiles at Mount Royal',()=>{
    const db=new Database('atlas/relief.mtiles',{readonly:true,fileMustExist:true});
    try{
      for(const z of [6,9,12]){
        const x=Math.floor((-73.592+180)/360*2**z),y=Math.floor((1-Math.asinh(Math.tan(45.506*Math.PI/180))/Math.PI)/2*2**z);
        const row=db.prepare('SELECT body FROM tiles WHERE z=? AND x=? AND y=?').get(z,x,y) as {body:Buffer};
        expect(row.body.subarray(1,4).toString()).toBe('PNG');
        expect(row.body.readUInt32BE(16)).toBe(256);
      }
    }finally{db.close();}
  });
  it('joins each published street impact to its valid local permit',async()=>{
    const now=Date.now(),date=(offset:number)=>new Date(now+offset).toISOString();
    const permits='id,permit_permit_id,longitude,latitude,duration_start_date,duration_end_date\n'+
      ['current,100,-73.57,45.51,'+date(-86400000)+','+date(86400000),'expired,101,-73.57,45.51,'+date(-86400000)+','+date(-5000)].join('\n');
    const impacts='id_request,streetimpacttype,name\ncurrent,Rue barrée,Rue A\ncurrent,Voie de stationnement obstruée,Rue B\nexpired,Rue barrée,Rue C';
    const setEvents=vi.fn();
    await travaux.poll({text:async(url:string)=>url.includes('/impacts-')?impacts:permits,setEntities:vi.fn(),setEvents} as unknown as AdapterContext);
    expect(setEvents.mock.calls[0][0]).toMatchObject([{kind:'road-closure',basis:'scheduled',props:{titleEn:'Scheduled street closure · Rue A'}},{kind:'traffic',basis:'scheduled'}]);
  });
  it('keeps a bilingual ECCC warning until its published expiry',async()=>{
    const now=Date.now();
    const warning={alert_name_fr:'Avertissement',alert_name_en:'Warning',alert_type:'warning',publication_datetime:new Date(now-60000).toISOString()};
    const features=[-60000,60000].map(offset=>({id:String(offset),properties:{...warning,expiration_datetime:new Date(now+offset).toISOString()},geometry:{type:'Point',coordinates:[-73.57,45.51]}}));
    const feed=await mapFeed('alertes-cap',loadRegistry(),{json:vi.fn().mockResolvedValue({features}),text:vi.fn()});
    expect(feed.features.map(f=>f.properties?.activity)).toMatchObject([{kind:'weather-alert',severity:2,props:{titleEn:'Warning'}}]);
  });
  it('credits the local city and keeps the published source counts in sync',()=>{
    const records=loadRegistry(),readme=readFileSync('README.fr.md','utf8');
    const english=readFileSync('README.md','utf8');
    expect(CITY.id).toBe('montreal');
    expect(CITY.credit).toBe(true);
    expect(readme).toContain(CITY.description);
    expect(english).toContain(`${records.length} catalogued sources`);
    expect(english).toContain(`${records.filter(r=>['baked','integrated','on-demand'].includes(r.status)).length} integrated or available on demand`);
    expect(english).toContain('[Français](README.fr.md)');
    expect(readme).toContain(`${records.length} sources recensées`);
    expect(readme).toContain(`${records.filter(r=>['baked','integrated','on-demand'].includes(r.status)).length} intégrées ou disponibles sur demande`);
  });
  it('includes English names and coverage notes for every source',()=>{
    const ids=loadRegistry().map(r=>r.id).sort();
    expect(Object.keys(enNames).sort()).toEqual(ids);
    expect(Object.keys(enNotes).sort()).toEqual(ids);
  });
  it('moves scheduled trains on the published calendar and stops after the last service',()=>{
    const schedule:Schedule={tracks:{s:{route:'1',points:[[-73.6,45.5],[-73.5,45.5]]}},
      patterns:[['s',0,10,0,110,120,1]],days:{'20261208':['weekday']},runs:{weekday:[[90000,0]]}};
    const clock=new MetroClock(schedule);
    const departure=Date.parse('2026-12-09T01:00:00-05:00');
    expect(clock.positions(departure+5000)[0].coordinates[0]).toBeCloseTo(-73.6);
    expect(clock.positions(departure+60000)[0].coordinates[0]).toBeCloseTo(-73.55);
    expect(clock.positions(departure+121000)).toHaveLength(0);
    expect(clock.positions(departure+86400000)).toHaveLength(0);
  });
  it('publishes only recent commercial flight observations',async()=>{
    const now=Date.now(),fix={lat:45.51,lon:-73.63,seen_pos:2};
    const setEntities=vi.fn();
    await airliners.poll({json:async()=>({now,ac:[{...fix,flight:'ACA123'},{...fix,flight:'CXXXX'},{...fix,flight:'ACA456',seen_pos:90}]}),setEntities} as unknown as AdapterContext);
    expect(setEntities.mock.calls[0][0]).toMatchObject([{id:'airliners:ACA123',basis:'observed',t:now-2000}]);
  });
  it('keeps only the latest recent commercial AIS fix inside the local waters',()=>{
    const now=Date.parse('2026-12-08T13:00:00Z');
    const base={mmsi:'316000001',seen:now-1000,type:52,name:'TUG',sog:2,cog:180,heading:511};
    const reports=[base,{...base,seen:now-5000},{...base,mmsi:'316000002',type:37},
      {...base,mmsi:'316000003',seen:now-600001},{...base,mmsi:'316000004',seen:now+60000}];
    const features=reports.map(properties=>({type:'Feature' as const,properties,geometry:{type:'Point' as const,coordinates:[-73.55,45.5]}}));
    features.push({...features[0],geometry:{type:'Point',coordinates:[-71.05,42.36]}});
    expect(vessels({type:'FeatureCollection',features},now)).toMatchObject([{id:'marine:316000001',t:now-1000,heading:180,props:{class:'tug'}}]);
  });
  it('includes both directions of six 2026 ARTM ferry routes and nine dock records',()=>{
    const data:FeatureCollection=JSON.parse(readFileSync('cities/montreal/static/views/navettes-artm.geojson','utf8'));
    const routes=data.features.filter(f=>f.geometry.type==='MultiLineString');
    expect(routes).toHaveLength(12);
    expect(new Set(routes.map(f=>f.properties?.name)).size).toBe(6);
    for(const f of routes)if(f.geometry.type==='MultiLineString')expect(f.geometry.coordinates[0].length).toBeGreaterThan(1);
    expect(data.features.filter(f=>f.geometry.type==='Point')).toHaveLength(9);
  });
  it('keeps scheduled metro routes, planned stations and covered waterways distinct',()=>{
    const read=(name:string):FeatureCollection=>JSON.parse(readFileSync('cities/montreal/static/views/'+name+'.geojson','utf8'));
    const metro=read('metro'), routes=metro.features.filter(f=>f.geometry.type==='LineString');
    expect([...new Set(routes.map(f=>f.properties?.route))].sort()).toEqual(['1','2','4','5']);
    const stations=metro.features.filter(f=>f.geometry.type==='Point');
    expect(stations).toHaveLength(68);
    expect(stations.find(f=>f.properties?.name.includes('BERRI'))?.properties?.routes).toBe('1 / 2 / 4');
    expect(read('planned').features).toHaveLength(5);
    for(const f of read('hydro').features){
      expect(f.geometry.type).toBe('LineString');
      expect(f.properties?.osm).toBeGreaterThan(0);
    }
  });
  it('ships utility tiles with attributed sources and distinct technology filters',()=>{
    const catalog=new Map(loadRegistry().map(r=>[r.id,r]));
    for(const key of ['internet-rues','mtlwifi','regards','puisards','hydrants','emissaires','fosses','fontaines','aqueduc-reparations','recharges2025','electricite-batiments']){
      expect(atlas[key].count).toBeGreaterThan(0);
      expect(catalog.get(atlas[key].id)).toMatchObject({status:'baked',tested:{at:atlas[key].retrieved}});
      const db=new Database('atlas/'+key+'.mtiles',{readonly:true,fileMustExist:true});
      try{
        const row=db.prepare('SELECT body FROM tiles ORDER BY z DESC LIMIT 1').get() as {body:Buffer};
        const tile=gunzipSync(row.body);
        expect(tile.includes(Buffer.from('data'))).toBe(true);
        if(key==='internet-rues')for(const field of ['fibre','cable'])expect(tile.includes(Buffer.from(field))).toBe(true);
      }finally{db.close();}
    }
  });
  it('indexes every textured municipal survey with contiguous, verifiable GLB ranges',()=>{
    const index:SurveyIndex=JSON.parse(readFileSync('atlas/photo-surveys.json','utf8'));
    expect(index.years).toEqual([2009,2013,2016,2020]);
    expect(index.years.map(year=>index.packs.filter(p=>p.year===year).length)).toEqual([22,43,73,42]);
    expect(new Set(index.packs.map(p=>p.source))).toEqual(new Set(index.sources.map(s=>s.id)));
    expect(new Set(index.packs.map(p=>p.key)).size).toBe(index.packs.length);
    for(const p of index.packs){
      expect(p.sha).toMatch(/^[a-f0-9]{64}$/);
      let end=0;
      for(const c of p.chunks){
        if(c[6]!==end || c[7]<=0 || !/^[a-f0-9]{24}$/.test(c[9]))throw Error('Invalid range in '+p.key);
        end+=c[7];
      }
      expect(end).toBe(p.size);
    }
  });
  it('limits the live sources to the published Montréal adapters', async () => {
    const adapters = await loadAdapters();
    expect(adapters.map(a => a.id).sort()).toEqual(['airliners','alertes-cap','avis-alertes','bixi','marine','meteo','rsqa-indice-qualite-air','stm','travaux','travaux-routiers']);
    expect(loadRegistry().map(r => r.id)).toContain('jetee');
  });
  it('includes all boroughs and linked cities in the layer catalogue and navigation', () => {
    const areas:{type:string}[]=JSON.parse(readFileSync('cities/montreal/static/territoires.json','utf8'));
    expect(areas).toHaveLength(34);
    expect(areas.filter(r=>r.type==='Arrondissement')).toHaveLength(19);
    const catalog=new Map(loadRegistry().map(r=>[r.id,r.status]));
    for(const layer of Object.values(atlas))expect(catalog.get(layer.id)).toBe('baked');
    expect(inMontreal(45.552,-73.491)).toBe(false); // Longueuil
    expect(inMontreal(45.560,-73.715)).toBe(false); // Laval
  });
  it('ships the georeferenced CityGML sample with embedded JPEGs and texture coordinates', () => {
    const meta=JSON.parse(readFileSync('cities/montreal/static/photo/secteur.json','utf8'));
    const glb=readFileSync('cities/montreal/static/photo/ville-marie.glb');
    expect(glb.toString('ascii',0,4)).toBe('glTF');
    expect(glb.readUInt32LE(8)).toBe(glb.length);
    const jsonEnd=20+glb.readUInt32LE(12);
    const model=JSON.parse(glb.toString('utf8',20,jsonEnd));
    expect(inMontreal(meta.center[1],meta.center[0])).toBe(true);
    expect(model.images).toHaveLength(meta.materials);
    expect(model.images.length).toBeGreaterThan(0);
    for(const prim of model.meshes[0].primitives){
      expect(model.accessors[prim.attributes.TEXCOORD_0].count).toBe(model.accessors[prim.attributes.POSITION].count);
      const tex=model.materials[prim.material].pbrMetallicRoughness.baseColorTexture.index;
      const image=model.images[model.textures[tex].source];
      expect(image.mimeType).toBe('image/jpeg');
      expect(glb.readUInt16BE(jsonEnd+8+model.bufferViews[image.bufferView].byteOffset)).toBe(0xffd8);
    }
  });
  it.each([[45.406,-73.947],[45.5003,-73.5676],[45.657,-73.501]])('ships building tiles at %f, %f', (lat,lon) => {
    expect(inMontreal(lat,lon)).toBe(true);
    const x=Math.floor((lon+180)/360*16384);
    const y=Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*16384);
    const db=new Database('atlas/base/detail-'+(x%4)+'.mtiles',{readonly:true,fileMustExist:true});
    try {
      const row=db.prepare('SELECT body FROM tiles WHERE z=14 AND x=? AND y=?').get(x,y) as {body:Buffer};
      expect(gunzipSync(row.body).includes(Buffer.from('building'))).toBe(true);
    } finally {db.close();}
  });
  it('decodes a GTFS-RT bus reading and drops old observations', async () => {
    const pos = Buffer.alloc(10);
    pos[0] = 13; pos.writeFloatLE(45.5003, 1);
    pos[5] = 21; pos.writeFloatLE(-73.5676, 6);
    // FeedEntity.id + VehiclePosition.position, timestamp (epoch second 1).
    const raw = Buffer.concat([Buffer.from([18, 19, 10, 1, 65, 34, 14, 18, 10]), pos, Buffer.from([40, 1])]);
    const setEntities = vi.fn();
    const ctx = { buffer: async () => raw, secret: () => 'fixture', setEntities } as unknown as AdapterContext;
    const clock = vi.spyOn(Date, 'now');
    try {
      clock.mockReturnValue(2000);
      await stm.poll(ctx);
      expect(setEntities.mock.lastCall?.[0][0]).toMatchObject({ id: 'stm:A', basis: 'observed', t: 1000 });
      clock.mockReturnValue(182000);
      await stm.poll(ctx);
      expect(setEntities.mock.lastCall?.[0]).toEqual([]);
    } finally { clock.mockRestore(); }
  });
});
