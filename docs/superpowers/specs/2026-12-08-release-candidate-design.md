# 1.0.0 Release Candidate

## Scope

Modernize the SDK for Node.js 22.13+ while preserving the named `Fattura24`
export and documented endpoint method names. Release as `1.0.0-rc.1`.
Keep the official `/api/v0.3` endpoint. Rate limiting, serialization of calls,
and retry decisions belong to applications; the SDK adds none of these.

## Runtime and packaging

Use CommonJS source with native Node.js APIs, eliminating Babel and its legacy
build dependencies. Preserve `lib/fattura24.js` as the published entry point by
copying source during build. Support both CommonJS require and ESM named import.
Use current ESLint and the built-in Node.js test runner. Include a lockfile and
CI for supported Node.js LTS versions. Publish only runtime files and documentation.

## Request and response contract

Keep URL-encoded POST bodies with `apiKey`, and XML wrapped in
`Fattura24/Document`. Accept string or numeric document IDs. Preserve legacy
GetProduct arguments and GetPdc, explicitly marking their incomplete current
documentation. Preserve arbitrary XML fields rather than inventing a schema.

Return PDF downloads as Buffer. Parse XML with a strict SAX parser that checks end-of-input, preserving arrays and empty values;
reject malformed or unexpected responses. Reject HTTP and API errors with useful
structured error metadata. TestKey uses success code 1, while document creation
uses 0. Add a configurable request timeout, without retries. Do not retain
credentials or raw request bodies in error metadata.

`timeout` is a constructor option in milliseconds, defaulting to 30000; zero
disables it. Timeouts reject with `ERR_FATTURA24_TIMEOUT` and destroy the request.
XML responses omit the outer root, retain scalar strings, and represent empty
elements as empty strings. Errors expose `code` and, where applicable, `endpoint`,
`statusCode`, `returnCode`, and a redacted API `description`. Native transport
errors retain their Node.js codes.

## Documentation and verification

Correct invoice nesting and FeVatNature placement, use environment-based
credentials, describe migration changes, application-owned limits, and manual
SdI submission. Update contributor guidance to match actual tooling.
Test request encoding, binary downloads, parsing, error paths, timeouts, legacy
methods, and package imports without contacting the live API. Validate lint,
tests, build, dependency audit, and installation of the packed artifact.

## Official references

- https://www.fattura24.com/api/introduzione/
- https://www.fattura24.com/api/verifica/
- https://www.fattura24.com/api/crea-documento/
- https://www.fattura24.com/api/crea-fattura-elettronica/
- https://www.fattura24.com/api/download-pdf/
- https://www.fattura24.com/api/tipologiche/
