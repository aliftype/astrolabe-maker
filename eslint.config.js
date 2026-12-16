import js from '@eslint/js';
import prettier from 'eslint-config-prettier/flat';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['dist/', 'vendor/']),
  js.configs.recommended,
  tseslint.configs.recommended,
  // the tools run in Node
  { files: ['tools/**/*.js'], languageOptions: { globals: globals.node } },
  { files: ['src/ui/service-worker.js'], languageOptions: { globals: globals.serviceworker } },
  prettier,
]);
