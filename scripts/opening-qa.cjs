const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const url = "http://127.0.0.1:18947/";
const server = spawn("python3", ["-m","http.server","18947","--bind","127.0.0.1"], {stdio:"ignore"});
(async () => {
  let browser;
  try {
    await new Promise(resolve => setTimeout(resolve,500));
    browser = await chromium.launch({executablePath:process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"});
    for (const [width,height] of [[390,844],[320,568],[820,1180],[1440,900],[844,390]]) {
      const page = await browser.newPage({viewport:{width,height},hasTouch:true});
      const errors = [];
      page.on("pageerror",err=>errors.push(err.message));
      await page.route("**/*",r=>r.request().url().startsWith(url) ? r.continue() : r.abort());
      page.setDefaultTimeout(3000);
      await page.goto(url);
      const opening = page.locator("#worklogOpening");
      assert.ok(await opening.isVisible());
      const box = await opening.locator(".signature").boundingBox();
      assert.ok(box.x>=0 && box.y>=0 && box.x+box.width<=width && box.y+box.height<=height);
      if (process.env.SHOTS) {
        await opening.evaluate(el=>el.getAnimations({subtree:true}).forEach(a=>{a.pause();a.currentTime=1500;}));
        await page.screenshot({path:'/tmp/worklog-launch-'+width+'.png'});
        await opening.evaluate(el=>el.getAnimations({subtree:true}).forEach(a=>a.play()));
      }
      if (width===320) await opening.tap();
      if (width===820) await page.keyboard.press("Escape");
      await opening.waitFor({state:"detached",timeout:width===320||width===820 ? 300 : 2900});
      await page.locator("#loginButton").waitFor({state:"visible"});
      await page.emulateMedia({reducedMotion:"reduce"});
      await page.reload();
      assert.equal(await opening.count(),0);
      assert.deepEqual(errors,[]);
      console.log("PASS",width,height);
      await page.close();
    }
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
