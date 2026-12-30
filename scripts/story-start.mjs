import {createServer} from 'node:http';
import {spawnSync} from 'node:child_process';
import {join,dirname,extname} from 'node:path';
import {readFile,writeFile,lstat} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {prepareStorybookDemo,doctor} from './storybook-onboarding.mjs';
import {startStudio} from './studio.mjs';

function execute(command,args,cwd,step){
  const result=spawnSync(command,args,{cwd,stdio:'inherit',timeout:240000});
  if(result.error||result.status!==0)throw Error(step+' failed. See the generated README for manual recovery.');
}
export function samplePreview(project){
  const types={'.html':'text/html','.css':'text/css','.js':'text/javascript'};
  return createServer(async(req,res)=>{
    try{
      if(req.headers.host!=='127.0.0.1:'+req.socket.localPort||req.method!=='GET')throw Error();
      const name=req.url==='/'?'index.html':req.url.slice(1);
      if(!/^(?:index\.html|assets\/[a-zA-Z0-9_-]+\.(?:js|css))$/.test(name))throw Error();
      let file=project;
      for(const part of ['dist',...name.split('/')]){
        file=join(file,part);
        const stat=await lstat(file);
        if(stat.isSymbolicLink()||stat.isFile()&&(stat.nlink!==1||stat.size>8000000))throw Error();
      }
      const body=await readFile(file);
      res.writeHead(200,{'Content-Type':types[extname(name)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'});
      res.end(body);
    }catch{res.writeHead(404);res.end();}
  });
}

// Only the exclusively created, bundled starter is installed and built here.
export async function startStoryTrial(destination){
  const {project,config,evidence}=await prepareStorybookDemo(destination);
  const args=['ci','--ignore-scripts','--no-fund','--no-audit'];
  const npm=join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js');
  const windows=process.platform==='win32';
  execute(windows?process.execPath:'npm',windows?[npm,...args]:args,project,'Locked sample installation');
  execute(process.execPath,[join(project,'node_modules/vite/bin/vite.js'),'build'],project,'Sample build');
  if(!(await doctor()).browserInstalled){
    const cli=join(dirname(createRequire(import.meta.url).resolve('playwright/package.json')),'cli.js');
    execute(process.execPath,[cli,'install','chromium'],project,'Chromium installation');
  }
  const preview=samplePreview(project);
  await new Promise((ok,fail)=>{preview.once('error',fail);preview.listen(0,'127.0.0.1',ok);});
  let studio;
  const close=async()=>{
    preview.closeAllConnections();
    await new Promise(done=>preview.close(done));
    await studio?.close();
  };
  try{
    const settings=JSON.parse(await readFile(config,'utf8'));
    settings.url='http://127.0.0.1:'+preview.address().port+'/';
    await writeFile(config,JSON.stringify(settings,null,2)+'\n');
    const readiness=await doctor(project);
    if(!readiness.ready)throw Error(readiness.checks.filter(c=>c.next).map(c=>c.next).join(' '));
    studio=await startStudio({workspace:project,evidenceDirectory:evidence});
    return {url:studio.url,project,close};
  }catch(error){await close();throw error;}
}

export function announceTrial(trial){
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>trial.close());
  console.log('Sample ready. Open locally: '+trial.url+'\nKeep this link private. Select project . and Broken, then Run checks. After editing the sample, run npm run build in '+trial.project+' and recheck. Stop both servers with Ctrl+C.');
}
