const test = require("node:test");
const assert = require("node:assert/strict");
const {WorkbaseLive} = require("../lib/workbase-live");
const {sign,verify,project,bridge} = require("../api/_lib/workbase");
const date = new Date(Date.now()+32400000).toISOString().slice(0,10);
const sample={date,time:"09:45",occupied:15,total:20,renew:2,expired:0,unmatched:0,conflicts:0};
test("reject expired or spoofed proof",()=>{
  const now=Date.now(), id=now+"."+"b".repeat(32), proof=id+"."+sign(id,"test");
  assert.ok(verify(proof,"test",now));
  assert.ok(!verify(proof,"bad",now));
  assert.ok(!verify(proof,"test",now+30000));
  assert.ok(!verify("", "test",now));
});
test("only current counts survive projection",()=>{
  assert.deepEqual(project({...sample,customer:"private"}),sample);
  for(const invalid of [{total:null},{renew:-1},{occupied:21},{date:"2000-01-01"}])
    assert.throws(()=>project({...sample,...invalid}));
});
test("conflicting inventory suppresses vacancy",()=>{
  assert.match(WorkbaseLive.brief(sample).title,/75.0%/);
  assert.doesNotMatch(WorkbaseLive.brief({...sample,conflicts:1}).title,/공실/);
});
test("coalesce, reject stale or failed results, clear on logout",async()=>{
  let calls=0;
  const live=WorkbaseLive.create(async()=>{calls++;return sample;});
  await Promise.all([live.load(date),live.load(date)]);
  assert.equal(calls,1);
  assert.ok(live.peek(date));
  assert.equal(live.peek(date+"other"),null);
  live.clear();
  assert.equal(live.peek(date),null);
  assert.equal(await live.load("2000-01-01"),null);
  assert.equal(await WorkbaseLive.create(async()=>{throw Error()}).load(date),null);
});
test("only confirmed approved accounts, no bearer forwarded",async t=>{
  const src=require("node:fs").readFileSync("app.js","utf8");
  const email=src.match(/"([^"\n]+@[^"\n]+)": \{[^}]*name: "추소영"/)[1];
  const saved=process.env.WORKBASE_BRIDGE_SECRET;
  process.env.WORKBASE_BRIDGE_SECRET="test";
  t.after(()=>{if(saved)process.env.WORKBASE_BRIDGE_SECRET=saved;else delete process.env.WORKBASE_BRIDGE_SECRET;});
  const user={email,email_confirmed_at:"test",id:"test"};
  const req={headers:{authorization:"Bearer fake"},query:{bridge:"workbase"}};
  const res={status(n){this.code=n;return this;},end(){},json(value){this.value=value;}};
  let approved=false;
  t.mock.method(global,"fetch",async(url,opts)=>{
    if(url.startsWith("https://work-base.kr/")){
      assert.deepEqual(Object.keys(opts.headers),["x-worklog-proof"]);
      assert.ok(verify(opts.headers["x-worklog-proof"],"test",Date.now()));
      return Response.json(sample);
    }
    return Response.json([{approval_status:approved?"approved":"pending"}]);
  });
  for(const person of [{...user,email:"outsider@example.org"},{...user,email_confirmed_at:null},user]){
    await bridge(req,res,person,"test","test");
    assert.equal(res.code,403);
  }
  approved=true;
  await bridge(req,res,user,"test","test");
  assert.deepEqual(res.value,sample);
});
test("verifier rejects repeated proof on the same instance",async t=>{
  const saved=process.env.WORKBASE_BRIDGE_SECRET;
  process.env.WORKBASE_BRIDGE_SECRET="test";
  t.after(()=>{if(saved)process.env.WORKBASE_BRIDGE_SECRET=saved;else delete process.env.WORKBASE_BRIDGE_SECRET;});
  const id=Date.now()+"."+"a".repeat(32);
  const req={query:{bridge:"verify"},headers:{"x-worklog-proof":id+"."+sign(id,"test")}};
  const res={status(n){this.code=n;return this;},end(){}};
  await bridge(req,res);
  assert.equal(res.code,204);
  await bridge(req,res);
  assert.equal(res.code,403);
});
