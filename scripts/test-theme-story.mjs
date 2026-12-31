/* global document */
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

export async function verifyThemeStory({cli,project,url,component,node}){
  const {chromium}=createRequire(cli)('playwright');
  const browser=await chromium.launch();
  const original=await readFile(component,'utf8');
  const rebuild=()=>node(join(project,'node_modules/vite/bin/vite.js'),'build');
  const story='constitution-components--themed';
  const run=async expected=>{
    const args=[cli,'check',project,'--story',story,'--format','json'];
    const result=await node(...args).catch(error=>error);
    assert.equal(result.code??0,expected,result.stderr);
    return JSON.parse(result.stdout).report;
  };
  try{
    const errors=[];
    const page=await browser.newPage({viewport:{width:1280,height:900}});
    page.on('pageerror',e=>errors.push(e.message));
    const start=async()=>{
      await page.goto('about:blank');await page.goto(url);
      await page.locator('#project').selectOption('.');
      await page.getByRole('status').filter({hasText:'Storybook project ready'}).waitFor();
    };
    await start();await page.locator('#story-id').selectOption(story);
    const check=async status=>{
      await page.locator('#run').click();
      await page.locator('#result-status').filter({hasText:status}).waitFor();
      assert.equal(await page.locator('#theme-cells section').count(),4);
      assert.equal(await page.locator('#story-images img').count(),4);
    };
    await check('pass');
    const clean=await run(0);
    assert.equal(clean.checks.filter(c=>c.ruleId==='STORY-THEME'&&c.status==='pass').length,16);
    assert.equal(await page.locator('#theme-cells [data-status="pass"]').count(),16);
    const altered=original.replace('background-color:#0F172A;}}',
      'background-color:#0F172A;}} @media (prefers-color-scheme: dark) and (max-width: 500px) {#themed {color:#0F172A;}}');
    assert.notEqual(altered,original);
    await writeFile(component,altered);
    assert.equal((await run(2)).status,'not_checked');
    await rebuild();
    await check('fail');
    const failed=page.locator('#theme-cells [data-status="fail"]');
    assert.equal(await failed.count(),1);
    assert.match(await failed.textContent(),/semantic.text.inverse → color.white/);
    assert.match(await page.locator('#story-pair [data-kind="Regression"]').innerText(),/dark 390px/);
    await page.getByRole('checkbox',{name:/Include STORY-THEME/}).first().check();
    await page.locator('#prepare-brief').click();
    await page.locator('#brief-review').waitFor();
    assert.match(await page.locator('#brief-text').inputValue(),/relatedModes/);
    for(const width of [1280,390,320]){
      await page.setViewportSize({width,height:900});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'Overflow at '+width);
      if(process.env.STYLECON_THEME_PROOF)await page.locator('#theme-results').screenshot({path:join(process.env.STYLECON_THEME_PROOF,'theme-'+width+'.png')});
    }
    await writeFile(component,original);await rebuild();await check('pass');
    assert.match(await page.locator('#story-pair [data-kind="Repaired"]').innerText(),/dark 390px/);
    assert.equal(await page.locator('#story-pair img').count(),8);
    await start();assert.equal(await page.locator('#story-id').inputValue(),story);
    await page.getByText('Previous checks & comparison',{exact:true}).click();
    await page.locator('#compare-history').click();
    await page.locator('#saved-pair [data-kind="Repaired"]').waitFor();
    assert.equal(await page.locator('#saved-pair img').count(),8);
    await page.locator('#open-history').click();
    await page.locator('#theme-cells').waitFor();
    assert.equal(await page.locator('#theme-cells [data-status="pass"]').count(),16);
    await writeFile(component,original.replace('background-color:#0F172A;}}','background-color:#0F172A;display:none;}}'));
    await rebuild();
    const missing=await run(2);
    assert.equal(missing.checks.filter(c=>c.status==='not_checked'&&c.scheme==='dark').length,8);
    assert.equal(missing.status,'not_checked');
    assert.deepEqual(errors,[]);
    console.log('Theme matrix passed. Mobile dark regression, stale refusal, repair, missing dark element, saved history and brief verified.');
  }finally{await browser.close();await writeFile(component,original);await rebuild();}
}
