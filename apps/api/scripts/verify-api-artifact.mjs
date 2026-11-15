import assert from 'node:assert/strict';
import { readdirSync, statSync, createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
const source = new URL('../src/generated/prisma/', import.meta.url), output = new URL('../dist/generated/prisma/', import.meta.url);
const files = readdirSync(source).filter((name) => name.endsWith('.node'));
assert(files.length > 0, 'Generate Prisma before the API production build');
async function hash(path) { const value = createHash('sha256'); for await (const bytes of createReadStream(path)) value.update(bytes); return value.digest('hex'); }
for (const name of files) {
  const input = new URL(name, source), artifact = new URL(name, output);
  assert.equal(statSync(artifact).size, statSync(input).size, `Missing/truncated runtime engine: ${name}`);
  assert.equal(await hash(artifact), await hash(input), `Runtime engine differs: ${name}`);
}
await import('../dist/generated/prisma/client.js');
console.log('PASS: API artifact includes byte-identical generated Prisma runtime engines and importable client.');
