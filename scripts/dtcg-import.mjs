import {compareReports} from './html-report.mjs';
// Explicit 2025.10 subset. Local import produces review suggestions only.
import {createHash} from 'node:crypto';

const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const clean=name=>/^[a-zA-Z0-9_-]{1,80}$/.test(name)&&!['prototype','constructor','__proto__'].includes(name);
const unsupported=reason=>({status:'unsupported',reason});
function normalize(type,x) {
  if(type==='dimension'&&object(x)&&Number.isFinite(x.value)&&['px','rem'].includes(x.unit))
    return {status:'supported',value:String(x.value)+x.unit};
  if(type==='color'&&object(x)&&x.colorSpace==='srgb'&&(x.alpha===undefined||x.alpha===1)&&
      Array.isArray(x.components)&&x.components.length===3&&x.components.every(n=>Number.isFinite(n)&&n>=0&&n<=1)){
    const channels=x.components.map(n=>n*255);
    const value='#'+channels.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('').toUpperCase();
    if(x.hex!==undefined && (typeof x.hex!=='string'||x.hex.toUpperCase()!==value))return unsupported('Conflicting hex fallback');
    return channels.some(n=>Math.abs(n-Math.round(n))>1e-8)?{status:'lossy',value,reason:'Rounded sRGB to eight bits per channel'}:{status:'supported',value};
  }
  return unsupported('Expected px or rem dimension or opaque sRGB color');
}

export function importDtcg(document,version) {
  if(version!=='2025.10'||!object(document)||Object.hasOwn(document,'$value'))throw new Error('Expected DTCG 2025.10 group');
  const tokens=new Map(),resolved=new Map(),active=new Set();
  function walk(node,path=[],inherited) {
    if(!object(node)||path.length>24||tokens.size>=2000)throw new Error('Invalid or oversized token tree');
    const type=node.$type??inherited;
    if(Object.hasOwn(node,'$extends')||Object.hasOwn(node,'$ref'))throw new Error('Unsupported group inheritance or JSON pointer');
    if(Object.hasOwn(node,'$value')){
      if(Object.keys(node).some(k=>!k.startsWith('$')||k==='$root'))throw new Error('Mixed token and group');
      tokens.set(path.join('.'),{type,value:node.$value});
      return;
    }
    for(const [name,child] of Object.entries(node)) {
      if(['$description','$type','$extensions','$deprecated','$schema'].includes(name))continue;
      if(name!=='$root'&&!clean(name))throw new Error('Unsupported token path');
      walk(child,[...path,name],type);
    }
  }
  walk(document);
  if(!tokens.size)throw new Error('No tokens found');
  function resolve(path) {
    if(resolved.has(path))return resolved.get(path);
    if(active.has(path))return unsupported('Alias cycle');
    if(!tokens.has(path))return unsupported('Missing reference');
    if(active.size>64)return unsupported('Alias chain exceeds limit');
    active.add(path);
    const {type,value}=tokens.get(path);
    const alias=typeof value==='string'&&/^\{([^{}]+)\}$/.exec(value)?.[1];
    let result;
    if(alias){
      const other=resolve(alias);
      result=type&&other.type&&type!==other.type?unsupported('Alias type mismatch'):{...other,alias};
    }else result={...normalize(type,value),type};
    active.delete(path);
    resolved.set(path,result);
    return result;
  }
  const entries=[...tokens.keys()].sort().map(path=>({path,...resolve(path)}));
  return {format:'DTCG',version,documentSha256:createHash('sha256').update(JSON.stringify(document)).digest('hex'),
    action:'review-only',canonicalWrite:false,entries,
    counts:Object.fromEntries(['supported','lossy','unsupported'].map(status=>[status,entries.filter(e=>e.status===status).length]))};
}

// Compare only observations that name the same token and expose compatible units.
export function verifyImported(imported,report) {
  if(!compareReports(report,report).compatible) throw new Error('A bound rendered report is required');
  const evidence=[];
  for(const item of imported.entries){
    const observations=report.checks.filter(c=>c.expectedToken===item.path);
    if(!observations.length) evidence.push({path:item.path,status:'unverified'});
    for(const c of observations) {
      let status='unverified';
      if(!['pass','fail'].includes(c.status))status='incomplete';
      else if(item.status==='supported' && item.type==='dimension' &&
        ['spacing.paddingTop','typography.fontSize'].includes(c.check) &&
        /^-?[0-9.]+px$/.test(item.value) && /^-?[0-9.]+px$/.test(c.observed))
        status=Math.abs(parseFloat(item.value)-parseFloat(c.observed))<0.01?'match':'mismatch';
      evidence.push({path:item.path,check:c.check,width:c.viewport?.width,status});
    }
  }
  return {documentSha256:imported.documentSha256,artifactSha256:report.artifactSha256,specSha256:report.specSha256,
    projectConfigurationSha256:report.projectConfigurationSha256,evidence,
    exitCode:evidence.some(e=>['unverified','incomplete'].includes(e.status))?2:evidence.some(e=>e.status==='mismatch')?1:0};
}
