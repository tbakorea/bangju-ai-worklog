const assert=require("node:assert/strict"),fs=require("node:fs");
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const wk=process.env.TEST_WEBKIT;
 const b=await (wk?webkit.launch():chromium.launch({executablePath:"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}));
 try{
 for(const width of (wk?[390,768]:[320,390,768,1366]))for(const fitness of [false,true]){
 const p=await b.newPage({viewport:{width,height:844},timezoneId:"Asia/Seoul"});
 const errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(3500);
 await p.route("**/*",r=>{let u=new URL(r.request().url()),path="."+u.pathname;return u.hostname==="localhost"&&fs.existsSync(path)&&fs.statSync(path).isFile()?r.fulfill({path}):r.abort()});
 await p.addInitScript(fitness=>{
 const profile={id:"qa",email:"qa@example.com",name:"가상 직원",role:fitness?"트레이너":"재무 대리",org:fitness?"비욘드 피트니스":"(주)방주",workplace:fitness?"비욘드 피트니스":"본사",approval_status:"approved",work_hours:"08:30-17:30"};
 const session={user:{id:"qa",email:profile.email}};
 localStorage.setItem("daily-desk.20261219.qa","1");
 localStorage.setItem("beyond.welcome.qa","2026-12-21");
 window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session}}),onAuthStateChange:fn=>fn("INITIAL_SESSION",session)},rpc:async()=>({data:[]}),
 from(table){let row,filters=[];const q=new Proxy({},{get(_,key){
 if(key==="then")return resolve=>resolve({data:[]});
 if(key==="is"||key==="or")return path=>{if(path.includes("shift"))filters.push([key,path]);return q};
 if(key==="insert")return async()=>({error:{code:"23505"}});
 if(key==="update")return value=>{row=value;return q};
 if(["maybeSingle","single"].includes(key))return async()=>{
 if(table==="worklog_states"&&row){
 for(const [op,path] of filters){
 const old=path.includes("shiftPlan")?window.saved?.ownerWorklog?.shiftPlan?.submittedAt:window.saved?.ownerWorklog?.shiftClosedAt;
 if(old&&(op==="is"||!path.endsWith('.eq."'+old+'"')))return {data:null};
 }
 window.saved=structuredClone(row.state);return {data:{id:1}}}
 return {data:table==="profiles"?profile:null}};
 return ()=>q}});return q}
 })};
 },fitness);
 await p.clock.setFixedTime(new Date("2026-12-21T04:30:00Z"));
 await p.goto("http://localhost/index.html");
 const run=code=>p.evaluate(code=>window.eval(code),code);
 try{
 await p.waitForFunction(()=>window.eval("canEditCurrentWorklog()"));
 await run(`(()=>{let log=getSelectedLog();log.tasks=['정리','발주 확인','<script>표시','점검'].map((text,i)=>({...createWorklogTask(i?'A':'B'),id:'t'+i,text,status:'예정'}));log.schedule=[{time:'10:00',text:'회의'}];renderAll()})()`);
 let scope=fitness?"fitness":"worklog",sheet="#"+scope+"ReportSheet";
 const record=async(action,time)=>{await p.click("#globalAttendanceButton");await p.click('[data-attendance-action="'+action+'"]');await p.selectOption("#attendancePrimaryTimeSelect",time);await p.click("#attendanceApplyButton")};
 await record("출근","08:30");
 await p.waitForSelector("#shiftBrief[open]");
 const text=await p.innerText("#shiftBrief");
 assert(text.includes("발주 확인")&&text.includes("회의")&&text.includes("08:30")&&!text.includes("정리"),text);
 assert.equal(await p.locator("#shiftBrief script").count(),0);
 if(width===390) await p.screenshot({path:"/tmp/brief-"+scope+".png"});
 await p.click("#shiftBrief header button");
 assert.equal(await run("getSelectedLog().shiftPlan"),undefined);
 await p.click("#globalAttendanceButton");await p.click("#shiftTimes button");
 await p.context().setOffline(true);
 await p.click("#shiftBrief [data-send]");
 assert.equal(await run("getSelectedLog().shiftPlan"),undefined);
 await p.context().setOffline(false);
 await p.click("#shiftBrief [data-send]");
 await p.waitForFunction(()=>window.saved?.ownerWorklog?.shiftPlan);
 assert.equal(await run("Object.keys(saved.worklogReportSubmissions).length"),0);
 await p.click("#shiftBrief header button");
 await run("getSelectedLog().tasks.forEach(t=>{if(t.id==='t1'){t.done=true;t.text='변경 후'}})");
 await record("퇴근","17:30");
 await p.waitForSelector(sheet+".is-open");
 if(width===390) await p.screenshot({animations:"disabled",path:"/tmp/close-"+scope+".png"});
 assert((await p.innerText(sheet+" .shift-tools")).includes("1 / 3"));
 assert(await p.locator(sheet+" [data-close-shift]").evaluate(b=>{
 const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
 }));
 await p.click(sheet+" .shift-tools button:first-child");
 assert((await p.innerText("#shiftBrief")).includes("발주 확인"));
 await p.click("#shiftBrief [data-detail]");
 await p.click(sheet+" [data-close-shift]");
 await p.waitForFunction(()=>window.saved?.ownerWorklog?.shiftClosedAt);
 assert.equal(await run("Object.keys(saved.worklogReportSubmissions).length"),1);
 assert(await run("saved.ownerWorklog.shiftPlan.clock==='08:30' && saved.ownerWorklog.clockOut==='17:30'"));
 await p.click("#"+scope+"ReportCloseButton");
 await p.waitForSelector(sheet,{state:"hidden"});
 await p.click("#"+scope+"ReportMenuButton");
 await p.waitForSelector(sheet+" .shift-tools");
 assert.equal(await p.locator(sheet+" [data-close-shift]").count(),0);
 await p.click("#"+scope+"ReportCloseButton");
 await p.waitForSelector(sheet,{state:"hidden"});
 await p.click("#globalAttendanceButton");
 await p.click("#shiftTimes button:last-child");
 await p.waitForSelector(sheet+".is-open");
 assert.equal(await run("getSelectedLog().clockOut"),"17:30");
 await p.click(sheet+" .shift-tools button:first-child");
 await p.click("#shiftBrief [data-share]");
 await p.waitForSelector("#reportFileDelivery[open]");
 await run("ShiftReports.clear()");
 assert.equal(await p.locator("#shiftBrief[open]").count(),0);
 assert(await run(`(()=>{const log=getSelectedLog();const copy=structuredClone(saved.employeeLogs);
 log.updatedAt="2099-12-31";delete log.shiftPlan;mergeOwnRemoteEmployeeLogs(copy);
 return !!getSelectedLog().shiftPlan?.tasks?.length})()`));
 assert(await run(`(()=>{const id=getCurrentWorklogEmployeeId();state.profile.approvalStatus="pending";return !canSubmitWorklogReport(id) && !canSubmitWorklogReport("other")})()`));
 assert(await run(`(async()=>{
 const snapshot=structuredClone(saved),dateKey=getActiveDateKey();
 const attempt=()=>upsertRemoteWorklogSnapshot({dateKey,snapshot});
 const closed=snapshot.ownerWorklog.shiftClosedAt;
 delete snapshot.ownerWorklog.shiftClosedAt;if(!(await attempt()).conflict)return false;
 snapshot.ownerWorklog.shiftClosedAt=closed;
 snapshot.ownerWorklog.shiftPlan.submittedAt="2020-01-01T00:00:00.000Z";
 if(!(await attempt()).conflict)return false;
 delete snapshot.ownerWorklog.shiftPlan;return (await attempt()).conflict
 })()`));
 assert.deepEqual(errors,[]);console.log("PASS",scope,width)
 }catch(e){console.log(errors,await run("[activeView,getActiveDateKey(),getCurrentWorklogEmployeeId(),canEditCurrentWorklog()]"));await p.screenshot({path:"/tmp/shift-fail.png"});throw e}
 await p.close()
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
