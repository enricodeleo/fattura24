const convert = require('xml-js');
const sax = require('sax');
const https = require('node:https');
const querystring = require('node:querystring');
const { version: MODULE_VERSION } = require('../package.json');
const { routes } = require('./constants/routes');

const API_VERSION = '0.3';
const F24_HOST = 'www.app.fattura24.com';
const DEFAULT_TIMEOUT = 30_000;

class Fattura24Error extends Error {
  constructor(message, code, details = {}) {
    super(message);
    this.name = 'Fattura24Error';
    this.code = code;
    Object.assign(this, details);
  }
}

function Fattura24(options = {}) {
  if (!(this instanceof Fattura24)) return new Fattura24(options);
  const { apiKey, version = API_VERSION, timeout = DEFAULT_TIMEOUT } = options;
  if (typeof apiKey !== 'string' || !apiKey.trim()) {
    throw new TypeError('You must specify a nonblank string apiKey');
  }
  if (!Number.isInteger(timeout) || timeout < 0 || timeout > 2_147_483_647) {
    throw new TypeError('timeout must be an integer from 0 to 2147483647 milliseconds');
  }
  if (typeof version !== 'string' || !/^\d+\.\d+(?:\.\d+)?$/.test(version)) {
    throw new TypeError('version must be an API version such as "0.3"');
  }
  this.apiKey = apiKey;
  this.apiVersion = version;
  this.moduleVersion = MODULE_VERSION;
  this.timeout = timeout;
  return new Proxy(this, {
    get(target, prop, receiver) {
      if (Object.hasOwn(routes, prop)) return (...args) => target.makeCall(prop, ...args);
      return Reflect.get(target, prop, receiver);
    },
  });
}

Fattura24.prototype.prepareXml = function prepareXml(data) {
  return convert.js2xml({ Fattura24: { Document: data } }, { compact: true, spaces: 0 });
};

Fattura24.prototype.flatObject = function flatObject(value) {
  if (Array.isArray(value)) return value.map(item => this.flatObject(item));
  if (value === null || typeof value !== 'object') return value;
  if (Object.hasOwn(value, '_cdata')) return value._cdata;
  if (Object.hasOwn(value, '_text')) return value._text;
  const entries = Object.entries(value).filter(([key]) => !key.startsWith('_'));
  if (!entries.length) return '';
  return Object.fromEntries(entries.map(([key, item]) => [key, this.flatObject(item)]));
};

Fattura24.prototype.prepareResponse = function prepareResponse(data) {
  try {
    const parser = sax.parser(true);
    const stack = [];
    let root;
    parser.ondoctype = () => { throw new Error('DTD is not supported'); };
    parser.onopentag = ({ name }) => stack.push({ name, text: '', children: new Map() });
    const appendText = (text) => {
      if (stack.length) stack[stack.length - 1].text += text;
    };
    parser.ontext = appendText;
    parser.oncdata = appendText;
    parser.onclosetag = () => {
      const node = stack.pop();
      if (node.children.size && node.text.trim()) throw new Error('Mixed element content is unsupported');
      const value = node.children.size ? Object.fromEntries(node.children) : { _text: node.text };
      if (stack.length) {
        const siblings = stack[stack.length - 1].children;
        if (!siblings.has(node.name)) siblings.set(node.name, value);
        else {
          const previous = siblings.get(node.name);
          siblings.set(node.name, Array.isArray(previous) ? [...previous, value] : [previous, value]);
        }
      } else {
        if (root) throw new Error('Multiple root elements');
        root = { name: node.name, value };
      }
    };
    // Closing the SAX parser checks truncated input; xml-js does not close it.
    parser.write(data).close();
    if (!root || root.name !== 'root') throw new Error('Expected a root element');
    const result = this.flatObject(root.value);
    if (!result || typeof result !== 'object') throw new Error('Expected a structured response');
    return result;
  } catch {
    // XML parser errors may include response data; expose a stable, body-free error.
    throw new Fattura24Error('Invalid XML response from Fattura24', 'ERR_FATTURA24_RESPONSE');
  }
};

Fattura24.prototype.makeCall = async function makeCall(endpoint, body, category) {
  const invalid = message => new Fattura24Error(message, 'ERR_FATTURA24_ARGUMENT', { endpoint });
  if (!Object.hasOwn(routes, endpoint)) throw invalid('Unknown Fattura24 endpoint');
  const payload = { apiKey: this.apiKey };
  if (['saveCustomer', 'saveDocument', 'saveItem'].includes(endpoint)) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid('Expected a document object');
    try {
      payload.xml = this.prepareXml(body);
    } catch {
      throw invalid('Unable to serialize document XML');
    }
  } else if (endpoint === 'getFile') {
    if (!((typeof body === 'string' && body.trim()) || (Number.isSafeInteger(body) && body > 0))) {
      throw invalid('Expected a document ID string or positive safe integer');
    }
    payload.docId = String(body);
  } else if (endpoint === 'getProduct' && body !== undefined) {
    // Retain legacy filters; the current reference only documents apiKey.
    if (typeof body !== 'string' || typeof category !== 'string' || !category) {
      throw invalid('Product filters require code and category strings');
    }
    payload.code = body;
    payload.category = category;
  } else if (body !== undefined || category !== undefined) {
    throw invalid('This endpoint does not accept a document body');
  }

  const postData = querystring.stringify(payload);
  const options = {
    host: F24_HOST,
    port: 443,
    path: `/api/v${this.apiVersion}/${routes[endpoint]}`,
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Content-Length': Buffer.byteLength(postData),
    },
  };

  return new Promise((resolve, reject) => {
    let timer;
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(value);
    };
    const request = https.request(options, (response) => {
      const chunks = [];
      response.on('data', chunk => chunks.push(Buffer.from(chunk)));
      response.on('error', error => finish(error));
      response.on('aborted', () => finish(new Fattura24Error(
        'Response aborted', 'ERR_FATTURA24_ABORTED', { endpoint },
      )));
      response.on('end', () => {
        if (settled) return;
        try {
          const statusCode = response.statusCode;
          if (statusCode < 200 || statusCode >= 300) {
            throw new Fattura24Error(`Fattura24 returned HTTP ${statusCode}`, 'ERR_FATTURA24_HTTP', { endpoint, statusCode });
          }
          const bytes = Buffer.concat(chunks);
          const isPdf = bytes.subarray(0, 5).toString('ascii') === '%PDF-';
          if (endpoint === 'getFile' && isPdf) return finish(null, bytes);

          const result = this.prepareResponse(bytes.toString('utf8'));
          const requiresCode = ['testKey', 'saveDocument', 'saveCustomer', 'saveItem'].includes(endpoint);
          if (requiresCode || Object.hasOwn(result, 'returnCode')) {
            if (typeof result.returnCode !== 'string' || !/^-?\d+$/.test(result.returnCode)) {
              throw new Fattura24Error('Missing or invalid API return code', 'ERR_FATTURA24_RESPONSE', { endpoint });
            }
            const successCode = endpoint === 'testKey' ? '1' : '0';
            if (result.returnCode !== successCode) {
              const description = typeof result.description === 'string'
                ? result.description.split(this.apiKey).join('[REDACTED]') : 'API request failed';
              throw new Fattura24Error(description, 'ERR_FATTURA24_API', {
                endpoint, returnCode: result.returnCode, description,
              });
            }
          }
          if (endpoint === 'getFile') {
            throw new Fattura24Error('Expected a PDF response', 'ERR_FATTURA24_RESPONSE', { endpoint });
          }
          return finish(null, result);
        } catch (error) {
          error.endpoint = endpoint;
          return finish(error);
        }
      });
    });
    request.on('error', error => finish(error));
    if (this.timeout > 0) {
      timer = setTimeout(() => {
        const error = new Fattura24Error('Fattura24 request timed out', 'ERR_FATTURA24_TIMEOUT', { endpoint });
        finish(error);
        request.destroy();
      }, this.timeout);
    }
    try {
      request.end(postData);
    } catch (error) {
      finish(error);
      request.destroy();
    }
  });
};

exports.Fattura24 = Fattura24;
exports.Fattura24Error = Fattura24Error;
