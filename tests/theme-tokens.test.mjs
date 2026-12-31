import assert from 'node:assert/strict';
import test from 'node:test';
import {bundledConstitution} from '../scripts/running-app.mjs';
import {themeRules,themeChecks,themeMatrixComplete} from '../scripts/theme-tokens.mjs';
import {storyComparison} from '../scripts/story-review.mjs';
import {createReviewPacket} from '../scripts/review-packet.mjs';
import {createAgentBrief,findingId} from '../scripts/agent-brief.mjs';
import {renderPrSummary,createGitEvidence,compareGitEvidence} from '../scripts/ci-report.mjs';

const {rawTokens}=await bundledConstitution();
const pair={light:{color:'semantic.text.primary',backgroundColor:'semantic.surface.primary'},
  dark:{color:'semantic.text.inverse',backgroundColor:'semantic.surface.inverse'}};
const rules=themeRules('#badge',pair,rawTokens);
const hash='a'.repeat(64);
function run(broken=false){
  const checks=[];
  for(const scheme of ['light','dark'])for(const width of [1280,390]){
    checks.push({ruleId:'STORY-EXECUTION',check:'story.execution',target:'button',scheme,viewport:{width},status:'pass',expected:'completed'});
    const dark=scheme==='dark',wrong=broken&&dark&&width===390;
    const values={color:dark&&!wrong?'rgb(255, 255, 255)':'rgb(15, 23, 42)',backgroundColor:dark?'rgb(15, 23, 42)':'rgb(255, 255, 255)'};
    checks.push(...themeChecks(rules,scheme,width,[{selector:'#badge',values}]));
  }
  return {report:{schemaVersion:1,checks,status:broken?'fail':'pass',specSha256:hash,projectConfigurationSha256:hash,artifactSha256:hash,
    browserScope:{integration:'storybook-portable',selection:{storyId:'button',rules:['theme']},fresh:true,themeRules:rules,states:[]}}};
}
test('binding preserves aliases and refuses partial or invalid scheme definitions',()=>{
  assert.deepEqual(rules[0].aliasChain,['semantic.text.primary','color.slate.900']);
  for(const invalid of [{light:pair.light},{...pair,dark:{color:'semantic.text.inverse'}},{...pair,highContrast:{}},
    {...pair,dark:{...pair.dark,color:'color.missing'}},{...pair,light:{...pair.light,color:'space.4'}}])
    assert.throws(()=>themeRules('#badge',invalid,rawTokens));
  const cycle=JSON.parse(JSON.stringify(rawTokens));cycle.color.white.$value='{semantic.text.inverse}';
  assert.throws(()=>themeRules('#badge',pair,cycle),/cycle/i);
});
test('missing observations and unsupported colors cannot pass',()=>{
  for(const rows of [[],[{selector:'#badge',values:{color:'rgba(255, 255, 255, 0.1)'}}]])
    assert.ok(themeChecks(rules,'light',390,rows).every(c=>c.status==='not_checked'));
});
test('one dark mobile regression is identifiable in both directions and never cancels a light result',()=>{
  const clean=run(),broken=run(true);
  assert.equal(themeMatrixComplete(clean.report),true);
  assert.equal(clean.report.checks.filter(c=>c.status!=='pass').length,0);
  const fail=broken.report.checks.filter(c=>c.status==='fail');
  assert.equal(fail.length,1);assert.equal(fail[0].scheme,'dark');
  assert.equal(storyComparison(clean,broken).changes[0].scheme,'dark');
  assert.equal(storyComparison(broken,clean).changes[0].kind,'Repaired');
  const git={commit:'a'.repeat(40),tree:'b'.repeat(40),projectPath:'project.json'};
  const diff=compareGitEvidence(createGitEvidence(git,clean),createGitEvidence(git,broken));
  assert.equal(diff.newViolations.length,1);assert.match(renderPrSummary(diff),/dark 390px/);
  const brief=createAgentBrief({report:broken.report,targetPaths:{'#badge':'src/Button.jsx'},selectedIds:[findingId(fail[0])],project:'.'});
  assert.match(JSON.stringify(brief),/semantic.text.inverse/);
  const packet=JSON.stringify(createReviewPacket(broken.report));
  assert.match(packet,/dark/);assert.doesNotMatch(packet,/#badge|semantic.text.inverse|color.white/);
  clean.report.checks.pop();
  assert.equal(themeMatrixComplete(clean.report),false);
  assert.equal(storyComparison(clean,clean).compatible,false);
});

test('a project pin supplies the actual chain and a modified pin cannot be reused',async t=>{
  const {mkdtemp,cp,readFile,writeFile,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {pinConstitution,loadPinnedConstitution}=await import('../scripts/constitution.mjs');
  const dir=await mkdtemp(join(tmpdir(),'theme-pin-'));
  t.after(()=>rm(dir,{force:true,recursive:true}));
  await cp('spec',join(dir,'spec'),{recursive:true});
  const semantic=join(dir,'spec/tokens/semantic.json');
  const tree=JSON.parse(await readFile(semantic,'utf8'));
  tree.semantic.text.inverse.$value='{semantic.surface.primary}';
  await writeFile(semantic,JSON.stringify(tree));
  const path='rules.json',file=join(dir,path);
  const {sha256}=await pinConstitution(dir,file);
  const pinned=await loadPinnedConstitution(dir,{path,sha256});
  const rule=themeRules('#badge',pair,pinned.rawTokens).find(r=>r.scheme==='dark'&&r.property==='color');
  assert.deepEqual(rule.aliasChain,['semantic.text.inverse','semantic.surface.primary','color.white']);
  await writeFile(file,'{}');
  await assert.rejects(loadPinnedConstitution(dir,{path,sha256}),/pin changed/);
});
