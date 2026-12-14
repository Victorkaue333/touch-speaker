import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { AppearanceSetting } from '../main/appearance-setting';
import { ConfigWriter, DEFAULT_CONFIG, normalizeConfig, withRetention } from '../main/config';
import {
  type Appearance,
  APPEARANCE_KEYS,
  APPEARANCE_VALUES,
  DEFAULT_APPEARANCE,
  effectivePillMeter,
  isAppearanceValue,
  PILL_BACKGROUNDS,
  PILL_METERS,
  type PillBackgroundId,
  type PillMeterId,
  pillAppearanceOf,
  readAppearance,
} from '../shared/appearance';
import { RecordingLog } from './history-fakes';

// TEST-novo-2 — spec docs/spec/features/aparencia-personalizavel.md FR-UI-53…55, FR-UI-65, FR-UI-67 (crit. 11, 14,
// 29): the guards of shared/appearance.ts, the substitution table of the meter colour and AppearanceSetting writing
// before using.

const CUSTOM: Appearance = { accent: 'violeta', radius: 'arredondados', fontScale: 112, density: 'compacta', pillBackground: 'laranja', pillMeter: 'teal' };

describe('shared/appearance.ts guards', () => {
  it('the six closed lists of §9, with the defaults of D2 in them', () => {
    assert.deepEqual([...APPEARANCE_KEYS], ['accent', 'radius', 'fontScale', 'density', 'pillBackground', 'pillMeter']);
    assert.deepEqual(APPEARANCE_VALUES.accent, ['teal', 'azul', 'violeta', 'laranja', 'rosa', 'lima', 'ambar']);
    assert.deepEqual(APPEARANCE_VALUES.radius, ['retos', 'padrao', 'arredondados']);
    assert.deepEqual(APPEARANCE_VALUES.fontScale, [100, 112, 125]);
    assert.deepEqual(APPEARANCE_VALUES.density, ['compacta', 'confortavel']);
    assert.deepEqual(APPEARANCE_VALUES.pillBackground, ['grafite', 'vermelho', 'laranja', 'azul']);
    assert.deepEqual(APPEARANCE_VALUES.pillMeter, ['teal', 'branco', 'vermelho', 'laranja', 'azul']);
    for (const key of APPEARANCE_KEYS) assert.ok(isAppearanceValue(key, DEFAULT_APPEARANCE[key]), key);
  });

  it('isAppearanceValue takes only the exact value of the list (no "112" for 112, no case change)', () => {
    assert.ok(isAppearanceValue('fontScale', 125));
    assert.ok(!isAppearanceValue('fontScale', '125'));
    assert.ok(!isAppearanceValue('accent', 'Teal'));
    assert.ok(!isAppearanceValue('pillMeter', 'grafite'));
    assert.ok(!isAppearanceValue('pillBackground', 'branco'));
  });

  it('readAppearance: defaults for missing fields, null on any invalid one', () => {
    assert.deepEqual(readAppearance({}), DEFAULT_APPEARANCE);
    assert.deepEqual(readAppearance({ ...CUSTOM }), CUSTOM);
    assert.equal(readAppearance({ ...CUSTOM, density: 'folgada' }), null);
  });
});

describe('meter colour on each background (FR-UI-67, §8.2)', () => {
  // The table of §8.2: Branco where the colour drops below 3:1 or shares the background's name.
  const TO_WHITE: Record<PillBackgroundId, PillMeterId[]> = {
    grafite: [],
    vermelho: ['vermelho'],
    laranja: ['teal', 'vermelho', 'laranja', 'azul'],
    azul: ['azul'],
  };

  it('the 20 pairs of §8.2', () => {
    for (const background of PILL_BACKGROUNDS) {
      for (const meter of PILL_METERS) {
        const expected = TO_WHITE[background].includes(meter) ? 'branco' : meter;
        assert.equal(effectivePillMeter(background, meter), expected, `${meter} on ${background}`);
      }
    }
  });

  it('the pill gets the background in use and the effective colour; config keeps the choice (crit. 29)', () => {
    assert.deepEqual(pillAppearanceOf(CUSTOM), { background: 'laranja', meter: 'branco' });
    assert.deepEqual(pillAppearanceOf({ ...CUSTOM, pillBackground: 'grafite' }), { background: 'grafite', meter: 'teal' });
    assert.deepEqual(pillAppearanceOf(DEFAULT_APPEARANCE), { background: 'grafite', meter: 'teal' });
  });
});

describe('AppearanceSetting — write, then use (FR-UI-54, FR-UI-55)', () => {
  let dir = '';
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-appearance-'));
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const file = () => path.join(dir, 'config.json');
  const readJson = () => JSON.parse(fs.readFileSync(file(), 'utf8')) as Record<string, unknown>;

  function setting(inUse: Appearance = DEFAULT_APPEARANCE, writer = new ConfigWriter(dir)) {
    const log = new RecordingLog();
    return { appearance: new AppearanceSetting({ inUse, writer, log }), log };
  }

  it('set writes only `appearance`, then uses it, logs the six values — and survives a restart (crit. 11)', async () => {
    fs.writeFileSync(file(), JSON.stringify({ ...DEFAULT_CONFIG, hotkey: 'F13', theme: 'dark', extra: 1, appearance: { later: 'z' } }));
    const { appearance, log } = setting();
    assert.deepEqual(await appearance.set(CUSTOM), { ok: true, appearance: CUSTOM });
    assert.deepEqual(appearance.current(), CUSTOM);
    assert.deepEqual(appearance.pill(), { background: 'laranja', meter: 'branco' });
    const json = readJson();
    assert.deepEqual(json.appearance, { later: 'z', ...CUSTOM });
    assert.equal(json.hotkey, 'F13');
    assert.equal(json.theme, 'dark');
    assert.equal(json.extra, 1);
    assert.equal(json.version, 1);
    assert.deepEqual(log.lines.at(-1), { level: 'info', event: 'appearance_changed', fields: { ...CUSTOM } });
    assert.deepEqual(normalizeConfig(json, () => assert.fail('warned')).appearance, CUSTOM);
  });

  it('a failed write keeps the appearance in use, answers it back and logs only the error name (crit. 14)', async () => {
    fs.writeFileSync(file(), '{ not json');
    const { appearance, log } = setting(CUSTOM);
    assert.deepEqual(await appearance.set(DEFAULT_APPEARANCE), { ok: false, code: 'write_failed', appearance: CUSTOM });
    assert.deepEqual(appearance.current(), CUSTOM);
    assert.equal(fs.readFileSync(file(), 'utf8'), '{ not json');
    assert.deepEqual(log.lines, [{ level: 'error', event: 'appearance_write_failed', fields: { name: 'invalid_json' } }]);
  });

  it('the value in use cannot be changed from outside (current returns a copy)', () => {
    const { appearance } = setting(CUSTOM);
    appearance.current().accent = 'rosa';
    assert.equal(appearance.current().accent, 'violeta');
  });

  it('fast changes go through the queue in order; the last one wins, and the retention is not erased', async () => {
    fs.writeFileSync(file(), JSON.stringify(DEFAULT_CONFIG));
    const writer = new ConfigWriter(dir);
    const { appearance } = setting(DEFAULT_APPEARANCE, writer);
    await Promise.all([
      appearance.set({ ...DEFAULT_APPEARANCE, accent: 'azul' }),
      writer.update((raw) => withRetention(raw, null)),
      appearance.set({ ...DEFAULT_APPEARANCE, accent: 'rosa' }),
    ]);
    const json = readJson();
    assert.equal((json.appearance as Appearance).accent, 'rosa');
    assert.deepEqual(json.history, { retentionDays: null });
    assert.equal(appearance.current().accent, 'rosa');
  });
});
