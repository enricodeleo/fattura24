const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');

const root = resolve(__dirname, '..');
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run this script through npm run verify:package');
const runNpm = (args, cwd) => execFileSync(process.execPath, [npm, ...args], { cwd, encoding: 'utf8' });
const [artifact] = JSON.parse(runNpm(['pack', '--ignore-scripts', '--json'], root));
const filenames = artifact.files.map(file => file.path);
assert.ok(filenames.includes('lib/fattura24.js'));
assert.ok(filenames.includes('lib/constants/routes.js'));
assert.ok(filenames.every(name => name.startsWith('lib/') || ['package.json', 'README.md', 'CHANGELOG.md', 'LICENSE.md'].includes(name)));

const directory = mkdtempSync(join(tmpdir(), 'fattura24-package-'));
try {
  writeFileSync(join(directory, 'package.json'), JSON.stringify({ private: true }));
  runNpm([
    'install', '--ignore-scripts', '--no-audit', '--no-fund',
    '--fetch-retries=0', '--fetch-timeout=15000', resolve(root, artifact.filename),
  ], directory);
  const common = `
    const assert = require('node:assert/strict');
    const { Fattura24, Fattura24Error } = require('fattura24');
    const api = new Fattura24({ apiKey: 'offline' });
    assert.equal(api.moduleVersion, ${JSON.stringify(artifact.version)});
    assert.equal(typeof api.getFile, 'function');
    assert.deepEqual(api.prepareResponse('<root><value>A</value></root>'), { value: 'A' });
    assert.ok(new Fattura24Error('test', 'TEST') instanceof Error);
  `;
  execFileSync(process.execPath, ['-e', common], { cwd: directory, stdio: 'inherit' });
  const esm = `
    import assert from 'node:assert/strict';
    import { Fattura24, Fattura24Error } from 'fattura24';
    assert.equal(new Fattura24({ apiKey: 'offline' }).moduleVersion, ${JSON.stringify(artifact.version)});
    assert.ok(new Fattura24Error('test', 'TEST') instanceof Error);
  `;
  execFileSync(process.execPath, ['--input-type=module', '-e', esm], { cwd: directory, stdio: 'inherit' });
  console.log(`Verified ${artifact.filename}: contents, isolated install, CommonJS and ESM imports`);
} finally {
  rmSync(directory, { recursive: true, force: true });
}
