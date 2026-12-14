// Touch Speaker — main process entry point.
import {
  app,
  clipboard,
  ipcMain,
  Menu,
  nativeTheme,
  Notification,
  safeStorage,
  session as electronSession,
  shell,
  systemPreferences,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
} from 'electron';
import * as path from 'node:path';
import {
  type AppStatus,
  Channel,
  type GroqKeyResult,
  type HotkeyCaptureStartResult,
  type HotkeySetResult,
  type MicrophoneSetResult,
  type MicrophoneView,
  type MicTestStartResult,
  type OnboardingFinishResult,
  type PermissionsView,
  type RecorderErrorCode,
  type RecorderErrorPayload,
  type RecorderResultPayload,
  type RecorderStartedPayload,
  type SettingsView,
  type ThemeResult,
} from '../shared/ipc';
import { ConfigWriter, loadConfig, withHotkey, withMicrophone, withOnboardingDone } from './config';
import { CredentialStore } from './credentials';
import { asDictionaryAddInput, asDictionaryIdInput } from './dictionary/ipc';
import { DictionaryService } from './dictionary/service';
import { asHistoryClearInput, asHistoryIdInput, asHistoryListInput, asRetentionInput } from './history/ipc';
import { historyLocation } from './history/paths';
import { HistoryService, openHistory } from './history/service';
import { DEFAULT_HOTKEY_TIMING, HotkeyController } from './hotkey';
import { TextInserter } from './insert/inserter';
import type { PasteDriver } from './insert/paste-driver';
import { type KeyboardHook, startKeyboardHook } from './keyboard';
import { asRecorderChunk, LiveCaptionController } from './live-caption';
import { HOTKEY_CODES, hotkeysFor, isHotkeyName } from './keys';
import { HotkeyCapture } from './hotkey-capture';
import { asMicTestStopInput, MicTestArbiter } from './mic-test';
import { asMicrophoneSetInput, DeviceLister, microphoneStatus } from './mic-status';
import { Logger } from './logger';
import { LoginItem } from './login-item';
import { MainWindow } from './main-window';
import {
  APP_LINKS,
  asAppearanceInput,
  asAppLinkInput,
  asGroqKeyInput,
  asHotkeySetInput,
  asLoginItemInput,
  asOnboardingFinishInput,
  asPermissionsOpenInput,
  asPermissionsRetryInput,
  asSettingsInput,
  asThemeInput,
  asUpdateActionInput,
  isEmptyPayload,
} from './main-window-ipc';
import { automaticDialogs, createPermissions } from './permissions';
import { PillWindow } from './pill-window';
import { COPY_ONLY_DRIVER, type HookState, pasteDriverFor, selectPlatform, shouldStartHook } from './platform';
import { IdentityRefiner } from './refine';
import { SessionController } from './session';
import { relaunchArgs, SettingsStore, shouldOpenOnboarding } from './settings';
import { ThemeSetting } from './theme-setting';
import { voiceCommandsFor } from './voice-commands';
import { AppearanceSetting } from './appearance-setting';
import { hotkeyNames, mainWindowStrings, strings } from './strings';
import { GroqTranscriber } from './transcribe/groq';
import { AppTray } from './tray';
import { trayUpdateItem, UpdateController } from './update-controller';
import { createUpdatePort, UPDATES_DIR_NAME } from './update-port';

const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const RECORDER_ERROR_CODES: readonly RecorderErrorCode[] = ['mic_denied', 'mic_unavailable', 'recorder_failed'];

app.setName('Touch Speaker');
app.setPath('userData', path.join(app.getPath('appData'), 'Touch Speaker'));
app.setAppUserModelId('com.victoralves.touchspeaker');
// A 40 px pill does not need the GPU; software compositing saves memory (NFR-03).
app.disableHardwareAcceleration();

// frontend/.env is a development fallback for the Groq key (ADR-08): the packaged app never reads it.
// The key saved on screen (safeStorage) comes first — CredentialStore.
if (!app.isPackaged) {
  try {
    process.loadEnvFile(path.join(app.getAppPath(), '.env'));
  } catch {
    // No .env: the key comes from the screen, or dictation shows "no_api_key".
  }
}

if (!app.requestSingleInstanceLock()) {
  // Same userData, same lock: an open installed app takes this run and shows its own (older) window. Say so in dev.
  if (!app.isPackaged) {
    console.error('Touch Speaker já está aberto (talvez o app instalado): esta execução foi encerrada. Saia dele pela bandeja e rode de novo.');
  }
  app.quit();
} else {
  app.whenReady().then(main, (err: unknown) => {
    console.error('Touch Speaker failed to start', err);
    app.exit(1);
  });
}

// ---- IPC payload validation (renderer input is untrusted) ------------------------------------------

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function asStarted(p: unknown): RecorderStartedPayload | null {
  if (!isRecord(p) || typeof p.sessionId !== 'string' || typeof p.startedAt !== 'number') return null;
  // microfone-e-atalho D3: the chosen microphone was gone and the pill recorded with the default.
  return { sessionId: p.sessionId, startedAt: p.startedAt, ...(p.fallback === true ? { fallback: true } : {}) };
}

function toArrayBuffer(v: unknown): ArrayBuffer | null {
  if (v instanceof ArrayBuffer) return v;
  if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice().buffer;
  return null;
}

function asResult(p: unknown): RecorderResultPayload | null {
  if (!isRecord(p) || typeof p.sessionId !== 'string' || typeof p.mimeType !== 'string') return null;
  if (typeof p.durationMs !== 'number' || !Number.isFinite(p.durationMs) || p.durationMs < 0) return null;
  if (!p.mimeType.startsWith('audio/')) return null;
  const audio = toArrayBuffer(p.audio);
  if (!audio || audio.byteLength > MAX_AUDIO_BYTES) return null;
  const result: RecorderResultPayload = { sessionId: p.sessionId, audio, mimeType: p.mimeType, durationMs: p.durationMs };
  // Optional, from the pill's voice detection (spec ditado-por-voz §4.7): anything malformed is just left out.
  if (typeof p.speechEndMs === 'number' && Number.isFinite(p.speechEndMs) && p.speechEndMs >= 0) result.speechEndMs = p.speechEndMs;
  if (p.autoStop === 'silence' || p.autoStop === 'nothing_heard') result.autoStop = p.autoStop;
  return result;
}

function asError(p: unknown): RecorderErrorPayload | null {
  if (!isRecord(p) || typeof p.sessionId !== 'string') return null;
  const code = RECORDER_ERROR_CODES.find((c) => c === p.code);
  return code ? { sessionId: p.sessionId, code } : null;
}

// ---- App --------------------------------------------------------------------------------------------

async function main(): Promise<void> {
  // Windows or macOS; anything else stops here with a clear error (spec distribuicao-windows-macos, ADR-11).
  const profile = selectPlatform(process.platform);
  // macOS: a minimal app menu with the Edit roles, or ⌘V would not paste the Groq key in Configurações
  // (FR-MAC-12). Windows: no menu, as before.
  Menu.setApplicationMenu(profile.editMenu ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]) : null);
  // macOS: menu bar only (FR-MAC-08). The packaged app already has LSUIElement; this covers npm run dev.
  if (profile.hideDock) app.dock?.hide();
  const userData = app.getPath('userData');
  const log = new Logger(path.join(userData, 'logs'));
  const { config, created: configCreated } = loadConfig(userData, (field) => log.warn('config_invalid_field', { field }));
  const distDir = path.join(app.getAppPath(), 'dist');
  // The first-run guide (spec primeira-execucao): decided here, before the hook starts, because on macOS it also holds
  // the system dialogs until its permissions step (FR-UI-113). Only argv of this launch counts, never second-instance.
  const guide = shouldOpenOnboarding(configCreated, process.argv, config.onboardingDone);
  let onboardingDone = config.onboardingDone;
  let deferDialogs = guide !== null;
  // Every relaunch drops --onboarding-resume; only the permissions step of an unfinished guide adds it (FR-UI-122).
  const relaunch = (resume = false) => app.relaunch({ args: relaunchArgs(process.argv, resume) });
  // The theme choice drives every window, the pill included, through prefers-color-scheme, and the native
  // title bar (FR-UI-39) — applied here, before any window exists, so nothing paints in the other theme. The
  // tray keeps following the taskbar: on Windows shouldUseDarkColorsForSystemIntegratedUI ignores themeSource.
  const configWriter = new ConfigWriter(userData);
  const theme = new ThemeSetting({
    inUse: config.theme,
    writer: configWriter,
    apply: (value) => {
      nativeTheme.themeSource = value;
    },
    log,
  });
  // Accent, corners, text and density of the main window and the two colours of the pill (aparencia-personalizavel):
  // main keeps the choice; the window paints itself and the pill gets its colours in each pill:state.
  const appearance = new AppearanceSetting({ inUse: config.appearance, writer: configWriter, log });

  // Hardening for every web contents (docs/Security-Guide.md §9).
  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    contents.on('will-navigate', (event) => event.preventDefault());
  });

  // Windows: the pill goes to the monitor of the window in focus; win32.ts is required on first use only, so
  // it is never loaded on macOS (there the pill keeps following the mouse).
  const foregroundWindowRect =
    profile.platform === 'win32'
      ? () => (require('./insert/win32') as typeof import('./insert/win32')).foregroundWindowRect()
      : null;
  const pill = new PillWindow(
    distDir,
    config.pill.position,
    !app.isPackaged,
    profile.pillOverFullScreen,
    foregroundWindowRect,
    config.liveCaption, // spec legenda-ao-vivo: a taller window, room for two caption lines
  );
  // Renderer diagnostics. The pill never logs user content, so its console is safe to keep.
  pill.webContents.on('console-message', (details) => {
    if (details.level === 'error' || details.level === 'warning') {
      log.warn('pill_console', { level: details.level, message: details.message.slice(0, 300), line: details.lineNumber });
    }
  });
  pill.webContents.on('render-process-gone', (_event, details) => log.error('pill_renderer_gone', { reason: details.reason }));

  // Microphone only, only for the pill (docs/Security-Guide.md §5). The main window never gets it.
  const ses = electronSession.defaultSession;
  ses.setPermissionRequestHandler((contents, permission, callback, details) => {
    const mediaTypes = 'mediaTypes' in details ? (details.mediaTypes ?? []) : [];
    const audioOnly = mediaTypes.length > 0 && mediaTypes.every((t) => t === 'audio');
    callback(contents === pill.webContents && permission === 'media' && audioOnly);
  });
  ses.setPermissionCheckHandler((contents, permission) => contents === pill.webContents && permission === 'media');

  await pill.load(distDir);

  // The permissions of the system (macOS: Accessibility and Microphone). Only states are read; fixed URLs.
  const permissions = createPermissions(profile.platform, {
    isTrustedAccessibilityClient: (prompt) => systemPreferences.isTrustedAccessibilityClient(prompt),
    getMediaAccessStatus: (media) => systemPreferences.getMediaAccessStatus(media),
    askForMediaAccess: (media) => systemPreferences.askForMediaAccess(media),
    openExternal: (url) => shell.openExternal(url),
  });

  // The paste of this system, loaded lazily: the Windows libraries are never opened on macOS (FR-MAC-01).
  let selfElevated = false;
  let pasteDriver: PasteDriver = COPY_ONLY_DRIVER;
  try {
    pasteDriver = pasteDriverFor(profile, {
      win32: () => {
        const { createWin32PasteDriver } = require('./insert/win32-driver') as typeof import('./insert/win32-driver');
        const driver = createWin32PasteDriver();
        selfElevated = driver.selfElevated;
        return driver;
      },
      darwin: () => {
        const { createMacPasteDriver } = require('./insert/darwin') as typeof import('./insert/darwin');
        return createMacPasteDriver(() => permissions.accessibility() === 'granted');
      },
    });
  } catch (err) {
    log.error(profile.platform === 'win32' ? 'win32_unavailable' : 'paste_driver_unavailable', {
      name: err instanceof Error ? err.name : 'unknown',
    });
  }

  // The Groq key (ADR-08): groq-key.bin through safeStorage, else the .env (unpackaged only), else none.
  // safeStorage is only usable after `ready`, which is why the store is built here.
  const credentials = new CredentialStore({
    dir: userData,
    cipher: {
      isAvailable: () => safeStorage.isEncryptionAvailable(),
      encrypt: (plain) => safeStorage.encryptString(plain),
      decrypt: (data) => safeStorage.decryptString(data),
    },
    envKey: process.env.GROQ_API_KEY,
    packaged: app.isPackaged,
  });
  const keyLoad = credentials.load();
  if (keyLoad.state === 'unreadable') log.warn('groq_key_unreadable', { reason: keyLoad.unreadableReason ?? 'unknown' });

  const transcriber = new GroqTranscriber({ getApiKey: () => credentials.current(), model: config.transcription.model });
  // Spec legenda-ao-vivo (ADR-14): only with the option on, read at startup (D15).
  const liveCaption = config.liveCaption ? new LiveCaptionController({ transcriber, language: config.language, log }) : undefined;

  const mainWindow = new MainWindow({
    distDir,
    allowDevTools: !app.isPackaged,
    log,
    // microfone-e-atalho FR-UI-78, FR-UI-92: the change mode ends on blur, hide or close; the test on hide or close.
    onAway: (reason) => {
      hotkeyCapture.cancel(reason === 'blur' ? 'blur' : 'closed');
      if (reason !== 'blur') micTest.interrupt('window');
      // The guide is gone with the window: the dialogs go back to how they always were (FR-UI-113).
      if (reason === 'closed') deferDialogs = false;
    },
  });
  const settings = new SettingsStore({ dir: userData, inUse: config, writer: configWriter });
  const loginItem = new LoginItem(app);

  // The dictation history (spec historico): SQLite in %LOCALAPPDATA%\Touch Speaker (never the Roaming folder),
  // opened before the session. If it does not open, dictation works exactly as before (FR-HIST-16).
  const historyStore = openHistory({
    location: historyLocation({ platform: process.platform, env: process.env, appData: app.getPath('appData') }),
    migrationsDir: path.join(distDir, 'database', 'local'),
    retentionDays: config.history.retentionDays,
    log,
  });
  const history = new HistoryService({
    store: historyStore,
    retentionDays: config.history.retentionDays,
    writer: configWriter,
    clipboard: { writeText: (text) => clipboard.writeText(text) },
    notify: (reason) => mainWindow.send(Channel.HistoryChanged, { reason }),
    log,
  });
  // The personal dictionary (spec dicionario-pessoal): the same database and connection; no database, no dictionary
  // (FR-VOCAB-11). Its pairs live in memory, so a change counts from the next dictation (D13).
  const dictionary = new DictionaryService({ store: historyStore?.dictionary ?? null, log });

  let tray: AppTray | null = null;
  let hotkey: HotkeyController | null = null;
  let recording = false;
  let keyboardHook = false;
  let quitting = false;

  // The update of the installed app (spec atualizacao-automatica, ADR-15): packaged only (FR-PKG-21). The folder sits
  // next to the history, in the Local profile — never the Roaming one; without it, downloads fail (FR-PKG-39).
  let updateNotice: Notification | null = null;
  const updatesHome = historyLocation({ platform: process.platform, env: process.env, appData: app.getPath('appData') });
  const updates = new UpdateController({
    port: createUpdatePort({
      dir: updatesHome.ok ? path.join(updatesHome.dir, UPDATES_DIR_NAME) : null,
      openExternal: (url) => shell.openExternal(url),
    }),
    platform: profile.platform,
    packaged: app.isPackaged,
    currentVersion: app.getVersion(),
    autoCheck: config.updates.autoCheck,
    skippedVersion: config.updates.skippedVersion,
    notifiedVersion: config.updates.notifiedVersion,
    seenVersion: config.updates.seenVersion,
    // D19: the system notification of a version found by itself; a click opens the window on Início, where its card is.
    notify: (version) => {
      if (!Notification.isSupported()) return false;
      const notice = new Notification({ title: strings.updateNoticeTitle, body: strings.updateNoticeBody(version) });
      notice.on('click', () => {
        mainWindow.show('update_notification');
        mainWindow.send(Channel.UpdateReveal, null);
      });
      notice.on('close', () => {
        if (updateNotice === notice) updateNotice = null;
      });
      updateNotice = notice; // held, so the click still reaches it after a garbage collection
      notice.show();
      return true;
    },
    writer: configWriter,
    log,
    isSessionFree: () => session.phase() === 'idle' && !session.isInserting(),
    shutdown: () => shutdownAll(),
    exit: () => {
      quitting = true;
      app.quit();
    },
    relaunch: () => relaunch(),
    onChange: () => {
      pushStatus();
      renderTrayUpdate();
    },
  });
  const renderTrayUpdate = () => {
    const item = trayUpdateItem(updates.view(), strings);
    const action = item?.action ?? null;
    tray?.setUpdateItem(item && { label: item.label, onClick: action ? () => void updates.run({ action }) : null, isNew: item.isNew });
  };

  // What the main window shows on Início (spec janela-principal §10). Never the key itself (FR-UI-22).
  const buildStatus = (): AppStatus => {
    const keyName = hotkeyNames[config.hotkey];
    return {
      groqKey: credentials.state(),
      encryptionAvailable: safeStorage.isEncryptionAvailable(),
      version: app.getVersion(),
      packaged: app.isPackaged,
      keyboardHook,
      recording,
      hotkey: config.hotkey,
      holdThresholdMs: config.holdThresholdMs,
      howTo: [strings.homeHold(keyName, config.holdThresholdMs), strings.homeTap(keyName), strings.homeEsc],
      microphone: config.microphoneDeviceId !== null ? 'custom' : 'default',
      theme: theme.current(),
      appearance: appearance.current(),
      update: updates.view(),
      onboardingDone,
    };
  };
  // The permissions panel of macOS (distribuicao-windows-macos D14; primeira-execucao D7): states only, main → window.
  // On Windows it carries the platform, which the guide needs to know whether it has 6 or 7 steps.
  const permissionsView = (): PermissionsView => ({
    platform: profile.platform,
    accessibility: permissions.accessibility(),
    microphone: permissions.microphone(),
    keyboardHook,
    needsRelaunch: profile.platform === 'darwin' && hookState !== 'ok' && retryFailed,
  });
  const pushStatus = () => {
    mainWindow.send(Channel.AppStatus, buildStatus());
    mainWindow.send(Channel.PermissionsState, permissionsView());
  };

  const session = new SessionController({
    config,
    transcriber,
    refiner: new IdentityRefiner(),
    inserter: new TextInserter({
      isHotkeyDown: () => hotkey?.isHotkeyDown() ?? false,
      setInserting: (value) => session.setInserting(value),
      driver: pasteDriver,
      onBlocked: (reason) => {
        if (reason === 'secure_input') log.info('secure_input_active');
        else if (reason === 'no_accessibility') log.warn('accessibility_missing', { at: 'paste' });
      },
    }),
    // Every return of the session to idle updates the pill, so this is where the hotkey hears of it and starts
    // a press queued while busy. Deferred: a start inside setState would re-enter the session mid-method.
    pill: {
      setState: (state) => {
        pill.setState(state);
        setImmediate(() => {
          hotkey?.onSessionUpdate();
          // After the queued hotkey had its turn: a pending "Reiniciar e atualizar" goes on only if still free (FR-PKG-28).
          updates.onSessionUpdate();
        });
      },
      send: (channel, payload) => pill.send(channel, payload),
    },
    log,
    history,
    dictionary,
    pillAppearance: () => appearance.pill(),
    // Spec pontuacao-por-voz: only with voiceCommands on and language pt, read at startup (D9).
    textCommands: voiceCommandsFor(config),
    ...(liveCaption ? { liveCaption } : {}),
    // The window only observes the session; SessionController stays the single owner of its state.
    onRecordingChange: (value) => {
      recording = value;
      tray?.setRecording(value);
      pushStatus();
      // microfone-e-atalho D12: mic-test:stop reaches the pill before this dictation's recorder:start (same queue).
      if (value) micTest.interrupt('dictation');
    },
  });

  hotkey = new HotkeyController(session, {
    holdThresholdMs: config.holdThresholdMs,
    ...DEFAULT_HOTKEY_TIMING,
    now: Date.now,
  });

  // ---- Microphone test, microphone choice and hotkey change (spec microfone-e-atalho) -------------------
  // The test runs in the hidden pill and only its level comes back (D1, FR-UI-75); the list of microphones comes
  // from the pill too (RISK-079). The change mode of the hotkey is opened by the window and timed here (RISK-078).
  const isIdle = () => session.phase() === 'idle' && !session.isInserting();
  const micTest = new MicTestArbiter({
    isIdle,
    toPill: (channel, payload) => pill.send(channel, payload),
    toWindow: (channel, payload) => mainWindow.send(channel, payload),
    log,
  });
  const microphones = new DeviceLister({ toPill: (channel, payload) => pill.send(channel, payload) });
  let keyboard: KeyboardHook | null = null;
  const hotkeyCapture = new HotkeyCapture({
    emit: (event) => mainWindow.send(Channel.HotkeyCapture, event),
    done: (outcome, notAllowed) => {
      keyboard?.setCapture(null);
      log.info('hotkey_capture', { outcome, not_allowed: notAllowed });
    },
  });
  let devicesChangedAt = 0;

  const fromPill = (event: IpcMainEvent) => event.sender === pill.webContents;
  ipcMain.on(Channel.RecorderStarted, (event, payload: unknown) => {
    const p = fromPill(event) ? asStarted(payload) : null;
    if (!p) return;
    if (p.fallback) log.warn('microphone_fallback', { at: 'dictation' });
    session.onRecorderStarted(p);
  });
  ipcMain.on(Channel.MicTestLevel, (event, payload: unknown) => {
    if (fromPill(event)) micTest.onLevel(payload);
  });
  ipcMain.on(Channel.MicTestEnd, (event, payload: unknown) => {
    if (fromPill(event) && !micTest.onEnd(payload) && micTest.active()) log.warn('ipc_rejected', { channel: Channel.MicTestEnd });
  });
  ipcMain.on(Channel.MicDevicesResult, (event, payload: unknown) => {
    if (fromPill(event) && !microphones.onResult(payload)) log.warn('ipc_rejected', { channel: Channel.MicDevicesResult });
  });
  // devicechange: at most one per second reaches the window, which asks for the list again (FR-UI-83).
  ipcMain.on(Channel.MicDevicesChanged, (event) => {
    if (!fromPill(event) || Date.now() - devicesChangedAt < 1000) return;
    devicesChangedAt = Date.now();
    mainWindow.send(Channel.MicrophoneChanged, null);
  });
  ipcMain.on(Channel.RecorderResult, (event, payload: unknown) => {
    const p = fromPill(event) ? asResult(payload) : null;
    if (p) void session.onRecorderResult(p);
    else if (fromPill(event)) log.warn('ipc_rejected', { channel: Channel.RecorderResult });
  });
  ipcMain.on(Channel.RecorderError, (event, payload: unknown) => {
    const p = fromPill(event) ? asError(payload) : null;
    if (p) session.onRecorderError(p);
  });
  // Spec legenda-ao-vivo FR-DICT-53: sender, shape and size here; session and order in the session.
  ipcMain.on(Channel.RecorderChunk, (event, payload: unknown) => {
    const p = fromPill(event) ? asRecorderChunk(payload) : null;
    if ((p ? session.onRecorderChunk(p) : 'rejected') === 'rejected') log.warn('ipc_rejected', { channel: Channel.RecorderChunk });
  });

  // ---- The keyboard hook (FR-PKG-15, FR-MAC-02, FR-MAC-03) -----------------------------------------
  // On macOS it only starts once the app is a trusted Accessibility client: libuiohook would otherwise ask
  // the system again at every attempt. A hook that is not running shows in the tray / menu bar with
  // "Tentar de novo" (both systems) — never "pronto".
  let stopKeyboard: (() => void) | null = null;
  let hookState: HookState = 'unavailable';
  let retryFailed = false;
  const startHook = (trigger: 'startup' | 'retry' | 'activate'): HookState => {
    if (stopKeyboard) return hookState;
    if (!shouldStartHook(profile, permissions.accessibility() === 'granted')) {
      hookState = 'needs_accessibility';
      if (trigger === 'startup') log.warn('accessibility_missing', { at: 'startup' });
    } else {
      try {
        keyboard = startKeyboardHook(HOTKEY_CODES[config.hotkey], hotkey, profile.platform);
        stopKeyboard = keyboard.stop;
        hookState = 'ok';
      } catch (err) {
        log.error('keyboard_hook_unavailable', { name: err instanceof Error ? err.name : 'unknown' });
        hookState = 'unavailable';
      }
    }
    if (trigger !== 'startup') {
      log.info('hook_retry', { ok: hookState === 'ok', trigger });
      retryFailed = hookState !== 'ok';
    }
    keyboardHook = hookState === 'ok';
    tray?.setHookState(hookState, retryFailed);
    pushStatus();
    // FR-MAC-02, FR-MAC-04: the system's own dialogs — Accessibility once per launch (it also lists the app in the
    // settings), then Microphone, never both at once; held while the first-run guide is open (FR-UI-113).
    const dialogs = automaticDialogs({ platform: profile.platform, trigger, hook: hookState, microphone: permissions.microphone(), deferred: deferDialogs });
    if (dialogs.accessibility) permissions.promptAccessibility();
    if (dialogs.microphone) void permissions.requestMicrophone();
    return hookState;
  };
  startHook('startup');

  const shutdownAll = () => {
    session.shutdown();
    stopKeyboard?.();
    tray?.destroy();
    history.close();
  };
  const quit = () => {
    if (quitting) return;
    quitting = true;
    shutdownAll();
    app.quit();
  };
  // Only "Sair" of the tray installs a verified installer on the way out (FR-PKG-29); relaunches do not.
  const quitFromTray = () => {
    if (quitting) return;
    if (!updates.readyToInstall()) return quit();
    quitting = true;
    void updates.install('on_quit');
  };

  // ---- IPC main ⇄ main window (spec janela-principal §10, FR-UI-33) ---------------------------------
  // Registered once, here; every message is checked against the window open now. A message from anyone
  // else, or with a malformed payload, is dropped: logged as ipc_rejected (channel only) and the invoke
  // rejects. The Groq key is never logged nor sent back.

  const rejected = (channel: string): never => {
    log.warn('ipc_rejected', { channel });
    throw new Error('ipc_rejected');
  };
  const handleWindow = (channel: string, run: (args: unknown[]) => unknown): void => {
    ipcMain.handle(channel, (event: IpcMainInvokeEvent, ...args: unknown[]) =>
      mainWindow.isSender(event) ? run(args) : rejected(channel),
    );
  };
  const afterKeyChange = () => {
    tray?.setGroqKeyState(transcriber.hasCredentials());
    pushStatus();
  };

  handleWindow(Channel.AppGetStrings, (args) => (isEmptyPayload(args) ? mainWindowStrings() : rejected(Channel.AppGetStrings)));

  // The permissions go just before the answer, on the same pipe, so the window knows its system before it draws the guide.
  handleWindow(Channel.AppGetStatus, (args) => {
    if (!isEmptyPayload(args)) return rejected(Channel.AppGetStatus);
    mainWindow.send(Channel.PermissionsState, permissionsView());
    return buildStatus();
  });

  handleWindow(Channel.SettingsGet, (args): SettingsView => {
    if (!isEmptyPayload(args)) return rejected(Channel.SettingsGet);
    const { values, restartPending } = settings.read();
    return {
      values,
      restartPending,
      hotkeys: hotkeysFor(profile.platform),
      hotkey: config.hotkey,
      loginItem: loginItem.read(),
    };
  });

  handleWindow(Channel.SettingsSave, async (args) => {
    const input = asSettingsInput(args);
    if (!input) return rejected(Channel.SettingsSave);
    const outcome = await settings.save(input);
    if (outcome.kind === 'saved') log.info('settings_saved', { fields: outcome.fields.join(',') });
    else if (outcome.kind === 'invalid_field') log.warn('settings_rejected', { field: outcome.field });
    else log.error('settings_write_failed', { name: outcome.name });
    return outcome.result;
  });

  handleWindow(Channel.GroqKeySet, (args): GroqKeyResult => {
    const input = asGroqKeyInput(args);
    if (input.kind === 'rejected') return rejected(Channel.GroqKeySet);
    if (input.kind === 'invalid_format') {
      log.warn('groq_key_rejected', { reason: 'invalid_format' });
      return { ok: false, code: 'invalid_format' };
    }
    const saved = credentials.save(input.key);
    if (!saved.ok) {
      log.warn('groq_key_rejected', { reason: saved.code, name: saved.name ?? null });
      return { ok: false, code: saved.code };
    }
    log.info('groq_key_saved');
    afterKeyChange();
    return { ok: true, state: saved.state };
  });

  handleWindow(Channel.GroqKeyRemove, (args): GroqKeyResult => {
    if (!isEmptyPayload(args)) return rejected(Channel.GroqKeyRemove);
    const removed = credentials.remove();
    if (!removed.ok) {
      log.warn('groq_key_rejected', { reason: 'write_failed', name: removed.name });
      return { ok: false, code: 'write_failed' };
    }
    log.info('groq_key_removed', { state: removed.state });
    afterKeyChange();
    return { ok: true, state: removed.state };
  });

  handleWindow(Channel.LoginItemSet, (args) => {
    const input = asLoginItemInput(args);
    if (!input) return rejected(Channel.LoginItemSet);
    const { result, name } = loginItem.set(input.enabled);
    if (result.ok) log.info('login_item_changed', { enabled: result.enabled });
    else if (result.code === 'login_item_failed') log.error('login_item_failed', { name: name ?? 'unknown' });
    return result;
  });

  // ---- Microphone test and choice (spec microfone-e-atalho §10, FR-UI-71…86) ------------------------------
  handleWindow(Channel.MicTestStart, async (args): Promise<MicTestStartResult> => {
    if (!isEmptyPayload(args)) return rejected(Channel.MicTestStart);
    if (!isIdle() || micTest.active()) return { ok: false, code: 'busy' };
    // FR-UI-77: macOS asks first, with the system's own dialog; the test only goes on if it is granted.
    if (profile.platform === 'darwin' && permissions.microphone() === 'not-determined' && !(await permissions.requestMicrophone())) {
      log.info('mic_test', { outcome: 'mic_denied', custom: config.microphoneDeviceId !== null });
      return { ok: false, code: 'mic_denied' };
    }
    if (pill.webContents.isDestroyed()) return { ok: false, code: 'pill_unavailable' };
    return micTest.start(config.microphoneDeviceId);
  });

  handleWindow(Channel.MicTestStop, (args) => {
    const input = asMicTestStopInput(args);
    if (!input) return rejected(Channel.MicTestStop);
    micTest.stop(input.testId);
  });

  handleWindow(Channel.MicrophoneGet, async (args): Promise<MicrophoneView> => {
    if (!isEmptyPayload(args)) return rejected(Channel.MicrophoneGet);
    const devices = await microphones.list();
    const chosenId = config.microphoneDeviceId;
    return {
      status: microphoneStatus(permissions.microphone(), devices, chosenId, micTest.deniedByTest()),
      chosenId,
      devices: devices ?? [],
    };
  });

  // Recorded through the single queue; the next dictation and test use it, without a restart (FR-UI-81).
  handleWindow(Channel.MicrophoneSet, async (args): Promise<MicrophoneSetResult> => {
    const input = asMicrophoneSetInput(args);
    if (!input) return rejected(Channel.MicrophoneSet);
    if (!isIdle()) return { ok: false, code: 'busy' };
    const written = await configWriter.update((raw) => withMicrophone(raw, input.deviceId));
    if (!written.ok) {
      log.error('microphone_write_failed', { name: written.name });
      return { ok: false, code: 'write_failed' };
    }
    config.microphoneDeviceId = input.deviceId;
    tray?.setCustomMicrophone(input.deviceId !== null);
    log.info('microphone_set', { custom: input.deviceId !== null });
    pushStatus();
    return { ok: true };
  });

  // Always the fixed panel of this system (SETTINGS_URLS), never a URL from the window (FR-UI-84).
  ipcMain.on(Channel.MicrophoneOpenSettings, (event, ...args: unknown[]) => {
    if (!mainWindow.isSender(event) || !isEmptyPayload(args)) {
      log.warn('ipc_rejected', { channel: Channel.MicrophoneOpenSettings });
      return;
    }
    void permissions.openSettings('microphone');
  });

  // ---- Hotkey change (spec microfone-e-atalho §10, FR-UI-87…97) ----------------------------------------
  handleWindow(Channel.HotkeyCaptureStart, (args): HotkeyCaptureStartResult => {
    if (!isEmptyPayload(args)) return rejected(Channel.HotkeyCaptureStart);
    if (!keyboard) return { ok: false, code: 'hook_unavailable' };
    if (!isIdle()) return { ok: false, code: 'busy' };
    hotkey?.reset();
    hotkeyCapture.begin(config.hotkey);
    keyboard.setCapture((kind) => hotkeyCapture.onKey(kind));
    return { ok: true, timeoutMs: hotkeyCapture.timeoutMs() };
  });

  handleWindow(Channel.HotkeyCaptureCancel, (args) => {
    if (!isEmptyPayload(args)) return rejected(Channel.HotkeyCaptureCancel);
    hotkeyCapture.cancel('escape');
  });

  // Written first, applied after: a failed write never changes the key in use (FR-UI-94).
  handleWindow(Channel.HotkeySet, async (args): Promise<HotkeySetResult> => {
    const input = asHotkeySetInput(args);
    if (!input) return rejected(Channel.HotkeySet);
    if (!isHotkeyName(input.hotkey, profile.platform)) return { ok: false, code: 'invalid_hotkey', hotkey: config.hotkey };
    if (!isIdle() || hotkeyCapture.active()) return { ok: false, code: 'busy', hotkey: config.hotkey };
    const next = input.hotkey;
    if (next === config.hotkey) return { ok: true, hotkey: next };
    const written = await configWriter.update((raw) => withHotkey(raw, next));
    if (!written.ok) {
      log.error('hotkey_write_failed', { name: written.name });
      return { ok: false, code: 'write_failed', hotkey: config.hotkey };
    }
    // shortcut: a dictation started during the few ms of the write keeps the old key until it ends — the
    // reset only clears the press state, and the session itself is untouched (RISK-083).
    config.hotkey = next;
    keyboard?.setHotkeyCode(HOTKEY_CODES[next]);
    hotkey?.reset();
    log.info('hotkey_changed', { hotkey: next, via: input.via });
    pushStatus();
    return { ok: true, hotkey: next };
  });

  // ---- Theme (spec janela-principal FR-UI-40): config.json `theme` through the same queue, then themeSource.
  // The window already shows the new theme (data-theme, set inside the View Transition); a failed write keeps
  // the theme in use and the window goes back to it.
  handleWindow(Channel.ThemeSet, (args): Promise<ThemeResult> => {
    const input = asThemeInput(args);
    return input ? theme.set(input.theme) : rejected(Channel.ThemeSet);
  });

  // ---- Appearance (aparencia-personalizavel FR-UI-53…55): the six fields through the same queue; the window
  // already shows the new value, and goes back to the one returned on a failed write.
  handleWindow(Channel.AppearanceSet, (args) => {
    const input = asAppearanceInput(args);
    return input ? appearance.set(input) : rejected(Channel.AppearanceSet);
  });

  // ---- Update (spec atualizacao-automatica §10, FR-PKG-34): shape here; whether the action fits the state and the
  // system, in the controller — both refusals are ipc_rejected.
  handleWindow(Channel.UpdateAction, (args) => {
    const input = asUpdateActionInput(args);
    return input && updates.allows(input) ? updates.run(input) : rejected(Channel.UpdateAction);
  });

  // ---- History (spec historico §10, FR-HIST-19): same sender check; payloads validated in history/ipc.ts ----

  handleWindow(Channel.HistoryList, (args) => {
    const input = asHistoryListInput(args);
    return input ? history.list(input) : rejected(Channel.HistoryList);
  });

  handleWindow(Channel.HistoryCopy, (args) => {
    const id = asHistoryIdInput(args);
    return id ? history.copy(id) : rejected(Channel.HistoryCopy);
  });

  handleWindow(Channel.HistoryDelete, (args) => {
    const id = asHistoryIdInput(args);
    return id ? history.remove(id) : rejected(Channel.HistoryDelete);
  });

  handleWindow(Channel.HistoryClear, (args) => (asHistoryClearInput(args) ? history.clear() : rejected(Channel.HistoryClear)));

  handleWindow(Channel.HistoryGetRetention, (args) =>
    isEmptyPayload(args) ? history.getRetention() : rejected(Channel.HistoryGetRetention),
  );

  handleWindow(Channel.HistorySetRetention, (args) => {
    const input = asRetentionInput(args);
    return input ? history.setRetention(input.retentionDays) : rejected(Channel.HistorySetRetention);
  });

  handleWindow(Channel.HistoryStats, (args) => (isEmptyPayload(args) ? history.stats() : rejected(Channel.HistoryStats)));

  // ---- Dictionary (spec dicionario-pessoal §10, FR-VOCAB-30): same sender check; shapes in dictionary/ipc.ts ----

  handleWindow(Channel.DictionaryList, (args) => (isEmptyPayload(args) ? dictionary.list() : rejected(Channel.DictionaryList)));

  handleWindow(Channel.DictionaryAdd, (args) => {
    const input = asDictionaryAddInput(args);
    return input ? dictionary.add(input.heard, input.written) : rejected(Channel.DictionaryAdd);
  });

  handleWindow(Channel.DictionaryDelete, (args) => {
    const id = asDictionaryIdInput(args);
    return id ? dictionary.remove(id) : rejected(Channel.DictionaryDelete);
  });

  // "Reiniciar agora" (FR-UI-32): the same path as "Sair", then the app opens again.
  ipcMain.on(Channel.AppRelaunch, (event, ...args: unknown[]) => {
    if (!mainWindow.isSender(event) || !isEmptyPayload(args)) {
      log.warn('ipc_rejected', { channel: Channel.AppRelaunch });
      return;
    }
    log.info('app_relaunch');
    relaunch();
    quit();
  });

  // ---- First-run guide (spec primeira-execucao §10, FR-UI-102, 123, 126, 127) ---------------------------------
  // Only the mark goes to config.json, through the single queue; the log gets the outcome and the result of each step,
  // closed-list names only — never the text of the test field, never the key (C1).
  handleWindow(Channel.OnboardingFinish, async (args): Promise<OnboardingFinishResult> => {
    const input = asOnboardingFinishInput(args);
    if (!input) return rejected(Channel.OnboardingFinish);
    deferDialogs = false;
    log.info('onboarding_finished', { outcome: input.outcome, ...input.steps });
    const written = await configWriter.update((raw) => withOnboardingDone(raw, true));
    if (!written.ok) {
      log.error('onboarding_write_failed', { name: written.name });
      return { ok: false, reason: written.reason };
    }
    onboardingDone = true;
    pushStatus();
    return { ok: true };
  });

  // The fixed address of the main (APP_LINKS), never one from the window (Security Guide §9).
  handleWindow(Channel.AppOpenLink, (args) => {
    const input = asAppLinkInput(args);
    if (!input) return rejected(Channel.AppOpenLink);
    void shell.openExternal(APP_LINKS[input.target]);
  });

  // ---- Permissions of the system (spec distribuicao-windows-macos §10, D14; primeira-execucao FR-UI-112, 122) -------
  handleWindow(Channel.PermissionsOpen, (args) => {
    const input = asPermissionsOpenInput(args);
    if (!input) return rejected(Channel.PermissionsOpen);
    void permissions.openSettings(input.target);
  });

  handleWindow(Channel.PermissionsRetry, async (args) => {
    const input = asPermissionsRetryInput(args);
    if (!input) return rejected(Channel.PermissionsRetry);
    if (input.action === 'retry') startHook('retry');
    else if (input.action === 'request-microphone') await permissions.requestMicrophone();
    else {
      // FR-MAC-03: macOS may only see the new Accessibility after the app opens again; an unfinished guide comes back.
      log.info('app_relaunch');
      relaunch(!onboardingDone);
      quit();
      return;
    }
    pushStatus();
  });

  tray = new AppTray({
    profile,
    configDir: userData,
    hasApiKey: transcriber.hasCredentials(),
    customMicrophone: config.microphoneDeviceId !== null,
    hook: hookState,
    microphoneBlocked: () => {
      const mic = permissions.microphone();
      return mic === 'denied' || mic === 'restricted';
    },
    onOpenWindow: (trigger) => mainWindow.show(trigger),
    onAction: (action) => {
      if (action === 'retry_hook') startHook('retry');
      else if (action === 'open_accessibility') void permissions.openSettings('accessibility');
      else if (action === 'open_microphone') void permissions.openSettings('microphone');
      else {
        // FR-MAC-03: macOS may only see a new Accessibility permission after the app opens again.
        log.info('app_relaunch');
        relaunch();
        quit();
      }
    },
    onQuit: quitFromTray,
  });
  renderTrayUpdate();

  // macOS: coming back to the app (e.g. from System Settings) tries the hook again (FR-MAC-03).
  app.on('did-become-active', () => {
    if (hookState !== 'ok') startHook('activate');
    else {
      tray?.refresh();
      pushStatus(); // the permissions panel may have changed in System Settings
    }
  });

  // Opening the app again shows the window of the instance already running (FR-UI-04).
  app.on('second-instance', () => {
    log.info('second_instance_focus');
    mainWindow.show('second_instance');
  });
  app.on('window-all-closed', () => {
    // Tray app: closing the main window keeps the app, the hook and any dictation running (FR-UI-05).
  });
  app.on('before-quit', () => {
    session.shutdown();
    stopKeyboard?.();
    history.close();
  });

  log.info('app_ready', {
    version: app.getVersion(),
    electron: process.versions.electron ?? null,
    // FR-PKG-12: which build is running, without telemetry — the person sends main.log by hand.
    platform: process.platform,
    arch: process.arch,
    packaged: app.isPackaged,
    hotkey: config.hotkey,
    has_api_key: transcriber.hasCredentials(),
    groq_key: credentials.state(),
    keyboard_hook: keyboardHook,
    self_elevated: selfElevated,
    ...(profile.platform === 'darwin' ? { accessibility: permissions.accessibility() === 'granted' } : {}),
  });

  // Empties the update folder and schedules the first check 10 s later — packaged app only (FR-PKG-19, FR-PKG-39).
  updates.start();

  // The only times the window opens by itself, in the guide, after the tray exists and before any dictation: the first
  // run (config.json created now), with or without a stored key, and a relaunch asked from inside the guide
  // (primeira-execucao FR-UI-99, FR-UI-122; janela-principal FR-UI-06).
  if (guide) mainWindow.show(guide, guide === 'first_run' ? 'onboarding' : 'onboarding-resume');
}
