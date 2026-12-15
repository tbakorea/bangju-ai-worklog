const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
const server=spawn('/usr/bin/python3',['-m','http.server','8824'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});
(async()=>{let browser;try{
 await new Promise(r=>setTimeout(r,500));browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 for(const width of [390,820,1440]){
 const page=await browser.newPage({viewport:{width,height:1100}});
 await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8824/')?r.continue():r.abort());
 await page.goto('http://127.0.0.1:8824/');
 const result=await page.evaluate(()=>window.eval(`(()=>{
 const id='bangju-finance-kimkyunghee';todayKey='2026-12-15';state.selectedDateKey=todayKey;
 const kim=employees.find(e=>e.id===id);
 authState.user={id:'qa-kim',email:'onse2@naver.com'};authState.session=null;
 state.profile={...defaultProfile,...kim,authUserId:'qa-kim',approvalStatus:'approved',accessPreset:'employee',permissions:{}};
 normalizeState();state.selectedEmployeeId=id;activeView='bangju-log';todayPageMode='daily';
 state.employeeLogs={};
 const make=(id,text,status='미완료')=>({id,text,status,priority:'B',done:status==='완료'});
 for(let i=1;i<=7;i++){const d='2026-12-'+String(i).padStart(2,'0');state.employeeLogs[d]={[id]:{employeeId:id,tasks:Array.from({length:5},(_,j)=>make(d+'-'+j,j%2?'자금계획 확인':'월 정산 확인')),schedule:[]}};}
 const log=createEmployeeLog(kim,state.profile,todayKey);log.tasks=[make('today','금일 지급 검토'),make('complete','금일 보고','완료')];log.clockIn='08:30';
 state.employeeLogs[todayKey]={[id]:log};
 state.employeeLogs['2026-12-14']={[id]:{employeeId:id,tasks:[make('old-done','완료된 과거 업무','완료'),{...make('later','미래 연기','연기'),postponeDate:'2026-12-20'}],schedule:[]}};
 const taskSnapshot=()=>JSON.stringify(Object.fromEntries(Object.entries(state.employeeLogs).filter(([d])=>d<=todayKey).map(([d,logs])=>[d,logs[id]?.tasks])));
 const before=taskSnapshot();
 // Show the same selected worklog under employee and representative permissions.
 const inspect=()=>{
 renderWorklogToday(log);applyCurrentWorklogPermissionState();
 const model=buildWorklogDailyReportModel({employee:kim,dateKey:todayKey,log});
 const panel=document.getElementById('worklogRevenueRecovery');
 return {editable:canEditCurrentWorklog('bangju-log'),revenueHidden:panel.hidden&&panel.innerHTML==='',reportRevenue:revenueReportHtml(model),count:model.taskCount,backlog:model.backlogCount,summary:document.getElementById('worklogCompletion').textContent,backlogRows:document.querySelectorAll('.worklog-previous-tasks .worklog-task-row').length,collapsed:!document.querySelector('.worklog-previous-tasks').open,bring:document.querySelectorAll('[data-carryover-bring]').length,text:buildWorklogDailyReportLines(model).join(' ')};
 };
 const own=inspect();
 const ownProfile=state.profile;
 authState.user={id:'qa-rep',email:'j3010@ymail.com'};state.profile={...defaultProfile,email:'j3010@ymail.com',name:'정찬훈',role:'대표',org:'(주)방주',approvalStatus:'approved',accessPreset:'representative',permissions:{}};
 const rep=inspect();
 const unchanged=before===taskSnapshot();
 authState.user={id:'qa-kim',email:'onse2@naver.com'};state.profile=ownProfile;inspect();
 const oldSave=saveState,oldRender=renderEntries,oldRemote=scheduleRemoteSave;
 saveState=()=>{};renderEntries=()=>{};scheduleRemoteSave=()=>{};
 document.querySelector('[data-carryover-bring]').click();
 saveState=oldSave;renderEntries=oldRender;scheduleRemoteSave=oldRemote;
 const after=inspect();
 const originalRetained=state.employeeLogs['2026-12-01'][id].tasks.length===5;
 // Independent same-text tasks entered today must never be merged/deleted.
 log.tasks.push(make('independent','금일 지급 검토'));
 const independent=buildWorklogDailyReportModel({employee:kim,dateKey:todayKey,log}).tasks.filter(t=>t.text==='금일 지급 검토').length;
 document.querySelectorAll('.worklog-view').forEach(el=>el.classList.remove('is-active'));
 document.getElementById('view-today').classList.add('is-active');document.body.dataset.activeView='bangju-log';document.body.classList.remove('auth-gated');
 const model=buildWorklogDailyReportModel({employee:kim,dateKey:todayKey,log});
 const sheet=document.getElementById('worklogReportSheet');sheet.hidden=false;sheet.classList.add('is-open');document.getElementById('worklogReportPreview').innerHTML=renderWorklogDailyReportTemplate(model);fitWorklogReportPreview();
 const archive=buildEmployeeArchiveReport(kim,todayKey);
 return {own,rep,after,unchanged,originalRetained,independent,archiveCount:archive.countLabel,archiveText:archive.text};
 })()`));
 for(const mode of ['own','rep']){const r=result[mode];assert.equal(r.revenueHidden,true);assert.equal(r.reportRevenue,'');assert.equal(r.count,2);assert.equal(r.backlog,35);assert.equal(r.summary,'1/2');assert.equal(r.collapsed,true);assert.equal(r.backlogRows,35);assert.match(r.text,/이전 미완료 35건/);}
 assert.equal(result.own.editable,true);assert.equal(result.rep.editable,false);assert.equal(result.own.bring,35);assert.equal(result.rep.bring,0);
 assert.equal(result.unchanged,true);assert.equal(result.after.count,3);assert.equal(result.after.backlog,34);assert.equal(result.originalRetained,true);assert.equal(result.independent,2);assert.match(result.archiveCount,/^4\//);assert.ok(JSON.stringify(result.archiveText).includes('이전 미완료 34건')); 
 await page.screenshot({path:`/tmp/worklog-day-scope-${width}.png`});
 console.log('PASS',width,'Kim own/representative; no fitness; 35 historical tasks separated; originals retained; bring-to-today; independent tasks preserved');
 await page.close();
 }
}finally{await browser?.close();server.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
