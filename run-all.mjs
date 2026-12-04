import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const suites = ['ousif-connector-core', 'ousif-adapter-dji', 'ousif-adapter-ugv', 'ousif-adapter-robot'];
const results = [];
for (const repo of suites) {
  const cwd = path.join(root, repo);
  if (!fs.existsSync(path.join(cwd, 'package.json'))) throw new Error(`Missing sibling repository: ${repo}`);
  const npmCli = process.env.npm_execpath;
  if (!npmCli) throw new Error('Run this suite through npm test so the npm CLI path is available');
  const result = spawnSync(process.execPath, [npmCli, 'test'], { cwd, stdio: 'inherit', shell: false });
  results.push({ repo, status: result.status, signal: result.signal, error: result.error?.message });
  if (result.status !== 0) break;
}
console.log(JSON.stringify({ suites: results, passed: results.every((item) => item.status === 0) }, null, 2));
if (results.some((item) => item.status !== 0)) process.exit(1);
