import {lstat,readFile,realpath,writeFile,mkdir,readdir} from 'node:fs/promises';
import {join,dirname,basename,resolve,relative,sep,isAbsolute,posix} from 'node:path';
import {fileURLToPath} from 'node:url';
import {matchesStoryStack,storyStacks,supportedStoryVersions} from './storybook-check.mjs';
import {storyPackages} from './storybook-onboarding.mjs';

const manifestNames=Object.keys(storyPackages(supportedStoryVersions));
const storyName=/\.stories\.[cm]?[jt]sx?$/;
const safeName=/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
const fileLimit=512_000;
async function readLocal(root,name,limit=fileLimit){
  let path=root;
  for(const segment of name.split('/')){
    path=join(path,segment);
    const info=await lstat(path);
    if(info.isSymbolicLink())throw Error('Linked paths are unsupported');
  }
  const info=await lstat(path);
  if(!info.isFile()||info.size>limit||info.nlink!==1)throw Error('Choose a small regular file');
  return readFile(path,'utf8');
}
async function optionalJson(root,name){
  try{return JSON.parse(await readLocal(root,name,4_000_000));}
  catch(error){return error.code==='ENOENT'?null:false;}
}
// Hints only. Do not evaluate a repository's config, import its modules or install anything.
export function reviewInputs(sources,target){
  const names=new Set(sources.map(([name])=>name));
  const warnings=new Set();
  for(const [name,body] of sources){
    if(/\b(?:decorators|\w*Provider|useContext|useTheme|useRouter|useTranslation)\b/.test(body))
      warnings.add('Review providers and decorators. Recreate required context in the isolated story and compare it with the original.');
    if(/\bclassName\b|var\(--|\.s?css\b/.test(body))
      warnings.add('Check global styles and variables. Include the matching local CSS and verify its import in the copy.');
    if(/\bimport\s*\(\s*[^'"]|import\.meta\.env|process\.env/.test(body))
      warnings.add('Review dynamic imports and build configuration. Replace runtime services with trusted local fixtures.');
    for(const m of body.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\brequire\(\s*|@import\s*)['"]([^'"\r\n]+)['"]/g)){
      const request=m[1];
      if(!request.startsWith('.')){
        if(!manifestNames.some(n=>request===n||request.startsWith(n+'/')))
          warnings.add('Review external packages and aliases. Resolve dependencies and configure missing paths in the copy. The starter includes only the reference stack.');
        continue;
      }
      const path=posix.join(posix.dirname(name),request);
      if(!['','.js','.jsx','.ts','.tsx','.mjs','.cjs','.mts','.cts'].some(ext=>names.has(path+ext)||names.has(path+'/index'+ext)))
        warnings.add('A relative import may be missing. Check companion files, styles and assets before building.');
    }
  }
  if(target!=='auto'&&!sources.some(([,text])=>text.includes('"'+target.slice(1)+'"')||text.includes("'"+target.slice(1)+"'")))
    warnings.add('The target ID was not found as a literal. Verify the rendered ID or add it to the copy.');
  return [...warnings];
}
function version(value){
  return typeof value==='string'&&/^[~^]?\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(value)?value:value===undefined?null:'other';
}

// Read only literal version hints for a v9 root importer. No YAML evaluation,
// transitive resolution or trust decision is based on this partial view.
async function pnpmHints(root){
  let text;
  try{text=await readLocal(root,'pnpm-lock.yaml',4_000_000);}
  catch(error){return error.code==='ENOENT'?null:{};}
  const lines=text.split(/\r?\n/),hints={};
  if(!/^lockfileVersion: ['"]?9\.0['"]?$/.test(lines[0]))return hints;
  let importers=false,atRoot=false,dependencies=false,name;
  for(const line of lines){
    if(!line.trim()||line.trimStart().startsWith('#'))continue;
    if(!line.startsWith(' ')){importers=line==='importers:';atRoot=false;continue;}
    if(!importers)continue;
    if(/^  \S/.test(line)){atRoot=line==='  .:';dependencies=false;continue;}
    if(!atRoot)continue;
    if(/^    \S/.test(line)){dependencies=/^    (?:dependencies|devDependencies):$/.test(line);name=null;continue;}
    if(!dependencies)continue;
    if(/^      \S/.test(line))name=/^      ['"]?([@a-z/-]+)['"]?:$/.exec(line)?.[1];
    if(!manifestNames.includes(name)&&name!=='@storybook/react-vite')continue;
    const match=/^        version: (\d{1,3}\.\d{1,3}\.\d{1,3})(?:\(|$)/.exec(line);
    if(match){if(Object.hasOwn(hints,name))return {};hints[name]=match[1];name=null;}
  }
  return hints;
}

export async function inspectStories(input){
  const root=await realpath(input);
  const pkg=await optionalJson(root,'package.json');
  if(!pkg||typeof pkg!=='object'||Array.isArray(pkg))throw Error('Select a package directory with a readable package.json');
  const lock=await optionalJson(root,'package-lock.json');
  const hints=await pnpmHints(root);
  const declared={},installed={},locked={};
  let uncertain=lock===false||Boolean(lock&&!lock.packages)||hints!==null;
  for(const name of manifestNames){
    const entry=await optionalJson(root,'node_modules/'+name+'/package.json');
    if(entry===false||entry!==null&&typeof entry?.version!=='string')uncertain=true;
    declared[name]=version(pkg.dependencies?.[name]??pkg.devDependencies?.[name]??pkg.peerDependencies?.[name]);
    installed[name]=version(entry?.version);
    locked[name]=version(lock?.packages?.['node_modules/'+name]?.version);
  }
  const stories=[];
  let scanned=0,partial=false;
  async function visit(prefix,depth){
    if(depth>10){partial=true;return;}
    let list;
    try{list=await readdir(join(root,prefix),{withFileTypes:true});}catch{partial=true;return;}
    for(const item of list){
      if(++scanned>4000||stories.length>=60){partial=true;return;}
      if(item.isSymbolicLink()){partial=true;continue;}
      if(!safeName.test(item.name)||['dist','node_modules','build','coverage','storybook-static','__screenshots__'].includes(item.name))continue;
      const name=prefix+item.name;
      if(item.isDirectory())await visit(name+'/',depth+1);
      else if(item.isFile()&&storyName.test(name))stories.push(name);
    }
  }
  await visit('',0);
  const anyInstalled=Object.values(installed).some(Boolean);
  const selected=anyInstalled?installed:lock?locked:declared;
  const complete=manifestNames.every(k=>/^\d+\.\d+\.\d+$/.test(selected[k]));
  const versionOutsideRange=(range,actual)=>{
    if(!range||!actual)return false;
    if(range==='other'||!/^\d+\.\d+\.\d+$/.test(actual))return true;
    if(!/^[~^]/.test(range))return range!==actual;
    const [a,b,c]=range.slice(1).split('.').map(Number),[x,y,z]=actual.split('.').map(Number);
    return a!==x||b>y||(b===y&&c>z)||((range[0]==='~'||a===0)&&b!==y)||(range[0]==='^'&&!a&&!b&&c!==z);
  };
  const conflict=manifestNames.some(k=>installed[k]&&locked[k]&&installed[k]!==locked[k]||
    selected!==declared&&versionOutsideRange(declared[k],selected[k]));
  const match=storyStacks.find(s=>Object.entries(storyPackages(s)).every(([k,v])=>selected[k]===v));
  const status=uncertain||conflict||!complete?'unknown':match?'recognized':'unsupported';
  const observed=Object.fromEntries(manifestNames.map(k=>[k,installed[k]??locked[k]??hints?.[k]??declared[k]]));
  const comparisons=storyStacks.map(stack=>{
    const differences=[],unconfirmed=[];
    for(const [name,pin] of Object.entries(storyPackages(stack))){
      const value=observed[name];
      if(!/^\d+\.\d+\.\d+$/.test(value))unconfirmed.push(name);
      else if(value!==pin)differences.push(name);
    }
    return {stack,differences,unconfirmed};
  });
  const comparison=comparisons.sort((a,b)=>a.differences.length-b.differences.length)[0];
  const next=partial?'Only some files were inspected. Choose a smaller package directory and review linked files.':conflict?'Resolve disagreement between declarations, lock and installation.':
    hints?'Review pnpm hints manually. Renderer and workspace resolution require independent verification. Use a separate starter copy.':
    status==='unknown'?'Review missing, linked or non-exact versions. Try the isolated starter without changing dependencies.':
    status==='unsupported'?'Keep this project unchanged. Prepare an isolated copy on the reference stack.':
    !stories.length?'Choose a package containing a supported story file.':
    'Select one trusted story and its imports. Prepare a separate copy or configure your own build, then run doctor.';
  return {schemaVersion:1,scope:'Version assessment only. No story executed or compliance claimed.',
    status,basis:anyInstalled?'installed':lock?'npm lock':'declarations',declared,locked,installed,conflict,
    stories:stories.sort(),partial,pnpmRootHints:hints,comparison,supported:storyStacks,next,exitCode:status==='recognized'&&stories.length&&!partial?0:2};
}

// Create a new, separate build. Never import a user module or run their build here.
export async function prepareStoryCopy(input,destination,entry,id,target,companions=[]){
  if(!isAbsolute(destination)||!storyName.test(entry)||!/^[a-z][a-z0-9-]{0,99}$/.test(id)||target!=='auto'&&!/^#[A-Za-z][\w-]{0,99}$/.test(target))
    throw Error('Provide a new absolute directory, story file, composed story ID and quoted #element ID');
  const root=await realpath(input),parent=await realpath(dirname(destination));
  const targetDir=join(parent,basename(destination));
  if(!safeName.test(basename(destination))||basename(destination).endsWith('.'))throw Error('Use a plain directory name');
  const rel=relative(root,targetDir);
  if(!rel||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)))throw Error('Choose a new directory outside the source project');
  const pkg=await optionalJson(root,'package.json');
  if(!pkg||typeof pkg!=='object'||Array.isArray(pkg))throw Error('Select a package directory');
  const files=[entry,...companions],sources=[];
  let total=0;
  if(files.length>30||new Set(files.map(n=>n.toLowerCase())).size!==files.length)throw Error('Select up to 30 distinct files');
  for(const name of files){
    if(name.length>200||!name.split('/').every(part=>safeName.test(part)&&!part.endsWith('.')&&!/^(node_modules|dist|build|coverage)$/i.test(part))||
       !/\.(?:[cm]?[jt]sx?|css)$/.test(name))throw Error('Only explicit relative JS, TS and CSS source files are supported');
    const text=await readLocal(root,name);
    total+=Buffer.byteLength(text);
    if(total>2_000_000||text.includes('\0'))throw Error('Only small text sources are supported');
    sources.push([name,text]);
  }
  const warnings=reviewInputs(sources,target);
  const starter=fileURLToPath(new URL('../packages/cli/storybook/starter/',import.meta.url));
  const template=file=>readFile(join(starter,file),'utf8');
  const config=JSON.parse(await template('project/project.json'));
  if(target==='auto')target='#stylecon-unassigned';
  const measurement=config.stories[0].measurements[0];
  if(!matchesStoryStack(config.versions))throw Error('Unsupported starter template');
  config.stories=[{id,name:id,ruleReviewRequired:true,source:'src/selected/'+entry,measurements:[{...measurement,selector:target,target}]}];
  const main=(await template('project/src/main.mjs')).replace('./Components.stories.mjs','./selected/'+entry);
  const vite=(await template('project/vite.config.mjs')).replace('export default {',"export default {oxc:{jsx:{runtime:'automatic'}},");
  await mkdir(targetDir,{mode:0o700});
  const put=async(file,body)=>{
    const path=join(targetDir,file);
    await mkdir(dirname(path),{recursive:true});
    await writeFile(path,body,{flag:'wx',mode:0o600});
  };
  await put('.gitignore','*\n');
  await mkdir(join(targetDir,'evidence'));
  for(const file of ['PILOT_FEEDBACK.md','project/index.html','project/package.json','project/package-lock.json','project/src/harness.mjs','project/proof.mjs'])await put(file,await template(file));
  for(const [name,text] of sources)await put('project/src/selected/'+name,text);
  await put('project/src/main.mjs',main);
  await put('project/vite.config.mjs',vite);
  await put('project/project.json',JSON.stringify(config,null,2)+'\n');
  await put('README.md',[
    '# Check a copy of one story','',
    'Private snapshot only. Review all files before building. Use trusted code only. A separate directory is not a sandbox.',
    'This uses the reference stack, not the source dependencies or preview decorators. Supply missing styles, decorators and dependencies in this copy before judging fidelity. Check that the selected ID identifies the intended element exactly once.',
    ...warnings.map(message=>'- '+message),'',
    'These hints cover simple literal imports only. Check preview styles, aliases, providers and dynamic imports manually.',
    'Initial checks stay incomplete until you choose a target and approve both tokens in Studio. Run checks once for a preview, open the target picker, confirm and rerun. For manual setup review project/project.json, set the selector, target and approved tokens, then remove ruleReviewRequired.',
    'From this folder, run each command separately. Start with the installed stylecon CLI on PATH.','',
    '    cd project','    npm ci --ignore-scripts','    npm run build','    npm run preview','',
    'In a second terminal at the generated folder:','',
    '    stylecon browser-install','    stylecon doctor project',
    '    stylecon studio project --evidence evidence','',
    'Inspect the evidence. Edit the copy in project/src/selected, rebuild and recheck the same story. Transfer useful edits manually after review. The original repository is never synchronized. Stop both servers with Ctrl+C. Keep feedback and screenshots private.'
  ].join('\n'));
  return {status:'prepared',scope:'Isolated copy only. No build or checks run.',files:files.length,warnings,versions:config.versions,next:'Review README.md in the new directory.'};
}
