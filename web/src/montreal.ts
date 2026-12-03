import './montreal.css';
import { Live } from './live/store.ts';
import { MontrealScene } from './montreal-scene.ts';
import type { Entity } from '../../shared/model.ts';

const byId = (id: string) => document.getElementById(id)!;
const sources = ['bixi', 'stm', 'travaux'];
const live = new Live();
const select = byId('entities') as HTMLSelectElement;
const detail = byId('detail');
const time = new Intl.DateTimeFormat('fr-CA', { timeZone: 'America/Toronto', hour: '2-digit', minute: '2-digit' });
const date = new Intl.DateTimeFormat('fr-CA', { timeZone: 'America/Toronto', dateStyle: 'short', timeStyle: 'short' });
let selected = '';
let scene: MontrealScene | undefined;

function showDetails() {
  detail.replaceChildren();
  const e = live.entities.get(selected);
  if (!e) return;
  const name = document.createElement('strong');
  name.textContent = e.label;
  const values = document.createElement('span');
  if (e.source === 'bixi') {
    values.textContent = e.props.bikes + ' vélos · ' + e.props.docks + ' bornes libres' +
      (e.props.renting ? '' : ' · Location fermée') + (e.props.returning ? '' : ' · Retours fermés');
  } else if (e.source === 'travaux') {
    values.textContent = 'Permis ' + e.props.permit + ' · ' + e.props.status + ' · ' + e.props.reason;
  } else {
    values.textContent = 'Véhicule ' + e.props.vehicle;
  }
  const stamp = document.createElement('span');
  stamp.textContent = e.source === 'travaux'
    ? 'Période autorisée du ' + date.format(Number(e.props.start)) + ' au ' + date.format(Number(e.props.end))
    : 'Relevé du ' + date.format(e.t);
  detail.append(name, values, stamp);
}
function pick(id: string) { selected = id; select.value = id; showDetails(); }
function enabled(source: string) { return (byId(source) as HTMLInputElement).checked; }
function refresh() {
  const all = [...live.entities.values()].filter(e => !e.expires || e.expires > Date.now());
  const shown = all.filter(e => enabled(e.source)).sort((a,b) => a.label.localeCompare(b.label, 'fr'));
  scene?.show(shown);
  select.replaceChildren(new Option('Choisir sur la carte', ''));
  for (const e of shown) select.add(new Option(e.label, e.id));
  pick(shown.some(e => e.id === selected) ? selected : '');
  for (const id of sources) {
    const state = live.health.get(id)?.state;
    let text: string;
    if (!live.connected) text = 'Hors connexion';
    else if (state === 'ok') text = String(all.filter((e: Entity) => e.source === id).length);
    else if (state === 'dormant') text = 'Clé requise';
    else if (state === 'error') text = 'Indisponible';
    else if (state === 'stale') text = 'Données anciennes';
    else text = 'Chargement…';
    byId(id + '-state').textContent = text;
  }
}
try {
  scene = new MontrealScene(byId('canvas'), pick);
  scene.load().then(n => { byId('geometry').textContent = n + ' volumes de bâtiments'; })
    .catch(() => { byId('geometry').textContent = 'Maquette indisponible. Rechargez la page.'; });
} catch { byId('geometry').textContent = 'La vue 3D nécessite WebGL 2. Les données restent accessibles ci-dessous.'; }
byId('zoom-in').onclick = () => scene?.zoom(0.8);
byId('zoom-out').onclick = () => scene?.zoom(1.25);
byId('home').onclick = () => scene?.home();
select.onchange = () => pick(select.value);
for (const id of sources) byId(id).onchange = refresh;
function weather() {
  const reading = live.env.get('meteo');
  if (!reading) return;
  const w = reading.value as { temp: number; condition?: string; station?: string };
  const stamp = date.format(reading.t);
  const stale = Date.now() - reading.t > 3 * 3600_000;
  byId('weather').textContent = w.temp.toLocaleString('fr-CA') + ' °C' + (stale ? ' · ' + stamp : '');
  byId('weather').title = [w.condition, w.station, stamp, 'Environnement et Changement climatique Canada'].filter(Boolean).join(' · ');
}
live.onEnv.push(weather);
live.onStatic.push(refresh);
live.onState.push(refresh);
live.start();
function updateClock() { byId('clock').textContent = time.format(Date.now()) + ' · Montréal'; }
updateClock();
setInterval(() => { updateClock(); weather(); refresh(); }, 10_000);
