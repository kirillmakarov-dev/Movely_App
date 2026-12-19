import assert from "node:assert/strict";

export async function checkSurvey(browser, base) {
  for (const [lang, width] of [["he", 320], ["ru", 320], ["en", 390]]) {
    const context = await browser.newContext({ ignoreHTTPSErrors: base.origin === "https://localhost",
      viewport: { width, height: 850 }, reducedMotion: "reduce" });
    try {
      const page = await context.newPage();
      const attempts = [];
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.route("**/api/acquisition", route => {
        attempts.push(route.request().postDataJSON());
        return route.fulfill({ status: attempts.length === 1 ? 503 : 204 });
      });
      const home = base.origin + (lang === "he" ? "/" : "/" + lang);
      const open = page.locator(".first-visit-inner > .survey-action");
      const resume = page.locator(".survey-return button");
      const send = page.locator(".survey-form [type=submit]");
      const skip = page.locator(".first-visit .survey-dismiss");
      const first = page.locator('.survey-fields select[name="discovery"]');
      const second = page.locator('.survey-fields select[name="entry"]');
      await page.goto(home);
      await page.waitForFunction(() => document.cookie.includes("mv_invite="));
      await open.click();
      assert.equal(await send.isDisabled(), true);
      await first.selectOption("search");
      await skip.click();
      await resume.click();
      assert.equal(await first.inputValue(), "search");
      await skip.click();
      await resume.waitFor();
      await page.reload();
      await resume.click();
      assert.equal(await first.inputValue(), "");
      assert.equal(await second.inputValue(), "");
      assert.equal(attempts.length, 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      const answer = lang === "en" ? { discovery: "direct", entry: "" } : { discovery: "", entry: "search" };
      await (answer.entry ? second : first).selectOption(answer.entry || answer.discovery);
      await send.click();
      await page.locator(".survey-form [role=alert]").waitFor();
      assert.equal(await first.inputValue(), answer.discovery);
      assert.equal(await second.inputValue(), answer.entry);
      await send.click();
      await page.locator(".first-visit [role=status]").waitFor();
      assert.equal(attempts.length, 2);
      assert.deepEqual(attempts[0], attempts[1]);
      assert.equal(attempts[1].discovery, answer.discovery);
      assert.equal(attempts[1].entry, answer.entry);
      assert.equal(attempts[1].event, "survey");
      await page.reload();
      assert.equal(await page.locator(".first-visit, .survey-return").count(), 0);
      assert.deepEqual(errors, []);
      console.log(lang, "optional survey skip, return, single answer and retry passed");
    } finally { await context.close(); }
  }
}
