import {CENTER} from './model.ts';

const R=Math.PI/180;
/** Low-precision solar/lunar ephemeris (better than 0.1° sun, ~0.5° moon). */
export function sunMoon(ms: number, lat: number = CENTER.lat, lon: number = CENTER.lon) {
  const d = ms / 86400000 - 10957.5, g = (357.529 + 0.98560028 * d) * R, q = 280.459 + 0.98564736 * d, L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R, e = (23.439 - 0.00000036 * d) * R;
  const lst = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * R, hz = (ra: number, dec: number) => { const H = lst - ra, f = lat * R, alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H)), az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(H)); return { alt: alt / R, az: ((az / R) % 360 + 360) % 360 }; };
  const eq = (lam: number, b: number) => [Math.atan2(Math.sin(lam) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(lam)), Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(lam))] as const;
  const ml = 218.316 + 13.176396 * d, mm = (134.963 + 13.064993 * d) * R, mf = (93.272 + 13.22935 * d) * R, ll = (ml + 6.289 * Math.sin(mm)) * R, mb = 5.128 * Math.sin(mf) * R; let ph = ((ll - L) / (2 * Math.PI)) % 1; if (ph < 0) ph += 1;
  return { sun: hz(...eq(L, 0)), moon: hz(...eq(ll, mb)), phase: ph, illum: (1 - Math.cos(ph * 2 * Math.PI)) / 2 };
}
