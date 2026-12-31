import {createServer} from 'node:http';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {readFile,writeFile,readdir,realpath,stat,lstat,rename} from 'node:fs/promises';
import {resolve,relative,isAbsolute,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runCheck,formatReport} from './standalone-check.mjs';
import {loadProject,previewRepair,applyRepair,undoRepair} from './project-workflow.mjs';
import {previewRunningRepair,applyRunningRepair,undoRunningRepair} from './running-repair.mjs';
import {initProject} from './project-init.mjs';
import {previewRunningSetup,saveRunningSetup} from './running-setup.mjs';
import {importCssSuggestions,createConstitutionCandidate,exportConstitutionCandidate,getConstitutionAuthoringCatalog} from './constitution-authoring.mjs';
import {createAgentBrief,renderAgentBrief,findingId} from './agent-brief.mjs';
import {assertCurrentReport} from './evidence-current.mjs';
import {createReviewPacket,renderReviewPacket} from './review-packet.mjs';
import {changedInputs,reviewedMeasurement,storyComparison,isStory,completeStory} from './story-review.mjs';
import {openStudioHistory} from './studio-history.mjs';
import {loadStorybookProject,validateStorySelection} from './storybook-check.mjs';
import {pinConstitution} from './constitution.mjs';
import {previewConstitutionAdoption,applyConstitutionAdoption,recoverConstitutionAdoption,constitutionAdoptionStatus} from './constitution-adoption.mjs';

const assets=fileURLToPath(new URL('../packages/cli/studio/',import.meta.url));
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const inside=(root,path)=>{const rel=relative(root,path);return !isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('../')&&!rel.startsWith('..\\');};
const assetTypes={'/':'text/html; charset=utf-8','/app.mjs':'text/javascript; charset=utf-8','/coverage.mjs':'text/javascript; charset=utf-8','/style.css':'text/css; charset=utf-8'};

/** All actions are explicitly requested locally; no workspace code or shell commands run here. */
export async function startStudio({workspace,evidenceDirectory,port=0,check=runCheck}) {
  const root=await realpath(resolve(workspace)),evidence=await realpath(resolve(evidenceDirectory));
  if(!(await stat(root)).isDirectory()||!(await stat(evidence)).isDirectory()||inside(root,evidence))throw new Error('Evidence directory must exist outside the selected workspace');
  const token=randomBytes(32).toString('hex');const sessions=new Map();let busy=false,origin;
  const history=await openStudioHistory({workspace:root,evidenceDirectory:evidence});
  async function pathWithin(value,{newPath=false}={}) {
    if(typeof value!=='string'||value.length>500||isAbsolute(value)||value.split(/[\\/]/).includes('..'))throw new Error('Use a relative path inside the selected workspace');
    const path=resolve(root,value);
    if(!inside(root,path))throw new Error('Path escapes the workspace');
    const actual=await realpath(newPath?dirname(path):path);
    if(!inside(root,actual)||actual.toLowerCase()!==(newPath?dirname(path):path).toLowerCase())throw new Error('Symlinks are unsupported');
    return path;
  }
  async function discover() {
    const projects=[];let visited=0;
    async function walk(path,depth=0) {
      if(depth>3||visited++>120||projects.length>=40)return;
      const entries=await readdir(path,{withFileTypes:true});
      if(entries.some(e=>e.isFile()&&e.name==='project.json'))projects.push({path:relative(root,path).replaceAll('\\','/')||'.',configured:true});
      else if(entries.some(e=>e.isFile()&&e.name==='index.html'))projects.push({path:relative(root,path).replaceAll('\\','/')||'.',configured:false});
      for(const entry of entries)if(entry.isDirectory()&&!entry.isSymbolicLink()&&!entry.name.startsWith('.')&&!['node_modules','dist','generated'].includes(entry.name))await walk(resolve(path,entry.name),depth+1);
    }
    await walk(root);return {projects};
  }
  async function act(body) {
    if(!body||typeof body!=='object'||Array.isArray(body))throw new Error('Invalid request');
    if(body.action==='projects')return discover();
    if(body.action==='import')return importCssSuggestions(body.css);
    if(body.action==='catalog') {
      const catalog=await getConstitutionAuthoringCatalog(await pathWithin(body.source));
      return {...catalog,items:[...catalog.tokenPaths,{...catalog.buttonMinimumTarget,type:'dimension'}]};
    }
    if(body.action==='candidate') {
      const source=await pathWithin(body.source);const candidate=await createConstitutionCandidate(source,{changes:body.changes,exceptions:body.exceptions});
      sessions.set('constitution',{source,candidate});return {candidateSha256:candidate.candidateSha256,beforeAfterDiff:candidate.beforeAfterDiff,exceptions:candidate.exceptions};
    }
    if(body.action==='export') {
      const state=sessions.get('constitution');if(!state)throw new Error('Review a candidate first');
      const destination=await pathWithin(body.destination,{newPath:true});
      const result=await exportConstitutionCandidate(state.source,state.candidate,body.candidateSha256,destination);sessions.delete('constitution');return result;
    }
    const projectDirectory=await pathWithin(body.project);const config=resolve(projectDirectory,'project.json');
    const projectLabel=relative(root,projectDirectory).replaceAll('\\','/')||'.';
    if(body.action==='adopt-recover') {
      sessions.delete(projectDirectory);return recoverConstitutionAdoption(config,{evidenceDirectory:evidence});
    }
    if(body.action==='history')return history.list({project:projectLabel});
    if(body.action==='history-read') {
      sessions.set(projectDirectory,{receipt:sessions.get(projectDirectory)?.receipt});
      return history.read({project:projectLabel,id:body.id});
    }
    if(body.action==='history-compare')return history.compare({project:projectLabel,baseId:body.baseId,headId:body.headId});
    if(body.action==='history-candidates') {
      sessions.set(projectDirectory,{receipt:sessions.get(projectDirectory)?.receipt});
      return history.compareCandidates({project:projectLabel,baseId:body.baseId,candidateAId:body.candidateAId,candidateBId:body.candidateBId});
    }
    const adoptionStatus=await constitutionAdoptionStatus(config,{evidenceDirectory:evidence});
    if(body.action==='adoption-status')return adoptionStatus;
    if(adoptionStatus.pending)throw new Error('Pending constitution adoption requires recovery before continuing');
    if(body.action==='snapshot') {
      const source=await pathWithin(body.source);
      await pathWithin(relative(root,resolve(source,'spec')));
      if(typeof body.snapshotPath!=='string'||!(/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\.json$/).test(body.snapshotPath))throw new Error('Use a relative JSON snapshot path inside the project');
      const destination=await pathWithin(relative(root,resolve(projectDirectory,body.snapshotPath)),{newPath:true});
      return pinConstitution(source,destination);
    }
    if(body.action==='setup-preview') {
      sessions.delete(projectDirectory);
      const preview=await previewRunningSetup(projectDirectory,body.options);
      sessions.set(projectDirectory,{setup:{options:body.options,previewSha256:preview.previewSha256}});return preview;
    }
    if(body.action==='setup-save') {
      const setup=sessions.get(projectDirectory)?.setup;
      if(!setup||body.previewSha256!==setup.previewSha256)throw new Error('Review the exact setup before saving');
      const result=await saveRunningSetup(projectDirectory,setup.options,setup.previewSha256);sessions.delete(projectDirectory);return result;
    }
    if(body.action==='init') {const result=await initProject(projectDirectory,body.options);sessions.delete(projectDirectory);return result;}
    // A new attempt supersedes prior check/preview evidence even when it fails.
    const prior=sessions.get(projectDirectory);
    if(body.action==='check')sessions.set(projectDirectory,{receipt:sessions.get(projectDirectory)?.receipt});
    await pathWithin(relative(root,config));
    if(body.action==='config') {const raw=await readFile(config,'utf8');if(raw.length>32_000)throw new Error('Configuration too large');return JSON.parse(raw);}
    if(body.action==='story-options') {
      const loaded=await loadStorybookProject(config);
      const saved=await history.list({project:projectLabel});let selection=null;
      const latest=saved.entries.find(entry=>entry.available);
      if(latest){const previous=await history.read({project:projectLabel,id:latest.id});const scope=previous.checked.result.report.browserScope;if(scope?.configurationSha256===loaded.configHash)selection=validateStorySelection(loaded.config,scope.selection);}
      return {stories:loaded.config.stories.map(story=>({id:story.id,name:story.name,rules:['typography','spacing','contrast','theme'].filter(group=>story.measurements.some(item=>item[group]))})),selection};
    }
    const state=sessions.get(projectDirectory)??{};
    if(body.action==='story-save'){
      if(!state.picker||state.binding!==body.binding)throw Error('Run the preview again before choosing rules.');
      const {project:loaded}=await assertCurrentReport(config,state.result.report);
      const storyId=state.result.report.browserScope.selection.storyId;
      const story=loaded.config.stories.find(item=>item.id===storyId);
      story.measurements=[reviewedMeasurement(state.picker,body.choice)];
      delete story.ruleReviewRequired;
      const original=await readFile(config);
      const info=await lstat(config);
      const updated=JSON.stringify(loaded.config,null,2)+'\n';
      if(!info.isFile()||info.nlink!==1||updated.length>32000||createHash('sha256').update(original).digest('hex')!==loaded.configHash)
        throw Error('Configuration changed or unsafe. Recheck first.');
      const id=randomBytes(12).toString('hex');
      const staged=config+'.'+id+'.tmp';
      await writeFile(resolve(evidence,'prior-'+id+'.json'),original,{flag:'wx',mode:0o600});
      await writeFile(staged,updated,{flag:'wx',mode:0o600});
      if(!(await readFile(config)).equals(original))throw Error('Configuration changed. Recheck before saving.');
      await rename(staged,config);
      sessions.delete(projectDirectory);
      return {storyId};
    }
    if(body.action==='story-changes'){
      if(!state.handoff||body.brief!==state.handoff.brief)throw Error('Prepare the selected findings first.');
      const loaded=await loadStorybookProject(config);
      const report=state.result.report;
      if(loaded.configHash!==report.browserScope.configurationSha256||loaded.contract.specSha256!==report.specSha256)
        throw Error('Configuration or constitution changed. Start a new check.');
      const paths=changedInputs(state.handoff.files,loaded.identity.before.files);
      const review={brief:body.brief,artifact:loaded.identity.before.sha256,paths};
      state.reviewed=loaded.fresh&&paths.length?hash(review):null;
      return {paths,fresh:loaded.fresh,binding:state.reviewed};
    }
    if(body.action==='adopt-preview') {
      delete state.adoption;
      const options={snapshotPath:body.snapshotPath,evidenceDirectory:evidence};
      const preview=await previewConstitutionAdoption(config,options);
      state.adoption={options,previewSha256:preview.previewSha256};sessions.set(projectDirectory,state);return preview;
    }
    if(body.action==='adopt') {
      if(!state.adoption||body.previewSha256!==state.adoption.previewSha256)throw new Error('Review the exact constitution adoption first');
      const adoption=state.adoption;sessions.delete(projectDirectory);
      return applyConstitutionAdoption(config,adoption.options,adoption.previewSha256);
    }
    if(body.action==='brief') {
      if(!state.result?.report)throw new Error('Run checks in this session before preparing a brief');
      const current=await assertCurrentReport(config,state.result.report);
      const brief=createAgentBrief({report:state.result.report,targetPaths:state.targetPaths,selectedIds:body.selectedIds,project:projectLabel});
      if(completeStory(state.result.report)){
        state.handoff={files:current.project.identity.before.files,brief:brief.briefSha256};
        delete state.reviewed;
      }
      return {brief,text:renderAgentBrief(brief),reviewable:Boolean(state.handoff)};
    }
    if(['review-preview','review-download'].includes(body.action)) {
      if(!state.result?.report)throw new Error('Run checks in this session before preparing a review packet');
      await assertCurrentReport(config,state.result.report);
      const packet=createReviewPacket(state.result.report);
      if(body.action==='review-preview') {
        state.reviewSha256=packet.packetSha256;sessions.set(projectDirectory,state);return {packet};
      }
      if(!['html','json'].includes(body.format))throw new Error('Choose HTML or JSON');
      if(body.packetSha256!==state.reviewSha256||body.packetSha256!==packet.packetSha256)throw new Error('Prepare and review this exact packet before downloading');
      return {text:body.format==='html'?renderReviewPacket(packet):JSON.stringify(packet,null,2)+'\n',
        filename:`stylecon-review-${packet.packetSha256.slice(0,12)}.${body.format}`,type:body.format==='html'?'text/html':'application/json'};
    }
    const running=JSON.parse(await readFile(config,'utf8')).schemaVersion===2;
    if(body.action==='check') {
      const saved=await history.list({project:projectLabel});
      if(saved.entries.length>=saved.limit)throw new Error('History has reached 100 runs for this project. Keep this evidence and restart Studio with another private evidence directory.');
      const checked=await check(config,{selection:body.selection});
      if(body.reviewed!==undefined){
        if(!prior?.reviewed||body.reviewed!==prior.reviewed||body.approved!==true)throw Error('Review the changes first.');
        const {project:loaded}=await assertCurrentReport(config,checked.result.report);
        const review={brief:prior.handoff.brief,artifact:checked.result.report.artifactSha256,
          paths:changedInputs(prior.handoff.files,loaded.identity.before.files)};
        if(hash(review)!==prior.reviewed||!storyComparison(prior.result,checked.result).compatible)
          throw Error('The reviewed build changed or evidence is incomplete. Start a new check.');
      }
      const id=randomBytes(10).toString('hex');
      await writeFile(resolve(evidence,id+'.json'),JSON.stringify(checked.result,null,2)+'\n',{flag:'wx',mode:0o600});
      await writeFile(resolve(evidence,id+'.html'),formatReport(checked.result,checked.targetPaths,'html'),{flag:'wx',mode:0o600});
      const historyEntry=await history.save({project:projectLabel,checked});
      const binding=isStory(checked.result.report)?hash([id,checked.result.report,checked.picker]):null;
      const comparison=isStory(checked.result.report)&&isStory(prior?.result?.report)?storyComparison(prior.result,checked.result):null;
      sessions.set(projectDirectory,{...checked,binding,receipt:state.receipt});
      return {...checked,binding,comparison,previousBinding:prior?.binding,reportFile:id+'.html',historyEntry,findingIds:checked.result.report.checks.map(findingId)};
    }
    if(body.action==='undo') {
      if(!state.receipt)throw new Error('No correction from this session is available to undo');
      const result=running?await undoRunningRepair(config,state.receipt,{receiptDirectory:evidence}):await undoRepair(await loadProject(config),state.receipt,{receiptDirectory:evidence});sessions.delete(projectDirectory);return result;
    }
    if(!state.result?.repair)throw new Error('Run a check with a supported mapped repair first');
    const project=running?config:await loadProject(config);
    const previewAction=running?previewRunningRepair:previewRepair,applyAction=running?applyRunningRepair:applyRepair;
    if(body.action==='preview') {
      const preview=await previewAction(project,state.result.repair,body.change);state.preview=preview;state.change=body.change;state.previewSha256=hash(preview);sessions.set(projectDirectory,state);
      return {diff:preview.diff,previewSha256:state.previewSha256};
    }
    if(body.action==='apply') {
      if(!state.preview||body.previewSha256!==state.previewSha256)throw new Error('Review the exact correction preview before applying');
      const fresh=await previewAction(project,state.result.repair,state.change);if(hash(fresh)!==state.previewSha256)throw new Error('Correction changed; review again');
      const result=await applyAction(project,state.result.repair,state.change,{receiptDirectory:evidence});sessions.set(projectDirectory,{receipt:result.receiptPath});return {requiresBrowserRecheck:true,requiresRebuild:result.requiresRebuild??false};
    }
    throw new Error('Unknown action');
  }
  const server=createServer(async(req,res)=>{
    const send=(status,value,type='application/json; charset=utf-8')=>{res.writeHead(status,{'content-type':type,'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});res.end(typeof value==='string'?value:JSON.stringify(value));};
    if(req.headers.host!==new URL(origin).host||(req.headers.origin&&req.headers.origin!==origin)||['cross-site','same-site'].includes(req.headers['sec-fetch-site']))return send(403,{error:'Local origin required'});
    if(req.method==='GET'&&Object.hasOwn(assetTypes,req.url)){try{return send(200,await readFile(req.url==='/coverage.mjs'?fileURLToPath(new URL('./report-coverage.mjs',import.meta.url)):resolve(assets,req.url==='/'?'index.html':req.url.slice(1)),'utf8'),assetTypes[req.url]);}catch{return send(500,{error:'Studio assets unavailable'});}}
    if(req.url!=='/api')return send(404,{error:'Not found'});
    const provided=Buffer.from(String(req.headers['x-stylecon-session']??''));const expected=Buffer.from(token);
    if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers.origin!==origin||provided.length!==expected.length||!timingSafeEqual(provided,expected))return send(403,{error:'Authenticated local request required'});
    if(busy)return send(409,{error:'An action is running. Wait for its result.'});busy=true;
    try {
      let bytes=0;const chunks=[];for await(const chunk of req){bytes+=chunk.length;if(bytes>1_100_000)throw new Error('Request too large');chunks.push(chunk);}
      const result=await act(JSON.parse(Buffer.concat(chunks).toString('utf8')));send(200,result);
    }catch(error){send(400,{error:error.message});}finally{busy=false;}
  });
  server.requestTimeout=15_000;server.headersTimeout=10_000;
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  origin=`http://127.0.0.1:${server.address().port}`;
  return {server,origin,token,url:origin+'/#'+token,close:async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}};
}
