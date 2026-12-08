# Repository Guidelines

## Project Structure & Module Organization

This repository provides a Node.js SDK for Fattura24. `src/fattura24.js` implements the client, XML conversion, and HTTPS requests. `src/constants/routes.js` maps camelCase SDK methods to API endpoint names; a Proxy exposes these methods dynamically. Update this mapping when adding endpoints.

The build script copies CommonJS source into `lib/`, the package entry point; edit `src/` rather than generated files. `example/test-key.js` demonstrates key validation. `README.md` contains usage examples; `CHANGELOG.md` contains migration notes. Offline tests live in `test/`.

## Build, Test, and Development Commands

Use Node.js 22.13 or newer. Run `npm ci` to install locked dependencies.

- `npm run lint`: check source, tests, scripts, and examples with ESLint.
- `npm test`: build and run offline tests with Node.js's built-in test runner.
- `npm run test:coverage`: report runtime coverage.
- `npm run build`: copy source into `lib/`; `npm run clean` removes generated output.
- `npm pack`: run lint and tests, then create the release tarball.

For an explicit live check, build, set `FATTURA24_API_KEY`, and run
`node example/test-key.js`. Never include the live example in test discovery.

## Coding Style & Naming Conventions

Follow `.editorconfig`: two-space indentation, UTF-8, LF line endings, and a
final newline. Match existing single quotes, semicolons, and trailing commas.
ESLint uses `eslint.config.js`; Babel and Airbnb ESLint configuration are removed.
Use camelCase for methods, uppercase snake case for constants, and preserve
API payload capitalization such as `CustomerName`. Export named CommonJS members
so both require and ESM named imports remain supported.

## Testing Guidelines

Name tests `test/*.test.js`. Mock HTTPS at the transport boundary; tests must not
require credentials or contact live endpoints. Cover PDF bytes, request encoding,
CDATA, XML arrays and empty values, HTTP/API errors, and timeout cancellation.
Run lint, tests, and package smoke checks before release. Coverage is reported;
there is no enforced percentage threshold.

## API Boundaries

Keep `/api/v0.3` unless official documentation changes. Rate limiting, scheduling,
and retries belong to applications. Never add automatic retries for writes.
Keep migration notes for changes to response types, errors, or supported Node.js.
Use CodeGraph for exploration when `.codegraph/` exists.

## Commit & Pull Request Guidelines

History includes `bugfix:`, `feature:`, `chore:`, and `chore(deps):` prefixes alongside release messages. Use concise subjects with the relevant prefix.

Pull requests should describe the behavior change, link relevant issues, and report validation commands and results. Update README examples when public methods change. Keep credentials and customer data out of commits and logs.
