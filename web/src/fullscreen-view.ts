import type {Map as CityMap} from 'maplibre-gl';
import {english,tr} from './language.ts';

let opener:HTMLElement|null=null;
export function closeDrawer(restoreFocus=false){
  const open=document.querySelector<HTMLElement>('.drawer:not(.past):not([hidden])');
  if(!open)return;
  open.hidden=true;
  document.querySelectorAll('[data-drawer]').forEach(el=>el.setAttribute('aria-expanded','false'));
  if(restoreFocus)opener?.focus({preventScroll:true});
  opener=null;
}

export function fullscreenView(map:CityMap){
  const button=document.getElementById('cinema-toggle') as HTMLButtonElement;
  const photo=document.getElementById('photo-view')!;
  document.querySelectorAll<HTMLElement>('[data-drawer]').forEach(trigger=>{
    const panel=document.getElementById(trigger.dataset.drawer!)!;
    trigger.setAttribute('aria-controls',panel.id);trigger.setAttribute('aria-expanded','false');
    trigger.onclick=()=>{
      const opening=panel.hidden;closeDrawer(!opening);
      if(!opening)return;
      opener=trigger;panel.hidden=false;panel.scrollTop=0;
      document.querySelectorAll('[data-drawer="'+panel.id+'"]').forEach(el=>el.setAttribute('aria-expanded','true'));
      if(panel.id==='search-drawer')document.getElementById('find-entity')?.focus();
      else panel.querySelector<HTMLElement>('.drawer-close')?.focus({preventScroll:true});
    };
  });
  document.querySelectorAll<HTMLButtonElement>('.drawer-close').forEach(el=>el.onclick=()=>closeDrawer(true));
  photo.addEventListener('click',()=>closeDrawer());
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]'))return;
    if(e.key==='Escape'){
      if(document.querySelector('.drawer:not(.past):not([hidden])'))closeDrawer(true);
      else if(!document.getElementById('time-dock')!.hidden)document.getElementById('time-close')!.click();
      else if(!document.getElementById('detail')!.hidden)document.getElementById('close')!.click();
      return;
    }
    if(e.target instanceof HTMLElement&&e.target.closest('input,select,textarea,[contenteditable=true]'))return;
    const shortcut:Record<string,string>={'/':'tool-search',l:'cinema-layers',p:'tool-places',t:'photo-view'};
    const target=shortcut[e.key.toLowerCase()];if(target){e.preventDefault();document.getElementById(target)!.click();}
  });
  const sync=()=>{
    const label=document.fullscreenElement?(english?'Exit full screen':'Quitter le plein écran'):tr('Plein écran');
    button.title=label;button.setAttribute('aria-label',label);
    button.setAttribute('aria-pressed',String(!!document.fullscreenElement));
    requestAnimationFrame(()=>map.resize());
  };
  button.hidden=!document.fullscreenEnabled;button.disabled=false;
  button.onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
    catch{document.getElementById('message')!.textContent=english?'Browser full screen is unavailable.':'Le plein écran du navigateur est indisponible.';}
  };
  document.addEventListener('fullscreenchange',sync);
}
