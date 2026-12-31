/* global document, getComputedStyle, matchMedia, innerWidth */
const schemes=['light','dark'];
const properties={color:'color',backgroundColor:'color',fontSize:'dimension',paddingTop:'dimension'};
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const validPath=value=>typeof value==='string'&&value.length<=180&&/^[\w-]+(?:\.[\w-]+)*$/.test(value)&&
  value.split('.').every(name=>!['__proto__','constructor','prototype'].includes(name));

function resolveThemeToken(tree,path,type){
  const aliasChain=[];
  while(true){
    if(!validPath(path)||aliasChain.length>=32)throw Error('Invalid or excessively long theme token path');
    if(aliasChain.includes(path))throw Error('Theme token alias cycle');
    aliasChain.push(path);
    let leaf=tree;
    for(const segment of path.split('.')){
      if(!record(leaf)||!Object.hasOwn(leaf,segment))throw Error('Missing theme token reference');
      leaf=leaf[segment];
    }
    if(!record(leaf)||leaf.$type!==type||typeof leaf.$value!=='string')throw Error('Theme token type mismatch');
    const alias=/^\{([^{}]+)\}$/.exec(leaf.$value);
    if(alias){path=alias[1];continue;}
    const color=type==='color';
    if(!(color?/^#[0-9a-f]{6}$/i:/^\d+(?:\.\d+)?px$/).test(leaf.$value))throw Error('Use opaque six-digit hex or px theme tokens');
    return {aliasChain,expectedToken:aliasChain[0],expected:color?leaf.$value.toUpperCase():leaf.$value};
  }
}
export function themeRules(selector,theme,tree){
  if(!record(theme)||Object.keys(theme).length!==2||!schemes.every(s=>record(theme[s])))throw Error('Declare both light and dark theme rules');
  const keys=Object.keys(theme.light);
  if(!keys.length||keys.length!==Object.keys(theme.dark).length||keys.some(k=>!Object.hasOwn(properties,k)||!Object.hasOwn(theme.dark,k)))
    throw Error('Use matching color, backgroundColor, fontSize or paddingTop properties in both schemes');
  return schemes.flatMap(scheme=>keys.map(property=>({selector,scheme,property,
    ...resolveThemeToken(tree,theme[scheme][property],properties[property])})));
}

// Executed in the preview. Capture only requested computed properties.
export function measureTheme({rules,scheme,width}){
  if(innerWidth!==width||!matchMedia('(prefers-color-scheme: '+scheme+')').matches)return [];
  return [...new Set(rules.map(rule=>rule.selector))].map(selector=>{
    const nodes=document.querySelectorAll(selector);
    const el=nodes[0];
    if(nodes.length!==1||!el.checkVisibility({opacityProperty:true,visibilityProperty:true}))return {selector};
    const box=el.getBoundingClientRect();
    if(!box.width||!box.height)return {selector};
    const style=getComputedStyle(el),values={};
    for(let parent=el;parent;parent=parent.parentElement){
      const css=getComputedStyle(parent);
      if(css.opacity!=='1'||css.filter!=='none'||css.mixBlendMode!=='normal')return {selector};
    }
    for(const {property} of rules.filter(rule=>rule.selector===selector)){
      if(property==='backgroundColor'&&style.backgroundImage!=='none')continue;
      values[property]=style[property];
    }
    return {selector,values};
  });
}
function normalize(property,value){
  if(typeof value!=='string')return null;
  if(properties[property]==='dimension')return /^\d+(?:\.\d+)?px$/.test(value)?value:null;
  const rgb=/^rgb\((\d{1,3}), (\d{1,3}), (\d{1,3})\)$/.exec(value);
  if(!rgb||rgb.slice(1).some(channel=>Number(channel)>255))return null;
  return '#'+rgb.slice(1).map(channel=>Number(channel).toString(16).padStart(2,'0')).join('').toUpperCase();
}
export function themeChecks(rules,scheme,width,rows){
  return rules.filter(r=>r.scheme===scheme).map(({selector,property,aliasChain,expectedToken,expected})=>{
    const matches=rows.filter(r=>r.selector===selector);
    const observed=matches.length===1?normalize(property,matches[0].values?.[property]):null;
    const same=properties[property]==='dimension'?parseFloat(observed)===parseFloat(expected):observed===expected;
    const status=observed===null?'not_checked':same?'pass':'fail';
    return {ruleId:'STORY-THEME',check:'theme.'+property,selector,target:selector,scheme,viewport:{width,height:900},
      expectedToken,aliasChain,expected,observed,status,
      fix:status==='not_checked'?'Verify scheme, unique visible element and supported computed values.':
        'Review '+property+' against '+aliasChain.join(' → ')+' ('+expected+') in '+scheme+' mode. Recheck both schemes after editing.',
      limitation:'Expected token path comes from the selected rule. Matching computed values do not establish CSS variable usage.'};
  });
}
export function themeMatrixComplete(report){
  const rules=report.browserScope?.themeRules;
  const checks=report.checks.filter(c=>c.ruleId==='STORY-THEME');
  if(!rules)return !checks.length&&!report.browserScope?.selection?.rules?.includes('theme');
  if(!Array.isArray(rules)||!rules.length||rules.length>160||checks.length!==rules.length*2)return false;
  const ids=new Set(rules.map(r=>JSON.stringify([r.selector,r.property,r.scheme])));
  if(ids.size!==rules.length)return false;
  return [390,1280].every(width=>schemes.every(scheme=>
    report.checks.filter(c=>c.ruleId==='STORY-EXECUTION'&&c.scheme===scheme&&c.viewport?.width===width&&c.status==='pass').length===1
  )&&rules.every(r=>schemes.includes(r.scheme)&&schemes.every(s=>ids.has(JSON.stringify([r.selector,r.property,s])))&&
    checks.some(c=>c.scheme===r.scheme&&c.target===r.selector&&c.check==='theme.'+r.property&&c.viewport?.width===width&&
      c.expectedToken===r.expectedToken&&c.expected===r.expected&&JSON.stringify(c.aliasChain)===JSON.stringify(r.aliasChain)&&
      (c.status==='pass'||c.status==='fail'))));
}
