import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { asHotkeySetInput, asSettingsInput } from '../main/main-window-ipc';
import { hotkeyListText, mainWindowStrings, stringsFor } from '../main/strings';
import { Channel, EDITABLE_SETTINGS_KEYS } from '../shared/ipc';

// TEST-053 — spec docs/spec/features/microfone-e-atalho.md §14 (FR-UI-89, 91, 93, 97, 98; §10). Kept apart from
// main-window-ipc.test.ts (TEST-009), which it extends.

const src = (...parts: string[]) => readFileSync(path.join(__dirname, '..', '..', 'src', ...parts), 'utf8');

describe('hotkey:set (§10, FR-UI-93)', () => {
  it('{ hotkey, via } with via capture or select, and nothing else; the name is checked after', () => {
    assert.deepEqual(asHotkeySetInput([{ hotkey: 'RightShift', via: 'capture' }]), { hotkey: 'RightShift', via: 'capture' });
    assert.deepEqual(asHotkeySetInput([{ hotkey: 'LeftCtrl', via: 'select' }]), { hotkey: 'LeftCtrl', via: 'select' });
    for (const bad of [
      [],
      [{ hotkey: 'RightShift' }],
      [{ hotkey: 'RightShift', via: 'other' }],
      [{ hotkey: 3613, via: 'capture' }],
      [{ hotkey: 'x'.repeat(65), via: 'capture' }],
      [{ hotkey: 'RightShift', via: 'capture', extra: 1 }],
      [{ hotkey: 'RightShift', via: 'capture' }, 1],
    ]) {
      assert.equal(asHotkeySetInput(bad), null, JSON.stringify(bad));
    }
  });

  it('settings:save has eight exact keys and refuses the hotkey (FR-UI-97, crit. 25)', () => {
    assert.equal(EDITABLE_SETTINGS_KEYS.length, 8);
    assert.ok(!(EDITABLE_SETTINGS_KEYS as readonly string[]).includes('hotkey'));
    const values = { holdThresholdMs: 500, maxRecordingMs: 300_000, language: 'pt', model: 'whisper-large-v3-turbo', pillPosition: 'bottom-center', sounds: true, voiceCommands: false, liveCaption: false };
    assert.ok(asSettingsInput([values]));
    assert.equal(asSettingsInput([{ ...values, hotkey: 'RightCtrl' }]), null);
  });
});

describe('texts and contract of microfone-e-atalho (§7, §10)', () => {
  it('"Use uma destas" lists the keys of each system; the AltGr warning follows it (FR-UI-89, 91)', () => {
    assert.equal(hotkeyListText('win32'), 'Ctrl direito, Alt direito, Shift direito, Caps Lock, F13–F24');
    assert.equal(hotkeyListText('darwin'), 'Control direito, Option direita, Shift direito, Caps Lock, Command direito, F13–F24');
    const win = mainWindowStrings('win32');
    const mac = mainWindowStrings('darwin');
    assert.ok(win.hotkeyChange.notAllowed.endsWith(hotkeyListText('win32')));
    assert.match(win.hotkeyChange.warnAltGr, /AltGr/);
    assert.doesNotMatch(mac.hotkeyChange.warnAltGr, /AltGr|Windows/);
    assert.equal(win.mic.denied, 'Sem permissão para usar o microfone');
    assert.equal(win.home.heroReady, 'Pronto para ditar');
    assert.equal(win.sidebarVersion, 'Versão {v}');
    assert.equal(stringsFor('win32').trayMicCustom, 'Microfone: escolhido no app');
  });

  it('the window preload exposes the channels of the test, the microphone and the hotkey; the pill the test and the list', () => {
    const windowPreload = src('preload', 'main-window.ts');
    for (const channel of [
      Channel.MicTestStart,
      Channel.MicTestStop,
      Channel.MicTestLevel,
      Channel.MicTestEnd,
      Channel.MicrophoneGet,
      Channel.MicrophoneSet,
      Channel.MicrophoneChanged,
      Channel.MicrophoneOpenSettings,
      Channel.HotkeyCaptureStart,
      Channel.HotkeyCaptureCancel,
      Channel.HotkeyCapture,
      Channel.HotkeySet,
    ]) {
      assert.ok(windowPreload.includes(`'${channel}'`), channel);
    }
    assert.ok(!windowPreload.includes('mic-devices:'));
    const pillPreload = src('preload', 'pill.ts');
    for (const channel of [Channel.MicTestStart, Channel.MicTestStop, Channel.MicTestLevel, Channel.MicTestEnd, Channel.MicDevicesRequest, Channel.MicDevicesResult, Channel.MicDevicesChanged]) {
      assert.ok(pillPreload.includes(`'${channel}'`), channel);
    }
    assert.ok(!pillPreload.includes('hotkey:') && !pillPreload.includes('microphone:'));
  });

  it('the pill tests without recording: no MediaRecorder, no sound and no console in the test (FR-UI-75, RISK-085)', () => {
    const pill = src('renderer', 'pill.ts');
    const test = pill.slice(pill.indexOf('// ---- Microphone test'), pill.indexOf('// ---- View'));
    assert.ok(test.length > 500);
    const code = test.replace(/^\s*\/\/.*$/gm, ''); // the section's own comment names what it must not do
    assert.doesNotMatch(code, /MediaRecorder|sound\.|tone\(|console\./);
    assert.match(test, /track\.stop\(\)/);
    assert.match(test, /context\?\.close\(\)/);
  });

  it('the window shows the version and the meter is hidden from screen readers (FR-UI-98, §6)', () => {
    const html = src('renderer', 'main-window', 'index.html');
    const sidebar = html.slice(html.indexOf('class="sidebar-status"'), html.indexOf('</nav>'));
    assert.ok(sidebar.includes('id="sidebar-version"'));
    assert.match(html, /<div class="meter" aria-hidden="true">/);
    assert.match(html, /id="mic-result" role="status" aria-live="polite"/);
    assert.match(html, /id="capture-text" role="status" aria-live="polite"/);
    const script = src('renderer', 'main-window', 'main-window.ts');
    assert.match(script, /status\.packaged \? version : `\$\{version\} · \$\{s\.sidebarVersionDev\}`/);
  });
});
