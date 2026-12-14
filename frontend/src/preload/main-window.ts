// Sandboxed preload for the main window (spec janela-principal §10). Exposes only window.touchSpeakerApp,
// with the functions of docs/API.md, "API do preload (window.touchSpeakerApp)" — never a generic
// ipcRenderer, and nothing of the pill (recorder:*, pill:state). Channel names are duplicated from
// src/shared/ipc.ts because a sandboxed preload cannot require local modules; keep both in sync, with
// src/renderer/main-window/global.d.ts. `history` carries the functions of spec historico §10, plus `stats`
// for the cards of Início (FR-HIST-22).
import { contextBridge, ipcRenderer } from 'electron';

const CH = {
  getStrings: 'app:get-strings',
  getStatus: 'app:get-status',
  status: 'app:status',
  getSettings: 'settings:get',
  saveSettings: 'settings:save',
  setGroqKey: 'groq-key:set',
  removeGroqKey: 'groq-key:remove',
  setLoginItem: 'login-item:set',
  relaunch: 'app:relaunch',
  historyList: 'history:list',
  historyCopy: 'history:copy',
  historyDelete: 'history:delete',
  historyClear: 'history:clear',
  historyGetRetention: 'history:get-retention',
  historySetRetention: 'history:set-retention',
  historyStats: 'history:stats',
  historyChanged: 'history:changed',
  dictionaryList: 'dictionary:list',
  dictionaryAdd: 'dictionary:add',
  dictionaryDelete: 'dictionary:delete',
  setTheme: 'theme:set',
  setAppearance: 'appearance:set',
  // spec microfone-e-atalho §10.
  micTestStart: 'mic-test:start',
  micTestStop: 'mic-test:stop',
  micTestLevel: 'mic-test:level',
  micTestEnd: 'mic-test:end',
  microphoneGet: 'microphone:get',
  microphoneSet: 'microphone:set',
  microphoneChanged: 'microphone:changed',
  microphoneOpenSettings: 'microphone:open-settings',
  hotkeyCaptureStart: 'hotkey:capture-start',
  hotkeyCaptureCancel: 'hotkey:capture-cancel',
  hotkeyCapture: 'hotkey:capture',
  hotkeySet: 'hotkey:set',
  updateAction: 'update:action',
  updateReveal: 'update:reveal',
  // spec primeira-execucao §10.
  onboardingFinish: 'onboarding:finish',
  openLink: 'app:open-link',
  // spec distribuicao-windows-macos §10 (the permissions panel, D14).
  permissionsState: 'permissions:state',
  permissionsOpen: 'permissions:open',
  permissionsRetry: 'permissions:retry',
} as const;

contextBridge.exposeInMainWorld('touchSpeakerApp', {
  getStrings: () => ipcRenderer.invoke(CH.getStrings),
  getStatus: () => ipcRenderer.invoke(CH.getStatus),
  // The callback gets the payload only; the IPC event stays here.
  onStatus: (callback: (status: unknown) => void) => {
    ipcRenderer.on(CH.status, (_event, status: unknown) => callback(status));
  },
  getSettings: () => ipcRenderer.invoke(CH.getSettings),
  saveSettings: (input: unknown) => ipcRenderer.invoke(CH.saveSettings, input),
  // The key goes to main once, on save, and never comes back (FR-UI-22).
  setGroqKey: (key: unknown) => ipcRenderer.invoke(CH.setGroqKey, { key }),
  removeGroqKey: () => ipcRenderer.invoke(CH.removeGroqKey),
  setLoginItem: (enabled: unknown) => ipcRenderer.invoke(CH.setLoginItem, { enabled }),
  relaunch: () => ipcRenderer.send(CH.relaunch),
  // The window changes its own theme first (data-theme, synchronously); this persists and applies it in main.
  setTheme: (theme: unknown) => ipcRenderer.invoke(CH.setTheme, { theme }),
  // Same model (aparencia-personalizavel FR-UI-52): the window shows the new appearance first; this persists it.
  setAppearance: (appearance: unknown) => ipcRenderer.invoke(CH.setAppearance, appearance),
  // Spec atualizacao-automatica §10: the action goes as is; main checks shape, state and system (FR-PKG-34).
  updateAction: (input: unknown) => ipcRenderer.invoke(CH.updateAction, input),
  // A click on the notification of a new version: show Início, where its card is (atualizacao-automatica D19).
  onUpdateReveal: (callback: () => void) => {
    ipcRenderer.on(CH.updateReveal, () => callback());
  },
  // Spec microfone-e-atalho §10: the test, the microphone of the card and the change of the hotkey. The window
  // never gets media permission nor audio: only the level and the outcome, through main.
  micTest: {
    start: () => ipcRenderer.invoke(CH.micTestStart),
    stop: (testId: unknown) => ipcRenderer.invoke(CH.micTestStop, { testId }),
    onLevel: (callback: (payload: unknown) => void) => {
      ipcRenderer.on(CH.micTestLevel, (_event, payload: unknown) => callback(payload));
    },
    onEnd: (callback: (payload: unknown) => void) => {
      ipcRenderer.on(CH.micTestEnd, (_event, payload: unknown) => callback(payload));
    },
  },
  microphone: {
    get: () => ipcRenderer.invoke(CH.microphoneGet),
    set: (deviceId: unknown) => ipcRenderer.invoke(CH.microphoneSet, { deviceId }),
    onChanged: (callback: () => void) => {
      ipcRenderer.on(CH.microphoneChanged, () => callback());
    },
    openSettings: () => ipcRenderer.send(CH.microphoneOpenSettings),
  },
  hotkey: {
    captureStart: () => ipcRenderer.invoke(CH.hotkeyCaptureStart),
    captureCancel: () => ipcRenderer.invoke(CH.hotkeyCaptureCancel),
    onCapture: (callback: (payload: unknown) => void) => {
      ipcRenderer.on(CH.hotkeyCapture, (_event, payload: unknown) => callback(payload));
    },
    set: (hotkey: unknown, via: unknown) => ipcRenderer.invoke(CH.hotkeySet, { hotkey, via }),
  },
  // Spec primeira-execucao §10: the result of the guide (closed lists, never the text of its test field) and a fixed
  // link by name — main maps it to its own URL.
  onboarding: {
    finish: (input: unknown) => ipcRenderer.invoke(CH.onboardingFinish, input),
  },
  openLink: (target: unknown) => ipcRenderer.invoke(CH.openLink, { target }),
  // Spec distribuicao-windows-macos §10: states come from main; the window only names a panel or an action.
  permissions: {
    onState: (callback: (state: unknown) => void) => {
      ipcRenderer.on(CH.permissionsState, (_event, state: unknown) => callback(state));
    },
    open: (target: unknown) => ipcRenderer.invoke(CH.permissionsOpen, { target }),
    retry: (action: unknown) => ipcRenderer.invoke(CH.permissionsRetry, { action }),
  },
  // Payloads are validated in main (src/main/history/ipc.ts); nothing here decides anything.
  history: {
    list: (input: unknown) => ipcRenderer.invoke(CH.historyList, input),
    copy: (id: unknown) => ipcRenderer.invoke(CH.historyCopy, { id }),
    delete: (id: unknown) => ipcRenderer.invoke(CH.historyDelete, { id }),
    // `confirmed` comes from the screen's own confirmation: the second lock of history:clear.
    clear: (confirmed: unknown) => ipcRenderer.invoke(CH.historyClear, { confirmed }),
    getRetention: () => ipcRenderer.invoke(CH.historyGetRetention),
    setRetention: (retentionDays: unknown) => ipcRenderer.invoke(CH.historySetRetention, { retentionDays }),
    stats: () => ipcRenderer.invoke(CH.historyStats),
    onChanged: (callback: (payload: unknown) => void) => {
      ipcRenderer.on(CH.historyChanged, (_event, payload: unknown) => callback(payload));
    },
  },
  // Spec dicionario-pessoal §10: validated in main (src/main/dictionary/ipc.ts and service.ts).
  dictionary: {
    list: () => ipcRenderer.invoke(CH.dictionaryList),
    add: (heard: unknown, written: unknown) => ipcRenderer.invoke(CH.dictionaryAdd, { heard, written }),
    delete: (id: unknown) => ipcRenderer.invoke(CH.dictionaryDelete, { id }),
  },
});
