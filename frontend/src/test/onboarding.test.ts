import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { APP_LINKS, asAppLinkInput, asOnboardingFinishInput, isPageUrl } from '../main/main-window-ipc';
import { mainWindowStrings } from '../main/strings';
import {
  firstScreen,
  ONBOARDING_STEPS,
  type OnboardingState,
  onboardingScreens,
  satisfiedSteps,
} from '../shared/onboarding';
import { rendererFunction } from './renderer-source';

// TEST-055 and TEST-057 — spec docs/spec/features/primeira-execucao.md §14 (FR-UI-104, 106, 107, 112, 126, 127).

const none: OnboardingState = { groqKey: 'none', accessibility: 'denied', microphone: 'not-determined' };
const keyOnly: OnboardingState = { groqKey: 'stored', accessibility: 'denied', microphone: 'not-determined' };
const all: OnboardingState = { groqKey: 'stored', accessibility: 'granted', microphone: 'granted' };
const windows: OnboardingState = { groqKey: 'stored', accessibility: 'not-applicable', microphone: 'granted' };

describe('the steps of the guide (FR-UI-104, 106, 107, 112)', () => {
  it('7 screens on macOS, 6 on Windows without the permissions step', () => {
    assert.deepEqual(onboardingScreens('darwin'), ['welcome', 'groq_key', 'permissions', 'microphone', 'hotkey', 'test_dictation', 'ready']);
    assert.deepEqual(onboardingScreens('win32'), ['welcome', 'groq_key', 'microphone', 'hotkey', 'test_dictation', 'ready']);
  });

  it('the state satisfies the key when stored, and the permissions when both are granted', () => {
    assert.deepEqual(satisfiedSteps(none), []);
    assert.deepEqual(satisfiedSteps({ ...none, groqKey: 'env' }), []);
    assert.deepEqual(satisfiedSteps(keyOnly), ['groq_key']);
    assert.deepEqual(satisfiedSteps(all), ['groq_key', 'permissions']);
    assert.deepEqual(satisfiedSteps(windows), ['groq_key']);
  });

  it('Configurações starts at the welcome; the card and the relaunch at the first step still to do', () => {
    assert.equal(firstScreen('start', 'darwin', all), 'welcome');
    assert.equal(firstScreen('continue', 'win32', none), 'groq_key');
    assert.equal(firstScreen('continue', 'darwin', keyOnly), 'permissions');
    assert.equal(firstScreen('continue', 'darwin', all), 'microphone');
    assert.equal(firstScreen('continue', 'win32', windows), 'microphone');
  });

  it('the copies in the window script give the same answers (a classic script cannot import them)', () => {
    const screens = rendererFunction<typeof onboardingScreens>('onboardingScreens');
    const satisfied = rendererFunction<typeof satisfiedSteps>('satisfiedSteps');
    const first = rendererFunction<typeof firstScreen>('firstScreen', { onboardingScreens: screens, satisfiedSteps: satisfied });
    for (const platform of ['win32', 'darwin'] as const) {
      assert.deepEqual(screens(platform), onboardingScreens(platform));
      for (const state of [none, keyOnly, all, windows]) {
        assert.deepEqual(satisfied(state), satisfiedSteps(state));
        for (const entry of ['start', 'continue'] as const) assert.equal(first(entry, platform, state), firstScreen(entry, platform, state));
      }
    }
  });
});

describe('onboarding:finish (FR-UI-126)', () => {
  const steps = Object.fromEntries(ONBOARDING_STEPS.map((s) => [s, 'done'])) as Record<string, string>;
  it('accepts exact keys at both levels with values from the closed lists', () => {
    assert.deepEqual(asOnboardingFinishInput([{ outcome: 'completed', steps }]), { outcome: 'completed', steps });
    const mixed = { ...steps, permissions: 'not_shown', microphone: 'skipped' };
    assert.deepEqual(asOnboardingFinishInput([{ outcome: 'skipped', steps: mixed }]), { outcome: 'skipped', steps: mixed });
  });

  it('drops anything else (ipc_rejected)', () => {
    const { welcome: _w, ...missing } = steps;
    for (const bad of [
      [],
      [{ outcome: 'completed' }],
      [{ outcome: 'done', steps }],
      [{ outcome: 'completed', steps, extra: 1 }],
      [{ outcome: 'completed', steps: { ...steps, extra: 'done' } }],
      [{ outcome: 'completed', steps: missing }],
      [{ outcome: 'completed', steps: { ...steps, hotkey: 'maybe' } }],
      [{ outcome: 'completed', steps: { ...steps, test_dictation: 'texto ditado' } }],
      [{ outcome: 'completed', steps: [] }],
      [{ outcome: 'completed', steps }, 1],
    ]) {
      assert.equal(asOnboardingFinishInput(bad), null, JSON.stringify(bad));
    }
  });
});

describe('app:open-link (FR-UI-127) and the guide in the window', () => {
  it('only { target: "groq-keys" }, mapped to the fixed page of keys of the Groq console', () => {
    assert.deepEqual(asAppLinkInput([{ target: 'groq-keys' }]), { target: 'groq-keys' });
    assert.equal(APP_LINKS['groq-keys'], 'https://console.groq.com/keys');
    for (const bad of [[], [{ target: 'https://evil.example' }], [{ url: 'https://console.groq.com/keys' }], [{ target: 'groq-keys', url: 'x' }], ['groq-keys']]) {
      assert.equal(asAppLinkInput(bad), null, JSON.stringify(bad));
    }
  });

  it('the page with #onboarding and #onboarding-resume is still the window page (FR-UI-33)', () => {
    const page = path.resolve('C:/app/dist/renderer/main-window/index.html');
    const url = pathToFileURL(page).href;
    assert.ok(isPageUrl(`${url}#onboarding`, page, 'win32'));
    assert.ok(isPageUrl(`${url}#onboarding-resume`, page, 'win32'));
  });

  it('AppStatus carries onboardingDone on both sides of the contract, and the texts of the guide exist', () => {
    const src = (...parts: string[]) => readFileSync(path.join(__dirname, '..', '..', 'src', ...parts), 'utf8');
    assert.match(src('shared', 'ipc.ts'), /onboardingDone: boolean;/);
    assert.match(src('renderer', 'main-window', 'global.d.ts'), /onboardingDone: boolean;/);
    assert.match(src('main', 'index.ts'), /onboardingDone,\n/);
    const win = mainWindowStrings('win32').onboarding;
    const mac = mainWindowStrings('darwin').onboarding;
    assert.equal(win.stepOf, 'Passo {n} de {total}');
    assert.match(win.testHint, /Ctrl\+V/);
    assert.match(mac.testHint, /⌘V/);
    assert.match(win.hotkeyDown, /bandeja/);
    assert.match(mac.hotkeyDown, /Acessibilidade/);
  });

  it('the text of the test field never leaves the window: no bridge call reads it (C1, FR-UI-119)', () => {
    const script = readFileSync(path.join(__dirname, '..', '..', 'src', 'renderer', 'main-window', 'main-window.ts'), 'utf8');
    const reads = [...script.matchAll(/onbTestField\.value[^\n]*/g)].map((m) => m[0]);
    assert.ok(reads.length >= 2);
    for (const line of reads) assert.doesNotMatch(line, /bridge|console|announce/);
    assert.match(script, /onbTestField\.value = '';/);
  });
});
