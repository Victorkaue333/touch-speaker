import type { ErrorCode } from '../errors';

export type TranscriptionResult =
  | { kind: 'text'; text: string; audioSeconds: number }
  | { kind: 'no_speech' }
  | { kind: 'error'; code: ErrorCode };

export interface TranscribeOptions {
  language: string;
  /** When the pill last heard voice, in ms from the start of the audio (0: never; absent: not measured). */
  speechEndMs?: number;
}

/** A speech-to-text provider. Swapping providers means writing another implementation (ADR-04). */
export interface Transcriber {
  hasCredentials(): boolean;
  transcribe(audio: ArrayBuffer, mimeType: string, opts: TranscribeOptions): Promise<TranscriptionResult>;
}
