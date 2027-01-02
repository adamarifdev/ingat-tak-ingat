// Optional Playwright regression against a local production build. Build with
// NEXT_PUBLIC_SUPABASE_URL=https://localtest.supabase.co and
// NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=localmock, then next start -p 3490.
// All account and party responses are local. No Supabase project is needed.
const assert = require("node:assert/strict");
const engine = require("playwright")[process.env.BROWSER || "chromium"];
const origin = "http://localhost:3490";
const id = "11111111-2222-4333-8444-000000000001";

async function run() {
  const browser = await engine.launch({ executablePath: process.env.BROWSER_PATH || engine.executablePath() });
  try {
    const p = await browser.newPage({ serviceWorkers: "block" });
    p.setDefaultTimeout(5000);
    const errors = [], actions = [];
    let handle = "mada";
    p.on("pageerror", error => errors.push(error.message));
    await p.addInitScript(id => {
      localStorage.setItem("sb-localtest-auth-token", JSON.stringify({
        access_token: "local.mock.token", refresh_token: "local", token_type: "bearer",
        expires_at: Math.floor(Date.now()/1000) + 3600, user: {id, user_metadata: {}, app_metadata: {}},
      }));
    }, id);
    await p.route(/^https?:/, route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname !== "/api/game") return route.continue();
      const { kind } = route.request().postDataJSON();
      actions.push(kind);
      const me = {id, name: "Adam", handle, ready: false, avatar: ""};
      if (handle === "test" || handle === "test2") me.practiceBots = ["Amir", "Mia"];
      return route.fulfill({json: kind === "home" ? {
        me, wardrobe: {id, games: 400, wins: 300, selected: {back: "classic", theme: "plum", title: "strategist"}},
      } : { stats: [], history: [] }});
    });
    const home = async () => {
      actions.length = 0;
      await p.goto(origin);
      await p.locator(".homeMenu:not([inert])").waitFor();
      assert.deepEqual(actions, ["home"]);
      assert.equal(await p.locator(".homeIdentity .titleMark").innerText(), "Grand Strategist");
      assert.equal(await p.locator("html").getAttribute("data-theme"), "plum");
    };
    await home();
    for (const [width, height] of [[320,568], [568,320], [390,844], [844,390], [1440,900]]) {
      await p.setViewportSize({width, height});
      await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const layout = await p.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll(".homeScreen button"));
        const tiles = Array.from(document.querySelectorAll(".homeBrowse nav button"), e => e.getBoundingClientRect());
        return {
          fit: buttons.every(e => {
            const r = e.getBoundingClientRect();
            return r.height >= 44 && r.top >= 0 && r.bottom <= innerHeight &&
              r.left >= 0 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth + 1;
          }),
          columns: new Set(tiles.map(r => r.x)).size,
          rows: new Set(tiles.map(r => r.y)).size,
          equal: tiles.every(r => Math.abs(r.width - tiles[0].width) < .1 && r.height === tiles[0].height),
        };
      });
      assert.deepEqual(layout, {fit:true, columns:2, rows:3, equal:true}, width+"x"+height);
    }
    assert.deepEqual(actions, ["home"]);
    await p.locator(".homeProfile .avatar").click();
    await p.locator(".myProfile").waitFor();
    for (const [label, selector] of [
      ["Join party", ".joinParty"], ["Leaderboard", ".rankingHeader"],
      ["Achievements", ".achievementGalleryScreen"], ["Friends", ".friendsScreen"],
      ["Game history", ".recordScreen"], ["Collection", ".collection"],
      ["How to play", '[aria-label="How to play"]'], ["Settings", ".settingsLogout"],
    ]) {
      await home();
      await p.getByRole("button", {name:label, exact:true}).click();
      await p.locator(selector).first().waitFor();
    }
    for (handle of ["mada", "test", "test2"]) {
      await home();
      assert.equal(await p.locator(".homePractice").count(), handle === "mada" ? 0 : 1);
      if (handle !== "test2") {
        await Promise.all([p.waitForResponse(r => r.url() === origin + "/api/game"), p.getByRole("button", {name:"Create party"}).click()]);
        await p.locator(".homeActions button:disabled").waitFor({state:"hidden"});
        assert.ok(actions.includes("create"));
      } else assert.equal(await p.locator(".homeActions button").count(), 1);
      if (handle !== "mada") {
        await p.locator(".homePractice").click();
        await p.locator(".testSizes").waitFor();
      }
    }
    assert.deepEqual(errors, []);
    console.log("Home layout, navigation and tester access passed");
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
