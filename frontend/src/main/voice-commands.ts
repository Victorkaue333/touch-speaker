// Spec pontuacao-por-voz (FR-DICT-14…33): the punctuation and line-break commands spoken in Portuguese
// ("vírgula", "ponto final", "nova linha"…) become the marks, by fixed rules, before the Refiner. Pure: no
// `electron`, no state, never logs. A text without a command comes back as the very same string (FR-DICT-15).
import type { AppConfig } from './config';

export interface VoiceCommandsResult {
  text: string;
  /** How many command phrases were replaced — the only thing that may reach the log (FR-DICT-28). */
  commands: number;
}

/** How a mark sits between words (spec §5.1): `close` after the word, `open` before it, `spaced` with a space on
 *  each side, `tight` with none, `break` a line or paragraph break. */
type Kind = 'close' | 'open' | 'spaced' | 'tight' | 'break';

interface Mark {
  text: string;
  kind: Kind;
  /** `.` `?` `!`: the next word starts with a capital letter (FR-DICT-20). */
  sentenceEnd?: boolean;
}

interface Phrase {
  words: readonly string[];
  mark: Mark;
  /** Bare "ponto": only at the end of the text or right before a line/paragraph break (D5). */
  bare?: boolean;
}

const COMMA: Mark = { text: ',', kind: 'close' };
const PERIOD: Mark = { text: '.', kind: 'close', sentenceEnd: true };
const QUESTION: Mark = { text: '?', kind: 'close', sentenceEnd: true };
const EXCLAMATION: Mark = { text: '!', kind: 'close', sentenceEnd: true };
const COLON: Mark = { text: ':', kind: 'close' };
const SEMICOLON: Mark = { text: ';', kind: 'close' };
const ELLIPSIS: Mark = { text: '...', kind: 'close' }; // D6: three dots, which terminals, code and chats take as is
const OPEN_PAREN: Mark = { text: '(', kind: 'open' };
const CLOSE_PAREN: Mark = { text: ')', kind: 'close' };
const OPEN_QUOTE: Mark = { text: '"', kind: 'open' }; // D6: straight quotes
const CLOSE_QUOTE: Mark = { text: '"', kind: 'close' };
const DASH: Mark = { text: '—', kind: 'spaced' };
const HYPHEN: Mark = { text: '-', kind: 'tight' };
const LINE: Mark = { text: '\n', kind: 'break' };
const PARAGRAPH: Mark = { text: '\n\n', kind: 'break' };

/** The vocabulary of spec §5.1 (D6), already in the compared form: lower case, no accents, hyphen as a space. */
const VOCABULARY: readonly [string, Mark][] = [
  ['virgula', COMMA],
  ['ponto final', PERIOD],
  ['ponto de interrogacao', QUESTION],
  ['interrogacao', QUESTION],
  ['ponto de exclamacao', EXCLAMATION],
  ['exclamacao', EXCLAMATION],
  ['dois pontos', COLON],
  ['2 pontos', COLON],
  ['ponto e virgula', SEMICOLON],
  ['reticencias', ELLIPSIS],
  ['tres pontinhos', ELLIPSIS],
  ['abre parenteses', OPEN_PAREN],
  ['abre parentese', OPEN_PAREN],
  ['abrir parenteses', OPEN_PAREN],
  ['fecha parenteses', CLOSE_PAREN],
  ['fecha parentese', CLOSE_PAREN],
  ['fechar parenteses', CLOSE_PAREN],
  ['abre aspas', OPEN_QUOTE],
  ['abrir aspas', OPEN_QUOTE],
  ['abre as aspas', OPEN_QUOTE],
  ['fecha aspas', CLOSE_QUOTE],
  ['fechar aspas', CLOSE_QUOTE],
  ['fecha as aspas', CLOSE_QUOTE],
  ['travessao', DASH],
  ['hifen', HYPHEN],
  ['nova linha', LINE],
  ['proxima linha', LINE],
  ['quebra de linha', LINE],
  ['pula linha', LINE],
  ['novo paragrafo', PARAGRAPH],
  ['proximo paragrafo', PARAGRAPH],
];

/** FR-DICT-21 (D4): a command right after one of these words is the word itself ("a vírgula", "o ponto de ônibus"). */
const DETERMINERS: ReadonlySet<string> = new Set(
  (
    'o a os as um uma uns umas este esta estes estas esse essa esses essas aquele aquela aqueles aquelas isto isso ' +
    'aquilo do da dos das no na nos nas ao aos pelo pela pelos pelas num numa nuns numas deste desta desse dessa ' +
    'neste nesta nesse nessa meu minha meus minhas seu sua seus suas teu tua nosso nossa cada outro outra qualquer'
  ).split(' '),
);

/** Phrases by first word, longest first (FR-DICT-17: "ponto e vírgula" before "ponto"). */
const BY_FIRST_WORD: ReadonlyMap<string, readonly Phrase[]> = (() => {
  const phrases: Phrase[] = VOCABULARY.map(([words, mark]) => ({ words: words.split(' '), mark }));
  phrases.push({ words: ['ponto'], mark: PERIOD, bare: true });
  const map = new Map<string, Phrase[]>();
  for (const phrase of phrases) {
    const first = phrase.words[0] ?? '';
    map.set(first, [...(map.get(first) ?? []), phrase]);
  }
  for (const list of map.values()) list.sort((a, b) => b.words.length - a.words.length);
  return map;
})();

/** Marks of these kinds are never doubled ("Tudo bem? Ponto de interrogação." → one `?`) — FR-DICT-25. */
const NO_DOUBLE = new Set([',', '.', ';', ':', '?', '!']);

interface Word {
  start: number;
  end: number;
  key: string;
}

interface Match {
  start: number;
  end: number;
  mark: Mark;
}

const WORD = /[\p{L}\p{N}]+/gu;
/** Whisper's own punctuation next to a command (FR-DICT-18). A run of it (`...`, `?.`) goes as one unit. */
const LEADING_PUNCT = /^[\s,.;:!?…]+/u;
const TRAILING_PUNCT = /[\s,.;:!?…]*$/u;
const ONLY_PUNCT = /^[\s,.;:!?…]*$/u;

function keyOf(word: string): string {
  return word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Applies the commands to a transcribed text. Same string back when no command is found (FR-DICT-15). */
export function applyVoiceCommands(text: string): VoiceCommandsResult {
  const words: Word[] = [];
  for (const m of text.matchAll(WORD)) {
    const start = m.index ?? 0;
    words.push({ start, end: start + m[0].length, key: keyOf(m[0]) });
  }

  /** The longest phrase starting at word `i`, with only spaces or hyphens between its words. */
  const phraseAt = (i: number): { phrase: Phrase; last: number } | null => {
    const first = words[i];
    if (!first) return null;
    for (const phrase of BY_FIRST_WORD.get(first.key) ?? []) {
      let ok = true;
      for (let k = 1; ok && k < phrase.words.length; k++) {
        const prev = words[i + k - 1];
        const word = words[i + k];
        ok = !!prev && !!word && word.key === phrase.words[k] && /^[\s-]+$/.test(text.slice(prev.end, word.start));
      }
      if (ok) return { phrase, last: i + phrase.words.length - 1 };
    }
    return null;
  };

  const matches: Match[] = [];
  let consumed = -1; // the last word that belongs to a command already found
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const found = phraseAt(i);
    if (!word || !found) continue;
    const before = words[i - 1];
    if (before && i - 1 > consumed && DETERMINERS.has(before.key) && /^\s+$/.test(text.slice(before.end, word.start))) {
      i = found.last; // FR-DICT-21: the whole phrase stays words ("o ponto e vírgula" — not "o ponto e,")
      continue;
    }
    const lastWord = words[found.last];
    if (!lastWord) continue;
    if (found.phrase.bare && !bareStopAllowed(i)) continue; // FR-DICT-22
    matches.push({ start: word.start, end: lastWord.end, mark: found.phrase.mark });
    consumed = found.last;
    i = found.last;
  }
  if (matches.length === 0) return { text, commands: 0 };
  return { text: build(text, matches), commands: matches.length };

  /** D5: bare "ponto" counts only at the end of the text or right before a line or paragraph break. */
  function bareStopAllowed(i: number): boolean {
    const word = words[i];
    const next = words[i + 1];
    if (!word) return false;
    if (!next) return ONLY_PUNCT.test(text.slice(word.end));
    if (!ONLY_PUNCT.test(text.slice(word.end, next.start))) return false;
    return phraseAt(i + 1)?.phrase.mark.kind === 'break';
  }
}

/** Puts the marks in place of the phrases, with the spacing of §5.1 and the capital letter of FR-DICT-20. */
function build(text: string, matches: readonly Match[]): string {
  let out = '';
  let previous: Mark | 'text' | null = null;
  let capitalize = false;

  const pushMark = (mark: Mark): void => {
    if (previous !== null && previous !== 'text' && previous.text === mark.text && NO_DOUBLE.has(mark.text)) return;
    out += (previous === null ? '' : spaceBefore(previous, mark)) + mark.text;
    capitalize = !!mark.sentenceEnd || mark.kind === 'break' || (mark.kind === 'open' && capitalize);
    previous = mark;
  };

  const pushText = (chunk: string): void => {
    if (!chunk) return;
    let piece = chunk;
    if (previous !== null && previous !== 'text') {
      if (capitalize) piece = piece.charAt(0).toLocaleUpperCase('pt-BR') + piece.slice(1);
      out += spaceAfter(previous);
    }
    out += piece;
    // A sentence end of Whisper kept before an opening mark still capitalizes the word inside it (`Fim. "Teste"`).
    capitalize = /[.?!]$/.test(piece);
    previous = 'text';
  };

  for (let c = 0; c <= matches.length; c++) {
    const before = matches[c - 1];
    const after = matches[c];
    let chunk = text.slice(before ? before.end : 0, after ? after.start : text.length);
    if (before && after && ONLY_PUNCT.test(chunk)) {
      chunk = ''; // only Whisper punctuation between two commands: the marks of the commands win (FR-DICT-18 a)
    } else {
      if (before) chunk = chunk.replace(LEADING_PUNCT, '');
      if (after) {
        const run = TRAILING_PUNCT.exec(chunk)?.[0] ?? '';
        chunk = chunk.slice(0, chunk.length - run.length);
        // FR-DICT-18 (b): before a break or an opening mark, Whisper's sentence end stays; `,` `;` `:` go.
        if (after.mark.kind === 'break' || after.mark.kind === 'open') chunk += run.replace(/[\s,;:]/g, '');
      }
    }
    if (before) pushMark(before.mark);
    pushText(chunk);
  }
  return out;
}

/** Space between what is already out (a word or a mark) and the next mark. */
function spaceBefore(previous: Mark | 'text', mark: Mark): string {
  if (mark.kind !== 'open' && mark.kind !== 'spaced') return '';
  return previous !== 'text' && (previous.kind === 'break' || previous.kind === 'open') ? '' : ' ';
}

/** Space between a mark and the word after it. */
function spaceAfter(mark: Mark): string {
  return mark.kind === 'close' || mark.kind === 'spaced' ? ' ' : '';
}

/**
 * The step the session runs between the transcription and the Refiner, or nothing: only with the option on and
 * the language `pt` (FR-DICT-14, 31, 33). Read once at startup, like the other Ditado fields (D9).
 */
export function voiceCommandsFor(
  config: Pick<AppConfig, 'voiceCommands' | 'language'>,
): ((text: string) => VoiceCommandsResult) | undefined {
  return config.voiceCommands && config.language === 'pt' ? applyVoiceCommands : undefined;
}
