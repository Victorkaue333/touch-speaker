import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { asPermissionsOpenInput, asPermissionsRetryInput } from '../main/main-window-ipc';
import { automaticDialogs, createPermissions, type PermissionsSystem } from '../main/permissions';

// TEST-058 — spec docs/spec/features/primeira-execucao.md §14 (FR-UI-112, 113) and distribuicao-windows-macos §10.

describe('permissions:* (distribuicao-windows-macos §10)', () => {
  it('permissions:open takes only accessibility or microphone', () => {
    assert.deepEqual(asPermissionsOpenInput([{ target: 'accessibility' }]), { target: 'accessibility' });
    assert.deepEqual(asPermissionsOpenInput([{ target: 'microphone' }]), { target: 'microphone' });
    for (const bad of [[], [{ target: 'x-apple.systempreferences:foo' }], [{ target: 'microphone', url: 'x' }], [{}], ['microphone']]) {
      assert.equal(asPermissionsOpenInput(bad), null, JSON.stringify(bad));
    }
  });

  it('permissions:retry takes only retry, relaunch or request-microphone', () => {
    for (const action of ['retry', 'relaunch', 'request-microphone'] as const) assert.deepEqual(asPermissionsRetryInput([{ action }]), { action });
    for (const bad of [[], [{ action: 'quit' }], [{ action: 'retry', args: ['--x'] }], [{ action: 'retry' }, 1]]) {
      assert.equal(asPermissionsRetryInput(bad), null, JSON.stringify(bad));
    }
  });
});

describe('the system dialogs around the hook (FR-MAC-02, FR-MAC-04; primeira-execucao FR-UI-113)', () => {
  /** A fake system that counts the dialogs it was asked to show. */
  function fakeSystem(trusted: boolean, mic: string) {
    const calls = { accessibility: 0, microphone: 0 };
    const system: PermissionsSystem = {
      isTrustedAccessibilityClient: (prompt) => {
        if (prompt) calls.accessibility += 1;
        return trusted;
      },
      getMediaAccessStatus: () => mic,
      askForMediaAccess: async () => {
        calls.microphone += 1;
        return true;
      },
      openExternal: async () => {},
    };
    return { calls, port: createPermissions('darwin', system) };
  }

  /** What startHook does with the answer of automaticDialogs. */
  function raise(port: ReturnType<typeof createPermissions>, trigger: 'startup' | 'retry' | 'activate', deferred: boolean): void {
    const hook = port.accessibility() === 'granted' ? 'ok' : 'needs_accessibility';
    const dialogs = automaticDialogs({ platform: 'darwin', trigger, hook, microphone: port.microphone(), deferred });
    if (dialogs.accessibility) port.promptAccessibility();
    if (dialogs.microphone) void port.requestMicrophone();
  }

  it('without the guide, as before: Accessibility once at startup, then Microphone after the hook', () => {
    const missing = fakeSystem(false, 'not-determined');
    raise(missing.port, 'startup', false);
    raise(missing.port, 'activate', false);
    assert.deepEqual(missing.calls, { accessibility: 1, microphone: 0 });
    const trusted = fakeSystem(true, 'not-determined');
    raise(trusted.port, 'retry', false);
    assert.deepEqual(trusted.calls, { accessibility: 0, microphone: 1 });
  });

  it('with the first-run guide open, no dialog at all, whatever the trigger', () => {
    for (const trusted of [false, true]) {
      const sys = fakeSystem(trusted, 'not-determined');
      for (const trigger of ['startup', 'retry', 'activate'] as const) raise(sys.port, trigger, true);
      assert.deepEqual(sys.calls, { accessibility: 0, microphone: 0 });
    }
  });

  it('never on Windows, and no microphone dialog once decided', () => {
    assert.deepEqual(automaticDialogs({ platform: 'win32', trigger: 'startup', hook: 'needs_accessibility', microphone: 'not-determined', deferred: false }), {
      accessibility: false,
      microphone: false,
    });
    assert.equal(automaticDialogs({ platform: 'darwin', trigger: 'retry', hook: 'ok', microphone: 'granted', deferred: false }).microphone, false);
  });
});
