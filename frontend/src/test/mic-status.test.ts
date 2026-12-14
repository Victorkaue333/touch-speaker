import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  asMicDevicesResult,
  asMicrophoneSetInput,
  DEVICES_TIMEOUT_MS,
  DeviceLister,
  MAX_DEVICES,
  microphoneStatus,
} from '../main/mic-status';
import type { MicrophoneState } from '../main/permissions';
import { Channel } from '../shared/ipc';

// TEST-051 — spec docs/spec/features/microfone-e-atalho.md §14 (FR-UI-80…85; D13; RISK-079, 081, 085).

const USB = { id: 'usb-1', label: 'Fone USB' };
const BUILT_IN = { id: 'mic-0', label: 'Microfone interno' };

describe('microphoneStatus — the precedence of FR-UI-83', () => {
  it('Sem permissão › Nenhum microfone › Escolhido não encontrado › Pronto, in every combination', () => {
    const permissions: MicrophoneState[] = ['granted', 'not-determined', 'unknown', 'denied', 'restricted'];
    for (const permission of permissions) {
      for (const devices of [null, [], [BUILT_IN], [BUILT_IN, USB]]) {
        for (const chosen of [null, 'usb-1']) {
          for (const deniedByTest of [false, true]) {
            const got = microphoneStatus(permission, devices, chosen, deniedByTest);
            let want: string;
            if (deniedByTest || permission === 'denied' || permission === 'restricted') want = 'no_permission';
            else if (devices === null) want = 'ready';
            else if (devices.length === 0) want = 'no_device';
            else if (chosen !== null && !devices.some((d) => d.id === chosen)) want = 'chosen_missing';
            else want = 'ready';
            assert.equal(got, want, JSON.stringify({ permission, devices, chosen, deniedByTest }));
          }
        }
      }
    }
  });
});

describe('asMicDevicesResult (§10)', () => {
  it('keeps id and label, drops Chromium virtual entries', () => {
    const payload = { requestId: 'r1', devices: [{ id: 'default', label: 'Padrão' }, { id: 'communications', label: 'Comunicações' }, USB] };
    assert.deepEqual(asMicDevicesResult(payload), { requestId: 'r1', devices: [USB] });
  });

  it('refuses more than 32 items, ids over 512, labels over 256, empty ids and wrong shapes', () => {
    const many = Array.from({ length: MAX_DEVICES + 1 }, (_, i) => ({ id: `m${i}`, label: '' }));
    for (const bad of [
      { requestId: 'r', devices: many },
      { requestId: 'r', devices: [{ id: 'x'.repeat(513), label: '' }] },
      { requestId: 'r', devices: [{ id: 'a', label: 'x'.repeat(257) }] },
      { requestId: 'r', devices: [{ id: '', label: '' }] },
      { requestId: 'r', devices: [{ id: 1, label: '' }] },
      { requestId: 'r', devices: 'none' },
      { devices: [] },
      null,
    ]) {
      assert.equal(asMicDevicesResult(bad), null, JSON.stringify(bad)?.slice(0, 60));
    }
    assert.ok(asMicDevicesResult({ requestId: 'r', devices: many.slice(0, MAX_DEVICES) }));
  });
});

describe('asMicrophoneSetInput (§10)', () => {
  it('{ deviceId: null | string 1–512 } and nothing else', () => {
    assert.deepEqual(asMicrophoneSetInput([{ deviceId: null }]), { deviceId: null });
    assert.deepEqual(asMicrophoneSetInput([{ deviceId: 'usb-1' }]), { deviceId: 'usb-1' });
    for (const bad of [[], [{}], [{ deviceId: '' }], [{ deviceId: 'x'.repeat(513) }], [{ deviceId: 1 }], [{ deviceId: null, x: 1 }], [{ deviceId: null }, 1]]) {
      assert.equal(asMicrophoneSetInput(bad), null, JSON.stringify(bad));
    }
  });
});

describe('DeviceLister — asks the pill, 2 s at most', () => {
  function harness() {
    const sent: [string, unknown][] = [];
    const timers: { fn: () => void; cancelled: boolean; ms: number }[] = [];
    let n = 0;
    const lister = new DeviceLister({
      toPill: (c, p) => sent.push([c, p]),
      schedule: (fn, ms) => {
        const t = { fn, cancelled: false, ms };
        timers.push(t);
        return () => {
          t.cancelled = true;
        };
      },
      newId: () => `r${++n}`,
    });
    return { lister, sent, timers };
  }

  it('the answer of the pill resolves the request; an unknown id is refused', async () => {
    const h = harness();
    const pending = h.lister.list();
    assert.deepEqual(h.sent, [[Channel.MicDevicesRequest, { requestId: 'r1' }]]);
    assert.equal(h.lister.onResult({ requestId: 'other', devices: [] }), false);
    assert.equal(h.lister.onResult({ requestId: 'r1', devices: [USB] }), true);
    assert.deepEqual(await pending, [USB]);
    assert.equal(h.timers[0]?.cancelled, true);
    assert.equal(h.lister.onResult({ requestId: 'r1', devices: [USB] }), false);
  });

  it('no answer in 2 s: null (the card goes by the permission only)', async () => {
    const h = harness();
    const pending = h.lister.list();
    assert.equal(h.timers[0]?.ms, DEVICES_TIMEOUT_MS);
    h.timers[0]?.fn();
    assert.equal(await pending, null);
  });
});
