const { Fattura24 } = require('../lib/fattura24');

async function main() {
  const apiKey = process.env.FATTURA24_API_KEY;
  if (!apiKey) throw new Error('Set FATTURA24_API_KEY before running this live example');
  const api = new Fattura24({ apiKey });
  const result = await api.testKey();
  console.log(result);
}

main().catch((error) => {
  console.error(error.code || error.name, error.message);
  process.exitCode = 1;
});
