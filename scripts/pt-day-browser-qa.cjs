const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const server = require("node:child_process").spawn(
  "python3",
  ["-m", "http.server", "8874", "--bind", "127.0.0.1"],
  { stdio: "ignore" },
);
(async () => {
  let browser;
  try {
    await new Promise((r) => setTimeout(r, 500));
    browser = await chromium.launch({
      executablePath:
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    });
    for (const width of [390, 820, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 860 } });
      page.setDefaultTimeout(3500);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/*", (r) =>
        r.request().url().startsWith("http://127.0.0.1:8874/")
          ? r.continue()
          : r.abort(),
      );
      await page.goto("http://127.0.0.1:8874/");
      const run = (code) => page.evaluate((src) => window.eval(src), code);
      await run(`(()=>{
        const id="qa-fitness";
        state.profile={...defaultProfile,authUserId:id,name:"테스트",nickname:"테스트",email:activeFitnessManagerEmail,role:"센터장",org:"비욘드 피트니스",workplace:"비욘드 피트니스",approvalStatus:"approved",permissions:{},accessPreset:"site_manager"};
        authState.user={id,email:activeFitnessManagerEmail};
        normalizeState();switchView("fitness-log");
        state.fitnessWritableEmployeeId=state.selectedEmployeeId=state.fitnessLogPageId="beyond-fitness-manager";
        state.fitnessLogPage=1;
        const day=getActiveDateKey();
        const event={id:"test",trainer_profile_id:id,trainer_employee_id:"beyond-fitness-manager",trainer_name:"테스트",session_type:"paid",member_name:"회원A",status:"scheduled",scheduled_at:buildKstScheduleIso(day,"06:30"),updated_at:"v1"};
        const rows=[event,{...event,id:"other",trainer_profile_id:"another",member_name:"타인"}];
        const log=getSelectedLog();
        log.manualScheduleSlots=["06:30"];normalizeEmployeeLogRows(log,day);
        log.schedule.find(e=>e.time==="06:30").items=[createScheduleItem("개인 업무","업무")];
        authState.dagymPtScheduleMonthCache.set(day.slice(0,7),{rows,loadedAt:Date.now()});
        applyDagymPtScheduleMonth(rows,day);applyDagymPtScheduleMonth(rows,day);
        authState.session={access_token:"fixture"};
        renderEntries();
        document.querySelectorAll("dialog[open]").forEach(d=>d.close());
      })()`);
      const slot = page.locator('#fitnessAppointmentList [data-schedule-time="06:30"] .fitness-appointment-summary');
      const original = await slot.innerText();
      assert.match(original,/개인 업무/);
      assert.equal(original.split("회원A").length,2);
      assert.doesNotMatch(original,/타인/);
      const day=await run("getActiveDateKey()");
      const next=await run("getNextDateKey(getActiveDateKey())");
      let fail=true;
      await page.route("**/api/dagym-monthly-schedule",async route=>{
        const body=route.request().postDataJSON();
        if(fail){fail=false;return route.fulfill({status:503,json:{error:"offline"}})}
        const move=body.status==="postponed";
        const source=day+"T06:30:00+09:00";
        await route.fulfill({json:{ok:true,event:{id:body.id,status:body.status,source_scheduled_at:source,
          scheduled_at:move?next+"T14:15:00+09:00":source,postponed_to:move?next:null,member_name:"회원A",session_type:"paid",updated_at:"v2"}}});
      });
      await slot.click();
      const select=page.locator("#fitnessScheduleExisting [data-dagym-class-id] select");
      for(const [status,expected,total] of [["completed","scheduled",""],["completed","completed","1"],["no-show","no-show","1"],["cancelled","cancelled",""]]){
        await select.selectOption(status);
        await page.waitForFunction(s=>window.eval("!pendingPtUpdates.size") && document.querySelector("#fitnessScheduleExisting select")?.value===s,expected);
        assert.equal(await run("getSelectedLog().fitnessOps.ptRegular"),total);
      }
      await select.selectOption("postponed");
      const form=page.locator("#fitnessScheduleExisting [data-pt-move]");
      await form.locator("[type=date]").fill(next);
      await form.locator("[type=time]").fill("14:15");
      await form.locator("button").click();
      await page.waitForFunction(()=>window.eval("!pendingPtUpdates.size"));
      assert.match(await slot.innerText(),/연기/);
      assert.equal(await run(`getEmployeeLogForDate("beyond-fitness-manager","${next}").schedule.find(e=>e.time==="14:15")?.items[0].dagymStatus`),"scheduled");
      assert.deepEqual(errors,[]);
      console.log(width,"OK");
      await page.close();
    }
  } finally {await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
