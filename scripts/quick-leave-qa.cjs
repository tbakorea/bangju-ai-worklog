const assert = require("node:assert/strict");
const fs = require("node:fs");
const handler = require("../api/operations-insight.js");
process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture";
const actor = {
  id: "qa",
  name: "직원",
  org: "(주)방주",
  workplace: "본사",
  permissions: {},
};
const people = [
  actor,
  { ...actor, id: "peer", name: "가상 동료" },
  { ...actor, id: "other", workplace: "옥동" },
];
let leave = [],
  signedIn = true;
global.fetch = async (url, init) => {
  const u = new URL(url);
  const ok = (data) => ({ ok: true, json: async () => data });
  if (u.pathname.endsWith("/user")) return ok(signedIn ? { id: "qa" } : null);
  if (u.pathname.endsWith("/profiles")) {
    assert.equal(u.searchParams.get("approval_status"), "eq.approved");
    assert.equal(u.searchParams.get("worklog_status"), "eq.active");
    return ok(u.searchParams.has("id") ? people.slice(0, 1) : people);
  }
  assert(u.pathname.endsWith("/labor_leave_requests"));
  if (init.method === "POST") {
    const row = JSON.parse(init.body);
    if (leave.some((x) => x.id === row.id)) return { ok: false, status: 409 };
    leave.push(row);
    return ok(null);
  }
  return ok(
    leave.filter(
      (x) =>
        [x.user_id, x.employee_id].some(
          (id) => id && u.searchParams.get("or").includes("eq." + id),
        ) &&
        x.start_date <= u.searchParams.get("start_date").slice(4) &&
        x.end_date >= u.searchParams.get("end_date").slice(4),
    ),
  );
};
async function invoke(body) {
  const res = {
    setHeader() {},
    status(n) {
      this.code = n;
      return this;
    },
    json(value) {
      this.body = value;
    },
  };
  await handler(
    {
      method: "POST",
      headers: { authorization: "Bearer fixture" },
      query: { leave: "quick" },
      body,
    },
    res,
  );
  return { status: res.code, json: res.body };
}
async function api() {
  const base = {
    viewer: "qa",
    action: "submit",
    target: "peer",
    type: "early",
    date: "2026-12-29",
    start: "14:00",
    status: "approved",
    reason: "private",
  };
  const check = async (patch, n) =>
    assert.equal((await invoke({ ...base, ...patch })).status, n);
  signedIn = false;
  await check({}, 401);
  signedIn = true;
  await check({ viewer: "peer" }, 403);
  await check({ target: "other" }, 403);
  await check({ type: "invalid" }, 400);
  await check({ date: "2026-02-29" }, 400);
  await check({ start: "24:01" }, 400);
  await check({ type: "hourly", end: "12:30" }, 400);
  assert.deepEqual(
    (await Promise.all([invoke(base), invoke(base)]))
      .map((x) => x.status)
      .sort(),
    [201, 409],
  );
  assert.equal(leave[0].status, "pending");
  assert.equal(leave[0].user_id, "peer");
  assert(!leave[0].reason.includes("private"));
  await check({}, 409);
  leave[0].status = "rejected";
  await check({}, 201);
  actor.permissions.controlTower = true;
  await check({ target: "other" }, 403);
  actor.permissions.controlTower = false;
  leave = [
    {
      user_id: "old",
      employee_id: "peer",
      start_date: "2026-12-28",
      end_date: "2026-12-30",
      status: "approved",
    },
  ];
  await check({}, 409);
  actor.permissions.laborAll = true;
  await check({ target: "other" }, 201);
  actor.permissions.laborAll = false;
  await check({ target: "other" }, 403);
  for (const type of [
    "annual",
    "monthly",
    "morning-half",
    "afternoon-half",
    "substitute",
    "hourly",
  ]) {
    leave = [];
    await check({ type, target: "qa", end: "16:00" }, 201);
  }
  console.log("API scenarios passed");
}
async function run(engine, width) {
  const b = await engine.launch(
    engine.name() === "chromium" && process.platform === "darwin"
      ? {
          executablePath:
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        }
      : {},
  );
  try {
    const p = await b.newPage({
      viewport: { width, height: 840 },
      timezoneId: "Asia/Seoul",
      serviceWorkers: "block",
    });
    p.setDefaultTimeout(5500);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    let offline = false;
    await p.route("**/*", async (r) => {
      const u = new URL(r.request().url()),
        path = "." + u.pathname;
      if (u.hostname !== "localhost") return r.abort();
      if (u.searchParams.get("leave") === "quick")
        return offline
          ? r.abort()
          : r.fulfill(await invoke(r.request().postDataJSON()));
      return fs.existsSync(path) && fs.statSync(path).isFile()
        ? r.fulfill({ path })
        : r.abort();
    });
    await p.addInitScript(() => {
      window.addEventListener("load", () => {
        window.loadedOnce = true;
      });
      const profile = {
        id: "qa",
        email: "qa@example.invalid",
        name: "가상 직원",
        role: "대리",
        org: "(주)방주",
        workplace: "본사",
        approval_status: "approved",
        worklog_status: "active",
        work_hours: "08:00-23:00",
      };
      const session = location.search.includes("login")
        ? null
        : { user: { id: "qa", email: profile.email }, access_token: "fixture" };
      localStorage.setItem("daily-desk.20261219.qa", "1");
      localStorage.setItem("beyond.welcome.qa", "2026-12-28");
      window.supabase = {
        createClient: () => ({
          auth: {
            getSession: async () => ({ data: { session } }),
            onAuthStateChange: (fn) => fn("INITIAL_SESSION", session),
          },
          rpc: async () => ({ data: [] }),
          from(table) {
            const q = new Proxy(
              {},
              {
                get(_, k) {
                  if (table === "labor_leave_requests" && k === "update")
                    return (patch) => {
                      const match = {};
                      return {
                        eq(key, value) {
                          match[key] = value;
                          return this;
                        },
                        select() {
                          return this;
                        },
                        async maybeSingle() {
                          window.checked = { match, patch };
                          return {
                            data: window.allowApproval
                              ? { id: match.id }
                              : null,
                          };
                        },
                      };
                    };
                  if (k === "then")
                    return (resolve) =>
                      resolve({
                        data:
                          (table === "labor_leave_requests" &&
                            window.historyFixture) ||
                          [],
                      });
                  if (k === "maybeSingle" || k === "single")
                    return async () => ({
                      data: table === "profiles" ? profile : null,
                    });
                  return () => q;
                },
              },
            );
            return q;
          },
        }),
      };
    });
    await p.clock.setFixedTime(new Date("2026-12-28T14:05:00Z"));
    await p.goto("http://localhost/index.html");
    await p
      .locator("#worklogAppointmentList .schedule-text-input:enabled")
      .first()
      .waitFor();
    leave = [];
    const box = p.locator("#quickLeave");
    const field = (name) => box.locator("[name=" + name + "]");
    const submit = box.locator("button[type=submit]");
    await p.locator(".desk-launch [data-leave-quick]:visible").first().click();
    await p.evaluate(() => {
      const own = {
        user_id: "qa",
        start_date: "2026-12-22",
        end_date: "2026-12-22",
        leave_type: "monthly",
        status: "pending",
      };
      window.historyFixture = [
        own,
        { ...own, user_id: "peer", leave_type: "sick" },
      ];
    });
    await box.locator("summary").click();
    await box.getByText(/월차 · 승인 대기/).waitFor();
    assert(!(await box.locator("details").innerText()).includes("병가"));
    await box.locator("summary").click();
    await p.evaluate(() => delete window.historyFixture);
    await field("target").selectOption("peer");
    assert.equal(await field("target").locator("option").count(), 2);
    await box.getByText("내일", { exact: true }).click();
    await field("type").selectOption("early");
    await field("start").fill("14:20");
    assert(await box.evaluate((el) => el.scrollWidth <= el.clientWidth));
    p.on("dialog", (d) => d.accept());
    offline = true;
    await submit.click();
    await box.getByText(/연결을 확인/).waitFor();
    assert.equal(await field("start").inputValue(), "14:20");
    offline = false;
    await submit.click();
    await box.waitFor({ state: "hidden" });
    assert.equal(leave[0].start_date, "2026-12-29");
    assert.equal(leave[0].user_id, "peer");
    await p.locator("#settingsGearButton").click();
    await p.locator("#mainMenuMoreToggle").click();
    await p.locator("#mainMenuPopover [data-leave-quick]").click();
    await field("type").selectOption("monthly");
    await box.getByText("어제", { exact: true }).click();
    await submit.click();
    await box.waitFor({ state: "hidden" });
    assert.equal(leave[1].start_date, "2026-12-27");
    assert.equal(leave[1].user_id, "qa");
    assert.deepEqual(
      await p.evaluate((row) => {
        state.laborLeaveRequests = [normalizeLaborLeaveRequest(row)];
        const hours = () =>
          applyApprovedLeaveToWorkHours(
            "08:00-18:00",
            "profile-user",
            row.start_date,
          );
        const h = [hours()];
        const req = state.laborLeaveRequests[0];
        req.status = "approved";
        h.push(hours());
        req.leaveType = "early";
        req.startTime = "14:30";
        h.push(hours());
        req.startTime = "20:00";
        h.push(hours());
        employees.push({
          id: "fixture-master",
          name: "가상 동료",
          sourceProfileId: "peer",
        });
        try {
          req.employeeId = "peer";
          req.startTime = "15:30";
          h.push(
            applyApprovedLeaveToWorkHours(
              "08:00-18:00",
              "fixture-master",
              row.start_date,
            ),
          );
        } finally {
          employees.pop();
        }
        return h;
      }, leave[1]),
      ["08:00-18:00", "휴무", "08:00-14:30", "08:00-18:00", "08:00-15:30"],
    );
    await p.evaluate((row) => {
      state.profile.permissions = { staffApproval: true, laborAll: true };
      state.laborLeaveRequests = [normalizeLaborLeaveRequest(row)];
      state.laborWorkspaceTab = "leave";
      switchView("attendance");
    }, leave[0]);
    const decide = p.locator('[data-leave-decision="approved"]').first();
    await decide.click();
    await p.waitForFunction(() => window.checked?.match.status === "pending");
    assert.equal(
      await p.evaluate(() => state.laborLeaveRequests[0].status),
      "pending",
    );
    await p.evaluate(() => (window.allowApproval = true));
    await decide.click();
    await p.waitForFunction(
      () => state.laborLeaveRequests[0]?.status === "approved",
    );
    assert.equal(
      await p.evaluate(() => window.checked.patch.reviewed_by),
      "qa",
    );
    assert.equal(await p.locator("#proxySickDay").count(), 0);
    await p.evaluate(() => {
      controlTowerEmails.add(authState.user.email);
      authState.approvalRows = [{
        id: "peer", name: "가상 동료", email: "other@example.invalid", org: "(주)방주",
        workplace: "본사", approval_status: "approved", worklog_status: "active", role: "대리",
      }];
      state.selectedEmployeeId = "profile-peer";
      state.laborLeaveRequests = [];
      window.writes = [];
      supabaseClient.auth.getUser = async () => ({data:{user:authState.user}});
      const from = supabaseClient.from;
      supabaseClient.from = table => {
        if (table === "profiles" || table === "labor_leave_requests") {
          const q = {
            select(_, opts){this.head = opts?.head;return this;},
            eq(){return this;},lte(){return this;},gte(){return this;},neq(){return this;},
            async maybeSingle(){return {data:authState.approvalRows[0]};},
            then(resolve){resolve(this.head ? {count:0} : {data:window.writes});},
            async insert(row){window.writes.push(row);return {error:null};},
            update(patch){return from(table).update(patch);}
          };
          return q;
        }
        return from(table);
      };
      renderAttendance();
    });
    const day = p.locator("#proxySickDay input");
    await day.fill("2026-12-21");
    const proxyButton = p.locator("#proxySickDay button");
    await proxyButton.click();
    await p.waitForFunction(() => window.writes.length === 1);
    const [entry] = await p.evaluate(() => window.writes);
    assert.equal(entry.user_id, "peer");
    assert.equal(entry.status, "pending");
    assert.equal(entry.leave_type, "sick");
    assert.equal(entry.start_date, "2026-12-21");
    assert.equal(entry.end_date, entry.start_date);
    await day.fill(entry.start_date);
    await proxyButton.click();
    await p.locator("#proxySickDay").getByText(/이미 대기/).waitFor();
    await p.locator('[data-leave-decision="approved"]').first().click();
    await p.waitForFunction(() => state.laborLeaveRequests[0]?.status === "approved");
    assert.deepEqual(await p.evaluate(() => [20,21,22].map(n =>
      applyApprovedLeaveToWorkHours("16:00-24:00", "profile-peer", "2026-12-" + n))),
      ["16:00-24:00", "휴무", "16:00-24:00"]);
    await day.fill("2026-12-20");
    await p.evaluate(() => controlTowerEmails.delete(authState.user.email));
    await proxyButton.click();
    await p.locator("#proxySickDay").getByText(/직원과 병가 날짜를 다시 확인/).waitFor();
    assert.equal(await p.evaluate(() => window.writes.length), 1);
    assert.deepEqual(errors, []);
    console.log(engine.name(), width, "passed");
  } finally {
    await b.close();
  }
}
(async () => {
  await api();
  const { chromium, webkit } = require("playwright");
  for (const [engine, width] of [
    [chromium, 320],
    [webkit, 390],
    [webkit, 768],
    [chromium, 1280],
  ])
    await run(engine, width);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
