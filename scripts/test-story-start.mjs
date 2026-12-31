import {verifyThemeStory} from './test-theme-story.mjs';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {spawn,execFile} from 'node:child_process';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {promisify} from 'node:util';
import {once} from 'node:events';
import {createRequire} from 'node:module';

const root=await mkdtemp(join(tmpdir(),'stylecon-guided-'));
const directory=process.argv[2]?resolve(process.argv[2]):null;
const consumer=join(root,'consumer');
const trial=join(directory?consumer:root,'starter'),project=join(trial,'project');
const cli=resolve(directory?join(consumer,'node_modules/@styleconstitution/cli/dist/stylecon.mjs'):'packages/cli/dist/stylecon.mjs');
const archive=directory?JSON.parse(await readFile(join(directory,'package-evidence.json'),'utf8')).archive:null;
const args=directory?[join(directory,'install-cli.mjs'),join(directory,archive.filename),join(directory,'SHA256SUMS'),consumer,'--start']:[cli,'start',trial];
const child=spawn(process.execPath,args,{cwd:root,stdio:['ignore','pipe','pipe']});
let url,preview,browser;
try{
  url=await new Promise((accept,reject)=>{
    let out='',err='';
    const timeout=setTimeout(()=>reject(Error('Guided start timed out')),200000);
    child.stderr.on('data',chunk=>err+=chunk);
    child.stdout.on('data',chunk=>{
      out+=chunk;
      const match=out.match(/Open locally: (http:\/\/127\.0\.0\.1:\d+\/#[a-f0-9]{64})/);
      if(match){clearTimeout(timeout);accept(match[1]);}
    });
    child.on('exit',()=>{clearTimeout(timeout);reject(Error(err.slice(-500)||'Startup exited early'));});
  });
  const config=join(project,'project.json');
  preview=JSON.parse(await readFile(config,'utf8')).url;
  assert.equal((await fetch(preview+'project.json')).status,404);
  assert.equal((await fetch(preview,{method:'POST'})).status,404);
  browser=await createRequire(cli)('playwright').chromium.launch();
  const page=await browser.newPage();
  await page.goto(url);await page.locator('#project').selectOption('.');
  await page.locator('#story-id').selectOption('constitution-components--broken');
  await page.locator('#run').click();
  await page.locator('#result-status').filter({hasText:'fail'}).waitFor();
  await browser.close();browser=null;
  console.log('Guided starter, restricted preview and authenticated Studio passed.');
  const exec=promisify(execFile);
  const git=(...args)=>exec('git',args,{cwd:project});
  const node=(...args)=>exec(process.execPath,args,{cwd:project,timeout:90000});
  await assert.rejects(node(cli,'start',trial),e=>e.code===2);
  await git('init','-q');
  const commit=async label=>{
    await git('add','-f','src','project.json','proof.mjs','index.html','package.json','package-lock.json','vite.config.mjs');
    await git('-c','user.name=Fixture','-c','user.email=fixture@localhost','commit','-qm',label);
  };
  const receipt=async label=>{
    const path=join(root,label+'.json');
    await node(cli,'ci','capture',config,path,'--story','constitution-components--button','--rules','spacing');
    const json=await readFile(path,'utf8');
    assert.doesNotMatch(json,/"(?:states|previews|args|globals|picker)":/);
    return path;
  };
  await commit('Clean button');
  const base=await receipt('base');
  const component=join(project,'src/Components.stories.mjs');
  const source=await readFile(component,'utf8');
  await writeFile(component,source.replace("paddingTop:'16px'","paddingTop:'13px'"));
  await commit('Regressed button');
  const stale=await receipt('stale');
  await assert.rejects(node(cli,'ci','compare',base,stale),e=>e.code===2&&e.stdout.includes('Comparison unavailable'));
  await node(join(project,'node_modules/vite/bin/vite.js'),'build');
  const head=await receipt('head');
  await assert.rejects(node(cli,'ci','compare',base,head),e=>e.code===1&&/New violations: 2/.test(e.stdout)&&/13px/.test(e.stdout));
  assert.match((await node(cli,'ci','compare',head,base)).stdout,/Resolved: 2/);
  await verifyThemeStory({cli,project,url,component,node});
  console.log('Clean Git revisions, stale hold, two width-specific regressions and reverse comparison passed.');
}finally{
  await browser?.close();
  if(child.exitCode===null&&child.signalCode===null){const done=once(child,'exit');child.kill();await done;}
  for(const address of [url,preview])if(address)await assert.rejects(fetch(address));
  await rm(root,{recursive:true,force:true});
}
