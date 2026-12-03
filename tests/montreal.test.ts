import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { BOUNDS, inBounds } from '../shared/model.ts';
import { loadAdapters, loadRegistry } from '../server/src/core/load.ts';
import type { AdapterContext } from '../server/src/core/adapter.ts';
import stm from '../server/src/adapters/montreal/stm.ts';

describe('Montréal', () => {
  it('limits the live sources to the published Montréal adapters', async () => {
    const adapters = await loadAdapters();
    expect(adapters.map(a => a.id).sort()).toEqual(['bixi', 'meteo', 'stm', 'travaux']);
    expect(loadRegistry().map(r => r.id)).toContain('jetee');
  });
  it('places the city and live layers within the same Ville-Marie area', () => {
    const city = JSON.parse(readFileSync('web/static/montreal/ville-marie.json', 'utf8'));
    expect(city.bounds).toEqual([BOUNDS.west, BOUNDS.south, BOUNDS.east, BOUNDS.north]);
    expect(city.buildings.length).toBeGreaterThan(100);
    expect(inBounds(45.5003, -73.5676)).toBe(true);
    expect(inBounds(42.3554, -71.0605)).toBe(false);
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
