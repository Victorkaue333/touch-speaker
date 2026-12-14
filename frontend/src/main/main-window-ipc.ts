// Validation of the IPC of the main window (spec janela-principal FR-UI-33, §10): the renderer is
// untrusted. A message is accepted only from the main window that is open, from its top frame, loaded from
// the app's own index.html, and only with the exact payload shape of §10; anything else is dropped and
// logged as ipc_rejected. Same style as asStarted / asResult of the pill (src/main/index.ts).
// No `electron` import (TEST-009).
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPEARANCE_KEYS, type Appearance, isAppearanceValue } from '../shared/appearance';
import { type AppLinkTarget, EDITABLE_SETTINGS_KEYS, type PermissionsRetryAction, type UpdateActionInput } from '../shared/ipc';
import { ONBOARDING_OUTCOMES, ONBOARDING_STEPS, type OnboardingFinishInput, type OnboardingStep, STEP_RESULTS, type StepResult } from '../shared/onboarding';
import { isThemePreference, type ThemePreference } from '../shared/theme';
import { normalizeGroqKey } from './credentials';
import type { SettingsTarget } from './permissions';
import type { SettingsInput } from './settings';

/** Longest string accepted in a settings field before validation; real values are a few characters. */
const MAX_SETTINGS_STRING = 64;

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const own = Object.keys(value);
  return own.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

const shortString = (value: unknown): value is string => typeof value === 'string' && value.length <= MAX_SETTINGS_STRING;

/** Channels without payload accept no argument at all. */
export function isEmptyPayload(args: readonly unknown[]): boolean {
  return args.length === 0;
}

export type GroqKeyInput = { kind: 'rejected' } | { kind: 'invalid_format' } | { kind: 'ok'; key: string };

/**
 * groq-key:set — `{ key: string }` and nothing else, or the message is dropped (ipc_rejected); then the
 * format of FR-UI-19 (invalid_format). The key is never logged, whatever happens.
 */
export function asGroqKeyInput(args: readonly unknown[]): GroqKeyInput {
  const [payload] = args;
  if (args.length !== 1 || !isPlainRecord(payload) || !hasExactKeys(payload, ['key']) || typeof payload.key !== 'string') {
    return { kind: 'rejected' };
  }
  const key = normalizeGroqKey(payload.key);
  return key === null ? { kind: 'invalid_format' } : { kind: 'ok', key };
}

/**
 * settings:save — exactly the eight keys of FR-UI-26, FR-DICT-30 and FR-DICT-57 with the right types, or the message is
 * dropped (ipc_rejected) — including any attempt to send the history retention or, since microfone-e-atalho FR-UI-97,
 * the hotkey through here. Values out of range are not checked here: they become invalid_field in SettingsStore.
 */
export function asSettingsInput(args: readonly unknown[]): SettingsInput | null {
  const [payload] = args;
  if (args.length !== 1 || !isPlainRecord(payload) || !hasExactKeys(payload, EDITABLE_SETTINGS_KEYS)) return null;
  const { holdThresholdMs, maxRecordingMs, language, model, pillPosition, sounds, voiceCommands, liveCaption } = payload;
  if (!shortString(language) || !shortString(model) || !shortString(pillPosition)) return null;
  if (typeof holdThresholdMs !== 'number' || typeof maxRecordingMs !== 'number') return null;
  if (typeof sounds !== 'boolean' || typeof voiceCommands !== 'boolean' || typeof liveCaption !== 'boolean') return null;
  return { holdThresholdMs, maxRecordingMs, language, model, pillPosition, sounds, voiceCommands, liveCaption };
}

/**
 * hotkey:set — `{ hotkey: string, via: 'capture' | 'select' }` and nothing else (microfone-e-atalho §10). Whether the
 * name is a hotkey of this system is checked after (invalid_hotkey), with keys.isHotkeyName.
 */
export function asHotkeySetInput(args: readonly unknown[]): { hotkey: string; via: 'capture' | 'select' } | null {
  const [payload] = args;
  if (args.length !== 1 || !isPlainRecord(payload) || !hasExactKeys(payload, ['hotkey', 'via'])) return null;
  const { hotkey, via } = payload;
  if (!shortString(hotkey) || (via !== 'capture' && via !== 'select')) return null;
  return { hotkey, via };
}

/** theme:set — `{ theme: 'system' | 'light' | 'dark' }` and nothing else (FR-UI-40). */
export function asThemeInput(args: readonly unknown[]): { theme: ThemePreference } | null {
  const [payload] = args;
  if (args.length !== 1 || !isPlainRecord(payload) || !hasExactKeys(payload, ['theme'])) return null;
  return isThemePreference(payload.theme) ? { theme: payload.theme } : null;
}

/**
 * appearance:set — exactly the six fields of aparencia-personalizavel §10, each from its closed list, and nothing
 * else (FR-UI-53); anything else is dropped (ipc_rejected).
 */
export function asAppearanceInput(args: readonly unknown[]): Appearance | null {
  const [payload] = args;
  if (args.length !== 1 || !isPlainRecord(payload) || !hasExactKeys(payload, APPEARANCE_KEYS)) return null;
  if (!APPEARANCE_KEYS.every((key) => isAppearanceValue(key, payload[key]))) return null;
  return payload as unknown as Appearance; // every key checked just above
}

/** login-item:set — `{ enabled: boolean }` and nothing else. */
export function asLoginItemInput(args: readonly unknown[]): { enabled: boolean } | null {
  const [payload] = args;
  if (args.length !== 1 || !isPlainRecord(payload) || !hasExactKeys(payload, ['enabled'])) return null;
  return typeof payload.enabled === 'boolean' ? { enabled: payload.enabled } : null;
}

const UPDATE_ACTIONS = ['check', 'download', 'install', 'open-release', 'skip', 'seen'] as const;

/**
 * update:action (spec atualizacao-automatica §10, FR-PKG-34) — `{ action }` with one of the five actions, or
 * `{ action: 'set-auto-check', enabled: boolean }`, and nothing else. Whether the action fits the state and the
 * system is the UpdateController's call.
 */
export function asUpdateActionInput(args: readonly unknown[]): UpdateActionInput | null {
  const [payload] = args;
  if (args.length !== 1 || !isPlainRecord(payload)) return null;
  if (payload.action === 'set-auto-check') {
    return hasExactKeys(payload, ['action', 'enabled']) && typeof payload.enabled === 'boolean'
      ? { action: 'set-auto-check', enabled: payload.enabled }
      : null;
  }
  const action = UPDATE_ACTIONS.find((a) => a === payload.action);
  return action && hasExactKeys(payload, ['action']) ? { action } : null;
}

/**
 * onboarding:finish (spec primeira-execucao FR-UI-126) — `{ outcome, steps }` with exact keys at both levels and values
 * from the closed lists, or the message is dropped (ipc_rejected).
 */
export function asOnboardingFinishInput(args: readonly unknown[]): OnboardingFinishInput | null {
  const [payload] = args;
  if (args.length !== 1 || !isPlainRecord(payload) || !hasExactKeys(payload, ['outcome', 'steps'])) return null;
  const outcome = ONBOARDING_OUTCOMES.find((o) => o === payload.outcome);
  const steps = payload.steps;
  if (!outcome || !isPlainRecord(steps) || !hasExactKeys(steps, ONBOARDING_STEPS)) return null;
  if (!ONBOARDING_STEPS.every((step) => STEP_RESULTS.some((r) => r === steps[step]))) return null;
  return { outcome, steps: { ...steps } as Record<OnboardingStep, StepResult> }; // every key checked just above
}

/** The fixed addresses app:open-link may open (FR-UI-127). The Groq quickstart links "create an API Key" here. */
export const APP_LINKS: Readonly<Record<AppLinkTarget, string>> = {
  'groq-keys': 'https://console.groq.com/keys',
};

/** app:open-link — `{ target: 'groq-keys' }` and nothing else; never a URL from the renderer (FR-UI-127). */
export function asAppLinkInput(args: readonly unknown[]): { target: AppLinkTarget } | null {
  const [payload] = args;
  if (args.length !== 1 || !isPlainRecord(payload) || !hasExactKeys(payload, ['target'])) return null;
  return payload.target === 'groq-keys' ? { target: 'groq-keys' } : null;
}

/** permissions:open (distribuicao-windows-macos §10) — `{ target: 'accessibility' | 'microphone' }` and nothing else. */
export function asPermissionsOpenInput(args: readonly unknown[]): { target: SettingsTarget } | null {
  const [payload] = args;
  if (args.length !== 1 || !isPlainRecord(payload) || !hasExactKeys(payload, ['target'])) return null;
  return payload.target === 'accessibility' || payload.target === 'microphone' ? { target: payload.target } : null;
}

const RETRY_ACTIONS: readonly PermissionsRetryAction[] = ['retry', 'relaunch', 'request-microphone'];

/** permissions:retry (distribuicao-windows-macos §10) — `{ action: 'retry' | 'relaunch' | 'request-microphone' }`. */
export function asPermissionsRetryInput(args: readonly unknown[]): { action: PermissionsRetryAction } | null {
  const [payload] = args;
  if (args.length !== 1 || !isPlainRecord(payload) || !hasExactKeys(payload, ['action'])) return null;
  const action = RETRY_ACTIONS.find((a) => a === payload.action);
  return action ? { action } : null;
}

// ---- Sender -----------------------------------------------------------------------------------------

/** The part of an IPC event's senderFrame the check needs. */
export interface FrameIdentity {
  url: string;
  /** The frame has no parent: it is the page itself, not an iframe. */
  isTop: boolean;
}

function samePath(a: string, b: string, platform: NodeJS.Platform): boolean {
  const left = path.resolve(a);
  const right = path.resolve(b);
  return platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right;
}

/**
 * The URL is the app's own index.html of the main window: `file:`, no query, same path (case-insensitive on
 * Windows; the hash that opens the first-run guide is allowed).
 */
export function isPageUrl(url: string, pageFile: string, platform: NodeJS.Platform = process.platform): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'file:' || parsed.search !== '' || parsed.host !== '') return false;
  parsed.hash = '';
  let file: string;
  try {
    file = fileURLToPath(parsed);
  } catch {
    return false;
  }
  return samePath(file, pageFile, platform);
}

/**
 * FR-UI-33: the sender is the webContents of the main window open right now (`current` is read at each
 * message, since the window is recreated), the message comes from its top frame, and that frame shows the
 * app's index.html. A closed window (`current` null) refuses everything.
 */
export function isMainWindowSender(
  sender: unknown,
  frame: FrameIdentity | null,
  current: unknown,
  pageFile: string,
  platform: NodeJS.Platform = process.platform,
): boolean {
  if (current === null || current === undefined || sender !== current) return false;
  if (!frame || !frame.isTop) return false;
  return isPageUrl(frame.url, pageFile, platform);
}
