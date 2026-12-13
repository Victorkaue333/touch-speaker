import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyVoiceCommands, voiceCommandsFor } from '../main/voice-commands';

// TEST-029 and TEST-030 — spec docs/spec/features/pontuacao-por-voz.md §14 (FR-DICT-14…26, 31; crit. 1–12, 17,
// 20, 22, 23). Synthetic sentences only, in the shapes Whisper returns: its own commas and periods around the
// command word, a capital after its period, accents or none. No real dictation.

type Case = [input: string, expected: string, commands: number];

const run = (cases: readonly Case[]) => {
  for (const [input, expected, commands] of cases) {
    it(`${JSON.stringify(input)} → ${JSON.stringify(expected)}`, () => {
      assert.deepEqual(applyVoiceCommands(input), { text: expected, commands });
    });
  }
};

describe('applyVoiceCommands — acceptance criteria of the spec', () => {
  run([
    ['Olá, vírgula, tudo bem, ponto de interrogação.', 'Olá, tudo bem?', 2], // crit. 1
    ['Virgula', ',', 1], // crit. 3
    ['VÍRGULA', ',', 1],
    ['ponto-e-vírgula', ';', 1],
    ['Itens: 2 pontos, maçã.', 'Itens: maçã.', 1], // crit. 4
    ['Itens, dois pontos, maçã.', 'Itens: maçã.', 1],
    ['abre aspas teste fecha aspas', '"teste"', 2], // crit. 5
    ['abre parênteses nota fecha parênteses', '(nota)', 2],
    ['Ele disse abre aspas oi fecha aspas e saiu.', 'Ele disse "oi" e saiu.', 2],
    ['Olá, nova linha, abraços.', 'Olá\nAbraços.', 1], // crit. 6
    ['Olá, novo parágrafo, abraços.', 'Olá\n\nAbraços.', 1],
    ['fim ponto final começo', 'fim. Começo', 1], // crit. 7
    ['Vírgula, e depois', ', e depois', 1], // crit. 10
    ['Tudo bem, ponto final.', 'Tudo bem.', 1], // crit. 11
    ['Tudo bem? Ponto de interrogação.', 'Tudo bem?', 1],
    ['Ponto final.', '.', 1], // crit. 12
    ['Nova linha.', '\n', 1],
    ['Tudo certo. Nova linha. Abraços.', 'Tudo certo.\nAbraços.', 1], // crit. 22
    ['Fim, ponto final. Nova linha, começo.', 'Fim.\nComeço.', 2], // crit. 23
  ]);
});

describe('applyVoiceCommands — real shape seen by Victor (13/dez/2026), rewritten with other words', () => {
  // He said "olá vírgula …" and Whisper wrote "Olá, vírgula": its own comma before the word, nothing after.
  run([
    ['Bom dia, vírgula pessoal do time.', 'Bom dia, pessoal do time.', 1],
    ['Bom dia, vírgula', 'Bom dia,', 1],
    ['Bom dia, vírgula.', 'Bom dia,', 1],
    ['Certo, vírgula vamos nessa, ponto final.', 'Certo, vamos nessa.', 2],
  ]);
});

describe('applyVoiceCommands — every command of §5.1 and its variants (D6)', () => {
  run([
    ['Está pronto, ponto de exclamação.', 'Está pronto!', 1],
    ['Está pronto exclamação', 'Está pronto!', 1],
    ['Será, interrogação', 'Será?', 1],
    ['Compra pão ponto e vírgula leite', 'Compra pão; leite', 1],
    ['Compra pão, ponto-e-vírgula, leite.', 'Compra pão; leite.', 1],
    ['Hora, 2 pontos, dez.', 'Hora: dez.', 1],
    ['Espera, reticências.', 'Espera...', 1],
    ['Espera... Reticências.', 'Espera...', 1],
    ['Espera… três pontinhos', 'Espera...', 1],
    ['Nota abre parêntese importante fecha parêntese.', 'Nota (importante)', 2],
    ['Nota, abrir parênteses, rascunho, fechar parênteses, enviada.', 'Nota (rascunho) enviada.', 2],
    ['Ele disse, abre as aspas, oi, fecha as aspas.', 'Ele disse "oi"', 2],
    ['Ele disse abrir aspas oi fechar aspas', 'Ele disse "oi"', 2],
    ['Ele travessão o chefe travessão chegou', 'Ele — o chefe — chegou', 2],
    ['Guarda, hífen, chuva.', 'Guarda-chuva.', 1],
    ['Primeira linha próxima linha segunda linha', 'Primeira linha\nSegunda linha', 1],
    ['Primeiro item, pula linha, segundo item.', 'Primeiro item\nSegundo item.', 1],
    ['Fim quebra de linha começo', 'Fim\nComeço', 1],
    ['Oi, próximo parágrafo, tchau.', 'Oi\n\nTchau.', 1],
  ]);
});

describe('applyVoiceCommands — case, accents and hyphens are ignored (FR-DICT-17)', () => {
  run([
    ['Ola virgula tudo bem', 'Ola, tudo bem', 1],
    ['NOVA LINHA', '\n', 1],
    ['Oi novo paragrafo tchau', 'Oi\n\nTchau', 1],
    ['Fim Ponto-Final', 'Fim.', 1],
    ['Sério, ponto de exclamacao', 'Sério!', 1],
    ['Nota abre parenteses x fecha parenteses', 'Nota (x)', 2],
    ['Teste hifen ok', 'Teste-ok', 1],
    ['Espera reticencias', 'Espera...', 1],
    ['Ele travessao chegou', 'Ele — chegou', 1],
  ]);
});

describe("applyVoiceCommands — Whisper's own punctuation next to a command (FR-DICT-18, 24, 25)", () => {
  run([
    ['Olá. Vírgula, Maria chegou.', 'Olá, Maria chegou.', 1], // D8: the capital Whisper put stays
    ['Olá. Vírgula. Tudo bem.', 'Olá, Tudo bem.', 1],
    ['Tudo bem. Ponto de interrogação. Nova linha. Abraços.', 'Tudo bem?\nAbraços.', 2],
    ['Fim. Ponto final.', 'Fim.', 1],
    ['Fim, ponto final, ponto final.', 'Fim.', 2], // no doubled mark
    ['Sério, ponto de exclamação, ponto de exclamação.', 'Sério!', 2],
    ['Abraços, ponto final, nova linha, até logo.', 'Abraços.\nAté logo.', 2],
    ['Fim. Abre aspas teste fecha aspas', 'Fim. "Teste"', 2],
    ['Tudo bem? Nova linha. Sim.', 'Tudo bem?\nSim.', 1],
    ['Pronto, vírgula, nova linha, depois.', 'Pronto,\nDepois.', 2],
  ]);
});

describe('applyVoiceCommands — start and end of the text (FR-DICT-23, 24, 26)', () => {
  run([
    ['Vírgula, mas depois.', ', mas depois.', 1],
    ['Nova linha, segundo parágrafo.', '\nSegundo parágrafo.', 1],
    ['Listar arquivos nova linha', 'Listar arquivos\n', 1],
    ['Listar arquivos, nova linha.', 'Listar arquivos\n', 1],
    ['Fecha aspas.', '"', 1],
    ['Novo parágrafo.', '\n\n', 1],
  ]);
});

describe('applyVoiceCommands — bare "ponto" only at the end or before a break (FR-DICT-22, D5)', () => {
  run([
    ['Tudo certo ponto', 'Tudo certo.', 1],
    ['Tudo certo, ponto.', 'Tudo certo.', 1],
    ['Fim ponto nova linha começo', 'Fim.\nComeço', 2],
    ['Fim, ponto. Nova linha. Começo.', 'Fim.\nComeço.', 2],
    ['Ponto.', '.', 1],
    ['Ponto de vista diferente.', 'Ponto de vista diferente.', 0],
    ['Esse ponto merece atenção.', 'Esse ponto merece atenção.', 0],
    ['Esse é o ponto.', 'Esse é o ponto.', 0],
    ['Chegamos num ponto.', 'Chegamos num ponto.', 0],
    ['Cansou a ponto de parar.', 'Cansou a ponto de parar.', 0],
  ]);
});

describe('applyVoiceCommands — literal use after an article or determiner stays a word (FR-DICT-21, D4)', () => {
  run([
    ['A vírgula está errada.', 'A vírgula está errada.', 0], // crit. 8
    ['O ponto de ônibus fica longe.', 'O ponto de ônibus fica longe.', 0],
    ['Os dois pontos principais são esses.', 'Os dois pontos principais são esses.', 0],
    ['Uma nova linha de produtos.', 'Uma nova linha de produtos.', 0],
    ['Essa interrogação ficou no ar.', 'Essa interrogação ficou no ar.', 0],
    ['A quebra de linha some.', 'A quebra de linha some.', 0],
    ['O hífen e o travessão.', 'O hífen e o travessão.', 0],
    ['Do ponto de vista dele.', 'Do ponto de vista dele.', 0],
    ['Tirei a vírgula, ponto final.', 'Tirei a vírgula.', 1],
    ['Falta o ponto e vírgula aqui.', 'Falta o ponto e vírgula aqui.', 0],
    ['Chegamos a ponto final.', 'Chegamos a ponto final.', 0],
    // Known limit of D4 (RISK-047): "um" as a number counts as an article, so the command after it stays a word.
    ['Item um nova linha item dois', 'Item um nova linha item dois', 0],
    // Same limit for a pronoun that closes the clause when Whisper puts no comma after it.
    ['Por isso vírgula vamos', 'Por isso vírgula vamos', 0],
    ['É meu ponto final', 'É meu ponto final', 0],
    ['Por isso, vírgula, vamos', 'Por isso, vamos', 1],
  ]);
});

describe('applyVoiceCommands — text without a command comes back untouched (FR-DICT-15, crit. 2)', () => {
  const untouched = [
    'Vamos subir o deploy amanhã, ok?',
    '',
    '  espaço nas pontas  ',
    'Pontual e vírgulas não são comandos.',
    'Ele apontou a linha nova no mapa.',
    'Linha, nova. Parágrafo, novo.',
    'Três... pontos, mas nada mais!',
    'Versão 2.5 — com guarda-chuva e e-mail.',
    'Pontos finais, linhas novas e parágrafos.',
  ];
  for (const text of untouched) {
    it(JSON.stringify(text), () => {
      const result = applyVoiceCommands(text);
      assert.equal(result.text, text);
      assert.equal(result.commands, 0);
    });
  }
});

describe('voiceCommandsFor — only with the option on and the language pt (FR-DICT-14, 31, 33; crit. 17, 19)', () => {
  it('on and pt → the step', () => {
    assert.equal(voiceCommandsFor({ voiceCommands: true, language: 'pt' }), applyVoiceCommands);
  });
  it('off, or another language → nothing', () => {
    assert.equal(voiceCommandsFor({ voiceCommands: false, language: 'pt' }), undefined);
    assert.equal(voiceCommandsFor({ voiceCommands: true, language: 'en' }), undefined);
  });
});

// TEST-030 — NFR performance (crit. 20): the target is < 5 ms on Victor's PC (measured by hand in T6); the test
// asserts < 25 ms so a slow CI machine does not fail a release.
describe('applyVoiceCommands — performance (NFR, crit. 20)', () => {
  it('6 000 characters with 50 commands: median of 50 runs under 25 ms', () => {
    const commands = ['vírgula', 'ponto final', 'nova linha', 'ponto de interrogação', 'dois pontos'];
    const filler = 'o sistema processa os dados recebidos e devolve o resultado para quem pediu sem demora alguma ';
    let text = '';
    for (let k = 0; k < 50; k++) text += `${filler}${commands[k % commands.length]} `;
    while (text.length < 6000) text = `${filler}${text}`;
    assert.equal(applyVoiceCommands(text).commands, 50);
    const times: number[] = [];
    for (let k = 0; k < 50; k++) {
      const start = performance.now();
      applyVoiceCommands(text);
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    const median = times[25] ?? Number.POSITIVE_INFINITY;
    assert.ok(median < 25, `median ${median.toFixed(2)} ms`);
  });
});
