const {test}=require("node:test");
const assert=require("node:assert/strict");
const {desk,brief,summarize}=require("../lib/desk-brief.js");
const notes=require("../lib/field-notes.js");
const {project}=require("./build-field-sources.cjs");
const sources=global.window={};
require("../lib/field-sources.js");
const src=sources.FieldSources;
const model=(name,text="",org="방주")=>({employee:{org,name},dateKey:"2026-12-18",aiEnabled:true,tasks:[{text}]});
test("project selection follows author, excludes fitness, past and future snapshots",()=>{
  const m=model("김성민","쇼룸","(주)비욘드컴퍼니");
  assert.equal(brief(m,src).id,"TBA-11");
  assert.equal(brief({...m,aiEnabled:false},src),null);
  assert.equal(brief({...m,dateKey:"2026-12-01"},src),null);
  assert.equal(desk({...m.employee,workplace:"피트니스"}),"");
  assert.equal(desk({...m.employee,mappedEmployeeId:"beyond-shared-manager"}),"");
  assert.equal(desk({id:"profile-user",mappedEmployeeId:"bangju-finance-manager",org:"방주"}),"cash");
  const wb=brief(model("추소영","중복 배정","비욘드컴퍼니"),src);
  assert.match(wb.basis,/과거 자료.*당시 좌석 중복 배정/);
  assert.equal(brief(model("추소영","상담","비욘드컴퍼니"),src).id,"chat");
});
test("source projection removes private rows and completed tasks",()=>{
  const data=project({queries:{work:{source:{title:"2026-12-17"},rows:[{id:"TBA-01",next:"private"},{id:"TBA-02",state:"완료",next:"x"},{id:"other",next:"secret"}]}}},
    {generatedDateKst:"2026-12-16",dataQuality:{duplicateActiveSeatAssignments:[{name:"secret"}]},contracts:{},communication:{chatThreads:{}},totals:{physicalSeats:{}}});
  assert.deepEqual(data,{tba:{date:"2026-12-17",keys:["TBA-01"]},workbase:{date:"2026-12-16",keys:["seat"]}});
});
test("count people once across activities and keep diary text out of copy",()=>{
  const logs=[{tasks:[{text:"secret 지급",status:"지원필요"},{text:"정산",status:"완료"},{text:"전표",status:"위임"},{text:"청구",status:"취소"},{text:"마감",reportCarryoverSourceDate:"2026-11-01"}]},
    {reportText:"secret 은행",schedule:[{text:"입금"}]},{}];
  assert.deepEqual(summarize(logs),{people:2,financePeople:2,total:3,done:1,money:3,open:2,proof:1,deadline:0,help:1,blocked:0,delegated:1});
  for(const [name,pattern] of [["강정훈",/지원 요청 1건/],["김경희",/정산 미완료 1건/],["이소미",/위임 1건/]]){
    const m=model(name,"결산 마감");
    const deskBrief=brief(m,src,{logs,label:"<b>"});
    const html=notes.render({...m,deskBrief});
    assert.match(html,pattern);
    assert.ok(html.includes("&lt;b&gt;")&&!html.includes("secret"));
    assert.equal((html.match(/<svg/g)||[]).length,3);
    assert.equal(notes.render({...m,deskBrief,aiEnabled:false}),"");
  }
});
test("Workbase shortcut stays in the shared office briefing only",()=>{
  for (const name of ["추소영","김성민","강정훈","김경희","이소미"]) {
    const m=model(name,"상담",["추소영","김성민"].includes(name)?"비욘드컴퍼니":"방주");
    m.deskBrief=brief(m,src);
    assert.equal(notes.render(m).includes('href="https://work-base.kr/mainpage" target="_blank" rel="noopener noreferrer"'),name==="추소영");
    assert.ok(!notes.render({...m,aiEnabled:false}).includes("work-base.kr"));
  }
});
test("a flagged task drives the weekday edition without disclosing its text",()=>{
  const m={...model("추소영","상담","비욘드컴퍼니"),dateKey:"2026-12-17"};
  m.tasks.push({text:"비공개 좌석 중복 배정",status:"보류"});
  m.deskBrief=brief(m,src);
  const html=notes.render(m);
  assert.match(html,/빈 의자에도 계약이 있다/);
  assert.match(html,/가상 사례/);
  assert.match(html,/과거 자료/);
  assert.equal(html.split("오늘 한 가지").length,2);
  assert.ok(!html.includes("비공개"));
  m.tasks[1].status="완료";
  assert.equal(brief(m,src).id,"chat");
});
test("no unrelated illustration when only a technical task matches",()=>{
  const m=model("김성민","특허 출원","비욘드컴퍼니");
  m.deskBrief=brief(m,src);
  assert.equal(m.deskBrief.id,"TBA-05");
  const html=notes.render(m);
  assert.match(html,/출원/);
  assert.doesNotMatch(html,/data-comic-sheet/);
});
