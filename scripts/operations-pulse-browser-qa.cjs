const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const root = resolve(__dirname, "..");
const server = spawn("python3", ["-m", "http.server", "8869", "--bind", "127.0.0.1"], { cwd: root, stdio: "ignore" });
(async () => {
  let browser;
  try {
    await new Promise(r => setTimeout(r, 500));
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
    for (const width of [390, 820, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 950 } });
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin !== "http://127.0.0.1:8869") return route.abort();
        if (url.pathname === "/app.js") return route.fulfill({
          contentType: "application/javascript",
          body: readFileSync(resolve(root, "app.js"), "utf8").replace("await supabaseClient.rpc(rpc, { target_date: date })", "await window.mockWeek()")
        });
        return route.continue();
      });
      await page.goto("http://127.0.0.1:8869/");
      const run = code => page.evaluate(src => window.eval(src), code);
      await run(`(() => {
        const email = [...controlTowerEmails][0];
        authState.user = { id: "qa-owner", email };
        state.profile = { ...defaultProfile, email, role: "대표", approvalStatus: "approved" };
        normalizeState();
        const day = getActiveDateKey();
        const { employeeId, employee } = getOverviewGroupEmployeeEntries(getWorklogOverviewGroups()[0]).find(e => e.employeeId === "bangju-finance-kimkyunghee");
        window.testId = employeeId;
        const log = createEmployeeLog(employee, state.profile, day);
        log.tasks = [{ text: "일정 확인", status: "완료", done: true }, { text: "예산 검토", status: "지원필요" }];
        state.employeeLogs = { [day]: { [employeeId]: log } };
        let n = 0;
        window.mockWeek = async () => ({
          data: ++n === 2 ? [] : [{ user_id: "qa-mapped-user", state: { profile: { ...employee, email: "test@example.test" }, ownerEmployeeId: employeeId, ownerWorklogVersion: 2, ownerWorklog: log } }],
          error: n === 3
        });
        switchView("executive");
        showDailyWelcome();
      })()`);
      await page.waitForTimeout(450);
      await page.screenshot({ path: "/tmp/bj-welcome-" + width + ".png" });
      await page.click("#dailyWelcome [data-start]", { timeout: 3000 });
      await run("showDailyWelcome()");
      assert.equal(await page.locator("#dailyWelcome").isVisible(), false);
      const panel = page.locator("#controlPulse");
      assert.match(await panel.innerText(), /예산 검토/);
      await panel.locator("[data-week]").click({ timeout: 3000 });
      await panel.locator(".pulse-bars").waitFor({ timeout: 3000 });
      assert.deepEqual(await panel.locator(".pulse-bars b").allTextContents(), ["1", "1", "1", "–", "0", "1", "1"]);
      assert.equal(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
      await page.screenshot({ path: "/tmp/bj-pulse-" + width + ".png" });
      await panel.locator("[data-case]").click({ timeout: 3000 });
      assert.equal(await run("state.selectedEmployeeId === window.testId && !canEditEmployeeSlot(window.testId)"), true);
      await run(`authState.user = { id: "qa-employee", email: "qa@example.test" };
        state.profile = { ...defaultProfile, email: authState.user.email, approvalStatus: "approved", accessPreset: "employee", permissions: {} };
        renderPulse("control"); showDailyWelcome();`);
      assert.equal(await panel.textContent(), "");
      assert.equal(await page.locator("[data-start]").first().textContent(), "오늘 시작 →");
      await run(`document.querySelector("#dailyWelcome").close();
        state.profile.permissions = { siteControl: true };
        switchView("control");`);
      assert.deepEqual(await panel.locator("[data-site]").evaluateAll(nodes => nodes.map(n => n.dataset.site)), ["bangju"]);
      await panel.locator("[data-site]").click({ timeout: 3000 });
      assert.equal(await run('activeView === "worklog-overview" && getActiveWorklogOverviewScope() === "bangju"'), true);
      assert.deepEqual(errors, []);
      console.log("PASS", width, "daily opening, manager actions, weekly counts, read-only and employee isolation");
      await page.close();
    }
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
