// Self-tests: the suite must tell a conforming implementation from a non-conforming one.
// A small mock implementation stands in for a real one; no implementation source code is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { loadSpec } from '../lib/spec.mjs';
import { STATUS, buildReport, createClient, renderMarkdown, runCases } from '../lib/runner.mjs';
import { northboundCases } from '../cases/northbound.mjs';

const spec = loadSpec();

function mockImplementation({ conforming }) {
  const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  const fail = (res, status, code) => send(res, status, { error: { code, message: code }, request_id: 'mock' });
  return http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    const parts = new URL(req.url, 'http://mock').pathname.split('/').filter(Boolean);
    if (req.url === '/healthz') return send(res, 200, { ok: true, version: 'mock' });
    if (parts[0] !== 'connector' || parts[1] !== 'v1') return fail(res, 404, 'NOT_FOUND');
    const [, , tenant, resource, id, sub] = parts;
    if (!/^[a-z][a-z0-9_-]{0,63}$/.test(tenant) && conforming) return fail(res, 400, 'INVALID_TENANT');
    if (resource === 'system' && req.method === 'GET') return send(res, 200, { data: { workspace: tenant }, request_id: 'mock' });
    if (resource === 'adapters' && req.method === 'GET') return send(res, 200, { data: [{ id: 'mock-adapter', actions: ['status.query'] }], request_id: 'mock' });
    if (resource === 'devices' && req.method === 'POST') return send(res, 201, { data: { device_id: body.device_id }, request_id: 'mock' });
    if (resource === 'tasks' && req.method === 'POST' && !id) return send(res, 200, { data: { transaction_id: body.transaction_id, state: 'ACCEPTED' }, request_id: 'mock' });
    if (resource === 'tasks' && sub === 'results' && req.method === 'POST') {
      if (body.state === 'DONE' && conforming) return fail(res, 400, 'INVALID_TASK_STATE');
      return send(res, 200, { data: { transaction_id: id, state: body.state }, request_id: 'mock' });
    }
    return fail(res, 404, 'API_NOT_FOUND');
  });
}

async function runAgainst(server, ids) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const env = {
    request: createClient({ baseUrl: `http://127.0.0.1:${port}` }), spec, runId: 'selftest', testTenant: 'conf-selftest',
    issuer: 'conformance-selftest', fixtureTenant: 'demo', observeMs: 10, cache: {}, counter: 0, cleanups: [],
  };
  try {
    const results = await runCases(northboundCases(), env, { only: new Set(ids) });
    return { env, results: Object.fromEntries(results.map((item) => [item.id, item])), list: results };
  } finally {
    server.close();
  }
}

const IDS = ['OUSIF-API-001', 'OUSIF-API-003', 'OUSIF-NEG-001', 'OUSIF-NEG-003', 'OUSIF-NEG-013'];

test('a conforming implementation passes and undeclared 4xx responses are reported as specification gaps', async () => {
  const { results } = await runAgainst(mockImplementation({ conforming: true }), IDS);
  assert.equal(results['OUSIF-API-001'].status, STATUS.PASS);
  assert.equal(results['OUSIF-API-003'].status, STATUS.PASS);
  assert.equal(results['OUSIF-NEG-003'].status, STATUS.PASS);
  assert.equal(results['OUSIF-NEG-013'].status, STATUS.PASS);
  assert.ok(results['OUSIF-NEG-013'].findings.some((item) => item.type === 'SPEC_GAP'), 'HTTP 400 on reportTaskResult is a specification gap');
  assert.equal(results['OUSIF-NEG-001'].status, STATUS.NOT_APPLICABLE);
});

test('a non-conforming implementation fails the affected cases', async () => {
  const { results } = await runAgainst(mockImplementation({ conforming: false }), IDS);
  assert.equal(results['OUSIF-NEG-003'].status, STATUS.FAIL);
  assert.equal(results['OUSIF-NEG-013'].status, STATUS.FAIL);
  assert.equal(results['OUSIF-API-001'].status, STATUS.PASS);
});

test('an unreachable implementation is an error, not a pass', async () => {
  const env = {
    request: createClient({ baseUrl: 'http://127.0.0.1:9', timeoutMs: 2000 }), spec, runId: 'selftest', testTenant: 'conf-selftest',
    issuer: 'conformance-selftest', fixtureTenant: 'demo', observeMs: 10, cache: {}, counter: 0, cleanups: [],
  };
  const [result] = await runCases(northboundCases(), env, { only: new Set(['OUSIF-API-001']) });
  assert.equal(result.status, STATUS.ERROR);
});

test('the report counts every result and lists specification gaps', async () => {
  const { env, list } = await runAgainst(mockImplementation({ conforming: true }), IDS);
  const report = buildReport({ suite: { name: 'suite', version: '0' }, spec, target: 'http://mock', env, results: list, startedAt: new Date().toISOString() });
  assert.equal(report.summary.total, IDS.length);
  assert.equal(report.summary.PASS + report.summary.NOT_APPLICABLE, IDS.length);
  assert.ok(report.summary.specification_gaps >= 1);
  assert.match(renderMarkdown(report), /## Specification gaps/);
});

test('every negative-smoke entry has an executable or explicitly not-applicable case', () => {
  const ids = new Set(northboundCases().map((item) => item.id));
  for (let n = 1; n <= 20; n += 1) assert.ok(ids.has(`OUSIF-NEG-${String(n).padStart(3, '0')}`));
});
