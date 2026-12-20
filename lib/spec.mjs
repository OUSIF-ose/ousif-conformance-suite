// Loads the pinned OUSIF specification and checks HTTP exchanges against it.
// The suite never reads an implementation's source code; the specification is its only reference.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import YAML from 'yaml';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const require = createRequire(import.meta.url);
const DOC_ID = 'urn:ousif:openapi';
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

export function locateSpec(dir = process.env.OUSIF_SPEC_DIR) {
  if (dir) return path.resolve(dir);
  return path.dirname(require.resolve('@ousif/protocol-spec/package.json'));
}

const pointer = (doc, ref) => ref.replace(/^#\//, '').split('/')
  .map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~'))
  .reduce((node, key) => (node == null ? undefined : node[key]), doc);

// OpenAPI component references become references into one registered schema document.
const rewrite = (value) => {
  if (Array.isArray(value)) return value.map(rewrite);
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = key === '$ref' && typeof item === 'string' && item.startsWith('#/components/schemas/')
      ? `${DOC_ID}#/$defs/${item.slice('#/components/schemas/'.length)}`
      : rewrite(item);
  }
  return out;
};

export function loadSpec(dir) {
  const root = locateSpec(dir);
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const doc = YAML.parse(fs.readFileSync(path.join(root, 'openapi.yaml'), 'utf8'), { uniqueKeys: true });
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  ajv.addSchema({ $id: DOC_ID, $defs: rewrite(doc.components?.schemas ?? {}) });
  const operations = new Map();
  for (const [route, item] of Object.entries(doc.paths ?? {})) {
    for (const method of METHODS) {
      const op = item[method];
      if (op?.operationId) operations.set(op.operationId, { method: method.toUpperCase(), route, op });
    }
  }
  const errorValidator = ajv.compile({ $ref: `${DOC_ID}#/$defs/Error` });
  const cache = new Map();
  const validatorFor = (operationId, status) => {
    const key = `${operationId} ${status}`;
    if (cache.has(key)) return cache.get(key);
    const { op } = operations.get(operationId);
    let response = op.responses?.[String(status)] ?? op.responses?.default;
    if (response?.$ref) response = pointer(doc, response.$ref);
    const schema = response?.content?.['application/json']?.schema;
    const validator = response ? ajv.compile(schema ? rewrite(schema) : {}) : null;
    cache.set(key, validator);
    return validator;
  };

  return {
    root,
    name: pkg.name,
    version: pkg.version,
    openapiVersion: doc.info?.version,
    hasOperation: (operationId) => operations.has(operationId),
    // Every operation of the specification, in document order.
    operations: () => [...operations.entries()].map(([operationId, value]) => ({ operationId, ...value })),
    operation: (operationId) => operations.get(operationId),
    // Returns findings for one exchange. severity "fail" breaks the case; "gap" is reported as a specification gap.
    check(operationId, res) {
      const findings = [];
      if (operationId && !operations.has(operationId)) {
        findings.push({ severity: 'fail', type: 'UNKNOWN_OPERATION', message: `operationId ${operationId} is not in the specification` });
        return findings;
      }
      const declared = operationId ? validatorFor(operationId, res.status) : null;
      if (declared) {
        if (!declared(res.json)) findings.push({ severity: 'fail', type: 'RESPONSE_SCHEMA', message: `${res.status} body does not match the declared schema`, errors: declared.errors });
        return findings;
      }
      if (res.status >= 400) {
        if (!errorValidator(res.json) || typeof res.json?.error?.code !== 'string') {
          findings.push({ severity: 'fail', type: 'ERROR_ENVELOPE', message: `${res.status} body is not an OUSIF error envelope`, errors: errorValidator.errors });
        } else if (operationId) {
          findings.push({ severity: 'gap', type: 'SPEC_GAP', message: `HTTP ${res.status} (${res.json.error.code}) is not declared for ${operationId}` });
        }
        return findings;
      }
      findings.push({ severity: 'fail', type: 'UNDECLARED_STATUS', message: `HTTP ${res.status} is not declared for ${operationId}` });
      return findings;
    },
  };
}
