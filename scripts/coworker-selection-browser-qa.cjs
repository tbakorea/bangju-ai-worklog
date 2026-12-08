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
  await page.close();
 }
 console.log('Kim coworker selection, repeated save, read-only editing, login reset: phone/iPad/desktop passed');
}finally{await browser?.close();server.kill();}})().catch(e=>{console.error(e);process.exitCode=1});
