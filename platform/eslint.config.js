import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

// Old colour classes. styles.css is not linted, so it stays exempt.
const legacyClassPattern =
  /(?:^|[\s"'`])(?:[a-z-]+:)*(?:text-white|bg-white|border-white|text-mint|text-ember)(?:\/\d{1,3})?(?=[\s"'`]|$)/;

const designTokens = {
  rules: {
    'no-legacy-classes': {
      meta: {
        type: 'problem',
        docs: {
          description: 'Block old colour classes so the design tokens stay in use.',
        },
        schema: [],
        messages: {
          banned:
            'Legacy class "{{name}}" is banned. Use a design token instead: foreground, surface, border, accent, success, warning, error or info.',
        },
      },
      create(context) {
        const check = (node, value) => {
          if (typeof value !== 'string') return;
          const found = value.match(legacyClassPattern);
          if (!found) return;
          context.report({
            node,
            messageId: 'banned',
            data: { name: found[0].trim() },
          });
        };

        return {
          Literal(node) {
            check(node, node.value);
          },
          TemplateElement(node) {
            check(node, node.value.raw);
          },
          JSXText(node) {
            check(node, node.value);
          },
        };
      },
    },
  },
};

export default tseslint.config(
  { ignores: ['dist', 'coverage'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommendedTypeChecked],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        project: ['./tsconfig.app.json', './tsconfig.node.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      'design-tokens': designTokens,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'design-tokens/no-legacy-classes': 'error',
    },
  },
);
