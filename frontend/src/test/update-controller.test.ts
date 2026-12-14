import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ConfigUpdateResult, RawConfig } from '../main/config';
import type { LogFields } from '../main/logger';
import { assetUrl, LATEST_RELEASE_URL, MAC_IMAGE_NAME, SUMS_NAME, WIN_INSTALLER_NAME } from '../main/release-check';
import { stringsFor } from '../main/strings';
import {
  CHECK_INTERVAL_MS,
  type DownloadOutcome,
  FIRST_CHECK_DELAY_MS,
  type FetchOutcome,
  QUIT_INSTALLER_ARGS,
  RESTART_INSTALLER_ARGS,
  trayUpdateItem,
  UpdateController,
  type UpdateControllerDeps,
  type UpdatePort,
} from '../main/update-controller';

// TEST-038 — spec atualizacao-automatica §14 (FR-PKG-19…31, 33, 36…39; crit. 1–14, 17; RISK-068, RISK-069).

const HASH = 'c'.repeat(64);
const SIZE = 1000;

function releaseJson(version: string) {
  const tag = `v${version}`;
  return {
    tag_name: tag,
    draft: false,
    prerelease: false,
    assets: [
      { name: WIN_INSTALLER_NAME, size: SIZE, browser_download_url: assetUrl(tag, WIN_INSTALLER_NAME) },
      { name: MAC_IMAGE_NAME, size: SIZE, browser_download_url: assetUrl(tag, MAC_IMAGE_NAME) },
      { name: SUMS_NAME, size: 200, browser_download_url: assetUrl(tag, SUMS_NAME) },
    ],
  };
}

class FakePort implements UpdatePort {
  json: FetchOutcome<unknown> = { ok: true, value: releaseJson('0.2.1') };
  sums: FetchOutcome<string> = { ok: true, value: `${HASH}  ${WIN_INSTALLER_NAME}\n` };
  downloaded: DownloadOutcome = { ok: true, sha256: HASH, bytes: SIZE };
  onDisk: string | null = HASH;
  launches: string[][] = [];
  launchOk = true;
  calls: string[] = [];
  commitOk = true;

  getJson(url: string) {
    this.calls.push(`json ${url}`);
    return Promise.resolve(this.json);
  }
  getText(url: string) {
    this.calls.push(`text ${url}`);
    return Promise.resolve(this.sums);
  }
  download(url: string, _max: number, onBytes: (received: number) => void) {
    this.calls.push(`download ${url}`);
    for (const received of [100, 250, 255, 1000]) onBytes(received);
    return Promise.resolve(this.downloaded);
  }
  commitDownload() {
    this.calls.push('commit');
    return this.commitOk;
  }
  discardDownload() {
    this.calls.push('discard');
  }
  hashInstaller() {
    this.calls.push('hash');
    return Promise.resolve(this.onDisk);
  }
  launchInstaller(args: readonly string[]) {
    this.calls.push('launch');
    this.launches.push([...args]);
    return Promise.resolve(this.launchOk);
  }
  openReleasePage() {
    this.calls.push('open');
  }
  clearFolder() {
    this.calls.push('clear');
  }
}

class FakeTimers {
  private next = 1;
  readonly pending = new Map<number, { run: () => void; ms: number }>();
  set(run: () => void, ms: number) {
    const id = this.next++;
    this.pending.set(id, { run, ms });
    return id;
  }
  clear(handle: unknown) {
    this.pending.delete(handle as number);
  }
  delays() {
    return [...this.pending.values()].map((t) => t.ms);
  }
  fire() {
    const [id, timer] = [...this.pending.entries()][0] ?? [];
    assert.ok(id !== undefined && timer, 'no timer pending');
    this.pending.delete(id);
    timer.run();
  }
}

interface Harness {
  ctl: UpdateController;
  port: FakePort;
  timers: FakeTimers;
  logs: { event: string; fields: LogFields }[];
  writes: RawConfig[];
  events: string[];
  session: { free: boolean };
}

function make(overrides: Partial<UpdateControllerDeps> = {}, port = new FakePort()): Harness {
  const timers = new FakeTimers();
  const logs: Harness['logs'] = [];
  const writes: RawConfig[] = [];
  const events: string[] = [];
  const session = { free: true };
  const log = (event: string, fields: LogFields = {}) => logs.push({ event, fields });
  let raw: RawConfig = { version: 1 };
  const ctl = new UpdateController({
    port,
    platform: 'win32',
    packaged: true,
    currentVersion: '0.2.0',
    autoCheck: true,
    skippedVersion: null,
    writer: {
      update: (mutate: (r: RawConfig) => RawConfig): Promise<ConfigUpdateResult> => {
        raw = mutate(raw);
        writes.push(raw);
        return Promise.resolve({ ok: true });
      },
    },
    log: { info: log, warn: log, error: log },
    isSessionFree: () => session.free,
    shutdown: () => events.push('shutdown'),
    exit: () => events.push('exit'),
    relaunch: () => events.push('relaunch'),
    onChange: () => events.push('change'),
    now: () => 0,
    timers,
    ...overrides,
  });
  return { ctl, port, timers, logs, writes, events, session };
}

/** Lets the promises started by a timer settle. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

async function readyHarness(overrides: Partial<UpdateControllerDeps> = {}): Promise<Harness> {
  const h = make(overrides);
  await h.ctl.check('manual');
  await h.ctl.run({ action: 'download' });
  assert.equal(h.ctl.view().state, 'ready');
  return h;
}

describe('cadence and packaged only (FR-PKG-19…21, FR-PKG-37, FR-PKG-39; NFR-13)', () => {
  it('unpackaged: disabled, no timer, no folder cleanup, no request, every action refused', async () => {
    const h = make({ packaged: false });
    h.ctl.start();
    assert.equal(h.ctl.view().state, 'disabled');
    assert.deepEqual(h.timers.delays(), []);
    assert.deepEqual(h.port.calls, []);
    assert.equal(h.ctl.allows({ action: 'check' }), false);
    assert.equal(h.ctl.allows({ action: 'set-auto-check', enabled: false }), false);
    assert.deepEqual(await h.ctl.check('manual'), { ok: false, code: 'unsupported' });
    assert.deepEqual(h.port.calls, []);
  });

  it('packaged: empties the folder, checks 10 s after opening and then every 30 min from the end of the last check (D20)', async () => {
    assert.equal(CHECK_INTERVAL_MS, 30 * 60 * 1000);
    const h = make();
    h.ctl.start();
    assert.deepEqual(h.port.calls, ['clear']);
    assert.deepEqual(h.timers.delays(), [FIRST_CHECK_DELAY_MS]);
    h.timers.fire();
    await settle();
    assert.deepEqual(h.port.calls, ['clear', `json ${LATEST_RELEASE_URL}`]);
    assert.deepEqual(h.timers.delays(), [CHECK_INTERVAL_MS]);
    const check = h.logs.find((l) => l.event === 'update_check');
    assert.deepEqual(check?.fields, { trigger: 'startup', outcome: 'available', current: '0.2.0', latest: '0.2.1', ms: 0 });
    h.timers.fire();
    await settle();
    assert.equal(h.logs.filter((l) => l.event === 'update_check').at(-1)?.fields.trigger, 'interval');
  });

  it('with autoCheck off: never a request by itself (crit. 5)', () => {
    const h = make({ autoCheck: false });
    h.ctl.start();
    assert.deepEqual(h.timers.delays(), []);
    assert.deepEqual(h.port.calls, ['clear']);
  });

  it('the switch writes updates.autoCheck and applies at once: off cancels, on schedules in 10 s (FR-PKG-37)', async () => {
    const h = make();
    h.ctl.start();
    assert.deepEqual(await h.ctl.run({ action: 'set-auto-check', enabled: false }), { ok: true });
    assert.deepEqual(h.timers.delays(), []);
    assert.deepEqual(h.writes.at(-1), { version: 1, updates: { autoCheck: false } });
    assert.equal(h.ctl.view().autoCheck, false);
    await h.ctl.run({ action: 'set-auto-check', enabled: true });
    assert.deepEqual(h.timers.delays(), [FIRST_CHECK_DELAY_MS]);
  });

  it('a failed write keeps the switch as it was', async () => {
    const h = make({
      writer: { update: () => Promise.resolve({ ok: false, reason: 'write_failed', name: 'EACCES' }) },
    });
    h.ctl.start();
    assert.deepEqual(await h.ctl.run({ action: 'set-auto-check', enabled: false }), { ok: false, code: 'write_failed' });
    assert.equal(h.ctl.view().autoCheck, true);
    assert.deepEqual(h.timers.delays(), [FIRST_CHECK_DELAY_MS]);
  });

  it('no automatic check while downloading, waiting or installing (FR-PKG-20)', async () => {
    const h = await readyHarness();
    h.session.free = false;
    await h.ctl.run({ action: 'install' });
    assert.equal(h.ctl.view().state, 'waiting');
    const requests = h.port.calls.filter((c) => c.startsWith('json')).length;
    assert.deepEqual(await h.ctl.check('interval'), { ok: false, code: 'busy' });
    assert.equal(h.port.calls.filter((c) => c.startsWith('json')).length, requests);
    assert.deepEqual(h.timers.delays(), [CHECK_INTERVAL_MS]);
  });
});

describe('check and notice (FR-PKG-22, 23, 31, 32, 38)', () => {
  it('a greater version is available, nothing downloaded (FR-PKG-24)', async () => {
    const h = make();
    await h.ctl.check('startup');
    assert.deepEqual(h.ctl.view(), {
      state: 'available',
      current: '0.2.0',
      latest: '0.2.1',
      percent: null,
      error: null,
      autoCheck: true,
      canInstall: true,
      unseen: true,
    });
    assert.deepEqual(h.port.calls, [`json ${LATEST_RELEASE_URL}`]);
  });

  it('same, smaller or another-format version: up to date', async () => {
    for (const json of [releaseJson('0.2.0'), releaseJson('0.1.9'), { ...releaseJson('0.2.1'), tag_name: 'v0.3.0-beta' }]) {
      const h = make();
      h.port.json = { ok: true, value: json };
      assert.deepEqual(await h.ctl.check('manual'), { ok: true });
      assert.equal(h.ctl.view().state, 'up-to-date');
      assert.equal(h.logs.find((l) => l.event === 'update_check')?.fields.outcome, 'none');
    }
  });

  it('an automatic failure only goes to the log; the screen keeps what it had (FR-PKG-31, crit. 14)', async () => {
    const h = make();
    await h.ctl.check('startup');
    h.port.json = { ok: false, code: 'offline' };
    assert.deepEqual(await h.ctl.check('interval'), { ok: false, code: 'offline' });
    assert.equal(h.ctl.view().state, 'available');
    assert.equal(h.ctl.view().error, null);
    assert.deepEqual(h.logs.find((l) => l.event === 'update_failed')?.fields, { phase: 'check', code: 'offline' });
  });

  it('"Procurar agora" shows checking, then its error with the HTTP status in the log only', async () => {
    const h = make();
    h.port.json = { ok: false, code: 'rate_limited', status: 403 };
    const states: string[] = [];
    const ctl = new UpdateController({ ...makeDeps(h), onChange: () => states.push(ctl.view().state) });
    assert.deepEqual(await ctl.check('manual'), { ok: false, code: 'rate_limited' });
    assert.deepEqual(states, ['checking', 'error']);
    assert.deepEqual(ctl.view().error, { phase: 'check', code: 'rate_limited' });
    assert.deepEqual(h.logs.find((l) => l.event === 'update_failed')?.fields, { phase: 'check', code: 'rate_limited', status: 403 });
  });

  it('an invalid Release is invalid_release and nothing is downloaded (crit. 16)', async () => {
    const h = make();
    h.port.json = { ok: true, value: { ...releaseJson('0.2.1'), draft: true } };
    assert.deepEqual(await h.ctl.check('manual'), { ok: false, code: 'invalid_release' });
    assert.deepEqual(h.port.calls, [`json ${LATEST_RELEASE_URL}`]);
  });

  it('skip: writes skippedVersion, hides the notice; automatic checks stay quiet, "Procurar agora" ignores it (crit. 4, 6)', async () => {
    const h = make();
    await h.ctl.check('startup');
    assert.deepEqual(await h.ctl.run({ action: 'skip' }), { ok: true });
    assert.deepEqual(h.writes.at(-1), { version: 1, updates: { skippedVersion: '0.2.1' } });
    assert.equal(h.ctl.view().state, 'skipped');
    await h.ctl.check('interval');
    assert.equal(h.ctl.view().state, 'skipped');
    assert.equal(h.logs.filter((l) => l.event === 'update_check').at(-1)?.fields.outcome, 'skipped');
    await h.ctl.check('manual');
    assert.equal(h.ctl.view().state, 'available');
    // A greater version than the skipped one notifies again.
    const later = make({ skippedVersion: '0.2.1' });
    later.port.json = { ok: true, value: releaseJson('0.2.2') };
    await later.ctl.check('interval');
    assert.equal(later.ctl.view().latest, '0.2.2');
    assert.equal(later.ctl.view().state, 'available');
  });

  it('a newer Release while one is downloaded deletes it and offers the newer one', async () => {
    const h = await readyHarness();
    await h.ctl.check('interval');
    assert.equal(h.ctl.view().state, 'ready'); // same version: kept
    h.port.json = { ok: true, value: releaseJson('0.2.2') };
    await h.ctl.check('interval');
    assert.equal(h.ctl.view().state, 'available');
    assert.equal(h.ctl.view().latest, '0.2.2');
    assert.equal(h.port.calls.at(-1), 'discard');
  });
});

describe('download (FR-PKG-25, FR-PKG-26)', () => {
  it('sums, then the installer with integer percent pushed only when it changes, then ready (crit. 8)', async () => {
    const h = make();
    await h.ctl.check('manual');
    const percents: (number | null)[] = [];
    const ctl = h.ctl;
    h.events.length = 0;
    const seen = new UpdateController({ ...makeDeps(h), onChange: () => percents.push(seen.view().percent) });
    await seen.check('manual');
    percents.length = 0;
    assert.deepEqual(await seen.run({ action: 'download' }), { ok: true });
    assert.deepEqual(percents, [0, 10, 25, 100, null]);
    assert.equal(seen.view().state, 'ready');
    assert.ok(h.port.calls.includes(`text ${assetUrl('v0.2.1', SUMS_NAME)}`));
    assert.ok(h.port.calls.includes(`download ${assetUrl('v0.2.1', WIN_INSTALLER_NAME)}`));
    assert.equal(h.port.calls.at(-1), 'commit');
    assert.deepEqual(h.logs.find((l) => l.event === 'update_download')?.fields, { outcome: 'ok', ms: 0, bytes: SIZE });
    assert.equal(ctl.view().state, 'available');
  });

  it('a hash that does not match deletes the file and runs nothing (crit. 9)', async () => {
    const h = make();
    h.port.downloaded = { ok: true, sha256: 'd'.repeat(64), bytes: SIZE };
    await h.ctl.check('manual');
    assert.deepEqual(await h.ctl.run({ action: 'download' }), { ok: false, code: 'checksum' });
    assert.deepEqual(h.ctl.view().error, { phase: 'download', code: 'checksum' });
    assert.ok(h.port.calls.includes('discard'));
    assert.ok(!h.port.calls.includes('commit'));
    assert.ok(!h.port.calls.includes('launch'));
    // "Tentar de novo" downloads again.
    h.port.downloaded = { ok: true, sha256: HASH, bytes: SIZE };
    assert.equal(h.ctl.allows({ action: 'download' }), true);
    await h.ctl.run({ action: 'download' });
    assert.equal(h.ctl.view().state, 'ready');
  });

  it('missing line in SHA256SUMS.txt, network or disk failure: visible error, file deleted', async () => {
    for (const [setup, code] of [
      [(p: FakePort) => (p.sums = { ok: true, value: `${HASH}  other.exe` }), 'invalid_release'],
      [(p: FakePort) => (p.sums = { ok: false, code: 'not_found', status: 404 }), 'not_found'],
      [(p: FakePort) => (p.downloaded = { ok: false, code: 'offline' }), 'offline'],
      [(p: FakePort) => (p.commitOk = false), 'write_failed'],
    ] as const) {
      const h = make();
      setup(h.port);
      await h.ctl.check('manual');
      assert.deepEqual(await h.ctl.run({ action: 'download' }), { ok: false, code });
      assert.equal(h.ctl.view().state, 'error');
      assert.ok(h.port.calls.includes('discard'), code);
    }
  });
});

describe('install (FR-PKG-27…29; RISK-068, RISK-069)', () => {
  it('session free: checks the hash again, shuts down, then starts the silent installer that reopens (crit. 10)', async () => {
    const h = await readyHarness();
    h.events.length = 0;
    assert.deepEqual(await h.ctl.run({ action: 'install' }), { ok: true });
    assert.deepEqual(h.port.calls.slice(-2), ['hash', 'launch']);
    assert.deepEqual(h.port.launches, [[...RESTART_INSTALLER_ARGS]]);
    assert.deepEqual(RESTART_INSTALLER_ARGS, ['--updated', '/S', '--force-run']);
    assert.deepEqual(h.events.filter((e) => e !== 'change'), ['shutdown', 'exit']);
    assert.deepEqual(h.logs.find((l) => l.event === 'update_install')?.fields, { mode: 'restart', from: '0.2.0', to: '0.2.1' });
  });

  it('session busy: waits, and installs only when the session update finds it free (crit. 11)', async () => {
    const h = await readyHarness();
    h.session.free = false;
    await h.ctl.run({ action: 'install' });
    assert.equal(h.ctl.view().state, 'waiting');
    assert.ok(!h.port.calls.includes('launch'));
    h.ctl.onSessionUpdate(); // the queued hotkey started a new dictation: still busy
    await settle();
    assert.ok(!h.port.calls.includes('launch'));
    h.session.free = true;
    h.ctl.onSessionUpdate();
    await settle();
    assert.deepEqual(h.port.launches, [[...RESTART_INSTALLER_ARGS]]);
  });

  it('a dictation that starts during the last hash check still wins', async () => {
    const h = await readyHarness();
    const port = h.port;
    port.hashInstaller = () => {
      h.session.free = false;
      return Promise.resolve(HASH);
    };
    await h.ctl.run({ action: 'install' });
    assert.equal(h.ctl.view().state, 'waiting');
    assert.ok(!h.events.includes('shutdown'));
  });

  it('the file changed on disk: deleted, error, the app stays open', async () => {
    const h = await readyHarness();
    h.port.onDisk = 'e'.repeat(64);
    assert.deepEqual(await h.ctl.run({ action: 'install' }), { ok: false, code: 'checksum' });
    assert.deepEqual(h.ctl.view().error, { phase: 'install', code: 'checksum' });
    assert.ok(!h.events.includes('shutdown') && !h.events.includes('exit'));
    assert.ok(!h.port.calls.includes('launch'));
  });

  it('the installer does not start: spawn_failed, the app opens again', async () => {
    const h = await readyHarness();
    h.port.launchOk = false;
    assert.deepEqual(await h.ctl.run({ action: 'install' }), { ok: false, code: 'spawn_failed' });
    assert.deepEqual(h.events.filter((e) => e !== 'change'), ['shutdown', 'relaunch', 'exit']);
    assert.deepEqual(h.logs.find((l) => l.event === 'update_failed')?.fields, { phase: 'install', code: 'spawn_failed' });
  });

  it('"Sair" with an installer ready installs without reopening; without one, readyToInstall is false (crit. 12)', async () => {
    const plain = make();
    assert.equal(plain.ctl.readyToInstall(), false);
    const h = await readyHarness();
    assert.equal(h.ctl.readyToInstall(), true);
    h.session.free = false; // the person asked to quit: the session does not hold it
    await h.ctl.install('on_quit');
    assert.deepEqual(h.port.launches, [[...QUIT_INSTALLER_ARGS]]);
    assert.deepEqual(h.events.filter((e) => e !== 'change'), ['shutdown', 'exit']);
    assert.equal(h.logs.find((l) => l.event === 'update_install')?.fields.mode, 'on_quit');
  });

  it('"Sair" with a file that no longer matches: just leaves', async () => {
    const h = await readyHarness();
    h.port.onDisk = null;
    await h.ctl.install('on_quit');
    assert.deepEqual(h.port.launches, []);
    assert.deepEqual(h.events.filter((e) => e !== 'change'), ['shutdown', 'exit']);
  });
});

describe('macOS, actions and log (FR-PKG-30, 33, 34)', () => {
  it('macOS: a Release without the .dmg (Mac build did not come out, D21) is "up to date", never an error or a notice', async () => {
    const notices: string[] = [];
    const h = make({ platform: 'darwin', notify: (v) => (notices.push(v), true) });
    const json = releaseJson('0.2.1');
    h.port.json = { ok: true, value: { ...json, assets: json.assets.filter((x) => x.name !== MAC_IMAGE_NAME) } };
    await h.ctl.check('startup');
    assert.equal(h.ctl.view().state, 'up-to-date');
    assert.equal(h.ctl.view().unseen, false);
    assert.deepEqual(notices, []);
  });

  it('macOS: never download or install; "Abrir página de download" opens the fixed page (crit. 13)', async () => {
    const h = make({ platform: 'darwin' });
    h.port.json = { ok: true, value: { ...releaseJson('0.2.1'), assets: releaseJson('0.2.1').assets.slice(1) } };
    await h.ctl.check('manual');
    assert.equal(h.ctl.view().state, 'available');
    assert.equal(h.ctl.view().canInstall, false);
    assert.equal(h.ctl.allows({ action: 'download' }), false);
    assert.equal(h.ctl.allows({ action: 'install' }), false);
    assert.equal(h.ctl.allows({ action: 'open-release' }), true);
    await h.ctl.run({ action: 'open-release' });
    assert.ok(h.port.calls.includes('open'));
    assert.equal(h.ctl.readyToInstall(), false);
  });

  it('Windows: no open-release; actions out of their state are not allowed', async () => {
    const h = make();
    assert.equal(h.ctl.allows({ action: 'download' }), false);
    assert.equal(h.ctl.allows({ action: 'install' }), false);
    assert.equal(h.ctl.allows({ action: 'skip' }), false);
    await h.ctl.check('manual');
    assert.equal(h.ctl.allows({ action: 'open-release' }), false);
    assert.equal(h.ctl.allows({ action: 'download' }), true);
  });

  it('the log carries only versions, phases, times, bytes and codes (crit. 17)', async () => {
    const h = await readyHarness();
    h.port.onDisk = null;
    await h.ctl.run({ action: 'install' });
    for (const { event, fields } of h.logs) {
      assert.match(event, /^update_/);
      for (const value of Object.values(fields)) {
        assert.ok(typeof value !== 'string' || /^[a-z_]+$|^\d+\.\d+\.\d+$/.test(value), `${event}: ${String(value)}`);
      }
    }
  });
});

describe('tray item (FR-PKG-23, 25, 26, 28)', () => {
  const t = stringsFor('win32');
  const view = (state: string, extra: object = {}) =>
    ({ state, current: '0.2.0', latest: '0.2.1', percent: null, error: null, autoCheck: true, canInstall: true, unseen: false, ...extra }) as never;

  it('a label per state, clickable only with something to do', () => {
    assert.deepEqual(trayUpdateItem(view('available'), t), { label: 'Baixar e instalar a versão 0.2.1', action: 'download', isNew: false });
    assert.deepEqual(trayUpdateItem(view('available', { canInstall: false }), stringsFor('darwin')), {
      label: 'Abrir página de download (versão 0.2.1)',
      action: 'open-release',
      isNew: false,
    });
    assert.deepEqual(trayUpdateItem(view('downloading', { percent: 48 }), t), { label: 'Baixando atualização… 48%', action: null, isNew: false });
    assert.deepEqual(trayUpdateItem(view('ready'), t), { label: 'Reiniciar e atualizar', action: 'install', isNew: false });
    assert.deepEqual(trayUpdateItem(view('waiting'), t), { label: 'Atualiza assim que o ditado terminar', action: null, isNew: false });
    for (const state of ['disabled', 'idle', 'checking', 'up-to-date', 'skipped', 'error']) assert.equal(trayUpdateItem(view(state), t), null);
  });

  it('not seen yet (D19): "Novo — " before the label, and isNew for the tooltip', () => {
    assert.deepEqual(trayUpdateItem(view('available', { unseen: true }), t), {
      label: 'Novo — Baixar e instalar a versão 0.2.1',
      action: 'download',
      isNew: true,
    });
  });
});

describe('system notification and "seen" (D19; FR-PKG-42…46; TEST-060)', () => {
  function noticeHarness(overrides: Partial<UpdateControllerDeps> = {}) {
    const notices: string[] = [];
    const h = make({ notify: (version) => (notices.push(version), true), ...overrides });
    return { ...h, notices };
  }

  it('a version found by itself is notified once, and notifiedVersion is written', async () => {
    const h = noticeHarness();
    await h.ctl.check('startup');
    assert.deepEqual(h.notices, ['0.2.1']);
    assert.deepEqual(h.writes.at(-1), { version: 1, updates: { notifiedVersion: '0.2.1' } });
    assert.deepEqual(h.logs.find((l) => l.event === 'update_notified')?.fields, { version: '0.2.1', shown: true });
    await h.ctl.check('interval');
    await h.ctl.check('interval');
    assert.deepEqual(h.notices, ['0.2.1']);
  });

  it('a version already notified in an earlier run is not notified again; a newer one is', async () => {
    const h = noticeHarness({ notifiedVersion: '0.2.1' });
    await h.ctl.check('startup');
    assert.deepEqual(h.notices, []);
    h.port.json = { ok: true, value: releaseJson('0.2.2') };
    await h.ctl.check('interval');
    assert.deepEqual(h.notices, ['0.2.2']);
  });

  it('a failed write never repeats the notification in the same run', async () => {
    const h = noticeHarness({ writer: { update: () => Promise.resolve({ ok: false, reason: 'write_failed', name: 'EPERM' }) } });
    await h.ctl.check('startup');
    await h.ctl.check('interval');
    assert.deepEqual(h.notices, ['0.2.1']);
  });

  it('"Procurar agora" never notifies: the person is looking at the window', async () => {
    const h = noticeHarness();
    await h.ctl.check('manual');
    assert.deepEqual(h.notices, []);
  });

  it('never during a dictation: waits for the session to be free (FR-PKG-43)', async () => {
    const h = noticeHarness();
    h.session.free = false;
    await h.ctl.check('startup');
    assert.deepEqual(h.notices, []);
    h.ctl.onSessionUpdate();
    assert.deepEqual(h.notices, []);
    h.session.free = true;
    h.ctl.onSessionUpdate();
    assert.deepEqual(h.notices, ['0.2.1']);
    h.ctl.onSessionUpdate();
    assert.deepEqual(h.notices, ['0.2.1']);
  });

  it('a pending notice is dropped when the version stops being offered (skipped, or no longer newer)', async () => {
    const h = noticeHarness();
    h.session.free = false;
    await h.ctl.check('startup');
    await h.ctl.run({ action: 'skip' });
    h.session.free = true;
    h.ctl.onSessionUpdate();
    assert.deepEqual(h.notices, []);
  });

  it('a skipped version is never notified, nor in the unpackaged app', async () => {
    const skipped = noticeHarness({ skippedVersion: '0.2.1' });
    await skipped.ctl.check('startup');
    assert.deepEqual(skipped.notices, []);
    const dev = noticeHarness({ packaged: false });
    dev.ctl.start();
    await dev.ctl.check('startup');
    assert.deepEqual(dev.notices, []);
  });

  it('unseen until the window shows it; "seen" writes seenVersion and the badge goes, the card stays', async () => {
    const h = noticeHarness();
    await h.ctl.check('startup');
    assert.equal(h.ctl.view().unseen, true);
    assert.equal(h.ctl.allows({ action: 'seen' }), true);
    assert.deepEqual(await h.ctl.run({ action: 'seen' }), { ok: true });
    assert.equal(h.ctl.view().unseen, false);
    assert.equal(h.ctl.view().state, 'available');
    assert.deepEqual(h.writes.at(-1)?.updates, { notifiedVersion: '0.2.1', seenVersion: '0.2.1' });
    const writes = h.writes.length;
    await h.ctl.run({ action: 'seen' });
    assert.equal(h.writes.length, writes, 'seen twice writes once');
  });

  it('a version seen in an earlier run starts seen; a newer one is unseen again', async () => {
    const h = noticeHarness({ seenVersion: '0.2.1' });
    await h.ctl.check('startup');
    assert.equal(h.ctl.view().unseen, false);
    h.port.json = { ok: true, value: releaseJson('0.2.2') };
    await h.ctl.check('interval');
    assert.equal(h.ctl.view().unseen, true);
  });

  it('acting on the version (download, here or in the tray) is seeing it', async () => {
    const h = noticeHarness();
    await h.ctl.check('startup');
    await h.ctl.run({ action: 'download' });
    assert.equal(h.ctl.view().unseen, false);
  });

  it('nothing offered: unseen is false and "seen" changes nothing', async () => {
    const h = noticeHarness();
    assert.equal(h.ctl.view().unseen, false);
    assert.deepEqual(await h.ctl.run({ action: 'seen' }), { ok: true });
    assert.deepEqual(h.writes, []);
  });
});

/** The deps of a harness, to build a second controller that records something else in onChange. */
function makeDeps(h: Harness): UpdateControllerDeps {
  const log = (event: string, fields: LogFields = {}) => h.logs.push({ event, fields });
  return {
    port: h.port,
    platform: 'win32',
    packaged: true,
    currentVersion: '0.2.0',
    autoCheck: true,
    skippedVersion: null,
    writer: { update: () => Promise.resolve({ ok: true }) },
    log: { info: log, warn: log, error: log },
    isSessionFree: () => h.session.free,
    shutdown: () => h.events.push('shutdown'),
    exit: () => h.events.push('exit'),
    relaunch: () => h.events.push('relaunch'),
    onChange: () => undefined,
    now: () => 0,
    timers: h.timers,
  };
}
