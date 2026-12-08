import {h,svg} from './dom.ts';

export const I = { search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.500 4.500', layers: 'M12 4l8 4.500-8 4.500-8-4.500zM4 13l8 4.500 8-4.500', places: 'M12 21c-4-5-6-8-6-11a6 6 0 1 1 12 0c0 3-2 6-6 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4', film: 'M4 6h16v12H4zM8 6v12M16 6v12M4 12h16', pulse: 'M3 12h4l3-7 4 14 3-7h4', x: 'M6 6l12 12M18 6L6 18', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', follow: 'M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 3v4M12 17v4M3 12h4M17 12h4', feed: 'M4 6h16M4 12h16M4 18h10', moon: 'M19 14a8 8 0 1 1-9-9 6.500 6.500 0 0 0 9 9z', bell: 'M6 16V11a6 6 0 1 1 12 0v5l1.500 2h-15zM10 20.500h4', info: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 11v5M12 8v.1', cog: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5' };

export type Tool = {id:string; label:string; icon:string; action?:()=>void; drawer?:string};

export function toolbar(label:string,tools:Tool[]){
  return h('nav',{class:'rail','aria-label':label},tools.map(tool=>{
    const button=h('button',{class:'ib',id:tool.id,title:tool.label,'aria-label':tool.label,onclick:tool.action},svg(tool.icon));
    if(tool.drawer)button.dataset.drawer=tool.drawer;
    return button;
  }));
}

export function masthead(title:string,clock:HTMLElement,date:HTMLElement,weather:HTMLElement,byline?:HTMLElement){
  return h('header',{class:'mast'},h('h1',{},title),byline,h('p',{},clock,date),h('p',{},weather));
}

export function activityFeed(label:string,list:HTMLOListElement,open:boolean,onChange?:(on:boolean)=>void){
  const toggle=h('button',{class:'feedhead','aria-expanded':String(open)},label,h('i'));
  list.hidden=!open;
  toggle.onclick=()=>{
    list.hidden=!list.hidden;
    toggle.setAttribute('aria-expanded',String(!list.hidden));onChange?.(!list.hidden);
  };
  return h('section',{class:'feedbox','aria-label':label},toggle,list);
}
