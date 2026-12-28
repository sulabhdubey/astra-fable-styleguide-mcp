import {createReviewPacket,verifyReviewPacket} from './review-packet.mjs';
import {importDtcg,verifyImported} from './dtcg-import.mjs';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const {runRunningCheck,loadRunningProject}=await import(pathToFileURL(resolve(process.argv[2]??'scripts/running-app.mjs')).href);

const root=await mkdtemp(join(tmpdir(),'component-review-'));
const configPath=join(root,'project.json');
let html;
const server=createServer((request,response)=>{
  response.setHeader('content-type','text/html');
  response.end(html);
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
try {
  for(const dir of ['src','dist']) await mkdir(join(root,dir));
  const config={schemaVersion:2,integration:'vite-preview',url:'http://127.0.0.1:'+server.address().port+'/',
    identityFiles:['package.json'],sourceDirectory:'src',buildDirectory:'dist',measurements:[],
    journey:{mode:'buttons',buttons:['#save'],stylesheet:'src/main.css'},targetPaths:{'#save':'src/main.css',page:'src/main.css'}};
  await writeFile(join(root,'package.json'),'{}');
  await writeFile(configPath,JSON.stringify({...config,journey:{...config.journey,dialog:'#fake'}}));
  await assert.rejects(loadRunningProject(configPath),/observation-only/);
  await writeFile(configPath,JSON.stringify(config));
  async function sample(size,extra='',button='<button id="save">OK</button>') {
    const css='body{background:white}button{box-sizing:border-box;width:'+size+'px;height:'+size+'px;padding:0}button:focus-visible{outline:solid 2px black}'+extra;
    html='<!doctype html><meta charset="utf-8"><style>'+css+'</style>'+button;
    await writeFile(join(root,'src/main.css'),css);
    await writeFile(join(root,'dist/index.html'),html);
    const {result:{report,repair},summary}=await runRunningCheck(configPath);
    assert.equal(repair,null);
    assert.equal(report.checks.filter(c=>c.scheme).length,16);
    assert.equal(report.checks.some(c=>c.target==='dialog'),false);
    return {report,summary};
  }
  const small=await sample(24);
  assert.equal(small.report.verification.css,'pass');
  assert.equal(small.report.verification.rendered.status,'fail');
  const corrected=await sample(40);
  assert.equal(corrected.summary.exitCode,0,JSON.stringify(corrected.summary.findings));
  const cssFailure=await sample(40,'button{margin:13px}');
  assert.equal(cssFailure.report.verification.rendered.status,'pass');
  assert.equal(cssFailure.report.verification.css,'fail');
  assert.equal(cssFailure.summary.exitCode,1);
  const dark=await sample(40,'@media(prefers-color-scheme:dark) and (max-width:32em){button:focus-visible{outline:none}}');
  const packet=verifyReviewPacket(createReviewPacket(dark.report));
  assert.ok(packet.checks.some(c=>c.check==='Visible keyboard focus (dark)'&&c.status==='fail'));
  assert.doesNotMatch(JSON.stringify(packet),/#save|main.css/);
  assert.equal(dark.report.verification.css,'pass');
  assert.equal(dark.summary.exitCode,2);
  assert.ok(dark.summary.findings.some(c=>c.check==='focus'&&c.status==='fail'));
  assert.ok(dark.summary.findings.some(c=>c.check==='focus-contrast'&&c.status==='unsupported'));
  assert.ok(dark.summary.findings.every(c=>c.scheme==='dark'&&c.viewport.width===390));
  config.measurements=[{target:'#save',selector:'#save',spacing:{paddingTop:'space.4'}}];
  await writeFile(configPath,JSON.stringify(config));
  const measured=await sample(40,'button{padding-top:16px}');
  const compare=value=>verifyImported(importDtcg({space:{'4':{$type:'dimension',$value:{unit:'px',value}}}},'2025.10'),measured.report);
  assert.equal(compare(16).exitCode,0);
  assert.equal(compare(24).exitCode,1);
  const missing=await sample(40,'','');
  assert.equal(missing.summary.exitCode,2);
  console.log('Component controls passed: four viewport/theme pairs, CSS and rendered failures, correction, incomplete target.');
}finally{
  server.close();
  await rm(root,{recursive:true,force:true});
}
