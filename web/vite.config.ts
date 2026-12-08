import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { CITY, ENGINE } from '../shared/city.ts';
const root = fileURLToPath(new URL('.', import.meta.url));
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const repo=CITY.repo??ENGINE.repo;
const words:Record<string,string>={title:CITY.title,description:CITY.description,
  maker:CITY.by?.name??'',makerUrl:CITY.by?.url??repo,repo,standing:CITY.text?.standing??'',
  picture:CITY.text?.picture??CITY.title,social:CITY.home?new URL('/media/social.jpg',CITY.home).href:
    repo.replace('https://github.com/','https://raw.githubusercontent.com/')+'/main/cities/'+CITY.id+'/static/media/social.jpg',
  engine:ENGINE.repo,world:ENGINE.world[1]};
export default defineConfig({
  root,
  define:{__CITY__:JSON.stringify(CITY)},
  plugins:[{name:'city-presentation',transformIndexHtml(html){
    return html.replaceAll('data-city-credit',CITY.credit===false?'hidden':'')
      .replaceAll('data-city-maker',CITY.by?'':'hidden')
      .replace(/\{\{city\.(\w+)\}\}/g,(_,key:string)=>escape(words[key]));
  }}],
  publicDir: '../cities/montreal/static',
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 1200 },
  server: { port: 5173, host: true, proxy: { '/api': 'http://127.0.0.1:8787', '/atlas': 'http://127.0.0.1:8787' } },
});
