const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium, webkit } = require("playwright");
const { daily } = require("../lib/fitness-role-feedback");
const msg = (role, extra = {}) =>
  JSON.stringify(daily({ employee: { role }, ...extra }));
assert.match(
  msg("인포", { ops: { inbound: 2, consultation: 1 } }),
  /연락 기록 2건/,
);
assert.match(msg("센터장", { expiring: 4 }), /만료 예정 4명/);
assert.match(
  msg("트레이너", {
    classes: [
      { id: "1", status: "scheduled", past: true },
      { id: "1", status: "scheduled", past: true },
      { id: "2", status: "cancelled", past: true },
      { id: "3", status: "postponed" },
    ],
  }),
  /예정 수업 1건.*연기 기록 1건/,
);
assert.doesNotMatch(msg("청소"), /영업|상담/);
assert.doesNotMatch(msg("트레이너", { off: true }), /수업 마무리/);
const baseline = process.env.FITNESS_BASE;
async function run(engine, width, trainer = false) {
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
      viewport: { width, height: 880 },
      timezoneId: "Asia/Seoul",
      serviceWorkers: "block",
    });
    p.setDefaultTimeout(6500);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message.slice(0, 100)));
    await p.route("**/*", (r) => {
      const u = new URL(r.request().url()),
        path = (baseline || ".") + u.pathname;
      if (
        u.hostname !== "localhost" ||
        !fs.existsSync(path) ||
        !fs.statSync(path).isFile()
      )
        return r.abort();
      if (u.pathname === "/app.js")
        return r.fulfill({
          contentType: "text/javascript",
          body: fs
            .readFileSync(path, "utf8")
            .replace(
              /const activeFitnessManagerEmail = [^;]+;/,
              'const activeFitnessManagerEmail = "manager@example.invalid";',
            ),
        });
      return r.fulfill({ path });
    });
    await p.addInitScript((trainer) => {
      const profile = {
        id: "qa",
        email: trainer ? "trainer@example.invalid" : "manager@example.invalid",
        name: trainer ? "황보동미" : "가상센터장",
        org: "(주)비욘드컴퍼니",
        role: trainer ? "트레이너" : "센터장",
        workplace: "비욘드 피트니스",
        work_hours: "06:00-24:00",
        approval_status: "approved",
        worklog_status: "active",
      };
      const session = {
        user: { id: "qa", email: profile.email },
        access_token: "test",
      };
      window.calls = [];
      const hidden = location.search.includes("hidden");
      localStorage.setItem("daily-desk.20261219.qa", "1");
      localStorage.setItem("beyond.welcome.qa", "2026-12-29");
      window.supabase = {
        createClient: () => ({
          auth: {
            getSession: async () => ({ data: { session } }),
            onAuthStateChange: () => {},
          },
          rpc: async (n) => ({
            data:
              n === "can_read_staff_history"
                ? location.search.includes("error")
                  ? null
                  : !hidden
                : [],
          }),
          from(table) {
            const q = new Proxy(
              {},
              {
                get(_, k) {
                  if (k === "then") return (resolve) => resolve({ data: [] });
                  if (["insert","upsert"].includes(k) && table === "worklog_states")
                    return async (row) => {
                      window.calls.push({
                        id: row.user_id,
                        hasText: JSON.stringify(
                          row.state.ownerWorklog ||
                            row.state.employeeLogs ||
                            {},
                        ).includes("fixture29"),
                      });
                      return window.deny
                        ? {
                            error: {
                              message:
                                'new row violates row-level security policy "worklogs_archive_read_guard"',
                            },
                          }
                        : { error: null };
                    };
                  if (k === "maybeSingle" || k === "single")
                    return async () => ({
                      data: table === "profiles" && !hidden ? profile : null,
                    });
                  return () => q;
                },
              },
            );
            return q;
          },
        }),
      };
    }, trainer);
    await p.clock.setFixedTime(new Date("2026-12-29T09:05:00Z"));
    const url = "http://localhost/index.html";
    await p.goto(url);
    await p.waitForFunction(
      () => typeof activeView !== "undefined" && activeView === "fitness-log",
    );
    assert.equal(
      await p.evaluate(() => getCurrentWorklogEmployeeId()),
      trainer ? "fitness-trainer-1" : "beyond-fitness-manager",
    );
    await p.evaluate((isTrainer) => {
      const person = { name: "황보동미", org: "피트니스", id: "qa" };
      const renamed = fitnessDisplayIdentity(person);
      if (renamed.name !== "황보나린" || renamed.id !== person.id ||
          fitnessDisplayIdentity({ ...person, org: "방주" }).name !== person.name) throw Error("identity");
      for (const count of [8, 12, 18, 24]) {
        const model = buildFitnessReportModel();
        if (isTrainer && model.writer !== "황보나린") throw Error("trainer name");
        model.tomorrowTasks = count === 8 ? ["", "", ""] : ["다음 수업 확인"];
        model.kpis[0][1] = "0/125";
        model.topTasks = Array(4).fill("오늘 예정 업무 확인 및 후속 조치");
        model.schedule = Array.from({ length: count }, (_, i) => ({
          time: String((i + 6) % 24).padStart(2, "0") + ":00", text: "QA-" + i + "-기록" + (count === 24 ? " 긴 업무 상세".repeat(32) : ""),
        }));
        const host = document.body.appendChild(document.createElement("div"));
        try {
          const root = host.attachShadow({ mode: "open" });
          root.innerHTML = "<style>" + getFitnessSheetCss() + "</style>" + renderFitnessReportTemplate(model);
          const pages = layoutFitnessSheets(root);
          const score = root.querySelector(".fitness-paper-kpi table");
          if (!score || score.rows.length !== model.kpis.length+1 ||
              score.rows[1].cells[1].textContent !== "0" || score.rows[1].cells[2].textContent !== "125" ||
              score.offsetWidth < score.parentElement.clientWidth-4) throw Error("daily and monthly columns");
          if (count === 8 && !root.querySelector(".compact-plan .plan-empty")) throw Error("empty tomorrow plan");
          const rows = pages[0].querySelector(".fitness-paper-schedule tbody");
          if (root.querySelectorAll(".fitness-paper-kpi").length !== 1 ||
              root.querySelectorAll(".fitness-paper-tasks").length !== 2 ||
              root.querySelectorAll(".handover").length !== 1 ||
              pages.slice(2).some(page => !page.querySelector(".report-extra")?.children.length)) {
            throw Error("missing supporting section or empty page");
          }
          if (count === 24) {
            const saved = [...root.querySelectorAll(".fitness-paper-schedule tbody tr")].map(row => row.cells[1].textContent).filter(Boolean);
            if (root.querySelectorAll(".fitness-paper-schedule").length !== 1 || saved.length !== count || model.schedule.some(item => !saved.includes(item.text)) ||
                pages.some(page => fitnessSheetScale(page) < 0.8)) throw Error("long schedule overflow");
          } else if (!rows || model.schedule.some(item => !rows.textContent.includes(item.text)) ||
              root.querySelectorAll(".fitness-paper-schedule").length !== 1 ||
              fitnessSheetScale(pages[0]) < 0.9) throw Error("A4 timeline " + count);
        } finally { host.remove(); }
      }
    }, trainer);
    await p
      .locator("#fitnessAppointmentList .fitness-appointment-summary:visible")
      .first()
      .click();
    await p
      .locator("#fitnessScheduleTypeGrid [data-fitness-schedule-type]")
      .first()
      .click();
    const field = p.locator("#fitnessScheduleEditorText");
    await field.fill("fixture29");
    await field.press("Enter");
    await p.waitForFunction(() =>
      window.calls.some((x) => x.id === "qa" && x.hasText),
    );
    assert.deepEqual(errors, []);
    if (!baseline) {
      await p.locator("#fitnessScheduleEditorClose").click();
      await p.locator("#fitnessOpsSummaryButton").click();
      const count = p.locator('#opsFields input[data-fitness-field="consultation"]');
      assert(await count.isEnabled());
      await count.fill("3");
      await p.locator('#opsFields .count-cell:has(input[data-fitness-field="consultation"]) [data-add]').click();
      assert.equal(await count.inputValue(), "4");
      assert.equal(await p.locator("#opsFields .ops-read-value:visible").count(), 0);
      await p.locator("#fitnessOpsCloseButton").click();
      await p.evaluate(() => {
        const key = getActiveDateKey();
        const timer = authState.saveTimers?.get(key);
        document.getElementById("fitnessLogNextPageButton").click();
        if (timer !== authState.saveTimers?.get(key)) throw Error("navigation replaced save");
      });
      await p.locator("#fitnessOpsSummaryButton").click();
      assert(!await count.isVisible());
      await p.locator("#fitnessOpsCloseButton").click();
      await p.locator("#fitnessLogPrevPageButton").click();
      await p.evaluate(() => {
        const key = getActiveDateKey();
        const owner = getCurrentWorklogEmployeeId();
        document.getElementById("fitnessPrevDateButton").click();
        const records = buildRemoteSnapshot(key).employeeLogs[key];
        if (getActiveDateKey() === key || Object.keys(records).length !== 1 ||
            !JSON.stringify(records[owner] || {}).includes("fixture29")) {
          throw Error("wrong date or owner after switching");
        }
        document.getElementById("fitnessNextDateButton").click();
      });
      await p.locator("#fitnessOpsSummaryButton").click();
      assert(await count.isVisible() && await count.isEnabled());
      assert.equal(await count.inputValue(), "4");
      await p.locator("#fitnessOpsCloseButton").click();
      assert.match(
        await p.locator("#fitnessCoachingTickerText").textContent(),
        trainer ? /수업 마무리/ : /운영 점검/,
      );
      await p.evaluate(async () => {
        const key = getActiveDateKey();
        const lesson = getFitnessCoachingMessages({
          page: { type: "employee" },
          employee: {
            role: "트레이너",
            id: "fitness-trainer-1",
            workHours: "06:00-24:00",
          },
          log: {
            clockIn: "06:00",
            schedule: [
              {
                time: "07:00",
                items: [
                  {
                    text: "PT",
                    source: "dagym-monthly-pt",
                    sourceId: "test",
                    dagymStatus: "scheduled",
                  },
                ],
              },
            ],
          },
        });
        if (!JSON.stringify(lesson).includes("예정 수업 1건"))
          throw Error("PT follow-up missing");
        const other = {
          dateKey: key,
          organization: "else",
          snapshot: { profile: { authUserId: "other" } },
        };
        localStorage.setItem(
          remoteSaveOutboxStorageKey,
          JSON.stringify({
            other,
            own: {
              ...other,
              savedAt: "2026-12-01",
              snapshot: { profile: { authUserId: "qa" } },
            },
          }),
        );
        localStorage.setItem(
          worklogQueueKey(),
          JSON.stringify({
            own: {
              ...other,
              savedAt: "2026-12-02",
              snapshot: { profile: { authUserId: "qa" } },
            },
          }),
        );
        if (readRemoteSaveOutbox().own.savedAt !== "2026-12-02")
          throw Error("legacy replaced newer input");
        await flushOfflineRemoteSaveQueue();
        if (!JSON.parse(localStorage.getItem(remoteSaveOutboxStorageKey)).other)
          throw Error("foreign queue consumed");
        window.deny = true;
        await saveRemoteSnapshot();
      });
      await p.waitForFunction(() =>
        document.getElementById("authStatus").textContent.includes("재직 상태"),
      );
      assert.equal(await p.evaluate(() => authState.user), null);
      assert(
        await p.evaluate(
          () =>
            Object.keys(
              JSON.parse(
                localStorage.getItem(remoteSaveOutboxStorageKey + ":qa"),
              ),
            ).length > 0,
        ),
      );
      await p.goto(url + "?hidden-error");
      await p.waitForFunction(() => authState.profileCheckPending);
      assert.equal(await p.evaluate(() => window.calls.length), 0);
      assert.doesNotMatch(
        await p.locator("#authStatus").textContent(),
        /재직 상태/,
      );
      await p.goto(url + "?hidden");
      await p.waitForFunction(() =>
        document.getElementById("authStatus").textContent.includes("재직 상태"),
      );
      assert.equal(await p.evaluate(() => window.calls.length), 0);
      assert.deepEqual(errors, []);
    }
    console.log(
      engine.name(),
      width,
      trainer ? "trainer" : "manager",
      "passed",
      baseline ? "baseline" : "candidate",
    );
  } finally {
    await b.close();
  }
}
(async () => {
  for (const pair of [
    [chromium, 390, true],
    [chromium, 390],
    [webkit, 768, true],
    [webkit, 768],
    [chromium, 1280, true],
    [chromium, 1280],
  ])
    await run(...pair);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
