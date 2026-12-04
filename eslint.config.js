// Structure gate for our JavaScript. Every limit below is a lint error whose
// message names the fix. Do not raise a limit or add an inline disable
// (`noInlineConfig` ignores them and local/no-bypass-comments rejects them):
// split the file or function instead.
// https://eslint.org/docs/latest/use/configure/configuration-files
import js from "@eslint/js";
import globals from "globals";

const sizeAndShape = {
  "max-lines": ["error", { max: 400, skipBlankLines: true, skipComments: true }],
  "max-lines-per-function": [
    "error",
    { max: 80, skipBlankLines: true, skipComments: true, IIFEs: true },
  ],
  complexity: ["error", 12],
  "max-depth": ["error", 4],
  "max-params": ["error", 4],
};

const hygiene = {
  "no-nested-ternary": "error",
  eqeqeq: ["error", "always"],
  "no-var": "error",
  "prefer-const": "error",
};

const banned = (pattern, message) => ({ selector: pattern, message });

// A local rule, because no-warning-comments cannot carry a message that names the fix.
const BYPASS = /@ts-(?:ignore|expect-error|nocheck)|eslint-disable/;
const local = {
  rules: {
    "no-bypass-comments": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          bypass:
            "Do not silence a check with '{{ text }}'. Fix the code the check flags: split the function or file, narrow the type, or build nodes instead of HTML strings.",
        },
      },
      create: (context) => ({
        Program() {
          for (const comment of context.sourceCode.getAllComments()) {
            const found = comment.value.match(BYPASS);
            if (found) context.report({ loc: comment.loc, messageId: "bypass", data: { text: found[0] } });
          }
        },
      }),
    },
  },
};
const noBypassComments = { "local/no-bypass-comments": "error" };

const noInnerHtml = [
  banned(
    "AssignmentExpression[left.property.name=/^(innerHTML|outerHTML)$/]",
    "Do not assign innerHTML or outerHTML. Build nodes with document.createElement, createElementNS and append, or clone a <template>.",
  ),
  banned(
    "CallExpression[callee.property.name=/^(insertAdjacentHTML|createContextualFragment)$/]",
    "Do not parse HTML strings in an element. Build nodes with document.createElement and append, or clone a <template>.",
  ),
];

export default [
  {
    ignores: ["demos/**", "_site/**", "node_modules/**", "test-results/**", "playwright-report/**"],
  },
  {
    linterOptions: { noInlineConfig: true },
    plugins: { local },
  },
  {
    files: ["web-components/**/*.js", "site/**/*.{js,mjs}", "scripts/**/*.mjs", "playwright.config.js"],
    ...js.configs.recommended,
  },
  {
    files: ["web-components/**/*.js", "site/**/*.{js,mjs}", "scripts/**/*.mjs", "playwright.config.js"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: globals.node },
    rules: { ...sizeAndShape, ...hygiene, ...noBypassComments },
  },
  {
    files: ["web-components/**/*.js", "site/assets/**/*.js"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["web-components/**/*.js"],
    languageOptions: { globals: { ...globals.browser, process: "off", Buffer: "off" } },
    rules: {
      "no-restricted-syntax": [
        "error",
        banned(
          "ImportDeclaration, ImportExpression",
          "web-components/ files are dependency-free modules: no import. Inline the helper in this element.",
        ),
        ...noInnerHtml,
      ],
    },
  },
  {
    files: ["site/lib/**/*.mjs"],
    ignores: ["site/lib/discovery/repo.mjs"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["node:fs", "node:fs/*", "fs", "fs/*"],
              message:
                "Only site/lib/discovery/repo.mjs reads the disk. Take a repo (createRepo) argument or a discovered Model field instead.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["site/build.mjs", "scripts/**/*.mjs"],
    rules: { "no-console": "off" },
  },
  {
    // Tests: a spec file stays under 600 lines, so split by component or layer. There is no
    // per-function line limit because a describe callback holds the whole group.
    files: ["tests/**/*.js"],
    ...js.configs.recommended,
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: { ...globals.node, ...globals.browser, dui: "readonly" } },
    rules: {
      ...js.configs.recommended.rules,
      eqeqeq: ["error", "always"],
      "no-nested-ternary": "error",
      "max-lines": ["error", { max: 600, skipBlankLines: true, skipComments: true }],
      "max-lines-per-function": "off",
      complexity: ["error", 12],
      "max-depth": ["error", 4],
      ...noBypassComments,
    },
  },
];
