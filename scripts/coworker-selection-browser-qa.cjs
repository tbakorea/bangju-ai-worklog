const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const server=spawn('python3',['-m','http.server','8799'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});
(async()=>{let browser;try{
 await new Promise(r=>setTimeout(r,600));
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 for(const width of [390,820,1440]){
  const page=await browser.newPage({viewport:{width,height:1000}});
  await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8799/')?r.continue():r.abort());
  await page.goto('http://127.0.0.1:8799/index.html',{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>window.eval(`
   authState.user={id:'qa-kim',email:'tbakorea@gmail.com'};
   state.profile={...state.profile,email:'tbakorea@gmail.com',org:'(주)비욘드컴퍼니',workplace:'TBA studio',name:'김성민',role:'실장',approvalStatus:'approved',accessPreset:'employee',permissions:{worklogSite:true,fitnessStaffRead:true}};
   normalizeState();state.selectedEmployeeId='beyond-company-leader';switchView('beyond-log');
  `));
  await page.locator('[data-worklog-page-choice="coworker"]').click();
  console.log(width, await page.evaluate(()=>({mode:document.querySelector('#worklogMain').dataset.todayPage,body:document.body.dataset,display:getComputedStyle(document.querySelector('.worklog-coworker-page')).display})));
  await page.screenshot({path:`/tmp/coworker-mode-${width}.png`,fullPage:true});
  await page.locator('[data-coworker-worklog-open="beyond-shared-manager"]').click();
  const result=await page.evaluate(()=>window.eval(`(()=>{
    const selected=state.selectedEmployeeId;
    saveState({fastSave:true});renderEntries();
    const persisted=state.selectedEmployeeId;
    const readOnly=!canEditCurrentWorklog('beyond-log');
    const disabled=Boolean(document.querySelector('#view-today .task-text-input')?.disabled);
    normalizeProfilePlacementForAuth();
    return {selected,persisted,readOnly,disabled,loginSelection:state.selectedEmployeeId};
  })()`));
  assert.deepEqual(result,{selected:'beyond-shared-manager',persisted:'beyond-shared-manager',readOnly:true,disabled:true,loginSelection:'beyond-company-leader'});
  await page.evaluate(()=>window.eval(`state.selectedEmployeeId='beyond-shared-manager';renderEntries();`));
  await page.screenshot({path:`/tmp/coworker-fixed-${width}.png`,fullPage:true});
  await page.evaluate(()=>window.eval(`
   authState.user={id:'qa-chu',email:'l9900820@naver.com'};
   state.profile={...state.profile,email:'l9900820@naver.com',org:'(주)비욘드컴퍼니',workplace:'공유사업부',name:'추소영',role:'매니저',approvalStatus:'approved',accessPreset:'employee',permissions:{worklogSite:true,fitnessStaffRead:false}};
   normalizeState();switchView('beyond-log');
   // Simulate successful remote arrival; this must exercise the hydration normalization path.
   loadCoworkerWorklogsForDate=async()=>true;
   hasLoadedWorklogContent=()=>false;
   hasFreshVisibleWorklogEmployeeRecord=()=>false;
  `));
  for (const target of ['beyond-company-leader','beyond-fitness-manager']) {
   await page.locator('[data-worklog-panel="memo"]').click();
   assert.deepEqual(await page.locator('[data-coworker-site]').evaluateAll(es=>es.map(e=>e.dataset.coworkerSite)),['beyond','fitness']);
   await page.screenshot({path:`/tmp/coworker-groups-${width}.png`,fullPage:true});
   await page.locator(`[data-coworker-worklog-open="${target}"]`).click();
   await page.waitForTimeout(150);
   const remoteResult=await page.evaluate(()=>window.eval(`({selected:state.selectedEmployeeId,readonly:!canEditCurrentWorklog('beyond-log')})`));
   assert.deepEqual(remoteResult,{selected:target,readonly:true});
  }
  await page.close();
 }
 console.log('Kim/Chu coworker selection, remote arrival, workplace groups, read-only editing, login reset: phone/iPad/desktop passed');
}finally{await browser?.close();server.kill();}})().catch(e=>{console.error(e);process.exitCode=1});
