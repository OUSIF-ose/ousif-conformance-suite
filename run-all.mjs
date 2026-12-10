import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error('Run this suite through npm test so the npm CLI path is available');

// ousif-connector-core now holds the core, risk library and adapters as npm workspaces.
// The older layout with separate adapter repositories is still accepted.
const connector = path.join(root, 'ousif-connector-core');
const workspaceLayout = fs.existsSync(path.join(connector, 'packages', 'core', 'package.json'));
const suites = workspaceLayout
  ? [{ repo: 'ousif-connector-core', steps: [['ci', '--no-audit', '--no-fund'], ['test']] }]
  : ['ousif-connector-core', 'ousif-adapter-dji', 'ousif-adapter-ugv', 'ousif-adapter-robot'].map((repo) => ({ repo, steps: [['test']] }));

const results = [];
for (const { repo, steps } of suites) {
  const cwd = path.join(root, repo);
  if (!fs.existsSync(path.join(cwd, 'package.json'))) throw new Error(`Missing sibling repository: ${repo}`);
  let result;
  for (const step of steps) {
    result = spawnSync(process.execPath, [npmCli, ...step], { cwd, stdio: 'inherit', shell: false });
    if (result.status !== 0) break;
  }
  results.push({ repo, status: result.status, signal: result.signal, error: result.error?.message });
  if (result.status !== 0) break;
}
console.log(JSON.stringify({ suites: results, passed: results.every((item) => item.status === 0) }, null, 2));
if (results.some((item) => item.status !== 0)) process.exit(1);
