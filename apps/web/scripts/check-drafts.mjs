import assert from "node:assert/strict";
import { mockCustomer } from "./check-profile.mjs";

const widths = { he: 390, en: 1366, ru: 320 };

export async function checkDrafts(browser, base) {
  for (const [lang, width] of Object.entries(widths)) {
    const root = base.origin + (lang === "he" ? "" : "/" + lang);
    const context = await browser.newContext({ ignoreHTTPSErrors: base.origin === "https://localhost",
      viewport: { width, height: 850 }, reducedMotion: "reduce" });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("dialog", dialog => dialog.accept());
      page.on("request", req => {
        if (req.method() !== "GET" && req.url().includes("/api/v1/move-requests")) errors.push("unexpected write");
      });
      const step = async expected => {
        const progress = page.getByRole("progressbar");
        await page.waitForFunction(index => document.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow") === String(index),
          expected, { timeout: 10000 });
        assert.equal(await progress.getAttribute("aria-valuenow"), String(expected));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          lang + " overflow at step " + expected);
      };
      const field = name => page.locator('[id="move-field-' + name + '"]');
      const saveHere = page.locator(".draft-preference input[type=checkbox]");
      const next = page.locator(".wizard-actions .button-primary");
      const skip = page.locator(".skip-step");
      const choose = async index => {
        await page.locator(".wizard-navigation summary").click();
        await page.locator(".wizard-navigation button").nth(index - 1).click();
        await step(index);
      };
      await page.goto(root + "/request/new/apartment");
      await saveHere.waitFor();
      await field("pickup.city").fill("Haifa");
      await field("pickup.exactAddress").fill("Example road 4");
      await page.locator(".access-details summary").first().click();
      await field("pickup.floor").fill("2");
      await page.locator(".draft-shortcut").click();
      await saveHere.check();
      await skip.click();
      await step(3);
      await field("apartmentRooms").getByRole("button").nth(2).click();
      await field("smallBoxes").fill("7");
      await next.click();
      await step(4);
      await skip.click();
      await step(5);
      await page.locator('[aria-labelledby="validation-heading"] button').first().click();
      await step(2);
      assert.equal(await field("pickup.city").inputValue(), "Haifa");
      assert.equal(await page.evaluate(() => document.activeElement.id), "move-field-destination.city");
      await field("destination.city").fill("Akko");
      await field("destination.exactAddress").fill("Example road 9");
      await choose(4);
      await field("moveDate").fill(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
      await field("preferredTime").getByRole("button").first().click();
      await field("dateFlexibility").getByRole("button").first().click();
      await field("customerComment").fill("Protect the glass");
      await next.click();
      await step(5);
      assert.equal(await page.locator("#validation-heading").count(), 0);
      assert.match(await page.locator("#wizard").innerText(), /Protect the glass/);
      const [file] = await Promise.all([page.waitForEvent("download"),
        page.locator('.draft-files button:has([data-icon="download"])').click()]);
      const filePath = await file.path();
      await page.goto(root + "/request/new/small-move");
      await saveHere.waitFor();
      assert.equal(await saveHere.isChecked(), false);
      await page.locator(".quick-items button").first().click();
      await page.locator(".quick-items button").first().click();
      await saveHere.check();
      await next.click();
      await step(3);
      await page.reload();
      await step(3);
      await choose(2);
      assert.equal(await page.locator('[id$=".quantity"]').first().inputValue(), "2");
      await page.goto(root + "/");
      await page.locator('.resume-moves a[href$="/apartment"]').click();
      await step(5);
      await choose(3);
      assert.equal(await field("smallBoxes").inputValue(), "7");
      await saveHere.uncheck();
      await page.goto(root + "/request/new/apartment");
      await saveHere.waitFor();
      assert.equal(await field("pickup.city").inputValue(), "");
      const input = page.locator(".draft-files input[type=file]");
      await input.setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{}") });
      await page.locator(".draft-files [role=status]").waitFor();
      await step(2);
      await input.setInputFiles(filePath);
      await step(5);
      assert.equal(await saveHere.isChecked(), false);
      assert.equal(await page.locator("#validation-heading").count(), 0);
      await choose(2);
      assert.equal(await field("pickup.exactAddress").inputValue(), "Example road 4");
      assert.equal(await field("pickup.floor").inputValue(), "2");
      await choose(4);
      assert.equal(await field("customerComment").inputValue(), "Protect the glass");
      await choose(6);
      assert.equal(await page.locator(".skip-step").count(), 0);
      // A guest may return on a different language page after signing in.
      await mockCustomer(page, errors);
      const otherLocale = { ru: "he", en: "ru", he: "en" }[lang];
      const prefix = otherLocale === "he" ? "" : "/" + otherLocale;
      await page.goto(base.origin + prefix + "/request/new");
      await page.locator("#request-list").waitFor();
      assert.equal(await saveHere.count(), 0);
      await input.setInputFiles(filePath);
      await step(5);
      await choose(2);
      assert.equal(await field("pickup.exactAddress").inputValue(), "Example road 4");
      assert.equal(await page.locator("html").getAttribute("lang"), otherLocale);
      assert.deepEqual(errors, []);
      console.log(lang, "draft, skip, review, reload, isolation and file round trip passed, also as customer in", otherLocale);
    } finally { await context.close(); }
  }
}
