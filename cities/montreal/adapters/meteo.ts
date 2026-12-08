import { defineAdapter } from '../../../server/src/core/adapter.ts';

interface Report {
  timestamp: { fr: string };
  temperature?: { value: { fr: number } };
  condition?: { fr: string; en?:string };
  station?: { value: { fr: string }; lat?:{en:string}; lon?:{en:string} };
}
export default defineAdapter({
  id: 'meteo', intervalMs: 600_000, stateVersion: 'station-coordinates',
  async poll(ctx) {
    const page = await ctx.json<{ properties: { currentConditions: Report } }>(
      'https://api.weather.gc.ca/collections/citypageweather-realtime/items/qc-147?f=json');
    const report = page.properties.currentConditions;
    const temp = report.temperature?.value.fr;
    const t = Date.parse(report.timestamp.fr);
    if (!Number.isFinite(t) || !Number.isFinite(temp)) throw Error('Observation météo incomplète');
    const signed = (v?:string) => {
      if (!v || !/^\d+(\.\d+)?[NSEW]$/.test(v)) return undefined;
      return Number.parseFloat(v) * (/[SW]$/.test(v) ? -1 : 1);
    };
    ctx.env('meteo', { temp, condition: report.condition?.fr, conditionEn:report.condition?.en, station: report.station?.value.fr,
      lat:signed(report.station?.lat?.en),lon:signed(report.station?.lon?.en) }, t, 'observed');
  },
});
