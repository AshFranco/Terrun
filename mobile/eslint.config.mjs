import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      '.expo/**',
      'dist/**',
      'coverage/**',
      'expo-env.d.ts',
      'jest.config.js',
      'babel.config.js',
      'src/api/schema.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-console': 'error',
      // With Saira, fontWeight makes Android fall back to the system font (D-67).
      'no-restricted-syntax': [
        'error',
        {
          selector: "Property[key.name='fontWeight'], Property[key.value='fontWeight']",
          message:
            'Con Saira no se usa fontWeight: usa typography.font.<peso> o typography.scale (D-67).',
        },
      ],
    },
  },
);
