/** The app shell examples and viewports shared by the app-shell specs. */

export const ERP = "examples/app-shell.html";
export const CONTAINED = "examples/layouts/app-shell.html";
export const PAGE = "examples/layouts/app-shell-page.html";
export const WIDE = { width: 1440, height: 900 };
export const MID = { width: 900, height: 900 };
export const NARROW = { width: 375, height: 812 };

/** @param {import("@playwright/test").Page} page */
export const menu = (page) => page.getByRole("button", { name: "Menu" });
/** @param {import("@playwright/test").Page} page */
export const details = (page) => page.getByRole("button", { name: "Details" });
