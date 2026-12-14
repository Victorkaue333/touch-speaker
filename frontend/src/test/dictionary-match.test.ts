import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyDictionary, compileDictionary, type DictionaryPair } from '../main/dictionary/match';

// TEST-041 and TEST-043 — spec docs/spec/features/dicionario-pessoal.md FR-VOCAB-15…18, D5; criteria 11–15 and 28.
// Synthetic terms and phrases only.

const pair = (heard: string, written: string): DictionaryPair => ({ heard, written });
const VS = pair('vê esse code', 'VS Code');

const TABLE: [string, string, DictionaryPair[], string, number][] = [
  // [what, text, terms, expected, replaced]
  ['case and accent do not matter (crit. 11)', 'Abre o Vê Esse Code.', [VS], 'Abre o VS Code.', 1],
  ['without the accent too', 'abre o ve esse code agora', [VS], 'abre o VS Code agora', 1],
  ['whole words only (crit. 12)', 'encode e decoder.', [pair('code', 'Code')], 'encode e decoder.', 0],
  ['more words win (crit. 12)', 'use o vs code', [pair('vs', 'VS'), pair('vs code', 'VS Code')], 'use o VS Code', 1],
  ['the shorter one still works alone', 'vs ou não', [pair('vs', 'VS'), pair('vs code', 'VS Code')], 'VS ou não', 1],
  ['one pass, no chain (crit. 13)', 'groque', [pair('groque', 'Groq'), pair('groq', 'Groq API')], 'Groq', 1],
  ['comma and space inside the phrase (crit. 14)', 'Vê, esse code', [VS], 'VS Code', 1],
  ['hyphens inside the phrase (crit. 14)', 'vê-esse-code', [VS], 'VS Code', 1],
  ['a full stop breaks the phrase (crit. 14)', 'vê. Esse code', [VS], 'vê. Esse code', 0],
  ['a line break breaks the phrase', 'vê esse\ncode', [VS], 'vê esse\ncode', 0],
  ['punctuation around stays (crit. 14)', '(vê esse code)!', [VS], '(VS Code)!', 1],
  ['several matches', 'uísper e uísper', [pair('uísper', 'Whisper')], 'Whisper e Whisper', 2],
  ['glued to a digit is not a whole word', 'uísper2 uísper', [pair('uísper', 'Whisper')], 'uísper2 Whisper', 1],
  ['any script', 'привет мир', [pair('привет', 'Olá')], 'Olá мир', 1],
  ['written literally, lowercase at the start too', 'Kubectl roda', [pair('kubectl', 'kubectl')], 'kubectl roda', 1],
  ['written with signs', 'c mais mais', [pair('c mais mais', 'C++')], 'C++', 1],
];

describe('applyDictionary (TEST-041)', () => {
  for (const [what, text, terms, expected, replaced] of TABLE) {
    it(what, () => assert.deepEqual(applyDictionary(text, terms), { text: expected, replaced }));
  }

  it('nothing matches, or no terms: the very same string (crit. 15)', () => {
    const text = '  Olá,\tmundo!  Ação…  ';
    assert.equal(applyDictionary(text, [VS]).text, text);
    assert.equal(applyDictionary(text, []).text, text);
    assert.equal(applyDictionary('', [VS]).text, '');
  });

  it('decomposed accents in the text (NFD) match too, and the rest stays as it came', () => {
    const nfd = 'abre o ve\u0302 esse code, e\u0301 isso';
    assert.deepEqual(applyDictionary(nfd, [VS]), { text: 'abre o VS Code, e\u0301 isso', replaced: 1 });
  });
});

describe('dictionary performance (TEST-043)', () => {
  it('6 000 characters, 200 terms: median of 50 runs under 25 ms (crit. 28)', () => {
    const terms = Array.from({ length: 200 }, (_, i) => pair(`termo${i} palavra${i}`, `Termo ${i}`));
    terms.push(VS);
    const sentence = 'Abre o vê esse code e roda o teste de integração, depois confere o resultado. ';
    const text = sentence.repeat(Math.ceil(6000 / sentence.length)).slice(0, 6000);
    const apply = compileDictionary(terms);
    const times: number[] = [];
    for (let i = 0; i < 50; i++) {
      const started = performance.now();
      apply(text);
      times.push(performance.now() - started);
    }
    times.sort((a, b) => a - b);
    const median = times[25] ?? Infinity;
    assert.ok(median < 25, `median ${median.toFixed(2)} ms`);
    assert.ok(apply(text).replaced > 0);
  });
});
