const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const handler = require("../api/operations-insight.js");
const { suggested, unit } = require("../api/_lib/work-reports.cjs");
process.env.SUPABASE_SERVICE_ROLE_KEY = "offline-test";
const profile = (id, role, workplace = "동천체육관 현장") => ({
  id,
  name: "테스트" + id,
  org: "(주)비제이종합건설",
  workplace,
  role,
  approval_status: "approved",
  permissions: {},
});
const profiles = [
  profile("a", "대표"),
  profile("b", "부장"),
  profile("c", "사원"),
  { ...profile("d", "이사", "비욘드 피트니스"), org: "(주)비욘드컴퍼니" },
  { ...profile("e", "부장"), worklog_status: "resigned" },
];
const date = "2026-12-25";
const records = profiles.map((p) => ({
  user_id: p.id,
  profile: p,
  log_date: date,
  log: {
    tasks: [
      { text: "시설 점검", done: true },
      { text: "검사 일정 조율", status: "지원필요" },
      { text: "취소", status: "취소" },
    ],
    memo: "비밀",
    report: "보고 010-1234-5678",
    schedule: [{ time: "09:00", text: "회의" }],
  },
}));
global.fetch = async (url, options) => {
  const u = new URL(url);
  const id = u.searchParams.get("id")?.slice(3);
  const p = profiles.find((p) => p.id === id);
  let value;
  if (u.pathname === "/auth/v1/user") {
    const who = options.headers.Authorization.split(" ")[1];
    value = {
      id: who,
      email: who === "a" ? "j3010@ymail.com" : "test@example.invalid",
      email_confirmed_at: "ok",
    };
  } else if (u.pathname.endsWith("/profiles")) {
    if (options.method === "PATCH") Object.assign(p, JSON.parse(options.body));
    value = id ? [p] : profiles;
  } else {
    assert(u.pathname.endsWith("/worklog_states"));
    value = records;
  }
  return { ok: true, json: async () => value };
};
async function api(user, body) {
  const res = {
    code: 200,
    setHeader() {},
    status(code) {
      this.code = code;
      return this;
    },
    json(v) {
      this.value = v;
    },
    send(s) {
      this.value = JSON.parse(s);
    },
  };
  await handler(
    {
      headers: { authorization: user ? "Bearer " + user : "" },
      query: { report: "worklog" },
      method: "POST",
      body,
    },
    res,
  );
  return { status: res.code, json: res.value };
}
(async () => {
  const options = { action: "options" },
    preview = {
      action: "preview",
      from: date,
      to: date,
      id: "",
      site: "",
      fields: ["counts", "report"],
    };
  const list = async (id) => (await api(id, options)).json;
  assert.equal((await api("", options)).status, 401);
  assert.equal((await api("e", options)).status, 403);
  assert.equal((await list("a")).people.length, 4);
  assert.equal((await list("c")).people.length, 1);
  assert.equal((await api("c", preview)).status, 403);
  assert.equal((await api("c", { ...preview, id: "d" })).status, 403);
  const own = (await api("c", { ...preview, id: "c" })).json.rows[0];
  assert.equal(own.total, 2);
  assert.equal(own.report, "보고 [연락처]");
  assert(!own.tasks && !own.memo);
  assert.equal(suggested(profile("f", "대리", "재무")), "all");
  assert.equal(suggested(profile("g", "팀장", "기타")), "self");
  for (const id of ["b", "d"]) {
    const p = (await list("a")).people.find((x) => x.id === id);
    const grant = { action: "grant", id, version: p.version, enable: true };
    assert.equal((await api("c", grant)).status, 403);
    assert.equal((await api("a", grant)).status, 200);
  }
  assert.equal((await list("d")).level, "all");
  assert.equal((await list("b")).level, "site");
  const site = unit(profiles[1]);
  assert.equal((await api("b", { ...preview, site, id: "d" })).status, 403);
  assert.equal(
    (await api("b", { ...preview, site, id: "c" })).json.rows.length,
    1,
  );
  profiles[1].workplace = "옥동";
  assert.equal((await list("b")).level, "self");
  profiles[1].workplace = "동천체육관 현장";
  assert.equal(
    (await api("a", { ...preview, from: "2024-01-01" })).status,
    400,
  );
  console.log("server authorization OK");
  const server = spawn(
    "python3",
    ["-m", "http.server", "18949", "--bind", "127.0.0.1"],
    { stdio: "ignore" },
  );
  let browser;
  try {
    browser = await chromium.launch({
      executablePath:
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    });
    for (const width of [390, 820, 1440, 320]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      page.setDefaultTimeout(4000);
      const errors = [];
      page.on("pageerror", (e) => {
        errors.push(e.message);
        console.log(e.message);
      });
      await page.route("**/*", async (r) => {
        const url = r.request().url();
        if (!url.startsWith("http://127.0.0.1:18949/")) return r.abort();
        if (url.includes("report=worklog"))
          return r.fulfill(
            await api(
              r.request().headers().authorization.split(" ")[1],
              r.request().postDataJSON(),
            ),
          );
        return r.continue();
      });
      await page.goto("http://127.0.0.1:18949/");
      await page.evaluate(() =>
        window.eval(`(()=>{
 const email=[...controlTowerEmails][0];authState.user={id:"a",email};
 state.profile={...defaultProfile,email,role:"대표",approvalStatus:"approved"};
 normalizeState();switchView("executive");
 document.querySelectorAll("dialog[open]").forEach(d=>d.close());
 authState.session={access_token:"a"};
 })()`),
      );
      const dialog = page.locator("#workReports");
      await page.locator("#executivePulse [data-work-report]").click();
      await dialog.locator("[name=to]").fill(date);
      const submit = async () => {
        await dialog.locator("form .wr-main").click();
        await dialog.locator("canvas").first().waitFor();
        assert(
          await dialog.evaluate(
            (d) =>
              d.scrollWidth <= d.clientWidth + 1 &&
              d.querySelector(".wr-body").scrollWidth <= d.clientWidth + 1,
          ),
        );
      };
      await submit();
      if (process.env.WR_SHOTS)
        await dialog.screenshot({
          path: process.env.WR_SHOTS + "/" + width + ".png",
        });
      await dialog.locator("[name=mode]").selectOption("week");
      await submit();
      if (width === 1440) {
        for (const type of [
          "field",
          "center",
          "members",
          "personal",
          "handover",
        ]) {
          await dialog.locator("[name=mode]").selectOption(type);
          await submit();
        }
        await dialog.locator("[name=site]").selectOption("");
      }
      await dialog.locator("[name=mode]").selectOption("custom");
      await dialog.locator("[name=id]").selectOption("c");
      await dialog.locator("[data-add]").click();
      await dialog.locator("[aria-label=항목명]").fill("다음 점검일");
      await submit();
      if (width === 390) {
        for (const fmt of ["PDF", "Excel", "JPEG", "PNG"]) {
          await dialog.locator("footer select").selectOption(fmt);
          const dl = page.waitForEvent("download");
          await dialog.locator("[data-out=save]").click();
          const file = await dl;
          const buf = require("fs").readFileSync(await file.path());
          assert(buf.length > 500);
          assert.equal(
            buf[0],
            { PDF: 37, Excel: 80, JPEG: 255, PNG: 137 }[fmt],
          );
        }
        await dialog.locator("[data-out=share]").click();
        await page.locator("#reportFileDelivery").waitFor();
        await page.keyboard.press("Escape");
        await page.evaluate(() => {
          const append = document.body.appendChild.bind(document.body);
          document.body.appendChild = (node) => {
            const el = append(node);
            if (el.tagName === "IFRAME")
              el.contentWindow.print = () => {
                window.testPrint = el.contentDocument.querySelectorAll(
                  ".report-print-page img",
                ).length;
              };
            return el;
          };
        });
        await dialog.locator("[data-out=print]").click();
        await page.waitForFunction(() => window.testPrint === 1);
        records[2].log.tasks.push({ text: "변경" });
        await dialog.locator("[data-out=save]").click();
        await dialog.locator("footer").waitFor({ state: "hidden" });
      }
      if (width === 820) {
        await dialog.locator("textarea").fill("다음 회의 안건".repeat(100));
        await dialog.locator("[name=range]").selectOption("3");
        await submit();
        assert.equal(
          await dialog.locator("[name=from]").inputValue(),
          "2026-01-01",
        );
        await dialog.locator("header button").click();
        await page.evaluate(() =>
          window.eval(
            'authState.user={id:"b"}; authState.session={access_token:"b"};WorkReports.open("custom","2026-12-25")',
          ),
        );
        await submit();
        const admin = (await list("a")).people.find((p) => p.id === "b");
        assert.equal(
          (
            await api("a", {
              action: "grant",
              id: "b",
              version: admin.version,
              enable: false,
            })
          ).status,
          200,
        );
        await dialog.locator("[data-out=save]").click();
        await dialog.locator("footer").waitFor({ state: "hidden" });
        assert.equal((await list("b")).level, "self");
      }
      assert.deepEqual(errors, []);
      await page.close();
      console.log(width, "OK");
    }
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
