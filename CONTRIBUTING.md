# Contributing

Every change goes to `main` through a pull request, one branch for each feature. When CI passes, it is squash merged,
and the title of the pull request becomes the commit on `main`. The rules for that
are in `.github/ruleset.json`; GitHub reads its own copy, which the owner sets.

```sh
npm ci                                      # once. These are tools for development, Planar itself has no packages
npx playwright install --only-shell chromium
npm run check                               # what is quick, a few seconds: run it while you work
npm run test:browser                        # the built page in Chromium, about 90 seconds
BROWSER=firefox npm run test:browser        # or webkit, the engine of Safari. Install it first, as above
npm run mutation                            # about 3 minutes
```

| Check | Command | Fails when |
|---|---|---|
| Lint | `npm run lint` | ESLint finds a likely mistake. It has no opinion on style |
| Types | `npm run typecheck` | `core/` or `build.js` uses something in a way that can't work. Plain JavaScript, types only in comments |
| Dead code | `npm run knip` | A file, an export or a package is not used |
| Unit tests | `npm run test:unit` | A test fails, or less than 95% of the lines or 90% of the branches of the logic ran |
| Browser tests | `npm run test:browser` | A page breaks, logs an error, or does not fit one of the window sizes. CI runs them in Chromium, Firefox and WebKit |
| Mutation | `npm run mutation` | The unit tests notice less than 80% of small breaks. `reports/mutation/mutation.html` shows the others |
| Package | `nix flake check -L` | The package does not build, or the NixOS module's nginx serves it wrong |
| Audit | see `.github/workflows/ci.yml` | A workflow is unsafe, or a secret is in the history |

## Where a test goes

- Logic that needs no page goes in a file of its own, with a test in `tests/unit/`. Add the file to `mutate` in
  `stryker.config.js`.
- What a person sees and clicks goes in `tests/*.test.js`, against the made-up printers of `tests/moonraker.js`.
- Mutation tests of only some lines: `npx stryker run -m core/grid.js:17-43`.
