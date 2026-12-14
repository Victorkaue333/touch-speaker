// Main window renderer (spec janela-principal §7): sidebar, Início, Histórico (spec historico §7), Dicionário (spec
// dicionario-pessoal), Configurações in four sub-pages (spec aparencia-personalizavel). Classic script (no imports):
// loaded by index.html with `defer`; types in global.d.ts. No text of its own — every text comes from main through app:get-strings (or ready in an answer)
// and goes in with textContent, never innerHTML (FR-UI-10; spec historico RISK-novo-7: a dictated text can
// contain anything). Nothing is kept in the browser (no localStorage, no IndexedDB). The Groq key lives here
// only between typing and "Salvar chave": the field is cleared after the answer (FR-UI-22). Dictated text
// lives here only while a list is on screen.

type SectionName = 'home' | 'history' | 'dictionary' | 'settings';
type SubpageName = 'general' | 'dictation' | 'history' | 'appearance';
type Tone = 'normal' | 'ok' | 'warning' | 'error';

const SECTIONS: readonly SectionName[] = ['home', 'history', 'dictionary', 'settings'];
const SUBPAGES: readonly SubpageName[] = ['general', 'dictation', 'history', 'appearance'];
const FIELD_IDS: Readonly<Record<keyof EditableSettings, string>> = {
  holdThresholdMs: 'f-hold',
  maxRecordingMs: 'f-max',
  language: 'f-language',
  model: 'f-model',
  pillPosition: 'f-pill',
  sounds: 'f-sounds',
  voiceCommands: 'f-voice-commands',
  liveCaption: 'f-live-caption',
};

const bridge = window.touchSpeakerApp;
let texts: MainWindowStrings | null = null;
let currentStatus: AppStatus | null = null;
let settingsView: SettingsView | null = null;
let settingsRequest = 0;
let currentSection: SectionName = 'home';
let currentSubpage: SubpageName = 'general';
/** The version already reported as seen (atualizacao-automatica D19), so a repaint never asks twice. */
let updateSeenSent: string | null = null;

/**
 * An HTML element by id. The HTMLElement base is checked at run time: an inline <svg> is an SVGSVGElement, which
 * has no `hidden` property, so it never passes as one (svgById looks those up). `T` narrows to the tag in
 * index.html (an <input>, a <template>…).
 */
function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!(found instanceof HTMLElement)) throw new Error(`missing #${id}`);
  return found as T;
}

/** An inline <svg> by id. It has no `hidden` property: show and hide it with the attribute (toggleAttribute). */
function svgById(id: string): SVGSVGElement {
  const found = document.getElementById(id);
  if (!(found instanceof SVGSVGElement)) throw new Error(`missing svg#${id}`);
  return found;
}

const navButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.nav-item[data-section]'));
const panels = Array.from(document.querySelectorAll<HTMLElement>('[data-panel]'));
const subnavButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.subnav-item[data-subpage]'));
const subpagePanels = Array.from(document.querySelectorAll<HTMLElement>('[data-subpage-panel]'));
/**
 * The scroll areas: the body of each section, each sub-page of Configurações and, in the master-detail Histórico,
 * its two columns (their headers never scroll).
 */
const scrollAreas = Array.from(document.querySelectorAll<HTMLElement>('.section-body, .subpage, .history-master, .history-detail'));
const keyInput = byId<HTMLInputElement>('key-input');
const keySave = byId<HTMLButtonElement>('key-save');
const keyRemove = byId<HTMLButtonElement>('key-remove');
const keyConfirm = byId<HTMLButtonElement>('key-confirm');
const keyCancel = byId<HTMLButtonElement>('key-cancel');
const keyStatus = byId<HTMLParagraphElement>('key-status');
const prefsStatus = byId<HTMLParagraphElement>('prefs-status');
const restartBanner = byId<HTMLDivElement>('restart-banner');
const loginSwitch = byId<HTMLInputElement>('login-switch');
const loginNote = byId<HTMLParagraphElement>('login-note');
const loginStatus = byId<HTMLParagraphElement>('login-status');
// The hotkey is outside settings:save: it goes through hotkey:set and applies at once (microfone-e-atalho FR-UI-93, 97).
const hotkeySelect = byId<HTMLSelectElement>('f-hotkey');
const holdInput = byId<HTMLInputElement>(FIELD_IDS.holdThresholdMs);
const maxInput = byId<HTMLInputElement>(FIELD_IDS.maxRecordingMs);
const languageInput = byId<HTMLInputElement>(FIELD_IDS.language);
const modelSelect = byId<HTMLSelectElement>(FIELD_IDS.model);
const pillSelect = byId<HTMLSelectElement>(FIELD_IDS.pillPosition);
const soundsInput = byId<HTMLInputElement>(FIELD_IDS.sounds);
const voiceCommandsInput = byId<HTMLInputElement>(FIELD_IDS.voiceCommands);
const liveCaptionInput = byId<HTMLInputElement>(FIELD_IDS.liveCaption);
// Histórico, Início and the retention control (spec historico §7).
const live = byId<HTMLParagraphElement>('live');
const historySearch = byId<HTMLInputElement>('history-search');
const historyClearButton = byId<HTMLButtonElement>('history-clear');
const historyConfirm = byId<HTMLDivElement>('history-confirm');
const historyConfirmOk = byId<HTMLButtonElement>('history-confirm-ok');
const historyConfirmCancel = byId<HTMLButtonElement>('history-confirm-cancel');
const historyMore = byId<HTMLButtonElement>('history-more');
const retentionDaysInput = byId<HTMLInputElement>('retention-days-input');
const retentionConfirm = byId<HTMLDivElement>('retention-confirm');
const retentionStatus = byId<HTMLParagraphElement>('retention-status');
const retentionError = byId<HTMLSpanElement>('retention-error');
const ICONS = {
  copy: byId<HTMLTemplateElement>('icon-copy'),
  trash: byId<HTMLTemplateElement>('icon-trash'),
  check: byId<HTMLTemplateElement>('icon-check'),
  alert: byId<HTMLTemplateElement>('icon-alert'),
};

function isSection(value: string | undefined): value is SectionName {
  return SECTIONS.some((s) => s === value);
}

function isSubpage(value: string | undefined): value is SubpageName {
  return SUBPAGES.some((s) => s === value);
}

// ---- Texts ----------------------------------------------------------------------------------------

/** A text of MainWindowStrings by key, dotted for the nested groups ("history.copy"). */
function textAt(s: MainWindowStrings, key: string): string | null {
  let value: unknown = s;
  for (const part of key.split('.')) {
    value = typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[part] : undefined;
  }
  return typeof value === 'string' ? value : null;
}

function applyTexts(s: MainWindowStrings): void {
  for (const node of document.querySelectorAll<HTMLElement>('[data-text]')) {
    const value = textAt(s, node.dataset.text ?? '');
    if (value !== null) node.textContent = value;
  }
  for (const node of document.querySelectorAll<HTMLElement>('[data-label]')) {
    const key = node.dataset.label as keyof EditableSettings;
    const value = s.fieldLabels[key];
    if (typeof value === 'string') node.textContent = value;
  }
}

/**
 * The options of a customizable select (docs/DESIGN.md §6.5): the Lucide check (shown only on the chosen one,
 * by CSS) and the label. The trigger <button> of index.html stays as the first child. `swatch` names the data-*
 * key of a colour sample before the label (Aparência, FR-UI-62): tokens.css paints it from the value, and the
 * trigger shows it too, since selectedcontent copies the chosen option.
 */
function fillOptions(select: HTMLSelectElement, entries: [string, string][], swatch?: 'accent' | 'pillBg' | 'pillMeter'): void {
  for (const old of Array.from(select.querySelectorAll('option'))) old.remove();
  const check = byId<HTMLTemplateElement>('icon-option-check');
  select.append(
    ...entries.map(([value, label]) => {
      const option = document.createElement('option');
      option.value = value;
      const text = document.createElement('span');
      text.textContent = label;
      option.append(check.content.firstElementChild?.cloneNode(true) ?? document.createTextNode(''));
      if (swatch) {
        const sample = document.createElement('span');
        sample.className = 'swatch';
        sample.dataset[swatch] = value;
        option.append(sample);
      }
      option.append(text);
      return option;
    }),
  );
}

/**
 * The answer of an action, in its role="status" line: `ok` for a success ("Chave salva", "Preferências salvas",
 * "Salvo"…), in the accent; `error` in the error colour; `normal` in the text colour. The words always say it.
 */
function setMessage(target: HTMLElement, text: string, tone: 'normal' | 'ok' | 'error' = 'normal'): void {
  target.textContent = text;
  if (tone === 'normal') delete target.dataset.tone;
  else target.dataset.tone = tone;
}

function setTone(card: HTMLElement, tone: Tone): void {
  if (tone === 'normal') delete card.dataset.tone;
  else card.dataset.tone = tone;
}

function keyText(s: MainWindowStrings, state: GroqKeyState): string {
  switch (state) {
    case 'stored':
      return s.keyStored;
    case 'env':
      return s.keyEnv;
    case 'unreadable':
      return s.keyUnreadable;
    case 'none':
      return s.keyNone;
  }
}

// ---- Navigation (FR-UI-08, FR-UI-09): same page, the URL never changes ------------------------------

/**
 * Shows one section. `focusTitle`: the focus goes to its <h1> (tabindex="-1"), so a screen reader says where it
 * landed; false only at start, which never takes the focus (init).
 */
function showSection(name: SectionName, focusTitle = true): void {
  if (name !== 'home') leaveHome();
  currentSection = name;
  for (const button of navButtons) {
    if (button.dataset.section === name) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  for (const panel of panels) panel.hidden = panel.dataset.panel !== name;
  // A new section starts at its top; the header sits above the scroll area, never over it.
  for (const area of scrollAreas) area.scrollTop = 0;
  if (focusTitle) panels.find((panel) => panel.dataset.panel === name)?.querySelector<HTMLElement>('.section-title')?.focus();
  cancelRemove();
  cancelClear();
  cancelEntryDelete = null;
  pendingDeleteFocus = null;
  if (name === 'settings') {
    // Configurações always opens on Geral; the entries that need another sub-page switch right after (FR-UI-58).
    showSubpage('general');
    void loadSettings();
    void loadRetention();
  } else if (name === 'home') {
    void loadHome();
    void loadMicrophone();
  } else if (name === 'history') {
    void loadHistory('fresh');
  } else if (name === 'dictionary') {
    void loadDictionary();
  }
  reportUpdateSeen();
}

for (const button of navButtons) {
  button.addEventListener('click', () => {
    const name = button.dataset.section;
    if (isSection(name)) showSection(name);
  });
}

/** One sub-page of Configurações at a time, the current one in aria-current (aparencia-personalizavel FR-UI-57). */
function showSubpage(name: SubpageName): void {
  currentSubpage = name;
  for (const button of subnavButtons) {
    if (button.dataset.subpage === name) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  for (const panel of subpagePanels) {
    panel.hidden = panel.dataset.subpagePanel !== name;
    panel.scrollTop = 0;
  }
  cancelRemove();
  cancelRetentionShorten();
  reportUpdateSeen();
}

for (const button of subnavButtons) {
  button.addEventListener('click', () => {
    const name = button.dataset.subpage;
    if (isSubpage(name)) showSubpage(name);
  });
}

// ---- Início (FR-UI-11…14; redrawn on 14/dez/2026, docs/DESIGN.md §6.5) -----------------------------

function missingKey(status: AppStatus): boolean {
  return status.groqKey === 'none' || status.groqKey === 'unreadable';
}

/** Bom dia from 5:00, Boa tarde from 12:00, Boa noite from 18:00 — the local hour. */
function greetingFor(home: HomeHistoryStrings, hour: number): string {
  if (hour >= 5 && hour < 12) return home.greetingMorning;
  if (hour >= 12 && hour < 18) return home.greetingAfternoon;
  return home.greetingEvening;
}

/** The title of Início greets by the hour, with a short line under it (how to dictate is in "Pronto para ditar"). */
function renderGreeting(s: MainWindowStrings): void {
  byId('home-title').textContent = greetingFor(s.home, new Date().getHours());
  byId('home-subtitle').textContent = s.home.subtitle;
}

type SetupCard = 'key' | 'history' | 'voice' | 'caption';

/** One status card of "Configuração": the note under its title and the badge, the tone on the badge. */
function renderSetupCard(name: SetupCard, tone: Tone, note: string, badge: string): void {
  byId(`setup-${name}-note`).textContent = note;
  const pill = byId(`setup-${name}-badge`);
  pill.textContent = badge;
  setTone(pill, tone);
}

function renderStatus(): void {
  const s = texts;
  const status = currentStatus;
  if (!s || !status) return;
  const keyName = s.hotkeyNames[status.hotkey];
  byId('home-hotkey').textContent = keyName;
  renderGreeting(s);
  byId('home-howto').replaceChildren(
    ...status.howTo.map((line) => {
      const item = document.createElement('li');
      item.textContent = line;
      return item;
    }),
  );

  const noKey = missingKey(status);
  const stateCard = byId('home-state-card');
  if (!status.keyboardHook) {
    setTone(stateCard, 'error');
    byId('home-state').textContent = s.stateHookDown;
  } else if (status.recording) {
    setTone(stateCard, 'normal');
    byId('home-state').textContent = s.stateListening;
  } else if (noKey) {
    setTone(stateCard, 'warning');
    byId('home-state').textContent = s.stateNoKey;
  } else {
    setTone(stateCard, 'ok');
    byId('home-state').textContent = s.home.heroReady;
  }
  renderHeroActions(s, status);
  // The version at the foot of the sidebar (microfone-e-atalho FR-UI-98, D14).
  const version = s.sidebarVersion.split('{v}').join(status.version);
  byId('sidebar-version').textContent = status.packaged ? version : `${version} · ${s.sidebarVersionDev}`;
  byId('home-configure').hidden = !noKey;
  // Continuar a configuração (FR-UI-124): only while the guide is not finished.
  byId('onb-card').hidden = status.onboardingDone;

  // Configuração · Chave da Groq (the four key states stay as its note) and the provider card of the sidebar.
  renderSetupCard('key', noKey ? 'warning' : 'ok', keyText(s, status.groqKey), noKey ? s.status.keyMissing : s.status.keyReady);
  const provider = byId('sidebar-status-badge');
  provider.textContent = noKey ? s.status.noKey : s.status.ready;
  setTone(provider, noKey ? 'warning' : 'ok');
  renderChip();

  // Configurações · chave
  byId('settings-key-state').textContent = keyText(s, status.groqKey);
  const canRemove = status.groqKey === 'stored';
  byId('key-remove-row').hidden = !canRemove;
  if (!canRemove) cancelRemove();

  renderUpdate(s, status.update);
}

// ---- Status chip (14/dez/2026): the live state at the top right of every section ---------------------
// Only what the window already receives: app:status (hotkey, recording, key) and history:changed for "Colado". There
// is no "Transcrevendo" nor dictation error here: the window does not get them (they live in the session).

const PASTED_VISIBLE_MS = 4000;
let pastedUntil = 0;
let chipShown = '';

function renderChip(): void {
  const s = texts;
  const status = currentStatus;
  if (!s || !status) return;
  if (status.recording) pastedUntil = 0; // a new dictation: the last "Colado" no longer applies
  let state: 'ready' | 'listening' | 'pasted' | 'warning' | 'error' = 'ready';
  let text = s.status.ready;
  if (!status.keyboardHook) [state, text] = ['error', s.status.hookDown];
  else if (status.recording) [state, text] = ['listening', s.status.listening];
  else if (missingKey(status)) [state, text] = ['warning', s.status.noKey];
  else if (Date.now() < pastedUntil) [state, text] = ['pasted', s.status.pasted];
  // Each app:status redraws Início; the live region only changes (and speaks) when the state does.
  if (`${state} ${text}` === chipShown) return;
  chipShown = `${state} ${text}`;
  // The one .badge: Pronto, Ouvindo and Colado in the accent tone, a dot for the first two and the check for Colado,
  // the warning glyph for the other two.
  const chip = byId('status-chip');
  chip.dataset.state = state;
  chip.dataset.tone = state === 'listening' ? 'recording' : state === 'warning' || state === 'error' ? state : 'ok';
  const icon = state === 'pasted' ? ICONS.check : state === 'warning' || state === 'error' ? ICONS.alert : null;
  if (icon) delete chip.dataset.dot;
  else chip.dataset.dot = '';
  byId('status-chip-icon').replaceChildren(...(icon ? [iconFrom(icon)] : []));
  byId('status-chip-text').textContent = text;
  byId<HTMLImageElement>('home-mascot').src = `../mascot/${MASCOT_OF_CHIP[state]}`;
}

/**
 * The mascot of "Pronto para ditar" for each state of the chip: only what the window receives. There is no
 * "transcrevendo" here: the window does not get that state (it lives in the session).
 */
const MASCOT_OF_CHIP = {
  ready: 'pronto-128.png',
  listening: 'ouvindo-128.png',
  pasted: 'colado-128.png',
  warning: 'erro.svg',
  error: 'erro.svg',
};

/**
 * history:changed "saved" comes right after a dictation ends: the newest entry's status (never its text) says whether
 * it was pasted.
 */
async function notePasted(): Promise<void> {
  try {
    const [newest] = (await bridge.history.list({ limit: 1 })).entries;
    if (newest?.status !== 'inserted') return;
  } catch {
    return;
  }
  pastedUntil = Date.now() + PASTED_VISIBLE_MS;
  renderChip();
  window.setTimeout(renderChip, PASTED_VISIBLE_MS);
}

// "Configurar chave" and the Chave da Groq card both open Configurações › Geral on the key field (FR-UI-59).
function openKeySettings(): void {
  showSection('settings', false);
  keyInput.focus();
}

// "Abrir Configurações" of Histórico and of "Ditados recentes", and the Histórico card: the Histórico sub-page (FR-UI-60).
function openRetentionSettings(): void {
  showSection('settings');
  showSubpage('history');
}

/** The Pontuação and Legenda cards: Configurações › Ditado, on their switch. */
function openDictationSettings(field: HTMLInputElement): void {
  showSection('settings', false);
  showSubpage('dictation');
  field.focus();
}

byId('home-configure').addEventListener('click', openKeySettings);
byId('setup-key').addEventListener('click', openKeySettings);
byId('setup-history').addEventListener('click', openRetentionSettings);
byId('setup-voice').addEventListener('click', () => openDictationSettings(voiceCommandsInput));
byId('setup-caption').addEventListener('click', () => openDictationSettings(liveCaptionInput));

// ---- Configurações · chave da Groq (FR-UI-18…22) ---------------------------------------------------

function keyErrorText(s: MainWindowStrings, code: 'invalid_format' | 'encryption_unavailable' | 'write_failed'): string {
  if (code === 'invalid_format') return s.errors.invalidFormat;
  if (code === 'encryption_unavailable') return s.errors.encryptionUnavailable;
  return s.errors.keyWriteFailed;
}

byId<HTMLFormElement>('key-form').addEventListener('submit', (event) => {
  event.preventDefault();
  void saveKey();
});

async function saveKey(): Promise<void> {
  const s = texts;
  if (!s) return;
  keySave.disabled = true;
  keyInput.disabled = true;
  setMessage(keyStatus, '');
  try {
    const result = await bridge.setGroqKey(keyInput.value);
    if (result.ok) setMessage(keyStatus, s.keySaved, 'ok');
    else setMessage(keyStatus, keyErrorText(s, result.code), 'error');
  } catch {
    setMessage(keyStatus, s.errors.keyWriteFailed, 'error');
  } finally {
    // Cleared whatever the answer: the key never stays on screen (FR-UI-18, FR-UI-22).
    keyInput.value = '';
    keyInput.disabled = false;
    keySave.disabled = false;
  }
}

// "Remover chave" asks for confirmation on the screen itself, in two steps (D7).
function cancelRemove(): void {
  keyConfirm.hidden = true;
  keyCancel.hidden = true;
  keyRemove.hidden = false;
}

keyRemove.addEventListener('click', () => {
  keyRemove.hidden = true;
  keyConfirm.hidden = false;
  keyCancel.hidden = false;
  keyCancel.focus();
});

keyCancel.addEventListener('click', () => {
  cancelRemove();
  keyRemove.focus();
});

keyConfirm.addEventListener('click', () => void removeKey());

async function removeKey(): Promise<void> {
  const s = texts;
  if (!s) return;
  keyConfirm.disabled = true;
  try {
    const result = await bridge.removeGroqKey();
    if (result.ok) setMessage(keyStatus, s.keyRemoved, 'ok');
    else setMessage(keyStatus, keyErrorText(s, result.code), 'error');
  } catch {
    setMessage(keyStatus, s.errors.keyWriteFailed, 'error');
  } finally {
    keyConfirm.disabled = false;
    cancelRemove();
  }
}

// Esc never triggers anything destructive here; at most it undoes a confirmation (RISK-013).
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (!keyConfirm.hidden) {
    cancelRemove();
    keyRemove.focus();
  } else if (!historyConfirm.hidden) {
    cancelClear();
    historyClearButton.focus();
  } else if (!retentionConfirm.hidden) {
    cancelRetentionShorten(true);
  } else if (cancelEntryDelete) {
    cancelEntryDelete();
  }
});

// ---- Configurações · Ditado: preferências (FR-UI-26…32), saved on every change (aparencia-personalizavel FR-UI-64) ----

function clearFieldErrors(): void {
  for (const [field, id] of Object.entries(FIELD_IDS)) {
    byId(id).removeAttribute('aria-invalid');
    const error = byId(`e-${field}`);
    error.hidden = true;
    error.textContent = '';
  }
}

/** The field is marked and described; the focus stays where the person put it (the save runs on leaving a field). */
function markInvalid(s: MainWindowStrings, field: keyof EditableSettings): void {
  byId(FIELD_IDS[field]).setAttribute('aria-invalid', 'true');
  const error = byId(`e-${field}`);
  error.textContent = s.errors.invalidField;
  error.hidden = false;
}

/** The eight values of config.json on screen (the screen shows seconds; the contract and config.json are in ms). */
function fillPreferences(values: EditableSettings): void {
  holdInput.value = String(values.holdThresholdMs);
  maxInput.value = String(values.maxRecordingMs / 1000);
  languageInput.value = values.language;
  modelSelect.value = values.model;
  pillSelect.value = values.pillPosition;
  soundsInput.checked = values.sounds;
  voiceCommandsInput.checked = values.voiceCommands;
  liveCaptionInput.checked = values.liveCaption;
  prefsSaved = prefsKey(values);
}

function fillSettings(s: MainWindowStrings, view: SettingsView): void {
  fillOptions(hotkeySelect, view.hotkeys.map((key) => [key, s.hotkeyNames[key]]));
  fillOptions(modelSelect, Object.entries(s.models));
  fillOptions(pillSelect, Object.entries(s.pillPositions));
  fillPreferences(view.values);
  hotkeySelect.value = view.hotkey;
  hotkeyError('');
  byId('prefs-mic').textContent = s.mic.settingsNote;
  restartBanner.hidden = !view.restartPending;
  clearFieldErrors();
  setMessage(prefsStatus, '');

  loginSwitch.checked = view.loginItem.enabled;
  loginSwitch.disabled = !view.loginItem.available;
  loginNote.textContent = view.loginItem.available ? '' : s.loginItemDevOnly;
  loginNote.hidden = view.loginItem.available;
  setMessage(loginStatus, '');
}

/** Configurações re-reads config.json every time it shows (FR-UI-26). */
async function loadSettings(): Promise<void> {
  const s = texts;
  if (!s) return;
  const request = ++settingsRequest;
  try {
    const view = await bridge.getSettings();
    if (request !== settingsRequest) return;
    settingsView = view;
    fillSettings(s, view);
  } catch {
    console.error('settings_get_failed');
  }
}

/** The eight values last saved (or read), as JSON: a change back to them, or a repeated change event, sends nothing. */
let prefsSaved = '';

/** The eight values as JSON in one fixed key order, whatever order main or the screen built them in. */
function prefsKey(values: EditableSettings): string {
  return JSON.stringify(values, Object.keys(FIELD_IDS));
}
let prefsRequest = 0;

// A choice in a list, the checkbox, or leaving a text or number field (or Enter): the `change` event (D6).
// The hotkey list has its own channel (hotkey:set, microfone-e-atalho D10): it never reaches settings:save.
hotkeySelect.addEventListener('change', (event) => {
  event.stopPropagation();
  void saveHotkey(hotkeySelect.value as HotkeyName, 'select');
});
byId<HTMLFormElement>('prefs-form').addEventListener('change', () => void savePreferences());
byId<HTMLFormElement>('prefs-form').addEventListener('submit', (event) => event.preventDefault());

async function savePreferences(): Promise<void> {
  const s = texts;
  if (!s) return;
  const input: EditableSettings = {
    holdThresholdMs: holdInput.valueAsNumber,
    maxRecordingMs: Math.round(maxInput.valueAsNumber * 1000),
    language: languageInput.value,
    model: modelSelect.value as TranscriptionModel,
    pillPosition: pillSelect.value as PillPosition,
    sounds: soundsInput.checked,
    voiceCommands: voiceCommandsInput.checked,
    liveCaption: liveCaptionInput.checked,
  };
  clearFieldErrors();
  if (prefsKey(input) === prefsSaved) {
    setMessage(prefsStatus, '');
    return;
  }
  setMessage(prefsStatus, '');
  // Only the answer of the latest change counts (FR-UI-56 rule, per channel).
  const request = ++prefsRequest;
  try {
    const result = await bridge.saveSettings(input);
    if (request !== prefsRequest) return;
    if (result.ok) {
      prefsSaved = prefsKey(input);
      if (settingsView) settingsView.values = input;
      setMessage(prefsStatus, s.settingsSaved, 'ok');
      restartBanner.hidden = !result.restartPending;
    } else if (result.code === 'invalid_field') {
      // Nothing written: the field stays as typed, marked, until it is fixed (FR-UI-28).
      markInvalid(s, result.field);
      setMessage(prefsStatus, s.errors.invalidField, 'error');
    } else {
      revertPreferences(s);
    }
  } catch {
    if (request === prefsRequest) revertPreferences(s);
  }
}

/** A failed write puts the saved values back on screen and says so (FR-UI-30, FR-UI-64). */
function revertPreferences(s: MainWindowStrings): void {
  if (settingsView) fillPreferences(settingsView.values);
  setMessage(prefsStatus, s.errors.settingsWriteFailed, 'error');
}

byId('restart-now').addEventListener('click', () => bridge.relaunch());

// ---- Início · Testar microfone, card Microfone, Trocar atalho (spec microfone-e-atalho §7) -------------------
// The window never opens the microphone: main runs the test in the hidden pill and sends only the level and the end.
// The change mode is timed by main too (RISK-078); here it is only drawn. Nothing of it is kept between openings.

const micTestButton = byId<HTMLButtonElement>('mic-test');
const hotkeyChangeButton = byId<HTMLButtonElement>('hotkey-change');
const micSelect = byId<HTMLSelectElement>('mic-select');
const micResult = byId<HTMLParagraphElement>('mic-result');
const captureBox = byId('capture');
const captureText = byId<HTMLParagraphElement>('capture-text');
const captureWarning = byId<HTMLParagraphElement>('capture-warning');
const captureUse = byId<HTMLButtonElement>('capture-use');
const captureCancel = byId<HTMLButtonElement>('capture-cancel');

/** The test running now (its id, the end time) or null. */
let micTestRun: { testId: string; endsAt: number; timer: number } | null = null;
/** The change mode: waiting for a key, or a key captured waiting for "Usar esta tecla". */
let capture: { phase: 'waiting'; endsAt: number; timer: number } | { phase: 'captured'; hotkey: HotkeyName } | null = null;
let micRequest = 0;
let hotkeySaving = false;

function secondsLeft(template: string, endsAt: number): string {
  return template.split('{s}').join(String(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))));
}

/** FR-UI-70, FR-UI-95: both buttons wait for the session; "Trocar atalho" also for the hook, with the reason. */
function renderHeroActions(s: MainWindowStrings, status: AppStatus): void {
  micTestButton.disabled = status.recording || micTestRun !== null;
  hotkeyChangeButton.disabled = status.recording || !status.keyboardHook || capture !== null || hotkeySaving;
  const note = byId('hotkey-change-note');
  note.hidden = status.keyboardHook;
  note.textContent = status.keyboardHook ? '' : s.hotkeyChange.hookDown;
  // A dictation interrupts the test in main (D12); the change mode never coexists with one.
  if (status.recording && capture?.phase === 'waiting') void bridge.hotkey.captureCancel();
}

// ---- Microfone -----

function micStatusText(s: MainWindowStrings, status: MicrophoneStatus): { badge: string; tone: Tone; note: string } {
  switch (status) {
    case 'no_permission':
      return { badge: s.mic.noPermission, tone: 'error', note: s.mic.noPermissionNote };
    case 'no_device':
      return { badge: s.mic.noDevice, tone: 'warning', note: s.mic.noDeviceNote };
    case 'chosen_missing':
      return { badge: s.mic.ready, tone: 'warning', note: s.mic.chosenMissing };
    case 'ready':
      return { badge: s.mic.ready, tone: 'ok', note: '' };
  }
}

function renderMicrophone(s: MainWindowStrings, view: MicrophoneView): void {
  const shown = micStatusText(s, view.status);
  const badge = byId('mic-badge');
  badge.textContent = shown.badge;
  setTone(badge, shown.tone);
  const note = byId('mic-note');
  note.textContent = shown.note;
  note.hidden = shown.note === '';
  byId('mic-privacy').hidden = view.status !== 'no_permission';
  byId('mic-field').hidden = view.status === 'no_permission' || view.status === 'no_device';
  const entries: [string, string][] = [['', s.mic.systemDefault], ...view.devices.map((d): [string, string] => [d.id, d.label || d.id.slice(0, 8)])];
  // A chosen microphone that is gone still shows, so the list says what config.json has (FR-UI-82).
  if (view.chosenId !== null && !view.devices.some((d) => d.id === view.chosenId)) entries.push([view.chosenId, s.mic.chosenMissing]);
  fillOptions(micSelect, entries);
  micSelect.value = view.chosenId ?? '';
}

/** Início and every devicechange ask main again (FR-UI-83); only the latest answer counts. */
async function loadMicrophone(): Promise<void> {
  const s = texts;
  if (!s) return;
  const request = ++micRequest;
  try {
    const view = await bridge.microphone.get();
    if (request === micRequest) renderMicrophone(s, view);
  } catch {
    console.error('microphone_get_failed');
  }
}

micSelect.addEventListener('change', () => void saveMicrophone());

async function saveMicrophone(): Promise<void> {
  const s = texts;
  if (!s) return;
  const value = micSelect.value;
  micSelect.disabled = true;
  try {
    const result = await bridge.microphone.set(value === '' ? null : value);
    if (!result.ok) setMessage(micResult, result.code === 'busy' ? s.mic.busy : s.mic.saveFailed, 'error');
    else setMessage(micResult, '');
  } catch {
    setMessage(micResult, s.mic.saveFailed, 'error');
  } finally {
    micSelect.disabled = false;
    void loadMicrophone();
  }
}

byId('mic-privacy').addEventListener('click', () => bridge.microphone.openSettings());

// ---- Testar microfone -----

function setMeter(level: number): void {
  // RMS of speech sits around 0.02–0.2: ×6 fills the bar like the pill's meter does.
  byId('mic-meter').style.transform = `scaleX(${Math.min(1, level * 6).toFixed(3)})`;
}

function endMicTestView(): void {
  if (micTestRun) clearInterval(micTestRun.timer);
  micTestRun = null;
  byId('mic-test-row').hidden = true;
  setMeter(0);
  if (texts && currentStatus) renderHeroActions(texts, currentStatus);
}

micTestButton.addEventListener('click', () => void startMicTest());

async function startMicTest(): Promise<void> {
  const s = texts;
  if (!s || micTestRun) return;
  micTestButton.disabled = true;
  setMessage(micResult, '');
  let result: MicTestStartResult;
  try {
    result = await bridge.micTest.start();
  } catch {
    result = { ok: false, code: 'pill_unavailable' };
  }
  if (!result.ok) {
    if (result.code === 'mic_denied') {
      setMessage(micResult, s.mic.denied, 'error');
      void loadMicrophone();
    } else {
      setMessage(micResult, result.code === 'busy' ? s.mic.busy : s.mic.unavailable, 'error');
    }
    if (currentStatus) renderHeroActions(s, currentStatus);
    return;
  }
  const endsAt = Date.now() + result.durationMs;
  const count = byId('mic-count');
  count.textContent = secondsLeft(s.mic.secondsLeft, endsAt);
  const timer = window.setInterval(() => (count.textContent = secondsLeft(s.mic.secondsLeft, endsAt)), 250);
  micTestRun = { testId: result.testId, endsAt, timer };
  byId('mic-test-row').hidden = false;
  if (currentStatus) renderHeroActions(s, currentStatus);
}

byId('mic-stop').addEventListener('click', () => {
  if (micTestRun) void bridge.micTest.stop(micTestRun.testId);
});

function onMicLevel(payload: { testId: string; level: number }): void {
  if (micTestRun?.testId === payload.testId) setMeter(payload.level);
}

function onMicEnd(payload: { testId: string; outcome: MicTestOutcome }): void {
  const s = texts;
  if (!s || micTestRun?.testId !== payload.testId) return;
  endMicTestView();
  const text = {
    heard: s.mic.heard,
    silent: s.mic.silent,
    interrupted: s.mic.interrupted,
    mic_denied: s.mic.denied,
    mic_unavailable: s.mic.unavailable,
  }[payload.outcome];
  setMessage(micResult, text, payload.outcome === 'heard' ? 'ok' : payload.outcome === 'interrupted' ? 'normal' : 'error');
  micTestButton.textContent = s.mic.testAgain;
  // mic_denied puts the card in "Sem permissão" whatever the system says (FR-UI-85).
  if (payload.outcome === 'mic_denied') void loadMicrophone();
}

/** Leaving Início ends the test (FR-UI-78) and the change mode. */
function leaveHome(): void {
  if (micTestRun) void bridge.micTest.stop(micTestRun.testId);
  endMicTestView();
  if (capture?.phase === 'waiting') void bridge.hotkey.captureCancel();
  closeCapture();
}

// ---- Trocar atalho -----

function closeCapture(): void {
  if (capture?.phase === 'waiting') clearInterval(capture.timer);
  capture = null;
  captureBox.hidden = true;
  captureWarning.hidden = true;
  captureUse.hidden = true;
  if (texts && currentStatus) renderHeroActions(texts, currentStatus);
}

function showCaptureText(text: string): void {
  captureBox.hidden = false;
  captureText.textContent = text;
}

hotkeyChangeButton.addEventListener('click', () => void startCapture());

async function startCapture(): Promise<void> {
  const s = texts;
  if (!s || capture) return;
  hotkeyChangeButton.disabled = true;
  let result: HotkeyCaptureStartResult;
  try {
    result = await bridge.hotkey.captureStart();
  } catch {
    result = { ok: false, code: 'hook_unavailable' };
  }
  if (!result.ok) {
    showCaptureText(result.code === 'busy' ? s.hotkeyChange.busy : s.hotkeyChange.hookDown);
    captureCancel.textContent = s.hotkeyChange.close;
    if (currentStatus) renderHeroActions(s, currentStatus);
    return;
  }
  const endsAt = Date.now() + result.timeoutMs;
  const count = byId('capture-count');
  count.textContent = secondsLeft(s.hotkeyChange.secondsLeft, endsAt);
  const timer = window.setInterval(() => (count.textContent = secondsLeft(s.hotkeyChange.secondsLeft, endsAt)), 250);
  capture = { phase: 'waiting', endsAt, timer };
  captureWarning.hidden = true;
  captureUse.hidden = true;
  captureCancel.textContent = s.hotkeyChange.cancel;
  showCaptureText(s.hotkeyChange.press);
  captureCancel.focus();
  if (currentStatus) renderHeroActions(s, currentStatus);
}

function onCapture(event: HotkeyCaptureEvent): void {
  const s = texts;
  if (!s || capture?.phase !== 'waiting') return;
  if (event.outcome === 'not_allowed') {
    // The mode goes on (FR-UI-89); the same text again is not spoken twice by the live region.
    showCaptureText(s.hotkeyChange.notAllowed);
    return;
  }
  clearInterval(capture.timer);
  byId('capture-count').textContent = '';
  if (event.outcome === 'cancelled') {
    closeCapture();
    hotkeyChangeButton.focus();
    return;
  }
  const name = s.hotkeyNames[event.hotkey];
  if (event.same) {
    capture = null;
    showCaptureText(s.hotkeyChange.same);
    captureCancel.textContent = s.hotkeyChange.close;
    captureCancel.focus();
    return;
  }
  capture = { phase: 'captured', hotkey: event.hotkey };
  showCaptureText(s.hotkeyChange.captured.split('{tecla}').join(name));
  const warning = event.warning === 'caps_lock' ? s.hotkeyChange.warnCapsLock : event.warning === 'alt_gr' ? s.hotkeyChange.warnAltGr : '';
  captureWarning.textContent = warning;
  captureWarning.hidden = warning === '';
  captureUse.hidden = false;
  captureCancel.textContent = s.hotkeyChange.cancel;
  captureUse.focus();
}

captureCancel.addEventListener('click', () => {
  if (capture?.phase === 'waiting') void bridge.hotkey.captureCancel();
  closeCapture();
  hotkeyChangeButton.focus();
});

captureUse.addEventListener('click', () => {
  if (capture?.phase === 'captured') void saveHotkey(capture.hotkey, 'capture');
});

function hotkeyError(text: string): void {
  const error = byId('e-hotkey');
  error.textContent = text;
  error.hidden = text === '';
  if (text) hotkeySelect.setAttribute('aria-invalid', 'true');
  else hotkeySelect.removeAttribute('aria-invalid');
}

/** hotkey:set from the capture or from the list of Configurações; the new key is in use as soon as it answers. */
async function saveHotkey(hotkey: HotkeyName, via: 'capture' | 'select'): Promise<void> {
  const s = texts;
  if (!s || hotkeySaving) return;
  hotkeySaving = true;
  captureUse.disabled = true;
  let result: HotkeySetResult;
  try {
    result = await bridge.hotkey.set(hotkey, via);
  } catch {
    result = { ok: false, code: 'write_failed', hotkey: currentStatus?.hotkey ?? hotkey };
  }
  hotkeySaving = false;
  captureUse.disabled = false;
  const keyName = s.hotkeyNames[result.hotkey];
  const failure = result.ok ? '' : result.code === 'busy' ? s.hotkeyChange.busy : s.hotkeyChange.saveFailed.split('{tecla}').join(keyName);
  hotkeySelect.value = result.hotkey;
  if (via === 'select') {
    hotkeyError(failure);
    setMessage(prefsStatus, result.ok ? s.settingsSaved : '');
  } else {
    closeCapture();
    showCaptureText(result.ok ? s.hotkeyChange.changed.split('{tecla}').join(keyName) : failure);
    captureCancel.textContent = s.hotkeyChange.close;
    captureCancel.focus();
  }
  if (currentStatus) renderHeroActions(s, currentStatus);
}

// ---- Configurações · iniciar com o sistema (FR-UI-36, FR-UI-37) ------------------------------------

loginSwitch.addEventListener('change', () => void setLoginItem(loginSwitch.checked));

async function setLoginItem(wanted: boolean): Promise<void> {
  const s = texts;
  if (!s) return;
  loginSwitch.disabled = true;
  setMessage(loginStatus, '');
  try {
    const result = await bridge.setLoginItem(wanted);
    loginSwitch.checked = result.enabled; // always the real state, re-read by main
    if (!result.ok) {
      setMessage(loginStatus, result.code === 'unavailable' ? s.loginItemDevOnly : s.loginItemFailed, 'error');
    }
  } catch {
    loginSwitch.checked = !wanted;
    setMessage(loginStatus, s.loginItemFailed, 'error');
  } finally {
    loginSwitch.disabled = !(settingsView?.loginItem.available ?? false);
  }
}

// ---- Atualização (spec atualizacao-automatica §7): card of Início and row of Configurações › Geral -----
// Everything comes from app:status.update; the buttons only ask main (update:action), which decides.

type UpdateCommand = 'check' | 'download' | 'install' | 'open-release';

interface UpdateLine {
  text: string;
  /** Under the title of the card ("Você está na 0.2.0.", "48%"). */
  note: string;
  tone: 'normal' | 'error';
  primary: { label: string; action: UpdateCommand } | null;
  /** The primary button shows but cannot be pressed (checking). */
  busy: boolean;
  skip: boolean;
  percent: number | null;
}

const updateCard = byId('update-card');
const updateSkipButtons = [byId<HTMLButtonElement>('update-skip'), byId<HTMLButtonElement>('update-row-skip')];
const updatePrimary = byId<HTMLButtonElement>('update-primary');
const updateRowAction = byId<HTMLButtonElement>('update-row-action');
const updateRowStatus = byId<HTMLParagraphElement>('update-row-status');
const updateAutoSwitch = byId<HTMLInputElement>('update-auto-switch');
let updateShownState: UpdateStateName | null = null;

function withVersion(text: string, version: string | null): string {
  return text.split('{versao}').join(version ?? '');
}

/** What the card of Início shows for `view`, or null: nothing to offer, or only an error of "Procurar agora". */
function updateCardLine(u: UpdateStrings, view: UpdateView): UpdateLine | null {
  const line = (text: string, more: Partial<UpdateLine> = {}): UpdateLine => ({
    text,
    note: '',
    tone: 'normal',
    primary: null,
    busy: false,
    skip: false,
    percent: null,
    ...more,
  });
  switch (view.state) {
    case 'available':
      return line(withVersion(u.available, view.latest), {
        note: withVersion(u.youAreOn, view.current),
        primary: view.canInstall ? { label: u.download, action: 'download' } : { label: u.openPage, action: 'open-release' },
        skip: true,
      });
    case 'downloading': {
      const percent = view.percent ?? 0;
      return line(withVersion(u.downloading, view.latest), { note: `${percent}%`, percent });
    }
    case 'ready':
      return line(withVersion(u.ready, view.latest), { primary: { label: u.restart, action: 'install' } });
    case 'waiting':
      return line(u.waiting);
    case 'installing':
      return line(u.installing);
    case 'error':
      // A failed download or install is retried by downloading again (the file was deleted).
      if (!view.error || view.error.phase === 'check') return null;
      return line(view.error.phase === 'install' ? u.installFailed : u.downloadFailed, {
        tone: 'error',
        primary: { label: u.retry, action: 'download' },
      });
    default:
      return null;
  }
}

/** The "Atualização" row of Geral: always the version in use, then the state and its buttons. */
function updateRowLine(u: UpdateStrings, view: UpdateView): UpdateLine {
  const version = withVersion(view.state === 'disabled' ? u.versionDev : u.version, view.current);
  const check = { label: u.checkNow, action: 'check' as const };
  const base: UpdateLine = { text: version, note: '', tone: 'normal', primary: null, busy: false, skip: false, percent: null };
  switch (view.state) {
    case 'disabled':
      return base;
    case 'idle':
      return { ...base, primary: check };
    case 'checking':
      return { ...base, text: `${version} · ${u.checking}`, primary: check, busy: true };
    case 'up-to-date':
      return { ...base, text: `${version} · ${u.upToDate}`, primary: check };
    case 'skipped':
      return { ...base, text: `${version} · ${withVersion(u.skipped, view.latest)}`, primary: check };
    case 'error':
      if (view.error?.phase === 'check') return { ...base, text: u.checkFailed, tone: 'error', primary: { label: u.retry, action: 'check' } };
      break;
    default:
      break;
  }
  const card = updateCardLine(u, view);
  if (!card) return { ...base, primary: check };
  return { ...card, text: card.percent !== null ? `${card.text} ${card.note}` : `${version} · ${card.text}` };
}

function paintUpdateButton(button: HTMLButtonElement, line: UpdateLine): void {
  button.hidden = !line.primary;
  button.disabled = line.busy;
  if (line.primary) {
    button.textContent = line.primary.label;
    button.dataset.action = line.primary.action;
  }
}

function paintUpdateProgress(id: string, percent: number | null): void {
  const bar = byId<HTMLProgressElement>(id);
  bar.hidden = percent === null;
  if (percent !== null) bar.value = percent;
}

function renderUpdate(s: MainWindowStrings, view: UpdateView): void {
  const card = updateCardLine(s.update, view);
  updateCard.hidden = !card;
  if (card) {
    byId('update-title').textContent = card.text;
    byId('update-note').textContent = card.note;
    setTone(updateCard, card.tone);
    paintUpdateButton(updatePrimary, card);
    paintUpdateProgress('update-progress', card.percent);
  }
  const row = updateRowLine(s.update, view);
  const rowText = byId('update-row-text');
  rowText.textContent = row.text;
  if (row.tone === 'error') rowText.dataset.tone = 'error';
  else delete rowText.dataset.tone;
  paintUpdateButton(updateRowAction, row);
  paintUpdateProgress('update-row-progress', row.percent);
  for (const button of updateSkipButtons) button.hidden = !(card?.skip ?? false);

  updateAutoSwitch.checked = view.autoCheck;
  updateAutoSwitch.disabled = view.state === 'disabled';
  // "Pronta para instalar" is announced once, when it becomes ready (spec §6, accessibility).
  if (view.state === 'ready' && updateShownState !== 'ready') announce(card?.text ?? '');
  updateShownState = view.state;

  // A new version not shown yet (D19): the dot on Configurações and "Nova versão" in the provider card.
  const dot = byId('nav-update-dot');
  dot.hidden = !view.unseen;
  dot.setAttribute('aria-label', s.update.newBadge);
  const badge = byId('sidebar-update-badge');
  badge.hidden = !view.unseen;
  badge.textContent = s.update.newBadge;
  reportUpdateSeen();
}

/**
 * The window shows the version — Início with its card, or Configurações › Geral with its row — in a window that is
 * visible and focused: main records it as seen and the badges go (D19, FR-PKG-45). The card itself stays.
 */
function reportUpdateSeen(): void {
  const view = currentStatus?.update;
  if (!view?.unseen || view.latest === updateSeenSent) return;
  const showing = (currentSection === 'home' && !updateCard.hidden) || (currentSection === 'settings' && currentSubpage === 'general');
  if (!showing || document.visibilityState !== 'visible' || !document.hasFocus()) return;
  updateSeenSent = view.latest;
  void bridge.updateAction({ action: 'seen' }).catch(() => {
    updateSeenSent = null; // refused: the next repaint tries again
  });
}

window.addEventListener('focus', reportUpdateSeen);
document.addEventListener('visibilitychange', reportUpdateSeen);

async function runUpdate(input: UpdateActionInput): Promise<void> {
  const s = texts;
  if (!s) return;
  setMessage(updateRowStatus, '');
  try {
    const result = await bridge.updateAction(input);
    if (!result.ok && result.code === 'write_failed') setMessage(updateRowStatus, s.update.writeFailed, 'error');
  } catch {
    // Refused: the state moved on meanwhile, and the next app:status repaints the buttons.
  }
}

function onUpdateButton(button: HTMLButtonElement): void {
  const action = button.dataset.action;
  if (action === 'check' || action === 'download' || action === 'install' || action === 'open-release') void runUpdate({ action });
}

updatePrimary.addEventListener('click', () => onUpdateButton(updatePrimary));
updateRowAction.addEventListener('click', () => onUpdateButton(updateRowAction));
for (const button of updateSkipButtons) button.addEventListener('click', () => void runUpdate({ action: 'skip' }));
updateAutoSwitch.addEventListener('change', () => void runUpdate({ action: 'set-auto-check', enabled: updateAutoSwitch.checked }));

// ---- History pieces shared by Início and Histórico (spec historico §7) ------------------------------

const PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;
const RECENT_COUNT = 3;
const COPIED_VISIBLE_MS = 2000;
const SEARCH_DELAY_MS = 250;
const DEFAULT_RETENTION_DAYS = 30;
const MAX_RETENTION_DAYS = 3650;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function iconFrom(template: HTMLTemplateElement): Node {
  return template.content.firstElementChild?.cloneNode(true) ?? document.createTextNode('');
}

/** A button with a Lucide icon and a visible label (the accessible name may be longer, with day and time). */
function setButtonContent(button: HTMLButtonElement, icon: HTMLTemplateElement, label: string): void {
  button.replaceChildren(iconFrom(icon), element('span', undefined, label));
}

/** Polite announcement for screen readers ("Copiado", "Ditado apagado"…). */
function announce(text: string): void {
  live.textContent = '';
  window.setTimeout(() => {
    live.textContent = text;
  }, 50);
}

/** One entry: meta line (day or time, duration, result notice), actions, and the text by textContent. */
function entryItem(s: MainWindowStrings, entry: HistoryEntry, compact: boolean): HTMLLIElement {
  const item = element('li', 'entry');
  const head = element('div', 'entry-head');
  const meta = element('p', 'entry-meta');
  if (compact) meta.append(element('span', undefined, entry.dayLabel));
  meta.append(element('span', undefined, entry.timeLabel));
  if (!compact) meta.append(element('span', undefined, entry.durationLabel));
  const notice = statusNotice(entry);
  if (notice) meta.append(notice);

  const actions = element('div', 'entry-actions');
  const copy = element('button', 'button button-ghost button-sm');
  copy.type = 'button';
  copy.setAttribute('aria-label', entry.copyLabel);
  setButtonContent(copy, ICONS.copy, s.history.copy);
  copy.addEventListener('click', () => void copyEntry(s, entry.id, copy));
  actions.append(copy);
  if (!compact) actions.append(...deleteControls(s, entry));
  head.append(meta, actions);
  item.append(head, element('p', 'entry-text', entry.text));
  return item;
}

/** "Não colado…" (warning) or "A colagem falhou" (error): the one .badge with the warning glyph; null when pasted. */
function statusNotice(entry: HistoryEntry): HTMLSpanElement | null {
  if (!entry.statusLabel) return null;
  const notice = element('span', 'badge');
  notice.dataset.tone = entry.status === 'failed' ? 'error' : 'warning';
  notice.append(iconFrom(ICONS.alert), element('span', undefined, entry.statusLabel));
  return notice;
}

/** Undoes the open "Apagar" confirmation of an entry (one at a time), putting the focus back on its "Apagar". */
let cancelEntryDelete: (() => void) | null = null;

/**
 * "Apagar" that asks on the spot, like "Apagar tudo" — an entry of Histórico, a term of Dicionário (D10): it gives way
 * to "Cancelar" (with the focus) and a destructive "Apagar", which runs `onConfirm`; "Cancelar" or Esc undo it (the
 * one cancelEntryDelete, so one open at a time). `label` is the accessible name of both "Apagar".
 */
function confirmControls(
  label: string,
  removeText: string,
  cancelText: string,
  onConfirm: (confirm: HTMLButtonElement) => void,
): [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement] {
  const remove = element('button', 'button button-ghost button-sm');
  remove.type = 'button';
  remove.setAttribute('aria-label', label);
  setButtonContent(remove, ICONS.trash, removeText);
  const cancel = element('button', 'button button-ghost button-sm', cancelText);
  cancel.type = 'button';
  const confirm = element('button', 'button button-destructive button-sm');
  confirm.type = 'button';
  confirm.setAttribute('aria-label', label);
  setButtonContent(confirm, ICONS.trash, removeText);
  const toggle = (open: boolean) => {
    remove.hidden = open;
    cancel.hidden = !open;
    confirm.hidden = !open;
  };
  const close = () => {
    if (cancelEntryDelete === close) cancelEntryDelete = null;
    toggle(false);
    remove.focus();
  };
  toggle(false);
  remove.addEventListener('click', () => {
    cancelEntryDelete?.();
    toggle(true);
    cancelEntryDelete = close;
    cancel.focus();
  });
  cancel.addEventListener('click', close);
  confirm.addEventListener('click', () => {
    cancelEntryDelete = null;
    onConfirm(confirm);
  });
  return [remove, cancel, confirm];
}

/** "Apagar" of one entry of Histórico, asking first (confirmControls). */
function deleteControls(s: MainWindowStrings, entry: HistoryEntry): HTMLButtonElement[] {
  const controls = confirmControls(entry.deleteLabel, s.history.remove, s.history.cancel, (confirm) => void deleteEntry(s, entry.id, confirm));
  const [remove] = controls;
  remove.dataset.entryId = entry.id; // where the focus goes after another delete (focusAfterDelete)
  return controls;
}

/** FR-HIST-12, FR-HIST-13: main writes the clipboard; the button says "Copiado" for a moment. */
async function copyEntry(s: MainWindowStrings, id: string, button: HTMLButtonElement): Promise<void> {
  try {
    const { result } = await bridge.history.copy(id);
    if (result === 'copied') {
      setButtonContent(button, ICONS.check, s.history.copied);
      button.dataset.copied = 'true';
      announce(s.history.copied);
      window.setTimeout(() => {
        if (!button.isConnected) return;
        setButtonContent(button, ICONS.copy, s.history.copy);
        delete button.dataset.copied;
      }, COPIED_VISIBLE_MS);
    } else {
      // Gone (deleted or expired) or unavailable: the list reloads and says why (FR-HIST-13).
      reloadVisible();
    }
  } catch {
    announce(s.history.failed);
  }
}

async function deleteEntry(s: MainWindowStrings, id: string, button: HTMLButtonElement): Promise<void> {
  button.disabled = true;
  // The order on screen at the click, to find the entry that takes this one's place.
  const before = historyEntries.map((entry) => entry.id);
  try {
    const { result } = await bridge.history.delete(id);
    if (result === 'deleted') announce(s.history.deleted);
    // The list reloads here whatever the answer (history:changed may already have reloaded it, or may come
    // later); the focus moves once a list fetched after this answer is drawn: reloadVisible's loadHistory takes
    // the next request number.
    if (currentSection === 'history') pendingDeleteFocus = { before, deletedId: id, fromRequest: historyRequest + 1 };
    reloadVisible();
  } catch {
    button.disabled = false;
    announce(s.history.failed);
  }
}

/**
 * After a delete, the id whose "Apagar" gets the focus: the entry now in the deleted one's place (right after the
 * last entry that was above it), else the one above it, else null (the section title). Works on ids only, so an
 * entry pulled in from the next page, a new dictation on top or another entry gone meanwhile are all handled.
 */
function focusTargetAfterDelete(before: readonly string[], deletedId: string, after: readonly string[]): string | null {
  const at = before.indexOf(deletedId);
  const above = new Set(at < 0 ? [] : before.slice(0, at));
  let last = -1;
  after.forEach((id, index) => {
    if (above.has(id)) last = index;
  });
  return after[last + 1] ?? after[last] ?? null;
}

/** Moves the focus only when it went away with the deleted entry (it is on <body>); a focus moved meanwhile stays. */
function focusAfterDelete(id: string | null): void {
  const active = document.activeElement;
  if (active && active !== document.body) return;
  const buttons = Array.from(byId('history-list').querySelectorAll<HTMLButtonElement>('button[data-entry-id]'));
  const target = id === null ? undefined : buttons.find((button) => button.dataset.entryId === id);
  (target ?? byId('history-title')).focus();
}

/** history:changed — only the section on screen reloads; the others reload when shown (FR-HIST-18). */
function reloadVisible(): void {
  if (currentSection === 'history') void loadHistory('keep');
  else if (currentSection === 'home') void loadHome();
}

// ---- Dicionário (spec dicionario-pessoal §7; FR-VOCAB-02…12) ----------------------------------------

const dictionaryHeard = byId<HTMLInputElement>('dictionary-heard');
const dictionaryWritten = byId<HTMLInputElement>('dictionary-written');
const dictionaryAdd = byId<HTMLButtonElement>('dictionary-add');
const dictionaryStatus = byId<HTMLParagraphElement>('dictionary-status');
let dictionaryTerms: DictionaryTerm[] = [];
let dictionaryMax = 200;
let dictionaryAvailable = false;
let dictionaryLoaded = false;
let dictionaryBusy = false;
let dictionaryRequest = 0;

/** "1 termo", "N termos" (FR-VOCAB-03). */
function termCount(d: DictionaryStrings, n: number): string {
  return n === 1 ? d.countOne : d.count.replace('{n}', String(n));
}

/** The list comes from main's memory; "Carregando…" only when the answer takes longer than ~200 ms (§7). */
async function loadDictionary(): Promise<void> {
  const s = texts;
  if (!s) return;
  const request = ++dictionaryRequest;
  dictionaryLoaded = false;
  const slow = window.setTimeout(() => {
    if (request === dictionaryRequest && !dictionaryLoaded) renderDictionary(s);
  }, 200);
  let result: DictionaryListResult;
  try {
    result = await bridge.dictionary.list();
  } catch {
    result = { status: 'unavailable', terms: [], max: dictionaryMax };
  }
  window.clearTimeout(slow);
  if (request !== dictionaryRequest) return;
  dictionaryLoaded = true;
  dictionaryAvailable = result.status === 'ok';
  dictionaryTerms = result.terms;
  dictionaryMax = result.max;
  renderDictionary(s);
}

function renderDictionary(s: MainWindowStrings): void {
  const d = s.dictionary;
  const usable = dictionaryLoaded && dictionaryAvailable;
  const full = dictionaryTerms.length >= dictionaryMax;
  dictionaryHeard.disabled = !usable;
  dictionaryWritten.disabled = !usable;
  dictionaryAdd.disabled = !usable || full || dictionaryBusy;
  byId('dictionary-limit').hidden = !usable || !full;
  byId('dictionary-count').textContent = usable ? termCount(d, dictionaryTerms.length) : '';
  const state = byId('dictionary-state');
  const stateText = !dictionaryLoaded ? d.loading : !dictionaryAvailable ? d.unavailable : null;
  state.hidden = stateText === null;
  state.textContent = stateText ?? '';
  byId('dictionary-empty').hidden = !usable || dictionaryTerms.length > 0;
  byId('dictionary-table').hidden = !usable || dictionaryTerms.length === 0;
  byId('dictionary-rows').replaceChildren(...(usable ? dictionaryTerms.map((term) => dictionaryRow(s, term)) : []));
}

function dictionaryRow(s: MainWindowStrings, term: DictionaryTerm): HTMLTableRowElement {
  const row = element('tr');
  const actions = element('td', 'dictionary-actions');
  actions.append(...dictionaryDeleteControls(s, term));
  row.append(element('td', undefined, term.heard), element('td', undefined, term.written), actions);
  return row;
}

/** "Apagar" asks on its row (FR-VOCAB-09, D10), the same controls as an entry of Histórico (confirmControls). */
function dictionaryDeleteControls(s: MainWindowStrings, term: DictionaryTerm): HTMLButtonElement[] {
  const label = s.dictionary.deleteLabel.replace('{heard}', term.heard);
  const controls = confirmControls(label, s.dictionary.remove, s.dictionary.cancel, (confirm) => void deleteDictionaryTerm(s, term.id, confirm));
  const [remove] = controls;
  remove.dataset.termId = term.id;
  return controls;
}

/** The message of a field (FR-VOCAB-06, 07), or none; the value typed stays, the focus goes to the field. */
function setDictionaryError(field: 'heard' | 'written' | null, text = ''): void {
  for (const [name, input] of [['heard', dictionaryHeard], ['written', dictionaryWritten]] as const) {
    const error = byId(`dictionary-${name}-error`);
    const on = name === field;
    error.hidden = !on;
    error.textContent = on ? text : '';
    if (on) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
  if (field) {
    (field === 'heard' ? dictionaryHeard : dictionaryWritten).focus();
    announce(text);
  }
}

async function addDictionaryTerm(): Promise<void> {
  const s = texts;
  if (!s || dictionaryBusy || dictionaryAdd.disabled) return;
  const d = s.dictionary;
  setDictionaryError(null);
  setMessage(dictionaryStatus, '');
  dictionaryBusy = true;
  dictionaryAdd.disabled = true;
  let result: DictionaryAddResult;
  try {
    result = await bridge.dictionary.add(dictionaryHeard.value, dictionaryWritten.value);
  } catch {
    result = { ok: false, code: 'write_failed' };
  }
  dictionaryBusy = false;
  if (result.ok) {
    // FR-VOCAB-05: on top, fields cleared, counter, announcement, focus back on "Quando ouvir".
    dictionaryTerms = [result.term, ...dictionaryTerms];
    dictionaryHeard.value = '';
    dictionaryWritten.value = '';
    renderDictionary(s);
    announce(d.added);
    dictionaryHeard.focus();
    return;
  }
  if (result.code === 'invalid') setDictionaryError(result.field ?? 'heard', result.field === 'written' ? d.invalidWritten : d.invalidHeard);
  else if (result.code === 'duplicate') setDictionaryError('heard', d.duplicate);
  else if (result.code === 'write_failed') setMessage(dictionaryStatus, d.failed, 'error');
  else {
    // limit_reached or unavailable: the list of main says how things are now.
    void loadDictionary();
    return;
  }
  renderDictionary(s);
}

async function deleteDictionaryTerm(s: MainWindowStrings, id: string, button: HTMLButtonElement): Promise<void> {
  button.disabled = true;
  setMessage(dictionaryStatus, '');
  const before = dictionaryTerms.map((term) => term.id);
  let result: DictionaryDeleteResult;
  try {
    result = await bridge.dictionary.delete(id);
  } catch {
    result = { ok: false, code: 'write_failed' };
  }
  if (!result.ok && result.code === 'write_failed') {
    // FR-VOCAB-12: the table stays as it was.
    button.disabled = false;
    setMessage(dictionaryStatus, s.dictionary.failed, 'error');
    return;
  }
  if (!result.ok && result.code === 'unavailable') {
    void loadDictionary();
    return;
  }
  dictionaryTerms = dictionaryTerms.filter((term) => term.id !== id);
  renderDictionary(s);
  if (result.ok) announce(s.dictionary.deleted);
  // FR-VOCAB-10: the "Apagar" of the row that took its place (or the one above); the field when the list is empty.
  const next = focusTargetAfterDelete(before, id, dictionaryTerms.map((term) => term.id));
  const buttons = Array.from(byId('dictionary-rows').querySelectorAll<HTMLButtonElement>('button[data-term-id]'));
  (buttons.find((b) => b.dataset.termId === next) ?? dictionaryHeard).focus();
}

byId<HTMLFormElement>('dictionary-form').addEventListener('submit', (event) => {
  event.preventDefault();
  void addDictionaryTerm();
});

// ---- Histórico (spec historico §7, §7.1; FR-UI-16) --------------------------------------------------

let historyQuery = '';
let historyCursor: string | null = null;
let historyShown = 0;
let historyRequest = 0;
let historyEntries: HistoryEntry[] = [];
let searchTimer: number | undefined;
/** Set by a delete; the first list drawn from request `fromRequest` on moves the focus (focusAfterDelete). */
let pendingDeleteFocus: { before: string[]; deletedId: string; fromRequest: number } | null = null;

/** `fresh`: first page; `keep`: the same amount already on screen (after a change); `more`: next page. */
async function loadHistory(mode: 'fresh' | 'keep' | 'more'): Promise<void> {
  const s = texts;
  if (!s) return;
  const request = ++historyRequest;
  if (mode === 'fresh') pendingDeleteFocus = null;
  const query = historyQuery;
  const current = () => request === historyRequest;
  const page = (cursor: string | null, limit: number) => bridge.history.list({ query, cursor, limit });
  // Nothing on screen yet: say it is loading, instead of an empty screen.
  if (mode !== 'more' && historyEntries.length === 0) showHistoryState(s.history.loading);
  let last: HistoryListResult;
  let entries: HistoryEntry[];
  try {
    if (mode === 'more') {
      last = await page(historyCursor, PAGE_SIZE);
      entries = [...historyEntries, ...last.entries];
    } else {
      // `keep` walks page by page up to the amount on screen, so a list longer than MAX_PAGE_SIZE never shrinks.
      const wanted = mode === 'keep' ? Math.max(PAGE_SIZE, historyShown) : PAGE_SIZE;
      ({ last, entries } = await collectHistoryPages(page, wanted, current));
    }
  } catch {
    if (current()) {
      pendingDeleteFocus = null;
      announce(mode === 'more' ? s.history.failed : s.history.loadFailed);
      // A page that did not come keeps the list on screen; a list that did not come says so, with a way to retry.
      if (mode !== 'more') {
        showHistoryState(s.history.loadFailed);
        byId('history-retry').hidden = false;
      }
    }
    return;
  }
  if (!current()) return;
  historyEntries = entries;
  historyCursor = last.nextCursor;
  historyShown = historyEntries.length;
  renderHistory(s, last);
  const focus = pendingDeleteFocus;
  if (focus && request >= focus.fromRequest) {
    pendingDeleteFocus = null;
    focusAfterDelete(focusTargetAfterDelete(focus.before, focus.deletedId, historyEntries.map((entry) => entry.id)));
  }
}

/**
 * history:list page after page from the top, until `wanted` entries or the end of the list. One answer holds at
 * most MAX_PAGE_SIZE (main refuses more), so a longer list is walked, never cut. Stops early when a newer request
 * took over (`current` false); a page that is not ok ends the walk with that answer and no entries.
 */
async function collectHistoryPages(
  page: (cursor: string | null, limit: number) => Promise<HistoryListResult>,
  wanted: number,
  current: () => boolean,
): Promise<{ last: HistoryListResult; entries: HistoryEntry[] }> {
  const entries: HistoryEntry[] = [];
  let cursor: string | null = null;
  for (;;) {
    const last: HistoryListResult = await page(cursor, Math.min(MAX_PAGE_SIZE, wanted - entries.length));
    if (last.status !== 'ok') return { last, entries: [] };
    entries.push(...last.entries);
    cursor = last.nextCursor;
    if (cursor === null || last.entries.length === 0 || entries.length >= wanted || !current()) return { last, entries };
  }
}

/** The sentence of #history-state: loading, empty, no result, off, unavailable or failed to load. */
function showHistoryState(text: string | null): void {
  const state = byId('history-state');
  state.hidden = text === null;
  state.textContent = text ?? '';
  byId('history-retry').hidden = true;
  byId('history-empty').hidden = true; // renderHistory shows it again for a list that is truly empty
}

function renderHistory(s: MainWindowStrings, result: HistoryListResult): void {
  const unsaved = byId('history-unsaved');
  unsaved.hidden = result.unsavedLabel === null;
  byId('history-unsaved-text').textContent = result.unsavedLabel ?? '';

  cancelEntryDelete = null; // a redrawn list has no confirmation open
  const toolbar = byId('history-toolbar');
  const openSettings = byId('history-open-settings');
  let stateText: string | null = null;
  if (result.status === 'unavailable') stateText = s.history.unavailable;
  else if (result.status === 'disabled') stateText = s.history.disabled;
  else if (historyEntries.length === 0 && historyQuery) stateText = s.history.noResults;

  // Without entries and without a search there is nothing to search or clear (wireframe §7.1).
  toolbar.hidden = result.status !== 'ok' || (historyEntries.length === 0 && !historyQuery);
  if (toolbar.hidden) cancelClear();
  showHistoryState(stateText);
  // Nothing saved and no search: the mascot, "Ainda não há transcrições." and how to start, with the hotkey's name.
  const empty = result.status === 'ok' && historyEntries.length === 0 && !historyQuery;
  byId('history-empty').hidden = !empty;
  const key = currentStatus ? s.hotkeyNames[currentStatus.hotkey] : s.homeHotkey;
  byId('history-empty-text').textContent = s.history.emptyText.split('{tecla}').join(key);
  openSettings.hidden = result.status !== 'disabled';
  historyMore.hidden = result.status !== 'ok' || result.nextCursor === null;
  byId('history-retention').textContent = result.status === 'ok' ? result.retentionLabel : '';
  renderHistoryList(s);
}

// ---- Histórico · master-detail (14/dez/2026, docs/DESIGN.md §6.5) -------------------------------------
// A window at least 900px wide with entries on screen shows the list on the left — each row a button with the time,
// duration, notice and the start of the text — and the chosen dictation whole on the right, with Copiar and Apagar.
// Narrower, the list is the one of before. Up and Down move between the rows.

const historySplitQuery = window.matchMedia('(min-width: 900px)');
/** The chosen entry of the master-detail list, and the ids drawn last (to find the one in the place of one gone). */
let selectedEntryId: string | null = null;
let drawnEntryIds: string[] = [];

function renderHistoryList(s: MainWindowStrings): void {
  const split = historySplitQuery.matches && historyEntries.length > 0;
  panels.find((panel) => panel.dataset.panel === 'history')?.toggleAttribute('data-split', split);
  const ids = historyEntries.map((entry) => entry.id);
  // The choice stays; one gone (deleted, expired, out of a new search) passes to the entry now in its place, as the
  // focus does after a delete (the same function), else to the first.
  if (selectedEntryId === null || !ids.includes(selectedEntryId)) selectedEntryId = focusTargetAfterDelete(drawnEntryIds, selectedEntryId ?? '', ids);
  drawnEntryIds = ids;
  byId('history-list').replaceChildren(...dayGroups(s, historyEntries, split));
  renderHistoryDetail(s, split);
}

/** The chosen dictation whole, under its day, with the actions of an entry (deleteControls asks first). */
function renderHistoryDetail(s: MainWindowStrings, split: boolean): void {
  const detail = byId('history-detail');
  const entry = split ? historyEntries.find((e) => e.id === selectedEntryId) : undefined;
  if (detail.dataset.entryId !== entry?.id) detail.scrollTop = 0;
  if (entry) detail.dataset.entryId = entry.id;
  else delete detail.dataset.entryId;
  detail.hidden = !entry;
  byId('history-detail-day').textContent = entry?.dayLabel ?? '';
  byId('history-detail-entry').replaceChildren(...(entry ? [entryItem(s, entry, false)] : []));
}

/** A row of the master list; choosing it shows the dictation beside it. */
function pickItem(entry: HistoryEntry): HTMLLIElement {
  const item = element('li');
  const pick = element('button', 'card-button entry-pick');
  pick.type = 'button';
  pick.dataset.entryId = entry.id; // focusAfterDelete finds the row by it
  // One tab stop for the whole list (the chosen row), so Tab reaches the detail's Copiar and Apagar next; ↑/↓ move.
  pick.tabIndex = entry.id === selectedEntryId ? 0 : -1;
  if (entry.id === selectedEntryId) pick.setAttribute('aria-current', 'true');
  const meta = element('span', 'entry-meta');
  meta.append(element('span', undefined, entry.timeLabel), element('span', undefined, entry.durationLabel));
  const notice = statusNotice(entry);
  if (notice) meta.append(notice);
  pick.append(meta, element('span', 'entry-preview', entry.text));
  pick.addEventListener('click', () => selectEntry(entry.id));
  item.append(pick);
  return item;
}

function selectEntry(id: string): void {
  const s = texts;
  if (!s || id === selectedEntryId) return;
  selectedEntryId = id;
  cancelEntryDelete = null; // the confirmation open in the detail goes with it
  for (const pick of byId('history-list').querySelectorAll<HTMLButtonElement>('.entry-pick')) {
    pick.tabIndex = pick.dataset.entryId === id ? 0 : -1;
    if (pick.dataset.entryId === id) pick.setAttribute('aria-current', 'true');
    else pick.removeAttribute('aria-current');
  }
  renderHistoryDetail(s, true);
}

// Up and Down move the focus, and the choice, to the row above or below, across the day groups.
byId('history-list').addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const picks = Array.from(byId('history-list').querySelectorAll<HTMLButtonElement>('.entry-pick'));
  const at = picks.findIndex((pick) => pick === document.activeElement);
  const next = at < 0 ? undefined : picks[at + (event.key === 'ArrowDown' ? 1 : -1)];
  if (!next?.dataset.entryId) return;
  event.preventDefault();
  next.focus();
  selectEntry(next.dataset.entryId);
});

// Crossing the width redraws the list in the other layout, from the entries already on screen (no new request).
historySplitQuery.addEventListener('change', () => {
  if (!texts) return;
  cancelEntryDelete = null;
  renderHistoryList(texts);
});

/** Entries grouped by local day, newest first, each group with its ready label (FR-HIST-09); rows of the master list when `split`. */
function dayGroups(s: MainWindowStrings, entries: HistoryEntry[], split: boolean): HTMLElement[] {
  const groups: HTMLElement[] = [];
  let currentKey = '';
  let currentList: HTMLUListElement | null = null;
  for (const entry of entries) {
    if (!currentList || entry.dayKey !== currentKey) {
      currentKey = entry.dayKey;
      const group = element('section', 'history-day');
      const title = element('h2', 'history-day-title', entry.dayLabel);
      title.id = `day-${entry.dayKey}`;
      group.setAttribute('aria-labelledby', title.id);
      currentList = element('ul', 'entries');
      group.append(title, currentList);
      groups.push(group);
    }
    currentList.append(split ? pickItem(entry) : entryItem(s, entry, false));
  }
  return groups;
}

historySearch.addEventListener('input', () => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => {
    historyQuery = historySearch.value.trim();
    void loadHistory('fresh');
  }, SEARCH_DELAY_MS);
});

historyMore.addEventListener('click', () => void loadHistory('more'));

// "Tentar de novo" after a list that did not load: the focus goes to the title before the button hides.
byId('history-retry').addEventListener('click', () => {
  byId('history-title').focus();
  void loadHistory('keep');
});

byId('history-open-settings').addEventListener('click', openRetentionSettings);

/**
 * The one danger confirmation (.banner-danger: "Apagar tudo" of Histórico, a shorter retention in Configurações): it
 * shows on the screen itself, with the focus on its "Cancelar", so Enter never confirms by accident.
 */
function openConfirm(banner: HTMLElement): void {
  banner.hidden = false;
  banner.querySelector<HTMLButtonElement>('.button-ghost')?.focus();
}

// "Apagar tudo" → confirmation on the screen itself (D6); Esc or "Cancelar" undo it.
function cancelClear(): void {
  historyConfirm.hidden = true;
  historyClearButton.hidden = false;
}

historyClearButton.addEventListener('click', () => {
  historyClearButton.hidden = true;
  openConfirm(historyConfirm);
});

historyConfirmCancel.addEventListener('click', () => {
  cancelClear();
  historyClearButton.focus();
});

historyConfirmOk.addEventListener('click', () => void clearHistory());

async function clearHistory(): Promise<void> {
  const s = texts;
  if (!s) return;
  historyConfirmOk.disabled = true;
  try {
    const { result } = await bridge.history.clear(true);
    if (result === 'cleared') announce(s.history.cleared);
    else void loadHistory('fresh');
  } catch {
    announce(s.history.failed);
  } finally {
    historyConfirmOk.disabled = false;
    cancelClear();
  }
}

// ---- Início · Seu uso and Ditados recentes (spec historico FR-HIST-22…26; janela-principal FR-UI-15) -------

let homeRequest = 0;

async function loadHome(): Promise<void> {
  const s = texts;
  if (!s) return;
  const request = ++homeRequest;
  renderGreeting(s);
  // Apart from the cards below, so a failed settings:get never blanks Seu uso.
  void loadSetupSwitches(s, request);
  let stats: HistoryStatsView;
  let recent: HistoryListResult;
  try {
    [stats, recent] = await Promise.all([bridge.history.stats(), bridge.history.list({ limit: RECENT_COUNT })]);
  } catch {
    return;
  }
  if (request !== homeRequest) return;
  renderUsage(s, stats);
  renderSetupHistory(s, stats);
  renderRecent(s, recent);
}

/** Configuração · Histórico: on (with the retention), off, or unavailable. */
function renderSetupHistory(s: MainWindowStrings, stats: HistoryStatsView): void {
  if (stats.status === 'ok') renderSetupCard('history', 'ok', stats.retentionLabel, s.status.historyOn);
  else if (stats.status === 'disabled') renderSetupCard('history', 'normal', stats.retentionLabel, s.status.historyOff);
  else renderSetupCard('history', 'warning', s.history.unavailable, s.status.unavailable);
}

/**
 * Configuração · Pontuação por voz and Legenda ao vivo: the values saved in config.json (settings:get). They apply
 * after a restart (FR-UI-31): while one is pending, the note says so instead.
 */
async function loadSetupSwitches(s: MainWindowStrings, request: number): Promise<void> {
  let view: SettingsView;
  try {
    view = await bridge.getSettings();
  } catch {
    return;
  }
  if (request !== homeRequest) return;
  const note = (text: string) => (view.restartPending ? s.home.restartNote : text);
  const voice = view.values.voiceCommands;
  renderSetupCard('voice', voice ? 'ok' : 'normal', note(s.home.voiceCommandsNote), voice ? s.status.featureOn : s.status.featureOff);
  const caption = view.values.liveCaption;
  renderSetupCard('caption', caption ? 'ok' : 'normal', note(s.home.liveCaptionNote), caption ? s.status.featureOn : s.status.optional);
}

function renderUsage(s: MainWindowStrings, stats: HistoryStatsView): void {
  const off = byId('usage-off');
  const ok = stats.status === 'ok';
  byId('usage-stats').hidden = !ok;
  off.hidden = ok;
  off.textContent = stats.status === 'disabled' ? s.home.off : stats.status === 'unavailable' ? s.history.unavailable : '';
  byId('usage-retention').textContent = ok ? stats.retentionLabel : '';
  byId('stat-words-today').textContent = stats.today.wordsLabel;
  byId('stat-words-all').textContent = stats.allTime.wordsLabel;
  byId('stat-dictations-today').textContent = stats.today.dictationsLabel;
  byId('stat-dictations-all').textContent = stats.allTime.dictationsLabel;
  byId('stat-spoken-today').textContent = stats.today.spokenLabel;
  byId('stat-spoken-all').textContent = stats.allTime.spokenLabel;
  byId('stat-wpm').textContent = stats.wordsPerMinuteLabel;
}

function renderRecent(s: MainWindowStrings, recent: HistoryListResult): void {
  const state = byId('recent-state');
  let stateText: string | null = null;
  if (recent.status === 'unavailable') stateText = s.history.unavailable;
  else if (recent.status === 'disabled') stateText = s.history.disabled;
  else if (recent.entries.length === 0) stateText = s.history.empty;
  state.hidden = stateText === null;
  state.textContent = stateText ?? '';
  byId('recent-open-settings').hidden = recent.status !== 'disabled';
  byId('recent-see-all').hidden = recent.status !== 'ok' || recent.entries.length === 0;
  byId('recent-list').replaceChildren(...recent.entries.map((entry) => entryItem(s, entry, true)));
}

byId('recent-see-all').addEventListener('click', () => showSection('history'));
byId('recent-open-settings').addEventListener('click', openRetentionSettings);

// ---- Configurações · Histórico: Guardar histórico (FR-UI-38; spec historico FR-HIST-20, FR-HIST-21) -----------
// Saved on every change (aparencia-personalizavel FR-UI-64); a shorter period asks first, since saving it deletes
// the older dictations at once (FR-UI-68, RISK-novo-8).

/** The retention in config.json, as last read or saved. */
let retentionSaved: RetentionDays = DEFAULT_RETENTION_DAYS;
/** The shorter retention waiting for "Apagar e salvar". */
let retentionPending: RetentionDays | undefined;
let retentionRequest = 0;

function retentionRadio(value: 'never' | 'days' | 'forever'): HTMLInputElement {
  return byId<HTMLInputElement>(`retention-${value}`);
}

function clearRetentionError(): void {
  retentionDaysInput.removeAttribute('aria-invalid');
  retentionError.hidden = true;
  retentionError.textContent = '';
}

function fillRetention(days: RetentionDays): void {
  retentionSaved = days;
  if (days === 0) retentionRadio('never').checked = true;
  else if (days === null) retentionRadio('forever').checked = true;
  else retentionRadio('days').checked = true;
  // The number keeps a sensible value even when "never" or "forever" is chosen.
  retentionDaysInput.value = String(days !== null && days > 0 ? days : DEFAULT_RETENTION_DAYS);
  clearRetentionError();
}

/** "Nunca guardar" (0) < N days < "Para sempre" (null): a lower rank keeps fewer dictations. */
function retentionRank(days: RetentionDays): number {
  return days === null ? Number.POSITIVE_INFINITY : days;
}

/**
 * "Cancelar" (or Esc, or leaving the sub-page): nothing is written nor deleted, and the saved retention goes back on
 * screen (FR-UI-68); `focus` puts the focus on it.
 */
function cancelRetentionShorten(focus = false): void {
  if (retentionPending === undefined) return;
  retentionConfirm.hidden = true;
  retentionPending = undefined;
  fillRetention(retentionSaved);
  if (focus) focusRetentionChoice();
}

/** The focus back on the chosen radio once the confirmation, which had it, hides. */
function focusRetentionChoice(): void {
  [retentionRadio('never'), retentionRadio('days'), retentionRadio('forever')].find((radio) => radio.checked)?.focus();
}

async function loadRetention(): Promise<void> {
  const s = texts;
  if (!s) return;
  retentionDaysInput.setAttribute('aria-label', s.retention.daysField);
  setMessage(retentionStatus, '');
  try {
    fillRetention((await bridge.history.getRetention()).retentionDays);
  } catch {
    console.error('retention_get_failed');
  }
}

retentionDaysInput.addEventListener('input', () => {
  retentionRadio('days').checked = true;
});

byId<HTMLFormElement>('retention-form').addEventListener('change', () => onRetentionChange());
byId<HTMLFormElement>('retention-form').addEventListener('submit', (event) => event.preventDefault());

function onRetentionChange(): void {
  const s = texts;
  if (!s) return;
  clearRetentionError();
  setMessage(retentionStatus, '');
  retentionConfirm.hidden = true;
  retentionPending = undefined;
  let wanted: RetentionDays;
  if (retentionRadio('never').checked) wanted = 0;
  else if (retentionRadio('forever').checked) wanted = null;
  else {
    const days = retentionDaysInput.valueAsNumber;
    if (!Number.isInteger(days) || days < 1 || days > MAX_RETENTION_DAYS) {
      // Nothing saved until it is fixed; the focus stays where the person put it.
      retentionDaysInput.setAttribute('aria-invalid', 'true');
      retentionError.textContent = s.retention.invalid;
      retentionError.hidden = false;
      return;
    }
    wanted = days;
  }
  if (wanted === retentionSaved) return;
  if (retentionRank(wanted) < retentionRank(retentionSaved)) {
    retentionPending = wanted;
    openConfirm(retentionConfirm);
    return;
  }
  void saveRetention(wanted);
}

byId('retention-confirm-cancel').addEventListener('click', () => cancelRetentionShorten(true));

byId('retention-confirm-ok').addEventListener('click', () => {
  const wanted = retentionPending;
  retentionConfirm.hidden = true;
  retentionPending = undefined;
  focusRetentionChoice();
  if (wanted !== undefined) void saveRetention(wanted);
});

async function saveRetention(wanted: RetentionDays): Promise<void> {
  const s = texts;
  if (!s) return;
  const request = ++retentionRequest;
  try {
    const result = await bridge.history.setRetention(wanted);
    if (request !== retentionRequest) return;
    if (result.result === 'saved') {
      setMessage(retentionStatus, result.savedLabel ?? s.retention.saved, 'ok');
    } else {
      setMessage(retentionStatus, s.retention.writeFailed, 'error');
    }
    // The retention in use after the answer: the new one, or the previous one on a failed write.
    fillRetention(result.retentionDays);
  } catch {
    if (request !== retentionRequest) return;
    setMessage(retentionStatus, s.retention.writeFailed, 'error');
    fillRetention(retentionSaved);
  }
}

// ---- Tema claro / escuro (janela-principal FR-UI-39…42; Victor, 18/out/2026) -------------------------
// Default "system" (no data-theme: prefers-color-scheme decides). The toggle flips what is on screen, light ↔
// dark: data-theme changes synchronously inside the View Transition callback, so the snapshot has the new
// theme; theme:set (async) only persists it and applies it in main (nativeTheme.themeSource → the pill too).

const THEME_REVEAL_MS = 500; // Victor's snippet; the window's CSS durations stay in --ts-duration-*
/** "Seguir o sistema": longest wait for main's themeSource to reach prefers-color-scheme (after theme:set). */
const SYSTEM_THEME_WAIT_MS = 300;
const themeToggle = byId<HTMLButtonElement>('theme-toggle');
const themeIconSun = svgById('theme-icon-sun');
const themeIconMoon = svgById('theme-icon-moon');
const themeStatus = byId<HTMLParagraphElement>('theme-status');
const themeFollowSystem = byId<HTMLButtonElement>('theme-follow-system');
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
let themePreference: ThemePreference = 'system';

/** Mirrors resolveTheme of src/shared/theme.ts (TEST-018). */
function resolveTheme(preference: ThemePreference, systemDark: boolean): ResolvedTheme {
  if (preference === 'system') return systemDark ? 'dark' : 'light';
  return preference;
}

function screenTheme(): ResolvedTheme {
  return resolveTheme(themePreference, darkQuery.matches);
}

/** Sun on a light screen, moon on a dark one; the label says what a click does. */
function renderThemeControls(): void {
  const s = texts;
  if (!s) return;
  const current = screenTheme();
  // <svg> has no `hidden` property (setting it only adds an expando): the attribute is what [hidden] hides.
  themeIconSun.toggleAttribute('hidden', current === 'dark');
  themeIconMoon.toggleAttribute('hidden', current !== 'dark');
  const label = current === 'dark' ? s.theme.toLight : s.theme.toDark;
  themeToggle.setAttribute('aria-label', label);
  themeToggle.title = label;
  byId('theme-current').textContent =
    themePreference === 'system' ? s.theme.system : themePreference === 'dark' ? s.theme.dark : s.theme.light;
  themeFollowSystem.disabled = themePreference === 'system';
}

let themeSwitchToken = 0;
let themeSwitchTimer: number | undefined;

/**
 * While the colours swap, CSS transitions are off (data-theme-switching), so no control fades on its own on top
 * of the reveal (FR-UI-41); they come back two frames later, when there is nothing left to animate. With
 * `waitForSystem` ("system" chosen) the colours swap only when main's themeSource reaches prefers-color-scheme,
 * after the theme:set round-trip: the hold lasts until that `change` (which calls this again) or, when the system
 * already shows the same theme and no change comes, SYSTEM_THEME_WAIT_MS. A newer call replaces an older hold.
 */
function holdTransitions(waitForSystem: boolean): void {
  const root = document.documentElement;
  root.dataset.themeSwitching = '';
  window.clearTimeout(themeSwitchTimer);
  const token = ++themeSwitchToken;
  const release = () =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (token === themeSwitchToken) delete root.dataset.themeSwitching;
      }),
    );
  if (waitForSystem) themeSwitchTimer = window.setTimeout(release, SYSTEM_THEME_WAIT_MS);
  else release();
}

/** Synchronous DOM change; "system" removes the override and lets the media query decide. */
function setDocumentTheme(preference: ThemePreference): void {
  const root = document.documentElement;
  themePreference = preference;
  holdTransitions(preference === 'system');
  if (preference === 'system') delete root.dataset.theme;
  else root.dataset.theme = preference;
  renderThemeControls();
}

/** Changes the screen now, then persists in main; a failed write puts back the theme main kept (FR-UI-40). */
function applyTheme(next: ThemePreference): void {
  const previous = themePreference;
  setDocumentTheme(next);
  setMessage(themeStatus, '');
  void persistTheme(next, previous);
}

async function persistTheme(next: ThemePreference, previous: ThemePreference): Promise<void> {
  const s = texts;
  try {
    const result = await bridge.setTheme(next);
    if (!result.ok) {
      setDocumentTheme(result.theme);
      if (s) {
        setMessage(themeStatus, s.theme.writeFailed, 'error');
        announce(s.theme.writeFailed);
      }
    }
  } catch {
    setDocumentTheme(previous);
    if (s) {
      setMessage(themeStatus, s.theme.writeFailed, 'error');
      announce(s.theme.writeFailed);
    }
  }
}

/** True from the click until the reveal ends: further clicks are ignored (FR-UI-41). */
let themeTransitionRunning = false;

/** The circular reveal from the button (FR-UI-41). Reduced motion or no View Transitions API: no animation. */
function runThemeTransition(next: ResolvedTheme, buttonEl: HTMLElement | null): void {
  if (themeTransitionRunning) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const doc = document as Document & {
    startViewTransition?: (callback: () => void) => { ready: Promise<void>; finished: Promise<void> };
  };
  if (typeof doc.startViewTransition !== 'function' || reduce) {
    applyTheme(next);
    return;
  }
  themeTransitionRunning = true;
  const rect = buttonEl?.getBoundingClientRect();
  const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const y = rect ? rect.top + rect.height / 2 : 0;
  const endRadius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  // Called as a method of the document (a detached call throws "Illegal invocation"); the DOM changes inside.
  const transition = doc.startViewTransition(() => applyTheme(next));
  transition.ready
    .then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`] },
        { duration: THEME_REVEAL_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    })
    .catch(() => {
      // A skipped transition already applied the theme in its callback; nothing else to do.
    });
  // `finished` settles when the reveal ends, or at once when the transition is skipped.
  transition.finished
    .catch(() => {})
    .finally(() => {
      themeTransitionRunning = false;
    });
}

themeToggle.addEventListener('click', () => {
  runThemeTransition(screenTheme() === 'dark' ? 'light' : 'dark', themeToggle);
});

themeFollowSystem.addEventListener('click', () => applyTheme('system'));

// Following the system, the colours swap under the window when the media query changes: main's themeSource after
// "Seguir o sistema", or the OS itself. `change` comes before the next style pass, so holding the transitions here
// keeps the swap in one step instead of a staggered fade. A forced theme does not move with the media query.
darkQuery.addEventListener('change', () => {
  if (themePreference === 'system') holdTransitions(false);
  renderThemeControls();
});

// ---- Configurações · Aparência (spec aparencia-personalizavel FR-UI-44, FR-UI-52…56, FR-UI-62, FR-UI-67) ----------
// The four attributes of the window go on <html> at once, synchronously, and tokens.css redraws; appearance:set only
// persists them (and the two pill colours, which the pill gets in its next state). A failed or refused save puts
// back what main kept, or what was on screen before; only the answer of the latest change counts. A pushed app:status
// never touches the appearance: it comes in at start and in these answers only (FR-UI-56).

/** Mirrors the lists of src/shared/appearance.ts (TEST-novo-5). */
const APPEARANCE_LISTS: { readonly [K in keyof Appearance]: readonly Appearance[K][] } = {
  accent: ['teal', 'azul', 'violeta', 'laranja', 'rosa', 'lima', 'ambar'],
  radius: ['retos', 'padrao', 'arredondados'],
  fontScale: [100, 112, 125],
  density: ['compacta', 'confortavel'],
  pillBackground: ['grafite', 'vermelho', 'laranja', 'azul'],
  pillMeter: ['teal', 'branco', 'vermelho', 'laranja', 'azul'],
};

/** Mirrors PILL_METER_TO_WHITE of src/shared/appearance.ts (TEST-novo-5). */
const PILL_METER_TO_WHITE: { readonly [B in PillBackgroundId]: readonly PillMeterId[] } = {
  grafite: [],
  vermelho: ['vermelho'],
  laranja: ['teal', 'vermelho', 'laranja', 'azul'],
  azul: ['azul'],
};

/** Mirrors effectivePillMeter of src/shared/appearance.ts (TEST-novo-5). */
function effectivePillMeter(background: PillBackgroundId, meter: PillMeterId): PillMeterId {
  return PILL_METER_TO_WHITE[background].includes(meter) ? 'branco' : meter;
}

const appearanceSelects = {
  accent: byId<HTMLSelectElement>('a-accent'),
  radius: byId<HTMLSelectElement>('a-radius'),
  fontScale: byId<HTMLSelectElement>('a-font-scale'),
  density: byId<HTMLSelectElement>('a-density'),
  pillBackground: byId<HTMLSelectElement>('a-pill-background'),
  pillMeter: byId<HTMLSelectElement>('a-pill-meter'),
};
const appearanceStatus = byId<HTMLParagraphElement>('appearance-status');
/** What the screen shows now (the latest choice, before main answers). */
let appearanceShown: Appearance | null = null;
let appearanceRequest = 0;

function fillAppearanceOptions(s: MainWindowStrings): void {
  const a = s.appearance;
  const entries = <K extends keyof Appearance>(key: K, names: Record<string, string>): [string, string][] =>
    APPEARANCE_LISTS[key].map((value) => [String(value), names[String(value)] ?? String(value)]);
  fillOptions(appearanceSelects.accent, entries('accent', a.accents), 'accent');
  fillOptions(appearanceSelects.radius, entries('radius', a.radii));
  fillOptions(appearanceSelects.fontScale, entries('fontScale', a.fontScales));
  fillOptions(appearanceSelects.density, entries('density', a.densities));
  fillOptions(appearanceSelects.pillBackground, entries('pillBackground', a.pillBackgrounds), 'pillBg');
  fillOptions(appearanceSelects.pillMeter, entries('pillMeter', a.pillMeters), 'pillMeter');
}

/** Synchronous: the four attributes of the window on <html>, and the six values in their rows. */
function setDocumentAppearance(appearance: Appearance): void {
  const root = document.documentElement;
  root.dataset.accent = appearance.accent;
  root.dataset.radius = appearance.radius;
  root.dataset.fontScale = String(appearance.fontScale);
  root.dataset.density = appearance.density;
  appearanceShown = appearance;
  for (const key of Object.keys(appearanceSelects) as (keyof Appearance)[]) {
    appearanceSelects[key].value = String(appearance[key]);
  }
  // The meter colour that would get lost on this background is white on the pill; the row says so (FR-UI-67).
  byId('meter-white').hidden = effectivePillMeter(appearance.pillBackground, appearance.pillMeter) === appearance.pillMeter;
}

/** The six values of the rows; fontScale back to a number, which is what main accepts. */
function appearanceFromControls(): Appearance {
  const v = (key: keyof Appearance) => appearanceSelects[key].value;
  return {
    accent: v('accent') as AccentId,
    radius: v('radius') as RadiusId,
    fontScale: Number(v('fontScale')) as FontScale,
    density: v('density') as DensityId,
    pillBackground: v('pillBackground') as PillBackgroundId,
    pillMeter: v('pillMeter') as PillMeterId,
  };
}

for (const select of Object.values(appearanceSelects)) {
  select.addEventListener('change', () => {
    const previous = appearanceShown;
    if (!previous) return;
    const next = appearanceFromControls();
    setDocumentAppearance(next);
    setMessage(appearanceStatus, '');
    void persistAppearance(next, previous);
  });
}

async function persistAppearance(next: Appearance, previous: Appearance): Promise<void> {
  const request = ++appearanceRequest;
  let back: Appearance;
  try {
    const result = await bridge.setAppearance(next);
    if (request !== appearanceRequest || result.ok) return;
    back = result.appearance;
  } catch {
    // Refused without an answer (ipc_rejected): back to what was on screen before this change.
    if (request !== appearanceRequest) return;
    back = previous;
  }
  setDocumentAppearance(back);
  const s = texts;
  if (s) {
    setMessage(appearanceStatus, s.appearance.writeFailed, 'error');
    announce(s.appearance.writeFailed);
  }
}

// ---- Sidebar: expanded or an icon rail (docs/DESIGN.md §6.5) -----------------------------------------
// Kept in memory only: nothing is stored in the browser (no localStorage — SDD §3.2, Security-Guide), and the
// window is destroyed on close, so each opening starts again: expanded, or collapsed when the window is narrow.

const appRoot = byId('app');
const sidebarToggle = byId<HTMLButtonElement>('sidebar-toggle');
const sidebarIconClose = svgById('sidebar-icon-close');
const sidebarIconOpen = svgById('sidebar-icon-open');
let sidebarCollapsed = window.matchMedia('(max-width: 860px)').matches;

/** The toggle says what a click does; in the rail each nav item carries its name, the labels being hidden. */
function renderSidebar(): void {
  const s = texts;
  if (!s) return;
  appRoot.classList.toggle('sidebar-collapsed', sidebarCollapsed);
  sidebarToggle.setAttribute('aria-expanded', String(!sidebarCollapsed));
  const label = sidebarCollapsed ? s.sidebarExpand : s.sidebarCollapse;
  sidebarToggle.setAttribute('aria-label', label);
  sidebarToggle.title = label;
  sidebarIconClose.toggleAttribute('hidden', sidebarCollapsed);
  sidebarIconOpen.toggleAttribute('hidden', !sidebarCollapsed);
  for (const button of navButtons) {
    const name = button.querySelector('.nav-label')?.textContent ?? '';
    if (sidebarCollapsed) {
      button.setAttribute('aria-label', name);
      button.title = name; // the native tooltip of the rail (no tooltip of our own, Victor 14/dez/2026)
    } else {
      button.removeAttribute('aria-label');
      button.removeAttribute('title');
    }
  }
}

// The focus stays on the toggle: the same button, only its icon and label change.
sidebarToggle.addEventListener('click', () => {
  sidebarCollapsed = !sidebarCollapsed;
  renderSidebar();
});

// ---- Guia de primeiros passos (spec primeira-execucao §7, FR-UI-104…125) ------------------------------------
// One step at a time, the sidebar hidden. The step and its results live only here, in memory: the mark goes to main by
// onboarding:finish (closed lists only); the text of the test field never leaves this page — no IPC, log or disk (C1) —
// and is cleared when the guide closes. The key card, the permissions panel, the card Microfone with "Testar
// microfone" and "Trocar atalho" are the components of Configurações and Início, moved into the step that shows them
// and given back when the guide closes, so their handlers, texts and rules stay the same (FR-UI-109, 112, 114, 116).

const ONB_STEPS: readonly OnboardingStep[] = ['welcome', 'groq_key', 'permissions', 'microphone', 'hotkey', 'test_dictation'];
/** FR-UI-121: after a dictation of step 6 ends, how long the field waits before the hint. */
const TEST_HINT_MS = 10_000;

/** Copy of onboardingScreens of src/shared/onboarding.ts (a classic script cannot import it; TEST-055 compares them). */
function onboardingScreens(platform: string): OnboardingScreen[] {
  return platform === 'darwin'
    ? ['welcome', 'groq_key', 'permissions', 'microphone', 'hotkey', 'test_dictation', 'ready']
    : ['welcome', 'groq_key', 'microphone', 'hotkey', 'test_dictation', 'ready'];
}

/** Copy of satisfiedSteps of src/shared/onboarding.ts (FR-UI-107). */
function satisfiedSteps(state: OnboardingState): OnboardingStep[] {
  const done: OnboardingStep[] = [];
  if (state.groqKey === 'stored') done.push('groq_key');
  if (state.accessibility === 'granted' && state.microphone === 'granted') done.push('permissions');
  return done;
}

/** Copy of firstScreen of src/shared/onboarding.ts (FR-UI-106). */
function firstScreen(entry: 'start' | 'continue', platform: string, state: OnboardingState): OnboardingScreen {
  if (entry === 'start') return 'welcome';
  const done = satisfiedSteps(state);
  const pending = onboardingScreens(platform).find((s) => (s === 'groq_key' || s === 'permissions') && !done.includes(s));
  return pending ?? 'microphone';
}

interface GuideRun {
  screen: OnboardingScreen;
  visited: Set<OnboardingStep>;
  done: Set<OnboardingStep>;
  /** Step 5: the hotkey started a session (recording went up). */
  hotkeyPressed: boolean;
  /** Step 6: the 10 s after a dictation ended passed without text (FR-UI-121). */
  hintShown: boolean;
  hintTimer: number | undefined;
  lastRecording: boolean;
  micOutcome: MicTestOutcome | null;
}

let permissionsNow: PermissionsView | null = null;
let guide: GuideRun | null = null;
/** Where each borrowed component lives outside the guide: a comment left in its place. */
const homeSpots = new Map<HTMLElement, Comment>();
const onbNext = byId<HTMLButtonElement>('onb-next');
const onbBack = byId<HTMLButtonElement>('onb-back');
const onbSkipStep = byId<HTMLButtonElement>('onb-skip-step');
const onbSkipGuide = byId<HTMLButtonElement>('onb-skip-guide');
const onbResult = byId<HTMLParagraphElement>('onb-result');
const onbTestField = byId<HTMLTextAreaElement>('onb-test-field');
const permPanel = byId('perm-panel');

function guidePlatform(): string {
  return permissionsNow?.platform ?? 'win32';
}

function guideState(): OnboardingState {
  return {
    groqKey: currentStatus?.groqKey ?? 'none',
    accessibility: permissionsNow?.accessibility ?? 'not-applicable',
    microphone: permissionsNow?.microphone ?? 'unknown',
  };
}

function stepDone(run: GuideRun, step: OnboardingStep): boolean {
  return run.done.has(step) || satisfiedSteps(guideState()).includes(step);
}

function borrow(node: HTMLElement, slot: HTMLElement): void {
  if (!homeSpots.has(node)) {
    const spot = document.createComment('');
    node.before(spot);
    homeSpots.set(node, spot);
  }
  slot.append(node);
}

function giveBack(): void {
  for (const [node, spot] of homeSpots) spot.replaceWith(node);
  homeSpots.clear();
}

/** From the card of Início ('continue') or from Configurações and the first run ('start') — FR-UI-106. */
function openGuide(entry: 'start' | 'continue'): void {
  leaveHome();
  cancelRemove();
  guide = {
    screen: firstScreen(entry, guidePlatform(), guideState()),
    visited: new Set(),
    done: new Set(),
    hotkeyPressed: false,
    hintShown: false,
    hintTimer: undefined,
    lastRecording: currentStatus?.recording ?? false,
    micOutcome: null,
  };
  appRoot.classList.add('onboarding-open');
  for (const panel of panels) panel.hidden = panel.dataset.panel !== 'onboarding';
  borrow(byId('key-card'), byId('onb-key-slot'));
  borrow(permPanel, byId('onb-perm-slot'));
  borrow(byId('mic-test'), byId('onb-mic-slot'));
  borrow(byId('mic-card'), byId('onb-mic-slot'));
  borrow(hotkeyChangeButton, byId('onb-hotkey-slot'));
  borrow(byId('hotkey-change-note'), byId('onb-hotkey-slot'));
  borrow(captureBox, byId('onb-hotkey-slot'));
  showScreen(guide.screen);
}

/** Leaving a step ends its microphone test and change mode, as leaving Início does (microfone-e-atalho FR-UI-78). */
function showScreen(screen: OnboardingScreen): void {
  const run = guide;
  if (!run) return;
  leaveHome();
  window.clearTimeout(run.hintTimer);
  run.hintShown = false;
  run.screen = screen;
  if (screen !== 'ready') run.visited.add(screen);
  for (const step of document.querySelectorAll<HTMLElement>('.onb-step')) step.hidden = step.dataset.step !== screen;
  byId('onboarding-scroll').scrollTop = 0;
  renderGuide();
  if (screen === 'microphone') void loadMicrophone();
  // FR-UI-119: the test field takes the focus, so the paste lands there; every other step focuses its title (FR-UI-105).
  if (screen === 'test_dictation') onbTestField.focus();
  else byId('onb-title').focus();
}

function moveBy(delta: number): void {
  if (!guide) return;
  const screens = onboardingScreens(guidePlatform());
  const next = screens[screens.indexOf(guide.screen) + delta];
  if (next) showScreen(next);
}

function setGuideResult(text: string, tone: 'ok' | 'warning' | null): void {
  onbResult.replaceChildren(...(tone ? [iconFrom(tone === 'ok' ? ICONS.check : ICONS.alert)] : []), text);
  if (tone) onbResult.dataset.tone = tone;
  else delete onbResult.dataset.tone;
}

function renderGuide(): void {
  const s = texts;
  const run = guide;
  const status = currentStatus;
  if (!s || !run || !status) return;
  const o = s.onboarding;
  const platform = guidePlatform();
  const screens = onboardingScreens(platform);
  const index = Math.max(0, screens.indexOf(run.screen));
  const keyName = s.hotkeyNames[status.hotkey];
  const noKey = missingKey(status);

  byId('onb-count').textContent = o.stepOf.split('{n}').join(String(index + 1)).split('{total}').join(String(screens.length));
  byId('onb-dots').replaceChildren(
    ...screens.map((screen, i) => {
      const dot = element('li', 'onb-dot');
      if (i === index) dot.dataset.state = 'current';
      else if (i < index) dot.dataset.state = 'past';
      return dot;
    }),
  );
  const titles: Record<OnboardingScreen, string> = {
    welcome: o.welcomeTitle,
    groq_key: o.keyTitle,
    permissions: o.permTitle,
    microphone: o.micTitle,
    hotkey: o.hotkeyTitle,
    test_dictation: o.testTitle,
    ready: o.readyTitle,
  };
  byId('onb-title').textContent = titles[run.screen];

  byId('onb-welcome-list').replaceChildren(
    ...screens.filter((x): x is Exclude<OnboardingScreen, 'welcome' | 'ready'> => x !== 'welcome' && x !== 'ready').map((x) => element('li', undefined, o.stepNames[x])),
  );
  byId('onb-key-env').hidden = status.groqKey !== 'env';
  byId('onb-mic-back').hidden = platform !== 'darwin' || run.micOutcome === null || run.micOutcome === 'heard' || run.micOutcome === 'interrupted';
  byId('onb-hotkey').textContent = keyName;

  // Step 5: without the hook, or without the key, the hotkey cannot record — say so, with the way back (FR-UI-118).
  const hotkeyWarning = byId('onb-hotkey-warning');
  const hotkeyBack = byId<HTMLButtonElement>('onb-hotkey-back');
  hotkeyWarning.hidden = status.keyboardHook && !noKey;
  byId('onb-hotkey-warning-text').textContent = !status.keyboardHook ? o.hotkeyDown : noKey ? o.hotkeyNoKey : '';
  const hotkeyTarget: OnboardingScreen | null = !status.keyboardHook ? (platform === 'darwin' ? 'permissions' : null) : noKey ? 'groq_key' : null;
  hotkeyBack.hidden = hotkeyTarget === null;
  hotkeyBack.textContent = hotkeyTarget === 'permissions' ? o.backToPermissions : o.backToKey;
  hotkeyBack.dataset.target = hotkeyTarget ?? '';

  // Step 6 (FR-UI-119…121).
  const [before = '', after = ''] = o.testText.split('{tecla}');
  byId('onb-test-text').replaceChildren(before, element('kbd', 'kbd kbd-inline', keyName), after);
  onbTestField.setAttribute('aria-label', o.testField);
  byId('onb-test-key').hidden = !noKey;
  byId('onb-test-acc').hidden = platform !== 'darwin' || permissionsNow?.accessibility === 'granted';
  byId('onb-test-hint').hidden = !run.hintShown || run.done.has('test_dictation');

  // Step 7 (FR-UI-123): each step of this system, done or skipped, and the gesture.
  byId('onb-summary').replaceChildren(
    ...screens
      .filter((x): x is Exclude<OnboardingScreen, 'welcome' | 'ready'> => x !== 'welcome' && x !== 'ready')
      .map((x) => {
        const done = stepDone(run, x);
        const item = element('li', done ? 'onb-summary-done' : 'onb-summary-skipped');
        item.append(done ? iconFrom(ICONS.check) : element('span', 'onb-summary-dash', '–'), `${o.stepNames[x]} · ${done ? o.readyDone : o.readySkipped}`);
        return item;
      }),
  );
  const [g1 = '', g2 = ''] = o.readyGesture.split('{tecla}');
  byId('onb-ready-gesture').replaceChildren(g1, element('kbd', 'kbd kbd-inline', keyName), g2);

  // The result of the step, glyph and text, in the live region (FR-UI-105).
  const screen = run.screen;
  if (screen === 'hotkey' && run.hotkeyPressed && !run.done.has('hotkey')) setGuideResult(o.hotkeyWorked, 'ok');
  else if (screen !== 'welcome' && screen !== 'ready' && stepDone(run, screen)) {
    const doneText: Record<Exclude<OnboardingScreen, 'welcome' | 'ready'>, string> = {
      groq_key: o.keyDone,
      permissions: o.permDone,
      microphone: o.micDone,
      hotkey: o.hotkeyDone,
      test_dictation: o.testDone,
    };
    setGuideResult(doneText[screen], 'ok');
  } else setGuideResult('', null);

  // The frame (FR-UI-104): Voltar but on the first, skips on 1–6, the main action enabled once the step is done.
  onbBack.hidden = index === 0;
  onbSkipStep.hidden = screen === 'welcome' || screen === 'ready';
  onbSkipGuide.hidden = screen === 'ready';
  onbNext.textContent = screen === 'welcome' ? o.start : screen === 'ready' ? o.finish : o.next;
  onbNext.disabled = screen !== 'welcome' && screen !== 'ready' && !stepDone(run, screen);
}

/** app:status while the guide is open: step 5 watches recording go up and down, step 6 times the hint (FR-UI-117, 121). */
function onGuideStatus(status: AppStatus): void {
  const run = guide;
  if (!run) return;
  const was = run.lastRecording;
  run.lastRecording = status.recording;
  if (run.screen === 'hotkey') {
    if (status.recording && !was) run.hotkeyPressed = true;
    if (!status.recording && was && run.hotkeyPressed) run.done.add('hotkey');
  }
  if (run.screen === 'test_dictation' && !status.recording && was) {
    window.clearTimeout(run.hintTimer);
    run.hintTimer = window.setTimeout(() => {
      if (guide !== run || run.screen !== 'test_dictation' || run.done.has('test_dictation')) return;
      run.hintShown = true;
      renderGuide();
    }, TEST_HINT_MS);
  }
  renderGuide();
}

/** "Concluir" or "Pular o guia" (FR-UI-102, 123): the mark goes to main; a failed write is told on Início, then Início. */
async function finishGuide(outcome: OnboardingOutcome): Promise<void> {
  const s = texts;
  const run = guide;
  if (!s || !run) return;
  if (outcome === 'completed') run.done.add('welcome');
  const steps = {} as Record<OnboardingStep, StepResult>;
  for (const step of ONB_STEPS) steps[step] = stepDone(run, step) ? 'done' : run.visited.has(step) ? 'skipped' : 'not_shown';
  onbNext.disabled = true;
  let saved = false;
  try {
    saved = (await bridge.onboarding.finish({ outcome, steps })).ok;
  } catch {
    saved = false;
  }
  const warning = byId('onb-card-warning');
  warning.textContent = saved ? '' : s.onboarding.saveFailed;
  warning.hidden = saved;
  closeGuide();
}

function closeGuide(): void {
  const run = guide;
  if (!run) return;
  window.clearTimeout(run.hintTimer);
  leaveHome();
  guide = null;
  onbTestField.value = '';
  giveBack();
  appRoot.classList.remove('onboarding-open');
  renderPermissions();
  showSection('home');
}

onbNext.addEventListener('click', () => {
  if (!guide) return;
  if (guide.screen === 'ready') void finishGuide('completed');
  else {
    if (guide.screen === 'welcome') guide.done.add('welcome');
    moveBy(1);
  }
});
onbBack.addEventListener('click', () => moveBy(-1));
onbSkipStep.addEventListener('click', () => moveBy(1));
onbSkipGuide.addEventListener('click', () => void finishGuide('skipped'));
byId('onb-key-create').addEventListener('click', () => void bridge.openLink('groq-keys'));
byId('onb-mic-back').addEventListener('click', () => showScreen('permissions'));
byId('onb-test-key-back').addEventListener('click', () => showScreen('groq_key'));
byId('onb-test-acc-back').addEventListener('click', () => showScreen('permissions'));
byId('onb-hotkey-back').addEventListener('click', (event) => {
  const target = (event.currentTarget as HTMLButtonElement).dataset.target;
  if (target === 'permissions' || target === 'groq_key') showScreen(target);
});
// Any text in the field — dictated, or pasted by hand after "Texto copiado" — marks the step (FR-UI-119, 121; RISK-090).
onbTestField.addEventListener('input', () => {
  if (!guide || onbTestField.value.trim() === '') return;
  guide.done.add('test_dictation');
  renderGuide();
});
byId('onb-card-open').addEventListener('click', () => openGuide('continue'));
byId('onb-settings-open').addEventListener('click', () => openGuide('start'));

// ---- Permissões do macOS (distribuicao-windows-macos D14, FR-MAC-02…05; primeira-execucao FR-UI-112) ----------
// macOS only: the card of Configurações › Geral, also the step 3 of the guide. States come from main (permissions:state).

function renderPermissions(): void {
  const s = texts;
  const view = permissionsNow;
  if (!s || !view) return;
  const o = s.onboarding;
  const mac = view.platform === 'darwin';
  byId('group-perm').hidden = !mac;
  permPanel.hidden = !mac;
  const acc = byId('perm-acc-badge');
  acc.textContent = view.accessibility === 'granted' ? o.permGranted : o.permMissing;
  setTone(acc, view.accessibility === 'granted' ? 'ok' : 'error');
  byId('perm-acc-actions').hidden = view.accessibility === 'granted' && view.keyboardHook;
  const mic = byId('perm-mic-badge');
  const micText: Record<MicrophonePermission, [string, Tone]> = {
    granted: [o.permGranted, 'ok'],
    'not-determined': [o.permNotAsked, 'warning'],
    denied: [o.permMissing, 'error'],
    restricted: [o.permMissing, 'error'],
    unknown: [o.permUnknown, 'normal'],
  };
  const [micLabel, micTone] = micText[view.microphone];
  mic.textContent = micLabel;
  setTone(mic, micTone);
  byId('perm-allow-mic').hidden = view.microphone !== 'not-determined';
  byId('perm-open-mic').hidden = view.microphone !== 'denied' && view.microphone !== 'restricted';
  byId('perm-relaunch').hidden = !view.needsRelaunch;
}

byId('perm-open-acc').addEventListener('click', () => void bridge.permissions.open('accessibility'));
byId('perm-open-mic').addEventListener('click', () => void bridge.permissions.open('microphone'));
byId('perm-retry').addEventListener('click', () => void bridge.permissions.retry('retry'));
byId('perm-allow-mic').addEventListener('click', () => void bridge.permissions.retry('request-microphone'));
byId('perm-relaunch-button').addEventListener('click', () => void bridge.permissions.retry('relaunch'));

// ---- Start ----------------------------------------------------------------------------------------

async function init(): Promise<void> {
  bridge.onStatus((next) => {
    currentStatus = next;
    renderStatus();
    onGuideStatus(next);
  });
  bridge.permissions.onState((next) => {
    permissionsNow = next;
    renderPermissions();
    renderGuide();
  });
  bridge.history.onChanged((payload) => {
    if (payload?.reason === 'saved') void notePasted();
    reloadVisible();
  });
  bridge.micTest.onLevel(onMicLevel);
  bridge.micTest.onEnd(onMicEnd);
  bridge.microphone.onChanged(() => {
    if (currentSection === 'home' || guide?.screen === 'microphone') void loadMicrophone();
  });
  bridge.hotkey.onCapture(onCapture);
  // A click on the notification of a new version: Início, where its card is (D19). Not over the first-run guide.
  bridge.onUpdateReveal(() => {
    if (!guide) showSection('home');
  });
  texts = await bridge.getStrings();
  applyTexts(texts);
  fillAppearanceOptions(texts);
  historySearch.placeholder = texts.history.search;
  historySearch.setAttribute('aria-label', texts.history.search);
  currentStatus = await bridge.getStatus();
  // The saved theme and appearance go on before the window shows, so it never paints another one (FR-UI-39,
  // aparencia-personalizavel FR-UI-44).
  setDocumentTheme(currentStatus.theme);
  setDocumentAppearance(currentStatus.appearance);
  renderStatus();
  renderPermissions();
  renderSidebar();
  byId('app').hidden = false;
  // The first run opens in the guide, at its welcome; a relaunch asked from inside it, at the first step still to do
  // (primeira-execucao FR-UI-99, FR-UI-106, FR-UI-122). Anything else opens Início, without taking the focus.
  if (location.hash === '#onboarding') openGuide('start');
  else if (location.hash === '#onboarding-resume') openGuide('continue');
  else showSection('home', false);
}

void init().catch(() => console.error('init_failed'));
