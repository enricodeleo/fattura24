# Changelog

## 1.0.0

### Breaking changes from 0.2.2

- Requires Node.js 22.13+. CommonJS `require('fattura24').Fattura24` and ESM named imports are supported.
- `getFile(docId)` returns a Buffer and accepts string or numeric IDs.
- HTTP failures, API failure codes, invalid XML, and interrupted responses reject the promise. API errors expose `returnCode` and `description`; do not rely only on resolved result objects for errors. TestKey success is `1`; document success is `0`.
- XML results retain strings, preserve repeated elements as arrays, and represent empty elements as empty strings rather than empty objects.
- Requests time out after 30 seconds. Set constructor option `timeout` in milliseconds, or `0` to disable. Timeout does not guarantee a write was not processed.
- Invalid endpoint arguments reject before a request is sent. Pass both strings for legacy `getProduct(code, category)` filters, or no arguments for the documented call.
- Invoice examples now use `Rows: { Row: [...] }`; `FeVatNature` belongs in the relevant zero-VAT row.

### License

- License this release under MIT, replacing the prior CC BY-NC declaration. Earlier releases retain their original license terms.

### Maintenance

- Replace Babel 6 and ESLint 4 with native CommonJS and current ESLint; update xml-js and the lockfile.
- Add offline tests and CI for Node.js 22, 24, and 26, plus package verification.
- Preserve the `/api/v0.3` endpoint and all nine route names. GetPdc and legacy product filter contracts remain unverified against the live service.
- Document application-owned rate limits, scheduling, and retries; no automatic retries or throttling are added.
- Read credentials from the environment in the example.

### Validation

Promoted from 1.0.0-rc.1 without runtime behavior changes. The 29 offline tests
pass on Node.js 22, 24, and 26. Package installation and CommonJS/ESM imports
are verified. Authenticated API verification remains outstanding.

## 1.0.0-rc.1

Initial candidate for the breaking 1.0.0 release, with the API fixes, updated
tooling, offline tests, and MIT license described above.

## 0.2.2

Stringify request payloads before sending.

## v0.2.1 - 31/01/2019
Fix for non-xml parameters such as in /getFile and /GetProduct

## v0.2.0 - 30/01/2019
Support for <![CDATA[ fields

## v0.1.3 - 21/12/2018
[New License](https://creativecommons.org/licenses/by-nc/4.0/) added.

## v0.1.2 - 14/12/2018
Update README.

## v0.1.0 - 14/12/2018
Update dependencies with security fixes.

## v0.0.7 - 25/03/2018
Do not throw error when unknown method is invoked.

## v0.0.6 - 25/03/2018
Fixed an issue with npm publication.

## v0.0.5 - 25/03/2018
Transpile es6 to es5 for wider nodejs compatibility (babel targeted to 4.0.0).

## v0.0.2 - 22/03/2018
Initial release.
