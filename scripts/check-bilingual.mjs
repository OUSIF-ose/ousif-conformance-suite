import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const failures = [];
const check = (condition, message) => { if (!condition) failures.push(message); };
const zh = read('README.md');
const en = read('README.en.md');
const shared = ['68', '4', '3', '20', '22', '25', '120', '200', 'CR-012', 'CR-014', 'test/cr012-topic-migration.test.js', 'ousif-protocol-spec', 'cases/negative-smoke.json', 'DECLARED', 'SIMULATED', 'VENDOR_ACCEPTED', 'DEVICE_VERIFIED', 'INTEROPERABLE', 'PICS', 'PIXIT', 'OUSIF-CERT', 'npm test'];
for (const token of shared) {
  check(zh.includes(token), `README.md: shared token missing: ${token}`);
  check(en.includes(token), `README.en.md: shared token missing: ${token}`);
}
check(zh.includes('](README.en.md)'), 'README.md: link to English version missing');
check(en.includes('](README.md)'), 'README.en.md: link to Chinese version missing');
check(en.includes('working source of truth'), 'README.en.md: source-of-truth statement missing');
for (const term of ['当前范围', '运行', '证据分级', 'Full English version']) check(zh.includes(term), `README.md: required section missing: ${term}`);
for (const term of ['Current coverage', 'Run', 'Evidence levels', 'full English translation']) check(en.includes(term), `README.en.md: required section missing: ${term}`);
if (failures.length) {
  console.error(failures.map((item) => `FAIL ${item}`).join('\n'));
  process.exit(1);
}
console.log(`PASS bilingual conformance README: ${shared.length} shared tokens, test coverage and evidence levels are aligned.`);
