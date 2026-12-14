// The update of the installed app (spec atualizacao-automatica §8, ADR-15): owner of the update state, in memory
// only. Looks for a newer Release 10 s after opening and every 30 min (D20; with updates.autoCheck), or on "Procurar agora";
// on Windows downloads only when asked, checks the SHA-256 against SHA256SUMS.txt, and restarts into the installer
// only with the dictation session free (FR-PKG-28). macOS only points to the Release page (D2). Unpackaged: nothing.
// A version found by an automatic check is announced once by a system notification, never during a dictation, and
// stays "unseen" (the badge of the sidebar and the tray) until the window shows it (D19, FR-PKG-42…46).
// Pure: network, disk and process come through UpdatePort; clock and timers are injectable (TEST-038).
import type { UpdateActionInput, UpdateActionResult, UpdateErrorCode, UpdateErrorPhase, UpdateStateName, UpdateView } from '../shared/ipc';
import { type AppConfig, type ConfigUpdateResult, type RawConfig, withUpdates } from './config';
import type { LogFields, LogPort } from './logger';
import {
  findChecksum,
  isNewer,
  LATEST_RELEASE_URL,
  MAX_INSTALLER_BYTES,
  MAX_SUMS_BYTES,
  type ReleaseAsset,
  readRelease,
  WIN_INSTALLER_NAME,
} from './release-check';

export const FIRST_CHECK_DELAY_MS = 10_000;
/** 48 requests a day per installed app, far below the 60/h of the GitHub API without a token (D20, RISK-066). */
export const CHECK_INTERVAL_MS = 30 * 60 * 1000;
/** NSIS of electron-builder: install over the old one, silently, and open the app again (spec §1.4). */
export const RESTART_INSTALLER_ARGS: readonly string[] = ['--updated', '/S', '--force-run'];
/** "Sair" with an installer ready: same, without opening the app again (FR-PKG-29). */
export const QUIT_INSTALLER_ARGS: readonly string[] = ['--updated', '/S'];

export type FetchOutcome<T> = { ok: true; value: T } | { ok: false; code: UpdateErrorCode; status?: number };
export type DownloadOutcome = { ok: true; sha256: string; bytes: number } | { ok: false; code: UpdateErrorCode; status?: number };

/** Network, disk and process. Never throws: every failure comes back as a code. */
export interface UpdatePort {
  /** GET with the GitHub API headers and a 10 s timeout; the body parsed as JSON. */
  getJson(url: string): Promise<FetchOutcome<unknown>>;
  /** GET of a small text file, at most `maxBytes`. */
  getText(url: string, maxBytes: number): Promise<FetchOutcome<string>>;
  /** Streams `url` to the .part file of the update folder, computing its SHA-256; at most `maxBytes`. */
  download(url: string, maxBytes: number, onBytes: (received: number) => void): Promise<DownloadOutcome>;
  /** Renames the .part to the installer; false if the disk refused. */
  commitDownload(): boolean;
  /** Deletes the .part and the installer, if any. */
  discardDownload(): void;
  /** SHA-256 of the installer on disk now, or null if it cannot be read. */
  hashInstaller(): Promise<string | null>;
  /** Starts the installer detached from the app; resolves false if it did not start. */
  launchInstaller(args: readonly string[]): Promise<boolean>;
  /** Opens the fixed Release page in the browser (macOS). */
  openReleasePage(): void;
  /** Empties the update folder, skipping files still locked (FR-PKG-39). */
  clearFolder(): void;
}

export interface UpdateTimers {
  set(run: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export type CheckTrigger = 'startup' | 'interval' | 'manual';
export type InstallMode = 'restart' | 'on_quit';

export interface UpdateControllerDeps {
  port: UpdatePort;
  /** Only Windows downloads and installs (D2). */
  platform: NodeJS.Platform;
  /** app.isPackaged — unpackaged, the controller stays `disabled` (FR-PKG-21). */
  packaged: boolean;
  /** app.getVersion(). */
  currentVersion: string;
  /** config.json updates.autoCheck and updates.skippedVersion, read at startup. */
  autoCheck: boolean;
  skippedVersion: string | null;
  /** config.json updates.notifiedVersion and updates.seenVersion, read at startup (D19); absent = none. */
  notifiedVersion?: string | null;
  seenVersion?: string | null;
  /** Shows the system notification of `version` (D19); false when the system has none. Absent: never notifies. */
  notify?: (version: string) => boolean;
  writer: { update(mutate: (raw: RawConfig) => RawConfig): Promise<ConfigUpdateResult> };
  log: LogPort;
  /** session.phase() === 'idle' and no paste in progress. */
  isSessionFree(): boolean;
  /** Closes session, hook, tray and history — before the installer starts (FR-PKG-27). */
  shutdown(): void;
  /** Leaves the app. */
  exit(): void;
  /** Opens the app again after exit (the installer did not start). */
  relaunch(): void;
  /** The state changed: push app:status and the tray item. */
  onChange(): void;
  now?: () => number;
  timers?: UpdateTimers;
}

type RawUpdates = AppConfig['updates'];

interface FoundRelease {
  version: string;
  sums: ReleaseAsset;
  installer: ReleaseAsset | null;
}

const BUSY: ReadonlySet<UpdateStateName> = new Set(['checking', 'downloading', 'waiting', 'installing']);

const realTimers: UpdateTimers = {
  set: (run, ms) => {
    const handle = setTimeout(run, ms);
    handle.unref();
    return handle;
  },
  clear: (handle) => clearTimeout(handle as NodeJS.Timeout),
};

const ok: UpdateActionResult = { ok: true };
const fail = (code: UpdateErrorCode): UpdateActionResult => ({ ok: false, code });

export class UpdateController {
  private state: UpdateStateName;
  private release: FoundRelease | null = null;
  /** SHA-256 of the downloaded installer, from SHA256SUMS.txt; set only in `ready`. */
  private expectedHash: string | null = null;
  private percent: number | null = null;
  private error: { phase: UpdateErrorPhase; code: UpdateErrorCode } | null = null;
  private autoCheck: boolean;
  private skipped: string | null;
  private notified: string | null;
  private seen: string | null;
  /** A version to announce as soon as the session is free (FR-PKG-43). */
  private pendingNotice: string | null = null;
  private timer: unknown = null;
  private inFlight: Promise<UpdateActionResult> | null = null;
  private readonly now: () => number;
  private readonly timers: UpdateTimers;
  private readonly canInstall: boolean;

  constructor(private readonly deps: UpdateControllerDeps) {
    this.state = deps.packaged ? 'idle' : 'disabled';
    this.autoCheck = deps.autoCheck;
    this.skipped = deps.skippedVersion;
    this.notified = deps.notifiedVersion ?? null;
    this.seen = deps.seenVersion ?? null;
    this.now = deps.now ?? Date.now;
    this.timers = deps.timers ?? realTimers;
    this.canInstall = deps.platform === 'win32';
  }

  /** At startup: empties the update folder and schedules the first check (packaged app only). */
  start(): void {
    if (this.state === 'disabled') return;
    this.deps.port.clearFolder();
    if (this.autoCheck) this.schedule(FIRST_CHECK_DELAY_MS, 'startup');
  }

  view(): UpdateView {
    return {
      state: this.state,
      current: this.deps.currentVersion,
      latest: this.release?.version ?? (this.state === 'skipped' ? this.skipped : null),
      percent: this.state === 'downloading' ? this.percent : null,
      error: this.state === 'error' ? this.error : null,
      autoCheck: this.autoCheck,
      canInstall: this.canInstall,
      unseen: this.release !== null && this.release.version !== this.seen,
    };
  }

  /** Whether `input` makes sense now, on this system (FR-PKG-34): otherwise the IPC is rejected. */
  allows(input: UpdateActionInput): boolean {
    if (this.state === 'disabled') return false;
    switch (input.action) {
      case 'check':
        return !BUSY.has(this.state);
      case 'download':
        return this.canDownload();
      case 'install':
        return this.canInstall && this.state === 'ready';
      case 'open-release':
        return !this.canInstall && this.state === 'available';
      case 'skip':
        return this.state === 'available';
      case 'set-auto-check':
      case 'seen':
        return true;
    }
  }

  /** Runs an action from the window or the tray; an action not allowed now answers `busy` or `unsupported`. */
  run(input: UpdateActionInput): Promise<UpdateActionResult> {
    if (!this.allows(input)) return Promise.resolve(fail(this.state === 'disabled' ? 'unsupported' : 'busy'));
    // Acting on the version (here or in the tray) is seeing it (FR-PKG-45).
    // Its own push of the state carries the change, so no extra one here.
    if (input.action === 'download' || input.action === 'install' || input.action === 'open-release') void this.markSeen(false);
    switch (input.action) {
      case 'check':
        return this.check('manual');
      case 'download':
        return this.download();
      case 'install':
        return this.install('restart');
      case 'open-release':
        this.deps.port.openReleasePage();
        this.deps.log.info('update_open_release', { latest: this.release?.version ?? null });
        return Promise.resolve(ok);
      case 'skip':
        return this.skip();
      case 'set-auto-check':
        return this.setAutoCheck(input.enabled);
      case 'seen':
        return this.markSeen();
    }
  }

  /** An installer is verified and waiting: "Sair" installs it (FR-PKG-29). */
  readyToInstall(): boolean {
    return this.canInstall && (this.state === 'ready' || this.state === 'waiting');
  }

  /** The session changed (after the queued hotkey had its turn): a pending restart goes on if it is free now. */
  onSessionUpdate(): void {
    if (this.state === 'waiting' && this.deps.isSessionFree()) void this.install('restart');
    this.flushNotice();
  }

  // ---- Check (FR-PKG-19…23, 31…33, 35, 38) -------------------------------------------------------

  async check(trigger: CheckTrigger): Promise<UpdateActionResult> {
    if (this.state === 'disabled') return fail('unsupported');
    if (this.inFlight) {
      if (trigger !== 'manual') return fail('busy');
      await this.inFlight; // an automatic check is running: "Procurar agora" runs its own right after
    }
    if (BUSY.has(this.state)) {
      if (trigger !== 'manual') this.schedule(CHECK_INTERVAL_MS, 'interval');
      return fail('busy');
    }
    const running = this.runCheck(trigger);
    this.inFlight = running;
    try {
      return await running;
    } finally {
      this.inFlight = null;
    }
  }

  private async runCheck(trigger: CheckTrigger): Promise<UpdateActionResult> {
    this.clearTimer();
    const started = this.now();
    if (trigger === 'manual') {
      this.state = 'checking';
      this.error = null;
      this.deps.onChange();
    }
    let outcome: FetchOutcome<unknown>;
    try {
      outcome = await this.deps.port.getJson(LATEST_RELEASE_URL);
    } catch {
      outcome = { ok: false, code: 'unknown' };
    }
    const read = outcome.ok ? readRelease(outcome.value, this.canInstall) : null;
    const result = this.applyCheck(trigger, outcome, read, started);
    if (this.autoCheck) this.schedule(CHECK_INTERVAL_MS, 'interval');
    this.deps.onChange();
    this.flushNotice();
    return result;
  }

  private applyCheck(
    trigger: CheckTrigger,
    outcome: FetchOutcome<unknown>,
    read: ReturnType<typeof readRelease> | null,
    started: number,
  ): UpdateActionResult {
    const logCheck = (result: 'available' | 'none' | 'skipped' | 'error', latest: string | null) =>
      this.deps.log.info('update_check', { trigger, outcome: result, current: this.deps.currentVersion, latest, ms: this.now() - started });

    if (!outcome.ok || !read || read.kind === 'invalid') {
      const code: UpdateErrorCode = outcome.ok ? 'invalid_release' : outcome.code;
      this.logFailure('check', code, outcome.ok ? undefined : outcome.status);
      logCheck('error', null);
      // An automatic failure only goes to the log (FR-PKG-31, D13); what the person asked for shows.
      if (trigger === 'manual') this.setError('check', code);
      return fail(code);
    }
    // The person started a download meanwhile: that wins, this answer is only logged.
    const userBusy = trigger !== 'manual' && BUSY.has(this.state);

    // Another tag format, or a Release without the Mac build on macOS (D21): "no update", never an error.
    if (read.kind !== 'ok' || !isNewer(read.version, this.deps.currentVersion)) {
      logCheck('none', read.kind === 'ok' ? read.version : null);
      if (!userBusy) {
        this.dropRelease();
        this.state = 'up-to-date';
      }
      return ok;
    }
    const found: FoundRelease = { version: read.version, sums: read.sums, installer: read.installer };
    if (userBusy || (this.state === 'ready' && this.release?.version === found.version)) {
      logCheck('available', found.version);
      return ok;
    }
    if (trigger !== 'manual' && found.version === this.skipped) {
      logCheck('skipped', found.version);
      this.dropRelease();
      this.state = 'skipped';
      return ok;
    }
    logCheck('available', found.version);
    if (this.release?.version !== found.version) this.dropRelease();
    this.release = found;
    this.state = 'available';
    this.error = null;
    // Only what was found by itself is announced: "Procurar agora" is answered in the window (FR-PKG-42).
    if (this.deps.notify && trigger !== 'manual' && found.version !== this.notified) this.pendingNotice = found.version;
    return ok;
  }

  // ---- Download (FR-PKG-24…26) -----------------------------------------------------------------------

  private canDownload(): boolean {
    if (!this.canInstall || !this.release?.installer) return false;
    return this.state === 'available' || (this.state === 'error' && this.error?.phase !== 'check');
  }

  async download(): Promise<UpdateActionResult> {
    const release = this.release;
    const installer = release?.installer;
    if (!release || !installer || !this.canDownload()) return fail(this.canInstall ? 'busy' : 'unsupported');
    this.state = 'downloading';
    this.percent = 0;
    this.error = null;
    this.deps.onChange();
    const started = this.now();
    let bytes = 0;
    const failed = (code: UpdateErrorCode, status?: number): UpdateActionResult => {
      this.deps.port.discardDownload();
      this.deps.log.info('update_download', { outcome: 'error', ms: this.now() - started, bytes });
      this.logFailure('download', code, status);
      this.setError('download', code);
      this.deps.onChange();
      return fail(code);
    };
    try {
      const sums = await this.deps.port.getText(release.sums.url, MAX_SUMS_BYTES);
      if (!sums.ok) return failed(sums.code, sums.status);
      const expected = findChecksum(sums.value, WIN_INSTALLER_NAME);
      if (!expected) return failed('invalid_release');
      const got = await this.deps.port.download(installer.url, MAX_INSTALLER_BYTES, (received) => {
        bytes = received;
        const percent = Math.min(100, Math.floor((received * 100) / installer.size));
        if (percent === this.percent) return;
        this.percent = percent;
        this.deps.onChange();
      });
      if (!got.ok) return failed(got.code, got.status);
      bytes = got.bytes;
      if (got.sha256.toLowerCase() !== expected) return failed('checksum');
      if (!this.deps.port.commitDownload()) return failed('write_failed');
      this.expectedHash = expected;
    } catch {
      return failed('unknown');
    }
    this.deps.log.info('update_download', { outcome: 'ok', ms: this.now() - started, bytes });
    this.state = 'ready';
    this.percent = null;
    this.deps.onChange();
    return ok;
  }

  // ---- Install (FR-PKG-27…29) ------------------------------------------------------------------------

  /**
   * `restart`: waits for a free session, checks the SHA-256 again, closes everything and starts the installer, which
   * opens the app again. `on_quit` ("Sair" with an installer ready): the same without reopening; the app always leaves.
   */
  async install(mode: InstallMode): Promise<UpdateActionResult> {
    const release = this.release;
    const quitting = mode === 'on_quit';
    if (!this.readyToInstall() || !release || !this.expectedHash) {
      if (quitting) this.leave();
      return fail('busy');
    }
    if (!quitting && !this.deps.isSessionFree()) return this.wait();
    this.state = 'installing';
    this.deps.onChange();
    let hash: string | null;
    try {
      hash = await this.deps.port.hashInstaller();
    } catch {
      hash = null;
    }
    if (hash !== this.expectedHash) {
      this.deps.port.discardDownload();
      this.expectedHash = null;
      this.logFailure('install', 'checksum');
      this.setError('install', 'checksum');
      this.deps.onChange();
      if (quitting) this.leave();
      return fail('checksum');
    }
    // The hash took a moment: a dictation may have started meanwhile.
    if (!quitting && !this.deps.isSessionFree()) return this.wait();
    this.deps.shutdown();
    let launched: boolean;
    try {
      launched = await this.deps.port.launchInstaller(quitting ? QUIT_INSTALLER_ARGS : RESTART_INSTALLER_ARGS);
    } catch {
      launched = false;
    }
    if (!launched) {
      this.logFailure('install', 'spawn_failed');
      // Already half closed: open the app again rather than leave it without hook or tray (FR-PKG-27).
      if (!quitting) this.deps.relaunch();
      this.deps.exit();
      return fail('spawn_failed');
    }
    this.deps.log.info('update_install', { mode, from: this.deps.currentVersion, to: release.version });
    this.deps.exit();
    return ok;
  }

  private wait(): UpdateActionResult {
    this.state = 'waiting';
    this.deps.onChange();
    return ok;
  }

  private leave(): void {
    this.deps.shutdown();
    this.deps.exit();
  }

  // ---- Skip and switch (FR-PKG-37, FR-PKG-38) --------------------------------------------------------

  private async skip(): Promise<UpdateActionResult> {
    const version = this.release?.version;
    if (this.state !== 'available' || !version) return fail('busy');
    this.skipped = version;
    this.dropRelease();
    this.state = 'skipped';
    this.deps.onChange();
    const written = await this.deps.writer.update((raw) => withUpdates(raw, { skippedVersion: version }));
    if (!written.ok) {
      this.deps.log.error('update_config_write_failed', { name: written.name });
      return fail('write_failed');
    }
    this.deps.log.info('update_skipped', { version });
    return ok;
  }

  private async setAutoCheck(enabled: boolean): Promise<UpdateActionResult> {
    const written = await this.deps.writer.update((raw) => withUpdates(raw, { autoCheck: enabled }));
    if (!written.ok) {
      this.deps.log.error('update_config_write_failed', { name: written.name });
      this.deps.onChange();
      return fail('write_failed');
    }
    this.autoCheck = enabled;
    this.deps.log.info('update_auto_check', { enabled });
    if (enabled) {
      if (!this.inFlight) this.schedule(FIRST_CHECK_DELAY_MS, 'interval');
    } else {
      this.clearTimer();
    }
    this.deps.onChange();
    return ok;
  }

  // ---- Notice and badge (D19, FR-PKG-42…46) ----------------------------------------------------------

  /** Shows the pending notification, once per version, only with the session free and the version still offered. */
  private flushNotice(): void {
    const version = this.pendingNotice;
    if (!version || !this.deps.isSessionFree()) return;
    this.pendingNotice = null;
    if (this.state !== 'available' || this.release?.version !== version || this.notified === version) return;
    // In memory first: a failed write never repeats the notification within this run.
    this.notified = version;
    let shown = false;
    try {
      shown = this.deps.notify?.(version) ?? false;
    } catch {
      shown = false;
    }
    this.deps.log.info('update_notified', { version, shown });
    void this.persist({ notifiedVersion: version });
  }

  /** The window showed the version (Início card or Geral), or the person acted on it: the badge goes (FR-PKG-45). */
  private async markSeen(push = true): Promise<UpdateActionResult> {
    const version = this.release?.version;
    if (!version || version === this.seen) return ok;
    this.seen = version;
    if (push) this.deps.onChange();
    this.deps.log.info('update_seen', { version });
    return (await this.persist({ seenVersion: version })) ? ok : fail('write_failed');
  }

  private async persist(fields: Partial<RawUpdates>): Promise<boolean> {
    const written = await this.deps.writer.update((raw) => withUpdates(raw, fields));
    if (!written.ok) this.deps.log.error('update_config_write_failed', { name: written.name });
    return written.ok;
  }

  // ---- Helpers ---------------------------------------------------------------------------------------

  private schedule(ms: number, trigger: CheckTrigger): void {
    this.clearTimer();
    this.timer = this.timers.set(() => {
      this.timer = null;
      if (this.autoCheck) void this.check(trigger);
    }, ms);
  }

  private clearTimer(): void {
    if (this.timer === null) return;
    this.timers.clear(this.timer);
    this.timer = null;
  }

  /** Forgets the found release; a downloaded installer of it is deleted. */
  private dropRelease(): void {
    if (this.release) this.deps.port.discardDownload();
    this.pendingNotice = null;
    this.release = null;
    this.expectedHash = null;
    this.percent = null;
    this.error = null;
  }

  private setError(phase: UpdateErrorPhase, code: UpdateErrorCode): void {
    this.state = 'error';
    this.error = { phase, code };
    this.percent = null;
  }

  private logFailure(phase: UpdateErrorPhase, code: UpdateErrorCode, status?: number): void {
    const fields: LogFields = { phase, code };
    if (status !== undefined) fields.status = status;
    this.deps.log.warn('update_failed', fields);
  }
}

/** The tray item of the update (spec §7): what it says and what a click does; null = no item. */
export interface TrayUpdateTexts {
  trayUpdateDownload: (version: string) => string;
  trayUpdateOpenPage: (version: string) => string;
  trayUpdateDownloading: (percent: number) => string;
  trayUpdateInstall: string;
  trayUpdateWaiting: string;
  trayUpdateNew: (label: string) => string;
}

export function trayUpdateItem(
  view: UpdateView,
  t: TrayUpdateTexts,
): { label: string; action: 'download' | 'install' | 'open-release' | null; isNew: boolean } | null {
  const item = baseTrayItem(view, t);
  // Not seen in the window yet (D19): "Novo — …" here and a line in the tooltip, until it is.
  return item && (view.unseen ? { ...item, label: t.trayUpdateNew(item.label), isNew: true } : { ...item, isNew: false });
}

function baseTrayItem(view: UpdateView, t: TrayUpdateTexts): { label: string; action: 'download' | 'install' | 'open-release' | null } | null {
  switch (view.state) {
    case 'available':
      if (!view.latest) return null;
      return view.canInstall
        ? { label: t.trayUpdateDownload(view.latest), action: 'download' }
        : { label: t.trayUpdateOpenPage(view.latest), action: 'open-release' };
    case 'downloading':
      return { label: t.trayUpdateDownloading(view.percent ?? 0), action: null };
    case 'ready':
      return { label: t.trayUpdateInstall, action: 'install' };
    case 'waiting':
    case 'installing':
      return { label: t.trayUpdateWaiting, action: null };
    default:
      return null;
  }
}
