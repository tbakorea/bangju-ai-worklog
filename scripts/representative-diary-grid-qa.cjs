const { webkit, devices } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");
(async () => {
  const browser = await webkit.launch();
  try {
    for (const device of ["iPhone SE", "iPhone 13", "iPhone 13 Pro Max"]) {
      const page = await browser.newPage({
        ...devices[device],
        timezoneId: "Asia/Seoul",
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/*", (r) => {
        const u = new URL(r.request().url()),
          path = "." + u.pathname;
        return u.hostname === "localhost" &&
          fs.existsSync(path) &&
          fs.statSync(path).isFile()
          ? r.fulfill({ path })
          : r.abort();
      });
      await page.clock.setFixedTime(new Date("2026-12-21T05:40:00Z"));
      await page.goto("http://localhost/index.html");
      const run = (src) => page.evaluate((s) => window.eval(s), src);
      await run(`(()=>{
 const email=[...controlTowerEmails][0];
 authState.user={id:"qa-owner",email};
 state.profile={...defaultProfile,email,role:"대표",approvalStatus:"approved"};
 const id="bangju-finance-assistant";
 state.employeeLogs["2026-12-18"]={[id]:{employeeId:id,tasks:Array.from({length:44},(_,i)=>({id:"prior-"+i,text:"이전 업무 "+i,status:"미완료",priority:"A"})),schedule:[]}};
 state.employeeLogs[todayKey]={[id]:{employeeId:id,tasks:[],schedule:[],scheduleUnit:"60",workHoursOverride:"08:00-18:00"}};
 normalizeState();switchView("worklog-overview");
 })()`);
      await page
        .locator('[data-overview-employee="bangju-finance-assistant"]:visible')
        .last()
        .click({ timeout: 4000 });
      const tasks = page.locator("#worklogTaskBoard .worklog-task-list > .worklog-task-row");
      const slots = page.locator(
        "#worklogAppointmentList [data-schedule-time]",
      );
      assert.equal(await tasks.count(), 3);
      assert.ok(await tasks.first().isVisible());
      assert.equal(await slots.count(), 11);
      assert.ok(await slots.first().isVisible());
      assert.equal(await run("canEditCurrentWorklog()"), false);
      assert.equal(
        await page
          .locator(
            "#worklogTaskBoard .task-text-input:enabled,#worklogAppointmentList .schedule-text-input:enabled",
          )
          .count(),
        0,
      );
      await run("openWorklogReportSheet()");
      const preview = page.locator("#worklogReportPreview");
      const blanks = preview.locator("[data-blank-task]");
      const times = preview.locator(
        ".worklog-report-schedule-section tbody tr",
      );
      assert.equal(await blanks.count(), 5);
      assert.equal(await times.count(), 11);
      assert.ok(await times.last().isVisible());
      assert.ok((await blanks.first().boundingBox()).height > 0);
      const counts = () =>
        run(
          "(()=>{const m=buildWorklogDailyReportModel();return [m.taskCount,m.schedule.length,m.evidenceCount,m.backlogCount]})()",
        );
      assert.deepEqual(await counts(), [0, 0, 0, 44]);
      await run(`(()=>{
 const log=getSelectedLog();log.scheduleUnit="30";
 log.tasks[0].text="정산 검토";
 log.schedule[1].items=[{text:"자료 확인",type:"업무"}];
 renderOpenWorklogReport();
 })()`);
      assert.deepEqual(await counts(), [1, 1, 1, 44]);
      assert.equal(await blanks.count(), 4);
      assert.equal(await times.count(), 21);
      assert.ok((await times.nth(2).innerText()).includes("자료 확인"));
      await run(
        'getSelectedLog().workHoursOverride="휴무";getSelectedLog().schedule=[];renderOpenWorklogReport()',
      );
      assert.equal(await times.count(), 1);
      assert.ok((await times.first().innerText()).includes("표시할 시간대"));
      assert.deepEqual(errors, []);
      console.log(device, "PASS");
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
