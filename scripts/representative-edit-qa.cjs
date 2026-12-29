const assert=require("node:assert/strict"), fs=require("node:fs");
const handler=require("../api/operations-insight.js");
process.env.SUPABASE_SERVICE_ROLE_KEY="test";
const viewer="00000000-0000-4000-8000-000000000001",target="00000000-0000-4000-8000-000000000002";
const date="2026-01-13", name="가상 직원";
const ownerEmail=fs.readFileSync("api/_lib/work-reports.cjs","utf8").match(/const ownerEmail = "([^"]+)"/)[1];
let owner=true, active=true, conflict=false, row=null;
global.fetch=async(url,init)=>{
  const ok=data=>({ok:true,json:async()=>structuredClone(data)});
  if(url.includes("/auth/")) return ok({id:viewer,email_confirmed_at:"yes",email:owner?ownerEmail:"other@example.invalid"});
  if(url.includes("/profiles?")) return ok([viewer,target].map(id=>({id,name,org:"비욘드 피트니스",approval_status:"approved",worklog_status:active?"active":"resigned"})));
  assert(url.includes("user_id=eq."+target) || init.method==="POST");
  if(init.method==="GET") return ok(row?[row]:[]);
  if(init.method==="PATCH") {
    assert(url.includes("updated_at=eq."));
    if(conflict)return ok([]);
  }
  row={...row,...JSON.parse(init.body),id:"fixture"};
  return ok([{id:row.id}]);
};
async function call(body,auth=true){
  const res={setHeader(){},status(n){this.status=n;return this},json(x){this.json=x}};
  await handler({method:"POST",query:{worklog:"correct"},headers:auth?{authorization:"Bearer fixture"}:{},body},res);
  return {status:res.status,json:res.json};
}
async function api(){
  const read={action:"read",viewer,target,date};
  assert.equal((await call(read,false)).status,401);
  owner=false;assert.equal((await call(read)).status,403);owner=true;
  active=false;assert.equal((await call(read)).status,403);active=true;
  for (const patch of [{viewer:target},{target:viewer},{target:"invalid"},{date:"2026-02-30"}])
    assert((await call({...read,...patch})).status>=400);
  const save={...read,action:"save",version:(await call(read)).json.version,reason:"수기 원본 대조",
    changes:[{field:"16:00",type:"업무",value:"개점"},{field:"기타계약",value:"1"}]};
  for (const field of ["clockIn","status","__proto__","24:90"]) assert.equal((await call({...save,changes:[{field,value:"1"}]})).status,400);
  assert.equal((await call(save)).status,200);
  assert.equal(row.state.ownerWorklog.fitnessOps.contractOther,"1");
  assert.equal((await call(save)).status,409);
  row.state.ownerWorklog.clockIn="15:59";
  row.state.ownerWorklog.schedule.push({time:"17:00",items:[{source:"dagym-monthly-pt",text:"예약"}]});
  row.state.employeeLogs[date]["profile-user"]=row.state.ownerWorklog;
  save.version=(await call(read)).json.version;
  save.changes=[{field:"17:00",type:"업무",value:"바꾸기"}];
  assert.equal((await call(save)).status,422);
  save.changes=[{field:"업무1",value:"현장 안내"}];
  conflict=true;assert.equal((await call(save)).status,409);conflict=false;
  assert.equal((await call(save)).status,200);
  assert.equal(row.state.ownerWorklog.clockIn,"15:59");
  assert.equal((await call(read)).json.history.length,2);
  console.log("Permissions, linked slots, revision conflict, history passed");
}
async function browserCheck(engine,width){
  row=null;
  const browser=await engine.launch(engine.name()==="chromium" && process.platform==="darwin"?{executablePath:"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}:{});
  try{
    const p=await browser.newPage({viewport:{width,height:840},serviceWorkers:"block"});
    p.setDefaultTimeout(4000);
    await p.route("**/*",async r=>{
      const url=new URL(r.request().url());
      if(url.hostname!=="localhost")return r.abort();
      if(url.searchParams.has("worklog")) return r.fulfill(await call(r.request().postDataJSON()));
      const path="."+url.pathname;
      return fs.existsSync(path)&&fs.statSync(path).isFile()?r.fulfill({path}):r.abort();
    });
    await p.addInitScript(()=>{window.supabase={createClient:()=>({auth:{
      getSession:async()=>({data:{session:authState.session}}),onAuthStateChange(){}},rpc:async()=>({data:[]})})}});
    await p.goto("http://localhost/index.html");
    await p.evaluate(({viewer,target,date,name})=>{
      authState.user={id:viewer,email:"rep@example.invalid"};
      authState.session={user:authState.user,access_token:"test"};
      state.profile={...state.profile,email:authState.user.email,approvalStatus:"approved"};
      authState.approvalRows=[{id:target,name,org:"(주)방주",email:"staff@example.invalid",role:"직원",worklog_status:"active",approval_status:"approved"}];
      state.selectedDateKey=date;
      activeView="bangju-log";
      state.selectedEmployeeId="profile-"+target;
      loadVisibleStaffWorklogsForDate=async()=>true;
      renderEntries=()=>{};
      document.body.replaceChildren(document.getElementById("worklogEditLockBanner"));
      renderWorklogEditLockBanner();
    },{viewer,target,date,name});
    assert.deepEqual(await p.evaluate(()=>{
      const log={schedule:[],fitnessOps:{contractOther:"1"},fitnessOpsManual:{contractOther:true}};
      return [getOverviewFitnessOps(log).contract,getReportArchiveFitnessSummary([log]).contract];
    }),[1,1]);
    assert.equal(await p.locator("[data-rep-edit]").count(),0);
    await p.evaluate(()=>{controlTowerEmails.add(authState.user.email);renderWorklogEditLockBanner()});
    await p.locator("[data-rep-edit]").click();
    await p.locator("#repEdit select").selectOption("수기 원본 대조");
    await p.locator("#repEdit textarea").fill("16:00 [시설/청결] 정리\n유료PT 2");
    await p.getByText("변경 내용 확인",{exact:true}).click();
    assert(!row);
    assert(await p.locator("#repEdit").evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await p.getByText("원본에 정정 저장",{exact:true}).click();
    await p.getByText(/2개 항목 저장 완료/).waitFor();
    assert.equal(row.state.ownerWorklog.fitnessOps.ptRegular,"2");
    await p.evaluate(()=>{authState.user=null});
    await p.locator("#repEdit").waitFor({state:"detached"});
    const checks=await p.evaluate(async ({date,target})=>{
      authState.user={id:target,email:"staff@example.invalid"};
      authState.session={user:authState.user,access_token:"fixture"};
      state.profile={email:authState.user.email,authUserId:target,name:"가상 직원",role:"직원",org:"비욘드 피트니스",workHours:"16:00-24:00"};
      const remote={employeeId:"profile-user",representativeRevision:"latest",representativeEdits:[{at:"2026-01-14"}],
        schedule:[{time:"16:00",text:"정리"}],tasks:[],updatedAt:"2026-01-14"};
      state.employeeLogs[date]={"profile-user":{updatedAt:"2026-01-15",schedule:[],tasks:[]}};
      mergeOwnRemoteEmployeeLogs({[date]:{"profile-user":remote}});
      normalizeState();
      const loaded=buildRemoteSnapshot(date);
      if (loaded.ownerWorklog?.representativeRevision!=="latest" || loaded.ownerWorklog.representativeEdits.length!==1)
        throw Error("revision lost");
      let saved=0;
      supabaseClient.from=()=>({
        update(){return this;},eq(k,v){if(k.includes("representativeRevision"))this.revision=v;return this;},
        is(k,v){if(k.includes("representativeRevision"))this.revision=v;return this;},
        select(){return this;},async maybeSingle(){if(this.revision!=="latest")return {data:null}; saved++;return {data:{id:"ok"}}},
        async insert(){return {error:{code:"23505"}}}
      });
      const save=revision=>upsertRemoteWorklogSnapshot({dateKey:date,snapshot:{
        profile:{authUserId:target},ownerWorklog:{representativeRevision:revision}
      }});
      return [(await save()).conflict,(await save("stale")).conflict,(await upsertRemoteWorklogSnapshot({dateKey:date,snapshot:loaded})).ok,saved];
    },{date,target});
    assert.deepEqual(checks,[true,true,true,1]);
    console.log(engine.name(),width,"passed");
  } finally {await browser.close()}
}
(async()=>{await api();const {chromium,webkit}=require("playwright");for(const [engine,width] of [[chromium,320],[webkit,390],[webkit,768],[chromium,1280]])await browserCheck(engine,width)})().catch(e=>{console.error(e);process.exitCode=1});
