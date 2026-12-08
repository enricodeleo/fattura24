const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const https = require('node:https');
const { PassThrough } = require('node:stream');
const { test } = require('node:test');
const { Fattura24 } = require('../lib/fattura24');
const { version } = require('../package.json');

const success = '<root><returnCode>0</returnCode><description>OK</description><docId>123</docId></root>';
const client = () => new Fattura24({ apiKey: 'secret-key' });

function transport(t, { body = success, status = 200, type = 'application/xml', error, hang = false, aborted = false, responseError, endError } = {}) {
  const calls = [];
  t.mock.method(https, 'request', (options, callback) => {
    const request = new EventEmitter();
    const call = { options, body: '', request };
    calls.push(call);
    request.write = data => { call.body += data; };
    request.destroy = reason => {
      call.destroyed = true;
      if (reason) queueMicrotask(() => request.emit('error', reason));
    };
    request.end = data => {
      if (endError) throw endError;
      if (data) call.body += data;
      queueMicrotask(() => {
        if (error) return request.emit('error', error);
        if (hang) return undefined;
        const response = new PassThrough();
        response.statusCode = status;
        response.headers = { 'content-type': type };
        callback(response);
        if (aborted) response.emit('aborted');
        else if (responseError) response.destroy(responseError);
        else {
          const bytes = Buffer.from(body);
          for (let i = 0; i < bytes.length; i += 3) response.write(bytes.subarray(i, i + 3));
          response.end();
        }
        return undefined;
      });
    };
    return request;
  });
  return calls;
}

test('requires a nonblank string API key', () => {
  for (const apiKey of [undefined, '', ' ', 42]) {
    assert.throws(() => new Fattura24({ apiKey }), /apiKey/);
  }
});

test('supports the callable constructor and exposes the package version', () => {
  assert.equal(Fattura24({ apiKey: 'key' }).moduleVersion, version);
});

test('serializes multiple rows, CDATA, booleans and Unicode without a BOM', () => {
  const xml = client().prepareXml({
    CustomerName: { _cdata: 'Caffè & Figli' },
    SendEmail: false,
    Rows: { Row: [{ Description: 'A & B', Price: '1.00' }, { Description: 'C', Price: '2.00' }] },
  });
  assert.ok(xml.startsWith('<Fattura24><Document>'));
  assert.ok(xml.includes('<![CDATA[Caffè & Figli]]>'));
  assert.ok(xml.includes('<Description>A &amp; B</Description>'));
  assert.equal((xml.match(/<Rows>/g) || []).length, 1);
  assert.equal((xml.match(/<Row>/g) || []).length, 2);
  assert.ok(xml.includes('<SendEmail>false</SendEmail>'));
});

test('parses repeated elements as arrays and preserves empty strings', () => {
  const result = client().prepareResponse('<root><items><item>A</item><item>B</item></items><empty/><zero>0</zero><label><![CDATA[Caffè]]></label></root>');
  assert.deepEqual(result, { items: { item: ['A', 'B'] }, empty: '', zero: '0', label: 'Caffè' });
});

test('rejects malformed, unexpected and DTD XML', () => {
  for (const xml of ['not XML', '<root><broken></root>', '<root><returnCode>0</returnCode>', '<html/>', '<!DOCTYPE root [<!ENTITY x "x">]><root/>']) {
    assert.throws(() => client().prepareResponse(xml), { code: 'ERR_FATTURA24_RESPONSE' });
  }
});

test('preserves ordered text mixed with CDATA', () => {
  assert.deepEqual(client().prepareResponse('<root><label>A<![CDATA[B]]>C</label></root>'), { label: 'ABC' });
});

test('requires scalar return codes for writes and key validation', async (t) => {
  for (const body of [
    '<root><description>Failed</description></root>',
    '<root><returnCode/></root>',
    '<root><returnCode>0</returnCode><returnCode>0</returnCode></root>',
    '<root><returnCode>secret-key</returnCode></root>',
  ]) {
    transport(t, { body });
    for (const method of ['testKey', 'saveDocument', 'saveCustomer', 'saveItem']) {
      await assert.rejects(client()[method](...(method === 'testKey' ? [] : [{}])), { code: 'ERR_FATTURA24_RESPONSE' });
    }
    t.mock.restoreAll();
  }
});

test('allows list responses without return codes', async (t) => {
  transport(t, { body: '<root><template>A</template><template>B</template></root>' });
  assert.deepEqual(await client().getTemplate(), { template: ['A', 'B'] });
});

test('redacts the API key from API descriptions', async (t) => {
  transport(t, { body: '<root><returnCode>-1</returnCode><description>Invalid secret-key</description></root>' });
  await assert.rejects(client().testKey(), error => {
    assert.ok(!error.message.includes('secret-key'));
    assert.ok(!JSON.stringify(error).includes('secret-key'));
    return true;
  });
});

test('encodes requests with the documented URL and byte length', async (t) => {
  const calls = transport(t);
  assert.deepEqual(await client().saveCustomer({ CustomerName: { _cdata: 'Caffè & Figli' } }), {
    returnCode: '0', description: 'OK', docId: '123',
  });
  const [{ options, body }] = calls;
  assert.equal(options.host, 'www.app.fattura24.com');
  assert.equal(options.path, '/api/v0.3/SaveCustomer');
  assert.equal(options.method, 'POST');
  assert.equal(options.headers['Content-Type'], 'application/x-www-form-urlencoded');
  assert.equal(options.headers['Content-Length'], Buffer.byteLength(body));
  assert.equal(new URLSearchParams(body).get('apiKey'), 'secret-key');
  assert.ok(new URLSearchParams(body).get('xml').includes('Caffè & Figli'));
});

test('numeric document IDs are sent in the docId form field', async (t) => {
  const calls = transport(t, { body: Buffer.from('%PDF-1.7\n'), type: 'application/pdf' });
  await client().getFile(123);
  assert.equal(new URLSearchParams(calls[0].body).get('docId'), '123');
});

test('returns PDF bytes unchanged, including non-UTF8 data', async (t) => {
  const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.from([0xff, 0x80, 0x00])]);
  transport(t, { body: pdf, type: 'application/pdf' });
  assert.deepEqual(await client().getFile('123'), pdf);
});

test('recognizes PDF signatures with a generic content type', async (t) => {
  const pdf = Buffer.from('%PDF-1.7\n');
  transport(t, { body: pdf, type: 'application/octet-stream' });
  assert.deepEqual(await client().getFile('123'), pdf);
});

test('rejects XML API failures from PDF downloads', async (t) => {
  transport(t, { body: '<root><returnCode>-1</returnCode><description>Missing document</description></root>' });
  await assert.rejects(client().getFile('123'), { code: 'ERR_FATTURA24_API', returnCode: '-1', endpoint: 'getFile' });
});

test('accepts TestKey success code 1', async (t) => {
  transport(t, { body: '<root><returnCode>1</returnCode><description>Valid</description></root>' });
  assert.equal((await client().testKey()).returnCode, '1');
});

test('rejects nonzero document return codes', async (t) => {
  transport(t, { body: '<root><returnCode>2</returnCode><description>Invalid document</description></root>' });
  await assert.rejects(client().saveDocument({}), { code: 'ERR_FATTURA24_API', returnCode: '2' });
});

test('rejects HTTP errors without returning the raw body or retrying', async (t) => {
  const calls = transport(t, { status: 429, type: 'text/html', body: 'secret-key private customer data' });
  await assert.rejects(client().testKey(), error => {
    assert.equal(error.code, 'ERR_FATTURA24_HTTP');
    assert.equal(error.statusCode, 429);
    assert.ok(!JSON.stringify(error).includes('secret-key'));
    assert.ok(!error.message.includes('private customer'));
    return true;
  });
  assert.equal(calls.length, 1);
});

test('rejects parser errors from asynchronous responses', async (t) => {
  transport(t, { body: '<root><broken></root>' });
  await assert.rejects(client().testKey(), { code: 'ERR_FATTURA24_RESPONSE' });
});

test('rejects network failures', async (t) => {
  transport(t, { error: Object.assign(new Error('Connection reset'), { code: 'ECONNRESET' }) });
  await assert.rejects(client().testKey(), { code: 'ECONNRESET' });
});

test('rejects response stream errors', async (t) => {
  transport(t, { responseError: Object.assign(new Error('Read failed'), { code: 'ECONNRESET' }) });
  await assert.rejects(client().testKey(), { code: 'ECONNRESET' });
});

test('cleans up a request that throws while writing', async (t) => {
  const calls = transport(t, { endError: new Error('Write failed') });
  await assert.rejects(new Fattura24({ apiKey: 'key', timeout: 10 }).testKey(), /Write failed/);
  assert.equal(calls[0].destroyed, true);
});

test('rejects XML success instead of a PDF', async (t) => {
  transport(t);
  await assert.rejects(client().getFile('123'), { code: 'ERR_FATTURA24_RESPONSE' });
});

test('rejects invalid versions and product filters', async (t) => {
  assert.throws(() => new Fattura24({ apiKey: 'key', version: '/wrong' }), /version/);
  const calls = transport(t);
  await assert.rejects(client().getProduct('code'), { code: 'ERR_FATTURA24_ARGUMENT' });
  await assert.rejects(client().getTemplate({}), { code: 'ERR_FATTURA24_ARGUMENT' });
  assert.equal(calls.length, 0);
});

test('rejects an unserializable document without exposing its contents', async (t) => {
  const calls = transport(t);
  const document = { CustomerName: 'Private name' };
  document.circular = document;
  await assert.rejects(client().saveDocument(document), { code: 'ERR_FATTURA24_ARGUMENT' });
  assert.equal(calls.length, 0);
});

test('rejects aborted responses', async (t) => {
  transport(t, { aborted: true });
  await assert.rejects(client().testKey(), { code: 'ERR_FATTURA24_ABORTED' });
});

test('timeout rejects and destroys the request', async (t) => {
  const calls = transport(t, { hang: true });
  await assert.rejects(new Fattura24({ apiKey: 'key', timeout: 10 }).testKey(), { code: 'ERR_FATTURA24_TIMEOUT' });
  assert.equal(calls[0].destroyed, true);
});

test('validates timeout values and supports disabling the timeout', async (t) => {
  for (const timeout of [-1, NaN, Infinity, '10', 2 ** 32]) {
    assert.throws(() => new Fattura24({ apiKey: 'key', timeout }), /timeout/);
  }
  transport(t);
  await new Fattura24({ apiKey: 'key', timeout: 0 }).saveDocument({});
});

test('retains the legacy product arguments and all mapped routes', async (t) => {
  const calls = transport(t);
  const api = client();
  await api.getProduct('SKU', 'product');
  assert.equal(new URLSearchParams(calls[0].body).get('code'), 'SKU');
  assert.equal(new URLSearchParams(calls[0].body).get('category'), 'product');
  for (const name of ['getTemplate', 'getNumerator', 'getPdc', 'getProduct']) await api[name]();
  await api.saveItem({ Rows: { Row: [{ Description: 'Credit', Price: '1.00' }] } });
  assert.deepEqual(calls.map(call => call.options.path.split('/').pop()), [
    'GetProduct', 'GetTemplate', 'GetNumerator', 'GetPdc', 'GetProduct', 'SaveItem',
  ]);
});

test('rejects unknown endpoints and invalid inputs before sending a request', async (t) => {
  const calls = transport(t);
  const api = client();
  for (const args of [['missing'], ['toString'], ['saveDocument', null], ['saveCustomer', 'data'], ['getFile'], ['getFile', {}]]) {
    await assert.rejects(api.makeCall(...args), { code: 'ERR_FATTURA24_ARGUMENT' });
  }
  assert.equal(calls.length, 0);
  assert.equal(api.then, undefined);
  assert.equal(await api, api);
});
