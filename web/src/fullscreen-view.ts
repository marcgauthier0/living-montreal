import type {Map as CityMap} from 'maplibre-gl';
import {english,locale} from './language.ts';

export function fullscreenView(map:CityMap){
  const button=document.getElementById('cinema-toggle') as HTMLButtonElement;
  const filter=document.getElementById('cinema-layers') as HTMLButtonElement;
  const search=document.getElementById('filter') as HTMLInputElement;
  const nav=document.getElementById('view-full')!;
  const clock=document.getElementById('cinema-clock')!;
  const date=document.getElementById('cinema-date')!;
  const fmt=(opts:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat(locale,{timeZone:'America/Toronto',...opts});
  const hour=fmt({hour:'numeric',minute:'2-digit'}),day=fmt({weekday:'long',month:'long',day:'numeric'});
  let active=false,native=false;
  function tick(){const now=Date.now();clock.textContent=hour.format(now);date.textContent=day.format(now);}
  function drawer(show:boolean){
    document.body.classList.toggle('cinema-layers-open',show);filter.setAttribute('aria-expanded',String(show));
    if(show){search.focus({preventScroll:true});search.scrollIntoView({block:'nearest'});}
  }
  function layout(on:boolean){
    active=on;document.body.classList.toggle('cinema',on);drawer(false);
    const url=new URL(location.href);
    if(on)url.searchParams.set('cinema','1');else url.searchParams.delete('cinema');
    if(url.href!==location.href)history.replaceState(null,'',url);
    button.setAttribute('aria-pressed',String(on));button.textContent=on?(english?'Exit':'Quitter'):(english?'Full screen':'Plein écran');
    tick();requestAnimationFrame(()=>map.resize());
  }
  async function toggle(){
    if(active){layout(false);if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});button.focus();return;}
    layout(true);button.focus();
    try{await document.documentElement.requestFullscreen();}catch{/* The in-page layout also works in embedded browsers. */}
  }
  button.onclick=toggle;nav.onclick=toggle;filter.onclick=()=>drawer(!document.body.classList.contains('cinema-layers-open'));
  document.addEventListener('fullscreenchange',()=>{
    if(native&&!document.fullscreenElement)layout(false);
    native=!!document.fullscreenElement;requestAnimationFrame(()=>map.resize());
  });
  document.addEventListener('keydown',e=>{
    if(!active||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key==='Escape'){
      if(document.body.classList.contains('cinema-layers-open')){drawer(false);filter.focus();}else void toggle();
    }else if(e.key.toLowerCase()==='l'&&!(e.target instanceof HTMLElement&&e.target.closest('input,select,textarea,[contenteditable=true]'))){
      filter.click();if(!document.body.classList.contains('cinema-layers-open'))filter.focus();
    }
  });
  const interval=window.setInterval(()=>{if(active)tick();},10000);
  map.on('remove',()=>clearInterval(interval));
  if(new URLSearchParams(location.search).get('cinema')==='1')layout(true);
  button.disabled=false;
}
