// Mutation testing: breaks the logic in small ways, and each break must fail a unit test. Only files that need no page.
// All of it: npm run mutation. Only some lines: npx stryker run -m core/grid.js:17-43
export default {
    testRunner: 'tap',
    tap: { testFiles: ['tests/unit/*.test.js', 'tests/grid.test.js'], nodeArgs: ['--test-reporter=tap'], forceBail: true },
    mutate: [
        'core/grid.js', 'core/job.js', 'core/link.js',
        'modules/gcode/parse.js', 'modules/heat/data.js', 'modules/lanes/model.js', 'modules/machine/warnings.js', 'modules/macros/read.js',
    ],
    // Texts are for people, no test repeats them all.
    mutator: { excludedMutations: ['StringLiteral'] },
    coverageAnalysis: 'perTest',
    reporters: ['clear-text', 'html', 'json'],
    clearTextReporter: { allowColor: false, reportTests: false, logTests: false },
    thresholds: { high: 90, low: 80, break: 80 },
    ignorePatterns: ['design', 'sim', 'bench', 'dist'],
    tempDirName: '.stryker-tmp',
}
