import {createHash} from 'node:crypto';
import {validateConstitution} from './constitution.mjs';
import {findingId} from './agent-brief.mjs';
import {compareReports} from './html-report.mjs';

export function previewTargetRule(report, proposed) {
  if(!compareReports(report,report).compatible || !/^[a-f0-9]{64}$/.test(report.projectConfigurationSha256))
    throw new Error('Expected a bound measurement report');
  const {contract,version}=validateConstitution(proposed);
  const minimum=contract.minimumTarget;
  const targets=report.checks.filter(c=>c.ruleId==='STYLE-A11Y-009'&&c.check==='target');
  if(!targets.length)throw new Error('No target size measurements in this report');
  const rows=targets.map(check=>{
    const {width,height,minimum:previous}=check.observed??{};
    const known=['pass','fail'].includes(check.status)&&[width,height,previous].every(v=>Number.isFinite(v)&&v>0);
    if(known && (Math.min(width,height)>=previous)!==(check.status==='pass'))throw new Error('Recorded size verdict contradicts its measurements');
    const outcome=known?(Math.min(width,height)>=minimum?'pass':'fail'):'unverified';
    const change=!known?'unverified':outcome===check.status?'unchanged':outcome==='fail'?'regressed':'resolved';
    return {id:findingId(check),target:check.target,viewport:check.viewport?.width,scheme:check.scheme,
      width,height,previous,minimum,outcome,change};
  });
  return {scope:'button-minimum-only',artifactSha256:report.artifactSha256,
    configurationSha256:report.projectConfigurationSha256,fromSpecSha256:report.specSha256,proposedVersion:version,
    proposedDocumentSha256:createHash('sha256').update(JSON.stringify(proposed)).digest('hex'),
    rows,exitCode:rows.some(r=>r.change==='unverified')?2:rows.some(r=>r.change==='regressed')?1:0,
    limitations:['Replays recorded geometry only. Other proposed rules and effects on layout require a fresh browser run.'],releaseAuthorized:false};
}
