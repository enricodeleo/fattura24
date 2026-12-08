const { cpSync, rmSync } = require('node:fs');
const { resolve } = require('node:path');

const root = resolve(__dirname, '..');
rmSync(resolve(root, 'lib'), { recursive: true, force: true });
if (!process.argv.includes('--clean')) {
  cpSync(resolve(root, 'src'), resolve(root, 'lib'), { recursive: true });
}
