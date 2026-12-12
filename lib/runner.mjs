// Runs conformance cases against a live implementation and builds a report.
import crypto from 'node:crypto';

export const STATUS = Object.freeze({ PASS: 'PASS', FAIL: 'FAIL', NOT_APPLICABLE: 'NOT_APPLICABLE', NOT_RUN: 'NOT_RUN', ERROR: 'ERROR' });

class Skip extends Error {
  constructor(status, reason) { super(reason); this.status = status; }
}

export function createClient({ baseUrl, apiKey, timeoutMs = 15000 }) {
  const base = baseUrl.replace(/\/+$/, '');
  // raw sends a body exactly as given (for malformed JSON); anonymous omits the API key; key replaces it.
  return async (method, pathname, { body, raw, key, anonymous } = {}) => {
    const headers = { Accept: 'application/json' };
    const credential = anonymous ? null : (key ?? apiKey);
    if (credential) headers['X-API-Key'] = credential;
    if (body !== undefined || raw !== undefined) headers['Content-Type'] = 'application/json';
    const started = performance.now();
    const response = await fetch(base + pathname, {
      method, headers, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)), signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    return { method, path: pathname, status: response.status, json, text, ms: Math.round(performance.now() - started) };
  };
}

const summarize = (value, limit = 400) => {
  if (value === undefined) return undefined;
  const text = JSON.stringify(value);
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
};

class CaseRun {
  constructor(env) {
    this.env = env;
    this.checks = [];
    this.findings = [];
    this.exchanges = [];
  }
  // One request checked against the specification. Pass operationId null for paths outside the specification.
  async call(operationId, method, pathname, options = {}) {
    const res = await this.env.request(method, pathname, options);
    const findings = this.env.spec.check(operationId, res).map((item) => ({ ...item, operationId, request: `${method} ${pathname}` }));
    this.findings.push(...findings);
    this.exchanges.push({
      operationId, request: `${method} ${pathname}`, body: summarize(options.body) ?? (options.raw === undefined ? undefined : options.raw.slice(0, 400)),
      ...(options.anonymous ? { api_key: 'omitted' } : options.key !== undefined ? { api_key: 'replaced' } : {}),
      status: res.status, error_code: res.json?.error?.code ?? null, ms: res.ms,
    });
    return res;
  }
  expect(condition, message) {
    this.checks.push({ ok: !!condition, message });
    return !!condition;
  }
  expectError(res, status, code) {
    this.expect(res.status === status, `HTTP ${status} (got ${res.status})`);
    this.expect(res.json?.error?.code === code, `error.code ${code} (got ${res.json?.error?.code ?? 'none'})`);
  }
  notApplicable(reason) { throw new Skip(STATUS.NOT_APPLICABLE, reason); }
  notRun(reason) { throw new Skip(STATUS.NOT_RUN, reason); }
}

export async function runCases(cases, env, { only } = {}) {
  const results = [];
  for (const testCase of cases) {
    if (only && !only.has(testCase.id)) continue;
    const run = new CaseRun(env);
    const started = performance.now();
    let status;
    let reason = null;
    try {
      await testCase.run(run);
      const failed = run.checks.some((check) => !check.ok) || run.findings.some((item) => item.severity === 'fail');
      status = failed ? STATUS.FAIL : STATUS.PASS;
      if (!run.checks.length) { status = STATUS.ERROR; reason = 'case made no checks'; }
    } catch (error) {
      if (error instanceof Skip) { status = error.status; reason = error.message; }
      else { status = STATUS.ERROR; reason = error.message; }
    }
    results.push({
      id: testCase.id, kind: testCase.kind ?? 'functional', title: testCase.title, requirement: testCase.requirement, status, reason,
      checks: run.checks, findings: run.findings, exchanges: run.exchanges, duration_ms: Math.round(performance.now() - started),
    });
  }
  for (const cleanup of env.cleanups.splice(0).reverse()) {
    try { await cleanup(); } catch { /* best effort; leases also expire on their own */ }
  }
  return results;
}

export function newRunId() {
  return crypto.randomBytes(4).toString('hex');
}

// Which operations of the specification the cases that ran (PASS or FAIL) called, for functional cases and
// for the shared request checks separately: a shared check shows little about what an operation does.
export function coverage(spec, results) {
  const all = spec.operations().map((item) => item.operationId);
  const called = (kind) => {
    const ids = new Set(results.filter((item) => item.kind === kind && [STATUS.PASS, STATUS.FAIL].includes(item.status))
      .flatMap((item) => item.exchanges.map((exchange) => exchange.operationId)));
    return all.filter((id) => ids.has(id));
  };
  const functional = called('functional');
  const shared = called('shared');
  return {
    operations: all.length,
    functional: { count: functional.length, operations: functional },
    shared: { count: shared.length, operations: shared },
    without_functional_cases: all.filter((id) => !functional.includes(id)),
  };
}

export function buildReport({ suite, spec, target, env, results, startedAt }) {
  const counts = Object.fromEntries(Object.values(STATUS).map((status) => [status, results.filter((item) => item.status === status).length]));
  const gaps = results.flatMap((item) => item.findings.filter((finding) => finding.severity === 'gap').map((finding) => ({ case: item.id, ...finding })));
  return {
    report_version: '1',
    suite,
    specification: { name: spec.name, version: spec.version, openapi_version: spec.openapiVersion },
    target: { url: target, implementation: env.implementation ?? null },
    run: { id: env.runId, test_tenant: env.testTenant, fixture_tenant: env.fixtureTenant, started_at: startedAt, finished_at: new Date().toISOString() },
    summary: { total: results.length, ...counts, specification_gaps: gaps.length },
    coverage: coverage(spec, results),
    specification_gaps: gaps,
    cases: results,
  };
}

export function renderMarkdown(report) {
  const lines = [
    `# OUSIF conformance report`,
    '',
    `- Suite: ${report.suite.name} ${report.suite.version}`,
    `- Specification: ${report.specification.name} ${report.specification.version}`,
    `- Target: ${report.target.url}${report.target.implementation?.version ? ` (implementation version ${report.target.implementation.version})` : ''}`,
    `- Run: ${report.run.id}, test tenant \`${report.run.test_tenant}\`, fixture tenant \`${report.run.fixture_tenant}\``,
    `- Started ${report.run.started_at}, finished ${report.run.finished_at}`,
    '',
    `| Result | Count |`,
    `|---|---|`,
    ...Object.values(STATUS).map((status) => `| ${status} | ${report.summary[status]} |`),
    `| Specification gaps | ${report.summary.specification_gaps} |`,
    '',
    `Coverage: functional cases called ${report.coverage.functional.count} of the ${report.coverage.operations} operations in the specification; shared request checks called ${report.coverage.shared.count}.`,
    '',
    `| Case | Result | Title | Notes |`,
    `|---|---|---|---|`,
    ...report.cases.map((item) => {
      const failed = item.checks.filter((check) => !check.ok).map((check) => check.message);
      const findings = item.findings.filter((finding) => finding.severity === 'fail').map((finding) => finding.message);
      const notes = [item.reason, ...failed, ...findings].filter(Boolean).join('; ').replace(/\|/g, '\\|');
      return `| ${item.id} | ${item.status} | ${item.title.replace(/\|/g, '\\|')} | ${notes} |`;
    }),
  ];
  if (report.specification_gaps.length) {
    lines.push('', '## Specification gaps', '', 'Responses that the specification does not declare for the operation. They do not fail a case; they show where the specification should be revised.', '');
    for (const gap of report.specification_gaps) lines.push(`- ${gap.case}: ${gap.message} (${gap.request})`);
  }
  return `${lines.join('\n')}\n`;
}
