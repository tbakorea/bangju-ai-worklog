const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const server = require("node:child_process").spawn(
  "python3",
  ["-m", "http.server", "18867", "--bind", "127.0.0.1"],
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
        r.request().url().startsWith("http://127.0.0.1:18867/")
          ? r.continue()
          : r.abort(),
      );
      await page.goto("http://127.0.0.1:18867/");
      const run = (code) => page.evaluate((src) => window.eval(src), code);
      await run(`(()=>{const id="qa-fitness";
   state.profile={...defaultProfile,authUserId:id,name:'박주홍',nickname:'박주홍',email:activeFitnessManagerEmail,role:'센터장',org:'비욘드 피트니스',workplace:'비욘드 피트니스',approvalStatus:'approved',permissions:{},accessPreset:'site_manager'};authState.user={id,email:activeFitnessManagerEmail};
   normalizeState();switchView('fitness-log');state.fitnessWritableEmployeeId='beyond-fitness-manager';state.selectedEmployeeId='beyond-fitness-manager';state.fitnessLogPageId='beyond-fitness-manager';state.fitnessLogPage=1;
   const fitnessLog=getSelectedLog();fitnessLog.clockIn='16:00';fitnessLog.tasks=[{...createWorklogTask('B'),text:'수업 준비 점검',status:'지원필요'}];fitnessLog.schedule=Array.from({length:5},(_,i)=>({time:(10+i)+":00",text:"유료PT 수업",type:"유료PT"})); syncFitnessOpsFromSchedule(fitnessLog);
    renderEntries();})()`);
      await page.click("#fitnessOpsSummaryButton");
      const field = page.locator('[data-fitness-field="ptRegular"]');
      const cell = page.locator('.count-cell:has([data-fitness-field="ptRegular"])');
      assert.equal(await field.inputValue(), "5");
      await field.fill("4");
      assert.equal(await run("Number(getSelectedLog().fitnessOps.ptRegular)"), 4);
      assert.match(await page.innerText("#opsCheck"), /5→4/);
      await cell.locator("[data-add]").click();
      assert.equal(await field.inputValue(), "5");
      await cell.locator("[data-add]").click();
      assert.equal(await run("Number(getSelectedLog().fitnessOps.ptRegular)"), 6);
      await cell.locator("[data-auto]").click();
      assert.equal(await run("Number(getSelectedLog().fitnessOps.ptRegular)"), 5);
      assert.ok(!await run("getSelectedLog().fitnessOpsManual.ptRegular"));
      assert.ok(await run("document.documentElement.scrollWidth <= innerWidth"));
      assert.deepEqual(errors, []);
      console.log(width, "passed");
      await page.close();
    }
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
