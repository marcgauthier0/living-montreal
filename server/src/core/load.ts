import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SourceRecord } from '../../../shared/model.ts';
import type { Adapter } from './adapter.ts';
import bixi from '../adapters/montreal/bixi.ts';
import stm from '../adapters/montreal/stm.ts';

import meteo from '../adapters/montreal/meteo.ts';
import travaux from '../adapters/montreal/travaux.ts';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
export async function loadAdapters(only?: RegExp): Promise<Adapter[]> {
  return [bixi, stm, travaux, meteo].filter(adapter => !only || only.test(adapter.id));
}
export function loadRegistry(): SourceRecord[] {
  return ['montreal.json', 'catalogue-montreal.json'].flatMap(file =>
    JSON.parse(readFileSync(join(ROOT, 'registry', file), 'utf8')) as SourceRecord[]);
}
