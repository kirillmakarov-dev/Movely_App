import assert from "node:assert/strict";
import path from "node:path";

// Use an isolated synthetic owner without changing real accounts or opening registration.
export async function mockCustomer(page, errors) {
  const customer = {
    id: "cccccccc-1111-4111-8111-111111111111", firstName: "Demo", lastName: "Owner", email: null,
    phone: null, phoneVerified: true, role: "Customer", businessId: null, businessStatus: null,
    subscriptionStatus: null, hasCurrentPolicyAcceptance: true,
  };
  await page.route("**/api/v1/**", route => {
    const req = route.request();
    if (req.method() !== "GET") {
      errors.push("Unexpected write to " + req.url());
      return route.abort();
    }
    switch (new URL(req.url()).pathname) {
      case "/api/v1/auth/me": return route.fulfill({ json: customer });
      case "/api/v1/auth/capabilities": return route.fulfill({ json: { policyAcceptanceAvailable: true,
        googleSignInAvailable: false, googleClientId: null, phoneVerificationAvailable: false } });
      case "/api/v1/businesses/me": return route.fulfill({ status: 404, json: { errorCode: "BUSINESS_NOT_FOUND" } });
      case "/api/v1/me/move-requests": return route.fulfill({ json: [] });
      case "/api/v1/localities": return route.continue();
      default: return route.abort();
    }
  });
}

export async function checkProfile(browser, base) {
  for (const [lang, width, city] of [["he", 320, "חיפה"], ["ru", 390, "Хайфа"], ["en", 1366, "Haifa"]]) {
    const context = await browser.newContext({ ignoreHTTPSErrors: base.origin === "https://localhost",
      viewport: { width, height: 850 }, reducedMotion: "reduce" });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("dialog", dialog => dialog.accept());
      await mockCustomer(page, errors);
      const root = base.origin + (lang === "he" ? "" : "/" + lang);
      await page.goto(root + "/mover/profile");
      const entry = name => page.locator('input[name="' + name + '"]');
      const catalog = page.locator('option[value="4000"]');
      await catalog.waitFor({ state: "attached" });
      assert.ok((await catalog.textContent()).includes(city));
      await entry("name").fill("Demo Movers");
      await entry("registrationNumber").fill("012-345-678");
      assert.equal(await entry("registrationNumber").inputValue(), "012345678");
      const search = page.locator("input[aria-describedby=service-area-help]");
      await search.fill(city);
      await search.press("Enter");
      const selected = page.locator("form li bdi");
      await selected.waitFor();
      assert.ok((await selected.innerText()).includes(city));
      const authority = page.locator('form input[type="checkbox"][required]').first();
      await authority.check();
      const [file] = await Promise.all([page.waitForEvent("download"),
        page.locator('.draft-files button:has([data-icon="download"])').click()]);
      await page.reload();
      await catalog.waitFor({ state: "attached" });
      assert.equal(await entry("name").inputValue(), "");
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"),
        page.locator(".business-draft-actions button").click()]);
      await page.evaluate(() => {
        window.dispatchEvent(new Event("blur"));
        window.dispatchEvent(new Event("focus"));
      });
      await chooser.setFiles(await file.path());
      await selected.waitFor();
      assert.equal(await entry("name").inputValue(), "Demo Movers");
      assert.equal(await entry("registrationNumber").inputValue(), "012345678");
      assert.ok((await selected.innerText()).includes(city));
      assert.equal(await authority.isChecked(), false);
      assert.equal(await page.locator("form:has(.draft-files)").evaluate(form => form.checkValidity()), false);
      await entry("registeredAddress").fill("Example 10");
      await entry("representativeName").fill("Demo Owner");
      await authority.check();
      assert.equal(await page.locator("form:has(.draft-files)").evaluate(form => form.checkValidity()), true);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      assert.deepEqual(errors, []);
      if (process.env.MOVELY_SCREENSHOTS) await page.screenshot({
        path: path.join(process.env.MOVELY_SCREENSHOTS, "profile-form-" + lang + ".png"), fullPage: true });
      console.log(lang, "profile file, service area, completion and renewed consent passed with mocked account");
    } finally { await context.close(); }
  }
}
