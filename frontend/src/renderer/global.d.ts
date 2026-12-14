// Shape of window.touchSpeaker (exposed by src/preload/pill.ts). Mirrors src/shared/ipc.ts.

type SessionMode = 'hold' | 'handsfree';
type PillStateName = 'listening' | 'transcribing' | 'error' | 'notice' | 'hidden';
type RecorderErrorCode = 'mic_denied' | 'mic_unavailable' | 'recorder_failed';
type RecorderAutoStop = 'silence' | 'nothing_heard';

interface PillState {
  state: PillStateName;
  mode: SessionMode;
  message?: string;
  hint?: string;
  warn?: boolean;
  sounds: boolean;
  /** Background in use and effective meter colour (aparencia-personalizavel FR-UI-65); tokens.css paints them. */
  pillAppearance: { background: string; meter: string };
  /** Live caption, already cut by main (legenda-ao-vivo FR-DICT-54); only in listening and transcribing. */
  caption?: string;
  captionFrozen?: boolean;
  /** With the live caption on, the edge of the (taller) window the pill sticks to. */
  anchor?: 'bottom' | 'top';
  // Revision of 14/dez/2026: words of the last preview, badge, kind of notice, quote of the paste, Esc hint.
  captionFreshAt?: number;
  badge?: string;
  tone?: 'cancelled' | 'silence' | 'done';
  quote?: string;
  escHint?: string;
}

interface RecorderStartPayload {
  sessionId: string;
  deviceId: string | null;
  maxMs: number;
  sounds: boolean;
  liveCaption: boolean;
}

interface TouchSpeakerPillApi {
  onStart(callback: (payload: RecorderStartPayload) => void): void;
  onStop(callback: (payload: { sessionId: string }) => void): void;
  onCancel(callback: (payload: { sessionId: string }) => void): void;
  onState(callback: (payload: PillState) => void): void;
  started(payload: { sessionId: string; startedAt: number; fallback?: boolean }): void;
  result(payload: {
    sessionId: string;
    audio: ArrayBuffer;
    mimeType: string;
    durationMs: number;
    speechEndMs?: number;
    autoStop?: RecorderAutoStop;
  }): void;
  error(payload: { sessionId: string; code: RecorderErrorCode; detail?: string }): void;
  chunk(payload: { sessionId: string; seq: number; mimeType: string; data: ArrayBuffer }): void;
  // spec microfone-e-atalho §10: the test only sends the level (RMS 0–1) and how it ended; the list, ids and names.
  onMicTestStart(callback: (payload: { testId: string; deviceId: string | null; durationMs: number }) => void): void;
  onMicTestStop(callback: (payload: { testId: string }) => void): void;
  micTestLevel(payload: { testId: string; level: number }): void;
  micTestEnd(payload: { testId: string; outcome: 'stopped' | 'mic_denied' | 'mic_unavailable' }): void;
  onDevicesRequest(callback: (payload: { requestId: string }) => void): void;
  devicesResult(payload: { requestId: string; devices: { id: string; label: string }[] }): void;
  devicesChanged(): void;
}

interface Window {
  touchSpeaker: TouchSpeakerPillApi;
}
