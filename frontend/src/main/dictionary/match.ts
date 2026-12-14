// The personal dictionary applied to a dictated text (spec dicionario-pessoal FR-VOCAB-14…18, D5). The text is cut
// into words (runs of letters, digits and combining marks of any script) with their offsets; each word is compared
// by normalizeForSearch (no case, no accent), so a phrase is always whole words and the rest of the text is rebuilt
// from the original slices, untouched. One pass, left to right: a replacement is never examined again (no chains).
// Pure: no `electron`, no I/O, never logs (C1). TEST-041, TEST-043.
import { normalizeForSearch } from '../history/search';

export interface DictionaryPair {
  heard: string;
  written: string;
}

export interface DictionaryResult {
  text: string;
  /** How many phrases were replaced (dictation_done.dictionary, FR-VOCAB-20). */
  replaced: number;
}

const WORD = /[\p{L}\p{N}\p{M}]+/gu;
/** Between two words of one phrase (FR-VOCAB-17): spaces, a hyphen, or a comma and spaces — never . ? ! : ; or a line break. */
const GAP = /^(?:[^\S\r\n\u2028\u2029]+|[^\S\r\n\u2028\u2029]*-[^\S\r\n\u2028\u2029]*|,[^\S\r\n\u2028\u2029]+)$/u;

interface Rule {
  words: string[];
  chars: number;
  written: string;
}

interface Token {
  start: number;
  end: number;
  key: string;
}

function matchesAt(text: string, tokens: readonly Token[], at: number, words: readonly string[]): boolean {
  if (at + words.length > tokens.length) return false;
  for (let k = 1; k < words.length; k++) {
    const prev = tokens[at + k - 1];
    const cur = tokens[at + k];
    if (!prev || !cur || cur.key !== words[k] || !GAP.test(text.slice(prev.end, cur.start))) return false;
  }
  return true;
}

/**
 * Prepares the pairs once (the snapshot of the dictionary keeps the result) and returns the step itself. Where two
 * phrases start at the same word, the one with more words wins, then the one with more characters (FR-VOCAB-15).
 */
export function compileDictionary(pairs: readonly DictionaryPair[]): (text: string) => DictionaryResult {
  const byFirst = new Map<string, Rule[]>();
  for (const pair of pairs) {
    const key = normalizeForSearch(pair.heard);
    const words = key.split(' ');
    const first = words[0];
    if (!key || first === undefined) continue;
    const rules = byFirst.get(first) ?? [];
    rules.push({ words, chars: [...key].length, written: pair.written });
    byFirst.set(first, rules);
  }
  for (const rules of byFirst.values()) rules.sort((a, b) => b.words.length - a.words.length || b.chars - a.chars);
  if (byFirst.size === 0) return (text) => ({ text, replaced: 0 });

  return (text) => {
    const tokens: Token[] = [];
    for (const m of text.matchAll(WORD)) tokens.push({ start: m.index, end: m.index + m[0].length, key: normalizeForSearch(m[0]) });
    let out = '';
    let from = 0;
    let replaced = 0;
    for (let i = 0; i < tokens.length; ) {
      const token = tokens[i];
      const rule = token ? byFirst.get(token.key)?.find((r) => matchesAt(text, tokens, i, r.words)) : undefined;
      const last = rule ? tokens[i + rule.words.length - 1] : undefined;
      if (!token || !rule || !last) {
        i++;
        continue;
      }
      out += text.slice(from, token.start) + rule.written;
      from = last.end;
      replaced++;
      i += rule.words.length;
    }
    // Nothing matched: the very same string, character for character (FR-VOCAB-18).
    return replaced === 0 ? { text, replaced } : { text: out + text.slice(from), replaced };
  };
}

export function applyDictionary(text: string, pairs: readonly DictionaryPair[]): DictionaryResult {
  return compileDictionary(pairs)(text);
}
