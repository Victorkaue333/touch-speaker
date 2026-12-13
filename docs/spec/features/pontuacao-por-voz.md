# Pontuação e quebra de linha por voz — spec

> Criado: 13/dez/2026 · Autor: agente de IA (investigação e redação), para revisão do Victor · Status: proposta | **aprovada** (13/dez/2026 · Victor, "aceito pra todas" — D1–D10) | implementada
> No código em 13/dez/2026 (commit `817b24e`); roteiro V-PV-1…10 pendente (PEND-014)
> Origem: pedido de investigação e de spec recebido numa sessão do Claude Code em 13/dez/2026 ("voice
> punctuation/formatting commands in pt-BR"), transmitido pela orquestração; a frase original do Victor **não** foi
> registrada aqui. Não havia FR no PRD nem no SDD para esta feature (§3); desde a aprovação, FR-DICT-14…33.
> Fase: Fase 2 ("Qualidade"), adiantada dentro da M2, como o histórico (D1) · Requisitos: FR-DICT-14…33 (D2; na proposta, FR-PV-NN, na mesma ordem)
> Contrato: SDD (`docs/spec/spec-driven-development.md`) · Decisões relacionadas: ADR-03, ADR-04, ADR-05, ADR-07
> Milestone: M2 — [`M2-app-com-interface`](../../milestones/M2-app-com-interface.md) (D1)

Quem dita hoje não tem como pedir um sinal de pontuação: o app não trata nenhuma palavra de comando (§1.2), e o mais
provável é que "vírgula" ou "nova linha" cheguem ao app em foco como **palavras**, não como sinais (§1.4; confirmado
para "vírgula" por uma amostra real em 13/dez/2026). Esta feature deixa a pessoa ditar a pontuação e as quebras de linha em português —
"vírgula", "ponto final", "ponto de interrogação", "abre aspas", "nova linha", "novo parágrafo" e outras — e o texto
chega ao app em foco com o sinal no lugar da palavra, com o espaço e a maiúscula certos. A troca é feita por regras
fixas, no próprio computador, sem IA e sem rede, e pode ser desligada em Configurações › Ditado.

---

## 0. Constituição (gate — preencher ANTES de desenhar, reconferir DEPOIS)

| Decisão fixa | Esta feature respeita? | Nota |
| --- | --- | --- |
| ADR-01 — Electron + TypeScript estrito (CommonJS, `tsc`, sem bundler) | sim | Um módulo TypeScript puro no main, sem dependência |
| ADR-02 — hook global com `uiohook-napi`; só a tecla configurada e o `Esc` são identificados | sim | Não toca o hook. Os comandos são **falados**, não teclas |
| ADR-03 — inserção por clipboard + Ctrl+V via `SendInput`, clipboard restaurado, fallback elevado | sim | A inserção não muda: recebe um texto que pode ter `\n` (§13, RISK-048 e RISK-049) |
| ADR-04 — Groq Whisper `large-v3-turbo`, áudio inteiro ao soltar | sim | A chamada à Groq não muda: nada de `prompt` novo (§12) |
| ADR-05 — sem limpeza por IA na Fase 1; `Refiner` identidade como encaixe | sim | Regras fixas, sem IA e sem rede. O `Refiner` continua `IdentityRefiner`: o passo novo fica **antes** dele, fora da interface (§8, recomendação) |
| ADR-06 — sem backend; o app não é distribuído com chave | sim | Nada de rede nem de chave |
| ADR-07 — sala limpa em relação ao Typeless | sim | Nada do estudo do Typeless é usado; o vocabulário vem da língua portuguesa, não de outro produto |
| C1 Privacidade por padrão | sim | O texto passa só pela memória do main; o log ganha só uma **contagem** de comandos (FR-DICT-28), nunca palavras; testes com frases sintéticas |
| C2 Nunca roubar o foco | sim | Nada abre nem recebe foco; a pílula não muda |
| C3 Nunca digitar lixo | sim, com risco declarado | Falso positivo (palavra dita no sentido literal virando sinal) e `\n` num terminal são os dois riscos; mitigação no §5.2 e §13, decisão em D4 e D7 |
| C4 Falha visível | sim | Falha interna do passo insere o texto como o Whisper devolveu (o comportamento de hoje) e registra o nome do erro (FR-DICT-27); nunca descarta o ditado |
| C5 Provedores trocáveis | sim | Não é provedor: é lógica pura, testável, que não depende da Groq nem do `Refiner` |
| C6 Sem segredo em app distribuído | sim | Sem segredo |
| C7 Sala limpa | sim | Ver ADR-07 |
| C8 Escopo da fase | sim (D1) | O PRD lista "comandos por voz" fora da Fase 1 (`docs/PRD.md:216-217`) e a área `ASK` ("Ask Anything", sobre texto selecionado, com IA) na Fase 3 (`docs/PRD.md:92`). Esta feature não é o FR-ASK-01 (não há texto selecionado nem IA). **D1 (aval do Victor, 13/dez/2026):** entra como Fase 2 adiantada dentro da M2, como o histórico; o "comandos por voz" do PRD continua sendo o FR-ASK-01 |
| Windows primeiro — superada pela ADR-11 (Windows 10/11 x64 e macOS 13+ em Apple Silicon) | sim | Lógica pura no main: o mesmo comportamento nas duas plataformas; a quebra de linha colada é conferida nas duas (V-PV-7, RISK-049) |
| Produto em pt-BR; todo texto de interface em `frontend/src/main/strings.ts` | sim | Rótulo e ajuda do interruptor em `strings.ts` (`fieldLabels`); o vocabulário dos comandos é dado do módulo, não texto de interface |
| `SessionController` é o único dono do estado da sessão | sim | O passo é uma função pura chamada pelo `SessionController` (§8); não guarda estado |
| Código em `frontend/` é a fonte de fato; a feature rastreia ao PRD, ao SDD ou ao código | **parcial** | Rastreia ao código (§1) e ao problema do SDD §1.2 ("não pontua bem"), não a um FR — §3 |
| Nenhum segredo em doc, código novo ou diff | sim | — |
| Sem dependência, provedor ou serviço novo sem ADR | sim | Nenhuma dependência: expressões regulares e `String.prototype.normalize` do próprio JavaScript |

**Violação exige justificativa:**

| O que fura | Por que é necessário | Alternativa rejeitada e por quê | Aval |
| --- | --- | --- | --- |
| C8 — feature sem fase no roadmap | A dor existe hoje em todo ditado em que a pessoa quer quebrar linha ou marcar uma pergunta | Esperar o FR-CLEAN-01 (LLM, Fase 2) pontuar: a IA não garante obedecer a um "vírgula" dito, custa rede e latência, e a ADR-05 a deixa fora agora | Victor, 13/dez/2026 (D1) |

### 0.1 Diagramas obrigatórios

Os quatro estão presentes: wireframe da sub-página Ditado (§7.1 — a pílula não muda), sequência (§8.1), ER (§9.1) e
fluxograma (§11.1).

---

## 1. O problema, na tela

A pessoa dita "olá vírgula tudo bem ponto de interrogação nova linha abraços" esperando

```text
Olá, tudo bem?
Abraços.
```

(o ponto final de "Abraços." seria o do próprio Whisper) e, pelo que o código faz hoje (§1.2), deve receber algo como
`Olá, vírgula, tudo bem, ponto de interrogação. Nova linha, abraços.` — as palavras dos comandos misturadas à
pontuação que o Whisper decidiu pôr (forma exata: HIPÓTESE, §1.4). Para quebrar uma linha ela precisa
soltar a tecla, apertar Enter no teclado e ditar de novo; para corrigir uma pergunta, editar à mão. O SDD já registra
a dor no ditado do Windows: "não pontua bem e deixa o texto com cara de transcrição" (`docs/spec/spec-driven-development.md:112`;
`PROJECT_CONTEXT.md:16`).

### 1.1 O que o app manda para a Groq — FATO

O `GroqTranscriber` envia só `file`, `model`, `language` (vindo de `config.language`, `pt` por padrão),
`temperature=0` e `response_format=verbose_json` (`frontend/src/main/transcribe/groq.ts:55-60`;
`frontend/src/main/session.ts:201-203`; `frontend/src/main/config.ts:51`). **Não envia `prompt`** — o `docs/API.md:182`
e o `docs/INTEGRATION.md:77` registram o `prompt` como "não enviado", planejado para o dicionário (FR-VOCAB-01, Fase 2).

### 1.2 O que o app faz com o texto que volta — FATO

- O texto volta com a pontuação e a caixa que o Whisper escolheu, só com `trim()` nas pontas
  (`frontend/src/main/transcribe/groq.ts:82`).
- O filtro de alucinações não altera o texto: `normalizeForMatch` (tira caixa, acento e pontuação) é usado **só para
  comparar** com a lista de alucinações conhecidas; o texto inserido é o original (`frontend/src/main/transcribe/filters.ts:25-33`,
  `:41-54`; `groq.ts:81`).
- O `Refiner` em uso é o `IdentityRefiner`, que devolve o texto como veio (`frontend/src/main/refine.ts:3-11`,
  ligado em `frontend/src/main/index.ts:280`).
- A sessão chama o `Refiner`, descarta em silêncio um resultado vazio (`finishEmpty`), insere, registra
  `dictation_done` com `chars` (só o tamanho) e passa o texto ao histórico (`frontend/src/main/session.ts:216-237`).
- A inserção escreve o texto no clipboard e manda Ctrl+V (⌘V no Mac); no app elevado, só escreve no clipboard
  (`frontend/src/main/insert/inserter.ts:60-80`). Um `\n` dentro do texto vai junto com o resto.

Conclusão: **nenhuma** palavra de comando é tratada hoje; toda pontuação do texto é a do Whisper.

### 1.3 O que o Whisper faz com pontuação — fontes públicas

- A Groq documenta o `prompt` como "Prompt to guide the model's style or specify how to spell unfamiliar words.
  (limited to 224 tokens)", que "only guide style and context, not specific actions", e recomenda escrevê-lo na
  língua do áudio; `temperature` padrão 0 ([Groq — Speech to Text](https://console.groq.com/docs/speech-to-text)).
- A OpenAI diz que o Whisper "doesn't follow instructions like a general-purpose text model and accepts prompts of up
  to 224 tokens" ([OpenAI — Speech to text](https://developers.openai.com/api/docs/guides/speech-to-text)).
- O guia de *prompting* do Whisper mostra que o modelo **copia o estilo** do `prompt` (no exemplo, um `prompt` em
  minúsculas gerou uma transcrição em minúsculas), não obedece a instruções, e só considera os últimos 224 tokens
  ([OpenAI Cookbook — Whisper prompting guide](https://developers.openai.com/cookbook/examples/whisper_prompting_guide)).

Das fontes sai só isto: o `prompt` influencia o estilo por imitação e **não** há como mandar o Whisper trocar
"vírgula" por ",". Nenhuma das três páginas diz quanto o Whisper pontua sozinho.

**Inferido, não documentado:** o Whisper devolve texto já pontuado e com maiúsculas que ele infere da fala. O apoio
está no próprio repositório — o filtro tira pontuação antes de comparar justamente porque o texto vem pontuado
(`frontend/src/main/transcribe/filters.ts:25-33`), e o TEST-002 usa a saída `Obrigado.` com ponto
(`docs/spec/spec-driven-development.md:1291`). O spike da T1 registra também esta linha de base (frases sem comando: que pontuação o Whisper põe).

### 1.4 Como o Whisper devolve uma palavra de comando — HIPÓTESE, com uma amostra real (T1 parcial)

Nenhuma fonte lida descreve o que o Whisper faz quando a pessoa **fala** "vírgula" ou "ponto final", e esta spec não
chamou a API. O esperado — a confirmar no spike da T1, com áudio real e frases sintéticas — é que a palavra venha
**escrita por extenso**, cercada pela pontuação que o Whisper põe nas pausas. Formas que o pós-processador tem de
aguentar (todas hipotéticas):

| Fala | Saída plausível do Whisper | O que torna difícil |
| --- | --- | --- |
| "olá vírgula tudo bem" | `Olá, vírgula, tudo bem.` · `Olá vírgula tudo bem.` · `Olá. Vírgula, tudo bem.` | vírgula/ponto do Whisper colados ao comando; o ponto final automático; "Vírgula" com maiúscula depois do ponto dele |
| "tudo bem ponto de interrogação" | `Tudo bem, ponto de interrogação.` · `Tudo bem? Ponto de interrogação.` | o Whisper já pôs `?` — risco de `??` |
| "fim ponto final" | `Fim. Ponto final.` · `Fim, ponto final.` | o ponto do Whisper e o do comando — risco de `..` |
| "itens dois pontos maçã" | `Itens, dois pontos, maçã.` · `Itens: 2 pontos, maçã.` | número escrito com algarismo ("2 pontos") |
| "nova linha" / "novo parágrafo" | `Nova linha.` · `nova linha,` · `Novo parágrafo.` | sem sinal visível; a maiúscula da linha seguinte |
| "abre aspas teste fecha aspas" | `Abre aspas, teste, fecha aspas.` · `abre aspas teste fecha aspas` | par de comandos; flexões ("abre as aspas", "fechar aspas") |
| "reticências" | `Reticências.` · `...` (o Whisper pode já escrever `...`) | duplicação `......` |
| variações de acento e caixa | `virgula` (sem acento), `VÍRGULA`, `Ponto-e-vírgula` | comparação tem de ignorar caixa, acento e hífen |

**Evidência real (T1, 13/dez/2026, Victor):** ditando "olá vírgula …", o Whisper devolveu `Olá, vírgula` — a palavra
do comando **escrita por extenso**, com uma vírgula **dele** antes e nada depois. Confirma a forma da primeira linha
da tabela acima (variante `Olá, vírgula tudo bem.`) e que a palavra chega ao app como palavra. A amostra virou caso da
tabela de testes, reescrita com outras palavras (`Bom dia, vírgula pessoal do time.` → `Bom dia, pessoal do time.`,
TEST-029). É **uma** amostra: as outras formas da tabela continuam hipótese, conferidas no roteiro V-PV (PEND-014), e
o RISK-050 (antes RISK-novo-4) segue aberto até lá.

E a ambiguidade de verdade: palavras de comando também são palavras comuns — "o **ponto** de ônibus", "a **vírgula**
está errada", "os **dois pontos** principais", "chegamos a um **ponto** final", "**ponto** de vista", "a **ponto** de".

### 1.5 Quebra de linha colada — o que se sabe

O texto vai pelo clipboard (`inserter.ts:68`, `:80`). Colar um texto com `\n` num editor (Bloco de Notas, Word, VS
Code) e na maioria das caixas de mensagem (WhatsApp, Slack, Discord) costuma inserir a quebra **sem enviar** a
mensagem — HIPÓTESE, a conferir no V-PV-6. Dois pontos que não se sabem:

- **Terminal** (Prompt de Comando, PowerShell, uma CLI no Windows Terminal — itens do checklist do PRD,
  `docs/PRD.md:205-212`): colar `\n` pode **executar** a linha ou enviar o prompt. É risco de C3 (RISK-048, D7).
- **`\n` × `\r\n` no Windows:** se o clipboard do Electron converte o fim de linha e como cada app o lê não foi
  conferido; app que espera `\r\n` pode mostrar a quebra errada (RISK-049, V-PV-7).

> Até esta spec, nenhuma pendência ou risco do SDD (Apêndice B, §26) cobria isto; agora são o RISK-048 e o RISK-049 (§13). O RISK-012 (Whisper erra termos
> técnicos) é vizinho mas separado: esta feature não muda o que o Whisper reconhece.

---

## 2. Objetivo e não-objetivos

**Objetivo:** com a opção ligada e o idioma `pt`, todo comando de pontuação ou de quebra do vocabulário (§5.1) dito
num ditado chega ao app em foco como o sinal correspondente, sem a palavra, com espaço e maiúscula corretos — e um
ditado sem comando chega **idêntico** ao de hoje.

**Não-objetivos:**

- Limpeza por IA (hesitações, repetições, autocorreção falada) — é o FR-CLEAN-01, Fase 2, atrás do `Refiner` (ADR-05).
- Remover palavras de preenchimento ("é…", "tipo", "né") — mesma razão; regra fixa erraria demais.
- Repontuar o texto: a pontuação que o Whisper pôs fora dos comandos fica como está.
- Outros idiomas além do português — o vocabulário é pt-BR; com `language` diferente de `pt` o passo não roda (FR-DICT-31).
- Dicionário pessoal e `prompt` do Whisper — FR-VOCAB-01, Fase 2.
- Formatação rica (negrito, listas, títulos, emojis, "apaga isso", "desfaz") — a inserção é texto puro (ADR-03);
  comandos de edição são do FR-ASK-01, Fase 3.
- Lista de comandos editável pela pessoa — fica para depois, se o uso pedir.
- Mudar a pílula, a tecla ou a chamada à Groq.

### 2.1 Produto — a quem serve e como se mede

| | |
| --- | --- |
| **Para quem** | Dev multitarefa (Victor — persona da Fase 1, `docs/PRD.md`): mensagens, prompts para IA e commits, em que pergunta, lista e quebra de linha importam |
| **Dor** | "Eu falo 'nova linha' e ele escreve 'nova linha'; tenho que soltar a tecla e apertar Enter." · "Quando é pergunta, o Whisper às vezes põe ponto." |
| **Elo do fluxo que fortalece** | **Transcrição → inserção**: o texto que sai já com a forma pedida |
| **Hipótese** | Acreditamos que trocar os comandos falados pelo sinal faz o Victor ditar mensagens de várias linhas de uma vez, sem voltar ao teclado, e saberemos quando os ditados com comando aparecerem no log com frequência e sem queixa de falso positivo. Mexe na H1 (uso diário "sem pós-edição pesada", `PROJECT_CONTEXT.md:58`) |
| **Como se mede** | Campo novo `commands` (inteiro) no `dictation_done` (FR-DICT-28): fração de ditados com `commands > 0` e média por ditado — só a contagem, nunca o texto (C1). Falso positivo **não dá para medir** pelo log (exigiria o texto); vem da percepção do Victor no uso real |
| **Custo de não fazer** | Quebra de linha e pontuação continuam exigindo teclado no meio do ditado; texto de várias linhas sai em vários ditados |
| **Alcance × esforço** | Toca todo ditado com a opção ligada (o passo roda sempre; só muda o texto quando há comando). Esforço estimado em 2 a 3 dias: meio dia de spike (T1), 1 dia do módulo e da tabela de testes (T2), meio dia de ligação e tela (T3, T4), meio dia de roteiro e docs |

> O gesto, a tecla e a pílula não mudam. O `README.md` ganha uma linha sobre os comandos (§16).

---

## 3. Rastreabilidade

| Origem | Referência |
| --- | --- |
| PRD | **Nenhum FR até 13/dez/2026** (agora FR-DICT-14…33, linha nova no PRD). "Comandos por voz" aparece no "Fora de escopo" da Fase 1 (`docs/PRD.md:216-217`), e o único requisito de comando por voz é o FR-ASK-01 ("Ask Anything", Fase 3, sobre texto selecionado) — outra coisa. FR-CLEAN-01 (Fase 2) é limpeza por IA; FR-VOCAB-01 (Fase 2) é o `prompt` com dicionário |
| SDD | §1.2, a dor "não pontua bem" (`spec-driven-development.md:112`); C3 (§1.5); BR-006 (filtro de alucinações, que roda antes e não muda); ADR-05 (§27); FR-UI-26 e FR-UI-64 (os "sete campos" de Ditado — revistos aqui, §5.3) |
| Código atual | `transcribe/groq.ts:55-60`, `:81-82`; `transcribe/filters.ts:25-33`; `refine.ts:3-11`; `session.ts:201-237`; `index.ts:280`; `config.ts:12-60`, `:82-144`; `settings.ts:17-27`, `:30-38`, `:50-68`, `:87-100`; `shared/ipc.ts:142-163`; `main-window-ipc.ts:51-61`; `strings.ts:118-126`; `insert/inserter.ts:60-80` (todos sob `frontend/src/main/` ou `frontend/src/shared/`) |
| Estudo de referência (não normativo) | não usado (ADR-07) |
| Milestone anterior | `docs/milestones/M2-app-com-interface.md` (a M2 em execução; pela D1, esta spec entra nela) |

Como a feature **não** consta no PRD nem no SDD, o mesmo PR que a implementar traz: a linha no PRD (FR novo, fase
decidida em D1), a nota no SDD (§4, §6, §9, §20, §23, §26, Apêndices B e C) e o `CHANGELOG` com o porquê (§16).

---

## 4. Atores e permissões

| Ator | O que pode | Como o código confere |
| --- | --- | --- |
| usuário | fala os comandos durante o ditado; liga e desliga a opção em Configurações › Ditado | nada novo no hook (`keyboard.ts`): os comandos são áudio |
| processo main | aplica o pós-processador ao texto em memória, entre a transcrição e o `Refiner`; lê `voiceCommands` e `language` do `config.json` na abertura | dono único do estado (`SessionController`); o passo é função pura sem `electron` |
| janela principal (renderer) | manda o oitavo campo no `settings:save` | `asSettingsInput` passa a exigir as oito chaves exatas, `voiceCommands` booleano (`main-window-ipc.ts:51-61`) |
| pílula (renderer) | nada muda | — |
| Groq | nada muda: recebe o áudio, devolve o texto | `groq.ts` intocado |
| app em foco | recebe o texto com sinais e, talvez, `\n` | inserção de hoje (ADR-03) |

---

## 5. Requisitos funcionais

Área `DICT` (D2, aval do Victor em 13/dez/2026): FR-DICT-14…33, os números livres depois do FR-DICT-13 do SDD. Na
proposta os IDs eram `FR-PV-NN`, na mesma ordem: FR-PV-NN = FR-DICT-(NN + 13).

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-DICT-14 | QUANDO a transcrição volta com texto, `voiceCommands` está ligado e `language` é `pt` O SISTEMA DEVE passar o texto pelo pós-processador de comandos antes do `Refiner` | pedido (cabeçalho); `session.ts:216` | P1 |
| FR-DICT-15 | QUANDO o texto não contém nenhum comando reconhecido O SISTEMA DEVE devolvê-lo idêntico, caractere a caractere (sem mexer em espaço, caixa ou pontuação do Whisper) | C3; não-objetivo "não repontuar" | P1 |
| FR-DICT-16 | QUANDO o texto contém uma frase do vocabulário (§5.1) que não é barrada pela FR-DICT-21 O SISTEMA DEVE trocar a frase pelo sinal correspondente | pedido | P1 |
| FR-DICT-17 | QUANDO compara o texto com o vocabulário O SISTEMA DEVE ignorar caixa, acento e hífen, exigir palavra inteira e testar primeiro a frase mais longa ("ponto e vírgula" antes de "ponto"; "ponto de interrogação" antes de "ponto") | §1.4 | P1 |
| FR-DICT-18 | QUANDO troca um comando O SISTEMA DEVE remover a pontuação **do Whisper** colada à frase do comando, imediatamente antes e depois (`,` `.` `;` `:` `!` `?` `…`), com duas exceções: (a) um sinal posto por um comando anterior nunca é removido (comandos seguidos, "ponto final, nova linha"); (b) antes de uma quebra de linha ou de parágrafo e antes de um sinal de abertura, o fim de frase do Whisper (`.` `?` `!` `…`) é mantido e só `,` `;` `:` caem ("Tudo certo. Nova linha. Abraços." → "Tudo certo." + quebra + "Abraços.") | §1.4 | P1 |
| FR-DICT-19 | QUANDO põe um sinal O SISTEMA DEVE aplicar o espaçamento do §5.1: sinal de fechamento colado à palavra anterior e seguido de um espaço se há texto depois; sinal de abertura precedido de espaço e colado à palavra seguinte; travessão com um espaço de cada lado; hífen sem espaço; quebra de linha e de parágrafo sem espaço antes nem depois | pedido | P1 |
| FR-DICT-20 | QUANDO um sinal de fim de frase (`.` `?` `!`) ou uma quebra de linha ou de parágrafo é seguido de uma palavra O SISTEMA DEVE pôr maiúscula na primeira letra dessa palavra | pedido | P1 |
| FR-DICT-21 | QUANDO a frase do comando vem logo depois de um artigo ou determinante da lista do §5.2 ("o", "a", "um", "essa", "do", "na"…) O SISTEMA DEVE mantê-la como palavra, sem troca | §1.4 (ambiguidade); D4 (aval do Victor, 13/dez/2026) | P1 |
| FR-DICT-22 | QUANDO aparece "ponto" sozinho (sem "final", "de interrogação", "de exclamação", "e vírgula") O SISTEMA DEVE trocá-lo por `.` só quando ele está no **fim** do texto ou logo antes de uma quebra de linha ou de parágrafo ("nova linha", "novo parágrafo" e variantes), com no máximo pontuação do Whisper entre os dois, e nunca depois de artigo ou determinante (FR-DICT-21); no meio do texto, só "ponto final" vira `.` | §1.4; D5 (aval do Victor, 13/dez/2026) | P2 |
| FR-DICT-23 | QUANDO o texto **começa** por um comando O SISTEMA DEVE pôr o sinal no início, sem espaço antes (a pessoa pode estar continuando um texto que já está no app) | pedido | P2 |
| FR-DICT-24 | QUANDO o texto **termina** num comando O SISTEMA DEVE terminar no sinal, sem espaço depois e sem o ponto automático que o Whisper pôs depois do comando | pedido; §1.4 | P1 |
| FR-DICT-25 | QUANDO a troca deixa dois sinais iguais seguidos (`,,` `..` `??` `!!`) ou um sinal de pontuação do Whisper colado ao sinal do comando O SISTEMA DEVE manter um só — o do comando | §1.4 | P1 |
| FR-DICT-26 | QUANDO o ditado é só um comando ("ponto final", "nova linha") O SISTEMA DEVE inserir só o sinal; SE o resultado ficar vazio ENTÃO a sessão termina em silêncio, como hoje (`finishEmpty`, `session.ts:217-219`) | §8; C3 | P2 |
| FR-DICT-27 | SE o pós-processador lançar uma exceção ENTÃO O SISTEMA DEVE seguir com o texto como o Whisper devolveu e registrar `voice_commands_failed` com o nome do erro, sem o texto | C3, C4 | P1 |
| FR-DICT-28 | QUANDO um ditado termina com texto O SISTEMA DEVE gravar no `dictation_done` o campo `commands` com o número de comandos trocados (0 quando a opção está desligada ou não houve comando) | §2.1 | P2 |
| FR-DICT-29 | QUANDO o `config.json` é lido O SISTEMA DEVE aceitar o campo `voiceCommands` booleano, com default `false` (D3); SE o valor não for booleano ENTÃO cai no default com `config_invalid_field` (BR-012) | §9 | P1 |
| FR-DICT-30 | QUANDO a sub-página Ditado de Configurações é mostrada O SISTEMA DEVE exibir o interruptor "Comandos de pontuação", com uma linha de ajuda, salvo ao mudar pelo `settings:save` (FR-UI-64), com a faixa de reinício (FR-UI-31): vale depois de reiniciar (D9) | FR-UI-63, FR-UI-64 | P1 |
| FR-DICT-31 | ENQUANTO `language` for diferente de `pt` O SISTEMA DEVE pular o pós-processador, com a opção ligada ou não | não-objetivo "só pt-BR" | P1 |
| FR-DICT-32 | QUANDO o ditado é inserido O SISTEMA DEVE gravar no histórico o texto **já processado** — o mesmo que foi colado | FR-HIST-01; `session.ts:237` | P1 |
| FR-DICT-33 | ENQUANTO `voiceCommands` estiver desligado O SISTEMA DEVE se comportar como hoje: o texto do Whisper vai ao `Refiner` sem passar pelo pós-processador | C3 | P1 |

### 5.1 Vocabulário proposto e espaçamento

Lista aprovada pelo Victor em 13/dez/2026 (D6), com aspas retas `"` e reticências `...` (três pontos), que funcionam
em terminal, código e chat. As variantes entram porque o Whisper e a fala natural as produzem (§1.4); a comparação ignora caixa,
acento e hífen (FR-DICT-17).

| Comando (e variantes) | Sinal | Tipo de espaço |
| --- | --- | --- |
| vírgula | `,` | fechamento |
| ponto final · ponto (D5) | `.` | fechamento, fim de frase |
| ponto de interrogação · interrogação | `?` | fechamento, fim de frase |
| ponto de exclamação · exclamação | `!` | fechamento, fim de frase |
| dois pontos · 2 pontos | `:` | fechamento |
| ponto e vírgula · ponto-e-vírgula | `;` | fechamento |
| reticências · três pontinhos | `...` (D6) | fechamento |
| abre parênteses · abre parêntese · abrir parênteses | `(` | abertura |
| fecha parênteses · fecha parêntese · fechar parênteses | `)` | fechamento |
| abre aspas · abrir aspas · abre as aspas | `"` (D6) | abertura |
| fecha aspas · fechar aspas · fecha as aspas | `"` (D6) | fechamento |
| travessão | `—` | espaço dos dois lados |
| hífen | `-` | sem espaço dos dois lados |
| nova linha · próxima linha · quebra de linha · pula linha | `\n` | quebra, sem espaço; maiúscula depois |
| novo parágrafo · próximo parágrafo | `\n\n` | quebra, sem espaço; maiúscula depois |

### 5.2 Ambiguidade — uso literal das palavras

Estratégias consideradas:

| Estratégia | Acerta | Erra |
| --- | --- | --- |
| A. Trocar sempre | todo comando | "o ponto de ônibus" → "o. De ônibus" |
| B. **Guarda de determinante** — não troca se a palavra anterior é artigo, demonstrativo, possessivo ou contração (`o a os as um uma uns umas este esta esse essa aquele aquela isto isso do da dos das no na nos nas ao à aos às pelo pela num numa meu minha seu sua cada outro outra qualquer`) | "a vírgula está errada", "o ponto de ônibus", "os dois pontos principais", "uma nova linha de produtos" | "chegamos a ponto final" (raro); um comando dito logo depois de "a" ou "o" ("compre a vírgula…" não é natural) |
| C. Só quando o Whisper isolou a frase com pontuação ou no fim do texto | os casos em que a pessoa pausa | depende do que o Whisper faz de fato (§1.4) — se ele não pontua a pausa, o comando não é trocado |
| D. Palavra de escape ("literal vírgula") | dá controle total | a pessoa precisa lembrar; mais uma regra |
| E. Só frases compostas ("ponto final", nunca "ponto") | reduz o maior falso positivo | a pessoa precisa dizer a forma longa |

**Decisão (D4, aval do Victor em 13/dez/2026):** B + E — guarda de determinante para todo comando, "ponto" sozinho
tratado pela D5, sem palavra de escape; falso positivo restante é aceito, corrigido à mão e evitável desligando a
opção. A guarda vale para a frase inteira ("o ponto e vírgula" fica palavra, sem virar "o ponto e,"). **Extensão da
implementação, confirmada pelo Victor (aval de 13/dez/2026):** a lista do código vai além da lista acima com palavras da mesma família —
plurais (`estes`, `essas`, `aqueles`, `meus`, `pelos`, `nuns`…), `aquilo`, `teu`/`tua`, `nosso`/`nossa` e as contrações
de demonstrativo (`deste`, `desse`, `neste`, `nessa`…).
Limite conhecido, visto nos testes: "um"/"uma" usados como **número** também contam como artigo ("item um nova linha"
não quebra a linha), e o mesmo vale para pronome que fecha a oração sem vírgula do Whisper ("por isso vírgula vamos",
"é meu ponto final") — RISK-047.

### 5.3 Requisitos existentes revistos

| FR | Muda para |
| --- | --- |
| FR-UI-26 (janela-principal) | Ditado edita **oito** campos do `config.json` — os sete de hoje e `voiceCommands` |
| FR-UI-63, FR-UI-64 (aparencia-personalizavel) | a sub-página Ditado mostra o interruptor; o `settings:save` leva as oito chaves |

### 5.4 Casos de borda

- **Toque acidental, sem chave, sem rede, limite da Groq, microfone ocupado, `.env` ausente, 5 min, `Esc`:** fora de
  escopo — acontecem antes do passo novo e não mudam.
- **Sem fala / alucinação:** o filtro (BR-006) roda antes; o passo nunca vê esse texto.
- **Colagem bloqueada (app elevado, BR-009):** o texto processado vai ao clipboard, como hoje.
- **Foco muda durante a transcrição (RISK-006):** igual a hoje.
- **Ditado só de comando:** FR-DICT-26.
- **Comando no início:** FR-DICT-23 — a pessoa sabe o que está antes do cursor; o app não sabe (FR-CTX-01, Fase 3).
- **Aspas ou parênteses sem par:** inseridos como ditos; o passo não fecha nada sozinho.
- **Terminal em foco com "nova linha":** RISK-048, D7.
- **Idioma diferente de `pt`:** FR-DICT-31.
- **Histórico e Início com `\n`:** a entrada do Histórico é mostrada com `white-space: pre-wrap`, então as quebras
  aparecem; no Início, o card "Ditados recentes" corta em duas linhas (`line-clamp: 2`), e cada quebra gasta uma
  delas (`frontend/src/renderer/main-window/main-window.css:1190-1202`, lido em 13/dez/2026 — arquivo em edição por
  outro trabalho, reconferir na T6). "Copiar" leva o texto com as quebras. Nada a mudar; conferido no V-PV-10.
- **Texto do Whisper que já traz `...` ou `?` no lugar:** FR-DICT-25 evita a duplicação.
- **Nomes próprios com maiúscula depois de uma vírgula que substituiu um ponto do Whisper** ("Olá. Vírgula, Maria"):
  **não** rebaixar (D8, aval do Victor em 13/dez/2026) — preserva nomes próprios; "Olá, Tudo bem" fica com a
  maiúscula que o Whisper pôs e se corrige à mão.

---

## 6. Requisitos não-funcionais

| Categoria | Requisito (com limiar) | Como se verifica |
| --- | --- | --- |
| Performance / latência | o pós-processador leva **< 5 ms** para o texto de um ditado de 5 min (referência: 6 000 caracteres, ~1 000 palavras, com 50 comandos), no PC do Victor; o NFR-01 (p50 ≤ 1,5 s) não muda | a meta de 5 ms é **medida** no PC do Victor (T6: a mesma rotina do TEST-030 rodada à mão, número anotado nesta spec — em 13/dez/2026, na máquina onde o agente rodou, mediana de ~0,4 ms; falta o Victor confirmar que é o PC dele); o TEST-030, que roda também no CI do release (Windows e macOS), afirma mediana de 50 execuções **< 25 ms** — cinco vezes a meta, para não reprovar um release por máquina lenta; `total_ms` no V-PV-1 comparado com o de hoje |
| Consumo em repouso | inalterado (NFR-03): o passo não guarda estado nem carrega nada em repouso | review |
| Privacidade (C1) | o texto só existe em memória durante o ditado, como hoje; o log ganha só `commands` (inteiro) e `voice_commands_failed` (nome do erro) — **nunca** palavras, sinais ou trechos; testes só com frases sintéticas, sem nenhum ditado real | review do `logger` e de um `main.log` depois do roteiro (V-PV-9) |
| Segurança Electron | nenhum canal novo; o `settings:save` continua validado com chaves exatas e tipos (NFR-05) | teste do validador (TEST-009, ampliado) |
| Foco (C2) | N/A — nada abre, nada recebe foco | — |
| Acessibilidade | o interruptor novo é o controle de hoje (rótulo associado, operável por teclado, lido pelo Narrador — FR-UI-57) | V-PV-8 |
| Observabilidade | `dictation_done.commands` e `voice_commands_failed` (§10) | review |
| Degradação | exceção no passo → texto original inserido (FR-DICT-27); o app não fecha | TEST-031 (passo que lança, com fake) |
| i18n | N/A — vocabulário pt-BR por definição; textos de interface em `strings.ts` | — |
| Fuso horário | N/A | — |

---

## 7. Telas e estados

**Onde monta:** janela principal, Configurações › Ditado (`frontend/src/renderer/main-window/`, sub-página da spec
`aparencia-personalizavel`, FR-UI-63). Rótulo e ajuda em `frontend/src/main/strings.ts` (`fieldLabels` e uma linha
nova), entregues por `app:get-strings`.
**Onde NÃO aparece:** a pílula (nenhum estado novo, nenhum texto novo), a bandeja, o Início.

| Estado da sub-página Ditado | O que aparece |
| --- | --- |
| normal | o interruptor "Comandos de pontuação" com a linha de ajuda, ligado ou desligado conforme o disco |
| salvando / salvo | como os outros campos de Ditado (FR-UI-64) |
| falha ao salvar | o interruptor volta ao valor salvo e a mensagem de falha de hoje aparece (FR-UI-30) |
| reinício pendente | a faixa "Reiniciar agora" (FR-UI-31) — D9: vale depois de reiniciar |

| Estado da pílula | O que aparece |
| --- | --- |
| `hidden`, `listening`, `transcribing`, `notice`, `error` | **inalterados** — o passo não tem estado na pílula; sua falha é silenciosa por desenho porque o ditado continua (FR-DICT-27) |

**Interação:** mouse e teclado no interruptor, como os de hoje. Durante o ditado, só a fala.

### 7.1 Wireframe — diagrama 1 de 4

Configurações › Ditado, com a linha nova no fim do card de ditado (posição exata decidida no redesenho do
`docs/DESIGN.md` §3.4 / §6.5, sem mudar a hierarquia):

```text
┌─ Configurações ─────────────────────────────────────────────────────────────────┐
│ ┌──────────┐   DITADO                                                           │
│ │ Geral    │   ┌───────────────────────────────────────────────────────────┐    │
│ │▌Ditado   │   │ Tecla de ditado                    Ctrl direito        >  │    │
│ │ Histórico│   │───────────────────────────────────────────────────────────│    │
│ │ Aparência│   │ Tempo para segurar (ms)                       500         │    │
│ └──────────┘   │ ...  (os outros campos de hoje)                           │    │
│                │───────────────────────────────────────────────────────────│    │
│                │ Comandos de pontuação                          [ ●━━ ]    │ ← novo
│                │ Diga "vírgula", "ponto final", "nova linha"… e o sinal    │    │
│                │ entra no lugar da palavra.                                │    │
│                └───────────────────────────────────────────────────────────┘    │
│                ┌ ⚠ As mudanças valem depois de reiniciar o app  [Reiniciar agora] ┐│
│                └──────────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────────────────────┘

falha ao salvar: o interruptor volta ao valor salvo + a mensagem de falha de hoje (FR-UI-30)
```

O texto final da ajuda está em `strings.ts` (`voiceCommandsHint`): `Diga "vírgula", "ponto final", "nova linha"… e o sinal entra no lugar da palavra. Só em português.` — o vocabulário é o da D6. Mesmo layout nas duas
plataformas e nos dois temas.

---

## 8. Arquitetura — onde isso encaixa

**Lados envolvidos:** processo main (módulo novo `frontend/src/main/voice-commands.ts`, `session.ts`, `index.ts`,
`config.ts`, `settings.ts`, `main-window-ipc.ts`, `strings.ts`), tipos compartilhados (`shared/ipc.ts`:
`EditableSettings`, `EDITABLE_SETTINGS_KEYS`) e o renderer da janela principal (o interruptor; `global.d.ts`). Nenhum
canal IPC novo; nada no preload nem na pílula.

**Componente novo ou existente?** Um módulo novo de lógica pura, `applyVoiceCommands(text) → { text, commands }`,
sem importar `electron` (como `transcribe/filters.ts` e `config.ts`), testável com `node:test`.

**Onde o passo entra — duas opções avaliadas:**

| | Opção A — implementação do `Refiner` (decorador `VoiceCommandRefiner(next)`) | Opção B — passo puro próprio, antes do `Refiner` (**recomendada**) |
| --- | --- | --- |
| Mudança na sessão | nenhuma: `index.ts:280` escolhe o `Refiner` | uma linha em `onRecorderResult`, entre a transcrição e o `refine` (`session.ts:216`), por uma dependência opcional em `SessionDeps` |
| ADR-05 | o encaixe "da limpeza por IA" deixa de ser identidade com a opção ligada — pede nota na ADR | o `Refiner` continua `IdentityRefiner`; ADR-05 intocada |
| Contagem para o log (FR-DICT-28) | perdida: `refine()` devolve só `string` | volta junto com o texto |
| Falha interna (FR-DICT-27) | uma exceção no `refine` cai no `catch` da sessão → `provider_error` e **nada inserido** (`session.ts:240-244`), a menos que o decorador a engula | a sessão segue com o texto original e registra o nome do erro |
| Fase 2 (FR-CLEAN-01) | `new VoiceCommandRefiner(new LlmRefiner())` — composição dentro do encaixe da IA | sem mudança: comandos → `Refiner` com LLM → inserção |

**Decisão (D10, aval do Victor em 13/dez/2026): Opção B.** `SessionDeps` ganha `textCommands?: (text: string) => { text: string; commands: number }`;
o `index.ts` passa `applyVoiceCommands` quando `config.voiceCommands && config.language === 'pt'` e nada caso
contrário (FR-DICT-31, FR-DICT-33). O `SessionController` continua o único dono do estado: o passo é síncrono, puro e
sem estado. **Ordem na Fase 2:** comandos **antes** do LLM — o LLM recebe o texto já com os sinais pedidos e não
precisa entender "vírgula"; a spec do FR-CLEAN-01 terá de garantir que o LLM preserve sinais e `\n` ditados.

**Lógica pura ou presa ao Electron?** Pura.

**Provedor externo?** Nenhum (C5 não se aplica).

**Estado:** só o `SessionController`; o passo não guarda nada entre ditados.

**Configuração:** campo novo `voiceCommands` no `config.json` (§9) — nenhum existente serve: `sounds` e os outros são
de outra coisa, e `language` não diz se a pessoa quer os comandos. Entra pelo caminho de Configurações que existe
(`settings:save`, oito chaves exatas), o que **vale depois de reiniciar**: a sessão usa o `config` lido na abertura
(`index.ts:137`, `:277-280`) e a tela mostra `restartPending` (`settings.ts:136-139`). Efeito imediato exigiria um
leitor (`() => boolean`), como `getApiKey` e `pillAppearance`, e um caminho de gravação próprio fora do
`settings:save`. **Decisão (D9, aval do Victor em 13/dez/2026):** vale depois de reiniciar, como os outros campos de
Ditado.

```text
tecla → uiohook → HotkeyController → SessionController → recorder:start → pílula grava
      → recorder:result → GroqTranscriber → filtros (BR-006)
      → [novo] applyVoiceCommands (se ligado e pt)  → Refiner (identidade)
      → TextInserter → app em foco → histórico (texto processado) → pill:state hidden
```

### 8.1 UML de sequência — diagrama 2 de 4

```mermaid
sequenceDiagram
    actor U as Usuario
    participant H as Hook de teclado
    participant M as Main (SessionController)
    participant V as applyVoiceCommands (puro, no main)
    participant P as Pilula (renderer)
    participant G as Groq
    participant A as App em foco

    U->>H: segura a tecla e fala "ola virgula tudo bem nova linha abracos"
    H->>M: start
    M->>P: recorder:start + pill:state listening
    U->>H: solta
    H->>M: stop
    M->>P: recorder:stop + pill:state transcribing
    P->>M: recorder:result (audio)
    M->>G: POST /openai/v1/audio/transcriptions (sem prompt, language=pt)
    alt erro ou sem fala
        G-->>M: erro ou texto descartado pelo filtro
        M->>P: pill:state error ou hidden
    else texto valido
        G-->>M: "Ola, virgula, tudo bem. Nova linha, abracos."
        alt voiceCommands ligado e language pt
            M->>V: texto
            alt sucesso
                V-->>M: "Ola, tudo bem." QUEBRA_DE_LINHA "Abracos." + commands=2
            else excecao
                V-->>M: lanca
                M->>M: log voice_commands_failed (nome) e segue com o texto original
            end
        else desligado ou outro idioma
            M->>M: texto original, commands=0
        end
        M->>M: Refiner (identidade)
        alt colagem permitida
            M->>A: clipboard + Ctrl+V (texto com quebra de linha)
            M->>P: pill:state hidden
        else app elevado ou sem Acessibilidade
            M->>A: so clipboard
            M->>P: pill:state notice (texto copiado)
        end
        M->>M: log dictation_done (chars, commands) e historico (texto processado)
    end
```

---

## 9. Modelo de dados

**Onde vive:** `config.json` (`frontend/src/main/config.ts`: `AppConfig`, `defaultConfig`, `normalizeConfig`). O
histórico (`dictations`) não muda de formato: guarda o texto processado (FR-DICT-32).

**Muda o formato de dado persistido?** **não** — campo aditivo com default, como `theme` e `appearance`: um
`config.json` sem ele usa o default e `version` continua 1 (mesma regra de `config.ts:22-36`). Não pede spec de
migração.

| Onde | Campo / coluna | Tipo | Default | Faixa válida e o que acontece se for inválido |
| --- | --- | --- | --- | --- |
| `config.json` | `voiceCommands` | boolean | `false` (D3, aval do Victor em 13/dez/2026: opt-in — quem já usa não vê o texto mudar sem pedir) | `true`/`false`; outro valor → default com `config_invalid_field` `voiceCommands` (BR-012), validado como `sounds` (`config.ts:108`) |
| `config.json` | `language` (existente) | string `^[a-z]{2}$` | `pt` | lido: só `pt` liga o passo (FR-DICT-31) |
| `dictations.text` (existente) | — | TEXT | — | recebe o texto processado, que pode ter `\n` |

- **Unicidade / idempotência:** N/A — um booleano; o histórico continua idempotente pelo `id` da sessão.
- **Retenção:** inalterada.
- **Privacidade:** nada novo em disco; o texto processado vai ao histórico como o de hoje (BR-017), nunca ao log.

### 9.1 ER — diagrama 3 de 4

```mermaid
erDiagram
    CONFIG_JSON {
        int version
        string hotkey
        int holdThresholdMs
        int maxRecordingMs
        string language
        string transcription_model
        string pill_position
        boolean sounds
        boolean voiceCommands
    }
    DICTATIONS {
        string id PK
        string created_at
        string text
        int audio_ms
        string status
    }
    CONFIG_JSON ||--o{ DICTATIONS : "voiceCommands e language decidem o texto gravado"
```

`voiceCommands` é o único campo novo (`%% novo`, marcado aqui em texto porque o mermaid não aceita comentário dentro
da entidade). Nenhum índice novo; a busca do histórico (`ts_normalize`) já trata pontuação como espaço.

---

## 10. Contrato

**Canais IPC**

| Canal | Direção | Payload | Validação no main |
| --- | --- | --- | --- |
| `settings:save` (existente) | janela → main | `EditableSettings` com **oito** chaves exatas: as sete de hoje + `voiceCommands: boolean` | `asSettingsInput` com `hasExactKeys` nas oito chaves e `typeof voiceCommands === 'boolean'`; payload com sete chaves (renderer antigo) é recusado (`ipc_rejected`) |
| `settings:get` (existente) | janela → main | `SettingsView.values` ganha `voiceCommands` | — |

Sem canal novo e sem `sessionId` novo (o `settings:*` não pertence a uma sessão).

**HTTP:** nenhuma mudança na chamada à Groq.

**Códigos de erro:** nenhum código novo na `ErrorCode` — a falha do passo não chega à pessoa como erro (FR-DICT-27).

**Eventos de log:**

| Evento | Nível | Campos |
| --- | --- | --- |
| `dictation_done` (existente) | info | + `commands` (inteiro ≥ 0) |
| `voice_commands_failed` (novo) | warn | `session` (8 primeiros caracteres), `name` (nome do erro) |
| `settings_saved` (existente) | info | `fields` pode conter `voiceCommands` (só o nome do campo) |

**Efeitos colaterais:** o texto colado pode conter `\n`; clipboard restaurado como hoje.

**Compatibilidade:** renderer e main mudam juntos (o validador exige as oito chaves). Um `config.json` da versão nova
aberto pela versão anterior ignora o campo desconhecido — o `normalizeConfig` só lê os campos que conhece e o
`mergeSettings` preserva os desconhecidos (`settings.ts:87-100`).

---

## 11. Fluxo ponta a ponta

```text
1. usuário segura a tecla (ou toca), fala com os comandos e solta
2. hook e HotkeyController: inalterados
3. SessionController: recording → transcribing; recusa sem chave como hoje
4. pílula grava e mostra "transcrevendo", como hoje
5. main transcreve → filtro de alucinação → [se ligado e pt] applyVoiceCommands → Refiner → insere
6. pílula some (ou mostra "texto copiado" no app elevado); log com chars e commands; histórico com o texto processado
```

### 11.1 Fluxograma — diagrama 4 de 4

Duas jornadas: a configuração (a pessoa liga ou desliga; o app lê na abertura) e o ditado.

```mermaid
flowchart TD
    S[Configuracoes, Ditado: muda o interruptor] --> S1{settings:save gravou?}
    S1 -- nao --> S2[/Interruptor volta ao valor salvo + mensagem de falha - FR-DICT-30/]
    S1 -- sim --> S3[/Salvo + faixa de reinicio - FR-DICT-30, D9/]
    S3 --> O[App abre e le o config.json]
    O --> O1{voiceCommands e booleano? FR-DICT-29}
    O1 -- nao ou ausente --> O2[Usa o default da D3, config_invalid_field se invalido]
    O1 -- sim --> O3[Usa o valor salvo]

    A[Tecla de ditado, fala e solta] --> B{Groq devolveu texto valido?}
    B -- erro --> B1[/Pilula: erro como hoje/]
    B -- sem fala --> B2[/Descartado em silencio, como hoje/]
    B -- sim --> C{voiceCommands ligado e language pt? FR-DICT-14, 31, 33}
    C -- nao --> R[Texto original, commands 0]
    C -- sim --> D{Passo terminou sem excecao? FR-DICT-27}
    D -- nao --> D1[Log voice_commands_failed] --> R
    D -- sim --> E{Ha frase do vocabulario ainda nao vista? FR-DICT-16, 17}
    E -- sim --> F{Precedida de determinante? FR-DICT-21}
    F -- sim --> F1[Mantem a palavra] --> E
    F -- nao --> G{E ponto sozinho fora da condicao da D5? FR-DICT-22}
    G -- sim --> F1
    G -- nao --> H[Troca pelo sinal, tira pontuacao do Whisper colada, espaco, maiuscula, sem duplicar - FR-DICT-18, 19, 20, 23, 24, 25]
    H --> E
    E -- nao --> E2{Trocou algum comando?}
    E2 -- nao --> E1[Texto identico ao do Whisper, commands 0 - FR-DICT-15] --> I
    E2 -- sim --> P[Texto processado, commands N] --> I
    R --> I{Resultado vazio? FR-DICT-26}
    I -- sim --> B2
    I -- nao --> J[Refiner identidade]
    J --> K{Colagem permitida?}
    K -- nao --> K1[/Pilula: texto copiado, cole a mao/]
    K -- sim --> L[/Texto com sinais e quebras no cursor/]
    K1 --> M[Log dictation_done com commands e historico com o texto processado - FR-DICT-28, 32]
    L --> M
```

O3 e O2 alimentam o losango C no próximo ditado; com a D9 "depois de reiniciar", a mudança do S só chega ao C pela
abertura seguinte (O).

---

## 12. Alternativas consideradas

| Alternativa | Por que foi rejeitada |
| --- | --- |
| Pedir ao Whisper pelo `prompt` ("troque vírgula por ,") | o Whisper não segue instruções, só imita o estilo do `prompt` (§1.3); o `prompt` é do FR-VOCAB-01 (Fase 2) e mudaria a chamada à Groq |
| Deixar para a limpeza por IA (FR-CLEAN-01) | Fase 2, depende de outra chave e de rede, acrescenta latência e não garante obedecer; a ADR-05 a deixa fora agora. Os dois convivem: comandos antes do LLM (§8) |
| Implementar como `Refiner` (Opção A) | perde a contagem para o log, transforma exceção em ditado perdido e mexe no encaixe da ADR-05 (§8) |
| Teclar Enter e os sinais com `SendInput` em vez de colar | muda a ADR-03, exige identificar e sintetizar teclas além do Ctrl+V e se comporta diferente por layout de teclado; a colagem já leva `\n` |
| Lista de comandos editável em Configurações | mais tela, mais validação e mais canal sem pedido; fica para depois |
| Biblioteca de NLP ou de pontuação | dependência nova (ADR) para um problema que cabe em uma tabela de regras |
| Interruptor por app (desligar no terminal) | exige saber o app em foco — FR-CTX-01, Fase 3 |

---

## 13. Riscos

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| RISK-047 — falso positivo: palavra dita no sentido literal vira sinal ("chegamos ao ponto", "dois pontos importantes") | texto errado colado (C3) | guarda de determinante (FR-DICT-21), "ponto" sozinho restrito (D5), frases mais longas primeiro, opção desligável, tabela de testes com frases literais (TEST-029); D4. Limites vistos nos testes: "um"/"uma" como número e pronome que fecha a oração sem vírgula do Whisper ("por isso vírgula vamos") barram o comando seguinte; "pontos de exclamação" (plural, literal) perde o "exclamação", que vem depois de "de", não de determinante |
| RISK-048 — `\n` colado num terminal ou numa CLI executa a linha ou envia o prompt | comando executado sem a pessoa querer (C3) | o `\n` só aparece quando a pessoa diz "nova linha"/"novo parágrafo"; V-PV-6 confere Prompt de Comando, PowerShell e Windows Terminal; D7 (aval do Victor, 13/dez/2026): risco aceito e aviso no `README.md` |
| RISK-049 — `\n` × `\r\n`: o clipboard do Windows ou o app de destino mostra a quebra errada | quebra de linha não aparece ou aparece dobrada | V-PV-7 no Bloco de Notas, Word, VS Code e no Mac; se falhar, emitir o fim de linha da plataforma. **T3 (13/dez/2026):** o passo emite `\n` puro; a conversão do clipboard não foi conferida sem o app aberto — fica para o V-PV-7 |
| RISK-050 — o Whisper devolve os comandos de forma diferente da §1.4 (ex.: já troca "vírgula" por `,`, ou não pontua as pausas) | regras que não casam; comandos não trocados | spike da T1 antes de fechar as regras; TEST-029 alimentado pelas saídas reais (reescritas como frases sintéticas) |
| RISK-051 — maiúscula de nome próprio rebaixada, ou maiúscula indevida depois de um ponto removido | caixa errada | D8 (não rebaixar); casos na tabela de testes |
| RISK-052 — renderer e main fora de sincronia no `settings:save` (sete × oito chaves) | Configurações › Ditado para de salvar | mudam no mesmo PR; TEST-009 (ampliado) cobre o validador e recusa o payload de sete chaves; o comentário "sete campos" do código e dos docs foi atualizado |
| RISK-012 (Whisper erra termos técnicos) | igual | esta feature não muda o reconhecimento |
| RISK-006 (foco muda durante a transcrição) | igual | — |

---

## 14. Critérios de aceite

| # | Critério | Verifica |
| --- | --- | --- |
| 1 | DADO a opção ligada e `language` `pt` QUANDO o Whisper devolve `Olá, vírgula, tudo bem, ponto de interrogação.` ENTÃO o texto inserido é `Olá, tudo bem?` | FR-DICT-14, 16, 18, 19, 24, 25 |
| 2 | DADO a opção ligada QUANDO o texto não tem comando (ex.: `Vamos subir o deploy amanhã, ok?`) ENTÃO o texto inserido é idêntico ao do Whisper | FR-DICT-15 |
| 3 | DADO `Virgula`, `VÍRGULA` e `ponto-e-vírgula` QUANDO processados ENTÃO viram `,`, `,` e `;` | FR-DICT-17 |
| 4 | DADO `Itens: 2 pontos, maçã.` ou `Itens, dois pontos, maçã.` QUANDO processado ENTÃO sai `Itens: maçã.` | FR-DICT-17, 18, 25 |
| 5 | DADO `abre aspas teste fecha aspas` e `abre parênteses nota fecha parênteses` QUANDO processados ENTÃO saem `"teste"` e `(nota)`, com espaço por fora e colados por dentro | FR-DICT-19 |
| 6 | DADO `Olá, nova linha, abraços.` QUANDO processado ENTÃO sai `Olá\nAbraços.` (sem espaço em volta do `\n`, maiúscula depois) e `novo parágrafo` gera `\n\n` | FR-DICT-19, 20 |
| 7 | DADO `fim ponto final começo` QUANDO processado ENTÃO sai `fim. Começo` | FR-DICT-20 |
| 8 | DADO `A vírgula está errada.` e `O ponto de ônibus fica longe.` QUANDO processados ENTÃO saem idênticos | FR-DICT-21 |
| 9 | DADO `Tudo certo ponto` e `Fim ponto nova linha começo` QUANDO processados ENTÃO saem `Tudo certo.` e `Fim.` + quebra + `Começo`; DADO `Ponto de vista diferente.` e `Esse é o ponto.` ENTÃO saem idênticos | FR-DICT-22 |
| 10 | DADO um texto que começa por `Vírgula, e depois` QUANDO processado ENTÃO sai `, e depois` | FR-DICT-23 |
| 11 | DADO `Tudo bem, ponto final.` e `Tudo bem? Ponto de interrogação.` QUANDO processados ENTÃO saem `Tudo bem.` e `Tudo bem?` | FR-DICT-24, 25 |
| 12 | DADO o ditado só `Ponto final.` ou só `Nova linha.` QUANDO processado ENTÃO insere `.` ou `\n`; DADO um resultado vazio ENTÃO nada é inserido e a pílula some | FR-DICT-26 |
| 13 | DADO um passo que lança (fake) QUANDO a sessão processa um ditado ENTÃO insere o texto do Whisper, registra `voice_commands_failed` só com `name` e não mostra erro | FR-DICT-27 |
| 14 | DADO dois comandos trocados QUANDO o ditado termina ENTÃO o `dictation_done` traz `commands: 2`; com a opção desligada, `commands: 0` | FR-DICT-28 |
| 15 | DADO `voiceCommands: "sim"` no `config.json` QUANDO o app abre ENTÃO usa o default e registra `config_invalid_field` com `voiceCommands`; DADO um `config.json` sem o campo ENTÃO usa o default | FR-DICT-29 |
| 16 | DADO Configurações › Ditado QUANDO a pessoa muda o interruptor ENTÃO o `config.json` grava `voiceCommands` sem mexer em outro campo, a faixa de reinício aparece (D9) e um `settings:save` com sete chaves é recusado | FR-DICT-30 |
| 17 | DADO `language` `en` e a opção ligada QUANDO o Whisper devolve `vírgula` ENTÃO o texto não muda | FR-DICT-31 |
| 18 | DADO um ditado com comandos QUANDO aberto no Histórico ENTÃO mostra o mesmo texto que foi colado | FR-DICT-32 |
| 19 | DADO a opção desligada QUANDO se dita "olá vírgula" ENTÃO o texto é o de hoje | FR-DICT-33 |
| 20 | DADO o texto de referência de 6 000 caracteres com 50 comandos QUANDO processado ENTÃO a mediana de 50 execuções fica abaixo de 5 ms no PC do Victor (medido na T6) e abaixo de 25 ms no `npm test` | NFR performance |
| 22 | DADO `Tudo certo. Nova linha. Abraços.` QUANDO processado ENTÃO sai `Tudo certo.` + quebra + `Abraços.` (o ponto do Whisper antes da quebra fica) | FR-DICT-18 (b) |
| 23 | DADO comandos seguidos, `Fim, ponto final. Nova linha, começo.` QUANDO processado ENTÃO sai `Fim.` + quebra + `Começo.` (o `.` do comando não é removido pela quebra) | FR-DICT-18 (a), 20 |
| 21 | DADO o roteiro completo QUANDO o `main.log` é lido ENTÃO não há palavra, sinal ou trecho de texto ditado | C1 |

**Estado em 13/dez/2026:** critérios 1–15, 17, 19, 20 (no limite de 25 ms do `npm test`), 22 e 23 cobertos por testes
automáticos (TEST-004, 008, 009 ampliados; TEST-029, 030, 031); 16 em parte (gravação, leitura e validador; a tela,
no V-PV-8); 18 e 21 em parte (histórico e log com texto processado e sem texto, nos testes; tela e `main.log` reais,
no V-PV-9 e V-PV-10). O roteiro V-PV-1…10 é do Victor (PEND-014).

**Testes previstos**

| Arquivo | O que cobre |
| --- | --- |
| `frontend/src/test/voice-commands.test.ts` (TEST-029) | tabela de casos `[entrada do Whisper, saída esperada, commands]`, só frases sintéticas: cada comando e variante do §5.1, pontuação do Whisper antes e depois, caixa e acento, "2 pontos", início e fim, duplicação, pares de aspas e parênteses, quebras, uso literal com determinante, "ponto" sozinho (D5), texto sem comando idêntico, entrada vazia; mais as saídas reais do spike da T1 reescritas com outras palavras |
| `frontend/src/test/voice-commands.test.ts` (TEST-030) | desempenho: mediana de 50 execuções < 25 ms no texto de referência (a meta de 5 ms é medida à mão no PC do Victor, T6) |
| `frontend/src/test/settings.test.ts`, `main-window-ipc.test.ts`, `config.test.ts` (TEST-008, TEST-009 e TEST-004, ampliados) | `voiceCommands` em `normalizeConfig`, `toEditable`, `validateSettings`, `mergeSettings` (preserva o resto) e `asSettingsInput` (oito chaves exatas, booleano) |
| `frontend/src/test/session-voice-commands.test.ts` (TEST-031) | o passo é chamado antes do `Refiner`, não é chamado sem a dependência, exceção cai no texto original, `commands` no `dictation_done`, histórico recebe o texto processado |
| Roteiro manual V-PV-1…10 | abaixo |

**Roteiro manual** (app aberto por `npm run dev`; ao fim, `Stop-Process` nos `electron.exe` do `touch-speaker`; frases
sintéticas, nada de conteúdo real):

| # | Passo | Verifica |
| --- | --- | --- |
| V-PV-1 | Bloco de Notas, opção ligada: ditar "olá vírgula tudo bem ponto de interrogação"; anotar `total_ms` contra um ditado igual sem comando | critérios 1, 20 |
| V-PV-2 | ditar "a vírgula está errada" e "o ponto de ônibus fica longe" | critério 8 |
| V-PV-3 | ditar "abre aspas teste fecha aspas dois pontos fim ponto final" | critérios 4, 5, 11 |
| V-PV-4 | ditar só "nova linha" e depois só "ponto final" | critério 12 |
| V-PV-5 | ditar uma frase sem comando com a opção ligada e desligada; comparar | critérios 2, 19 |
| V-PV-6 | "primeira linha nova linha segunda linha" (não "linha um…": "um" barra o comando, RISK-047) e, separado, "listar arquivos nova linha" (quebra no **fim**, o caso que envia num terminal) no Bloco de Notas, WhatsApp Desktop, Slack ou Discord, VS Code, Prompt de Comando, PowerShell e Windows Terminal com uma CLI — usar só comandos inofensivos e anotar onde o `\n` envia ou executa | RISK-048, D7 |
| V-PV-7 | a mesma frase no Word e no VS Code (e no Mac, quando o VDM rodar) — a quebra aparece uma vez | RISK-049 |
| V-PV-8 | Configurações › Ditado: ligar e desligar com mouse e com teclado, Narrador lê rótulo e estado; reiniciar e conferir que vale | critérios 16, acessibilidade |
| V-PV-9 | ler o `main.log` do roteiro: só `commands`, nomes de campo e de erro | critério 21, C1 |
| V-PV-10 | abrir o Histórico e o Início depois do V-PV-6: as quebras aparecem no Histórico, o Início corta em duas linhas, "Copiar" leva as quebras | critério 18 |

---

## 15. Rollout

1. **Ordem:** spike (T1) → módulo puro e testes (T2) → `config.ts` + `settings.ts` + `shared/ipc.ts` +
   `main-window-ipc.ts` + `strings.ts` (T3) → ligação na sessão e no `index.ts` (T3) → interruptor no renderer (T4) →
   docs (T5) → roteiro (T6).
2. **Configuração nova:** `voiceCommands`, default da D3 em `defaultConfig`, validado em `normalizeConfig`, linha em
   `docs/DATABASE.md`. Nenhuma variável de ambiente.
3. **Dados:** formato do `config.json` não muda (campo aditivo, `version` 1); histórico sem migração.
4. **Distribuição:** chega no próximo Release por tag `v*` (ADR-10) ou a quem roda `npm run dev`.
5. **Rollback:** desligar o interruptor devolve o comportamento de hoje sem reverter nada. Reverter o commit também
   basta: a versão anterior ignora o campo `voiceCommands` que ficou no `config.json`.

---

## 16. Impacto na documentação (mesmo PR da implementação)

Atualizados no mesmo trabalho da implementação (13/dez/2026):

- [x] `docs/CHANGELOG.md` — o quê e o porquê (a dor do §1, a escolha de regras fixas sem IA)
- [x] `docs/PRD.md` — FR novo na área e fase decididas (D1, D2); revisar "comandos por voz" no "Fora de escopo"
- [x] SDD — §4 (FR), §6.1 (regra nova: BR do pós-processador), §9.1 (`voiceCommands`), §10.1 (`settings:save` com oito
      chaves), §20 (TEST-029…031 e TEST-004, 008, 009 ampliados; V-PV-1…10), §23 (`commands`, `voice_commands_failed`), §26 (RISK-047…052), §29
      (fase), Apêndice B (PEND do roteiro V-PV), Apêndice C (AC), §0.3 (versão)
- [x] `docs/DECISIONS.md` — ADR nova não é necessária (sem dependência nem provedor); a D10 escolheu a Opção B, então
      a ADR-05 fica intocada
- [x] `docs/API.md` — `settings:save`/`settings:get` com oito chaves; eventos de log
- [x] `docs/DATABASE.md` — `voiceCommands`
- [x] `docs/ARCHITECTURE.md` — o passo novo no fluxo e o módulo `voice-commands.ts`
- [x] `docs/DESIGN.md` — a linha nova em Configurações › Ditado
- [x] `docs/spec/features/janela-principal.md` e `aparencia-personalizavel.md` — FR-UI-26, 63, 64 revistas (§5.3)
- [x] `docs/templates/README.md` — índice de specs
- [x] `README.md` — uma linha sobre os comandos e a lista
- [x] `CLAUDE.md` — estado atual (só ao implementar)
- [ ] `docs/ENVIRONMENT.md`, `docs/INTEGRATION.md` — N/A (nada de ambiente nem de Groq muda)

---

## 17. Decisões (aval do Victor em 13/dez/2026: "aceito pra todas")

| # | Questão | Decisão | Decidido |
| --- | --- | --- | --- |
| D1 | Fase e milestone (C8): o PRD não tem esta feature e lista "comandos por voz" fora da Fase 1 | Fase 2 "Qualidade", adiantada pela M2 como o histórico; o "comandos por voz" do PRD fica explicitamente como o FR-ASK-01 | Victor, 13/dez/2026 |
| D2 | Área dos FR (os `FR-PV-NN` da proposta eram provisórios) | `DICT` — FR-DICT-14…33: muda o texto do ditado, sem IA; `CLEAN` é "limpeza por IA" | Victor, 13/dez/2026 |
| D3 | Default de `voiceCommands` | `false` — quem já usa não vê o texto mudar sem pedir; a linha de ajuda apresenta o recurso | Victor, 13/dez/2026 |
| D4 | Estratégia contra o uso literal (§5.2) | B + E: guarda de determinante, "ponto" sozinho restrito, sem palavra de escape; revisitar com o resultado da T1 | Victor, 13/dez/2026 |
| D5 | "Ponto" sozinho | vira `.` só no **fim** do texto ou logo antes de "nova linha"/"novo parágrafo", e sem determinante antes; no meio do texto, só "ponto final" | Victor, 13/dez/2026 |
| D6 | Vocabulário (§5.1) e sinais: aspas retas ou curvas, `…` ou `...` | a lista do §5.1; aspas retas `"` e reticências `...` (três pontos) — funcionam em terminal, código e chat | Victor, 13/dez/2026 |
| D7 | `\n` em terminal (RISK-048) | aceitar e documentar no README: o `\n` só sai quando a pessoa diz "nova linha"; reavaliar com o V-PV-6 | Victor, 13/dez/2026 |
| D8 | Rebaixar a maiúscula que o Whisper pôs por causa de um ponto removido | não rebaixar — preserva nomes próprios; "Olá, Tudo bem" é corrigível, "olá, maria" também, mas é pior | Victor, 13/dez/2026 |
| D9 | O interruptor vale depois de reiniciar ou na hora | depois de reiniciar, pelo `settings:save` e a faixa de hoje — sem canal nem caminho novo | Victor, 13/dez/2026 |
| D10 | Onde o passo entra (§8) | Opção B — passo puro antes do `Refiner`, por dependência opcional em `SessionDeps` | Victor, 13/dez/2026 |

---

## 18. Anexo — tarefas

**Pontuação por voz**

*Objetivo:* trocar os comandos de pontuação e de quebra ditados em pt-BR pelos sinais, por regras fixas no main, com
interruptor em Configurações › Ditado.

*Requisitos:* FR-DICT-14 · 15 · 16 · 17 · 18 · 19 · 20 · 21 · 22 · 23 · 24 · 25 · 26 · 27 · 28 · 29 · 30 · 31 · 32 · 33

*Resultados:* `voice-commands.ts` com a tabela de testes; `voiceCommands` no `config.json` e na tela; o passo na
sessão; docs do §16; roteiro V-PV anotado aqui.

Subtarefas:

1. [~] T1 — **Spike** (meio dia, antes de fechar D4/D5) — **parcial:** uma amostra real do Victor em 13/dez/2026
   (§1.4, `Olá, vírgula`); D4 e D5 decididas com os defaults; as outras formas são conferidas no roteiro V-PV
   (PEND-014). Plano original: o Victor dita ~30 frases sintéticas com cada comando, com e sem pausa, e copia o
   texto que o Whisper devolveu da tela (nunca do log); o resultado vira caso da tabela da T2, reescrito com outras
   palavras. Fecha o RISK-050 e responde a §1.4. (FR-DICT-16, 17, 18, 22)
2. [x] T2 — `frontend/src/main/voice-commands.ts` puro + `test/voice-commands.test.ts` (TEST-029, TEST-030).
   (FR-DICT-15…26)
3. [x] T3 — `voiceCommands` em `AppConfig`, `defaultConfig`, `normalizeConfig`; oitava chave em `EditableSettings`,
   `EDITABLE_SETTINGS_KEYS`, `asSettingsInput`, `toEditable`, `validateSettings`, `FIELD_FOR_WARNING`, `mergeSettings`,
   `fieldLabels` e ajuda em `strings.ts`; `textCommands` em `SessionDeps`, chamado antes do `refine`, com o `try`
   da FR-DICT-27 e `commands` no `dictation_done`; ligação no `index.ts` conforme `voiceCommands` e `language`
   (`voiceCommandsFor`); fim de linha: o passo emite `\n`, a conferência fica para o V-PV-7 (RISK-049) (TEST-004/008/009 ampliados, TEST-031). (FR-DICT-14, 27, 28, 29, 31, 32, 33)
4. [x] T4 — interruptor e ajuda na sub-página Ditado (renderer e `global.d.ts`), no padrão dos controles de hoje.
   (FR-DICT-30)
5. [x] T5 — Documentação afetada (§16).
6. [~] T6 — Testes (`npm run typecheck`, `npm test`: ok em 13/dez/2026), roteiro V-PV-1…10 anotado nesta spec
   (pendente, PEND-014), medida dos 5 ms no PC do Victor (pendente), self-review.
