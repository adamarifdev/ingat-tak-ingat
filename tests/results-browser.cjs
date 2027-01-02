// Optional local browser regression after npm run build. Use a Playwright
// installation with Chromium, or set BROWSER=webkit. No account is required.
const { strict: assert } = require("node:assert");
const fs = require("node:fs");
const playwright = require("playwright");
const engine = process.env.BROWSER || "chromium";
const script = require("esbuild").buildSync({
  stdin: {
    resolveDir: process.cwd(),
    loader: "tsx",
    contents: `
   import Practice from "./app/practice";
   import {FitStage} from "./app/viewport";
   import {createRoot} from "react-dom/client";
   const tester={id:"local",name:"Player",handle:"test",avatar:"",ready:false,practiceBots:["Amir","Sofia","Mia","Faris"]};
   const noop=()=>{};
   createRoot(document.querySelector("main")).render(
     <FitStage screenKey="practice">
       <Practice me={tester} notify={message=>{throw Error(message)}} feedback={noop} exit={noop} turnFeedback={noop} soundEffect={noop}/>
     </FitStage>
   );
 `,
  },
  define: { "process.env.NODE_ENV": '"production"' },
  loader: { ".css": "empty" },
  jsx: "automatic",
  bundle: true,
  write: false,
}).outputFiles[0].text;
const chunks = ".next/static/chunks";
const styles = fs
  .readdirSync(chunks)
  .filter((f) => f.endsWith(".css"))
  .map((f) => fs.readFileSync(chunks + "/" + f, "utf8"))
  .filter((css) => css.includes(".fanGame"))
  .sort((a,b)=>b.length-a.length)
  .join("\n");
async function run() {
  const browser = await playwright[engine].launch({
    executablePath:
      process.env.BROWSER_PATH || playwright[engine].executablePath(),
  });
  try {
    const p = await browser.newPage({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
    });
    p.setDefaultTimeout(15000);
    const errors = [],
      traffic = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route(/^https?:/, (r) => {
      if (r.request().isNavigationRequest())
        return r.fulfill({
          contentType: "text/html",
          body: '<!doctype html><html data-theme="emerald"><meta name="viewport" content="width=device-width,initial-scale=1"><main></main>',
        });
      traffic.push(r.request().url());
      return r.abort();
    });
    await p.goto("http://localhost/");
    await p.addStyleTag({ content: styles });
    await p.addScriptTag({ content: script });
    const click = (selector) => p.locator(selector).first().click();
    const visible = (selector) =>
      p.locator(selector).first().waitFor({ state: "visible" });
    const finish = async () => {
      await click(".fanGame .testTools");
      await click(".testFinishGame");
    };
    await p.locator('[aria-label="Games per set"]').selectOption("2");
    await click(".testOption input");
    await click(".testSetup .btn");
    await finish();
    await visible('[data-final="flip"]');
    await click(".skipFinal");
    await visible(".roundResults");
    assert.equal(await p.locator(".roundRanks li").count(), 5);
    await click(".rankTabs button:nth-child(2)");
    await click(".roundFooter .btn");
    await visible(".readyControl small");
    await click(".roundFooter .btn");
    await p.waitForFunction(() =>
      document
        .querySelector(".readyControl")
        ?.textContent.includes("4/5 ready"),
    );
    assert.equal(await p.locator(".roundFooter .btn").innerText(), "Ready up");
    for (let i = 0; i < 2; i++) {
      await click(".viewFinal");
      await visible('[data-final="review"]');
      assert.equal(await p.locator(".finalFace").count(), 20);
      await click('[aria-label="Inspect Amir"]');
      await visible(".finalHand");
      assert.equal(await p.locator(".finalHand button").count(), 0);
      if (!i) {
        await click(".returnFinal");
        await p.locator(".finalHand").waitFor({ state: "hidden" });
        await click(".finalBar button:first-child");
        assert.equal(
          await p
            .locator(".rankTabs button:nth-child(2)")
            .getAttribute("aria-pressed"),
          "true",
        );
      }
    }
    await click(".finalBar .btn");
    await visible(".gatherCards");
    await visible(".reshufflePackets");
    assert.equal(await p.locator(".cameraSwitchDock").count(), 0);
    await p.setViewportSize({ width: 390, height: 844 });
    await visible(".rotateNotice");
    await p.setViewportSize({ width: 844, height: 390 });
    await p.locator(".dealIntro").waitFor({ state: "hidden" });
    await p.emulateMedia({ reducedMotion: "reduce" });
    await finish();
    await visible(".roundResults");
    assert.equal(await p.locator(".readyControl").count(), 0);
    assert.equal(await p.locator(".roundFooter .btn").innerText(), "New test");
    await click(".viewFinal");
    await click('[aria-label="Inspect You"]');
    await visible(".finalHand");
    await click(".returnFinal+button");
    await click(".roundFooter .btn");
    await visible(".testSetup");
    assert.deepEqual(errors, []);
    assert.deepEqual(traffic, []);
    console.log(
      engine,
      "passed results, skip, readiness, inspection, redeal, rotation and reduced motion with no network traffic",
    );
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
