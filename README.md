# Fattura24 Node.js SDK

Create customers, invoices, and credits through the [Fattura24 API](https://www.fattura24.com/api/introduzione/).

## Release candidate

Version **1.0.0-rc.1** requires **Node.js 22.13 or newer**. It targets the documented
API v0.3.3, whose URL remains `/api/v0.3`.
See [CHANGELOG.md](CHANGELOG.md) for migration changes from 0.2.2.

To try a locally built release candidate:

```sh
npm install ./fattura24-1.0.0-rc.1.tgz
```

## Create a client

```js
const { Fattura24 } = require('fattura24');

const api = new Fattura24({
  apiKey: process.env.FATTURA24_API_KEY,
  timeout: 30_000,
});
```

ES modules can use `import { Fattura24 } from 'fattura24'`.
The optional `version` setting defaults to `'0.3'`; it is the URL version, not
`'0.3.3'`. `timeout` limits the entire request in milliseconds; `0` disables it.
Store credentials outside source control.

## Create or update a customer

The snippets below use `await` inside an async function or an ES module.

```js
const customer = await api.saveCustomer({
  CustomerName: { _cdata: 'Mario Rossi & Figli' },
  CustomerAddress: 'Via Alberti 8',
  CustomerPostcode: '06122',
  CustomerCity: 'Perugia',
  CustomerProvince: 'PG',
  CustomerCountry: 'IT',
  CustomerVatCode: 'YOUR_CUSTOMER_VAT_NUMBER',
  CustomerEmail: 'customer@example.com',
});
```

Use `_cdata` for CDATA fields. Ordinary string values are XML-escaped. Existing
contacts can be updated by this operation; see the
[customer matching rules](https://www.fattura24.com/api/crea-contatto/).

## Create an electronic invoice

Adapt the customer details, tax treatment, and amounts to your transaction.
Represent multiple lines as an array under `Rows.Row`, not an array of `Rows`.

```js
const invoice = await api.saveDocument({
  DocumentType: 'FE',
  CustomerName: 'Example Customer',
  CustomerAddress: 'Via Roma 1',
  CustomerPostcode: '00100',
  CustomerCity: 'Roma',
  CustomerProvince: 'RM',
  CustomerCountry: 'IT',
  CustomerVatCode: 'YOUR_CUSTOMER_VAT_NUMBER',
  FeDestinationCode: 'CUSTOMER_RECIPIENT_CODE',
  FePaymentCode: 'MP05',
  TotalWithoutTax: '100.00',
  VatAmount: '22.00',
  Total: '122.00',
  SendEmail: false,
  Rows: {
    Row: [
      {
        Description: 'Service',
        Qty: '1',
        Price: '100.00',
        VatCode: '22',
        VatDescription: '22%',
      },
    ],
  },
});

console.log(invoice.docId);
```

For zero-VAT lines, put the applicable `FeVatNature` **inside each `Row`**.
Use decimal strings such as `'100.00'` to preserve the documented numeric format,
`YYYY-MM-DD` dates, and `true`/`false` booleans. The SDK serializes fields but does
not validate invoice totals or tax rules.

Electronic invoices are created in Fattura24; **submission to SdI is manual**.
`SendEmail` is ignored for electronic invoices. Electronic credit notes use
`DocumentType: 'FE'` and `FeDocType: 'TD04'`; this differs from `saveItem`, which
creates unbilled credits. See the [official invoice guide](https://www.fattura24.com/api/crea-fattura-elettronica/).

## Download a PDF

```js
const { writeFile } = require('node:fs/promises');
const pdf = await api.getFile(invoice.docId);
await writeFile('invoice.pdf', pdf);
```

`getFile` accepts a nonblank string or positive safe integer ID and returns a
`Buffer`. Other methods return parsed XML objects without the outer `root`.
Scalar values remain strings, repeated elements become arrays, and empty elements
become `''`.

## Methods

| Method | Input | Result or purpose |
| --- | --- | --- |
| `testKey()` | None | Validate the key; success `returnCode` is `'1'` |
| `saveCustomer(data)` | Customer object | Create or update a contact |
| `saveDocument(data)` | Document object | Create a document; success code `'0'` |
| `saveItem(data)` | Credit object | Create an unbilled credit |
| `getFile(docId)` | String or number | Download a PDF as `Buffer` |
| `getTemplate()` | None | Retrieve document templates |
| `getNumerator()` | None | Retrieve accounting branches |
| `getProduct()` | None | Retrieve product/service information |
| `getPdc()` | None | Legacy chart-of-accounts endpoint |

`getPdc()` and `getProduct(code, category)` remain available for compatibility,
but their contracts are not fully described in the current
[reference](https://www.fattura24.com/api/tipologiche/). Verify these legacy calls
against your account before depending on them. `testKey()` is for validating a
key, not a periodic health check.

## Errors and application responsibilities

```js
try {
  await api.testKey();
} catch (error) {
  console.error(error.code, error.message);
}
```

SDK errors are instances of the exported `Fattura24Error`. Error codes are
`ERR_FATTURA24_ARGUMENT`, `ERR_FATTURA24_HTTP`, `ERR_FATTURA24_API`,
`ERR_FATTURA24_RESPONSE`, `ERR_FATTURA24_ABORTED`, and `ERR_FATTURA24_TIMEOUT`.
HTTP errors include `statusCode`; API errors include `returnCode` and
`description`. Request-related SDK errors include `endpoint`. Constructor
validation throws `TypeError`; native network errors retain their Node.js codes.
API error descriptions may contain server-provided business information, so
choose what to log. The configured API key is redacted from API descriptions.

**Rate limiting and scheduling belong to your application.** Fattura24 documents
30 calls/minute, 200/hour, and 500 over the last 24 hours, with no concurrent
calls. Coordinate these limits across clients and processes sharing an account.
The SDK provides no queue, throttling, or automatic retries. A timeout does not
prove that a document was not created; check its status before retrying a write.
See [API limits and formats](https://www.fattura24.com/api/introduzione/).

## Development

```sh
npm ci
npm run lint
npm test
npm run test:coverage
npm run verify:package
npm pack
```

Tests use mocked HTTPS responses and never require credentials. `npm run build`
copies CommonJS source into `lib/`; Babel is no longer needed. `npm pack` runs
lint and tests before producing the candidate tarball. For an explicit live key
check, set `FATTURA24_API_KEY` locally, build, and run `node example/test-key.js`.

## License

MIT. See [LICENSE.md](LICENSE.md) for the full terms.

The 1.0.0 release line uses MIT; earlier releases retain their original license terms.

## Author

[Enrico Deleo](https://enricodeleo.com/)

## Contributors

[Andrea Grassi](http://andreagrassi.me/)
