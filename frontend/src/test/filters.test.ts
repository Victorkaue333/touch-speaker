import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cleanTranscript, isNoSpeech, normalizeForMatch, type VerboseSegment } from '../main/transcribe/filters';

describe('normalizeForMatch', () => {
  it('drops accents, punctuation and case', () => {
    assert.equal(normalizeForMatch('  Inscreva-se no Canal!  '), 'inscrevase no canal');
    assert.equal(normalizeForMatch('Legendas pela comunidade Amara.org'), 'legendas pela comunidade amaraorg');
  });
});

describe('isNoSpeech (FR-DICT-08)', () => {
  it('real speech passes', () => {
    assert.equal(
      isNoSpeech({ text: ' Fazer o deploy no Docker.', duration: 2.8, segments: [{ no_speech_prob: 0.01 }] }),
      false,
    );
  });

  it('empty text is discarded', () => {
    assert.equal(isNoSpeech({ text: '   ', duration: 1, segments: [] }), true);
  });

  it('every segment flagged as silence is discarded', () => {
    assert.equal(
      isNoSpeech({ text: 'Tchau tchau.', duration: 4, segments: [{ no_speech_prob: 0.8 }, { no_speech_prob: 0.65 }] }),
      true,
    );
  });

  it('known hallucination on short audio is discarded', () => {
    assert.equal(
      isNoSpeech({ text: 'Legendas pela comunidade Amara.org', duration: 1.2, segments: [{ no_speech_prob: 0.1 }] }),
      true,
    );
  });

  it('"Obrigado." spoken clearly in longer audio is kept', () => {
    assert.equal(isNoSpeech({ text: 'Obrigado.', duration: 4, segments: [{ no_speech_prob: 0.02 }] }), false);
  });

  it('"Obrigado." with suspicious silence probability is discarded', () => {
    assert.equal(isNoSpeech({ text: 'Obrigado.', duration: 5, segments: [{ no_speech_prob: 0.45 }] }), true);
  });

  it('missing segments do not crash', () => {
    assert.equal(isNoSpeech({ text: 'Olá, tudo bem?' }), false);
  });
});

// A real sentence (0–3.2 s) and what follows it; probabilities are per window, so both share them.
const said: VerboseSegment = { start: 0, end: 3.2, text: ' Fazer o deploy amanhã.', avg_logprob: -0.2, no_speech_prob: 0.02 };
const tail = (text: string, extra: Partial<VerboseSegment> = {}): VerboseSegment => ({
  start: 3.2,
  end: 5.6,
  text,
  avg_logprob: -0.25,
  no_speech_prob: 0.02,
  ...extra,
});
const body = (segments: VerboseSegment[]) => ({ text: segments.map((s) => s.text).join(''), duration: 5.6, segments });

describe('cleanTranscript: trailing fillers (bug of 13/dez/2026)', () => {
  const cases: { name: string; segments: VerboseSegment[]; speechEndMs?: number; expected: string }[] = [
    { name: 'no filler: text untouched', segments: [said], speechEndMs: 3200, expected: 'Fazer o deploy amanhã.' },
    { name: '"Beleza." with no voice after the sentence is dropped', segments: [said, tail(' Beleza.')], speechEndMs: 3300, expected: 'Fazer o deploy amanhã.' },
    { name: '"Tá." with no voice after the sentence is dropped', segments: [said, tail(' Tá.')], speechEndMs: 3000, expected: 'Fazer o deploy amanhã.' },
    { name: 'spoken "Beleza?" (voice until 4.1 s) is kept', segments: [said, tail(' Beleza?')], speechEndMs: 4100, expected: 'Fazer o deploy amanhã. Beleza?' },
    { name: 'spoken "Tá bom." is kept', segments: [said, tail(' Tá bom.')], speechEndMs: 3900, expected: 'Fazer o deploy amanhã. Tá bom.' },
    { name: 'no microphone evidence and clean metadata: kept', segments: [said, tail(' Beleza.')], expected: 'Fazer o deploy amanhã. Beleza.' },
    { name: 'voice heard after the sentence keeps it even with Whisper saying silence', segments: [said, tail(' Beleza?', { no_speech_prob: 0.4, avg_logprob: -1.2 })], speechEndMs: 4100, expected: 'Fazer o deploy amanhã. Beleza?' },
    { name: 'high no_speech_prob drops it without microphone evidence', segments: [said, tail(' Obrigado.', { no_speech_prob: 0.4 })], expected: 'Fazer o deploy amanhã.' },
    { name: 'avg_logprob at Whisper failure bar drops it', segments: [said, tail(' Tchau.', { avg_logprob: -1.1 })], expected: 'Fazer o deploy amanhã.' },
    { name: 'several trailing fillers go together', segments: [said, tail(' Beleza.'), tail(' Obrigado.', { start: 5.6, end: 7 })], speechEndMs: 3250, expected: 'Fazer o deploy amanhã.' },
    { name: 'a filler in the middle stays', segments: [tail(' Beleza.', { start: 0, end: 0.6 }), said], speechEndMs: 3200, expected: 'Beleza. Fazer o deploy amanhã.' },
    { name: 'a non-filler last segment stays even without voice', segments: [said, tail(' E o banco.')], speechEndMs: 3200, expected: 'Fazer o deploy amanhã. E o banco.' },
    { name: 'four filler words are not a filler', segments: [said, tail(' Tá, tá, tá, beleza.')], speechEndMs: 3200, expected: 'Fazer o deploy amanhã. Tá, tá, tá, beleza.' },
    { name: 'only a filler, never heard voice: nothing left', segments: [tail(' Obrigado.', { start: 0, end: 4 })], speechEndMs: 100, expected: '' },
    { name: 'only a spoken "Beleza?": kept', segments: [tail(' Beleza?', { start: 0, end: 0.8 })], speechEndMs: 800, expected: 'Beleza?' },
    { name: 'previous segment without end: no microphone evidence', segments: [{ ...said, end: undefined }, tail(' Beleza.')], speechEndMs: 3200, expected: 'Fazer o deploy amanhã. Beleza.' },
  ];
  for (const c of cases) {
    it(c.name, () => {
      assert.equal(cleanTranscript(body(c.segments), c.speechEndMs === undefined ? undefined : c.speechEndMs / 1000), c.expected);
    });
  }

  it('segments that do not add up to the text leave it untouched', () => {
    const t = { text: ' Outra coisa. Beleza.', segments: [said, tail(' Beleza.')] };
    assert.equal(cleanTranscript(t, 3.2), 'Outra coisa. Beleza.');
  });

  it('segments without text leave it untouched', () => {
    assert.equal(cleanTranscript({ text: ' Oi. Tá.', segments: [{ no_speech_prob: 0.9 }] }, 0), 'Oi. Tá.');
  });
});
