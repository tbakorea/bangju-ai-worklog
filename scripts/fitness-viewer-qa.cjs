const { chromium, webkit } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
async function run(engine, width) {
  const b = await engine.launch(
    engine === chromium && process.platform === "darwin"
      ? {
          executablePath:
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        }
      : {},
  );
  try {
    const p = await b.newPage({
      viewport: { width, height: 850 },
      isMobile: width < 760,
      hasTouch: width < 760,
      timezoneId: "Asia/Seoul",
      serviceWorkers: "block",
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(5000);
    await p.route("**/*", (r) => {
      const url = new URL(r.request().url()),
        file = (process.env.FITNESS_BASE || ".") + url.pathname;
      if (
        url.hostname !== "localhost" ||
        !fs.existsSync(file) ||
        !fs.statSync(file).isFile()
      )
        return r.abort();
      if (url.pathname === "/app.js")
        return r.fulfill({
          contentType: "text/javascript",
          body: fs
            .readFileSync(file, "utf8")
            .replace(
              /const controlTowerEmails = new Set\(.*?\);/,
              'const controlTowerEmails = new Set(["owner@example.invalid"]);',
            ),
        });
      return r.fulfill({ path: file });
    });
    await p.addInitScript(() => {
      const profile = {
        id: "qa",
        email: "owner@example.invalid",
        name: "가상 대표",
        role: "대표",
        org: "(주)방주",
        approval_status: "approved",
        worklog_status: "active",
      };
      const session = {
        user: { id: "qa", email: profile.email },
        access_token: "fixture",
      };
      localStorage.setItem("daily-desk.20261219.qa", "1");
      localStorage.setItem("beyond.welcome.qa", "2026-12-29");
      window.supabase = {
        createClient: () => ({
          auth: {
            getSession: async () => ({ data: { session } }),
            onAuthStateChange: () => {},
          },
          rpc: async () => ({ data: [] }),
          from(table) {
            const q = new Proxy(
              {},
              {
                get(_, k) {
                  if (k === "insert") return (row) => { window.inserts.push(row); return q; };
                  if (k === "range") return async () => ({data:window.periodRows||[]});
                  if (k === "then") return (resolve) => resolve({ data: window.existing || [] });
                  if (k === "maybeSingle" || k === "single")
                    return async () => ({
                      data: table === "profiles" ? profile : window.insertResult || null,
                      error: window.insertError,
                    });
                  return () => q;
                },
              },
            );
            return q;
          },
        }),
      };
    });
    await p.clock.setFixedTime(new Date("2026-12-29T12:46:00Z"));
    await p.goto("http://localhost/index.html");
    await p.waitForFunction(
      () => typeof activeView !== "undefined" && activeView === "executive",
    );
    await p.evaluate(() => switchView("worklog-overview"));
    const entry = p
      .locator('[data-overview-employee="beyond-fitness-manager"]:visible')
      .first();
    const activate = (locator) => width < 760 ? locator.tap() : locator.click();
    await activate(entry);
    const btn = p.locator("#fitnessOpsSummaryButton");
    await btn.waitFor();
    await p.evaluate(() => {
      const log = getSelectedLog();
      log.schedule = [
        { time: "09:00", items: [{ type: "SNS 홍보", text: "블로그 작성" }] },
      ];
      log.fitnessOpsManual = { consultation: true, customerNew: true };
      log.fitnessOps = { consultation: "7", customerNew: "0" };
      renderFitnessOperations(log);
    });
    await activate(btn);
    await p.waitForTimeout(450);
    const inspect = () =>
      p.evaluate(() =>
        [
          "#fitnessEditLockBanner",
          ".fitness-ops-section",
          "#fitnessOpsCloseButton",
          "#opsFields",
          ".fitness-log-task-panel",
        ].map((s) => {
          const n = document.querySelector(s);
          if (!n) return null;
          const r = n.getBoundingClientRect();
          return [
            s,
            Math.round(r.top),
            Math.round(r.bottom),
            n.scrollHeight,
            n.clientHeight,
            getComputedStyle(n).position,
          ];
        }),
      );
    const [banner, panel, close, fields, tasks] = await inspect();
    assert(
      panel[1] >= banner[2] &&
        panel[2] <= tasks[1] + 1 &&
        panel[3] <= panel[4] + 1,
    );
    assert(close[1] >= 0 && close[2] <= 850);
    const grid = p.locator("#opsFields .fitness-ops-grid");
    assert.equal(await grid.locator("input:visible,button:visible").count(), 0);
    assert.equal(await grid.locator(".ops-read-value:visible").count(), 13);
    const value = (key) =>
      grid
        .locator("label:has([data-fitness-field=" + key + "]) .ops-read-value")
        .textContent();
    assert.equal(await value("consultation"), "7건");
    assert.equal(await value("customerNew"), "0건");
    assert.equal(await value("inbound"), "—");
    assert.equal(await value("snsPromotion"), "1건");
    assert(await grid.evaluate((g) => g.scrollWidth <= g.clientWidth + 1));
    if (width === 390 && process.env.FITNESS_SHOT) {
      await p.waitForTimeout(3200);
      await grid.screenshot({ path: process.env.FITNESS_SHOT });
    }
    await p.locator("#fitnessOpsCloseButton").click();
    assert.equal(await btn.getAttribute("aria-expanded"), "false");
    assert(!(await grid.isVisible()));
    assert.equal(
      await p.locator("#fitnessAppointmentList button:enabled").count(),
      0,
    );
    await activate(btn);
    assert.equal(
      await p.locator(".fitness-ops-section").evaluate((n) => n.scrollTop),
      0,
    );
    await activate(p.locator("#fitnessLogNextPageButton"));
    assert(!(await grid.isVisible()));
    assert.equal(await btn.getAttribute("aria-expanded"), "false");
    const dates = await p.evaluate(() => {
      const keys = [getActiveDateKey()];
      for (const step of ["Prev", "Prev", "Next", "Next"]) {
        document.getElementById("fitness" + step + "DateButton").click();
        keys.push(getActiveDateKey());
      }
      return keys;
    });
    assert.deepEqual(dates, [29, 28, 27, 28, 29].map(day => "2026-12-" + day));
    await p.waitForTimeout(350);
    assert.equal(await p.evaluate(() => getActiveDateKey()), dates[0]);
    const period = await p.evaluate(async () => {
      const day = "2026-12-28";
      const roster = ["센터장","트레이너"].map((role,i)=>({
        id:"qa"+i,role,org:"비욘드 피트니스",workplace:"비욘드 피트니스",
        email:i?"trainer@example.invalid":activeFitnessManagerEmail,
        name:i?"황보동미":"박주홍",approval_status:"approved",worklog_status:"active",
      }));
      authState.approvalRowsLoaded=true;
      authState.approvalRows=roster;
      window.periodRows=roster.map((profile,i)=>{
        const id=i?"fitness-trainer-1":"beyond-fitness-manager";
        const fitnessOps=i?{ptRegular:"3",ptFree:"1",contractOther:"1"}:{ptRegular:"4",outbound:"23",consultation:"2"};
        return {profile,user_id:profile.id,log_date:day,ownerEmployeeId:id,ownerWorklogVersion:2,
          updated_at:day+"T11:00:00Z",ownerWorklog:{employeeId:id,clockIn:"06:00",clockOut:"24:00",
            schedule:Array.from({length:12},(_,j)=>({time:String(j+6).padStart(2,"0")+":00",items:[{type:"유료PT",text:"가상 수업"}]})),
            fitnessOps,fitnessOpsManual:Object.fromEntries(Object.keys(fitnessOps).map(k=>[k,true]))}};
      });
      periodBooks.clear();
      await loadPeriodBook("2026-12").ready;
      const entries=getFitnessReportLogEntries(day,true);
      const {rows}=summarizeFitnessReportRows(entries,day,true);
      const manager=entries.find(e=>e.employee.role==="센터장")?.employee;
      const count=getFitnessCalendarEntries({employee:manager},day).length;
      const result=rows.map(r=>[r.name,r.ptRegular,r.ptFree,r.outbound,r.contractOther]);
      const old=loadPeriodBook("2026-12");
      old.started-=61000;
      const fresh=loadPeriodBook("2026-12");
      const stable=fresh!==old && !periodMessage(fresh) && getFitnessCalendarEntries({employee:manager},day).length===12;
      await fresh.ready;
      return {result,count,stable};
    });
    assert(period.stable);
    assert.equal(period.count,12);
    assert.deepEqual(period.result.filter(r=>r[0]==="황보나린"),[["황보나린",3,1,0,1]]);
    assert.deepEqual(period.result.filter(r=>r[0]==="박주홍"),[["박주홍",4,0,23,0]]);
    const recovery = await p.evaluate(async () => {
      const sample=window.periodRows[0];
      const employeeId=sample.ownerEmployeeId;
      const userId=sample.user_id;
      authState.user={id:userId,email:sample.profile.email};
      state.profile={...sample.profile,authUserId:userId,approvalStatus:"approved"};
      const isolated=!periodLog({id:employeeId},sample.log_date);
      const savedAt=new Date().toISOString();
      const draft={employeeId,userId,dateKey:sample.log_date,savedAt,log:{...sample.ownerWorklog,updatedAt:savedAt}};
      const save=d=>writeInputDraftStore({[getInputDraftScopeKey(d)]:d});
      window.inserts=[];
      window.confirm=()=>true;
      save({...draft,userId:"other"});
      await checkFitnessDrafts();
      save({...draft,dateKey:"2026-12-23"});
      await checkFitnessDrafts();
      save(draft);
      window.existing=[{id:"original"}];
      await checkFitnessDrafts();
      window.existing=[];
      window.confirm=()=>false;
      await checkFitnessDrafts();
      const blocked=window.inserts.length;
      window.confirm=()=>true;
      window.insertError={code:"23505"};
      await checkFitnessDrafts();
      const kept=!!readInputDraft({employeeId,dateKey:sample.log_date});
      window.inserts=[];
      window.insertError=null;
      window.insertResult={id:"saved",updated_at:savedAt};
      await checkFitnessDrafts();
      await checkFitnessDrafts();
      const boundary=["23:59:59","00:00:00"].map((t,i)=>isWithinWorklogEditWindow("2026-12-27",new Date("2026-12-"+(29+i)+"T"+t+"+09:00")));
      return {isolated,blocked,kept,boundary,dates:window.inserts.map(x=>x.log_date)};
    });
    assert.deepEqual(recovery,{isolated:true,blocked:0,kept:true,boundary:[true,false],dates:["2026-12-28"]});
    assert.deepEqual(errors, []);
    console.log(engine.name(), width, "passed");
  } finally {
    await b.close();
  }
}
(async () => {
  for (const [engine, width] of [
    [webkit, 390],
    [webkit, 320],
    [webkit, 768],
    [chromium, 1280],
  ])
    await run(engine, width);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
