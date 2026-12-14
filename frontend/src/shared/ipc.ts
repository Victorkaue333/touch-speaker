// IPC contracts between the main process and its two renderers (docs/API.md, "Contratos"): the pill
// (recorder:*, pill:state) and the main window (app:*, settings:*, groq-key:*, login-item:*, history:*).
// The sandboxed preloads cannot require local modules, so src/preload/pill.ts and
// src/preload/main-window.ts keep their own copies of the channel names, and the classic-script renderers
// mirror the types in src/renderer/global.d.ts and src/renderer/main-window/global.d.ts. The three
// files of each pair change together (docs/Code-Style.md).
import type { HotkeyName } from '../main/keys';
import type { AccessibilityState, MicrophoneState } from '../main/permissions';
import type {
  AccentId,
  Appearance,
  DensityId,
  FontScale,
  PillAppearance,
  PillBackgroundId,
  PillMeterId,
  RadiusId,
} from './appearance';
import type { ThemePreference } from './theme';

export const Channel = {
  // ---- main ⇄ pill ----
  RecorderStart: 'recorder:start',
  RecorderStop: 'recorder:stop',
  RecorderCancel: 'recorder:cancel',
  PillState: 'pill:state',
  RecorderStarted: 'recorder:started',
  RecorderResult: 'recorder:result',
  RecorderError: 'recorder:error',
  /** Spec legenda-ao-vivo FR-DICT-35: each piece of the recorder, while recording with the live caption on. */
  RecorderChunk: 'recorder:chunk',
  // ---- main ⇄ main window (spec janela-principal §10) ----
  AppGetStrings: 'app:get-strings',
  AppGetStatus: 'app:get-status',
  AppStatus: 'app:status',
  SettingsGet: 'settings:get',
  SettingsSave: 'settings:save',
  GroqKeySet: 'groq-key:set',
  GroqKeyRemove: 'groq-key:remove',
  LoginItemSet: 'login-item:set',
  AppRelaunch: 'app:relaunch',
  // ---- main ⇄ main window, history (spec historico §10) ----
  HistoryList: 'history:list',
  HistoryCopy: 'history:copy',
  HistoryDelete: 'history:delete',
  HistoryClear: 'history:clear',
  HistoryGetRetention: 'history:get-retention',
  HistorySetRetention: 'history:set-retention',
  HistoryStats: 'history:stats',
  HistoryChanged: 'history:changed',
  // ---- main ⇄ main window, personal dictionary (spec dicionario-pessoal §10) ----
  DictionaryList: 'dictionary:list',
  DictionaryAdd: 'dictionary:add',
  DictionaryDelete: 'dictionary:delete',
  // ---- main ⇄ main window, theme (spec janela-principal FR-UI-39…42) ----
  ThemeSet: 'theme:set',
  // ---- main ⇄ main window, appearance (spec aparencia-personalizavel §10) ----
  AppearanceSet: 'appearance:set',
  // ---- spec microfone-e-atalho §10: microphone test, microphone choice, hotkey change ----
  /** Window → main (invoke) and main → pill (send): open the microphone for the test. */
  MicTestStart: 'mic-test:start',
  /** Window → main (invoke) and main → pill (send): end the test. */
  MicTestStop: 'mic-test:stop',
  /** Pill → main and main → window: the level of the test (0–1). */
  MicTestLevel: 'mic-test:level',
  /** Pill → main and main → window: how the test ended. */
  MicTestEnd: 'mic-test:end',
  MicrophoneGet: 'microphone:get',
  MicrophoneSet: 'microphone:set',
  MicrophoneChanged: 'microphone:changed',
  MicrophoneOpenSettings: 'microphone:open-settings',
  MicDevicesRequest: 'mic-devices:request',
  MicDevicesResult: 'mic-devices:result',
  MicDevicesChanged: 'mic-devices:changed',
  HotkeyCaptureStart: 'hotkey:capture-start',
  HotkeyCaptureCancel: 'hotkey:capture-cancel',
  HotkeyCapture: 'hotkey:capture',
  HotkeySet: 'hotkey:set',
  // ---- main ⇄ main window, update (spec atualizacao-automatica §10) ----
  UpdateAction: 'update:action',
  /** main → window: show where the update is (Início), after a click on its notification (D19, FR-PKG-44). */
  UpdateReveal: 'update:reveal',
  // ---- main ⇄ main window, first-run guide (spec primeira-execucao §10) ----
  OnboardingFinish: 'onboarding:finish',
  AppOpenLink: 'app:open-link',
  // ---- main ⇄ main window, permissions of the system (spec distribuicao-windows-macos §10, D14; primeira-execucao D7) ----
  PermissionsState: 'permissions:state',
  PermissionsOpen: 'permissions:open',
  PermissionsRetry: 'permissions:retry',
} as const;

export type SessionMode = 'hold' | 'handsfree';

export type PillStateName = 'listening' | 'transcribing' | 'error' | 'notice' | 'hidden';

export interface PillState {
  state: PillStateName;
  mode: SessionMode;
  message?: string;
  hint?: string;
  /** Recording is close to the time limit. */
  warn?: boolean;
  sounds: boolean;
  /**
   * The background in use and the effective meter colour, read when the state is sent (spec
   * aparencia-personalizavel FR-UI-65, FR-UI-67): the pill puts them on its element with the state.
   */
  pillAppearance: PillAppearance;
  /**
   * Spec legenda-ao-vivo FR-DICT-41, 54, 56: the live caption, already cut by main (≤ ~110 characters, "…" at the
   * start). Only in `listening` and `transcribing`; absent → no caption.
   */
  caption?: string;
  /** The previews stopped at 30 s (FR-DICT-39): the caption stays, dimmed. */
  captionFrozen?: boolean;
  /**
   * Where the words of the last preview start in `caption` (revision of 14/dez/2026): from there on the pill shows
   * them in a heavier weight. Absent → nothing highlighted.
   */
  captionFreshAt?: number;
  /** Small state badge above the main text (revision of 14/dez/2026), ready from strings.ts. Absent → no badge. */
  badge?: string;
  /** Which `notice` it is (revision of 14/dez/2026): "Cancelado", "Nada ouvido" or the "Colado" after a paste. */
  tone?: 'cancelled' | 'silence' | 'done';
  /** With `tone: 'done'`: a short quote of the pasted text (≤ 60 characters). Shown on the pill only, never logged. */
  quote?: string;
  /** "Esc cancela", while listening (revision of 14/dez/2026). */
  escHint?: string;
  /**
   * With the live caption on, the pill window is taller and the pill sticks to its bottom (`bottom-center`) or top
   * (`top-center`) edge, growing towards the centre of the screen (FR-DICT-54). Absent → centred, as before.
   */
  anchor?: 'bottom' | 'top';
}

export interface RecorderStartPayload {
  sessionId: string;
  deviceId: string | null;
  maxMs: number;
  sounds: boolean;
  /** Spec legenda-ao-vivo FR-DICT-34: forward each recorder piece through recorder:chunk. */
  liveCaption: boolean;
}

/** recorder:chunk — one piece of the MediaRecorder, in order from 0 (FR-DICT-35, FR-DICT-53). */
export interface RecorderChunkPayload {
  sessionId: string;
  seq: number;
  mimeType: string;
  data: ArrayBuffer;
}

export interface SessionRef {
  sessionId: string;
}

export interface RecorderStartedPayload {
  sessionId: string;
  startedAt: number;
  /** The chosen microphone was gone, so the pill recorded with the system default (microfone-e-atalho D3). */
  fallback?: boolean;
}

/** Why the pill ended a hands-free recording on its own (spec ditado-por-voz §4.7). */
export type RecorderAutoStop = 'silence' | 'nothing_heard';

export interface RecorderResultPayload {
  sessionId: string;
  audio: ArrayBuffer;
  mimeType: string;
  durationMs: number;
  /** When the pill last heard voice, in ms from the start of the audio (0: never); absent if not measured. */
  speechEndMs?: number;
  /** Set when the pill stopped by itself; `nothing_heard` comes with empty audio and is never transcribed. */
  autoStop?: RecorderAutoStop;
}

export type RecorderErrorCode = 'mic_denied' | 'mic_unavailable' | 'recorder_failed';

export interface RecorderErrorPayload {
  sessionId: string;
  code: RecorderErrorCode;
  detail?: string;
}

// ---- Microphone test, microphone choice and hotkey change (spec microfone-e-atalho §10) ---------------

/** The end of a test as the window sees it. `stopped` (window closed) only goes to the log. */
export type MicTestOutcome = 'heard' | 'silent' | 'interrupted' | 'mic_denied' | 'mic_unavailable';

export type MicTestStartResult =
  | { ok: true; testId: string; durationMs: number }
  | { ok: false; code: 'busy' | 'mic_denied' | 'pill_unavailable' };

export interface MicTestLevelPayload {
  testId: string;
  /** RMS of the samples, 0 to 1. */
  level: number;
}

export interface MicTestEndPayload {
  testId: string;
  outcome: MicTestOutcome;
}

/** main → pill: open the microphone for `durationMs` (the pill also stops by itself after it). */
export interface MicTestStartPayload {
  testId: string;
  deviceId: string | null;
  durationMs: number;
}

/** pill → main: the pill only knows it stopped, or that the microphone did not open. */
export interface PillMicTestEndPayload {
  testId: string;
  outcome: 'stopped' | 'mic_denied' | 'mic_unavailable';
}

export interface MicDevice {
  id: string;
  label: string;
}

export interface MicDevicesResultPayload {
  requestId: string;
  devices: MicDevice[];
}

/** The card Microfone, in the precedence of FR-UI-83. */
export type MicrophoneStatus = 'ready' | 'no_permission' | 'no_device' | 'chosen_missing';

export interface MicrophoneView {
  status: MicrophoneStatus;
  /** config.json microphoneDeviceId in use; null = the system default. */
  chosenId: string | null;
  devices: MicDevice[];
}

export type MicrophoneSetResult = { ok: true } | { ok: false; code: 'busy' | 'write_failed' };

export type HotkeyCaptureStartResult = { ok: true; timeoutMs: number } | { ok: false; code: 'busy' | 'hook_unavailable' };

export type HotkeyCaptureReason = 'escape' | 'timeout' | 'blur' | 'closed';

/** main → window, while (and when) the change mode runs. Never the code of a key outside the list. */
export type HotkeyCaptureEvent =
  | { outcome: 'key'; hotkey: HotkeyName; same: boolean; warning: 'caps_lock' | 'alt_gr' | null }
  | { outcome: 'not_allowed' }
  | { outcome: 'cancelled'; reason: HotkeyCaptureReason };

export type HotkeySetResult =
  | { ok: true; hotkey: HotkeyName }
  | { ok: false; code: 'busy' | 'invalid_hotkey' | 'write_failed'; hotkey: HotkeyName };

// ---- Main window (spec janela-principal §10) -------------------------------------------------------

/** Where the Groq key in use comes from. The key itself never crosses IPC (FR-UI-22). */
export type GroqKeyState = 'stored' | 'env' | 'none' | 'unreadable';

export type TranscriptionModel = 'whisper-large-v3-turbo' | 'whisper-large-v3';
export type PillPosition = 'bottom-center' | 'top-center';
export type MicrophoneSource = 'default' | 'custom';

export interface AppStatus {
  groqKey: GroqKeyState;
  encryptionAvailable: boolean;
  /** app.getVersion(), for the foot of the sidebar (spec microfone-e-atalho FR-UI-98, D14). */
  version: string;
  /** app.isPackaged: false adds "· desenvolvimento" to the version. */
  packaged: boolean;
  /** startKeyboardHook loaded. */
  keyboardHook: boolean;
  /** From SessionController.onRecordingChange. */
  recording: boolean;
  /** In use (read at startup). */
  hotkey: HotkeyName;
  /** In use (read at startup). */
  holdThresholdMs: number;
  /** "Como ditar" lines, built in main with the hotkey and threshold in use. */
  howTo: string[];
  microphone: MicrophoneSource;
  /** The theme choice in use (config.json `theme`; FR-UI-39). The renderer resolves "system" itself. */
  theme: ThemePreference;
  /** The appearance in use (config.json `appearance`; aparencia-personalizavel FR-UI-44). */
  appearance: Appearance;
  /** The update of the installed app (spec atualizacao-automatica §10, D10). */
  update: UpdateView;
  /** config.json `onboardingDone` (spec primeira-execucao FR-UI-124): false shows "Continuar a configuração". */
  onboardingDone: boolean;
}

/** app:open-link (spec primeira-execucao FR-UI-127): the only address the window may ask main to open. */
export type AppLinkTarget = 'groq-keys';

export type OnboardingFinishResult = { ok: true } | { ok: false; reason: 'invalid_json' | 'write_failed' };

/** permissions:state (spec distribuicao-windows-macos §10): main → window only. */
export interface PermissionsView {
  platform: 'win32' | 'darwin';
  accessibility: AccessibilityState;
  microphone: MicrophoneState;
  keyboardHook: boolean;
  /** macOS saw the permission only after the app opens again (FR-MAC-03): offer "Reabrir o Touch Speaker". */
  needsRelaunch: boolean;
}

export type PermissionsRetryAction = 'retry' | 'relaunch' | 'request-microphone';

// ---- Update (spec atualizacao-automatica §8.2, §10) -------------------------------------------------

export type UpdateStateName =
  | 'disabled'
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'skipped'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'waiting'
  | 'installing'
  | 'error';

/** Only of the update; never reaches the pill, so it stays out of ErrorCode (src/main/errors.ts). */
export type UpdateErrorCode =
  | 'offline'
  | 'rate_limited'
  | 'not_found'
  | 'invalid_release'
  | 'checksum'
  | 'write_failed'
  | 'spawn_failed'
  | 'busy'
  | 'unsupported'
  | 'unknown';

export type UpdateErrorPhase = 'check' | 'download' | 'install';

export interface UpdateView {
  state: UpdateStateName;
  /** app.getVersion(). */
  current: string;
  /** The version found (available…ready) or skipped; null otherwise. */
  latest: string | null;
  /** Integer 0–100, only in `downloading`. */
  percent: number | null;
  /** Only in `error`, which only comes from something the person asked for (FR-PKG-31). */
  error: { phase: UpdateErrorPhase; code: UpdateErrorCode } | null;
  autoCheck: boolean;
  /** false on macOS: only the Release page (D2). */
  canInstall: boolean;
  /** A version is offered that the window has not shown yet: the badge of the sidebar and the tray (D19). */
  unseen: boolean;
}

export type UpdateActionInput =
  | { action: 'check' | 'download' | 'install' | 'open-release' | 'skip' | 'seen' }
  | { action: 'set-auto-check'; enabled: boolean };

export type UpdateActionResult = { ok: true } | { ok: false; code: UpdateErrorCode };

/** appearance:set — main writes config.json `appearance`; on failure, `appearance` is the one still in use (FR-UI-55). */
export type AppearanceResult =
  | { ok: true; appearance: Appearance }
  | { ok: false; code: 'write_failed'; appearance: Appearance };

/** theme:set — main writes config.json `theme` and applies it with nativeTheme.themeSource (FR-UI-40). */
export type ThemeResult = { ok: true; theme: ThemePreference } | { ok: false; code: 'write_failed'; theme: ThemePreference };

/**
 * The eight config.json fields settings:save edits (FR-UI-26; voiceCommands, FR-DICT-30; liveCaption, FR-DICT-57).
 * The hotkey left this list: it goes through hotkey:set and applies at once (microfone-e-atalho FR-UI-97, D10).
 */
export interface EditableSettings {
  /** Integer, 200 to 1500. */
  holdThresholdMs: number;
  /** Integer, 10000 to 300000 (the screen shows seconds; the contract is in ms). */
  maxRecordingMs: number;
  /** ^[a-z]{2}$ */
  language: string;
  model: TranscriptionModel;
  pillPosition: PillPosition;
  sounds: boolean;
  /** Spoken punctuation commands (spec pontuacao-por-voz FR-DICT-29). */
  voiceCommands: boolean;
  /** Live caption on the pill (spec legenda-ao-vivo FR-DICT-57). */
  liveCaption: boolean;
}

export const EDITABLE_SETTINGS_KEYS = [
  'holdThresholdMs',
  'maxRecordingMs',
  'language',
  'model',
  'pillPosition',
  'sounds',
  'voiceCommands',
  'liveCaption',
] as const satisfies readonly (keyof EditableSettings)[];

export interface LoginItemView {
  /** false while the app runs unpackaged (npm run dev) — FR-UI-37. */
  available: boolean;
  enabled: boolean;
}

export interface SettingsView {
  /** From config.json on disk, normalized. */
  values: EditableSettings;
  /** Disk differs from what the app is using. */
  restartPending: boolean;
  /** The names of HOTKEY_CODES valid on this system (keys.ts hotkeysFor), for the list on screen. */
  hotkeys: HotkeyName[];
  /** The hotkey in use, for the list on screen (microfone-e-atalho FR-UI-93: it changes through hotkey:set). */
  hotkey: HotkeyName;
  loginItem: LoginItemView;
  // The history retention is not here: it comes from history:get-retention (spec historico §10).
}

export type SettingsResult =
  | { ok: true; restartPending: boolean }
  | { ok: false; code: 'invalid_field'; field: keyof EditableSettings }
  | { ok: false; code: 'write_failed' };

export type LoginItemResult =
  | { ok: true; enabled: boolean }
  | { ok: false; code: 'unavailable' | 'login_item_failed'; enabled: boolean };

export type GroqKeyResult =
  | { ok: true; state: GroqKeyState }
  | { ok: false; code: 'invalid_format' | 'encryption_unavailable' | 'write_failed' };

/**
 * Error codes of the main window. They never reach the pill, so they stay out of ErrorCode
 * (src/main/errors.ts); messages in strings.ts, table in docs/API.md.
 */
export type MainWindowErrorCode =
  | 'invalid_format'
  | 'encryption_unavailable'
  | 'write_failed'
  | 'invalid_field'
  | 'unavailable'
  | 'login_item_failed';

/**
 * The texts of the main window, from strings.ts. Plain strings only: functions do not survive the
 * structured clone of IPC, so texts with values arrive ready in AppStatus.howTo.
 */
export interface MainWindowStrings {
  appName: string;
  navHome: string;
  navHistory: string;
  navDictionary: string;
  navSettings: string;
  sidebarCollapse: string;
  sidebarExpand: string;
  homeHotkey: string;
  homeKey: string;
  stateListening: string;
  stateNoKey: string;
  stateHookDown: string;
  keyStored: string;
  keyEnv: string;
  keyNone: string;
  keyUnreadable: string;
  keyStateLabel: string;
  keyField: string;
  keyConfigure: string;
  keySave: string;
  keyRemove: string;
  keyConfirmRemove: string;
  keyCancel: string;
  keySaved: string;
  keyRemoved: string;
  keyHelp: string;
  settingsSaved: string;
  settingsRestartPending: string;
  settingsRestartNow: string;
  fieldLabels: Record<keyof EditableSettings, string>;
  /** The line under "Comandos de pontuação" (FR-DICT-30). */
  voiceCommandsHint: string;
  /** The line under "Legenda ao vivo" (FR-DICT-57). */
  liveCaptionHint: string;
  holdThresholdRange: string;
  maxRecordingRange: string;
  hotkeyNames: Record<HotkeyName, string>;
  pillPositions: Record<PillPosition, string>;
  models: Record<TranscriptionModel, string>;
  micDefault: string;
  micCustom: string;
  /** Card Microfone and the test (microfone-e-atalho §7). */
  mic: MicStrings;
  /** "Trocar atalho" (microfone-e-atalho §7). */
  hotkeyChange: HotkeyChangeStrings;
  /** "Versão {v}" at the foot of the sidebar; `versionDev` is added in npm run dev (FR-UI-98). */
  sidebarVersion: string;
  sidebarVersionDev: string;
  loginItem: string;
  loginItemDevOnly: string;
  loginItemFailed: string;
  errors: {
    invalidFormat: string;
    encryptionUnavailable: string;
    keyWriteFailed: string;
    invalidField: string;
    settingsWriteFailed: string;
  };
  dictionary: DictionaryStrings;
  history: HistoryStrings;
  retention: RetentionStrings;
  home: HomeHistoryStrings;
  status: WindowStatusStrings;
  theme: ThemeStrings;
  settingsPages: SettingsPagesStrings;
  appearance: AppearanceStrings;
  update: UpdateStrings;
  onboarding: OnboardingStrings;
}

/** The first-run guide, its card on Início, its row in Configurações and the macOS permissions panel (primeira-execucao). */
export interface OnboardingStrings {
  /** "{n}" and "{total}" are replaced by the window. */
  stepOf: string;
  back: string;
  next: string;
  start: string;
  finish: string;
  skipStep: string;
  skipGuide: string;
  stepNames: Record<'groq_key' | 'permissions' | 'microphone' | 'hotkey' | 'test_dictation', string>;
  welcomeTitle: string;
  welcomeText: string;
  welcomeNext: string;
  keyTitle: string;
  keyText: string;
  keyNoKey: string;
  keyCreate: string;
  keyCreateHint: string;
  keyDone: string;
  keyEnvNote: string;
  permTitle: string;
  permText: string;
  permAccessibility: string;
  permAccessibilityWhy: string;
  permMicrophone: string;
  permMicrophoneWhy: string;
  permGranted: string;
  permMissing: string;
  permNotAsked: string;
  permUnknown: string;
  permOpenAccessibility: string;
  permOpenMicrophone: string;
  permAllowMicrophone: string;
  permRetry: string;
  permRelaunch: string;
  permRelaunchNote: string;
  permDone: string;
  micTitle: string;
  micText: string;
  micDone: string;
  backToPermissions: string;
  hotkeyTitle: string;
  hotkeyGesture: string;
  hotkeyTry: string;
  hotkeyWorked: string;
  hotkeyDone: string;
  hotkeyDown: string;
  hotkeyNoKey: string;
  backToKey: string;
  testTitle: string;
  /** "{tecla}" becomes the hotkey. */
  testText: string;
  testField: string;
  testDone: string;
  testNoKey: string;
  testNoAccessibility: string;
  testHint: string;
  readyTitle: string;
  readyDone: string;
  readySkipped: string;
  /** "{tecla}" becomes the hotkey. */
  readyGesture: string;
  saveFailed: string;
  cardTitle: string;
  cardText: string;
  cardAction: string;
  settingsLabel: string;
  settingsOpen: string;
}

/**
 * The update texts of the main window (spec atualizacao-automatica §7). `{versao}` and `{percent}` are replaced by
 * the window, since texts cross IPC as plain strings.
 */
export interface UpdateStrings {
  cardTitle: string;
  available: string;
  youAreOn: string;
  download: string;
  skip: string;
  openPage: string;
  downloading: string;
  progressLabel: string;
  ready: string;
  restart: string;
  waiting: string;
  installing: string;
  rowLabel: string;
  version: string;
  versionDev: string;
  upToDate: string;
  checking: string;
  checkNow: string;
  skipped: string;
  retry: string;
  checkFailed: string;
  downloadFailed: string;
  installFailed: string;
  autoCheck: string;
  autoCheckHint: string;
  writeFailed: string;
  /** "Nova versão": the badge of the sidebar until the window shows the version (D19). */
  newBadge: string;
}

/** The sub-navigation and group labels of Configurações (spec aparencia-personalizavel FR-UI-57, FR-UI-61, D12). */
export interface SettingsPagesStrings {
  general: string;
  dictation: string;
  history: string;
  appearance: string;
  groupSystem: string;
  groupWindow: string;
  groupPill: string;
}

/** The card Microfone and the microphone test of Início (spec microfone-e-atalho §7). */
export interface MicStrings {
  title: string;
  test: string;
  stop: string;
  testAgain: string;
  /** "{s} s": the time left of the test. */
  secondsLeft: string;
  heard: string;
  silent: string;
  interrupted: string;
  denied: string;
  unavailable: string;
  busy: string;
  ready: string;
  noPermission: string;
  noPermissionNote: string;
  noDevice: string;
  noDeviceNote: string;
  chosenMissing: string;
  systemDefault: string;
  choose: string;
  openPrivacy: string;
  saveFailed: string;
  /** Configurações › Ditado: where the microphone is chosen now. */
  settingsNote: string;
}

/** The change of the hotkey on Início (spec microfone-e-atalho §7). */
export interface HotkeyChangeStrings {
  change: string;
  press: string;
  /** "{s} s": the time left of the change mode. */
  secondsLeft: string;
  /** With the keys of this system already listed (hotkeysFor). */
  notAllowed: string;
  /** "Nova tecla: {tecla}". */
  captured: string;
  use: string;
  cancel: string;
  close: string;
  same: string;
  warnCapsLock: string;
  warnAltGr: string;
  /** "Tecla trocada para {tecla} — já vale". */
  changed: string;
  /** "Não deu para salvar a tecla. A tecla continua {tecla}." */
  saveFailed: string;
  busy: string;
  hookDown: string;
}

/** The Aparência sub-page: row labels, preset names, the meter notice and the failure (FR-UI-62, FR-UI-67). */
export interface AppearanceStrings {
  accent: string;
  radius: string;
  fontScale: string;
  density: string;
  pillBackground: string;
  pillMeter: string;
  meterWhite: string;
  writeFailed: string;
  accents: Record<AccentId, string>;
  radii: Record<RadiusId, string>;
  fontScales: Record<FontScale, string>;
  densities: Record<DensityId, string>;
  pillBackgrounds: Record<PillBackgroundId, string>;
  pillMeters: Record<PillMeterId, string>;
}

/** The theme toggle and the "Tema" row of Configurações › Geral (FR-UI-39…42, aparencia-personalizavel FR-UI-63). */
export interface ThemeStrings {
  toDark: string;
  toLight: string;
  current: string;
  system: string;
  light: string;
  dark: string;
  followSystem: string;
  writeFailed: string;
}

/** Fixed texts of the Histórico screen (spec historico §7). Texts with values arrive ready in the answers. */
export interface HistoryStrings {
  search: string;
  copy: string;
  copied: string;
  remove: string;
  clear: string;
  confirmClear: string;
  cancel: string;
  loadMore: string;
  empty: string;
  emptyTitle: string;
  emptyText: string;
  noResults: string;
  disabled: string;
  unavailable: string;
  openSettings: string;
  deleted: string;
  cleared: string;
  failed: string;
  loading: string;
  loadFailed: string;
  retry: string;
}

/**
 * Fixed texts of the Dicionário section (spec dicionario-pessoal §7). `{n}` in `count` is replaced by the number of
 * terms, `{heard}` in `deleteLabel` by the "quando ouvir" of the row.
 */
export interface DictionaryStrings {
  help: string;
  heard: string;
  written: string;
  add: string;
  actions: string;
  countOne: string;
  count: string;
  empty: string;
  emptyTitle: string;
  loading: string;
  unavailable: string;
  limit: string;
  invalidHeard: string;
  invalidWritten: string;
  duplicate: string;
  failed: string;
  added: string;
  deleted: string;
  remove: string;
  cancel: string;
  deleteLabel: string;
}

/** Fixed texts of the "Guardar histórico" control in Configurações (FR-UI-38, spec historico §7). */
export interface RetentionStrings {
  label: string;
  never: string;
  forDays: string;
  daysUnit: string;
  daysField: string;
  forever: string;
  range: string;
  hint: string;
  saved: string;
  confirmShorten: string;
  confirmOk: string;
  cancel: string;
  writeFailed: string;
  invalid: string;
}

/** Fixed texts of the history cards of Início (spec historico FR-HIST-22…26). */
export interface HomeHistoryStrings {
  recentTitle: string;
  seeAll: string;
  usageTitle: string;
  today: string;
  allTime: string;
  words: string;
  dictations: string;
  spoken: string;
  wordsPerMinute: string;
  off: string;
  /** Início redrawn (14/dez/2026): greeting by the hour, the hero card and "Configuração". */
  greetingMorning: string;
  greetingAfternoon: string;
  greetingEvening: string;
  /** A short line under the greeting; how to dictate lives only in the card "Pronto para ditar". */
  subtitle: string;
  heroReady: string;
  setupTitle: string;
  voiceCommandsTitle: string;
  voiceCommandsNote: string;
  liveCaptionTitle: string;
  liveCaptionNote: string;
  /** The note of a "Configuração" card while a saved change waits for a restart. */
  restartNote: string;
}

/** The live state of the main window (14/dez/2026): the header chip, the badges of the cards, the sidebar card. */
export interface WindowStatusStrings {
  ready: string;
  listening: string;
  pasted: string;
  noKey: string;
  hookDown: string;
  keyReady: string;
  keyMissing: string;
  historyOn: string;
  historyOff: string;
  unavailable: string;
  featureOn: string;
  featureOff: string;
  optional: string;
  provider: string;
}

// ---- History (spec historico §10) -------------------------------------------------------------------

/** How the insertion of a dictation ended (InsertOutcome, or `failed` when it threw after the text existed). */
export type HistoryEntryStatus = 'inserted' | 'copied' | 'failed';

/** `0` = never store, 1 to 3650 days, `null` = forever (config.json `history.retentionDays`). */
export type RetentionDays = number | null;

/** The answers say whether the history can answer at all: `disabled` = retention 0, `unavailable` = no database. */
export type HistoryAvailability = 'ok' | 'disabled' | 'unavailable';

export interface HistoryEntry {
  /** sessionId of the dictation that created it. */
  id: string;
  text: string;
  /** ISO-8601 UTC. */
  createdAt: string;
  /** YYYY-MM-DD in the local time zone, to group by day. */
  dayKey: string;
  /** "Hoje", "Ontem", "17 de outubro", "30 de dezembro de 2025". */
  dayLabel: string;
  /** "14:32" */
  timeLabel: string;
  /** "0:12" */
  durationLabel: string;
  status: HistoryEntryStatus;
  /** Notice of strings.ts; null for `inserted`. */
  statusLabel: string | null;
  /** Accessible names of the two buttons, with the day and the time of the entry. */
  copyLabel: string;
  deleteLabel: string;
}

export interface HistoryListInput {
  /** Up to 200 characters after trim. */
  query?: string;
  /** Opaque, as returned in nextCursor. */
  cursor?: string | null;
  /** Integer 1 to 100; 50 by default. */
  limit?: number;
}

export interface HistoryListResult {
  status: HistoryAvailability;
  entries: HistoryEntry[];
  nextCursor: string | null;
  retentionLabel: string;
  /** Failed writes since the app opened (FR-HIST-17); memory only. */
  unsavedCount: number;
  /** The banner text for unsavedCount, or null when it is 0. */
  unsavedLabel: string | null;
}

export interface HistoryCopyResult {
  result: 'copied' | 'not_found' | 'unavailable';
}

export interface HistoryDeleteResult {
  result: 'deleted' | 'not_found' | 'unavailable';
}

export interface HistoryClearResult {
  result: 'cleared' | 'unavailable';
  count: number;
}

export interface HistoryRetentionView {
  retentionDays: RetentionDays;
  retentionLabel: string;
}

export interface HistorySetRetentionResult {
  result: 'saved' | 'write_failed';
  /** The retention in use after the answer (the previous one on write_failed). */
  retentionDays: RetentionDays;
  /** Entries removed by the new retention. */
  purged: number;
  /** "Salvo" or "Salvo · 12 ditados mais antigos foram apagados"; null on write_failed. */
  savedLabel: string | null;
}

/** Totals of a period, with the labels ready (FR-HIST-23). */
export interface HistoryTotals {
  words: number;
  dictations: number;
  spokenMs: number;
  wordsLabel: string;
  dictationsLabel: string;
  spokenLabel: string;
}

/** history:stats — aggregate without any dictated text (FR-HIST-22…26). */
export interface HistoryStatsView {
  status: HistoryAvailability;
  today: HistoryTotals;
  allTime: HistoryTotals;
  /** Total words / total minutes, over entries with a recording duration; null without any. */
  wordsPerMinute: number | null;
  wordsPerMinuteLabel: string;
  retentionLabel: string;
}

// ---- Personal dictionary (spec dicionario-pessoal §10) ----------------------------------------------

/** One pair "quando ouvir" → "escrever", as typed (trimmed). */
export interface DictionaryTerm {
  id: string;
  heard: string;
  written: string;
}

/** dictionary:list — newest first; `unavailable` = no database (FR-VOCAB-11). */
export interface DictionaryListResult {
  status: 'ok' | 'unavailable';
  terms: DictionaryTerm[];
  max: number;
}

export type DictionaryAddResult =
  | { ok: true; term: DictionaryTerm; count: number }
  | { ok: false; code: 'invalid' | 'duplicate' | 'limit_reached' | 'unavailable' | 'write_failed'; field?: 'heard' | 'written' };

export type DictionaryDeleteResult = { ok: true; count: number } | { ok: false; code: 'not_found' | 'unavailable' | 'write_failed' };

export type HistoryChangeReason = 'saved' | 'deleted' | 'cleared' | 'purged';

export interface HistoryChangedPayload {
  reason: HistoryChangeReason;
}
