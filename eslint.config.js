// The linter looks for mistakes, not for style: nothing here asks to reformat code.
import js from '@eslint/js'
import globals from 'globals'

export default [
    { ignores: ['dist/', 'coverage/', 'reports/', '.stryker-tmp/', 'design/'] },
    js.configs.recommended,
    {
        linterOptions: { reportUnusedDisableDirectives: 'error' },
        rules: {
            eqeqeq: ['error', 'always', { null: 'ignore' }],
            'no-var': 'error',
            'prefer-const': ['error', { destructuring: 'all' }],
            'no-implicit-globals': 'error',
            'no-eval': 'error',
            'no-implied-eval': 'error',
            'no-new-func': 'error',
            'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
            'no-constructor-return': 'error',
            'no-template-curly-in-string': 'error',
            'no-unmodified-loop-condition': 'error',
            'no-unreachable-loop': 'error',
            'array-callback-return': 'error',
            'default-case-last': 'error',
        },
    },
    { files: ['core/**', 'modules/**'], languageOptions: { globals: globals.browser } },
    { files: ['build.js', '*.config.*', 'ci/**'], languageOptions: { globals: globals.node } },
    { files: ['tests/**', 'bench/**'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
]
