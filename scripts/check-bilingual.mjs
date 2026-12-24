import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const failures = [];
const check = (condition, message) => { if (!condition) failures.push(message); };
const zh = read('README.md');
const en = read('README.en.md');
const shared = ['0.10.0', 'v0.10.0', 'OUSIF-API-006', 'OUSIF-API-007', 'OUSIF-API-009', 'INVALID_TENANT', 'OUSIF_RATE_LIMIT', 'ousif-protocol-spec', 'ousif-connector-core', 'OUSIF-API-001', 'OUSIF-API-005', 'OUSIF-NEG-001', 'OUSIF-NEG-002', 'OUSIF-NEG-007', 'OUSIF-NEG-021', 'OUSIF-NEG-023', '--live-devices', 'cases/negative-smoke.json', '23', '21', 'OPERATION_READY', 'PASS', 'FAIL', 'NOT_APPLICABLE', 'NOT_RUN', 'ERROR', '--target', '--api-key', '--fixture-tenant', '--report-dir', '--strict', 'reports/conformance-report.json', 'unsupported', 'invalid', 'DECLARED', 'SIMULATED', 'VENDOR_ACCEPTED', 'DEVICE_VERIFIED', 'INTEROPERABLE', 'PICS', 'PIXIT', 'OUSIF-CERT', 'npm test'];
for (const token of shared) {
  check(zh.includes(token), `README.md: shared token missing: ${token}`);
  check(en.includes(token), `README.en.md: shared token missing: ${token}`);
}
check(zh.includes('](README.en.md)'), 'README.md: link to English version missing');
check(en.includes('](README.md)'), 'README.en.md: link to Chinese version missing');
check(en.includes('working source of truth'), 'README.en.md: source-of-truth statement missing');
for (const term of ['当前范围', '运行', '版本', '证据分级', '规范缺口', 'Full English version']) check(zh.includes(term), `README.md: required section missing: ${term}`);
for (const term of ['Current coverage', 'Run', 'Versions', 'Evidence levels', 'specification gap', 'full English translation']) check(en.includes(term), `README.en.md: required section missing: ${term}`);
if (failures.length) {
  console.error(failures.map((item) => `FAIL ${item}`).join('\n'));
  process.exit(1);
}
console.log(`PASS bilingual conformance README: ${shared.length} shared tokens, coverage, run options, versions and evidence levels are aligned.`);
