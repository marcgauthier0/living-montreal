import { defineAdapter } from '../../../server/src/core/adapter.ts';
import { inMontreal } from '../../../shared/territory.ts';
import type { Entity } from '../../../shared/model.ts';

const base = 'https://gbfs.velobixi.com/gbfs/2-2/fr/';
type Station = { station_id: string; name: string; lon: number; lat: number };
type Status = { station_id: string; is_installed: number; is_renting: number; is_returning: number;
  num_bikes_available: number; num_docks_available: number; last_reported: number };
type Feed<T> = { last_updated: number; data: { stations: T[] } };
let locations: Station[] = [];
let refreshAt = 0;

export default defineAdapter({
  id: 'bixi', intervalMs: 60_000,
  async poll(ctx) {
    if (Date.now() >= refreshAt) {
      const info = await ctx.json<Feed<Station>>(base + 'station_information.json');
      locations = info.data.stations.filter(s => inMontreal(s.lat, s.lon));
      refreshAt = Date.now() + 3_600_000;
    }
    const feed = await ctx.json<Feed<Status>>(base + 'station_status.json');
    const status = new Map(feed.data.stations.map(s => [s.station_id, s]));
    const stations: Entity[] = [];
    for (const site of locations) {
      const s = status.get(site.station_id);
      if (!s?.is_installed) continue;
      const t = (s.last_reported || feed.last_updated) * 1000;
      stations.push({ id: 'bixi:' + site.station_id, kind: 'bikeshare', source: 'bixi', label: site.name,
        lat: site.lat, lon: site.lon, t, basis: 'observed', expires: Date.now() + 600_000,
        props: { bikes: s.num_bikes_available, docks: s.num_docks_available, renting: !!s.is_renting, returning: !!s.is_returning } });
    }
    ctx.setEntities(stations);
  },
});
