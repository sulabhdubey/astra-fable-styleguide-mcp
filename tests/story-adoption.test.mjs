import test from 'node:test';
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtemp,readFile,writeFile,mkdir,link,rm,readdir} from 'node:fs/promises';
import {storyPackages} from '../scripts/storybook-onboarding.mjs';
import {storyStacks,matchesStoryStack} from '../scripts/storybook-check.mjs';
import {inspectStories,prepareStoryCopy} from '../scripts/story-adoption.mjs';

const entry='src/Widget.stories.tsx';
const code='import Widget from "./Widget"; import "private-module"; throw Error("never execute");';
async function fixture(t){
  const root=await mkdtemp(join(tmpdir(),'stylecon-copy-'));
  t.after(()=>rm(root,{force:true,recursive:true}));
  const input=join(root,'source'),output=join(root,'review');
  await mkdir(join(input,'src'),{recursive:true});
  const put=(path,text)=>writeFile(join(input,path),text);
  const manifest=dependencies=>put('package.json',JSON.stringify({dependencies,scripts:{install:'exit 1'}}));
  const copy=(files=[],dest=output)=>prepareStoryCopy(input,dest,entry,'widget--base','#sample',files);
  await manifest(storyPackages(storyStacks[0]));await put(entry,code);
  return {input,output,copy,put,manifest};
}
test('whole tested tuples only, no execution, unknown on conflict or partial installation',async t=>{
  const {input,put,manifest}=await fixture(t);
  for(const stack of storyStacks){
    await manifest(storyPackages(stack));
    const result=await inspectStories(input);
    assert.equal(result.status,'recognized');assert.equal(result.exitCode,0);
    assert.deepEqual(result.stories,[entry]);assert.ok(!JSON.stringify(result).includes(input));
  }
  const mixture={...storyStacks[0],vite:storyStacks[1].vite};
  assert.equal(matchesStoryStack(mixture),false);
  await manifest(storyPackages(mixture));assert.equal((await inspectStories(input)).status,'unsupported');
  const deps=storyPackages(storyStacks[0]);
  const packages=Object.fromEntries(Object.entries(deps).map(([key,version])=>['node_modules/'+key,{version}]));
  await manifest({...deps,react:'^19.2.0'});assert.equal((await inspectStories(input)).status,'unknown');
  await put('package-lock.json',JSON.stringify({packages}));
  assert.equal((await inspectStories(input)).basis,'npm lock');assert.equal((await inspectStories(input)).status,'recognized');
  await manifest({...deps,react:'^18.0.0'});assert.equal((await inspectStories(input)).conflict,true);
  await manifest(deps);await mkdir(join(input,'node_modules/react'),{recursive:true});
  await put('node_modules/react/package.json','{"version":"19.3.1"}');
  const mismatch=await inspectStories(input);assert.equal(mismatch.status,'unknown');assert.equal(mismatch.exitCode,2);
  await put('package-lock.json','invalid');assert.equal((await inspectStories(input)).status,'unknown');
});
test('preparation isolates the chosen files, flags missing setup and refuses overwrite',async t=>{
  const {input,output,copy,put}=await fixture(t);
  await put('src/unselected.ts','never copied');
  const result=await copy();assert.equal(result.warnings.length,3);
  assert.ok(!JSON.stringify(result).includes('private-module'));
  const project=join(output,'project');
  assert.deepEqual(await readdir(join(project,'src/selected/src')),['Widget.stories.tsx']);
  assert.equal(await readFile(join(project,'src/selected',entry),'utf8'),code);
  const config=JSON.parse(await readFile(join(project,'project.json'),'utf8'));
  assert.equal(config.stories.length,1);assert.equal(config.stories[0].measurements[0].selector,'#sample');
  assert.match(await readFile(join(project,'src/main.mjs'),'utf8'),/selected\/src\/Widget\.stories\.tsx/);
  assert.doesNotMatch(await readFile(join(project,'package.json'),'utf8'),/exit 1/);
  await assert.rejects(copy(),{code:'EEXIST'});
  assert.equal(await readFile(join(input,entry),'utf8'),code);
});
test('no traversal, hidden files, aliasing, linked files or partial output on preflight failure',async t=>{
  const {input,output,copy,put}=await fixture(t);
  await assert.rejects(copy([],join(input,'nested')),/outside/);
  await put('src/data.ts','sample');await link(join(input,'src/data.ts'),join(input,'linked.ts'));
  for(const path of ['../source/src/data.ts','.env','src/.private.ts','src\\data.ts','node_modules/test.js','file.ts:other.ts','linked.ts','src/WIDGET.stories.tsx','absent.css']){
    await assert.rejects(copy([path]));await assert.rejects(readdir(output),{code:'ENOENT'});
  }
  await assert.rejects(prepareStoryCopy(input,output,entry,'bad id','#sample'));
  await assert.rejects(prepareStoryCopy(input,output,entry,'widget--base','button'));
});
test('pnpm root hints cannot promote a linked or unresolved workspace',async t=>{
  const {input,put}=await fixture(t);
  await put('pnpm-lock.yaml',[
    "lockfileVersion: '9.0'",'importers:','  .:','    devDependencies:',
    "      '@storybook/react-vite':",'        version: 10.6.2(vite@8.3.4)',
    '      vite:','        version: 8.3.4','  packages/other:','    dependencies:',
    '      vite:','        version: 8.4.6','packages:','  vite@8.4.6: {}'
  ].join('\n'));
  const result=await inspectStories(input);
  assert.deepEqual(result.pnpmRootHints,{'@storybook/react-vite':'10.6.2',vite:'8.3.4'});
  assert.equal(result.status,'unknown');assert.equal(result.exitCode,2);
  assert.deepEqual(result.comparison.differences,['vite']);
});
test('large scans report partial results and do not imply readiness',async t=>{
  const {input,put}=await fixture(t);
  for(let i=0;i<65;i++)await put('src/Case'+i+'.stories.js','');
  const result=await inspectStories(input);
  assert.equal(result.partial,true);assert.equal(result.exitCode,2);assert.equal(result.stories.length,60);
});
