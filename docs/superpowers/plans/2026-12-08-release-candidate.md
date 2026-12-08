# Release Candidate Implementation Plan

**Goal:** Prepare and verify fattura24 1.0.0-rc.1 with current API behavior and tooling.

**Architecture:** Keep the small SDK and existing named export. Separate endpoint
mapping from transport/XML handling. Application code owns request scheduling.

**Tech stack:** Node.js 22.13+, CommonJS, xml-js, ESLint, node:test.

1. [x] Add offline regression tests in `test/fattura24.test.js`; demonstrate failures in the old implementation for binary responses, errors, arrays, and numeric IDs.
2. [x] Update `src/fattura24.js`, routes, package scripts, dependencies, and build tooling; run the regression suite.
3. [x] Update README, example, release notes, contributor guide, and CI. Preserve undocumented legacy routes with clear caveats.
4. [x] Run lint, coverage, build, audit, and packed-package import checks; inspect changes and prepare the local RC artifact.

Use focused tests before each behavioral change. Do not call live APIs or publish
to npm during preparation. Do not add queueing, throttling, or automatic retries.

Verified on Node.js 22: lint, 29 offline tests, 100% runtime line coverage,
91.3% branch coverage, dependency audit with zero findings, clean lockfile install,
and isolated tarball installation with CommonJS and ESM imports.
The same 29 tests also pass on Node.js 24.23.0 and 26.14.0.
