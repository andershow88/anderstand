// ESLint-Konfiguration (Flat Config, ESLint ≥ 9) für Anderstand.
// Regeln: JS-Empfehlungen, typescript-eslint, React-Hooks, React-Refresh (Vite);
// Prettier übernimmt die Formatierung – eslint-config-prettier schaltet Stilregeln ab.
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["dist", "node_modules", "src-tauri/target", "src-tauri/gen", "coverage"]),
  {
    // Reine JS-Dateien (Konfigurationen wie diese hier) laufen unter Node
    files: ["**/*.{js,mjs,cjs}"],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.node,
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
  },
  {
    // shadcn-Komponenten exportieren neben der Komponente auch Varianten-Helfer (z. B. buttonVariants)
    files: ["src/components/ui/**/*.tsx", "src/hooks/**/*.ts"],
    rules: {
      "react-refresh/only-export-components": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
  prettier,
]);
