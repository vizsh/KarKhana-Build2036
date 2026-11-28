import { test } from "@playwright/test";

/* Beauty renders of our own twins for the landing page (dev server). npx playwright test -c shots/dev.config.ts shots/renders.spec.ts */
const SHOTS: [string, string][] = [
  ["cnc-04-fault", "/twins/cnc-04?clean=1&scenario=bearing-spall&view=exterior&u=0.74"],
  ["cnc-04-xray", "/twins/cnc-04?clean=1&scenario=bearing-spall&view=cutaway&u=0.72"],
  ["cnc-04-exploded", "/twins/cnc-04?clean=1&scenario=bearing-spall&view=exploded&u=0.5"],
  ["lathe-05", "/twins/lathe-05?clean=1&scenario=chuck-imbalance&view=exterior&u=0.55"],
  ["comp-06", "/twins/comp-06?clean=1&scenario=air-leak&view=cutaway&u=0.7"],
  ["pv-roof", "/twins/pv-roof?clean=1&scenario=string-fault&view=exterior&u=0.4486"],
  ["pv-roof-thermal", "/twins/pv-roof?clean=1&scenario=string-fault&view=thermal&u=0.4486"],
];

for (const [name, url] of SHOTS) {
  test(`render ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1056 });
    await page.goto(url);
    await page.addStyleTag({ content: "header{display:none!important} nextjs-portal{display:none!important}" });
    await page.waitForTimeout(16000);
    await page.screenshot({ path: `shots/out/render-${name}.png` });
  });
}
