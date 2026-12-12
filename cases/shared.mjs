// Shared request checks: every relevant operation of the specification receives a request that the shared
// request handling must reject. They show that the declared 400 and 401 responses hold across the whole API,
// not only for the operations that the functional cases call.
const INVALID_TENANT = 'Invalid_Tenant';
const NEEDS_KEY = 'The API key is optional in the specification; these checks run when the suite is given --api-key for an implementation that requires one.';

const usesKey = (op) => !(Array.isArray(op.security) && op.security.length === 0);
const hasBody = (op) => Boolean(op.requestBody);
// Path parameters other than the tenant get placeholder values that no real resource uses.
const fill = (t, route, tenant) => route
  .replace('{tenant}', tenant)
  .replace(/\{([^}]+)\}/g, (_, name) => encodeURIComponent(`conformance-${name}-${t.env.runId}`));

async function send(t, operation, pathname, options) {
  const res = await t.call(operation.operationId, operation.method, pathname, options);
  if (res.status === 429) throw new Error('the implementation rate-limited the suite (HTTP 429); raise its rate limit for conformance runs');
  return res;
}

export function sharedCases() {
  return [
    {
      id: 'OUSIF-API-006', kind: 'shared', title: 'every operation that accepts an API key rejects a request without one',
      requirement: 'openapi.yaml: security ApiKey, components.responses.Unauthorized',
      async run(t) {
        if (!t.env.apiKey) t.notApplicable(NEEDS_KEY);
        for (const operation of t.env.spec.operations().filter((item) => usesKey(item.op))) {
          const res = await send(t, operation, fill(t, operation.route, t.env.testTenant), { anonymous: true, body: hasBody(operation.op) ? {} : undefined });
          t.expect(res.status === 401, `${operation.operationId}: HTTP 401 without an API key (got ${res.status})`);
        }
      },
    },
    {
      id: 'OUSIF-API-007', kind: 'shared', title: 'a wrong API key is rejected',
      requirement: 'openapi.yaml: security ApiKey, components.responses.Unauthorized',
      async run(t) {
        if (!t.env.apiKey) t.notApplicable(NEEDS_KEY);
        const res = await t.call('getSystem', 'GET', `/connector/v1/${t.env.testTenant}/system`, { key: `${t.env.apiKey}-wrong` });
        t.expect(res.status === 401, `HTTP 401 with a wrong API key (got ${res.status})`);
      },
    },
    {
      id: 'OUSIF-API-008', kind: 'shared', title: 'every tenant-scoped operation rejects an invalid tenant',
      requirement: 'openapi.yaml: components.parameters.Tenant, components.responses.BadRequest; cases/negative-smoke.json: OUSIF-NEG-003',
      async run(t) {
        for (const operation of t.env.spec.operations().filter((item) => item.route.includes('{tenant}'))) {
          const res = await send(t, operation, fill(t, operation.route, INVALID_TENANT), { body: hasBody(operation.op) ? {} : undefined });
          const code = res.json?.error?.code;
          t.expect(res.status === 400 && code === 'INVALID_TENANT', `${operation.operationId}: HTTP 400 INVALID_TENANT for tenant ${INVALID_TENANT} (got ${res.status} ${code ?? 'no error code'})`);
        }
      },
    },
    {
      id: 'OUSIF-API-009', kind: 'shared', title: 'every operation with a request body rejects malformed JSON',
      requirement: 'openapi.yaml: requestBody, components.responses.BadRequest',
      async run(t) {
        for (const operation of t.env.spec.operations().filter((item) => hasBody(item.op))) {
          const res = await send(t, operation, fill(t, operation.route, t.env.testTenant), { raw: '{"conformance":' });
          t.expect(res.status === 400, `${operation.operationId}: HTTP 400 for malformed JSON (got ${res.status})`);
        }
      },
    },
  ];
}
