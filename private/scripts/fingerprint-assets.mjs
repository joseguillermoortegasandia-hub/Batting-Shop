import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,relative,basename} from 'node:path';
import {createHash} from 'node:crypto';

// Una URL nueva cuando cambia el contenido evita CSS/JS antiguos entre builds.
export async function fingerprintAssets(root,basePath='',{versionedDirectory=false}={}){
 const files=[];
 async function walk(directory){for(const entry of await readdir(directory,{withFileTypes:true})){const path=join(directory,entry.name);if(entry.isDirectory())await walk(path);else files.push(path)}}
 await walk(root);
 // Normalize copied assets too, including vendor scripts and Cloudflare headers.
 for(const path of files.filter(path=>/(?:[\\/]_headers|\.js)$/.test(path))){
  const source=await readFile(path,'utf8');
  const normalized=source.replace(/\r\n/g,'\n');
  if(normalized!==source)await writeFile(path,normalized);
 }
 for(const cursor of files.filter(path=>/bat-cursor-v4\.(png|cur)$/.test(path))){
  const version=createHash('sha256').update(await readFile(cursor)).digest('hex').slice(0,12);
  const url=basePath+'/'+relative(root,cursor).replaceAll('\\','/');
  for(const path of files.filter(path=>path.endsWith('.css'))){
   const css=await readFile(path,'utf8');
   const revised=css.replaceAll(url,url+'?v='+version);
   if(revised!==css)await writeFile(path,revised);
  }
 }
 const versions=new Map();
 for(const path of files.filter(path=>/\.(js|css)$/.test(path))){
  const url=basePath+'/'+relative(root,path).replaceAll('\\','/');
  if(!url.startsWith(basePath+'/assets/'))continue;
  const content=await readFile(path);
  const version=createHash('sha256').update(content).digest('hex').slice(0,12);
  if(versionedDirectory){
   const folder=join(root,'assets','versioned',version);
   await mkdir(folder,{recursive:true});
   await writeFile(join(folder,basename(path)),content);
   versions.set(url,`${basePath}/assets/versioned/${version}/${basename(path)}`);
  }else versions.set(url,`${url}?v=${version}`);
 }
 for(const path of files.filter(path=>path.endsWith('.html'))){
  const source=await readFile(path,'utf8');
  const html=source.replace(/\b(src|href)="(\/[^"?]+\.(?:js|css))(?:\?v=[a-f0-9]+)?"/g,(match,attribute,url)=>versions.has(url)?`${attribute}="${versions.get(url)}"`:match);
  if(html!==source)await writeFile(path,html);
 }
}
