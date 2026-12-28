import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { importDtcg } from '../scripts/dtcg-import.mjs';
import { previewTargetRule } from '../scripts/impact.mjs';
import { assessTeam } from '../scripts/team-policy.mjs';
import { createGitEvidence } from '../scripts/ci-report.mjs';
import { findingId } from '../scripts/agent-brief.mjs';
import { coverage } from '../scripts/component-review.mjs';

const hash = char=>char.repeat(64);
const check = (status,scheme='light')=>({ruleId:'STYLE-A11Y-009',check:'target',scheme,
  target:'#private',status,viewport:{width:390,height:900},observed:{width:status==='pass'?42:24,height:48,minimum:40}});
function report(status) {
  return {schemaVersion:1,specSha256:hash('a'),artifactSha256:hash(status==='pass'?'b':'c'),
    projectConfigurationSha256:hash('d'),checks:[check(status)],status};
}
const receipt=(status,commit)=>createGitEvidence({commit:commit.repeat(40),tree:'a'.repeat(40),projectPath:'sample/project.json'},report(status));

test('DTCG group types, aliases, losses and unsupported values remain explicit',()=>{
  const source={space:{$type:'dimension',base:{$value:{value:2,unit:'rem'}},large:{$value:'{space.base}'}},
    link:{$value:'{missing.path}'},a:{$value:'{b}'},b:{$value:'{a}'},
    color:{$type:'color',$value:{colorSpace:'srgb',components:[1,0,0]}},
    gray:{$type:'color',$value:{colorSpace:'srgb',components:[0.5,0.5,0.5]}}};
  const result=importDtcg(source,'2025.10');
  const item=p=>result.entries.find(x=>x.path===p);
  assert.equal(item('space.large').value,'2rem');
  assert.equal(item('color').value,'#FF0000');
  assert.equal(item('gray').status,'lossy');
  assert.equal(item('link').reason,'Missing reference');
  assert.equal(item('b').reason,'Alias cycle');
  assert.equal(result.canonicalWrite,false);
  assert.throws(()=>importDtcg(source,'latest'));
  assert.throws(()=>importDtcg({constructor:{}},'2025.10'));
});
test('impact replays the same geometry and holds missing evidence',async()=>{
  const {files}=JSON.parse(await readFile('releases/0.10.3-style-spec.json','utf8'));
  const proposal={schemaVersion:1,files};
  const original=report('pass');
  assert.equal(previewTargetRule(original,proposal).exitCode,0);
  files['components/button.json'].accessibility.minimumTarget='44px';
  assert.equal(previewTargetRule(original,proposal).rows[0].change,'regressed');
  assert.equal(previewTargetRule(report('not_checked'),proposal).exitCode,2);
  assert.equal(original.checks[0].observed.minimum,40);
  assert.notEqual(findingId(check('pass')),findingId(check('pass','dark')));
  assert.equal(coverage([]).status,'not_checked');
});
test('team policies preserve outstanding findings and block coverage gaps without exporting private details',()=>{
  const base=receipt('fail','a'),current=receipt('fail','b'),good=receipt('pass','c');
  const policy={version:1,mode:'strict',constitutionSha256:hash('a'),baselineSha256:base.evidenceSha256,exceptions:[]};
  const assess=(head,p=policy)=>assessTeam(base,head,p,new Date('2026-12-28'));
  assert.equal(assess(current).exitCode,1);
  assert.equal(assess(good).counts.resolved,1);
  const relaxed={...policy,mode:'no-new-regressions'};
  assert.equal(assess(current,relaxed).exitCode,0);
  assert.equal(assess(receipt('not_checked','b'),relaxed).exitCode,2);
  assert.equal(assessTeam(good,current,{...relaxed,baselineSha256:good.evidenceSha256}).exitCode,1);
  const exception={finding:findingId(check('fail')),reason:'private migration',owner:'private lead',expires:'2027-01-01'};
  const accepted=assess(current,{...policy,exceptions:[exception]});
  assert.equal(accepted.exitCode,0);
  assert.equal(accepted.counts.existing,1);
  assert.equal(accepted.releaseAuthorized,false);
  assert.doesNotMatch(JSON.stringify(accepted),/private/);
  for(const override of [{owner:''},{reason:''},{expires:'2026-12-28'},{expires:'2027-02-30'}])
    assert.throws(()=>assess(current,{...policy,exceptions:[{...exception,...override}]}));
  assert.throws(()=>assess(current,{...policy,baselineSha256:hash('0')}));
  assert.throws(()=>assess({...current,evidenceSha256:hash('1')}));
});
