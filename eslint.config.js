import eslintReact from "@eslint-react/eslint-plugin";
import eslintJs from "@eslint/js";
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";
export default defineConfig([
  {
    ignores: ["src/components/ui/**", "**/*generated*", "src/generated/**"],
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: { parser: tseslint.parser },
    // Today's violations are listed in eslint-suppressions.json; that list may only shrink (CLAUDE.md section 2).
    rules: { "no-nested-ternary": "error" },
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    // Not part of tsconfig.json, so the type-aware rules can't run there.
    ignores: ["supabase/**", "scripts/**"],
    // Extend recommended rule sets from:
    // 1. ESLint JS's recommended rules
    // 2. TypeScript ESLint recommended rules
    // 3. ESLint React's recommended-typescript rules
    extends: [
      eslintJs.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      eslintReact.configs["recommended-typescript"],
    ],
    // Configure language/parsing options
    languageOptions: {
      // Use TypeScript ESLint parser for TypeScript files
      parser: tseslint.parser,
      parserOptions: {
        // Enable project service for better TypeScript integration
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    // Custom rule overrides (modify rule levels or disable rules)
    rules: {
      "@eslint-react/no-missing-key": "warn",
      "@typescript-eslint/no-unused-vars": "warn",
      "@typescript-eslint/no-explicit-any": "warn"
    },
  },
]);
