import { test, expect } from "@playwright/test";
import { examples, schemes, blockExternalRequests } from "./helpers.js";
import { axe, summarize } from "./support/page.js";
import { revealEach } from "./support/reveal.js";

for (const path of examples) {
  test.describe(path, () => {
    for (const colorScheme of schemes) {
      test(`has no axe violations (${colorScheme})`, async ({ page, baseURL }) => {
        const external = await blockExternalRequests(page, baseURL ?? "");
        await page.emulateMedia({ colorScheme });
        await page.goto(path, { waitUntil: "networkidle" });

        const { violations } = await axe(page);
        expect(violations, summarize(violations)).toEqual([]);

        await revealEach(page, async (state) => {
          const open = await axe(page);
          expect(open.violations, `${state}\n${summarize(open.violations)}`).toEqual([]);
        });

        expect(external, "external network requests").toEqual([]);
      });
    }

    test("renders differently in light and dark", async ({ page }) => {
      /** @param {"light" | "dark"} colorScheme */
      const sample = async (colorScheme) => {
        await page.emulateMedia({ colorScheme });
        await page.goto(path);
        return page.evaluate(() => {
          const body = getComputedStyle(document.body);
          const root = getComputedStyle(document.documentElement);
          return { background: root.backgroundColor, color: body.color };
        });
      };
      const light = await sample("light");
      const dark = await sample("dark");
      expect(light.background).not.toEqual(dark.background);
      expect(light.color).not.toEqual(dark.color);
    });
  });
}

test("data-color-scheme forces a scheme regardless of the user preference", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("examples/base.html");
  const light = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  await page.evaluate(() => document.documentElement.setAttribute("data-color-scheme", "dark"));
  const forcedDark = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  expect(forcedDark).not.toEqual(light);

  await page.emulateMedia({ colorScheme: "dark" });
  await page.evaluate(() => document.documentElement.setAttribute("data-color-scheme", "light"));
  const forcedLight = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  expect(forcedLight).toEqual(light);
});
