// The appearance choice in main (spec aparencia-personalizavel FR-UI-53…55, FR-UI-65; Victor, 10/dez/2026): read
// from config.json at startup; changed by appearance:set, which writes config.json `appearance` through the single
// queue (ConfigWriter) and uses the new value only after the write succeeded. A failed write keeps the appearance
// in use and says so. Unlike ThemeSetting there is nothing to apply here: the main window paints itself
// (data-* on <html>) and the pill gets its two colours in the next pill:state. No `electron` import (TEST-novo-2).
import { type Appearance, type PillAppearance, pillAppearanceOf } from '../shared/appearance';
import type { AppearanceResult } from '../shared/ipc';
import { type ConfigUpdateResult, type RawConfig, withAppearance } from './config';
import type { LogPort } from './logger';

export interface AppearanceSettingDeps {
  /** From config.json at startup. */
  inUse: Appearance;
  writer: { update(mutate: (raw: RawConfig) => RawConfig): Promise<ConfigUpdateResult> };
  log: LogPort;
}

export class AppearanceSetting {
  private inUse: Appearance;

  constructor(private readonly deps: AppearanceSettingDeps) {
    this.inUse = { ...deps.inUse };
  }

  current(): Appearance {
    return { ...this.inUse };
  }

  /** The background in use and the effective meter colour, for the next pill:state (FR-UI-65, FR-UI-67). */
  pill(): PillAppearance {
    return pillAppearanceOf(this.inUse);
  }

  async set(appearance: Appearance): Promise<AppearanceResult> {
    const next = { ...appearance };
    const written = await this.deps.writer.update((raw) => withAppearance(raw, next));
    if (!written.ok) {
      this.deps.log.error('appearance_write_failed', { name: written.name });
      return { ok: false, code: 'write_failed', appearance: this.current() };
    }
    this.inUse = next;
    // The six values only: closed lists, never content (C1).
    this.deps.log.info('appearance_changed', { ...next });
    return { ok: true, appearance: this.current() };
  }
}
