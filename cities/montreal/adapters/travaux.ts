import { csv, defineAdapter } from '../../../server/src/core/adapter.ts';
import { inMontreal } from '../../../shared/territory.ts';
import type { Entity } from '../../../shared/model.ts';

const url = 'https://donnees.montreal.ca/dataset/667342f7-f667-4c3c-9837-65e81312cd8d/resource/cc41b532-f12d-40fb-9f55-eb58c9a2b12b/download/entraves-travaux-en-cours.csv';
export default defineAdapter({
  id: 'travaux', intervalMs: 3_600_000, stateVersion: 'agglomeration',
  async poll(ctx) {
    const body = await ctx.text(url);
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
  },
});
