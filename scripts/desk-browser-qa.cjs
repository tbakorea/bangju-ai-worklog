const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const server = require("node:child_process").spawn(
  "python3",
  ["-m", "http.server", "8893", "--bind", "127.0.0.1"],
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
        r.request().url().startsWith("http://127.0.0.1:8893/")
          ? r.continue()
          : r.abort(),
      );
      await page.goto("http://127.0.0.1:8893/");
      const run = (code) => page.evaluate((src) => window.eval(src), code);
      const shot = async (name) => {
        assert.ok(
          await run(
            "dailyDesk.open && dailyDesk.scrollWidth<=dailyDesk.clientWidth+1",
          ),
        );
        await page.screenshot({ path: "/tmp/desk-" + name + width + ".png" });
      };
      await run(`(()=>{
   const id='11111111-1111-4111-8111-111111111111';authState.user={id,email:'onse2@naver.com'};authState.session=null;
   state.profile={...defaultProfile,authUserId:id,name:'김경희',nickname:'김경희',email:'onse2@naver.com',role:'차장',org:'(주)방주',workplace:'재무',approvalStatus:'approved',permissions:{},accessPreset:'employee'};
   normalizeState();switchView('bangju-log');state.selectedDateKey=todayKey;state.selectedEmployeeId='bangju-finance-kimkyunghee';
    const log=getSelectedLog(); log.tasks=[];log.schedule=[];log.report="기존 보고";renderEntries();DailyDesk.welcome();
    })()`);
      await shot("welcome");
      await page.click("[data-go]");
      assert.equal(await run("DailyDesk.welcome()"), false);
      await page.click("#worklogSmartNextAction [data-quick]");
      if (width === 390) {
        const png = await run(
          '(()=>{const c=document.createElement("canvas");c.width=740;c.height=155;const ctx=c.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,740,155);ctx.fillStyle="black";ctx.font="56px sans-serif";ctx.fillText("업무 보고 자료 확인",36,100);return c.toDataURL().split(",")[1];})()',
        );
        await page.setInputFiles("[data-file]", {
          name: "printed.png",
          mimeType: "image/png",
          buffer: Buffer.from(png, "base64"),
        });
        await page.waitForFunction(
          () => !document.querySelector("[data-photo]").disabled,
          null,
          { timeout: 30000 },
        );
        assert.match(
          (await page.inputValue("[data-source]")).replace(/\s/g, ""),
          /업무보고/,
        );
      }
      await page.fill(
        "#dailyDesk textarea",
        "자료 검토\n10:30 현장 확인\n성과 상담 2건\n내일 계약 검토",
      );
      await page.click("[data-preview]");
      await shot("input");
      await page.click("[data-save]");
      assert.ok(
        await run(
          'getSelectedLog().tasks.some(t=>t.text==="자료 검토") && getSelectedLog().report==="기존 보고\\n[성과] 상담 2건\\n[내일] 계약 검토" && getSelectedLog().schedule.some(r=>r.time==="10:30"&&r.text.includes("현장 확인"))',
        ),
      );
      await page.click("#worklogSmartNextAction [data-quick]");
      await page.fill("#dailyDesk textarea", "자료 검토\n10:30 충돌");
      await page.click("[data-preview]");
      await page.click("[data-save]");
      assert.match(await page.innerText("#dailyDesk [role=alert]"), /일정/);
      await run(
        'state.selectedEmployeeId="bangju-finance-assistant";dailyDesk.querySelector("[data-save]").click()',
      );
      assert.ok(await run("!dailyDesk.open"));
      await run(`(()=>{const id="qa-fitness";
   state.profile={...defaultProfile,authUserId:id,name:'박주홍',nickname:'박주홍',email:activeFitnessManagerEmail,role:'센터장',org:'비욘드 피트니스',workplace:'비욘드 피트니스',approvalStatus:'approved',permissions:{},accessPreset:'site_manager'};authState.user={id,email:activeFitnessManagerEmail};
   normalizeState();switchView('fitness-log');state.fitnessWritableEmployeeId='beyond-fitness-manager';state.selectedEmployeeId='beyond-fitness-manager';state.fitnessLogPageId='beyond-fitness-manager';state.fitnessLogPage=1;
   const fitnessLog=getSelectedLog();fitnessLog.clockIn='16:00';fitnessLog.tasks=[{...createWorklogTask('B'),text:'수업 준비 점검',status:'지원필요'}];fitnessLog.schedule=[];
    renderEntries();})()`);
      await page.click("#fitnessSmartNextAction [data-quick]");
      await page.fill("[data-source]", "15:30 수업 준비\n성과 수업 점검");
      await page.click("[data-preview]");
      await page.click("[data-save]");
      assert.ok(
        await run(
          'getSelectedLog().report.includes("수업 점검") && getSelectedLog().schedule.some(r=>r.time==="15:30" && r.text.includes("수업 준비"))',
        ),
      );
      await page.click("#fitnessSmartNextAction [data-wrap]");
      assert.equal((await page.inputValue("[data-source]")).split("수업 준비 점검").length,2);
      await shot("wrap");
      await page.click("[data-close]");
      await run(`(()=>{
      const email=[...controlTowerEmails][0];authState.user={id:"qa-owner",email};
      state.profile={...defaultProfile,email,role:"대표",approvalStatus:"approved"};normalizeState();
      switchView("control");renderPulse("control");
    })()`);
      await page.click("#controlPulse [data-desk]");
      await shot("manager");
      await run('authState.session={access_token:"qa"}');
      let payload;
      await page.route("**/api/operations-insight", (r) => {
        payload = r.request().postDataJSON();
        return r.fulfill({ json: { result: { answer: "운영 제안" } } });
      });
      await page.fill("#dailyDesk textarea", "오늘 완료율은?");
      await page.click("[data-ask]");
      await page.waitForSelector("[data-answer]:has-text('운영 제안')");
      assert.ok(!JSON.stringify(payload).includes("수업 준비"));
      await page.click("[data-tab=week]");
      assert.equal(await page.locator(".desk-trend").count(), 7);
      const agenda=await page.textContent("#dailyDesk [data-alerts]");
      assert.ok(agenda.includes("수업 준비 점검") && !agenda.includes("\\n"));
      await page.click("[data-tab=find]");
      await page.fill("#dailyDesk input", "수업 준비");
      assert.match(await page.innerText("[data-results]"), /수업 준비/);
      await page.click("[data-tab=calc]");
      await page.fill(".desk-grid label:nth-child(2) input", "29000000");
      await page.fill(".desk-grid label:nth-child(3) input", "10");
      assert.match(await page.innerText("#dailyDesk article"), /1,100,000/);
      await run("authState.user=null;DailyDesk.check()");
      assert.equal(await run("dailyDesk.open"), false);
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
