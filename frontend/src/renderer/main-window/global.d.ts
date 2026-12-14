// Shape of window.touchSpeakerApp (exposed by src/preload/main-window.ts). Mirrors src/shared/ipc.ts —
// the three files change together (docs/Code-Style.md). Own tsc program (tsconfig.main-window.json), so these
// global names never meet the pill's (src/renderer/global.d.ts). Not named main-window.d.ts: tsc would take
// it for the declaration output of main-window.ts and skip it.

type HotkeyName =
  | 'RightCtrl'
  | 'RightAlt'
  | 'RightShift'
  | 'CapsLock'
  | 'F13'
  | 'F14'
  | 'F15'
  | 'F16'
  | 'F17'
  | 'F18'
  | 'F19'
  | 'F20'
  | 'F21'
  | 'F22'
  | 'F23'
  | 'F24'
  | 'RightMeta';

type GroqKeyState = 'stored' | 'env' | 'none' | 'unreadable';
type TranscriptionModel = 'whisper-large-v3-turbo' | 'whisper-large-v3';
type PillPosition = 'bottom-center' | 'top-center';
type MicrophoneSource = 'default' | 'custom';
type ThemePreference = 'system' | 'light' | 'dark';
type ResolvedTheme = 'light' | 'dark';
type AccentId = 'teal' | 'azul' | 'violeta' | 'laranja' | 'rosa' | 'lima' | 'ambar';
type RadiusId = 'retos' | 'padrao' | 'arredondados';
type FontScale = 100 | 112 | 125;
type DensityId = 'compacta' | 'confortavel';
type PillBackgroundId = 'grafite' | 'vermelho' | 'laranja' | 'azul';
type PillMeterId = 'teal' | 'branco' | 'vermelho' | 'laranja' | 'azul';

interface Appearance {
  accent: AccentId;
  radius: RadiusId;
  fontScale: FontScale;
  density: DensityId;
  pillBackground: PillBackgroundId;
  pillMeter: PillMeterId;
}

type AppearanceResult = { ok: true; appearance: Appearance } | { ok: false; code: 'write_failed'; appearance: Appearance };

interface AppStatus {
  groqKey: GroqKeyState;
  encryptionAvailable: boolean;
  /** app.getVersion() and app.isPackaged (microfone-e-atalho FR-UI-98). */
  version: string;
  packaged: boolean;
  keyboardHook: boolean;
  recording: boolean;
  hotkey: HotkeyName;
  holdThresholdMs: number;
  howTo: string[];
  microphone: MicrophoneSource;
  theme: ThemePreference;
  appearance: Appearance;
  update: UpdateView;
  /** config.json `onboardingDone` (spec primeira-execucao FR-UI-124). */
  onboardingDone: boolean;
}

// Spec primeira-execucao §10 and distribuicao-windows-macos §10 (mirrors src/shared/onboarding.ts and ipc.ts).
type OnboardingStep = 'welcome' | 'groq_key' | 'permissions' | 'microphone' | 'hotkey' | 'test_dictation';
type OnboardingScreen = OnboardingStep | 'ready';
type StepResult = 'done' | 'skipped' | 'not_shown';
type OnboardingOutcome = 'completed' | 'skipped';
interface OnboardingFinishInput {
  outcome: OnboardingOutcome;
  steps: Record<OnboardingStep, StepResult>;
}
type OnboardingFinishResult = { ok: true } | { ok: false; reason: 'invalid_json' | 'write_failed' };
type AccessibilityState = 'granted' | 'denied' | 'not-applicable';
type MicrophonePermission = 'not-determined' | 'granted' | 'denied' | 'restricted' | 'unknown';
interface PermissionsView {
  platform: 'win32' | 'darwin';
  accessibility: AccessibilityState;
  microphone: MicrophonePermission;
  keyboardHook: boolean;
  needsRelaunch: boolean;
}
interface OnboardingState {
  groqKey: GroqKeyState;
  accessibility: AccessibilityState;
  microphone: MicrophonePermission;
}

// Spec atualizacao-automatica §10.
type UpdateStateName =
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
type UpdateErrorCode =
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
type UpdateErrorPhase = 'check' | 'download' | 'install';

interface UpdateView {
  state: UpdateStateName;
  current: string;
  latest: string | null;
  percent: number | null;
  error: { phase: UpdateErrorPhase; code: UpdateErrorCode } | null;
  autoCheck: boolean;
  canInstall: boolean;
  /** A version is offered that the window has not shown yet: the badge of the sidebar and the tray (D19). */
  unseen: boolean;
}

type UpdateActionInput =
  | { action: 'check' | 'download' | 'install' | 'open-release' | 'skip' | 'seen' }
  | { action: 'set-auto-check'; enabled: boolean };
type UpdateActionResult = { ok: true } | { ok: false; code: UpdateErrorCode };

interface UpdateStrings {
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

type ThemeResult = { ok: true; theme: ThemePreference } | { ok: false; code: 'write_failed'; theme: ThemePreference };

interface ThemeStrings {
  toDark: string;
  toLight: string;
  current: string;
  system: string;
  light: string;
  dark: string;
  followSystem: string;
  writeFailed: string;
}

interface EditableSettings {
  holdThresholdMs: number;
  maxRecordingMs: number;
  language: string;
  model: TranscriptionModel;
  pillPosition: PillPosition;
  sounds: boolean;
  voiceCommands: boolean;
  liveCaption: boolean;
}

interface LoginItemView {
  available: boolean;
  enabled: boolean;
}

interface SettingsView {
  values: EditableSettings;
  restartPending: boolean;
  hotkeys: HotkeyName[];
  /** In use (microfone-e-atalho FR-UI-93). */
  hotkey: HotkeyName;
  loginItem: LoginItemView;
}

type SettingsResult =
  | { ok: true; restartPending: boolean }
  | { ok: false; code: 'invalid_field'; field: keyof EditableSettings }
  | { ok: false; code: 'write_failed' };

type LoginItemResult =
  | { ok: true; enabled: boolean }
  | { ok: false; code: 'unavailable' | 'login_item_failed'; enabled: boolean };

type GroqKeyResult =
  | { ok: true; state: GroqKeyState }
  | { ok: false; code: 'invalid_format' | 'encryption_unavailable' | 'write_failed' };

interface MainWindowStrings {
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
  voiceCommandsHint: string;
  liveCaptionHint: string;
  holdThresholdRange: string;
  maxRecordingRange: string;
  hotkeyNames: Record<HotkeyName, string>;
  pillPositions: Record<PillPosition, string>;
  models: Record<TranscriptionModel, string>;
  micDefault: string;
  micCustom: string;
  mic: MicStrings;
  hotkeyChange: HotkeyChangeStrings;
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
interface OnboardingStrings {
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

// ---- Microphone test, microphone choice and hotkey change (spec microfone-e-atalho §10) ----

interface MicStrings {
  title: string;
  test: string;
  stop: string;
  testAgain: string;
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
  settingsNote: string;
}

interface HotkeyChangeStrings {
  change: string;
  press: string;
  secondsLeft: string;
  notAllowed: string;
  captured: string;
  use: string;
  cancel: string;
  close: string;
  same: string;
  warnCapsLock: string;
  warnAltGr: string;
  changed: string;
  saveFailed: string;
  busy: string;
  hookDown: string;
}

type MicTestOutcome = 'heard' | 'silent' | 'interrupted' | 'mic_denied' | 'mic_unavailable';
type MicTestStartResult =
  | { ok: true; testId: string; durationMs: number }
  | { ok: false; code: 'busy' | 'mic_denied' | 'pill_unavailable' };
type MicrophoneStatus = 'ready' | 'no_permission' | 'no_device' | 'chosen_missing';

interface MicDevice {
  id: string;
  label: string;
}

interface MicrophoneView {
  status: MicrophoneStatus;
  chosenId: string | null;
  devices: MicDevice[];
}

type MicrophoneSetResult = { ok: true } | { ok: false; code: 'busy' | 'write_failed' };
type HotkeyCaptureStartResult = { ok: true; timeoutMs: number } | { ok: false; code: 'busy' | 'hook_unavailable' };
type HotkeyCaptureEvent =
  | { outcome: 'key'; hotkey: HotkeyName; same: boolean; warning: 'caps_lock' | 'alt_gr' | null }
  | { outcome: 'not_allowed' }
  | { outcome: 'cancelled'; reason: 'escape' | 'timeout' | 'blur' | 'closed' };
type HotkeySetResult =
  | { ok: true; hotkey: HotkeyName }
  | { ok: false; code: 'busy' | 'invalid_hotkey' | 'write_failed'; hotkey: HotkeyName };

interface MicTestApi {
  start(): Promise<MicTestStartResult>;
  stop(testId: string): Promise<void>;
  onLevel(callback: (payload: { testId: string; level: number }) => void): void;
  onEnd(callback: (payload: { testId: string; outcome: MicTestOutcome }) => void): void;
}

interface MicrophoneApi {
  get(): Promise<MicrophoneView>;
  set(deviceId: string | null): Promise<MicrophoneSetResult>;
  onChanged(callback: () => void): void;
  openSettings(): void;
}

interface HotkeyApi {
  captureStart(): Promise<HotkeyCaptureStartResult>;
  captureCancel(): Promise<void>;
  onCapture(callback: (event: HotkeyCaptureEvent) => void): void;
  set(hotkey: HotkeyName, via: 'capture' | 'select'): Promise<HotkeySetResult>;
}

interface SettingsPagesStrings {
  general: string;
  dictation: string;
  history: string;
  appearance: string;
  groupSystem: string;
  groupWindow: string;
  groupPill: string;
}

interface AppearanceStrings {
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

interface HistoryStrings {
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

interface DictionaryStrings {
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

interface RetentionStrings {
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

interface HomeHistoryStrings {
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

interface WindowStatusStrings {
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

type HistoryEntryStatus = 'inserted' | 'copied' | 'failed';
type RetentionDays = number | null;
type HistoryAvailability = 'ok' | 'disabled' | 'unavailable';

interface HistoryEntry {
  id: string;
  text: string;
  createdAt: string;
  dayKey: string;
  dayLabel: string;
  timeLabel: string;
  durationLabel: string;
  status: HistoryEntryStatus;
  statusLabel: string | null;
  copyLabel: string;
  deleteLabel: string;
}

interface HistoryListInput {
  query?: string;
  cursor?: string | null;
  limit?: number;
}

interface HistoryListResult {
  status: HistoryAvailability;
  entries: HistoryEntry[];
  nextCursor: string | null;
  retentionLabel: string;
  unsavedCount: number;
  unsavedLabel: string | null;
}

interface HistoryCopyResult {
  result: 'copied' | 'not_found' | 'unavailable';
}

interface HistoryDeleteResult {
  result: 'deleted' | 'not_found' | 'unavailable';
}

interface HistoryClearResult {
  result: 'cleared' | 'unavailable';
  count: number;
}

interface HistoryRetentionView {
  retentionDays: RetentionDays;
  retentionLabel: string;
}

interface HistorySetRetentionResult {
  result: 'saved' | 'write_failed';
  retentionDays: RetentionDays;
  purged: number;
  savedLabel: string | null;
}

interface HistoryTotals {
  words: number;
  dictations: number;
  spokenMs: number;
  wordsLabel: string;
  dictationsLabel: string;
  spokenLabel: string;
}

interface HistoryStatsView {
  status: HistoryAvailability;
  today: HistoryTotals;
  allTime: HistoryTotals;
  wordsPerMinute: number | null;
  wordsPerMinuteLabel: string;
  retentionLabel: string;
}

type HistoryChangeReason = 'saved' | 'deleted' | 'cleared' | 'purged';

interface HistoryChangedPayload {
  reason: HistoryChangeReason;
}

interface HistoryApi {
  list(input: HistoryListInput): Promise<HistoryListResult>;
  copy(id: string): Promise<HistoryCopyResult>;
  delete(id: string): Promise<HistoryDeleteResult>;
  clear(confirmed: true): Promise<HistoryClearResult>;
  getRetention(): Promise<HistoryRetentionView>;
  setRetention(retentionDays: RetentionDays): Promise<HistorySetRetentionResult>;
  stats(): Promise<HistoryStatsView>;
  onChanged(callback: (payload: HistoryChangedPayload) => void): void;
}

// ---- Personal dictionary (spec dicionario-pessoal §10) ----

interface DictionaryTerm {
  id: string;
  heard: string;
  written: string;
}

interface DictionaryListResult {
  status: 'ok' | 'unavailable';
  terms: DictionaryTerm[];
  max: number;
}

type DictionaryAddResult =
  | { ok: true; term: DictionaryTerm; count: number }
  | { ok: false; code: 'invalid' | 'duplicate' | 'limit_reached' | 'unavailable' | 'write_failed'; field?: 'heard' | 'written' };

type DictionaryDeleteResult = { ok: true; count: number } | { ok: false; code: 'not_found' | 'unavailable' | 'write_failed' };

interface DictionaryApi {
  list(): Promise<DictionaryListResult>;
  add(heard: string, written: string): Promise<DictionaryAddResult>;
  delete(id: string): Promise<DictionaryDeleteResult>;
}

interface TouchSpeakerAppApi {
  getStrings(): Promise<MainWindowStrings>;
  getStatus(): Promise<AppStatus>;
  onStatus(callback: (status: AppStatus) => void): void;
  getSettings(): Promise<SettingsView>;
  saveSettings(input: EditableSettings): Promise<SettingsResult>;
  setGroqKey(key: string): Promise<GroqKeyResult>;
  removeGroqKey(): Promise<GroqKeyResult>;
  setLoginItem(enabled: boolean): Promise<LoginItemResult>;
  relaunch(): void;
  setTheme(theme: ThemePreference): Promise<ThemeResult>;
  setAppearance(appearance: Appearance): Promise<AppearanceResult>;
  updateAction(input: UpdateActionInput): Promise<UpdateActionResult>;
  /** main → window: a click on the notification of a new version (atualizacao-automatica D19). */
  onUpdateReveal(callback: () => void): void;
  /** Spec historico §10 (+ stats, FR-HIST-22). */
  history: HistoryApi;
  /** Spec microfone-e-atalho §10. */
  micTest: MicTestApi;
  microphone: MicrophoneApi;
  hotkey: HotkeyApi;
  /** Spec dicionario-pessoal §10. */
  dictionary: DictionaryApi;
  /** Spec primeira-execucao §10. */
  onboarding: { finish(input: OnboardingFinishInput): Promise<OnboardingFinishResult> };
  openLink(target: 'groq-keys'): Promise<void>;
  /** Spec distribuicao-windows-macos §10. */
  permissions: {
    onState(callback: (state: PermissionsView) => void): void;
    open(target: 'accessibility' | 'microphone'): Promise<void>;
    retry(action: 'retry' | 'relaunch' | 'request-microphone'): Promise<void>;
  };
}

interface Window {
  touchSpeakerApp: TouchSpeakerAppApi;
}
