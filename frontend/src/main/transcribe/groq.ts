// Groq Whisper adapter (docs/API.md, "Transcrição (Groq)"). Whole recording in one multipart POST (ADR-04); the
// previews of the live caption use the same call with a shorter timeout, no retry and an abort signal (ADR-14).
import type { ErrorCode } from '../errors';
import { cleanTranscript, isNoSpeech, type VerboseTranscription } from './filters';
import type { TranscribeOptions, Transcriber, TranscriptionResult } from './transcriber';

const ENDPOINT = 'https://api.groq.com/openai/v1/audio/transcriptions';
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export interface GroqOptions {
  /**
   * The key in use, read at every call: a key saved or removed on screen counts from the next dictation,
   * without restarting (spec janela-principal FR-UI-18, ADR-08).
   */
  getApiKey: () => string | undefined;
  model: string;
  timeoutMs?: number;
  retryDelayMs?: number;
  fetchImpl?: typeof fetch;
}

function fileNameFor(mimeType: string): string {
  if (mimeType.includes('ogg')) return 'audio.ogg';
  if (mimeType.includes('wav')) return 'audio.wav';
  return 'audio.webm';
}

/** `retry-after` in seconds (the form Groq sends), as ms; anything else → undefined. */
export function retryAfterMs(header: string | null): number | undefined {
  if (header === null || !/^\d+(\.\d+)?$/.test(header.trim())) return undefined;
  return Math.round(Number(header.trim()) * 1000);
}

function errorForStatus(status: number): ErrorCode {
  if (status === 401 || status === 403) return 'invalid_api_key';
  if (status === 413) return 'audio_too_large';
  if (status === 429) return 'rate_limited';
  return 'provider_error';
}

export class GroqTranscriber implements Transcriber {
  private readonly timeoutMs: number;
  private readonly retryDelayMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly opts: GroqOptions) {
    this.timeoutMs = opts.timeoutMs ?? 20_000;
    this.retryDelayMs = opts.retryDelayMs ?? 500;
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  hasCredentials(): boolean {
    return Boolean(this.opts.getApiKey());
  }

  async transcribe(
    audio: ArrayBuffer,
    mimeType: string,
    { language, speechEndMs, signal, timeoutMs, retry = true, model, prompt }: TranscribeOptions,
  ): Promise<TranscriptionResult> {
    const apiKey = this.opts.getApiKey();
    if (!apiKey) return { kind: 'error', code: 'no_api_key' };
    if (audio.byteLength > MAX_UPLOAD_BYTES) return { kind: 'error', code: 'audio_too_large' };

    for (let attempt = 0; attempt < 2; attempt++) {
      const form = new FormData();
      form.append('file', new Blob([audio], { type: mimeType }), fileNameFor(mimeType));
      form.append('model', model ?? this.opts.model);
      form.append('language', language);
      form.append('temperature', '0');
      form.append('response_format', 'verbose_json');
      // Inside the loop: the retry on 5xx sends the same body (spec dicionario-pessoal FR-VOCAB-22, 23).
      if (prompt) form.append('prompt', prompt);

      let response: Response;
      try {
        response = await this.fetchImpl(ENDPOINT, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}` },
          body: form,
          signal: signal
            ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs ?? this.timeoutMs)])
            : AbortSignal.timeout(timeoutMs ?? this.timeoutMs),
        });
      } catch {
        return { kind: 'error', code: 'network_error' };
      }

      if (response.ok) {
        let body: VerboseTranscription;
        try {
          body = (await response.json()) as VerboseTranscription;
        } catch {
          return { kind: 'error', code: 'provider_error' };
        }
        if (isNoSpeech(body)) return { kind: 'no_speech' };
        const text = cleanTranscript(body, speechEndMs === undefined ? undefined : speechEndMs / 1000);
        if (!text) return { kind: 'no_speech' };
        return { kind: 'text', text, audioSeconds: body.duration ?? 0 };
      }

      if (response.status >= 500 && attempt === 0 && retry) {
        await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs));
        continue;
      }
      const code = errorForStatus(response.status);
      const wait = code === 'rate_limited' ? retryAfterMs(response.headers.get('retry-after')) : undefined;
      return { kind: 'error', code, status: response.status, ...(wait === undefined ? {} : { retryAfterMs: wait }) };
    }
    return { kind: 'error', code: 'provider_error' };
  }
}
