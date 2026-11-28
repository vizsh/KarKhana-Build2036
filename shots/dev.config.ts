import { defineConfig } from "@playwright/test";

/* One-off screenshots against the running dev server: PAGE=/inspect OUT=x.png npx playwright test -c shots/dev.config.ts */
export default defineConfig({
  testDir: ".",
  testMatch: /(dev|renders|sweep|floor|film).spec.ts/,
  timeout: 180_000,
  workers: 1,
  use: { baseURL: process.env.BASE ?? "http://localhost:3000", viewport: { width: 1440, height: 900 }, launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } },
});
