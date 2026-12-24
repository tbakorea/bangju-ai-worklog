const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const url = "https://bangju-ai-worklog.vercel.app/";
const local = "http://127.0.0.1:18972/";
const server = require("child_process").spawn(
  "python3",
  ["-m", "http.server", "18972", "--bind", "127.0.0.1"],
  { stdio: "ignore" },
);
(async () => {
  let browser;
  try {
    browser = await chromium.launch({
      executablePath:
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    });
    for (const [width, ua] of [
      [390, "iPhone Version/18.0 Mobile Safari"],
      [320, "iPhone ChatGPT"],
      [820, "iPad KAKAOTALK"],
      [412, "Android Chrome"],
      [1440, "Desktop"],
    ]) {
      const p = await browser.newPage({
        viewport: { width, height: 860 },
        userAgent: "Mozilla/5.0 " + ua,
      });
      p.setDefaultTimeout(3000);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.route("**/*", (r) =>
        r.request().url().startsWith(local) ? r.continue() : r.abort(),
      );
      await p.addInitScript(() => {
        Object.defineProperty(navigator, "clipboard", {
          value: { writeText: async (text) => (window.copied = text) },
        });
        navigator.share = async (data) => (window.shared = data);
      });
      await p.goto(local);
      const snap = async (name) => {
        if (process.env.SHOTS)
          await p.screenshot({ path: "/tmp/beyond-" + width + name + ".png" });
      };
      await snap("login");
      console.log(
        width,
        await p.evaluate(() => [
          document.body.dataset.activeView,
          document.documentElement.scrollWidth,
        ]),
        errors,
      );
      assert.ok(await p.isVisible("#shortcutCard"));
      assert.ok(!(await p.isVisible("#executiveTaskBoard")));
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await p.click("#shortcutAdd");
      await snap("help");
      const text = await p.innerText("#shortcutHelp");
      assert.match(
        text,
        /iPhone|iPad/.test(ua)
          ? /Safari/
          : /Android/.test(ua)
            ? /Chrome/
            : /북마크/,
      );
      if (/ChatGPT|KAKAOTALK/.test(ua)) {
        await p.click("#shortcutWeb");
        assert.match(await p.innerText("#shortcutHelp"), /외부 브라우저/);
      }
      await p.evaluate(() =>
        history.replaceState({}, "", "/?private=test#token=fake"),
      );
      await p.click("#shortcutCopy");
      await p.click("#shortcutShare");
      assert.equal(await p.evaluate(() => window.copied), url);
      assert.deepEqual(await p.evaluate(() => window.shared), {
        title: "Beyond OS · 방주 AI 업무일지",
        url,
      });
      await p.click("#shortcutClose");
      await p.goto(local);
      assert.ok(!(await p.isVisible("#shortcutCard")));
      await p.click("#settingsGearButton");
      if (await p.isVisible("#mainMenuMoreToggle"))
        await p.click("#mainMenuMoreToggle");
      await p.click("#mainMenuPopover [data-shortcut]");
      assert.ok(await p.isVisible("#shortcutDialog"));
      await p.evaluate(() => {
        navigator.clipboard.writeText = async () => {
          throw new Error("denied");
        };
      });
      await p.click("#shortcutCopy");
      assert.equal(await p.inputValue("#shortcutUrl"), url);
      if (ua.includes("Android")) {
        await p.evaluate(() => {
          const e = new Event("beforeinstallprompt", { cancelable: true });
          e.prompt = async () => (window.prompts = (window.prompts || 0) + 1);
          e.userChoice = Promise.resolve({ outcome: "dismissed" });
          dispatchEvent(e);
        });
        await p.click("#shortcutAdd");
        assert.equal(await p.evaluate(() => window.prompts), 1);
        await p.evaluate(() => dispatchEvent(new Event("appinstalled")));
        assert.ok(!(await p.isVisible("#shortcutCard")));
      } else if (!/ChatGPT|KAKAOTALK/.test(ua)) {
        await p.click("#shortcutWeb");
        assert.ok(
          await p.evaluate(() => document.activeElement.id === "authEmail"),
        );
      }
      if (ua.includes("Android")) {
        await p.reload();
        await p.click("#shortcutSlot [data-shortcut]");
        assert.ok(!(await p.isVisible("#shortcutAdd")));
      }
      await p.addInitScript(() => {
        localStorage.clear();
        Object.defineProperty(navigator, "standalone", { value: true });
      });
      await p.reload();
      assert.ok(!(await p.isVisible("#shortcutCard")));
      await p.click("#shortcutSlot [data-shortcut]");
      assert.ok(!(await p.isVisible("#shortcutAdd")));
      assert.deepEqual(errors, []);
      await p.close();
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
