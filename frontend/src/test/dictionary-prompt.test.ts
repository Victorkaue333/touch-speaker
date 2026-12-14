import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildPrompt, isPromptEcho, PROMPT_BUDGET } from '../main/dictionary/prompt';

// TEST-042 — spec docs/spec/features/dicionario-pessoal.md FR-VOCAB-22, 25 (D6); criteria 19 and 22.

describe('buildPrompt (TEST-042)', () => {
  it('no terms: no prompt', () => {
    assert.deepEqual(buildPrompt([]), { prompt: null, terms: 0 });
  });

  it('newest written last, distinct, separated by ", " (crit. 19)', () => {
    // newest first, as the cache keeps them
    assert.deepEqual(buildPrompt(['Whisper', 'VS Code', 'Groq', 'VS Code']), { prompt: 'Groq, VS Code, Whisper', terms: 3 });
  });

  it('within the budget, separators counted; a form that does not fit is skipped, a smaller older one still goes in', () => {
    const big = 'x'.repeat(60);
    const forms = ['novo', ...Array.from({ length: 10 }, (_, i) => `${big.slice(0, 57)}${String(i).padStart(3, '0')}`), 'ab'];
    const { prompt, terms } = buildPrompt(forms);
    assert.ok(prompt !== null);
    assert.ok([...prompt].length <= PROMPT_BUDGET, `${[...prompt].length}`);
    assert.ok(prompt.endsWith('novo'), 'the newest at the end');
    assert.ok(prompt.startsWith('ab, '), 'the small old one fits after big ones were skipped');
    assert.equal(terms, prompt.split(', ').length);
    for (const form of prompt.split(', ')) assert.ok(forms.includes(form), 'each form whole');
  });

  it('exactly the budget fits; one more character does not', () => {
    assert.equal(buildPrompt(['a'.repeat(10), 'b'.repeat(8)], 20).prompt, `${'b'.repeat(8)}, ${'a'.repeat(10)}`);
    assert.equal(buildPrompt(['a'.repeat(10), 'b'.repeat(9)], 20).prompt, 'a'.repeat(10));
  });
});

describe('isPromptEcho (TEST-042)', () => {
  it('the whole prompt back, any case or punctuation, with two terms or more: echo (crit. 22)', () => {
    const prompt = buildPrompt(['Whisper', 'VS Code']);
    assert.ok(isPromptEcho('VS Code, Whisper.', prompt));
    assert.ok(isPromptEcho('vs code whisper', prompt));
    assert.ok(!isPromptEcho('VS Code e Whisper.', prompt));
  });

  it('one term only is never an echo: "VS Code." is a real dictation (crit. 22)', () => {
    assert.ok(!isPromptEcho('VS Code.', buildPrompt(['VS Code'])));
    assert.ok(!isPromptEcho('qualquer', buildPrompt([])));
  });
});
