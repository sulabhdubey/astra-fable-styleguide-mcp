import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {lstat,readdir,readFile,writeFile} from 'node:fs/promises';

// A freshness check for a trusted local build. This is not source authentication.
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const name='stylecon-proof.json';
const hashMap=files=>digest(JSON.stringify(Object.entries(files).sort(([a],[b])=>a<b?-1:a>b?1:0)));
const allowed=/^(?:package(?:-lock)?\.json|vite\.config\.mjs|index\.html|proof\.mjs|pnpm-lock\.yaml)$/;
async function collect(root,dir,kind,files,depth=0){
  if(depth>8||(await lstat(join(root,dir))).isSymbolicLink())throw Error('Invalid build directory');
  for(const entry of await readdir(join(root,dir),{withFileTypes:true})){
    const file=dir+'/'+entry.name;
    if(entry.isDirectory())await collect(root,file,kind,files,depth+1);
    else if(!entry.isFile()||Object.keys(files).length>=300)throw Error('Unsupported build inputs');
    else if(file!=='dist/'+name)files[kind+'/'+file]=digest(await readFile(join(root,file)));
  }
}
async function inputs(root){
  const config=JSON.parse(await readFile(join(root,'project.json'),'utf8'));
  if(config.sourceDirectory!=='src'||config.buildDirectory!=='dist')throw Error('Use src and dist in this adapter');
  const files={};
  await collect(root,'src','source',files);
  for(const file of config.identityFiles){
    if(!allowed.test(file)||!(await lstat(join(root,file))).isFile())throw Error('Unsupported build identity file');
    files['identity/'+file]=digest(await readFile(join(root,file)));
  }
  return hashMap(files);
}
export async function writeProof(root,before){
  const source=await inputs(root),files={};
  if(before&&source!==before)throw Error('Build inputs changed during compilation');
  await collect(root,'dist','build',files);
  const contents=JSON.stringify({schema:1,source,output:hashMap(files)});
  await writeFile(join(root,'dist',name),contents,{flag:'wx'});
}
export function proofPlugin(){
  let root,before;
  return {name:'stylecon-local-build',apply:'build',
    configResolved(config){root=config.root;},
    async buildStart(){before=await inputs(root);},
    async writeBundle(){await writeProof(root,before);}
  };
}

// Verification uses the installed implementation, never imports a project module.
export function buildMatches(config,files){
  const source={},outputs={},marker='build/dist/'+name;
  if(!files[marker]||config.sourceDirectory!=='src'||config.buildDirectory!=='dist')return false;
  if(!['index.html','package.json','vite.config.mjs'].every(key=>config.identityFiles.includes(key)))return false;
  for(const [key,value] of Object.entries(files)){
    if(key.startsWith('source/')||key.startsWith('identity/')&&config.identityFiles.includes(key.slice(9)))source[key]=value;
    else if(key.startsWith('build/')&&key!==marker)outputs[key]=value;
  }
  return !!outputs['build/dist/index.html']&&files[marker]===digest(JSON.stringify({schema:1,source:hashMap(source),output:hashMap(outputs)}));
}
