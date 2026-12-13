// "Never type garbage" (spec ditado-por-voz §4.4, principle C3). Whisper invents text on silence,
// mostly subtitle credits in pt-BR; these rules decide when a transcription is not real speech.

/** Recordings shorter than this are dropped before upload. */
export const MIN_AUDIO_MS = 500;

const NO_SPEECH_ALL_SEGMENTS = 0.6;
const NO_SPEECH_SUSPICIOUS_MEAN = 0.3;
const SHORT_AUDIO_SECONDS = 3;

const HALLUCINATIONS_EXACT = new Set(['obrigado', 'obrigada', 'tchau', 'inscrevase no canal', 'legendas pela comunidade amaraorg']);
const HALLUCINATION_PREFIXES = ['legendas pela comunidade', 'legendado por'];

export interface VerboseSegment {
  start?: number;
  end?: number;
  text?: string;
  avg_logprob?: number;
  no_speech_prob?: number;
}

export interface VerboseTranscription {
  text?: string;
  duration?: number;
  segments?: VerboseSegment[];
}

/** Lowercase, strip accents and punctuation, collapse spaces. */
export function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isKnownHallucination(text: string): boolean {
  const normalized = normalizeForMatch(text);
  return HALLUCINATIONS_EXACT.has(normalized) || HALLUCINATION_PREFIXES.some((p) => normalized.startsWith(p));
}

/** True when the transcription should be discarded instead of inserted. */
export function isNoSpeech(t: VerboseTranscription): boolean {
  const text = (t.text ?? '').trim();
  if (text === '') return true;

  const probs = (t.segments ?? []).map((s) => s.no_speech_prob).filter((p): p is number => typeof p === 'number');
  if (probs.length > 0 && probs.every((p) => p >= NO_SPEECH_ALL_SEGMENTS)) return true;

  if (isKnownHallucination(text)) {
    const mean = probs.length > 0 ? probs.reduce((a, b) => a + b, 0) / probs.length : 0;
    const duration = t.duration ?? 0;
    if (duration < SHORT_AUDIO_SECONDS || mean >= NO_SPEECH_SUSPICIOUS_MEAN) return true;
  }
  return false;
}

// ---- Trailing fillers (bug of 13/dez/2026) -------------------------------------------------------------
// Whisper fills the silence at the end of a recording with a short pt-BR word ("Tá.", "Beleza.", "Obrigado.").
// The same words are also really said, so the text alone never decides: a trailing filler segment goes only
// with evidence it was not spoken. Whisper's own no_speech_prob/avg_logprob come per 30 s window (shared with
// the real speech before them), so the strongest evidence is the pill's microphone: no voice after the
// previous segment ended.

const TRAILING_FILLER_WORDS = new Set(['ta', 'bom', 'beleza', 'obrigado', 'obrigada', 'tchau', 'valeu', 'ok', 'okay']);
const TRAILING_FILLER_MAX_WORDS = 3;
/** Whisper's own "decoding failed" bar (logprob_threshold of openai/whisper). */
const LOW_AVG_LOGPROB = -1;
/** Voice heard for less than this after the previous segment ended = the filler was not said ("tá" takes ~0.25 s). */
const VOICE_AFTER_PREVIOUS_S = 0.2;

function isTrailingFiller(text: string): boolean {
  const words = normalizeForMatch(text).split(' ').filter(Boolean);
  if (words.length === 0) return false;
  return isKnownHallucination(text) || (words.length <= TRAILING_FILLER_MAX_WORDS && words.every((w) => TRAILING_FILLER_WORDS.has(w)));
}

function notSpoken(segment: VerboseSegment, previous: VerboseSegment | undefined, speechEndS: number | undefined): boolean {
  const previousEnd = previous ? previous.end : 0;
  // The microphone decides when it can: voice after the previous segment means it was said, whatever Whisper thinks.
  if (speechEndS !== undefined && typeof previousEnd === 'number') return speechEndS <= previousEnd + VOICE_AFTER_PREVIOUS_S;
  return (segment.no_speech_prob ?? 0) >= NO_SPEECH_SUSPICIOUS_MEAN || (segment.avg_logprob ?? 0) <= LOW_AVG_LOGPROB;
}

/**
 * The text to insert: `text` without the trailing filler segments that carry evidence of not being spoken.
 * `speechEndS` is when the pill last heard voice (seconds from the start of the audio), if it ever did.
 * Returns '' when nothing is left. Segments that do not add up to `text` leave it untouched.
 */
export function cleanTranscript(t: VerboseTranscription, speechEndS?: number): string {
  const text = (t.text ?? '').trim();
  const segments = t.segments ?? [];
  const pieces = segments.map((s) => s.text);
  if (pieces.length === 0 || !pieces.every((p): p is string => typeof p === 'string')) return text;
  if (normalizeForMatch(pieces.join(' ')) !== normalizeForMatch(text)) return text;

  let keep = segments.length;
  while (keep > 0 && isTrailingFiller(pieces[keep - 1]!) && notSpoken(segments[keep - 1]!, segments[keep - 2], speechEndS)) keep--;
  if (keep === segments.length) return text;
  return pieces
    .slice(0, keep)
    .map((p) => p.trim())
    .join(' ');
}
