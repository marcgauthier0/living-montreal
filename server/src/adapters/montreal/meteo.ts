import { defineAdapter } from '../../core/adapter.ts';

interface Report {
  timestamp: { fr: string };
  temperature?: { value: { fr: number } };
  condition?: { fr: string };
  station?: { value: { fr: string } };
}
export default defineAdapter({
  id: 'meteo', intervalMs: 600_000,
  async poll(ctx) {
    const page = await ctx.json<{ properties: { currentConditions: Report } }>(
      'https://api.weather.gc.ca/collections/citypageweather-realtime/items/qc-147?f=json');
    const report = page.properties.currentConditions;
    const temp = report.temperature?.value.fr;
    const t = Date.parse(report.timestamp.fr);
    if (!Number.isFinite(t) || !Number.isFinite(temp)) throw Error('Observation météo incomplète');
    ctx.env('meteo', { temp, condition: report.condition?.fr, station: report.station?.value.fr }, t, 'observed');
  },
});
