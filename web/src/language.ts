import dictionary from './english.json';
import layers from './layer-names.en.json';

const query = new URLSearchParams(location.search).get('lang');
let saved: string|null = null;
try { saved=localStorage.getItem('montreal.language'); } catch { /* Private browsing */ }
export const english = (query==='en'||query==='fr'?query:saved??navigator.language).startsWith('en');
export const locale = english?'en-CA':'fr-CA';
const words:Record<string,string>=dictionary;
export const layerNames:Record<string,string>=layers;
export function tr(value:string):string{
  if(!english||!value)return value;
  const key=value.trim();
  if(words[key])return value.replace(key,words[key]);
  return value
    .replace(/^Photos de (\d+) autour du centre de la vue\.$/,'$1 photos near the centre of the view.')
    .replace(/^Aucun bâtiment photographié dans cette vue pour (\d+)\.$/,'No photographed buildings in this view for $1.')
    .replace(/^(\d+) sources intégrées ou disponibles sur demande, sur (\d+) recensées\.$/,'$1 integrated or on-demand sources out of $2 catalogued.')
    .replace(/^Réseaux associés au tronçon de rue/,'Services associated with the street segment')
    .replace(/eau potable|eaux usées|eaux pluviales/g,s=>({'eau potable':'drinking water','eaux usées':'wastewater','eaux pluviales':'stormwater'}[s]!))
    .replace(/Station de métro · /,'Metro station · ').replace(/Ligne (\d+) - (Verte|Orange|Jaune|Bleue)/g,(_,n,c:string)=>'Line '+n+' – '+({Verte:'Green',Orange:'Orange',Jaune:'Yellow',Bleue:'Blue'}[c]))
    .replace(/^Extrait du /,'Retrieved ').replace(/^Relevé du /,'Observed ').replace(/^Véhicule /,'Vehicle ')
    .replace(/^Hauteur de rendu · /,'Rendered height · ').replace(/^Permis /,'Permit ')
    .replace(/ vélos · /,' bikes · ').replace(/ bornes libres/,' free docks').replace(/Location fermée/,'Rentals closed').replace(/Retour fermé/,'Returns closed')
    .replace(/^Du (.+) au (.+)$/,'From $1 to $2');
}

export function initializeLanguage(){
  document.documentElement.lang=locale;
  const link=document.getElementById('language-link') as HTMLAnchorElement;
  const other=english?'fr':'en';
  const url=new URL(location.href);url.searchParams.set('lang',other);
  link.href=url.href;link.textContent=other.toUpperCase();link.title=english?'Français':'English';link.setAttribute('aria-label',link.title);link.lang=other;link.hreflang=other;
  link.onclick=()=>{try{localStorage.setItem('montreal.language',other);}catch{} const latest=new URL(location.href);latest.searchParams.set('lang',other);link.href=latest.href;};
  if(!english)return;
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const node=walker.currentNode as Text;
    if(node.parentElement?.tagName!=='SCRIPT')node.data=tr(node.data);
  }
  for(const el of document.querySelectorAll('[title],[aria-label],[placeholder]')){
    for(const attr of ['title','aria-label','placeholder'])if(el.hasAttribute(attr))el.setAttribute(attr,tr(el.getAttribute(attr)!));
  }
  document.title='Living Montréal · 3D atlas';
  const sourceLink=document.querySelector<HTMLAnchorElement>('#source-credit');
  if(sourceLink)sourceLink.href=sourceLink.href.replace('/DATA_SOURCES.md','/DATA_SOURCES.en.md');
  const description=document.querySelector('meta[name="description"]');
  if(description)description.setAttribute('content',tr(description.getAttribute('content')!));
}
