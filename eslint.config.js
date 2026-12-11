// 6.0 – ESLint: chặn ghi HTML trực tiếp ngoài src/ui/html.ts (chống XSS), cùng vài lỗi cơ bản
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

const NO_RAW_HTML = ['error',
  { selector: "AssignmentExpression[left.property.name=/^(innerHTML|outerHTML)$/]", message: 'Không gán innerHTML/outerHTML – dùng setHTML() hoặc html`` trong src/ui/html.ts.' },
  { selector: "CallExpression[callee.property.name='insertAdjacentHTML']", message: 'Không dùng insertAdjacentHTML – dùng insertHTML() trong src/ui/html.ts.' },
  { selector: "CallExpression[callee.object.name='document'][callee.property.name=/^(write|writeln)$/]", message: 'Không dùng document.write.' },
  { selector: "CallExpression[callee.name='eval'], NewExpression[callee.name='Function']", message: 'Không dùng eval / new Function.' },
];
export default [
  { ignores: ['dist/**', 'dist-single/**', 'node_modules/**', 'tests/**', 'scripts/**', 'pwa/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{js,ts}'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser } },
    rules: {
      'no-restricted-syntax': NO_RAW_HTML,
      // mã cũ: chỉ cảnh báo, không chặn build – dọn dần ở các bản sau
      'no-unused-vars': 'off', '@typescript-eslint/no-unused-vars': 'warn', '@typescript-eslint/no-explicit-any': 'off',
      'no-empty': 'off', 'no-cond-assign': 'off', 'no-prototype-builtins': 'off', 'no-useless-escape': 'off', 'no-control-regex': 'off',
      '@typescript-eslint/no-unused-expressions': 'warn', 'no-case-declarations': 'off', 'no-fallthrough': 'warn', 'no-inner-declarations': 'off',
      '@typescript-eslint/ban-ts-comment': 'off', '@typescript-eslint/no-this-alias': 'off', 'no-misleading-character-class': 'warn',
      'no-sparse-arrays': 'warn', 'preserve-caught-error': 'off', 'no-irregular-whitespace': 'warn', 'no-useless-assignment': 'warn', 'no-constant-condition': 'warn',
    },
  },
  { files: ['src/ui/html.ts'], rules: { 'no-restricted-syntax': 'off' } },
];
