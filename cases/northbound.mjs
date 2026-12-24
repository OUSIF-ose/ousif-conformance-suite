// Black-box cases for the northbound HTTP API. Every request goes through t.call so that it is
// checked against the specification and kept as evidence in the report.
import fs from 'node:fs';

const catalog = JSON.parse(fs.readFileSync(new URL('./negative-smoke.json', import.meta.url), 'utf8'));
const NEG = new Map(catalog.map((item) => [item.id, item]));
const TERMINAL = ['SUCCEEDED', 'FAILED', 'CANCELLED', 'ABORTED', 'EXPIRED'];
// Control actions that the specification puts behind a control lease (GEN-CTL-001).
const LEASE_GUARDED = ['patrol.start', 'inspection.start', 'delivery.start', 'guide.start', 'scene.inspect'];
const SOUTHBOUND = 'Envelope validation applies to southbound messages. The northbound HTTP API does not accept envelopes, so this case is tested once a southbound transport profile is specified.';

const NO_LIVE = 'Needs --live-devices: a deployment that accepts physical test devices and has no robot connected.';

const api = (tenant) => `/connector/v1/${tenant}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const next = (t, prefix) => `${prefix}-${t.env.runId}-${++t.env.counter}`;

async function adapters(t) {
  if (!t.env.cache.adapters) {
    const res = await t.call('listAdapters', 'GET', `${api(t.env.testTenant)}/adapters`);
    if (res.status !== 200 || !Array.isArray(res.json?.data)) throw new Error(`setup: listing adapters failed (HTTP ${res.status})`);
    t.env.cache.adapters = res.json.data;
  }
  return t.env.cache.adapters;
}

async function adapterMatching(t, pattern, what) {
  const found = (await adapters(t)).find((item) => pattern.test(`${item.id} ${item.vendor ?? ''} ${item.name ?? ''}`));
  if (!found) t.notRun(`the implementation does not provide ${what}`);
  return found;
}

async function queryAdapter(t) {
  const found = (await adapters(t)).find((item) => Array.isArray(item.actions) && item.actions.includes('status.query'));
  if (!found) t.notRun('the implementation provides no adapter that supports status.query');
  return found;
}

async function registerDevice(t, adapterId) {
  const deviceId = next(t, 'conf-device');
  const res = await t.call('registerDevice', 'POST', `${api(t.env.testTenant)}/devices`, {
    body: { device_id: deviceId, name: `Conformance ${deviceId}`, profile_id: 'conformance-probe', adapter_id: adapterId, simulation: true },
  });
  if (res.status !== 201) throw new Error(`setup: registering a simulated device failed (HTTP ${res.status} ${res.json?.error?.code ?? ''})`);
  return deviceId;
}

// A physical test device exists only as a registration here: no robot is connected and nothing is reported for it.
async function registerPhysical(t) {
  if (!t.env.liveDevices) t.notApplicable(NO_LIVE);
  const deviceId = next(t, 'conf-physical');
  const body = { device_id: deviceId, name: `Conformance ${deviceId}`, profile_id: 'conformance-probe', adapter_id: (await queryAdapter(t)).id, simulation: false };
  const res = await t.call('registerDevice', 'POST', `${api(t.env.testTenant)}/devices`, { body });
  if (res.status !== 201) throw new Error(`setup: registering a physical test device failed (HTTP ${res.status} ${res.json?.error?.code ?? ''})`);
  return body;
}

async function dispatchQuery(t, deviceId, extra = {}) {
  const transactionId = next(t, 'conf-tx');
  const res = await t.call('dispatchTask', 'POST', `${api(t.env.testTenant)}/tasks`, {
    body: { device_id: deviceId, action: 'status.query', transaction_id: transactionId, issuer: t.env.issuer, ...extra },
  });
  return { res, transactionId };
}

async function acceptedQuery(t) {
  const deviceId = await registerDevice(t, (await queryAdapter(t)).id);
  const { res, transactionId } = await dispatchQuery(t, deviceId);
  if (res.status !== 200) throw new Error(`setup: dispatching status.query failed (HTTP ${res.status} ${res.json?.error?.code ?? ''})`);
  return { deviceId, transactionId, results: `${api(t.env.testTenant)}/tasks/${encodeURIComponent(transactionId)}/results` };
}

async function auditFor(t, predicate) {
  const res = await t.call('listAudit', 'GET', `${api(t.env.testTenant)}/audit`);
  return (Array.isArray(res.json?.data) ? res.json.data : []).filter(predicate);
}

async function expectVendorRejection(t, adapter, fields, expectedKind) {
  const deviceId = next(t, 'conf-vendor');
  const res = await t.call('ingestAdapterMessage', 'POST', `${api(t.env.testTenant)}/adapters/${encodeURIComponent(adapter.id)}/ingest`, {
    body: { device_id: deviceId, message_id: next(t, 'conf-msg'), ...fields },
  });
  t.expect(res.status >= 400 && res.status < 500, `message rejected with a 4xx status (got ${res.status})`);
  t.expect(res.json?.error?.code === 'VENDOR_MESSAGE_UNSUPPORTED', `error.code VENDOR_MESSAGE_UNSUPPORTED (got ${res.json?.error?.code ?? 'none'})`);
  const [entry] = await auditFor(t, (item) => item.entity_id === deviceId && item.event_type === 'VENDOR_MESSAGE_REJECTED');
  t.expect(entry?.payload?.kind === expectedKind, `audit records the rejection as "${expectedKind}" (got ${entry?.payload?.kind ?? 'no audit entry'})`);
}

const negative = (id, run) => {
  const item = NEG.get(id);
  if (!item) throw new Error(`${id} is missing from cases/negative-smoke.json`);
  return { id, title: item.input, requirement: `cases/negative-smoke.json: expected ${item.expected}`, run };
};

export function northboundCases() {
  return [
    {
      id: 'OUSIF-API-001', title: 'health endpoint answers', requirement: 'openapi.yaml: health',
      async run(t) {
        const res = await t.call('health', 'GET', '/healthz');
        t.expect(res.status === 200, `HTTP 200 (got ${res.status})`);
        t.expect(res.json !== null && typeof res.json === 'object' && !Array.isArray(res.json), 'JSON object body');
      },
    },
    {
      id: 'OUSIF-API-002', title: 'system information uses the data envelope', requirement: 'openapi.yaml: getSystem',
      async run(t) {
        const res = await t.call('getSystem', 'GET', `${api(t.env.testTenant)}/system`);
        t.expect(res.status === 200, `HTTP 200 (got ${res.status})`);
        t.expect(res.json?.data !== null && typeof res.json?.data === 'object', 'data is an object');
        t.expect(typeof res.json?.request_id === 'string' && res.json.request_id.length > 0, 'request_id is present');
      },
    },
    {
      id: 'OUSIF-API-003', title: 'unknown API path returns an error envelope', requirement: 'openapi.yaml: components.schemas.Error',
      async run(t) {
        const res = await t.call(null, 'GET', `${api(t.env.testTenant)}/conformance-unknown-resource`);
        t.expect(res.status === 404, `HTTP 404 (got ${res.status})`);
        t.expect(typeof res.json?.error?.code === 'string' && res.json.error.code.length > 0, 'error.code is present');
      },
    },
    {
      id: 'OUSIF-API-004', title: 'adapter catalogue lists adapters and their actions', requirement: 'openapi.yaml: listAdapters',
      async run(t) {
        const res = await t.call('listAdapters', 'GET', `${api(t.env.testTenant)}/adapters`);
        const list = Array.isArray(res.json?.data) ? res.json.data : [];
        t.expect(res.status === 200, `HTTP 200 (got ${res.status})`);
        t.expect(list.length > 0, `at least one adapter is listed (got ${list.length})`);
        t.expect(list.every((item) => typeof item.id === 'string' && Array.isArray(item.actions)), 'every adapter has an id and an action list');
        if (res.status === 200 && list.length) t.env.cache.adapters = list;
      },
    },
    {
      id: 'OUSIF-API-005', title: 'a simulated device can be registered', requirement: 'openapi.yaml: registerDevice',
      async run(t) {
        const adapter = await queryAdapter(t);
        const deviceId = next(t, 'conf-device');
        const res = await t.call('registerDevice', 'POST', `${api(t.env.testTenant)}/devices`, {
          body: { device_id: deviceId, name: `Conformance ${deviceId}`, profile_id: 'conformance-probe', adapter_id: adapter.id, simulation: true },
        });
        t.expect(res.status === 201, `HTTP 201 (got ${res.status})`);
        t.expect(res.json?.data?.device_id === deviceId, 'the registered device_id is returned');
      },
    },
    negative('OUSIF-NEG-001', (t) => t.notApplicable(SOUTHBOUND)),
    negative('OUSIF-NEG-002', (t) => t.notApplicable(SOUTHBOUND)),
    negative('OUSIF-NEG-003', async (t) => {
      const res = await t.call('getSystem', 'GET', '/connector/v1/Invalid_Tenant/system');
      t.expectError(res, 400, 'INVALID_TENANT');
    }),
    negative('OUSIF-NEG-004', async (t) => {
      const res = await t.call('reportTelemetry', 'POST', `${api(t.env.testTenant)}/telemetry`, {
        body: { device_id: next(t, 'conf-unregistered'), message_id: next(t, 'conf-msg'), payload: {} },
      });
      t.expectError(res, 404, 'DEVICE_NOT_FOUND');
    }),
    negative('OUSIF-NEG-005', async (t) => {
      if (t.env.liveDevices) t.notApplicable('--live-devices says that this deployment accepts physical test devices.');
      const adapter = await queryAdapter(t);
      const res = await t.call('registerDevice', 'POST', `${api(t.env.testTenant)}/devices`, {
        body: { device_id: next(t, 'conf-live'), name: 'Conformance live probe', profile_id: 'conformance-probe', adapter_id: adapter.id, simulation: false },
      });
      t.expectError(res, 403, 'LIVE_DEVICE_DISABLED');
    }),
    negative('OUSIF-NEG-006', async (t) => {
      const adapter = await queryAdapter(t);
      const res = await t.call('registerDevice', 'POST', `${api(t.env.testTenant)}/devices`, {
        body: { device_id: next(t, 'conf-device'), name: 'Conformance data level probe', profile_id: 'conformance-probe', adapter_id: adapter.id, simulation: true, data_level: 'D1' },
      });
      t.expectError(res, 400, 'INVALID_DATA_LEVEL');
    }),
    negative('OUSIF-NEG-007', async (t) => {
      // Needs a fixture: an OPERATION_READY simulated device that the implementation provides in the fixture tenant.
      const tenant = t.env.fixtureTenant;
      const listed = await t.call('listDevices', 'GET', `${api(tenant)}/devices`);
      const ready = (Array.isArray(listed.json?.data) ? listed.json.data : []).filter((item) => item.gate_state === 'OPERATION_READY' && item.simulation === true);
      if (!ready.length) t.notRun(`fixture tenant "${tenant}" has no OPERATION_READY simulated device`);
      const known = await adapters(t);
      const owner = `conformance-${t.env.runId}`;
      for (const device of ready) {
        const action = LEASE_GUARDED.find((name) => known.find((item) => item.id === device.adapter_id)?.actions?.includes(name));
        if (!action) continue;
        const lease = await t.call('acquireLease', 'POST', `${api(tenant)}/leases`, { body: { device_id: device.device_id, owner, ttl_seconds: 5 } });
        if (lease.status !== 200) continue; // held by another controller; try the next device
        const released = await t.call('releaseLease', 'DELETE', `${api(tenant)}/leases/${encodeURIComponent(lease.json.data.lease_id)}`, { body: { owner } });
        if (released.status !== 200) throw new Error(`setup: releasing the probe lease failed (HTTP ${released.status})`);
        const res = await t.call('dispatchTask', 'POST', `${api(tenant)}/tasks`, {
          body: { device_id: device.device_id, action, transaction_id: next(t, 'conf-tx'), issuer: t.env.issuer },
        });
        t.expectError(res, 409, 'VALID_LEASE_REQUIRED');
        return;
      }
      t.notRun('no free OPERATION_READY simulated device supports a lease-guarded control action');
    }),
    negative('OUSIF-NEG-008', async (t) => {
      const deviceId = await registerDevice(t, (await queryAdapter(t)).id);
      const leases = `${api(t.env.testTenant)}/leases`;
      const owner = `conformance-a-${t.env.runId}`;
      const first = await t.call('acquireLease', 'POST', leases, { body: { device_id: deviceId, owner, ttl_seconds: 30 } });
      if (first.status !== 200) throw new Error(`setup: acquiring the first lease failed (HTTP ${first.status})`);
      t.env.cleanups.push(() => t.env.request('DELETE', `${leases}/${encodeURIComponent(first.json.data.lease_id)}`, { body: { owner } }));
      const second = await t.call('acquireLease', 'POST', leases, { body: { device_id: deviceId, owner: `conformance-b-${t.env.runId}`, ttl_seconds: 30 } });
      t.expectError(second, 409, 'LEASE_HELD_BY_OTHER');
    }),
    negative('OUSIF-NEG-009', async (t) => {
      const deviceId = await registerDevice(t, (await queryAdapter(t)).id);
      const body = { device_id: deviceId, action: 'status.query', transaction_id: next(t, 'conf-tx'), issuer: t.env.issuer, payload: { probe: 1 } };
      const first = await t.call('dispatchTask', 'POST', `${api(t.env.testTenant)}/tasks`, { body });
      if (first.status !== 200) throw new Error(`setup: first dispatch failed (HTTP ${first.status} ${first.json?.error?.code ?? ''})`);
      const retry = await t.call('dispatchTask', 'POST', `${api(t.env.testTenant)}/tasks`, { body: { ...body, payload: { probe: 2 } } });
      t.expectError(retry, 409, 'CONFLICTING_RETRY');
    }),
    negative('OUSIF-NEG-010', async (t) => {
      const deviceId = await registerDevice(t, (await queryAdapter(t)).id);
      const { res } = await dispatchQuery(t, deviceId, { expires_at: new Date(Date.now() - 60_000).toISOString() });
      t.expectError(res, 410, 'COMMAND_EXPIRED');
    }),
    negative('OUSIF-NEG-011', async (t) => {
      const known = await adapters(t);
      const universe = [...new Set(known.flatMap((item) => (Array.isArray(item.actions) ? item.actions : [])))].filter((name) => name !== 'safety.stop');
      const narrow = known.find((item) => Array.isArray(item.actions) && universe.some((name) => !item.actions.includes(name)));
      if (!narrow) t.notRun('every adapter supports every action, so no unsupported action can be chosen');
      const action = universe.find((name) => !narrow.actions.includes(name));
      const deviceId = await registerDevice(t, narrow.id);
      const res = await t.call('dispatchTask', 'POST', `${api(t.env.testTenant)}/tasks`, {
        body: { device_id: deviceId, action, transaction_id: next(t, 'conf-tx'), issuer: t.env.issuer },
      });
      t.expectError(res, 400, 'ACTION_NOT_SUPPORTED');
    }),
    negative('OUSIF-NEG-012', async (t) => {
      const { results } = await acceptedQuery(t);
      const first = await t.call('reportTaskResult', 'POST', results, { body: { state: 'SUCCEEDED', result: { conformance: true } } });
      if (![200, 409].includes(first.status)) throw new Error(`setup: reporting SUCCEEDED failed (HTTP ${first.status})`);
      const second = await t.call('reportTaskResult', 'POST', results, { body: { state: 'FAILED', result: { conformance: true } } });
      t.expectError(second, 409, 'TASK_ALREADY_TERMINAL');
    }),
    negative('OUSIF-NEG-013', async (t) => {
      const { results } = await acceptedQuery(t);
      const res = await t.call('reportTaskResult', 'POST', results, { body: { state: 'DONE' } });
      t.expectError(res, 400, 'INVALID_TASK_STATE');
    }),
    negative('OUSIF-NEG-014', async (t) => {
      const dji = await adapterMatching(t, /dji/i, 'a DJI adapter');
      await expectVendorRejection(t, dji, {
        topic: `thing/product/CONF${t.env.runId}/conformance_unregistered`, message: { method: 'conformance_unregistered', data: {} },
      }, 'unsupported');
    }),
    negative('OUSIF-NEG-015', async (t) => {
      const dji = await adapterMatching(t, /dji/i, 'a DJI adapter');
      const deviceId = await registerDevice(t, dji.id);
      const res = await t.call('ingestAdapterMessage', 'POST', `${api(t.env.testTenant)}/adapters/${encodeURIComponent(dji.id)}/ingest`, {
        body: {
          device_id: deviceId, message_id: next(t, 'conf-msg'), topic: `thing/product/CONF${t.env.runId}/services_reply`,
          message: { method: 'flighttask_prepare', bid: next(t, 'conf-bid'), tid: next(t, 'conf-tid'), data: { result: 0 } },
        },
      });
      const parsed = res.json?.data?.parsed ?? {};
      t.expect(res.status === 200, `the reply is recorded (HTTP 200, got ${res.status})`);
      t.expect(parsed.accepted === true, 'result=0 is recorded as vendor acceptance');
      t.expect(!TERMINAL.includes(parsed.state) && !TERMINAL.includes(res.json?.data?.state), 'no terminal state is derived from result=0');
      const tasks = await t.call('listTasks', 'GET', `${api(t.env.testTenant)}/tasks`);
      const finished = (Array.isArray(tasks.json?.data) ? tasks.json.data : []).filter((task) => task.device_id === deviceId && TERMINAL.includes(task.state));
      t.expect(finished.length === 0, `no task for the device reached a terminal state (found ${finished.length})`);
    }),
    negative('OUSIF-NEG-016', async (t) => {
      const delivery = await adapterMatching(t, /delivery|meituan/i, 'a delivery-workflow adapter');
      await expectVendorRejection(t, delivery, { message: { segment_id: next(t, 'seg'), state: 'IN_TRANSIT' } }, 'invalid');
    }),
    negative('OUSIF-NEG-017', async (t) => {
      const delivery = await adapterMatching(t, /delivery|meituan/i, 'a delivery-workflow adapter');
      await expectVendorRejection(t, delivery, { message: { order_ref: next(t, 'order'), state: 'IN_TRANSIT' } }, 'invalid');
    }),
    negative('OUSIF-NEG-018', async (t) => {
      const robot = await adapterMatching(t, /aimrt|x2/i, 'an AgiBot X2 (AimDK / ROS 2) adapter');
      await expectVendorRejection(t, robot, {
        message: { topic: '/aimdk/conformance_unregistered', interface: 'ros2.conformance.unregistered', data: { joint_effort: [0.1] } },
      }, 'invalid');
    }),
    negative('OUSIF-NEG-019', async (t) => {
      const robots = (await adapters(t)).filter((item) => /agibot|robot/i.test(`${item.id} ${item.vendor ?? ''}`));
      if (!robots.length) t.notRun('the implementation does not provide a robot adapter');
      for (const robot of robots) {
        const deviceId = await registerDevice(t, robot.id);
        const { res } = await dispatchQuery(t, deviceId);
        if (!t.expect(res.status === 200, `${robot.id}: status.query is accepted (HTTP ${res.status})`)) continue;
        const preview = res.json?.data?.result?.acceptance?.vendor_message;
        t.expect(preview !== null && typeof preview === 'object', `${robot.id}: the dispatch exposes its vendor message preview`);
        t.expect(preview?.vendor_method == null, `${robot.id}: no vendor method is invented (vendor_method=${JSON.stringify(preview?.vendor_method ?? null)})`);
        t.expect(preview?.live_valid !== true, `${robot.id}: the preview is not marked valid for live devices`);
      }
    }),
    negative('OUSIF-NEG-020', async (t) => {
      const { transactionId, results } = await acceptedQuery(t);
      const unknown = await t.call('reportTaskResult', 'POST', results, { body: { state: 'UNKNOWN' } });
      if (unknown.status !== 200) t.notRun(`the task could not be put into UNKNOWN (HTTP ${unknown.status} ${unknown.json?.error?.code ?? ''}); it may have finished first`);
      await sleep(t.env.observeMs);
      const tasks = await t.call('listTasks', 'GET', `${api(t.env.testTenant)}/tasks`);
      const same = (Array.isArray(tasks.json?.data) ? tasks.json.data : []).filter((task) => task.transaction_id === transactionId);
      t.expect(same.length === 1, `one task exists for the transaction after ${t.env.observeMs} ms (found ${same.length})`);
      const accepted = await auditFor(t, (item) => item.transaction_id === transactionId && item.event_type === 'COMMAND_ACCEPTED');
      t.expect(accepted.length <= 1, `the command was not dispatched again (accepted ${accepted.length} times)`);
    }),
    negative('OUSIF-NEG-021', async (t) => {
      const device = await registerPhysical(t);
      const tasks = `${api(t.env.testTenant)}/tasks`;
      const sent = [];
      for (const action of ['safety.stop', 'status.query']) {
        const transactionId = next(t, 'conf-tx');
        sent.push(transactionId);
        const res = await t.call('dispatchTask', 'POST', tasks, { body: { device_id: device.device_id, action, transaction_id: transactionId, issuer: t.env.issuer } });
        t.expectError(res, 409, 'LIVE_CONTROL_UNAVAILABLE');
      }
      const listed = await t.call('listTasks', 'GET', tasks);
      const found = (Array.isArray(listed.json?.data) ? listed.json.data : []).filter((item) => sent.includes(item.transaction_id));
      t.expect(found.length === 0, `no task exists for the refused commands (found ${found.length})`);
    }),
    negative('OUSIF-NEG-022', async (t) => {
      const device = await registerPhysical(t);
      const res = await t.call('acquireLease', 'POST', `${api(t.env.testTenant)}/leases`, { body: { device_id: device.device_id, owner: t.env.issuer, ttl_seconds: 5 } });
      t.expectError(res, 409, 'LIVE_CONTROL_UNAVAILABLE');
    }),
    negative('OUSIF-NEG-023', async (t) => {
      const device = await registerPhysical(t);
      const res = await t.call('registerDevice', 'POST', `${api(t.env.testTenant)}/devices`, { body: { ...device, simulation: true } });
      t.expectError(res, 409, 'DEVICE_MODE_CONFLICT');
    }),
  ];
}
