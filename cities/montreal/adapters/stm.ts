import { defineAdapter } from '../../../server/src/core/adapter.ts';
import { vehiclePositions } from '../../../server/src/adapters/transit/_gtfs.ts';
import { inMontreal } from '../../../shared/territory.ts';
import type { Entity } from '../../../shared/model.ts';

export default defineAdapter({
  id: 'stm', intervalMs: 30_000, requires: ['STM_API_KEY'],
  async poll(ctx) {
    const raw = await ctx.buffer('https://api.stm.info/pub/od/gtfs-rt/ic/v2/vehiclePositions', {
      headers: { apiKey: ctx.secret('STM_API_KEY')! },
    });
    const feed = vehiclePositions(raw);
    const buses: Entity[] = [];
    for (const v of feed.vehicles) {
      const t = v.t ?? feed.t;
      if (!v.id || !t || t + 180_000 <= Date.now() || !inMontreal(v.lat, v.lon)) continue;
      buses.push({
        id: 'stm:' + v.id, kind: 'bus', source: 'stm', label: 'Bus ' + (v.route ?? v.label ?? v.id),
        lat: v.lat, lon: v.lon, heading: v.bearing, speed: v.speed, basis: 'observed',
        t, expires: t + 180_000, props: { route: v.route, vehicle: v.label ?? v.id },
      });
    }
    ctx.setEntities(buses);
  },
});
