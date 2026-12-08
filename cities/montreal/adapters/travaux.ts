import { csv, defineAdapter } from '../../../server/src/core/adapter.ts';
import { inMontreal } from '../../../shared/territory.ts';
import type { CityEvent, Entity } from '../../../shared/model.ts';
import {permitSection} from './_street-sections.ts';

const url = 'https://donnees.montreal.ca/dataset/667342f7-f667-4c3c-9837-65e81312cd8d/resource/cc41b532-f12d-40fb-9f55-eb58c9a2b12b/download/entraves-travaux-en-cours.csv';
const impactsUrl = 'https://donnees.montreal.ca/dataset/667342f7-f667-4c3c-9837-65e81312cd8d/resource/a2bc8014-488c-495d-941b-e7ae1999d1bd/download/impacts-entraves-travaux-en-cours.csv';
const impacts:Record<string,[string,string]>={
  'Rue barrée':['Fermeture de rue prévue','Scheduled street closure'],
  'Voie de circulation obstruée':['Entrave de voie prévue','Scheduled lane obstruction'],
  'Voie de stationnement et voie de circulation obstruées':['Entrave de voie et de stationnement prévue','Scheduled lane and parking restriction'],
  'Voie de stationnement obstruée':['Restriction de stationnement prévue','Scheduled parking restriction']
};
export default defineAdapter({
  id: 'travaux', intervalMs: 3_600_000, stateVersion: 'street-sections-v2',
  async poll(ctx) {
    const [body,impactBody] = await Promise.all([ctx.text(url),ctx.text(impactsUrl)]);
    if(!impactBody.split('\n',1)[0].includes('streetimpacttype'))throw Error('Format des impacts inconnu');
    if (!body.split('\n', 1)[0].includes('duration_start_date')) throw Error('Format des permis inconnu');
    const now = Date.now();
    const permits: Entity[] = [];
    for (const row of csv(body)) {
      const lat = Number(row.latitude), lon = Number(row.longitude);
      const start = Date.parse(row.duration_start_date), end = Date.parse(row.duration_end_date);
      if (!row.id || !inMontreal(lat, lon) || !(start <= now && now <= end)) continue;
      permits.push({ id: 'travaux:' + row.id, source: 'travaux', kind: 'place', basis: 'scheduled',
        label: row.occupancy_name || row.permitcategory || 'Travaux', lat, lon,
        t: Date.parse(row.load_date) || start, expires: end,
        props: { start, end, reason: row.reason_category, permit: row.permit_permit_id, status: row.currentstatus } });
    }
    ctx.setEntities(permits);
    const byId=new Map(permits.map(p=>[p.id,p]));
    const events:CityEvent[]=[];
    for(const impact of csv(impactBody)){
      const permit=byId.get('travaux:'+impact.id_request), kind=impact.streetimpacttype;
      if(!permit||!impacts[kind])continue;
      const location=[impact.name,impact.fromname,impact.toname].map(s=>s?.trim()).filter(Boolean).join(' · ')||permit.label;
      const [fr,en]=impacts[kind];
      events.push({id:permit.id+':'+location+':'+kind,source:'travaux',kind:kind==='Rue barrée'?'road-closure':'traffic',
        basis:'scheduled',t:permit.t,start:Number(permit.props.start),end:permit.expires,expires:permit.expires,
        lat:permit.lat,lon:permit.lon,severity:kind==='Rue barrée'?2:1,title:fr+' · '+location,
        detail:'Selon le permis '+permit.props.permit+'. Les heures varient selon le jour.',
        props:{titleEn:en+' · '+location,detailEn:'Permit '+permit.props.permit+'. Hours vary by day.',
          section:permitSection(impact.name,impact.fromname,impact.toname,Number(impact.length),permit.lon,permit.lat)},
        url:'https://montreal.ca/entraves-travaux/entraves'});
    }
    ctx.setEvents(events);
  },
});
