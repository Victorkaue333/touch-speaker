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
  keyboardHook: boolean;
  recording: boolean;
  hotkey: HotkeyName;
  holdThresholdMs: number;
  howTo: string[];
  microphone: MicrophoneSource;
  theme: ThemePreference;
  appearance: Appearance;
  update: UpdateView;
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
}

type UpdateActionInput =
  | { action: 'check' | 'download' | 'install' | 'open-release' | 'skip' }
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
  hotkey: HotkeyName;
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
  microphone: MicrophoneSource;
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
  navSoon: string;
  sidebarCollapse: string;
  sidebarExpand: string;
  homeHowTo: string;
  homeHotkey: string;
  homeState: string;
  homeKey: string;
  stateReady: string;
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
  dictionarySoon: string;
  history: HistoryStrings;
  retention: RetentionStrings;
  home: HomeHistoryStrings;
  status: WindowStatusStrings;
  theme: ThemeStrings;
  settingsPages: SettingsPagesStrings;
  appearance: AppearanceStrings;
  update: UpdateStrings;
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
  /** "{tecla}" is replaced by the hotkey, drawn as a key cap. */
  subtitle: string;
  heroReady: string;
  setupTitle: string;
  voiceCommandsNote: string;
  liveCaptionNote: string;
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
  /** Spec historico §10 (+ stats, FR-HIST-22). */
  history: HistoryApi;
}

interface Window {
  touchSpeakerApp: TouchSpeakerAppApi;
}
