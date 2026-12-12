# Contributing

Thanks for helping. Bug reports with a public URL that reproduces the problem are the most useful contribution.

## Setup

```sh
git clone https://github.com/aijacob/hoistline.git
cd hoistline
npm install
npm test
```

Node 20 or newer. Everything runs the same on Windows (PowerShell or Command Prompt), macOS and Linux. There are no shell scripts; helper scripts are in `scripts/` and run with `node`.

## Project layout

- `src/check.js` runs a check: resolves URLs, fetches as each crawler, and calls the analysers.
- `src/analyze.js` turns crawler responses into findings.
- `src/rules.js` is the rule registry. Every finding refers to a rule here.
- `src/platforms.js` holds each platform's user agent, fallbacks, truncation and crop.
- `src/report/` has the terminal, Markdown, SARIF and HTML reporters.
- `src/og/` is the image generator.
- `action/run.js` and `action.yml` are the GitHub Action.
- `test/fixtures/server.js` is a local site where every route reproduces one problem. Tests never call real platforms.

## Adding or changing a rule

1. Add the rule to `src/rules.js` with an id, severity, summary, why and fix.
2. Emit it from `src/analyze.js` with `finding('your-rule-id', message)`.
3. Add a fixture route in `test/fixtures/server.js` if you need one, and a test that asserts the rule fires. `test/project.test.js` fails if a rule id is not used in any test.
4. Run `npm run docs:rules` to regenerate `docs/rules.md` and the README table.
5. Run `npm test` and `npm run check:docs`.

## Try it by hand

```sh
npm run fixtures
node bin/hoistline.js http://localhost:4517/bare http://localhost:4517/cf --html
```

## Style

- Plain JavaScript (ES modules) with JSDoc types. No build step.
- Build paths with `path.join` and `fileURLToPath`, never string concatenation.
- Network calls only to URLs the user passes in and what those pages reference. No telemetry.
- Docs use plain, specific wording and no em dashes. `npm run check:docs` enforces this.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/).
