import test from 'node:test';
import assert from 'node:assert/strict';
import {storyPicker,reviewedMeasurement,storyComparison,changedInputs} from '../scripts/story-review.mjs';
import {reviewInputs} from '../scripts/story-adoption.mjs';
import {createGitEvidence,compareGitEvidence,renderPrSummary} from '../scripts/ci-report.mjs';

const candidate={selector:'button',tag:'BUTTON',fontSize:'14px',paddingTop:'5px',x:5,y:10,width:100,height:50};
const tokens={'typography.fontSize.200':'14px','space.1':'4px','color.accent':'red'};
const rules={selector:'button',fontSize:'typography.fontSize.200',paddingTop:'space.1'};
test('only stable targets and approved canonical values qualify',()=>{
  const picker=storyPicker([[candidate],[candidate]],tokens);
  assert.equal(picker.targets.length,1);
  assert.equal(storyPicker([[candidate],[]],tokens).targets.length,0);
  assert.equal(storyPicker([[candidate],[{...candidate,tag:'INPUT'}]],tokens).targets.length,0);
  assert.throws(()=>reviewedMeasurement(picker,rules));
  assert.throws(()=>reviewedMeasurement(picker,{...rules,approved:true,selector:'body'}));
  assert.throws(()=>reviewedMeasurement(picker,{...rules,approved:true,fontSize:'color.accent'}));
  assert.equal(reviewedMeasurement(picker,{...rules,approved:true}).spacing.paddingTop,'space.1');
});
test('copy diagnoses missing context without evaluating modules',()=>{
  const hints=reviewInputs([['demo.stories.tsx',"import '@/ui'; import './theme.css'; export const decorators = [ThemeProvider];"]],'auto').join(' ');
  for(const term of ['provider','aliases','style','relative import','dependencies'])assert.match(hints,new RegExp(term,'i'));
});
const sha='a'.repeat(64);
function run(status='pass',fresh=true){
  const report={artifactSha256:sha,specSha256:sha,projectConfigurationSha256:sha,status,
    browserScope:{integration:'storybook-portable',fresh,states:[{width:1280},{width:390}],selection:{storyId:'demo'}},
    checks:[1280,390].flatMap(width=>[
      {ruleId:'STORY-EXECUTION',check:'story.execution',target:'demo',status:'pass',viewport:{width},expected:'completed'},
      {ruleId:'SIZE',check:'size',target:'button',status,viewport:{width},expected:'14px',observed:status==='pass'?'14px':'13px',fix:'Use <button> @someone'}])};
  return {report,previews:[]};
}
test('paired review distinguishes repairs, regressions and unknowns',()=>{
  assert.equal(storyComparison(run('fail'),run()).changes[0].kind,'Repaired');
  assert.equal(storyComparison(run(),run('fail')).changes[0].kind,'Regression');
  assert.equal(storyComparison(run('fail'),run('pass',false)).compatible,false);
  const other=run();other.report.browserScope.states[0].args={different:true};
  assert.equal(storyComparison(run('fail'),other).compatible,false);
  assert.deepEqual(changedInputs({'source/src/a':'old','build/dist/old':'1'},{'source/src/a':'new'}),['source/src/a']);
});
test('PR evidence refuses incomplete comparisons and removes private previews',()=>{
  const git={commit:'b'.repeat(40),tree:'c'.repeat(40),projectPath:'project.json'};
  const receipt=input=>createGitEvidence(git,input);
  const fail=receipt({...run('fail'),previews:[{png:'private'}],picker:{secret:1}});
  assert.doesNotMatch(JSON.stringify(fail),/private|secret/);
  assert.equal(compareGitEvidence(fail,receipt(run('pass',false))).exitCode,2);
  const text=renderPrSummary(compareGitEvidence(receipt(run()),fail));
  assert.match(text,/1280px/);assert.match(text,/13px/);assert.match(text,/14px/);
  assert.doesNotMatch(text,/<button>|@someone/);
});
