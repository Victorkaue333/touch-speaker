import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  DEFAULT_CONFIG,
  defaultConfig,
  loadConfig,
  normalizeConfig,
  withAppearance,
  withHotkey,
  withMicrophone,
  withOnboardingDone,
  withRetention,
} from '../main/config';
import { HOTKEY_CODES, type HotkeyName, hotkeysFor, isHotkeyName } from '../main/keys';
import { validateSettings } from '../main/settings';
import { type Appearance, DEFAULT_APPEARANCE } from '../shared/appearance';

describe('normalizeConfig (FR-DICT-13)', () => {
  it('missing file content falls back to defaults', () => {
    const warnings: string[] = [];
    assert.deepEqual(normalizeConfig(null, (f) => warnings.push(f)), DEFAULT_CONFIG);
    assert.deepEqual(warnings, ['root']);
  });

  it('accepts valid overrides', () => {
    const config = normalizeConfig(
      { hotkey: 'RightAlt', holdThresholdMs: 400, sounds: false, pill: { position: 'top-center' } },
      () => assert.fail('unexpected warning'),
    );
    assert.equal(config.hotkey, 'RightAlt');
    assert.equal(config.holdThresholdMs, 400);
    assert.equal(config.sounds, false);
    assert.equal(config.pill.position, 'top-center');
  });

  it('replaces invalid fields with defaults and reports them', () => {
    const warnings: string[] = [];
    const config = normalizeConfig(
      { hotkey: 'LeftCtrl', maxRecordingMs: 3_600_000, language: 'portuguese', transcription: { model: 'gpt-x' } },
      (f) => warnings.push(f),
    );
    assert.equal(config.hotkey, DEFAULT_CONFIG.hotkey);
    assert.equal(config.maxRecordingMs, DEFAULT_CONFIG.maxRecordingMs);
    assert.equal(config.language, 'pt');
    assert.equal(config.transcription.model, DEFAULT_CONFIG.transcription.model);
    assert.deepEqual(warnings.sort(), ['hotkey', 'language', 'maxRecordingMs', 'transcription']);
  });
});

// TEST-004, extended — spec distribuicao-windows-macos FR-MAC-11, crit. 29 (D5).
describe('hotkey per system (FR-MAC-11)', () => {
  it('the default is Right Ctrl on Windows and Right Command on macOS; nothing else differs', () => {
    assert.equal(defaultConfig('win32').hotkey, 'RightCtrl');
    assert.equal(defaultConfig('darwin').hotkey, 'RightMeta');
    assert.deepEqual({ ...defaultConfig('darwin'), hotkey: 'RightCtrl' }, defaultConfig('win32'));
    assert.deepEqual(DEFAULT_CONFIG, defaultConfig(process.platform));
  });

  it('RightMeta is valid only on macOS; on Windows it falls back to Right Ctrl with config_invalid_field', () => {
    const onMac: string[] = [];
    assert.equal(normalizeConfig({ hotkey: 'RightMeta' }, (f) => onMac.push(f), 'darwin').hotkey, 'RightMeta');
    assert.deepEqual(onMac, []);
    const onWin: string[] = [];
    assert.equal(normalizeConfig({ hotkey: 'RightMeta' }, (f) => onWin.push(f), 'win32').hotkey, 'RightCtrl');
    assert.deepEqual(onWin, ['hotkey']);
  });

  it('a config.json from Windows stays valid on macOS (and the other way round)', () => {
    for (const platform of ['win32', 'darwin'] as const) {
      const config = normalizeConfig({ hotkey: 'RightAlt', holdThresholdMs: 600 }, () => assert.fail('warned'), platform);
      assert.equal(config.hotkey, 'RightAlt');
      assert.equal(config.holdThresholdMs, 600);
    }
    assert.equal(normalizeConfig(null, () => {}, 'darwin').hotkey, 'RightMeta');
  });

  it('the list on screen has Right Command only on macOS', () => {
    assert.ok(hotkeysFor('darwin').includes('RightMeta'));
    assert.ok(!hotkeysFor('win32').includes('RightMeta'));
    assert.deepEqual(hotkeysFor('win32'), (Object.keys(HOTKEY_CODES) as HotkeyName[]).filter((k) => k !== 'RightMeta'));
    assert.equal(HOTKEY_CODES.RightMeta, 3676);
    assert.equal(isHotkeyName('RightMeta', 'win32'), false);
    assert.equal(isHotkeyName('RightMeta', 'darwin'), true);
    assert.equal(isHotkeyName('LeftCtrl', 'darwin'), false);
  });

  it('the screen validation no longer carries the hotkey: hotkey:set checks it with isHotkeyName (microfone-e-atalho FR-UI-97)', () => {
    const input = { holdThresholdMs: 500, maxRecordingMs: 300_000, language: 'pt', model: 'whisper-large-v3-turbo', pillPosition: 'bottom-center', sounds: true, voiceCommands: false, liveCaption: false };
    assert.equal(validateSettings(input, 'darwin').ok, true);
    assert.equal(validateSettings(input, 'win32').ok, true);
  });
});

// TEST-036 (TEST-004 extended) — spec legenda-ao-vivo FR-DICT-57 (D4: off by default).
describe('config.json liveCaption (legenda-ao-vivo)', () => {
  const read = (raw: unknown) => {
    const warnings: string[] = [];
    return { value: normalizeConfig(raw, (f) => warnings.push(f)).liveCaption, warnings };
  };

  it('off by default, and a config.json without the field stays off without a warning', () => {
    assert.equal(DEFAULT_CONFIG.liveCaption, false);
    assert.deepEqual(read({ version: 1, hotkey: 'RightAlt' }), { value: false, warnings: [] });
  });

  it('true and false are kept', () => {
    assert.deepEqual(read({ liveCaption: true }), { value: true, warnings: [] });
    assert.deepEqual(read({ liveCaption: false }), { value: false, warnings: [] });
  });

  it('anything but a boolean falls back to off with config_invalid_field liveCaption', () => {
    for (const value of ['sim', 1, null, {}]) assert.deepEqual(read({ liveCaption: value }), { value: false, warnings: ['liveCaption'] });
  });
});

// TEST-004, extended — spec pontuacao-por-voz FR-DICT-29 (crit. 15, D3).
describe('config.json voiceCommands (pontuacao-por-voz)', () => {
  const read = (raw: unknown) => {
    const warnings: string[] = [];
    return { value: normalizeConfig(raw, (f) => warnings.push(f)).voiceCommands, warnings };
  };

  it('off by default, and a config.json without the field stays off without a warning', () => {
    assert.equal(DEFAULT_CONFIG.voiceCommands, false);
    assert.deepEqual(read({ version: 1, hotkey: 'RightAlt' }), { value: false, warnings: [] });
  });

  it('true and false are kept', () => {
    assert.deepEqual(read({ voiceCommands: true }), { value: true, warnings: [] });
    assert.deepEqual(read({ voiceCommands: false }), { value: false, warnings: [] });
  });

  it('anything but a boolean falls back to off with config_invalid_field voiceCommands', () => {
    for (const value of ['sim', 1, null, {}]) assert.deepEqual(read({ voiceCommands: value }), { value: false, warnings: ['voiceCommands'] });
  });
});

// TEST-004, extended — spec historico §9 and historico-dados-v1 (FR-HIST-30, FR-HIST-31).
describe('config.json history.retentionDays (historico-dados-v1)', () => {
  const read = (raw: unknown) => {
    const warnings: string[] = [];
    return { value: normalizeConfig(raw, (f) => warnings.push(f)).history.retentionDays, warnings };
  };

  it('defaults to 30 days, and version stays 1', () => {
    assert.deepEqual(DEFAULT_CONFIG.history, { retentionDays: 30 });
    assert.equal(DEFAULT_CONFIG.version, 1);
  });

  it('a config.json without the field (format of before) means 30 days, with no warning', () => {
    assert.deepEqual(read({ hotkey: 'RightCtrl' }), { value: 30, warnings: [] });
    assert.deepEqual(read({ history: {} }), { value: 30, warnings: [] });
  });

  it('accepts 0 ("nunca guardar"), 1 to 3650 and null ("para sempre")', () => {
    for (const v of [0, 1, 7, 3650, null]) assert.deepEqual(read({ history: { retentionDays: v } }), { value: v, warnings: [] });
  });

  it('an invalid value falls back to 30 with config_invalid_field "history" (BR-012)', () => {
    for (const history of [{ retentionDays: 5000 }, { retentionDays: -1 }, { retentionDays: 7.5 }, { retentionDays: '30' }, null, 30, []]) {
      assert.deepEqual(read({ history }), { value: 30, warnings: ['history'] }, JSON.stringify(history));
    }
  });

  it('an unknown key inside history is ignored without a warning', () => {
    assert.deepEqual(read({ history: { retentionDays: 7, later: true } }), { value: 7, warnings: [] });
  });

  it('withRetention changes only history.retentionDays: version, unknown fields and other history keys stay', () => {
    const raw = { version: 1, hotkey: 'F13', x: { y: 1 }, history: { retentionDays: 30, later: 'z' } };
    assert.deepEqual(withRetention(raw, null), { version: 1, hotkey: 'F13', x: { y: 1 }, history: { retentionDays: null, later: 'z' } });
    assert.deepEqual(withRetention({ version: 1 }, 7), { version: 1, history: { retentionDays: 7 } });
    assert.deepEqual(withRetention({ history: 'broken' }, 0), { history: { retentionDays: 0 } });
    assert.deepEqual(raw.history, { retentionDays: 30, later: 'z' }, 'the input is not mutated');
  });
});

// TEST-004, extended — TEST-novo-1 of spec aparencia-personalizavel (FR-UI-43, FR-UI-54; crit. 1, 2, 13).
describe('config.json appearance (aparencia-personalizavel §9)', () => {
  const read = (raw: unknown) => {
    const warnings: string[] = [];
    return { value: normalizeConfig(raw, (f) => warnings.push(f)).appearance, warnings };
  };
  const CUSTOM: Appearance = { accent: 'rosa', radius: 'retos', fontScale: 125, density: 'compacta', pillBackground: 'azul', pillMeter: 'branco' };

  it('defaults to the window and pill of before (D2), and version stays 1', () => {
    assert.deepEqual(DEFAULT_CONFIG.appearance, {
      accent: 'teal',
      radius: 'padrao',
      fontScale: 100,
      density: 'confortavel',
      pillBackground: 'grafite',
      pillMeter: 'teal',
    });
    assert.equal(DEFAULT_CONFIG.version, 1);
  });

  it('a config.json without the field means the six defaults, with no warning (crit. 1)', () => {
    assert.deepEqual(read({ hotkey: 'RightCtrl' }), { value: DEFAULT_APPEARANCE, warnings: [] });
    assert.deepEqual(read({ appearance: {} }), { value: DEFAULT_APPEARANCE, warnings: [] });
  });

  it('accepts a full valid object, and a partial one with the default for each missing field', () => {
    assert.deepEqual(read({ appearance: CUSTOM }), { value: CUSTOM, warnings: [] });
    assert.deepEqual(read({ appearance: { accent: 'azul', pillMeter: 'laranja' } }), {
      value: { ...DEFAULT_APPEARANCE, accent: 'azul', pillMeter: 'laranja' },
      warnings: [],
    });
    assert.deepEqual(read({ appearance: { fontScale: 112, later: true } }), { value: { ...DEFAULT_APPEARANCE, fontScale: 112 }, warnings: [] });
  });

  it('a non-object or any invalid field → the six defaults and config_invalid_field "appearance" (crit. 2, BR-012)', () => {
    for (const appearance of [
      'azul',
      null,
      [],
      7,
      { accent: 'NAO_EXISTE' },
      { ...CUSTOM, fontScale: 300 },
      { ...CUSTOM, fontScale: '125' },
      { ...CUSTOM, pillMeter: 'roxo' },
      { ...CUSTOM, radius: null },
    ]) {
      assert.deepEqual(read({ appearance }), { value: DEFAULT_APPEARANCE, warnings: ['appearance'] }, JSON.stringify(appearance));
    }
  });

  it('withAppearance changes only the six fields: version, unknown fields and other appearance keys stay (crit. 13)', () => {
    const raw = { version: 1, hotkey: 'F13', x: { y: 1 }, theme: 'dark', appearance: { accent: 'teal', later: 'z' } };
    assert.deepEqual(withAppearance(raw, CUSTOM), {
      version: 1,
      hotkey: 'F13',
      x: { y: 1 },
      theme: 'dark',
      appearance: { ...CUSTOM, later: 'z' },
    });
    assert.deepEqual(withAppearance({ appearance: 'broken' }, DEFAULT_APPEARANCE), { appearance: DEFAULT_APPEARANCE });
    assert.deepEqual(raw.appearance, { accent: 'teal', later: 'z' }, 'the input is not mutated');
  });
});

// TEST-052 (TEST-004 extended) — spec microfone-e-atalho FR-UI-81, FR-UI-93: one field each, through the queue.
describe('withHotkey and withMicrophone (microfone-e-atalho)', () => {
  it('change only their own field and keep unknown ones and version', () => {
    const raw = { version: 1, hotkey: 'RightCtrl', microphoneDeviceId: null, x: { y: 1 }, pill: { position: 'top-center' } };
    assert.deepEqual(withHotkey(raw, 'RightShift'), { ...raw, hotkey: 'RightShift' });
    assert.deepEqual(withMicrophone(raw, 'usb-1'), { ...raw, microphoneDeviceId: 'usb-1' });
    assert.deepEqual(withMicrophone({ ...raw, microphoneDeviceId: 'usb-1' }, null), raw);
  });

  it('a microphone written by the app reads back as it was; the hotkey too', () => {
    const config = normalizeConfig(withMicrophone(withHotkey({ version: 1 }, 'F13'), 'usb-1'), () => assert.fail('warned'), 'win32');
    assert.equal(config.hotkey, 'F13');
    assert.equal(config.microphoneDeviceId, 'usb-1');
  });
});

// TEST-054 — spec docs/spec/features/primeira-execucao.md §14 (FR-UI-101, 102): the asymmetric default of onboardingDone.
describe('onboardingDone (primeira-execucao FR-UI-101, 102)', () => {
  it('a config.json created by loadConfig says false, on disk and in memory', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-onb-'));
    try {
      const loaded = loadConfig(dir, () => assert.fail('no warning'), 'win32');
      assert.equal(loaded.created, true);
      assert.equal(loaded.config.onboardingDone, false);
      assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8')).onboardingDone, false);
      const again = loadConfig(dir, () => assert.fail('no warning'), 'win32');
      assert.equal(again.created, false);
      assert.equal(again.config.onboardingDone, false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('a config.json without the field reads as true, silently and without being rewritten', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-onb-'));
    try {
      const file = path.join(dir, 'config.json');
      fs.writeFileSync(file, '{"version":1,"hotkey":"RightCtrl"}\n');
      const warnings: string[] = [];
      assert.equal(loadConfig(dir, (f) => warnings.push(f), 'win32').config.onboardingDone, true);
      assert.deepEqual(warnings, []);
      assert.equal(fs.readFileSync(file, 'utf8'), '{"version":1,"hotkey":"RightCtrl"}\n');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('a value that is not a boolean reads as true with config_invalid_field', () => {
    const warnings: string[] = [];
    assert.equal(normalizeConfig({ onboardingDone: 'sim' }, (f) => warnings.push(f)).onboardingDone, true);
    assert.deepEqual(warnings, ['onboardingDone']);
    assert.equal(normalizeConfig({ onboardingDone: false }, () => assert.fail('no warning')).onboardingDone, false);
    assert.equal(DEFAULT_CONFIG.onboardingDone, true);
  });

  it('withOnboardingDone changes only that field and keeps unknown ones', () => {
    const raw = { version: 1, theme: 'dark', onboardingDone: false, futureField: { a: 1 } };
    assert.deepEqual(withOnboardingDone(raw, true), { version: 1, theme: 'dark', onboardingDone: true, futureField: { a: 1 } });
    assert.deepEqual(withOnboardingDone({}, true), { onboardingDone: true });
  });
});
