/* global document, getComputedStyle */
import {themeMatrixComplete} from './theme-tokens.mjs';
// Runs in the controlled browser. Never copy DOM text or arbitrary CSS.
export function visibleTargets(height){
  const tags='button,input,textarea,select,article,label,summary,h1,h2,h3,a,dialog';
  const list=[];
  for(const el of [...document.querySelectorAll('[id],[data-testid],'+tags)].slice(0,300)){
    const test=el.getAttribute('data-testid'),tag=el.localName;
    const plain=value=>value&&/^[a-zA-Z][\w-]{0,99}$/.test(value);
    const selector=[plain(el.id)&&'#'+el.id,plain(test)&&'[data-testid="'+test+'"]',tags.split(',').includes(tag)&&tag]
      .find(s=>s&&document.querySelectorAll(s).length===1);
    if(!selector||!el.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue;
    const {x,y,width,height:h}=el.getBoundingClientRect();
    if(x<0||y<0||width<1||h<1||x+width>document.documentElement.clientWidth||y+h>height)continue;
    if(!el.contains(document.elementFromPoint(x+width/2,y+h/2)))continue;
    const {fontSize,paddingTop}=getComputedStyle(el);
    list.push({selector,tag,x,y,width,height:h,fontSize,paddingTop});
    if(list.length>=60)break;
  }
  return list;
}
export const validTarget=value=>typeof value==='string'&&/^(?:#[A-Za-z][\w-]*|\[data-testid="[A-Za-z][\w-]{0,99}"\]|button|input|textarea|select|article|label|summary|h1|h2|h3|a|dialog)$/.test(value);
export function storyPicker(views,tokens){
  const choices=prefix=>Object.entries(tokens).filter(([name,value])=>name.startsWith(prefix)&&/^\d+(?:\.\d+)?px$/.test(value));
  const targets=[];
  if(views.length===2)for(const item of views[0]){
    const other=views[1].find(v=>v.selector===item.selector&&v.tag===item.tag);
    if(other&&validTarget(item.selector))targets.push({...item,mobile:other});
  }
  return {targets,fontSize:choices('typography.fontSize.'),paddingTop:choices('space.')};
}
export function reviewedMeasurement(picker,{approved,selector,fontSize,paddingTop}){
  if(approved!==true||!picker?.targets.some(item=>item.selector===selector)||
     !picker.fontSize.some(([name])=>name===fontSize)||!picker.paddingTop.some(([name])=>name===paddingTop))
    throw Error('Review the visible target and both design tokens first.');
  return {selector,target:selector,typography:{fontSize},spacing:{paddingTop}};
}
export function changedInputs(before,after){
  return [...new Set([...Object.keys(before),...Object.keys(after)])]
    .filter(path=>!path.startsWith('build/')&&before[path]!==after[path]).sort();
}
export const isStory=report=>report?.browserScope?.integration==='storybook-portable';
export const completeStory=report=>isStory(report)&&report.browserScope.fresh===true&&themeMatrixComplete(report)&&
  report.checks.every(c=>['pass','fail'].includes(c.status))&&[1280,390].every(width=>
    report.checks.some(c=>c.viewport?.width===width&&c.ruleId==='STORY-EXECUTION'&&c.status==='pass')&&
    report.checks.some(c=>c.viewport?.width===width&&c.ruleId!=='STORY-EXECUTION'));

export function storyComparison(before,after){
  const left=before.report,right=after.report;
  const key=c=>JSON.stringify([c.ruleId,c.check,c.target,c.selector,c.viewport?.width,c.scheme,c.expected]);
  const old=new Map(left.checks.map(c=>[key(c),c]));
  if(!completeStory(left)||!completeStory(right)||left.specSha256!==right.specSha256||
     left.projectConfigurationSha256!==right.projectConfigurationSha256||
     JSON.stringify(left.browserScope)!==JSON.stringify(right.browserScope)||
     old.size!==right.checks.length||right.checks.some(c=>!old.has(key(c))))
    return {compatible:false,reason:'Use two complete, fresh runs with identical story state, browser, targets and rules.'};
  const changes=[];
  for(const c of right.checks){
    const prior=old.get(key(c));
    if(prior.status!==c.status||JSON.stringify(prior.observed)!==JSON.stringify(c.observed))
      changes.push({kind:prior.status===c.status?'Changed':c.status==='pass'?'Repaired':'Regression',
        target:c.target,...(c.scheme?{scheme:c.scheme}:{}),width:c.viewport?.width,check:c.check,before:prior.observed,after:c.observed,expected:c.expected});
  }
  return {compatible:true,changes};
}
