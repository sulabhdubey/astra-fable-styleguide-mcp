/* global document, window */
import {checkStyleCompliance} from '../dist/packages/compliance/src/index.js';
import {evaluateObservations} from '../packages/browser-verification/src/index.mjs';
import {collectUiObservations} from './browser-journey.mjs';

export function sourceVerdict(css, rawTokens) {
  const result = checkStyleCompliance(css, rawTokens);
  return {
    check: 'css-tokens', target: 'page', ruleId: 'STYLE-CSS-SCAN',
    status: result.status, observed: {count:result.violations.length, truncated:result.truncated,
      locations:result.violations.map(({ruleId,line,column})=>({ruleId,line,column}))},
    fix: 'Inspect the selected source stylesheet and recheck the rendered buttons.'
  };
}

export function coverage(checks) {
  const unverified = checks.filter(c=>!['pass','fail'].includes(c.status)).length;
  const failed = checks.filter(c=>c.status==='fail').length;
  return {
    required: checks.length, measured: checks.length-unverified, failed, unverified,
    status: failed ? 'fail' : !checks.length || unverified ? 'not_checked' : 'pass'
  };
}

export async function measureButtons(page, tab, project, width, scheme) {
  const {buttons} = project.config.journey;
  const observed = await collectUiObservations(tab,{mode:'buttons',buttons});
  for (const item of observed.buttons) {
    const el=page.locator(item.selector);
    if (await el.count()!==1 || !await el.evaluate(e=>e.matches('button:not(:disabled)'))) {
      item.visible=false;
      item.focused=false;
      item.focusVisible=false;
    }
  }
  const result = evaluateObservations(project.contract,observed);
  const viewport={width,height:900};
  const checks=result.checks.filter(c=>buttons.includes(c.target)).map(c=>({...c,viewport,scheme}));
  if(checks.length!==buttons.length*3) throw new Error('Incomplete component evidence');
  const frame=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,dark:window.matchMedia('(prefers-color-scheme: dark)').matches}));
  if (frame.width!==width || frame.dark!==(scheme==='dark')) throw new Error('Viewport or color scheme was not applied');
  checks.push({target:'page',check:'overflow',ruleId:'STYLE-LAYOUT-OVERFLOW',viewport,scheme,status:frame.scroll>frame.width?'fail':'pass',observed:{width:frame.width,scrollWidth:frame.scroll},fix:'Keep content inside the viewport.'});
  return {checks,observations:observed,scheme,viewport};
}
