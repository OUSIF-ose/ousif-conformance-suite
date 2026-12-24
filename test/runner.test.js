// Self-tests: the suite must tell a conforming implementation from a non-conforming one.
// A small mock implementation stands in for a real one; no implementation source code is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { loadSpec } from '../lib/spec.mjs';
import { STATUS, buildReport, createClient, renderMarkdown, runCases } from '../lib/runner.mjs';
import { allCases } from '../cases/index.mjs';

const spec = loadSpec();
const KEY = 'mock-key';

// conforming: checks the API key (when one is configured), the tenant and the JSON body before routing.
// live: accepts physical test devices. A non-conforming one answers their commands like those of a simulated device.
function mockImplementation({ conforming, apiKey = null, live = false }) {
  const physical = new Set();
  const tasks = [];
  const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  const fail = (res, status, code) => send(res, status, { error: { code, message: code }, request_id: 'mock' });
  return http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const parts = new URL(req.url, 'http://mock').pathname.split('/').filter(Boolean);
    if (req.url === '/healthz') return send(res, 200, { ok: true, version: 'mock' });
    if (parts[0] !== 'connector' || parts[1] !== 'v1') return fail(res, 404, 'NOT_FOUND');
    if (conforming && apiKey && req.headers['x-api-key'] !== apiKey) return fail(res, 401, 'UNAUTHORIZED');
    const [, , tenant, resource, id, sub] = parts;
    if (conforming && !/^[a-z][a-z0-9_-]{0,63}$/.test(tenant)) return fail(res, 400, 'INVALID_TENANT');
    let body = {};
    if (raw) {
      try { body = JSON.parse(raw); } catch { if (conforming) return fail(res, 400, 'INVALID_JSON'); }
    }
    if (resource === 'system' && req.method === 'GET') return send(res, 200, { data: { workspace: tenant }, request_id: 'mock' });
    if (resource === 'adapters' && req.method === 'GET') return send(res, 200, { data: [{ id: 'mock-adapter', actions: ['status.query'] }], request_id: 'mock' });
    if (resource === 'devices' && req.method === 'POST' && conforming && body.simulation === false && !live) return fail(res, 403, 'LIVE_DEVICE_DISABLED');
    if (resource === 'devices' && req.method === 'POST' && conforming && body.simulation && physical.has(body.device_id)) return fail(res, 409, 'DEVICE_MODE_CONFLICT');
    if (resource === 'devices' && body.simulation === false) physical.add(body.device_id);
    if (conforming && physical.has(body.device_id) && req.method === 'POST' && ['tasks', 'leases'].includes(resource)) return fail(res, 409, 'LIVE_CONTROL_UNAVAILABLE');
    if (resource === 'leases' && req.method === 'POST') return send(res, 200, { data: { lease_id: 'mock-lease' }, request_id: 'mock' });
    if (resource === 'tasks' && req.method === 'GET') return send(res, 200, { data: tasks, request_id: 'mock' });
    if (resource === 'tasks' && req.method === 'POST' && !id) tasks.push({ transaction_id: body.transaction_id });
    if (resource === 'devices' && req.method === 'POST') return send(res, 201, { data: { device_id: body.device_id }, request_id: 'mock' });
    if (resource === 'tasks' && req.method === 'POST' && !id) return send(res, 200, { data: { transaction_id: body.transaction_id, state: 'ACCEPTED' }, request_id: 'mock' });
    if (resource === 'tasks' && sub === 'results' && req.method === 'POST') {
      if (body.state === 'DONE' && conforming) return fail(res, 400, 'INVALID_TASK_STATE');
      return send(res, 200, { data: { transaction_id: id, state: body.state }, request_id: 'mock' });
    }
    return fail(res, 404, 'API_NOT_FOUND');
  });
}

const environment = (baseUrl, apiKey = null, liveDevices = false) => ({
  request: createClient({ baseUrl, apiKey, timeoutMs: 5000 }), apiKey, spec, runId: 'selftest', testTenant: 'conf-selftest',
  issuer: 'conformance-selftest', fixtureTenant: 'demo', observeMs: 10, liveDevices, cache: {}, counter: 0, cleanups: [],
});

async function runAgainst(server, ids, { apiKey = null, liveDevices = false } = {}) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const env = environment(`http://127.0.0.1:${server.address().port}`, apiKey, liveDevices);
  try {
    const list = await runCases(allCases(), env, { only: new Set(ids) });
    return { env, list, results: Object.fromEntries(list.map((item) => [item.id, item])) };
  } finally {
    server.close();
  }
}

const IDS = ['OUSIF-API-001', 'OUSIF-API-003', 'OUSIF-NEG-001', 'OUSIF-NEG-003', 'OUSIF-NEG-013'];
const SHARED = ['OUSIF-API-006', 'OUSIF-API-007', 'OUSIF-API-008', 'OUSIF-API-009'];

test('a conforming implementation passes the functional cases', async () => {
  const { results } = await runAgainst(mockImplementation({ conforming: true }), IDS);
  for (const id of ['OUSIF-API-001', 'OUSIF-API-003', 'OUSIF-NEG-003', 'OUSIF-NEG-013']) assert.equal(results[id].status, STATUS.PASS, id);
  assert.equal(results['OUSIF-NEG-001'].status, STATUS.NOT_APPLICABLE);
});

test('a non-conforming implementation fails the affected functional cases', async () => {
  const { results } = await runAgainst(mockImplementation({ conforming: false }), IDS);
  assert.equal(results['OUSIF-NEG-003'].status, STATUS.FAIL);
  assert.equal(results['OUSIF-NEG-013'].status, STATUS.FAIL);
  assert.equal(results['OUSIF-API-001'].status, STATUS.PASS);
});

test('the shared request checks pass against a conforming implementation that requires an API key', async () => {
  const { results } = await runAgainst(mockImplementation({ conforming: true, apiKey: KEY }), SHARED, { apiKey: KEY });
  for (const id of SHARED) {
    assert.equal(results[id].status, STATUS.PASS, `${id}: ${results[id].checks.filter((check) => !check.ok).map((check) => check.message).join('; ')}`);
    assert.deepEqual(results[id].findings, [], `${id} should find nothing undeclared`);
  }
  assert.equal(results['OUSIF-API-006'].exchanges.length, spec.operations().filter((item) => !(Array.isArray(item.op.security) && item.op.security.length === 0)).length);
  assert.equal(results['OUSIF-API-008'].exchanges.length, spec.operations().filter((item) => item.route.includes('{tenant}')).length);
  assert.equal(results['OUSIF-API-009'].exchanges.length, spec.operations().filter((item) => item.op.requestBody).length);
});

test('the shared request checks fail against an implementation that skips them', async () => {
  const { results } = await runAgainst(mockImplementation({ conforming: false }), SHARED, { apiKey: KEY });
  for (const id of SHARED) assert.equal(results[id].status, STATUS.FAIL, id);
});

test('the API key checks do not apply without --api-key', async () => {
  const { results } = await runAgainst(mockImplementation({ conforming: true }), SHARED);
  assert.equal(results['OUSIF-API-006'].status, STATUS.NOT_APPLICABLE);
  assert.equal(results['OUSIF-API-007'].status, STATUS.NOT_APPLICABLE);
  assert.equal(results['OUSIF-API-008'].status, STATUS.PASS);
  assert.equal(results['OUSIF-API-009'].status, STATUS.PASS);
});

const PHYSICAL = ['OUSIF-NEG-021', 'OUSIF-NEG-022', 'OUSIF-NEG-023'];

test('the physical-device cases pass only when commands to a physical device are refused', async () => {
  const good = await runAgainst(mockImplementation({ conforming: true, live: true }), PHYSICAL, { liveDevices: true });
  for (const id of PHYSICAL) assert.equal(good.results[id].status, STATUS.PASS, id);
  const bad = await runAgainst(mockImplementation({ conforming: false, live: true }), PHYSICAL, { liveDevices: true });
  for (const id of PHYSICAL) assert.equal(bad.results[id].status, STATUS.FAIL, id);
});

test('without --live-devices no physical device is used, and a simulation-only deployment must refuse one', async () => {
  const { results } = await runAgainst(mockImplementation({ conforming: true }), ['OUSIF-NEG-005', ...PHYSICAL]);
  assert.equal(results['OUSIF-NEG-005'].status, STATUS.PASS);
  for (const id of PHYSICAL) assert.equal(results[id].status, STATUS.NOT_APPLICABLE, id);
});

test('a rate-limited run is an error, not a pass or a failure', async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(req.url === '/healthz' ? 200 : 429, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(req.url === '/healthz' ? { ok: true } : { error: { code: 'RATE_LIMITED', message: 'slow down' }, request_id: 'mock' }));
  });
  const { results } = await runAgainst(server, ['OUSIF-API-008']);
  assert.equal(results['OUSIF-API-008'].status, STATUS.ERROR);
  assert.match(results['OUSIF-API-008'].reason, /rate limit/);
});

test('an unreachable implementation is an error, not a pass', async () => {
  const [result] = await runCases(allCases(), environment('http://127.0.0.1:9'), { only: new Set(['OUSIF-API-001']) });
  assert.equal(result.status, STATUS.ERROR);
});

test('undeclared responses are failures or specification gaps as the error envelope decides', () => {
  const envelope = { error: { code: 'TEAPOT', message: 'undeclared' }, request_id: 'mock' };
  assert.deepEqual(spec.check('getSystem', { status: 418, json: envelope }).map((item) => item.severity), ['gap']);
  assert.deepEqual(spec.check('getSystem', { status: 418, json: { message: 'no envelope' } }).map((item) => item.severity), ['fail']);
  assert.deepEqual(spec.check('getSystem', { status: 202, json: {} }).map((item) => item.severity), ['fail']);
  assert.deepEqual(spec.check('getSystem', { status: 401, json: { error: { code: 'UNAUTHORIZED', message: 'x' }, request_id: 'mock' } }), []);
});

test('the report counts results, states coverage and lists specification gaps', async () => {
  const { env, list } = await runAgainst(mockImplementation({ conforming: true, apiKey: KEY }), [...IDS, ...SHARED], { apiKey: KEY });
  const report = buildReport({ suite: { name: 'suite', version: '0' }, spec, target: 'http://mock', env, results: list, startedAt: new Date().toISOString() });
  assert.equal(report.summary.total, IDS.length + SHARED.length);
  assert.equal(report.summary.PASS + report.summary.NOT_APPLICABLE, IDS.length + SHARED.length);
  assert.equal(report.coverage.operations, spec.operations().length);
  assert.ok(report.coverage.functional.count >= 3);
  assert.equal(report.coverage.shared.count, spec.operations().length - 1, 'every operation except health gets a shared check');
  assert.equal(report.coverage.functional.count + report.coverage.without_functional_cases.length, report.coverage.operations);
  assert.match(renderMarkdown(report), /Coverage: functional cases called \d+ of the \d+ operations/);
  const withGap = buildReport({
    suite: { name: 'suite', version: '0' }, spec, target: 'http://mock', env, startedAt: new Date().toISOString(),
    results: [{ id: 'X', kind: 'functional', title: 'x', status: STATUS.PASS, checks: [{ ok: true }], findings: [{ severity: 'gap', type: 'SPEC_GAP', message: 'HTTP 418 (TEAPOT) is not declared for getSystem', request: 'GET /x' }], exchanges: [] }],
  });
  assert.equal(withGap.summary.specification_gaps, 1);
  assert.match(renderMarkdown(withGap), /## Specification gaps/);
});

test('every negative-smoke entry and every API case has a case', () => {
  const ids = new Set(allCases().map((item) => item.id));
  for (let n = 1; n <= 20; n += 1) assert.ok(ids.has(`OUSIF-NEG-${String(n).padStart(3, '0')}`));
  for (let n = 1; n <= 9; n += 1) assert.ok(ids.has(`OUSIF-API-${String(n).padStart(3, '0')}`));
});
