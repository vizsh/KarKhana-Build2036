import { test } from "@playwright/test";

/* Record the autopilot film on the production build. Run headed for real GPU rendering. */
test("record the film", async ({ browser }) => {
  test.setTimeout(420_000);
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, recordVideo: { dir: "shots/out/film", size: { width: 1600, height: 900 } } });
  const page = await ctx.newPage();
  await page.goto("/?autoplay=1");
  await page.waitForTimeout(3000);
  // wait until the film ends (the caption bar disappears after the last chapter)
  await page.waitForSelector("text=Explore it yourself", { timeout: 360_000 });
  await page.waitForTimeout(4500);
  await ctx.close();
});
