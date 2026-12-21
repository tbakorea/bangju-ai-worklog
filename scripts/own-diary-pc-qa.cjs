const assert = require("node:assert/strict");
const { chromium } = require("playwright"),
  fs = require("fs");
(async () => {
  const b = await chromium.launch({
    executablePath:
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  try {
    for (const [width, height, mode] of [
      [1366, 768, "normal"],
      [1366, 768, "stale"],
      [1366, 768, "full"],
      [1536, 864, "portrait"],
      [390, 844, "normal"],
    ]) {
      const p = await b.newPage({
        viewport: { width, height },
        timezoneId: "Asia/Seoul",
      });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.stack.slice(0, 270)));
      await p.route("**/*", (r) => {
        const u = new URL(r.request().url()),
          path = "." + u.pathname;
        return u.hostname === "localhost" &&
          fs.existsSync(path) &&
          fs.statSync(path).isFile()
          ? r.fulfill({ path })
          : r.abort();
      });
      await p.addInitScript((mode) => {
        const profile = {
          id: "qa",
          email: "qa@example.com",
          name: "이소미",
          role: "대리",
          org: "(주)방주",
          workplace: "본사",
          primary_work: "지출, 정산, 문서",
          approval_status: "approved",
          work_hours: "08:30-17:30",
        };
        if (mode === "full") {
          window.originalSnapshot = JSON.stringify({
            profile: {
              ...profile,
              authUserId: "qa",
              approvalStatus: "approved",
            },
            selectedEmployeeId: "bangju-finance-assistant",
            employeeLogs: {},
          });
          localStorage.setItem(
            "beyond-worklog-state-v1",
            window.originalSnapshot,
          );
          localStorage.setItem("qa-fill", "x".repeat(5242000));
        }
        if (mode === "portrait")
          localStorage.setItem("beyond-worklog-workspace-layout", "portrait");
        localStorage.setItem("daily-desk.20261219.qa", "1");
        localStorage.setItem("beyond.welcome.qa", "2026-12-21");
        const session = { user: { id: "qa", email: profile.email } };
        window.supabase = {
          createClient: () => ({
            auth: {
              getSession: async () => ({ data: { session } }),
              onAuthStateChange: (fn) => {
                window.ready = true;
                fn("INITIAL_SESSION", session);
              },
            },
            rpc: async () => ({ data: [] }),
            from(table) {
              const q = new Proxy(
                {},
                {
                  get(_, k) {
                    if (k === "then") return (resolve) => resolve({ data: [] });
                    if (k === "maybeSingle" || k === "single")
                      return async () => ({
                        data:
                          table === "profiles"
                            ? profile
                            : table === "worklog_states" && mode === "stale"
                              ? {
                                  state: {
                                    profile: {
                                      name: "김경희",
                                      org: "(주)방주",
                                      role: "차장",
                                    },
                                    selectedEmployeeId:
                                      "bangju-finance-kimkyunghee",
                                  },
                                }
                              : null,
                      });
                    return () => q;
                  },
                },
              );
              return q;
            },
          }),
        };
      }, mode);
      await p.clock.setFixedTime(new Date("2026-12-21T04:30:00Z"));
      await p.goto("http://localhost/index.html");
      await p.waitForFunction(() => window.ready, null, { timeout: 5000 });
      const run = (code) => p.evaluate((code) => window.eval(code), code);
      const info =
        "[activeView,state.selectedEmployeeId,getActiveDateKey(),canEditCurrentWorklog(),state.profile.name]";
      const expected = [
        "bangju-log",
        "bangju-finance-assistant",
        "2026-12-21",
        true,
        "이소미",
      ];
      assert.deepEqual(await run(info), expected);
      if (mode === "full") {
        const inputs = p.locator(
          "#worklogAppointmentList .schedule-text-input:enabled",
        );
        assert.equal(await inputs.count(), 11);
        assert.ok(
          await p
            .locator("#worklogTaskBoard .task-text-input:enabled")
            .first()
            .isVisible(),
        );
        assert.equal(
          await p
            .locator("#worklogIdentityBadge")
            .getAttribute("data-ownership"),
          "mine",
        );
        await inputs.first().fill("비용 점검");
        await inputs.first().blur();
        await run("writeStateToLocalStorage(); refreshWorklogSaveStatus()");
        assert.equal(
          await run(
            "localStorage.getItem(storageKey)===window.originalSnapshot",
          ),
          true,
        );
        assert.equal(
          await p.locator("#worklogSaveStatus").textContent(),
          "기기 저장 실패",
        );
        await run(
          'localStorage.removeItem("qa-fill"); writeStateToLocalStorage()',
        );
        assert.equal(await run("localSnapshotFailed"), false);
        assert.ok(
          await run(
            'JSON.stringify(JSON.parse(localStorage.getItem(storageKey)).employeeLogs[todayKey][state.selectedEmployeeId].schedule).includes("비용 점검")',
          ),
        );
      }
      for (const action of [
        'executeGlobalCommandItem({view:"worklog"})',
        `document.querySelector('[data-menu-view="worklog"]').click()`,
        `document.querySelector('.worklog-tabs [data-view="worklog"]').click()`,
        'window.dispatchEvent(new Event("focus"))',
        'window.dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true}))',
      ]) {
        await run(
          `state.selectedEmployeeId="bangju-finance-kimkyunghee";state.selectedDateKey="2026-12-18";renderEntries()`,
        );
        assert.equal(await run("canEditCurrentWorklog()"), false);
        await run(action);
        await p.waitForFunction(
          () => window.eval("!authState.applyingRemote"),
          null,
          { timeout: 3000 },
        );
        assert.deepEqual(await run(info), expected, action);
        assert.ok(
          await p
            .locator("#worklogAppointmentList .schedule-text-input:enabled")
            .first()
            .isVisible(),
        );
      }
      assert.deepEqual(errors, []);
      console.log(width, mode, "PASS");
      await p.close();
    }
  } finally {
    await b.close();
  }
})();
