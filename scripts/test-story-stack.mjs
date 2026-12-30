// Test a reviewed local build of the isolated sample, never an arbitrary project script.
import {resolve,join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {doctor} from './storybook-onboarding.mjs';
import {runStorybookCheck} from './storybook-check.mjs';
if(process.argv.length!==3)throw Error('Provide one built sample project directory');
const root=resolve(process.argv[2]),config=join(root,'project.json');
const server=createServer(async(req,res)=>{
  try{
    const name=req.url==='/'?'index.html':req.url.slice(1);
    if(!/^(index\.html|assets\/[a-zA-Z0-9_-]+\.(js|css))$/.test(name))throw Error();
    res.setHeader('content-type',name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html');
    res.end(await readFile(join(root,'dist',name)));
  }catch{res.writeHead(404).end();}
});
await new Promise((ok,fail)=>server.once('error',fail).listen(4193,'127.0.0.1',ok));
try{
  const readiness=await doctor(config);
  assert.ok(readiness.ready,JSON.stringify(readiness.checks));
  for(const [name,exit] of Object.entries({button:0,input:0,card:0,dialog:0,broken:1,skipped:2,failed:2,unfinished:2})){
    const selection={storyId:'constitution-components--'+name,rules:['typography','spacing']};
    const {summary,result}=await runStorybookCheck(config,{selection});
    console.log(name,summary.status,summary.exitCode);
    assert.equal(summary.exitCode,exit);
    if(exit===0)assert.equal(result.previews.length,2);
    if(exit===1)assert.ok(result.report.checks.some(c=>c.status==='fail'));
  }
}finally{server.closeAllConnections();server.close();}
