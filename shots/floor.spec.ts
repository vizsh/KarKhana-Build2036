import { test } from "@playwright/test";

test("floor interactions", async ({ page }) => {
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 160)));
  await page.goto("/floor");
  await page.waitForTimeout(12000);
  await page.getByRole("button", { name: "Heat map" }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "shots/out/floor-heat.png" });
  await page.getByRole("button", { name: /^CNC-04, / }).click();
  await page.waitForTimeout(4000);
  await page.screenshot({ path: "shots/out/floor-cnc04.png" });
  console.log("ERRORS", JSON.stringify(errs.slice(0, 3)));
});
