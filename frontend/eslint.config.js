import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // Allows the leftover `import React` lines the new JSX transform doesn't need
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
      // Flags the fetch-in-useEffect pattern used across the store. A warning until
      // those pages are reworked in later v2 phases.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
])
