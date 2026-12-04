// @ts-check
import { defineConfig, devices } from "@playwright/test";

// PORT lets parallel worktrees run tests at once without reusing each other's server.
const port = Number(process.env.PORT) || 4173;

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  expect: {
    toHaveScreenshot: {
      // Defaults are disabled animations, a hidden caret and CSS pixels. maxDiffPixels
      // is explicit so one changed pixel fails the shot: a 1px border cannot pass.
      // https://playwright.dev/docs/test-snapshots
      animations: "disabled",
      caret: "hide",
      scale: "css",
      maxDiffPixels: 0,
      timeout: 15_000,
      stylePath: "tests/visual-screenshot.css",
      pathTemplate: "{testDir}/__screenshots__/{arg}{-projectName}{-snapshotSuffix}{ext}",
    },
  },
  use: {
    baseURL: `http://127.0.0.1:${port}/`,
  },
  // Which engine runs a test is decided here, never inside the test: a test.skip on
  // browserName still schedules the test and reports it skipped. scripts/check-tests.mjs
  // rejects it. Tag the test instead (https://playwright.dev/docs/test-annotations#tag-tests):
  //   @chromium    only Chromium: forced-colors and CDP emulation, tests that read files only
  //   @firefox     only Firefox: it alone paints real :visited
  //   @no-firefox  not Firefox: it has no isMobile emulation
  projects: [
    { name: "chromium", grepInvert: /@firefox/, use: { ...devices["Desktop Chrome"] } },
    // Screenshot baselines are Linux Chromium only (tests/visual.spec.js).
    { name: "firefox", testIgnore: /visual\.spec\.js/, grepInvert: /@chromium|@no-firefox/, use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", testIgnore: /visual\.spec\.js/, grepInvert: /@chromium|@firefox/, use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: `node scripts/serve.mjs ${port}`,
    url: `http://127.0.0.1:${port}/examples/base.html`,
    reuseExistingServer: !process.env.CI,
  },
});
