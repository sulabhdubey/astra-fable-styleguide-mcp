import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {StyleConstitutionClient} from '../packages/sdk/dist/index.js';
import {spawn} from 'node:child_process';
const port=Number(process.env.SMOKE_MCP_PORT??43127);
const child=spawn(process.execPath,['--import','tsx','apps/mcp-server/src/official-server.ts'],{stdio:['ignore','pipe','pipe'],env:{...process.env,PORT:String(port),HOST:'127.0.0.1',MCP_ENABLE_WRITES:'false'}});
let stderr='';child.stderr.on('data',d=>stderr+=String(d));
const deadline=Date.now()+60000;let response;
try{
  while(Date.now()<deadline){try{response=await fetch(`http://127.0.0.1:${port}/health`);if(response.ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
  if(!response?.ok)throw new Error(`MCP health smoke test failed. ${stderr.slice(-2000)}`);
  const body=await response.json();if(body.ok!==true||body.protocol!=='2026-07-28')throw new Error(`Unexpected health payload: ${JSON.stringify(body)}`);
  const client=new StyleConstitutionClient({endpoint:'http://127.0.0.1:'+port+'/mcp'});
  try {
    const expected=JSON.parse(await readFile('spec/manifest.json','utf8')).version;
    assert.equal(body.version,expected);
    assert.equal((await client.getStyleManifest()).version,expected);
    assert.equal((await client.getComponentRules('button')).id,'button');
    const {tools}=await client.listTools();
    assert.ok(tools.some(tool=>tool.name==='check_style_compliance'));
    assert.equal((await client.checkStyleCompliance('button{padding:var(--space-4)}')).status,'pass');
    const bad=await client.checkStyleCompliance('button{padding:13px}');
    assert.equal(bad.status,'fail');
    const small=await client.checkStyleCompliance('button{width:24px;height:24px}');
    assert.equal(small.scope,'css-tokens');
    assert.equal(small.renderedStatus,'not_checked');
    assert.ok(bad.violations.some(v=>v.ruleId==='STYLE-SPACE-001'));
    console.log(JSON.stringify({ok:true,health:body,tools:tools.length,cssControls:2}));
  } finally {await client.close();}
}finally{child.kill('SIGTERM');await new Promise(r=>{child.once('exit',r);setTimeout(r,2000)});}
