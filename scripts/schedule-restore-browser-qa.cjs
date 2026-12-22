const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
(async () => {
  const browser = await chromium.launch({
    executablePath:
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  try {
    for (const width of [390, 820, 1440]) {
      for (const employeeId of [
        "bangju-finance-assistant",
        "bangju-finance-manager",
        "bangju-finance-kimkyunghee",
        "beyond-company-leader",
        "beyond-shared-manager",
        "beyond-fitness-manager",
        "fitness-info-moonseongae",
      ]) {
        const page = await browser.newPage({
          viewport: { width, height: 940 },
        });
        await page.route("**/*", (r) => {
          const u = new URL(r.request().url()),
            file = "." + u.pathname;
          return u.hostname === "localhost" &&
            fs.existsSync(file) &&
            fs.statSync(file).isFile()
            ? r.fulfill({ path: file })
            : r.abort();
        });
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.goto("http://localhost/index.html");
        const result = await page.evaluate(
          (employeeId) =>
            window.eval(`(()=>{
const id="${employeeId}";
const emp=employees.find(e=>e.id===id);
authState.user={id:"local",email:"qa@example.com"};
state.profile={...defaultProfile,...emp,authUserId:"local",mappedEmployeeId:id,email:"qa@example.com",workplace:id.includes("fitness")?"비욘드 피트니스":"본사",approvalStatus:"approved",accessPreset:"employee",permissions:{}};
if(emp.email)authState.user.email=state.profile.email=emp.email;
if(id==="beyond-fitness-manager"){authState.user.email=state.profile.email=activeFitnessManagerEmail;state.profile.accessPreset="site_manager";}
todayKey="2026-12-21";state.selectedDateKey=todayKey;state.selectedEmployeeId=id;normalizeState();
state.employeeLogs["2026-12-18"]={[id]:{employeeId:id,tasks:[null,{text:"자료 점검",priority:"B",status:"미완료"}],schedule:[]}};
const fitness=id.includes("fitness");
state.fitnessCalendarMode="month";
todayPageMode="week";
state.selectedEmployeeId="profile-user";
resetWorklogLaunchToOwnProfile();
switchView(getInitialLandingView(),{skipRemoteRefresh:true});
const log=getSelectedLog(), list=document.getElementById(fitness?"fitnessAppointmentList":"worklogAppointmentList");
const startup=[activeView,state.selectedEmployeeId,fitness?state.fitnessCalendarMode:todayPageMode,list.offsetHeight,list.querySelectorAll("[data-schedule-time]").length,canEditCurrentWorklog(activeView)];
log.workHoursOverride="08:00-18:00";log.scheduleUnit="60";renderEntries();
const rows=()=>list.querySelectorAll("[data-schedule-time]").length;
const initial=rows();
const visible=list.offsetHeight>0 && !!list.querySelector(fitness?".fitness-appointment-summary":"input:not(:disabled)");
scheduleRemoteSave=()=>{};
document.getElementById(fitness?"fitnessScheduleUnitButton":"scheduleUnitButton").click();
const half=rows();
const prior={tasks:[null,{id:"a",text:"검토"}]};
const lineage=getEmployeeWorklogTaskLineage({carryoverForkFrom:"2026-12-18:a"}, "2026-12-21",0,{"2026-12-18":prior});
log.workHoursOverride="휴무";
log.clockIn="";
log.schedule=[];
(fitness?renderFitnessAppointments:renderWorklogAppointments)(log);
return {id,startup,selected:log.employeeId,initial,visible,half,editable:canEditCurrentWorklog(activeView),hint:list.textContent.includes("+시간"),key:lineage.key};
})()`),
          employeeId,
        );
        const [view, selected, mode, height, rows, editable] = result.startup;
        assert.equal(view, employeeId.includes("fitness") ? "fitness-log" : employeeId.startsWith("bangju") ? "bangju-log" : "beyond-log");
        assert.deepEqual([selected, mode, editable], [employeeId, "daily", true]);
        assert.ok(height > 0 && rows > 0);
        assert.equal(result.selected, employeeId);
        assert.ok(
          result.visible &&
            result.editable &&
            result.initial === 11 &&
            result.half === 21 &&
            result.hint,
          JSON.stringify(result),
        );
        console.log(width, result.id, "PASS");

        assert.equal(result.key, "2026-12-18:a");
        const reopened = await page.evaluate(() => window.eval(`(() => {
          state.selectedEmployeeId = "profile-user";
          state.fitnessCalendarMode = "month";
          todayPageMode = "week";
          document.querySelector('[data-menu-view="worklog"]').click();
          return [state.selectedEmployeeId, activeView === "fitness-log" ? state.fitnessCalendarMode : todayPageMode, canEditCurrentWorklog(activeView)];
        })()`));
        assert.deepEqual(reopened, [employeeId, "daily", true]);
        assert.deepEqual(errors, []);
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
