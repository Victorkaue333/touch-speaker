import type { ErrorCode } from '../errors';

export type TranscriptionResult =
  | { kind: 'text'; text: string; audioSeconds: number }
  | { kind: 'no_speech' }
  | {
      kind: 'error';
      code: ErrorCode;
      /** HTTP status when the provider answered (spec legenda-ao-vivo: a 400 on a preview turns previews off). */
      status?: number;
      /** From `retry-after`, only on `rate_limited` (FR-DICT-46): how long the previews stay suspended. */
      retryAfterMs?: number;
    };

export interface TranscribeOptions {
  language: string;
  /** When the pill last heard voice, in ms from the start of the audio (0: never; absent: not measured). */
  speechEndMs?: number;
  /**
   * Spec dicionario-pessoal FR-VOCAB-22, 23: the spelling hint (the "escrever" forms of the dictionary). Absent or
   * empty → no `prompt` field, the request of before. Only the final transcription sends it, never the previews.
   * An adapter without a prompt may ignore it (C5).
   */
  prompt?: string;
  // ---- Previews of the live caption (spec legenda-ao-vivo FR-DICT-40). Absent → the final of today. ----
  /** Aborts the request (the key was released, Esc). */
  signal?: AbortSignal;
  /** Overrides the adapter's timeout. */
  timeoutMs?: number;
  /** `false`: no second attempt on 5xx. Default `true`. */
  retry?: boolean;
  /** Overrides the model of config.json. An adapter without models may ignore it (C5). */
  model?: string;
}

/** A speech-to-text provider. Swapping providers means writing another implementation (ADR-04). */
export interface Transcriber {
  hasCredentials(): boolean;
  transcribe(audio: ArrayBuffer, mimeType: string, opts: TranscribeOptions): Promise<TranscriptionResult>;
}
