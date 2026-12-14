// The first-run guide (spec primeira-execucao §8): which steps each system shows, where the guide starts, which steps
// the state of the app already satisfies, and the shape of onboarding:finish. Pure, no `electron` (TEST-055). The
// renderer of the main window is a classic script and keeps its own copy of onboardingScreens and firstScreen; the
// test checks both give the same answers. The validator of onboarding:finish lives in main/main-window-ipc.ts.
import type { AccessibilityState, MicrophoneState } from '../main/permissions';
import type { GroqKeyState } from './ipc';

/** The steps the guide reports in onboarding:finish and in the log; "ready" (step 7) is the summary, not reported. */
export const ONBOARDING_STEPS = ['welcome', 'groq_key', 'permissions', 'microphone', 'hotkey', 'test_dictation'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];
export type OnboardingScreen = OnboardingStep | 'ready';
export const STEP_RESULTS = ['done', 'skipped', 'not_shown'] as const;
export type StepResult = (typeof STEP_RESULTS)[number];
export const ONBOARDING_OUTCOMES = ['completed', 'skipped'] as const;
export type OnboardingOutcome = (typeof ONBOARDING_OUTCOMES)[number];

export interface OnboardingFinishInput {
  outcome: OnboardingOutcome;
  steps: Record<OnboardingStep, StepResult>;
}

/** What the guide reads to know whether a step is already done (FR-UI-106, FR-UI-107). */
export interface OnboardingState {
  groqKey: GroqKeyState;
  accessibility: AccessibilityState;
  microphone: MicrophoneState;
}

/** The screens in order: 7 on macOS, 6 on Windows, without the permissions step (FR-UI-104, FR-UI-112). */
export function onboardingScreens(platform: NodeJS.Platform): OnboardingScreen[] {
  return platform === 'darwin'
    ? ['welcome', 'groq_key', 'permissions', 'microphone', 'hotkey', 'test_dictation', 'ready']
    : ['welcome', 'groq_key', 'microphone', 'hotkey', 'test_dictation', 'ready'];
}

/** The steps the state of the app already satisfies: the key stored; on macOS both permissions granted (FR-UI-107). */
export function satisfiedSteps(state: OnboardingState): OnboardingStep[] {
  const done: OnboardingStep[] = [];
  if (state.groqKey === 'stored') done.push('groq_key');
  if (state.accessibility === 'granted' && state.microphone === 'granted') done.push('permissions');
  return done;
}

/**
 * Where the guide starts (FR-UI-106): from Configurações, always the welcome; from the card of Início or after a
 * relaunch, the first of the key and permissions steps still to do, else the microphone.
 */
export function firstScreen(entry: 'start' | 'continue', platform: NodeJS.Platform, state: OnboardingState): OnboardingScreen {
  if (entry === 'start') return 'welcome';
  const done = satisfiedSteps(state);
  const pending = onboardingScreens(platform).find((s) => (s === 'groq_key' || s === 'permissions') && !done.includes(s));
  return pending ?? 'microphone';
}
