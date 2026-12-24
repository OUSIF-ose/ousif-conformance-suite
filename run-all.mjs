#!/usr/bin/env node
// Runs the black-box conformance cases against a running OUSIF implementation and writes a report.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadSpec } from './lib/spec.mjs';
import { STATUS, buildReport, createClient, newRunId, renderMarkdown, runCases } from './lib/runner.mjs';
import { allCases } from './cases/index.mjs';

const usage = 'Usage: node run-all.mjs --target http://127.0.0.1:8080 [--api-key KEY] [--fixture-tenant demo] [--report-dir reports] [--only ID,ID] [--observe-ms 2000] [--live-devices] [--strict]';
const { values } = parseArgs({
  options: {
    target: { type: 'string' }, 'api-key': { type: 'string' }, 'fixture-tenant': { type: 'string' }, 'report-dir': { type: 'string' },
    only: { type: 'string' }, 'observe-ms': { type: 'string' }, 'live-devices': { type: 'boolean' }, strict: { type: 'boolean' }, help: { type: 'boolean' },
  },
});
const target = values.target || process.env.OUSIF_TARGET_URL;
if (values.help || !target) {
  console.error(usage);
  process.exit(values.help ? 0 : 2);
}

const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const spec = loadSpec();
if (spec.version !== pkg.ousif?.specVersion) {
  throw new Error(`This suite tests specification ${pkg.ousif?.specVersion}, but ${spec.name} ${spec.version} is installed. Run npm ci.`);
}

const runId = newRunId();
const apiKey = values['api-key'] || process.env.OUSIF_API_KEY || null;
const env = {
  request: createClient({ baseUrl: target, apiKey }),
  apiKey, spec, runId, testTenant: `conf-${runId}`, issuer: `conformance-${runId}`,
  fixtureTenant: values['fixture-tenant'] || process.env.OUSIF_FIXTURE_TENANT || 'demo',
  observeMs: Number(values['observe-ms'] || 2000), liveDevices: values['live-devices'] === true, cache: {}, counter: 0, cleanups: [],
};
const startedAt = new Date().toISOString();
try {
  const health = await env.request('GET', '/healthz');
  env.implementation = { service: health.json?.service ?? null, version: health.json?.version ?? null };
} catch (error) {
  console.error(`Cannot reach ${target}: ${error.message}`);
  process.exit(2);
}

const only = values.only ? new Set(values.only.split(',').map((item) => item.trim()).filter(Boolean)) : null;
const results = await runCases(allCases(), env, { only });
const report = buildReport({ suite: { name: pkg.name, version: pkg.version }, spec, target, env, results, startedAt });
const dir = path.resolve(values['report-dir'] || 'reports');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'conformance-report.json'), `${JSON.stringify(report, null, 2)}\n`);
fs.writeFileSync(path.join(dir, 'conformance-report.md'), renderMarkdown(report));

const { summary } = report;
console.log(`${pkg.name} ${pkg.version} against ${target} (${spec.name} ${spec.version})`);
for (const item of results) console.log(`${item.status.padEnd(14)} ${item.id}  ${item.title}${item.reason ? ` — ${item.reason}` : ''}`);
console.log(`PASS ${summary.PASS}, FAIL ${summary.FAIL}, NOT_APPLICABLE ${summary.NOT_APPLICABLE}, NOT_RUN ${summary.NOT_RUN}, ERROR ${summary.ERROR}; specification gaps ${summary.specification_gaps}`);
console.log(`Coverage: functional cases ${report.coverage.functional.count}/${report.coverage.operations} operations; shared request checks ${report.coverage.shared.count}/${report.coverage.operations}`);
console.log(`Report: ${path.join(dir, 'conformance-report.json')}`);
const failed = summary[STATUS.FAIL] + summary[STATUS.ERROR] + (values.strict ? summary[STATUS.NOT_RUN] : 0);
process.exit(failed ? 1 : 0);
