import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { SourceRecord } from '../../../shared/model.ts';
import type { Adapter } from './adapter.ts';
import { CITY } from '../../../shared/city.ts';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const cityDir=join(ROOT,'cities',CITY.id);
export async function loadAdapters(only?: RegExp): Promise<Adapter[]> {
  const dir=join(cityDir,'adapters');
  const files=readdirSync(dir).filter(name=>name.endsWith('.ts') && !name.startsWith('_')).sort();
  const adapters:Adapter[]=await Promise.all(files.map(async name=>(await import(pathToFileURL(join(dir,name)).href)).default));
  return adapters.filter(adapter => !only || only.test(adapter.id));
}
export function loadRegistry(): SourceRecord[] {
  const dir=join(cityDir,'registry');
  const files=readdirSync(dir).filter(file=>file.endsWith('.json')).sort();
  return [CITY.id+'.json',...files.filter(name=>name!==CITY.id+'.json')].filter(name=>files.includes(name)).flatMap(file =>
    JSON.parse(readFileSync(join(dir,file), 'utf8')) as SourceRecord[]);
}
