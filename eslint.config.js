import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";

// ESLint – frontend code quality.
//
//   npx eslint src          # lint
//   npx eslint src --fix    # apply the safe fixes
//
// Deliberately small: correctness rules only (undefined variables, unused
// bindings, React hook rules). No style rules – formatting is not linting,
// and the existing CSS/JSX layout stays exactly as it is.

export default [
  {
    ignores: [
      "dist/**",
      "node_modules/**",
      "android/**",
      "ios/**",
      "checks/**",
      "mobile/**",
      "scripts/**",
      "backend/**",
    ],
  },
  {
    files: ["src/**/*.{js,jsx}"],
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: "detect" } },
    plugins: { react, "react-hooks": reactHooks },
    rules: {
      ...js.configs.recommended.rules,

      // Mark JSX identifiers as used so no-unused-vars does not report
      // <Avatar /> and friends as unused imports, and so `React` counts as
      // referenced under the classic transform this project compiles with.
      "react/jsx-uses-vars": "error",
      "react/jsx-uses-react": "error",

      // The two hook rules that catch real bugs. Everything else the plugin
      // offers targets React Compiler optimisations and is too noisy here.
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",

      // Underscore-prefixed names are intentionally unused (parameters that
      // must exist for FastAPI/React signatures).
      "no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "no-constant-condition": ["error", { checkLoops: false }],
    },
  },
];
