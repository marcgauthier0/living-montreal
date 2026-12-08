import { spawnSync } from 'node:child_process';

const python = process.env.PYTHON || 'python';
const steps = [
  [process.execPath,'tools/bake/fetch-atlas.mjs'],
  [python,'tools/bake/territories.py'],
  [python,'tools/bake/atlas.py'],
  [python,'tools/bake/citygml.py'],
  [python,'tools/bake/lod2.py'],
  [process.execPath,'--max-old-space-size=5000','tools/bake/tile-atlas.mjs'],
  [process.execPath,'tools/bake/basemap.mjs'],
  [process.execPath,'tools/bake/surface.mjs'],
];
for (const [command,...args] of steps) {
  const result=spawnSync(command,args,{stdio:'inherit'});
  if(result.error)throw result.error;
  if(result.status!==0)process.exit(result.status??1);
}
