// Appearance of the main window and colours of the pill (spec aparencia-personalizavel §8.2, §9, §10; Victor,
// 10/dez/2026): six closed lists, saved in config.json `appearance` and applied by attributes that tokens.css turns
// into colours and sizes — no colour value lives here. The main window renderer mirrors the lists and
// effectivePillMeter (a classic script cannot import); TEST-novo-5 compares the copies, and tokens.test.ts checks
// the substitution table against the colours of tokens.css (FR-UI-67).

export type AccentId = 'teal' | 'azul' | 'violeta' | 'laranja' | 'rosa' | 'lima' | 'ambar';
export type RadiusId = 'retos' | 'padrao' | 'arredondados';
export type FontScale = 100 | 112 | 125;
export type DensityId = 'compacta' | 'confortavel';
export type PillBackgroundId = 'grafite' | 'vermelho' | 'laranja' | 'azul';
export type PillMeterId = 'teal' | 'branco' | 'vermelho' | 'laranja' | 'azul';

export interface Appearance {
  accent: AccentId;
  radius: RadiusId;
  fontScale: FontScale;
  density: DensityId;
  pillBackground: PillBackgroundId;
  /** The person's choice; the colour the pill shows may be white instead (effectivePillMeter). */
  pillMeter: PillMeterId;
}

/** What the pill receives in PillState: the background in use and the effective meter colour (FR-UI-65). */
export interface PillAppearance {
  background: PillBackgroundId;
  meter: PillMeterId;
}

// 'lima' (Verde-limão) and 'ambar' (Âmbar): added on 14/dez/2026 at Victor's request.
export const ACCENTS: readonly AccentId[] = ['teal', 'azul', 'violeta', 'laranja', 'rosa', 'lima', 'ambar'];
export const RADII: readonly RadiusId[] = ['retos', 'padrao', 'arredondados'];
export const FONT_SCALES: readonly FontScale[] = [100, 112, 125];
export const DENSITIES: readonly DensityId[] = ['compacta', 'confortavel'];
export const PILL_BACKGROUNDS: readonly PillBackgroundId[] = ['grafite', 'vermelho', 'laranja', 'azul'];
export const PILL_METERS: readonly PillMeterId[] = ['teal', 'branco', 'vermelho', 'laranja', 'azul'];

/** The window and the pill as they were before this spec (D2). */
export const DEFAULT_APPEARANCE: Readonly<Appearance> = {
  accent: 'teal',
  radius: 'padrao',
  fontScale: 100,
  density: 'confortavel',
  pillBackground: 'grafite',
  pillMeter: 'teal',
};

export const APPEARANCE_KEYS = ['accent', 'radius', 'fontScale', 'density', 'pillBackground', 'pillMeter'] as const satisfies readonly (keyof Appearance)[];

/** The closed list of each field. */
export const APPEARANCE_VALUES: { readonly [K in keyof Appearance]: readonly Appearance[K][] } = {
  accent: ACCENTS,
  radius: RADII,
  fontScale: FONT_SCALES,
  density: DENSITIES,
  pillBackground: PILL_BACKGROUNDS,
  pillMeter: PILL_METERS,
};

export function isAppearanceValue<K extends keyof Appearance>(key: K, value: unknown): value is Appearance[K] {
  return (APPEARANCE_VALUES[key] as readonly unknown[]).some((v) => v === value);
}

/**
 * config.json `appearance` (FR-UI-43): missing fields take their default; null when any present field is out of
 * its list (the caller then uses the six defaults and warns). Unknown keys are ignored.
 */
export function readAppearance(raw: Record<string, unknown>): Appearance | null {
  const appearance: Appearance = { ...DEFAULT_APPEARANCE };
  for (const key of APPEARANCE_KEYS) {
    const value = raw[key];
    if (value === undefined) continue;
    if (!isAppearanceValue(key, value)) return null;
    (appearance as unknown as Record<string, unknown>)[key] = value;
  }
  return appearance;
}

/**
 * Meter colours that become white on a background (§8.2, FR-UI-67): below 3:1 on it, or of the same name as it.
 * Grafite takes every colour.
 */
export const PILL_METER_TO_WHITE: { readonly [B in PillBackgroundId]: readonly PillMeterId[] } = {
  grafite: [],
  vermelho: ['vermelho'],
  laranja: ['teal', 'vermelho', 'laranja', 'azul'],
  azul: ['azul'],
};

/** The meter colour the pill shows: the choice, or white where the choice would get lost on the background. */
export function effectivePillMeter(background: PillBackgroundId, meter: PillMeterId): PillMeterId {
  return PILL_METER_TO_WHITE[background].includes(meter) ? 'branco' : meter;
}

export function pillAppearanceOf(appearance: Appearance): PillAppearance {
  return { background: appearance.pillBackground, meter: effectivePillMeter(appearance.pillBackground, appearance.pillMeter) };
}
