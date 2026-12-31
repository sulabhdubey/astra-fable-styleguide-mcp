#!/usr/bin/env node
import {stat,realpath,writeFile,readFile} from 'node:fs/promises';
import {resolve,dirname,relative,isAbsolute,sep} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {runCheck,formatReport} from './runtime/scripts/standalone-check.mjs';
import {main as projectCommand,readJson} from './runtime/scripts/project-cli.mjs';
import {prepareDemo} from './runtime/scripts/prepare-demo.mjs';
import {prepareStorybookDemo,doctor} from './runtime/scripts/storybook-onboarding.mjs';
import {inspectStories,prepareStoryCopy} from './runtime/scripts/story-adoption.mjs';
import {initCommand} from './runtime/scripts/project-init.mjs';
import {pinConstitution} from './runtime/scripts/constitution.mjs';
import {startStoryTrial,announceTrial} from './runtime/scripts/story-start.mjs';
import {startStudio} from './runtime/scripts/studio.mjs';
import {importCssSuggestions,createConstitutionCandidate,exportConstitutionCandidate} from './runtime/scripts/constitution-authoring.mjs';
import {captureGitEvidence,compareGitEvidence,renderPrSummary} from './runtime/scripts/ci-report.mjs';
import {tokenCheckCommand} from './runtime/scripts/dembrandt-browser.mjs';
import {createAgentBrief,renderAgentBrief,findingId} from './runtime/scripts/agent-brief.mjs';
import {assertCurrentReport} from './runtime/scripts/evidence-current.mjs';
import {createReviewPacket,verifyReviewPacket,renderReviewPacket} from './runtime/scripts/review-packet.mjs';
import {compareCandidates} from './runtime/scripts/candidate-comparison.mjs';
import {assessTeam} from './runtime/scripts/team-policy.mjs';
import {previewTargetRule} from './runtime/scripts/impact.mjs';
import {importDtcg,verifyImported} from './runtime/scripts/dtcg-import.mjs';

async function reviewInput(path) {
  const info=await stat(resolve(path));
  if(!info.isFile()||info.size>2_000_000)throw new Error('Expected a review file of at most 2 MB');
  return readJson(resolve(path));
}
const args=process.argv.slice(2);
const help=`stylecon validate [--root <spec-repository>]
stylecon init <project-directory> [--files index.html,app.css --trigger '#open' --dialog '#dialog' --close '#close' --name 'Title' --yes]
stylecon constitution pin <spec-repository> <new-snapshot.json>
stylecon constitution import <local.css>
stylecon constitution propose <spec-repository> <changes.json> <new-candidate.json>
stylecon constitution export <spec-repository> <candidate.json> <approved-sha256> <new-directory>
stylecon tokens check <dembrandt-export.json> <self-contained-page.html> [--scope body|root] [--format text|json|html] [--output <new-private-file>]
stylecon studio <workspace> --evidence <existing-private-directory>
stylecon ci capture <project.json> <new-private-receipt.json> [--story <id> --rules typography,spacing]
stylecon ci compare <base-receipt.json> <head-receipt.json> [--format markdown|json]
stylecon tokens dtcg 2025.10 <tokens.json> [--verify <report.json>]
stylecon impact <report.json> <proposed-constitution.json>
stylecon team assess <base-receipt.json> <head-receipt.json> <policy.json>
stylecon candidates compare <baseline.json> <candidate-a.json> <candidate-b.json>
Story rule groups: typography, spacing, contrast, theme. Omit --rules to check all configured groups.
stylecon browser-install
stylecon start <new-absolute-directory>  (installs the locked sample and Chromium if needed)
stylecon story inspect <package-directory>
stylecon story prepare <package-directory> <new-absolute-directory> <relative-story-file> <story-id> auto|"#element-id" [relative-source-files...]
stylecon doctor [storybook-project-directory|project.json]
stylecon demo <new-absolute-directory> [--storybook]
stylecon check|report <project-directory|project.json> [--format text|json|sarif|html] [--output <new-private-file>] [--compare <previous-report.json>] [--story <id> --rules typography,spacing]
stylecon packet <project.json> <report.json> <new-private-packet.json>
stylecon brief <project-directory|project.json> <report.json> --list
stylecon brief <project-directory|project.json> <report.json> --select <finding-id,...> [--output <new-private-file>]
stylecon review create <project-directory|project.json> <report.json> <new-private-file.html|.json>
stylecon review verify <packet.json>
stylecon repair preview|apply|undo <project.json> <arguments...>
Repair arguments match the documented project workflow. Check never edits source.
Exit codes: 0 recorded pass; 1 violations; 2 usage, runtime error or incomplete checks.
Candidate comparison: 0 means complete comparison (including no preference), not a passing candidate. Inspect preference and reason.`;
try {
  if(!args.length||args[0]==='--help'){console.log(help);}
  else if(args[0]==='tokens'&&args[1]==='dtcg'&&(args.length===4||(args.length===6&&args[4]==='--verify'))){
    const input=importDtcg(await reviewInput(args[3]),args[2]);
    if(args.length===6){
      const saved=await reviewInput(args[5]);
      const comparison=verifyImported(input,saved.report??saved);
      console.log(JSON.stringify(comparison,null,2));
      process.exitCode=comparison.exitCode;
    }else{
      console.log(JSON.stringify(input,null,2));
      process.exitCode=input.counts.unsupported||input.counts.lossy?2:0;
    }
  } else if(args[0]==='impact'&&args.length===3){
    const input=await reviewInput(args[1]);
    const result=previewTargetRule(input.report??input,await reviewInput(args[2]));
    console.log(JSON.stringify(result,null,2));
    process.exitCode=result.exitCode;
  } else if(args[0]==='team'&&args[1]==='assess'&&args.length===5){
    const result=assessTeam(...await Promise.all(args.slice(2).map(reviewInput)));
    console.log(JSON.stringify(result,null,2));
    process.exitCode=result.exitCode;
  }
  else if(args[0]==='candidates'&&args[1]==='compare'&&args.length===5) {
    const reports=[];
    for(const path of args.slice(2)) {
      const info=await stat(resolve(path));
      if(!info.isFile()||info.size>2_000_000)throw new Error('Candidate reports must be files of at most 2 MB');
      reports.push(await readJson(resolve(path)));
    }
    const result=compareCandidates(...reports);console.log(JSON.stringify(result,null,2));process.exitCode=result.exitCode;
  }
  else if(args[0]==='validate'){await import('./validate.mjs');}
  else if(args[0]==='review') {
    if(args[1]==='verify'&&args.length===3) {
      const packet=verifyReviewPacket(await readJson(resolve(args[2])));
      console.log(`Format and checksum valid: ${packet.packetSha256}. This is not author authentication, source freshness or a passing-check verdict.`);
    } else if(args[1]==='create'&&args.length===5) {
      let config=resolve(args[2]);if((await stat(config)).isDirectory())config=resolve(config,'project.json');
      const result=await readJson(resolve(args[3])),report=result.report??result;
      const {project}=await assertCurrentReport(config,report),output=resolve(args[4]),parent=await realpath(dirname(output)),rel=relative(project.root,parent);
      if(!rel||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)))throw new Error('Review output must be outside the checked project');
      if(!/\.(html|json)$/.test(output))throw new Error('Use an .html or .json review output');
      const packet=createReviewPacket(report),text=output.endsWith('.html')?renderReviewPacket(packet):JSON.stringify(packet,null,2)+'\n';
      await writeFile(output,text,{flag:'wx',mode:0o600});console.log('Local review packet saved. Open and inspect the complete contents before sharing. Creation success is not a passing-check verdict.');
    } else throw new Error('Use review create or review verify; see --help');
  }
  else if(args[0]==='brief') {
    if(!args[1]||!args[2])throw new Error('A project and report are required; use --help');
    let config=resolve(args[1]);if((await stat(config)).isDirectory())config=resolve(config,'project.json');
    const result=await readJson(resolve(args[2])),report=result.report??result;
    const {project}=await assertCurrentReport(config,report);
    if(args.length===4&&args[3]==='--list')console.log(JSON.stringify(report.checks.filter(c=>c.status!=='pass').map(check=>({id:findingId(check),ruleId:check.ruleId,target:check.target,status:check.status,viewport:check.viewport})),null,2));
    else {
      if(![5,7].includes(args.length)||args[3]!=='--select'||(args.length===7&&args[5]!=='--output'))throw new Error('Select finding IDs from --list; use --help');
      const brief=createAgentBrief({report,targetPaths:project.config.targetPaths,selectedIds:args[4].split(','),project:'.'});
      const text=renderAgentBrief(brief)+'\n';
      if(args[6]){
        const output=resolve(args[6]),parent=await realpath(dirname(output)),rel=relative(project.root,parent);
        if(!rel||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)))throw new Error('Brief output must be outside the checked project');
        await writeFile(output,text,{flag:'wx',mode:0o600});console.log('Private brief saved. Review its project text before sharing.');
      }else process.stdout.write(text);
    }
  }
  else if(args[0]==='init'){console.log(JSON.stringify(await initCommand(args.slice(1)),null,2));}
  else if(args[0]==='tokens'){process.exitCode=await tokenCheckCommand(args.slice(1));}
  else if(args[0]==='constitution'&&args[1]==='pin'&&args.length===4){console.log(JSON.stringify(await pinConstitution(resolve(args[2]),resolve(args[3])),null,2));}
  else if(args[0]==='constitution'&&args[1]==='import'&&args.length===3){const path=resolve(args[2]);if((await stat(path)).size>1_000_000)throw new Error('CSS file too large');console.log(JSON.stringify(importCssSuggestions(await readFile(path,'utf8')),null,2));}
  else if(args[0]==='constitution'&&args[1]==='propose'&&args.length===5){const candidate=await createConstitutionCandidate(resolve(args[2]),await readJson(resolve(args[3])));await writeFile(resolve(args[4]),JSON.stringify(candidate,null,2)+'\n',{flag:'wx',mode:0o600});console.log(candidate.candidateSha256);}
  else if(args[0]==='constitution'&&args[1]==='export'&&args.length===6){console.log(JSON.stringify(await exportConstitutionCandidate(resolve(args[2]),await readJson(resolve(args[3])),args[4],resolve(args[5])),null,2));}
  else if(args[0]==='studio'&&args.length===4&&args[2]==='--evidence'){
    const studio=await startStudio({workspace:resolve(args[1]),evidenceDirectory:resolve(args[3])});console.log(`Open locally: ${studio.url}\nKeep this session link private. Stop with Ctrl+C.`);
    process.once('SIGINT',()=>{studio.close().then(()=>process.exit(0));});
  } else if(args[0]==='ci'&&args[1]==='capture'&&(args.length===4||args.length===8&&args[4]==='--story'&&args[6]==='--rules')){
    const config=await realpath(resolve(args[2])),output=resolve(args[3]);const rel=relative(dirname(config),await realpath(dirname(output)));
    if(!rel||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)))throw new Error('Receipts must be outside the checked project');
    if(args.length===8&&(await readJson(config)).schemaVersion!==3)throw Error('Story selection needs a portable project.');
    const selection=args.length===8?{storyId:args[5],rules:args[7].split(',')}:undefined;
    const receipt=await captureGitEvidence(config,path=>runCheck(path,{selection}));await writeFile(output,JSON.stringify(receipt,null,2)+'\n',{flag:'wx',mode:0o600});console.log(receipt.evidenceSha256);
  } else if(args[0]==='ci'&&args[1]==='compare'&&(args.length===4||(args.length===6&&args[4]==='--format'&&['markdown','json'].includes(args[5])))){
    const result=compareGitEvidence(await readJson(resolve(args[2])),await readJson(resolve(args[3])));process.stdout.write((args[5]==='json'?JSON.stringify(result,null,2):renderPrSummary(result))+'\n');process.exitCode=result.exitCode;
  }
  else if(args[0]==='browser-install'&&args.length===1){
    const require=createRequire(import.meta.url);
    const result=spawnSync(process.execPath,[resolve(dirname(require.resolve('playwright/package.json')),'cli.js'),'install','chromium'],{stdio:'inherit'});
    if(result.error)throw result.error;process.exitCode=result.status??2;
  } else if(args[0]==='start'&&args.length===2){
    announceTrial(await startStoryTrial(args[1]));
  } else if(args[0]==='story'){
    let result;
    if(args[1]==='inspect'&&args.length===3)result=await inspectStories(args[2]);
    else if(args[1]==='prepare'&&args.length>=7)result=await prepareStoryCopy(args[2],args[3],args[4],args[5],args[6],args.slice(7));
    else throw Error('Use story inspect or story prepare. See --help.');
    console.log(JSON.stringify(result,null,2));process.exitCode=result.exitCode??0;
  } else if(args[0]==='doctor'&&[1,2].includes(args.length)){
    const result=await doctor(args[1]);console.log(JSON.stringify(result,null,2));process.exitCode=result.exitCode;
  } else if(args[0]==='demo'&&args.length===3&&args[2]==='--storybook'){
    console.log(JSON.stringify(await prepareStorybookDemo(args[1]),null,2));
  } else if(args[0]==='demo'&&args.length===2){console.log(JSON.stringify(await prepareDemo(resolve(args[1])),null,2));}
  else if(['check','report'].includes(args[0])) {
    if(!args[1])throw new Error('A project directory or project.json is required');
    let format='text',output,previous,storyId,rules;
    for(let i=2;i<args.length;i+=2){if(!['--format','--output','--compare','--story','--rules'].includes(args[i]))throw new Error('Unknown option');if(!args[i+1])throw new Error('Missing option value');if(args[i]==='--format')format=args[i+1];else if(args[i]==='--compare')previous=await readJson(resolve(args[i+1]));else if(args[i]==='--story')storyId=args[i+1];else if(args[i]==='--rules')rules=args[i+1].split(',');else output=resolve(args[i+1]);}
    if(!['text','json','sarif','html'].includes(format))throw new Error('Format must be text, json, sarif or html');
    if(rules&&!storyId)throw new Error('--rules requires --story');
    if(previous&&format!=='html')throw new Error('--compare requires --format html');
    let config=resolve(args[1]);if((await stat(config)).isDirectory())config=resolve(config,'project.json');
    config=await realpath(config);
    if(output){const root=await realpath(dirname(config));const parent=await realpath(dirname(output));const rel=relative(root,parent);if(!rel||(!(rel==='..'||rel.startsWith('..'+sep))&&!isAbsolute(rel)))throw new Error('Reports must be outside the served project');}
    const {result,summary,targetPaths}=await runCheck(config,{selection:storyId?{storyId,rules}:undefined});
    const rendered=formatReport(result,targetPaths,format,{previous})+'\n';
    if(output)await writeFile(output,rendered,{flag:'wx',mode:0o600});else process.stdout.write(rendered);
    process.exitCode=summary.exitCode;
  } else if(args[0]==='packet'||args[0]==='repair') {
    const commandArgs=args[0]==='repair'?args.slice(1):args;
    if(!['packet','preview','apply','undo'].includes(commandArgs[0]))throw new Error('Unknown repair command');
    if(commandArgs.length!==({packet:4,preview:4,apply:5,undo:4})[commandArgs[0]])throw new Error('Wrong number of repair arguments; use --help');
    console.log(JSON.stringify(await projectCommand(commandArgs),null,2));
  } else throw new Error('Unknown command; use --help');
} catch(error) {
  if(args.includes('json'))console.error(JSON.stringify({status:args[0]==='tokens'?'incomplete':'not_checked',error:error.message}));
  else console.error(error.message);
  process.exitCode=2;
}
