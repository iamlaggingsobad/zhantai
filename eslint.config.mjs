// Lint: catches likely mistakes that the typecheck and tests let through. Not a formatter. `npm run lint`.
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

// for every file: where this project differs from the recommended sets on purpose
const shared = {
  // an empty catch, or an unused caught error, is a normal "ignore and carry on" here
  "no-empty": ["error", { allowEmptyCatch: true }],
  eqeqeq: ["error", "always", { null: "ignore" }],
};

export default tseslint.config(
  { ignores: ["dist/", "dist-admin/", "vendor/", "data/", "test-results/", "plan/", "**/node_modules/", "**/.wrangler/", "server/dist*/", ".claude/"] },
  {
    files: ["**/*.ts"],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: { parserOptions: { projectService: { allowDefaultProject: ["src/sw.ts", "server/test/*.ts"], maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 12 }, tsconfigRootDir: import.meta.dirname } },
    rules: {
      ...shared,
      "@typescript-eslint/no-unused-vars": ["error", { caughtErrors: "none", args: "none" }],
      // a forgotten await, or an async function where nobody waits for it
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: false }],
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/switch-exhaustiveness-check": ["error", { considerDefaultExhaustiveForUnions: true }],
      // `a && a.focus()` is used on purpose
      "@typescript-eslint/no-unused-expressions": ["error", { allowShortCircuit: true, allowTernary: true }],
    },
  },
  {
    // the app's files share one global scope, so a top-level name is often used only by another file; tsc resolves names
    files: ["src/**/*.ts"],
    // read as scripts, so top-level names are globals. prefer-const off: a `let` another file reassigns looks constant here
    languageOptions: { sourceType: "script" },
    rules: { "@typescript-eslint/no-unused-vars": ["error", { vars: "local", caughtErrors: "none", args: "none" }], "prefer-const": "off" },
  },
  {
    // the server's tests read JSON answers loosely
    files: ["server/test/**/*.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
  {
    files: ["**/*.mjs"],
    extends: [js.configs.recommended],
    // Playwright's page.evaluate callbacks run in the browser, inside Node files
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: { ...shared, "no-unused-vars": ["error", { caughtErrors: "none", args: "none" }] },
  },
  {
    // page.evaluate also uses the app's own globals
    files: ["tests/**/*.mjs"],
    // and they match indented YAML with plain spaces
    rules: { "no-undef": "off", "no-regex-spaces": "off" },
  },
);
