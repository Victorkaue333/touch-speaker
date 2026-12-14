// The `prompt` of the final transcription (spec dicionario-pessoal FR-VOCAB-22, 25; D6): only the "escrever" forms,
// a spelling hint for Whisper. Never the "quando ouvir" forms — that would teach the wrong spelling. Pure, never logs.
import { normalizeForSearch } from '../history/search';

/**
 * Characters, separators included. HYPOTHESIS (spike T2, PEND-018): Groq documents 224 tokens and does not say what
 * it does past them; 400 characters stays under it even with rare names split into many tokens.
 */
export const PROMPT_BUDGET = 400;

export interface DictionaryPrompt {
  /** null: no terms — the request goes exactly as before, without `prompt` (FR-VOCAB-23). */
  prompt: string | null;
  /** Distinct forms in the prompt (dictation_done.prompt_terms). */
  terms: number;
}

/**
 * `written` comes newest first. Picks distinct whole forms while they fit the budget, skipping one that does not, and
 * writes them oldest first: the newest at the end, the edge Whisper keeps if it cuts (§1.5).
 */
export function buildPrompt(written: readonly string[], budget = PROMPT_BUDGET): DictionaryPrompt {
  const chosen: string[] = [];
  let used = 0;
  for (const form of written) {
    if (chosen.includes(form)) continue;
    const cost = [...form].length + (chosen.length > 0 ? 2 : 0);
    if (used + cost > budget) continue;
    chosen.push(form);
    used += cost;
  }
  return chosen.length === 0 ? { prompt: null, terms: 0 } : { prompt: chosen.reverse().join(', '), terms: chosen.length };
}

/** The whole prompt came back as the text (audio short or silent): no speech (FR-VOCAB-25). Two forms or more only. */
export function isPromptEcho(text: string, prompt: DictionaryPrompt): boolean {
  return prompt.prompt !== null && prompt.terms >= 2 && normalizeForSearch(text) === normalizeForSearch(prompt.prompt);
}
