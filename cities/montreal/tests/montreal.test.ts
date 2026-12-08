import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import Database from 'better-sqlite3';
import { describe, expect, it, vi } from 'vitest';
import { inMontreal } from '../../../shared/territory.ts';
import { atlas } from '../../../server/src/core/atlas.ts';
import { loadAdapters, loadRegistry } from '../../../server/src/core/load.ts';
import type { AdapterContext } from '../../../server/src/core/adapter.ts';
import stm from '../adapters/stm.ts';
import type {SurveyIndex} from '../../../shared/photo-surveys.ts';
import {CITY} from '../../../shared/city.ts';

describe('Montréal', () => {
  it('credits the local city and keeps the published source counts in sync',()=>{
    const records=loadRegistry(),readme=readFileSync('README.md','utf8');
    expect(CITY.id).toBe('montreal');
    expect(CITY.credit).toBe(true);
    expect(readme).toContain(CITY.description);
    expect(readme).toContain(`${records.length} sources recensées`);
    expect(readme).toContain(`${records.filter(r=>['baked','integrated','on-demand'].includes(r.status)).length} intégrées ou disponibles sur demande`);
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
    expect(adapters.map(a => a.id).sort()).toEqual(['bixi', 'meteo', 'stm', 'travaux']);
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
