import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadRegistry, ROOT } from '../server/src/core/load.ts';

const labels = { baked: 'Incluse dans la maquette', integrated: 'Intégrée', 'on-demand':'Couche sur demande', 'needs-key': 'Clé requise',
  planned: 'À intégrer', unavailable: 'Service indisponible', restricted: 'Réutilisation à confirmer', rejected: 'Écartée', verified: 'Mesure vérifiée' };
const records = loadRegistry();
const lines = ['# Données publiques pour Montréal', '',
  records.length + ' jeux, flux et services recensés. Les liens « fiche » décrivent les droits et la couverture. Les liens « ressource » pointent vers le fichier, le service ou une requête régionale de vérification.', '',
  'Les observations, horaires, permis et archives ont des usages distincts. Un test HTTP HEAD vérifie la réponse du serveur. Une intégration exige ensuite de lire le contenu, vérifier ses dates et contrôler sa couverture. L’état courant des adaptateurs figure sur `/api/sources`.', ''];
for (const category of [...new Set(records.map(r => r.category))].sort((a,b) => a.localeCompare(b, 'fr'))) {
  lines.push('## ' + category, '', '| Source | Accès, format et licence | État et vérification | Usage montréalais |', '|---|---|---|---|');
  for (const r of records.filter(r => r.category === category)) {
    const links = [`[Fiche](${r.docs})`];
    if (r.endpoint) links.push(`[Ressource](${r.endpoint})`);
    lines.push(`| **${r.name}** · ${r.provider}. ${links.join(' · ')} | ${r.auth} · ${r.dataType} · ${r.license} | ${labels[r.status]}. ${r.tested ? r.tested.at + ' · ' + r.tested.result : 'Flux non testé.'} | ${r.limitations} |`);
  }
  lines.push('');
}
writeFileSync(join(ROOT, 'cities/montreal/DATA_SOURCES.md'), lines.join('\n'));
const names=JSON.parse(readFileSync(join(ROOT,'web/src/layer-names.en.json'),'utf8'));
const notes=JSON.parse(readFileSync(join(ROOT,'web/src/layer-notes.en.json'),'utf8'));
const catalogue=['# Montréal open data sources','','[Français](DATA_SOURCES.md)','','| Source | Publisher | Integration | Licence | Coverage and limitations |','|---|---|---|---|---|'];
for(const r of records)catalogue.push(`| [${names[r.id]??r.name}](${r.docs}) | ${r.provider} | ${r.status} | ${r.license} | ${notes[r.id]??r.limitations} |`);
writeFileSync(join(ROOT,'cities/montreal/DATA_SOURCES.en.md'),catalogue.join('\n')+'\n');
const included=records.filter(r=>['baked','on-demand','integrated'].includes(r.status)).length;
const summary=`**${records.length} sources recensées**, dont **${included} intégrées ou disponibles sur demande**. Le [catalogue de Montréal](cities/montreal/DATA_SOURCES.md) précise le fournisseur, les droits et la couverture de chaque source.`;
const en=`**${records.length} catalogued sources**, including **${included} integrated or available on demand**. The [source catalogue](cities/montreal/DATA_SOURCES.en.md) lists the publisher, licence and coverage of each dataset.`;
for(const [name,description] of [['README.md',en],['README.fr.md',summary]]){
  const path=join(ROOT,name);
  writeFileSync(path,readFileSync(path,'utf8').replace(/(<!-- sources:start -->)[\s\S]*?(<!-- sources:end -->)/,`$1\n${description}\n$2`));
}
console.log(records.length + ' entrées dans le catalogue montréalais');
