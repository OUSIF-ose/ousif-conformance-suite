import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// ousif-connector-core keeps the core under packages/core; the older single-package layout is still accepted.
const topicMigration = ['ousif-connector-core/packages/core/src/topic-migration.js', 'ousif-connector-core/src/topic-migration.js']
  .map((file) => path.join(root, file))
  .find((file) => fs.existsSync(file));
if (!topicMigration) throw new Error('ousif-connector-core must be checked out beside this repository');
const { mapLegacyTopicToBlueprint } = await import(pathToFileURL(topicMigration).href);
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const mapping = read('ousif-protocol-spec/mappings/cr012-topic-migration.json');
const fixtures = read('ousif-protocol-spec/examples/cr012/messages.json');
const suite = read('ousif-protocol-spec/examples/cr012/cases.json');
const messageById = new Map(fixtures.messages.map((item) => [item.id, item]));

const hydrate = (testCase) => {
  const fixture = structuredClone(messageById.get(testCase.message));
  const input = {
    topic: testCase.topic || fixture.topic,
    device: fixture.device,
    envelope: fixture.envelope,
    mapping,
    now: Date.parse(testCase.now || suite.now),
    publish: testCase.publish === true,
  };
  Object.assign(input.device, testCase.device_patch || {});
  Object.assign(input.envelope, testCase.envelope_patch || {});
  Object.assign(input.envelope.source, testCase.source_patch || {});
  Object.assign(input.envelope.target, testCase.target_patch || {});
  for (const field of testCase.remove_envelope_fields || []) delete input.envelope[field];
  return { input, fixture };
};

for (const testCase of suite.cases) {
  test(`${testCase.id} ${testCase.purpose || testCase.expected_error}`, () => {
    const { input, fixture } = hydrate(testCase);
    if (testCase.expected_error) {
      assert.throws(() => mapLegacyTopicToBlueprint(input), (error) => error.code === testCase.expected_error);
      return;
    }
    const before = structuredClone(input.envelope);
    const result = mapLegacyTopicToBlueprint(input);
    assert.equal(result.target_topic, fixture.expected.target_topic);
    assert.equal(result.message_type, fixture.expected.message_type);
    assert.equal(result.route_mode, fixture.expected.route_mode);
    assert.equal(result.publication_allowed, false);
    assert.deepEqual(result.envelope, before);
    assert.equal(result.envelope.transaction_id, fixture.envelope.transaction_id);
    assert.equal(result.envelope.message_id, fixture.envelope.message_id);
    assert.equal(result.envelope.occurred_at, fixture.envelope.occurred_at);
    assert.equal(result.mapping_version, mapping.mapping_version);
  });
}

test('CR-012 normative examples cover every accepted and rejected channel', () => {
  const positiveChannels = new Set(suite.cases.filter((item) => item.id.startsWith('P')).map((item) => messageById.get(item.message).topic.split('/')[4]));
  const acceptedChannels = Object.entries(mapping.channel_map).filter(([, rule]) => rule.resolution === 'ACCEPT').map(([name]) => name);
  assert.deepEqual([...positiveChannels].sort(), acceptedChannels.sort());
  for (const [channel, rule] of Object.entries(mapping.channel_map)) {
    if (rule.resolution === 'REJECT') assert.ok(suite.cases.some((item) => item.topic?.split('/')[4] === channel && item.expected_error === rule.error));
  }
});

test('CR-012 reference mapping is deterministic and leaves the source fixture unchanged', () => {
  const { input } = hydrate(suite.cases[0]);
  const original = structuredClone(input);
  const first = mapLegacyTopicToBlueprint(input);
  const second = mapLegacyTopicToBlueprint(input);
  assert.deepEqual(first, second);
  assert.deepEqual(input, original);
  assert.notEqual(mapLegacyTopicToBlueprint({ ...input, mapping: { ...mapping, mapping_version: '0.1.0-draft.1' } }).mapping_digest, first.mapping_digest);
});
