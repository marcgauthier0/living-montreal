type XY=[number,number];
type Track={route:string;points:XY[]};
export interface Schedule {
  tracks:Record<string,Track>;patterns:[string,...number[]][];
  days:Record<string,string[]>;runs:Record<string,[number,number][]>;
}
const clock=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function wallTime(t:number){
  const parts=Object.fromEntries(clock.formatToParts(t).map(p=>[p.type,Number(p.value)]));
  return Date.UTC(parts.year,parts.month-1,parts.day,parts.hour,parts.minute,parts.second);
}
export class MetroClock{
  private distances=new Map<string,number[]>();
  private tracked:{pattern:[string,...number[]];start:number;id:string}[]=[];
  private refreshed=-Infinity;
  inPeriod=false;
  constructor(private schedule:Schedule){
    for(const [key,track] of Object.entries(schedule.tracks)){
      let d=0;const ds=track.points.map(([x,y],i)=>{
        if(i){const prev=track.points[i-1];d+=Math.hypot(.70*(x-prev[0]),y-prev[1]);}return d;
      });
      this.distances.set(key,ds);
    }
  }
  private refresh(now:number){
    const day=Math.floor(wallTime(now)/86400000)*86400000;
    this.tracked=[];this.inPeriod=false;
    for(const midnight of [day-86400000,day]){
      const key=new Date(midnight).toISOString().slice(0,10).replaceAll('-','');
      const services=this.schedule.days[key];
      if(!services)continue;
      if(midnight===day)this.inPeriod=true;
      // GTFS time is counted from local noon minus twelve hours, including DST change days.
      const utcNoon=midnight+43200000, startDay=midnight+(utcNoon-wallTime(utcNoon));
      for(const service of services){
        for(const [i,[departure,index]] of this.schedule.runs[service].entries()){
          const pattern=this.schedule.patterns[index],start=startDay+departure*1000;
          if(start<=now+15000&&start+Number(pattern.at(-2))*1000>=now){
            this.tracked.push({pattern,start,id:key+'/'+service+'/'+i});
          }
        }
      }
    }
    this.refreshed=now;
  }
  positions(now:number){
    if(now<this.refreshed||now-this.refreshed>=15000)this.refresh(now);
    const points=[];
    for(const {pattern,start,id} of this.tracked){
      const t=(now-start)/1000;
      if(t<0||t>Number(pattern.at(-2)))continue;
      const [shape,...stops]=pattern;
      let i=0;
      while(i+3<stops.length&&stops[i+3]<=t)i+=3;
      const next=i+3<stops.length?i+3:i;
      const span=stops[next]-stops[i+1];
      const phase=span>0?Math.max(0,Math.min(1,(t-stops[i+1])/span)):0;
      const fraction=stops[i+2]+phase*(stops[next+2]-stops[i+2]);
      const track=this.schedule.tracks[shape],distances=this.distances.get(shape)!;
      const d=fraction*distances.at(-1)!;
      let seg=1;while(seg<distances.length-1&&distances[seg]<d)seg++;
      const a=track.points[seg-1],b=track.points[seg];
      const ratio=(d-distances[seg-1])/(distances[seg]-distances[seg-1]||1);
      const coordinates:XY=[a[0]+ratio*(b[0]-a[0]),a[1]+ratio*(b[1]-a[1])];
      points.push({id,route:track.route,coordinates,heading:Math.atan2(.70*(b[0]-a[0]),b[1]-a[1])*180/Math.PI});
    }
    return points;
  }
}
