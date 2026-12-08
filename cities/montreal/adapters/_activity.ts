import {defineAdapter} from '../../../server/src/core/adapter.ts';
import {loadRegistry} from '../../../server/src/core/load.ts';
import {mapFeed} from '../../../server/src/core/map-feeds.ts';
import type {MapFeedId} from '../../../shared/map-feeds.ts';
import type {CityEvent} from '../../../shared/model.ts';

export function activityAdapter(id:MapFeedId,intervalMs:number){
  const registry=loadRegistry();
  return defineAdapter({id,intervalMs,stateVersion:'section-v1',async poll(ctx){
    const data=await mapFeed(id,registry,ctx);
    ctx.setEvents(data.features.flatMap(f=>f.properties?.activity?[f.properties.activity as CityEvent]:[]));
  }});
}
