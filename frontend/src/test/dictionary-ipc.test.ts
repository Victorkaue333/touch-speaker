import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { asDictionaryAddInput, asDictionaryIdInput, MAX_TERM_INPUT } from '../main/dictionary/ipc';
import { isEmptyPayload } from '../main/main-window-ipc';

// TEST-044 — spec docs/spec/features/dicionario-pessoal.md §10, FR-VOCAB-30; criterion 27. The sender check is the
// one of every main window channel (isMainWindowSender, TEST-009).

const ID = '0f8b1a2c-3d4e-4f60-8a1b-2c3d4e5f6a7b';

describe('dictionary:* payloads (TEST-044)', () => {
  it('dictionary:list takes no argument', () => {
    assert.ok(isEmptyPayload([]));
    assert.ok(!isEmptyPayload([{}]));
  });

  it('dictionary:add: exactly { heard, written }, two strings of up to 200 units', () => {
    assert.deepEqual(asDictionaryAddInput([{ heard: 'vê esse code', written: 'VS Code' }]), { heard: 'vê esse code', written: 'VS Code' });
    // the field rules (FR-VOCAB-06) answer `invalid` in the service, not here
    assert.deepEqual(asDictionaryAddInput([{ heard: '', written: '?!' }]), { heard: '', written: '?!' });
    const long = 'x'.repeat(MAX_TERM_INPUT);
    assert.ok(asDictionaryAddInput([{ heard: long, written: long }]));
  });

  it('dictionary:add: an extra key, a missing key, a wrong type, 201 units or extra arguments → rejected', () => {
    for (const args of [
      [{ heard: 'a', written: 'b', extra: 1 }],
      [{ heard: 'a' }],
      [{ heard: 1, written: 'b' }],
      [{ heard: 'a', written: null }],
      [{ heard: 'x'.repeat(MAX_TERM_INPUT + 1), written: 'b' }],
      [{ heard: 'a', written: 'b' }, {}],
      [['a', 'b']],
      [],
      [Object.assign(Object.create({ polluted: true }) as object, { heard: 'a', written: 'b' })],
    ]) {
      assert.equal(asDictionaryAddInput(args), null, JSON.stringify(args));
    }
  });

  it('dictionary:delete: exactly { id }, a UUID v4', () => {
    assert.equal(asDictionaryIdInput([{ id: ID }]), ID);
    for (const args of [[{ id: 'nope' }], [{ id: ID, more: 1 }], [{ id: ID.toUpperCase() }], [ID], []]) {
      assert.equal(asDictionaryIdInput(args), null, JSON.stringify(args));
    }
  });
});
