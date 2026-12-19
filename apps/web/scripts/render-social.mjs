// Render the shared brand, vector artwork and localized headings at the link-preview size.
import { chromium } from "playwright-core";
import { fileURLToPath } from "node:url";

const base = new URL(process.argv[2] || "http://127.0.0.1:3000");
if (!["127.0.0.1", "localhost"].includes(base.hostname)) throw new Error("Use a local web server.");
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const language of ["ru", "en", "he"]) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce" });
    await page.goto(new URL(language === "he" ? "/" : "/" + language, base).href);
    await page.locator(".hero-title").waitFor();
    await page.evaluate(() => {
      const hero = document.querySelector(".home-hero").cloneNode(true);
      const copy = hero.querySelector(".hero-content");
      copy.replaceChildren(document.querySelector(".site-header .brand-mark").cloneNode(true),
        copy.querySelector(".hero-title"), copy.querySelector(".hero-location"));
      document.body.replaceChildren(hero);
    });
    await page.addStyleTag({ content: `
      .hero-layout { width: 100%; padding: 0 56px; height: 630px; grid-template-columns: 43% 57%; gap: 0; }
      .brand-mark { font-size: 42px; gap: 14px; }
      .brand-symbol { width: 54px; height: 54px; border-radius: 18px; }
      .brand-symbol svg { width: 34px; height: 34px; }
      .hero-title { font-size: 78px; line-height: 1.1; margin: 42px 0; }
      html[lang="en"] .hero-title { font-size: 71px; }
      .hero-location { font-size: 28px; gap: 10px; color: var(--ink-soft); }
      .hero-location svg { width: 32px; height: 32px; color: var(--brand); }
      .van-illustration { transform: translateY(18px); }
    ` });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await document.querySelector(".van-illustration").decode();
      if (document.documentElement.scrollWidth > 1200 || document.documentElement.scrollHeight > 630)
        throw new Error("Social image exceeds the frame.");
    });
    const path = fileURLToPath(new URL("../public/og-" + language + ".png", import.meta.url));
    await page.screenshot({ path });
    await page.close();
  }
} finally {
  await browser.close();
}
