import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright-core";
import { checkDrafts } from "./check-drafts.mjs";
import { checkProfile } from "./check-profile.mjs";
import { checkSurvey } from "./check-survey.mjs";

const base = new URL(process.argv[2] || "http://127.0.0.1:3000");
const screenshots = process.env.MOVELY_SCREENSHOTS;
assert.ok(["localhost", "127.0.0.1"].includes(base.hostname), "Use an isolated local server.");
const routes = [
  "", "/for-movers", "/request/new", "/request/new/apartment", "/request/new/small-move",
  "/auth", "/help", "/accessibility", "/privacy", "/terms", "/legal/versions",
  "/account", "/account/requests", "/account/support", "/account/support/new",
  "/mover", "/mover/profile", "/mover/requests", "/mover/leads", "/mover/offers",
  "/mover/premium", "/mover/wallet", "/requests", "/admin/businesses", "/admin/support",
];
const keyRoutes = ["", "/for-movers", "/request/new/small-move", "/auth", "/mover/profile"];
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];
let layouts = 0;

async function checkLayout(page, width, lang, route) {
  const where = [lang, route || "/", width].join(" ");
  await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
  // Chromium updates innerWidth before it has applied the new media queries and srcset.
  await page.waitForFunction(w => innerWidth === w && matchMedia("(width: " + w + "px)").matches,
    width, { timeout: 5000 });
  await page.waitForFunction(() => {
    const fits = document.documentElement.scrollWidth <= innerWidth + 1;
    const loaded = [...document.images].every(image => image.complete && image.naturalWidth);
    return fits && loaded && document.fonts.status === "loaded";
  }, null, { timeout: 6000 }).catch(() => { throw new Error(where + " did not fit or load images and fonts"); });
  const state = await page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await document.fonts.ready;
    await Promise.all([...document.images].map(image => image.decode()));
    const root = document.documentElement;
    const labels = document.querySelectorAll("main h1, main h2, main button, .desktop-nav a");
    return {
      lang: root.lang, dir: root.dir, main: !!document.querySelector("main"),
      overflow: root.scrollWidth - innerWidth,
      hebrew: [...labels].some(element => /[\u0590-\u05ff]/.test(element.innerText)),
    };
  });
  assert.equal(state.lang, lang, where);
  assert.equal(state.dir, lang === "he" ? "rtl" : "ltr", where);
  assert.ok(state.main, where + " missing main");
  assert.ok(state.overflow <= 1, where + " overflow " + state.overflow);
  if (lang !== "he") assert.ok(!state.hebrew, where + " unexpected Hebrew label");
  if (screenshots && keyRoutes.includes(route) && [390, 1366].includes(width)) {
    const name = [route.split("/").pop() || "home", lang, width].join("-") + ".png";
    await page.screenshot({ path: path.join(screenshots, name), fullPage: !route });
  }
  layouts++;
}

async function guestRequest(page, lang) {
  const item = page.locator(".quick-items button").first();
  await item.click();
  await item.click();
  assert.equal(await page.locator('[id$=".quantity"]').first().inputValue(), "2");
  const panel = page.locator("details.mover-message");
  await panel.locator("summary").click();
  const message = panel.locator("textarea");
  assert.equal(await message.getAttribute("lang"), lang);
  assert.equal(await message.getAttribute("dir"), lang === "he" ? "rtl" : "ltr");
  await panel.locator("select").selectOption("ru");
  assert.match(await message.inputValue(), /Диван × 2/);
  await page.locator("#wizard button.button-primary").click();
  await page.locator('[id="move-field-pickup.city"]').fill("Haifa");
  await page.locator('[id="move-field-pickup.exactAddress"]').fill("PRIVATE street 101");
  await panel.locator("select").selectOption("en");
  const text = await message.inputValue();
  assert.match(text, /Haifa/);
  assert.ok(!text.includes("PRIVATE"));
}

try {
  for (const lang of ["he", "ru", "en"]) {
    const page = await browser.newPage({
      viewport: { width: 320, height: 844 }, reducedMotion: "reduce",
      ignoreHTTPSErrors: base.origin === "https://localhost", // disposable local Caddy certificate
    });
    page.on("pageerror", error => errors.push([page.url(), error.message]));
    page.on("request", request => {
      const url = new URL(request.url());
      if (url.protocol.startsWith("http") && url.origin !== base.origin) errors.push(["external request", url.origin]);
    });
    for (const route of routes) {
      const prefix = lang === "he" ? "" : "/" + lang;
      const response = await page.goto(base.origin + prefix + route, { timeout: 45000 });
      assert.ok(response.ok(), response.url());
      if (!route) {
        await page.locator(".move-option").first().waitFor();
        const social = await page.locator('meta[property="og:image"]').getAttribute("content");
        assert.equal(new URL(social).pathname, "/og-" + lang + ".png");
      }
      if (route === "/request/new/apartment") {
        await page.waitForFunction(() => document.querySelectorAll("datalist option").length > 1000);
      }
      for (const width of keyRoutes.includes(route) ? [1366, 1120, 768, 390, 320] : [1366, 320]) {
        await checkLayout(page, width, lang, route);
      }
      if (route === "/request/new/small-move") await guestRequest(page, lang);
    }
    await page.close();
    console.log(lang, routes.length, "routes checked");
  }
  assert.deepEqual(errors, []);
  console.log("Chrome passed", layouts, "layouts and all three guest flows");
  await checkDrafts(browser, base);
  await checkProfile(browser, base);
  await checkSurvey(browser, base);
} finally {
  await browser.close();
}
