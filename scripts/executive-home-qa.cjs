const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const server = require("node:child_process").spawn(
  "python3",
  ["-m", "http.server", "18904", "--bind", "127.0.0.1"],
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
    for (const width of [390, 820, 1440, 320]) {
      const page = await browser.newPage({ viewport: { width, height: 860 } });
      page.setDefaultTimeout(3500);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/*", (r) =>
        r.request().url().startsWith("http://127.0.0.1:18904/")
          ? r.continue()
          : r.abort(),
      );
      await page.goto("http://127.0.0.1:18904/");
      const run = (code) => page.evaluate((src) => window.eval(src), code);
      // Only local, synthetic records are used.
      await run(`(() => {
        const email = [...controlTowerEmails][0];
        authState.user = {id: "qa-owner", email};
        state.profile = {...defaultProfile, email, role:"대표", approvalStatus:"approved"};
        authState.approvalRows = [{id:"qa-new", email:"new@example.com", name:"신규직원", role:"사원", org:"(주)방주", approval_status:"approved"}];
        normalizeState();
        const ids = getWorklogOverviewGroups().flatMap(group => getOverviewGroupEmployeeEntries(group).map(row => row.employeeId));
        for (const id of ids.slice(0,5)) {
          const log = getEmployeeLogForDate(id, getActiveDateKey());
          log.tasks[0].text="점검"; log.tasks[0].done=true; log.tasks[0].status="완료";
          log.tasks[1].text="회의";
        }
        switchView("executive");
        document.querySelectorAll("dialog[open]").forEach(d=>d.close());
      })() `);
      const shot=async name=>{
        await page.waitForTimeout(200);
        console.log(width,name,await run("[innerWidth,document.documentElement.scrollWidth,document.querySelector('.executive-hero').offsetHeight]"));
        if (process.env.SHOTS) await page.screenshot({path:'/tmp/exec-'+width+name+'.png'});
      };
      if (width <= 390) await run('document.body.classList.add("physical-phone-device")');
      await shot('home');
      assert.match(await page.innerText('#executivePulse .pulse-grid'), /5\s*\/\s*10건/);
      await page.click('#executiveMenuButton');
      assert.ok(await page.isVisible('#mainMenuPopover'));
      await page.keyboard.press('Escape');
      await page.click('#executivePulse [data-desk]');
      assert.ok(await page.isVisible('#dailyDesk'));
      await page.keyboard.press('Escape');
      assert.ok(await run("executiveDateButton.scrollWidth<=executiveDateButton.clientWidth+2"));
      assert.ok(await run("document.querySelector('.executive-hero').offsetHeight<=105"));
      for (const id of ['score','customer','people','tasks','pt']) {
        const selector = '[data-executive-jump='+id+']';
        await page.click(selector);
        assert.equal(await page.getAttribute(selector,'aria-expanded'),'true');
        assert.ok(await page.isVisible('[data-executive-section='+id+'] > :last-child'));
        assert.ok(await run("document.documentElement.scrollWidth <= innerWidth+1"));
        await page.click(selector);
        assert.equal(await page.getAttribute(selector,'aria-expanded'),'false');
      }
      await page.click('[data-executive-jump=intervention]');
      await shot('decision');
      await page.click('[data-exec-page=personal]');
      await shot('desk');
      await page.fill('[data-executive-task-text="0"]','일정 검토');
      await page.fill('[data-executive-schedule-text="0"]','회의 준비');
      await page.fill('#executiveMemo','내일 확인');
      await page.click('.executive-weekly-panel summary');
      assert.equal(await page.locator('[data-executive-weekly-date]:visible').count(),7);
      for(const mode of ['week','month','year','daily']) {
        await page.click('[data-executive-worklog-mode='+mode+']');
        assert.equal(await page.isVisible('#executiveWorklogCalendar'), mode!=='daily');
        if (mode==='daily') continue;
        await shot(mode);
        assert.ok(await run("executiveWorklogCalendar.scrollWidth <= executiveWorklogCalendar.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth+1"));
        if (mode==='week') {
          assert.equal(await page.locator('.plan-row').count(),7);
          assert.match(await page.innerText('.plan-row[aria-pressed=true]'), /회의 준비/);
        }
        if (mode==='month') assert.equal(await page.locator('.plan-grid button').count(),42);
        if (mode==='year') {
          assert.equal(await page.locator('[data-plan-month]').count(),12);
          const year=await run('Number(getActiveDateKey().slice(0,4))');
          await page.click('[data-step="1"]');
          assert.equal(await run('Number(getActiveDateKey().slice(0,4))'),year+1);
          const leap=year+(4-year%4)%4;
          await page.selectOption('.plan-nav select',String(leap));
          await page.click('[data-plan-month="'+leap+'-02-01"]');
          await page.click('[data-executive-calendar-date="'+leap+'-02-29"]');
          assert.equal(await run('getActiveDateKey()'),leap+'-02-29');
          assert.ok(await page.isVisible('#executivePersonalWorklogDaily'));
          await page.click('[data-executive-worklog-mode=month]');
          await page.click('[data-step="-1"]');
          await page.click('[data-executive-calendar-date="'+leap+'-01-31"]');
          await page.click('[data-executive-worklog-mode=month]');
          await page.click('[data-step="1"]');
          assert.equal(await run('getActiveDateKey()'),leap+'-02-29');
          await page.click('[data-step="0"]');
        }
      }
      await page.click('[data-exec-page=overview]');
      await page.click('[data-exec-page=personal]');
      assert.equal(await page.inputValue('#executiveMemo'),'내일 확인');
      assert.equal(await page.inputValue('[data-executive-task-text="0"]'),'일정 검토');
      assert.equal(await page.inputValue('[data-executive-schedule-text="0"]'),'회의 준비');
      await page.fill('[data-executive-task-text="1"]','21:00 저녁 회의');
      assert.ok(await page.isVisible('[data-executive-schedule-time="21:00"]'));
      assert.equal(await page.inputValue('[data-executive-schedule-time="08:00"] input'),'회의 준비');
      await page.click('[data-exec-page=overview]');
      await page.click('#executivePulse [data-site="fitness"]');
      assert.equal(await run("activeView"),"worklog-overview");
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
