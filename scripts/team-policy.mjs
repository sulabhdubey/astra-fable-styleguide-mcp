import { createHash } from 'node:crypto';
import { compareGitEvidence } from './ci-report.mjs';
import { findingId } from './agent-brief.mjs';

const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const hash=/^[0-9a-f]{64}$/;
const fields=(item,names)=>item&&typeof item==='object'&&!Array.isArray(item)&&Object.keys(item).every(k=>names.includes(k));
const text=value=>typeof value==='string'&&value.trim().length>0&&value.length<=300&&!/[\x00-\x1f]/.test(value);

export function assessTeam(base,head,policy,now=new Date()) {
  if(!fields(policy,['version','mode','constitutionSha256','baselineSha256','exceptions'])||policy.version!==1||
    !['strict','no-new-regressions'].includes(policy.mode)||!Array.isArray(policy.exceptions)||policy.exceptions.length>100)
    throw new Error('Invalid team policy');
  const result=compareGitEvidence(base,head);
  if(!result.compatible||!hash.test(policy.constitutionSha256)||policy.constitutionSha256!==result.constitutionSha256||
      !hash.test(policy.baselineSha256)||policy.baselineSha256!==base.evidenceSha256)
    throw new Error('Review and pin the matching baseline and constitution');
  const waivers=new Map();
  for(const ex of policy.exceptions){
    if(!fields(ex,['finding','owner','reason','expires'])||!hash.test(ex.finding)||waivers.has(ex.finding)||
      !text(ex.reason)||!text(ex.owner)||!/^\d{4}-\d\d-\d\d$/.test(ex.expires)||
      !Number.isFinite(Date.parse(ex.expires))||new Date(ex.expires).toISOString().slice(0,10)!==ex.expires||
      ex.expires<=now.toISOString().slice(0,10))throw new Error('Invalid, duplicate or expired exception');
    waivers.set(ex.finding,ex);
  }
  const before=base.result.report??base.result,after=head.result.report??head.result;
  if(before.checks.length!==after.checks.length||
    before.checks.some(c=>!after.checks.some(v=>findingId(v)===findingId(c)))||
    before.checks.some(c=>!['pass','fail'].includes(c.status)))
    throw new Error('Incomplete baseline or changed coverage');
  const existing=new Set(result.existingViolations.map(findingId));
  for(const id of waivers.keys())if(!existing.has(id))throw new Error('Only an existing measured violation can receive an exception');
  const decision=result.incomplete.length?2:result.newViolations.length||
    (policy.mode==='strict'&&result.existingViolations.some(c=>!waivers.has(findingId(c))))?1:0;
  const rows=[];
  for(const group of ['newViolations','existingViolations','resolved','incomplete']){
    for(const c of result[group]){
      const id=findingId(c);
      rows.push({id,group,exceptionUntil:waivers.get(id)?.expires??null});
    }
  }
  return {version:1,mode:policy.mode,policySha256:sha(policy),baselineSha256:base.evidenceSha256,
    headSha256:head.evidenceSha256,baseCommit:base.git.commit,headCommit:head.git.commit,
    constitutionSha256:result.constitutionSha256,assessedAt:now.toISOString(),
    counts:{new:result.newViolations.length,existing:existing.size,resolved:result.resolved.length,incomplete:result.incomplete.length,exceptions:waivers.size},
    rows,decision:['allowed','blocked','incomplete'][decision],exitCode:decision,releaseAuthorized:false};
}
