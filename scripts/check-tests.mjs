// @ts-check
/*
 * Lint for the Playwright suite (tests/). Each rule exists because the mistake
 * was made before; every message names the fix. Zero dependencies, like
 * check-tokens.mjs and check-markup.mjs. Usage: node scripts/check-tests.mjs [dir]
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** @typedef {{ name: string, pattern: RegExp, fix: string }} LineRule */

/** @type {LineRule[]} */
const LINE_RULES = [
  { name: "sleep", pattern: /\bwaitForTimeout\(|(?<![.\w])setTimeout\(/, fix: "wait on state: use a web-first assertion (await expect(locator)...), or page.clock.runFor() to pass time without waiting. For a slow network, delay in page.route with setTimeout from node:timers/promises" },
  { name: "box fallback", pattern: /\?\.(?:x|y|width|height)\)?\s*\?\?/, fix: "a missing element must fail, not read as 0: use box(locator) from tests/support/page.js" },
  { name: "box guard", pattern: /\bif \(!?(?:box|\w*Box|rect)\b/, fix: "do not skip a step when the element is not rendered: use box(locator) from tests/support/page.js, which throws" },
  { name: "swallowed error", pattern: /\.catch\(\(\) => \{\s*\}\)/, fix: "let the failure show; if a rejection is expected, assert it with await expect(promise).rejects" },
  { name: "eval", pattern: /\(0, eval\)/, fix: "do not ship function source into the page: call page.evaluate(fn, arg), or add the helper to tests/support/in-page.js" },
];

/** Files whose engine skip predates the rule and is already backed by testIgnore in playwright.config.js. Delete the entry with the skip. */
const ENGINE_SKIP_ALLOWED = new Set(["visual.spec.js"]);

/** Top-level function declarations: `function f`, `async function f`, `const f = (...) =>`, `const f = async (...) =>`. */
const DECLARATION = /^(?:export )?(?:(?:async )?function\s+(\w+)|const\s+(\w+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>)/;

/** @param {string} dir @returns {string[]} */
const jsFiles = (dir) =>
  readdirSync(dir, { recursive: true })
    .map((name) => join(dir, String(name)))
    .filter((file) => file.endsWith(".js"))
    .sort();

/**
 * @param {string} dir
 * @returns {string[]} one message per violation
 */
export function checkTests(dir) {
  /** @type {string[]} */
  const errors = [];
  /** @type {Map<string, Set<string>>} */
  const declaredIn = new Map();
  for (const file of jsFiles(dir)) {
    const name = relative(ROOT, file).split(sep).join("/");
    const text = readFileSync(file, "utf8");
    text.split("\n").forEach((line, i) => {
      const where = `${name}:${i + 1}`;
      const trimmed = line.trim();
      if (/^(\/\/|\/\*|\*)/.test(trimmed)) return;
      for (const rule of LINE_RULES) if (rule.pattern.test(line)) errors.push(`${where}: ${rule.name}: ${rule.fix}`);
      const declared = DECLARATION.exec(line);
      const helper = declared?.[1] ?? declared?.[2];
      if (helper) declaredIn.set(helper, (declaredIn.get(helper) ?? new Set()).add(name));
    });
    if (!ENGINE_SKIP_ALLOWED.has(name.split("/").pop() ?? "")) for (const m of text.matchAll(/test\.skip\(([^,]*)/g)) {
      if (!m[1].includes("browserName")) continue;
      const line = text.slice(0, m.index).split("\n").length;
      errors.push(`${name}:${line}: engine skip: route by engine in playwright.config.js: tag the test { tag: "@chromium" } (or @firefox, @no-firefox), so the other projects never schedule it`);
    }
  }
  for (const [helper, files] of declaredIn) {
    if (files.size > 1) errors.push(`${helper} is declared in ${[...files].join(", ")}: keep one copy in tests/support/ and import it`);
  }
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const errors = checkTests(process.argv[2] ?? join(ROOT, "tests"));
  for (const error of errors) console.error(error);
  if (errors.length) {
    console.error(`\n${errors.length} problem${errors.length === 1 ? "" : "s"} in tests/.`);
    process.exit(1);
  }
  console.log("tests/ passes the test rules.");
}
