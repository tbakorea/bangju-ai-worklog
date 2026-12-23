const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const server = require("node:child_process").spawn(
  "python3",
  ["-m", "http.server", "8897", "--bind", "127.0.0.1"],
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
        r.request().url().startsWith("http://127.0.0.1:8897/")
          ? r.continue()
          : r.abort(),
      );
      await page.goto("http://127.0.0.1:8897/");
      const run = (code) => page.evaluate((src) => window.eval(src), code);
      // No backend. An unsuccessful directory read must not loop and starve clicks.
      await run(`(() => {
        const email = [...controlTowerEmails][0];
        authState.user = {id: "qa-owner", email};
        state.profile = {...defaultProfile, email, role:"대표", approvalStatus:"approved"};
        authState.approvalRows = [{id:"qa-new", email:"new@example.com", name:"신규직원", role:"사원", org:"(주)방주", approval_status:"approved"}];
        normalizeState();
        state.worklogOverviewScope="fitness";
        switchView("executive");
        document.querySelector('.worklog-tabs [data-view="worklog"]').click();
      })()`);
      await page.waitForTimeout(400);
      assert.deepEqual(await run("[activeView,getActiveWorklogOverviewScope()]"), ["worklog-overview","all"]);
      await run('switchView("executive")');
      await page.click("#executiveMenuButton");
      await page.click('[data-menu-view="worklog"]');
      assert.equal(await run("activeView"), "worklog-overview");
      await run('document.querySelectorAll("dialog[open]").forEach(d=>d.close())');
      const listDate = await run("getActiveDateKey()");
      await page.locator('.overview-person-row:has([data-overview-employee="bangju-finance-kimkyunghee"]) strong').first().click();
      assert.equal(await run("state.selectedEmployeeId"), "bangju-finance-kimkyunghee");
      await run("moveSelectedDate(-1, false)");
      assert.notEqual(await run("getActiveDateKey()"), listDate);
      await page.click("#returnToWorklogOverviewButton");
      assert.equal(await run("getActiveDateKey()"), listDate);
      for (const [id, view] of [
        ["profile-qa-new", "bangju-log"],
        ["bangju-finance-kimkyunghee", "bangju-log"],
        ["beyond-shared-manager", "beyond-log"],
        ["fitness-info-moonseongae", "fitness-log"],
        ["beyond-fitness-manager", "fitness-log"],
      ]) {
        for (const path of ["overview", "staff"]) {
          await run('todayPageMode="week";state.fitnessCalendarMode="month"');
          if (path === "staff") {
            await run(`switchView("staff");openStaffDetail("${id}")`);
            await page.click(`[data-staff-open-worklog="${id}"]`);
          } else {
            await page.locator(`[data-overview-employee="${id}"]:visible`).last().click();
          }
          if (path === "overview") {
            // Replay an older device's snapshot while viewing a different employee.
            await run(`(async () => {
              const supabaseClient = {
                from(){return this}, select(){return this}, eq(){return this},
                order(){return this}, limit(){return this},
                maybeSingle(){return {data:{state:{selectedEmployeeId:"profile-user"}}}}
              };
              const shouldDeferRepresentativeControlData = () => true;
              const loadLatestRemoteSiteWeatherSettings = () => null;
              const loadSharedSiteWeatherSettings = () => null;
              const loadRemoteExecutiveCarryoverContext = () => null;
              const loadVisibleStaffWorklogsForDate = () => false;
              await eval("(" + loadRemoteWorklogForActiveDate.toString() + ")")();
            })()`);
          }
          assert.deepEqual(await run(`[activeView,state.selectedEmployeeId,
            activeView==="fitness-log" ? state.fitnessCalendarMode : todayPageMode,
            activeView==="fitness-log" ? state.fitnessLogPageId : state.selectedEmployeeId,
            canEditCurrentWorklog(activeView)]`), [view,id,"daily",id,false], path+" "+id);
          await page.click(view === "fitness-log" ? "#returnToFitnessWorklogOverviewButton" : "#returnToWorklogOverviewButton");
          assert.equal(await run("activeView"), "worklog-overview");
        }
      }
      assert.deepEqual(errors, []);
      console.log(width, "OK");
      await page.close();
    }
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch(e=>{console.error(e);process.exitCode=1});
