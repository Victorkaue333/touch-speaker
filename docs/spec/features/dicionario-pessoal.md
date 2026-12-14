# Dicionário pessoal — spec

> Criado: 14/dez/2026 · Autor: agente de IA (investigação e redação), para revisão do Victor · Status: proposta | **aprovada** | implementada
> Aprovada pelo Victor em 14/dez/2026 ("termine de subir o que eu lhe pedi, as outras specs que você montou"), com as
> recomendações de D1–D14 — inclusive mandar os termos no `prompt` da Groq (D6). Implementada no código no mesmo dia
> (T1, T3–T7); passa a `implementada` depois do spike T2 (PEND-018) e do roteiro V-DIC-1…13 (PEND-017)
> Origem: pedido do Victor transmitido pela orquestração em 14/dez/2026: "Dicionário" na janela principal, hoje "em
> breve" — a pessoa ensina o app a escrever nomes e termos do jeito dela, com o par "quando ouvir" → "escrever" (ex.:
> "vê esse code" → "VS Code", "uísper" → "Whisper"); tela com formulário de dois campos + Adicionar, tabela com os
> termos, contador "N termos" e apagar por linha. A frase original do Victor **não** foi registrada aqui.
> Fase: Fase 2 ("Qualidade", FR-VOCAB-01), adiantada dentro da M2 como o histórico e a pontuação por voz (D1) ·
> Requisitos: FR-VOCAB-02…30 (registrados no SDD 1.11 como proposta; ver "IDs registrados no SDD"), revendo FR-VOCAB-01 e FR-UI-17
> Contrato: SDD (`docs/spec/spec-driven-development.md`) · Decisões relacionadas: ADR-04, ADR-05, ADR-07, ADR-09, ADR-14
> Código conferido em 14/dez/2026: `bdcd261` + a árvore de trabalho com edições de outros agentes em curso
> (`session.ts`, `strings.ts`, `index.html`, `main-window.ts`, `shared/ipc.ts`, `live-caption.ts`); reconferir as
> âncoras na T1
> Milestone: M2 — [`M2-app-com-interface`](../../milestones/M2-app-com-interface.md) (D1)
> Spec de migração companheira: [`dicionario-dados-v1`](dicionario-dados-v1.md) (modo leve, D3), aprovada e no código
> em 14/dez/2026
> **Revisão de 14/dez/2026 (brief do Victor, redesign):** sem termos, o Dicionário mostra o mascote, o título "Seu
> jeito de falar, suas palavras." e a frase `empty` de antes, sem prometer data; o "Apagar" que pergunta na linha usa
> os mesmos controles do Histórico (`confirmControls`). FR-VOCAB-04 continua (`docs/DESIGN.md` §6.5).

Hoje o Whisper erra nomes próprios e termos técnicos, e a pessoa corrige à mão depois de cada ditado (RISK-012). Esta
feature abre a seção **Dicionário** da janela principal: a pessoa cadastra pares "quando ouvir" → "escrever" ("vê esse
code" → "VS Code"), e todo ditado seguinte chega ao app em foco com a forma dela. Os termos também vão, como dica de
grafia, no `prompt` da transcrição na Groq, para o Whisper acertar mais vezes de primeira. Fica tudo no banco local da
máquina, vale no próximo ditado sem reiniciar, e com o dicionário vazio o app se comporta exatamente como hoje.

---

## 0. Constituição (gate — preencher ANTES de desenhar, reconferir DEPOIS)

| Decisão fixa | Esta feature respeita? | Nota |
| --- | --- | --- |
| ADR-01 — Electron + TypeScript estrito (CommonJS, `tsc`, sem bundler) | sim | Módulos TypeScript no main e na janela principal; nenhum framework |
| ADR-02 — hook global com `uiohook-napi`; só a tecla configurada e o `Esc` | sim | Não toca o hook. Os campos do formulário são da janela principal, que só recebe teclas quando está em foco |
| ADR-03 — inserção por clipboard + Ctrl+V, clipboard restaurado, fallback elevado | sim | A inserção não muda: recebe o texto já corrigido |
| ADR-04 — Groq Whisper `large-v3-turbo`, áudio inteiro ao soltar | sim | A mesma chamada, com o campo `prompt` que a Groq documenta e que o `docs/API.md:183` já reserva ao FR-VOCAB-01. Sem streaming. Com o dicionário vazio, a chamada é idêntica à de hoje (FR-VOCAB-23) |
| ADR-05 — sem limpeza por IA; `Refiner` identidade como encaixe | sim | A troca é por regra fixa, sem IA, **antes** do `Refiner`, fora da interface (D4). O "e na limpeza" do FR-VOCAB-01 fica para a spec do FR-CLEAN-01 |
| ADR-06 — sem backend; o app não é distribuído com chave | sim | Nada novo de rede além do `prompt` na chamada que já existe |
| ADR-07 — sala limpa em relação ao Typeless | sim | Nada do estudo do Typeless é usado. A inspiração visual citada no pedido (Arara, licença MIT) é só ideia de layout — formulário em cima, tabela embaixo —, descrita com palavras próprias; nenhum código, texto, ícone ou cor dele entra |
| C1 Privacidade por padrão | sim, com uma mudança declarada | **Novo:** os termos saem da máquina no `prompt` de cada transcrição final — até hoje só o áudio saía. Aviso na própria tela (D8), termos nunca no log (FR-VOCAB-27), guardados só no banco local, que já guarda o texto ditado (BR-017, RISK-030) |
| C2 Nunca roubar o foco | sim | A pílula não muda; a janela principal já é focável quando a pessoa a abre |
| C3 Nunca digitar lixo | sim, com riscos declarados | Troca só por par cadastrado pela própria pessoa, palavra inteira; eco do `prompt` em áudio curto é descartado (FR-VOCAB-25); `400` da Groq ao `prompt` não perde o ditado (FR-VOCAB-24). RISK-072, RISK-073 |
| C4 Falha visível | sim | Falha de gravação aparece na tela (FR-VOCAB-12); banco indisponível aparece na seção (FR-VOCAB-11); falha interna do passo segue com o texto sem dicionário e registra o nome do erro (FR-VOCAB-19) |
| C5 Provedores trocáveis | sim | `prompt` entra como opção de `TranscribeOptions`; um adaptador sem `prompt` pode ignorá-la, como o `model` (`frontend/src/main/transcribe/transcriber.ts:26-27`) |
| C6 Sem segredo em app distribuído | sim | Sem segredo |
| C7 Sala limpa | sim | Ver ADR-07 |
| C8 Escopo da fase | sim (D1) | FR-VOCAB-01 é Fase 2 (`docs/PRD.md:90`); entra adiantado na M2, como a pontuação por voz (D1 daquela spec). Aprender termos sozinho, editar, importar e exportar ficam fora (§2) |
| Windows primeiro — superada pela ADR-11 (Windows 10/11 x64 e macOS 13+ em Apple Silicon) | sim | Lógica pura no main e tela HTML: o mesmo nas duas plataformas |
| Produto em pt-BR; todo texto de interface em `frontend/src/main/strings.ts` | sim | Rótulos, mensagens e contador em `strings.ts`, entregues por `app:get-strings` |
| `SessionController` é o único dono do estado da sessão | sim | O dicionário é lido pela sessão por funções (`apply`, `prompt`) sobre um cache em memória do main; não guarda estado de sessão |
| Código em `frontend/` é a fonte de fato; a feature rastreia ao PRD, ao SDD ou ao código | sim | FR-VOCAB-01 (PRD e SDD §4.3), FR-UI-17, `dictionary_terms` planejada no `docs/DATABASE.md:279-291`, RISK-012 |
| Nenhum segredo em doc, código novo ou diff | sim | — |
| Sem dependência, provedor ou serviço novo sem ADR | sim | Nenhuma dependência: o orçamento do `prompt` é por caracteres, sem tokenizador (D6); o banco é o `node:sqlite` da ADR-09. A ADR-09 ganha uma nota de consequência ("o mesmo banco guarda o dicionário"), sem ADR nova (§16) |

**Violação exige justificativa:**

| O que fura | Por que é necessário | Alternativa rejeitada e por quê | Aval |
| --- | --- | --- | --- |
| C8 — Fase 2 dentro da M2 | A dor (RISK-012) aparece em todo ditado com nome próprio ou termo técnico; a seção já está na tela como "em breve" | Esperar a Fase 2 inteira (com a limpeza por IA): o dicionário não depende dela | Victor (D1, 14/dez/2026) |

### 0.1 Diagramas obrigatórios

Os quatro estão presentes: wireframe da seção Dicionário (§7.1 — a pílula não muda), duas sequências — ditado e tela
(§8.1) —, ER (§9.1) e fluxograma com as duas jornadas (§11.1).

---

## 1. O problema, na tela

A pessoa dita "abre o VS Code e roda o Whisper" e recebe algo como `Abre o vê esse code e roda o uísper.` (forma
ilustrativa — o que o Whisper devolve para cada termo varia). Ela corrige à mão, toda vez. O SDD já registra a dor:
"Whisper erra termos técnicos — correção manual — Fase 2: `prompt` com dicionário pessoal (FR-VOCAB-01)"
(`docs/spec/spec-driven-development.md:1625`, RISK-012).

### 1.1 A seção Dicionário existe, mas vazia — FATO

- O item da barra lateral tem a marca "em breve" (`frontend/src/renderer/main-window/index.html:68-71`, textos
  `navDictionary` e `navSoon` em `frontend/src/main/strings.ts:101`, `:103`).
- A seção só mostra o título e o aviso `dictionarySoon` — "O dicionário pessoal chega numa próxima versão."
  (`index.html:300-306`; `strings.ts:163`) —, como manda a FR-UI-17 (`spec-driven-development.md:533`; a âncora
  `index.html:27-30` citada ali está defasada).
- O renderer já conhece a seção: `SectionName` inclui `'dictionary'` (`frontend/src/renderer/main-window/main-window.ts:9`, `:13`).

### 1.2 A transcrição não manda `prompt` — FATO

O `GroqTranscriber` envia só `file`, `model`, `language`, `temperature=0` e `response_format=verbose_json`
(`frontend/src/main/transcribe/groq.ts:66-71`). `docs/API.md:183` e `docs/INTEGRATION.md:89` registram o `prompt` como
"não enviado", planejado para o FR-VOCAB-01. Um `400` da Groq vira `provider_error` (`groq.ts:34-39`) e o ditado falha
com erro na pílula (`frontend/src/main/session.ts:284-290`) — ponto que importa quando o `prompt` entrar (§1.5).

### 1.3 Onde o texto pode ser corrigido — FATO

Depois da transcrição, a sessão passa o texto pelos comandos de pontuação (`applyTextCommands`, com `try` próprio) e
depois pelo `Refiner` (`session.ts:296-297`, `:338-347`); loga `dictation_done` só com números (`session.ts:307-317`) e
entrega ao histórico o texto inserido (`session.ts:319`). O dicionário entra no mesmo lugar, logo depois dos comandos
(D4). Diferença importante: o passo dos comandos é escolhido **na abertura** (`voiceCommandsFor(config)`,
`frontend/src/main/index.ts:318`; `frontend/src/main/voice-commands.ts:246-250`), e o dicionário precisa valer **no
próximo ditado**, sem reiniciar (D13) — por isso a sessão o lê por função, como lê a chave (`getApiKey`,
`groq.ts:15`) e a aparência da pílula (`session.ts:56`).

### 1.4 O banco local é o do histórico — FATO

- Um arquivo, `%LOCALAPPDATA%\Touch Speaker\touch-speaker.db`, uma conexão, aberta no `index.ts` antes da sessão
  (`index.ts:255-267`; `openSqliteHistory`, `frontend/src/main/history/store.ts:217-231`).
- Migrations numeradas em `database/local/`, cada uma na sua transação (`frontend/src/main/history/migrations.ts:55-70`);
  hoje só a `0001_init.sql` (`database/local/0001_init.sql:4-12`).
- Qualquer falha ao abrir ou migrar deixa o store `null` e o histórico indisponível, com `history_unavailable`
  (`frontend/src/main/history/service.ts:77-94`). **Consequência para esta feature:** se o banco não abre, o dicionário
  também não (FR-VOCAB-11).
- Banco com versão maior que a última migration conhecida → `schema_too_new` e indisponível
  (`migrations.ts:52-53`). **Consequência:** voltar a uma versão do app anterior à `0002` deixa o **histórico**
  indisponível — não só o dicionário (RISK-070, D2, §15).
- "Apagar tudo" do Histórico faz `DELETE FROM dictations` + `VACUUM` (`store.ts:101`, `:155-161`) e a purga da retenção
  apaga só de `dictations` (`store.ts:102`, `:190-194`): nenhum dos dois toca uma tabela nova (FR-VOCAB-29).
- O `docs/DATABASE.md:279-291` planeja uma `dictionary_terms` com **um** `term`, `source` (`manual`/`learned`) e
  `use_count`. O pedido é um **par** ("quando ouvir" → "escrever"); a tabela é redesenhada no §9 e o plano antigo é
  substituído (§16).

### 1.5 O `prompt` do Whisper — fontes públicas e HIPÓTESES

- A Groq documenta o `prompt` como "Prompt to guide the model's style or specify how to spell unfamiliar words.
  (limited to 224 tokens)" ([Groq — Speech to Text](https://console.groq.com/docs/speech-to-text), citado também na
  spec `pontuacao-por-voz` §1.3).
- O guia da OpenAI diz que o Whisper **imita o estilo** do `prompt` e considera só os últimos 224 tokens
  ([OpenAI Cookbook — Whisper prompting guide](https://developers.openai.com/cookbook/examples/whisper_prompting_guide)).
- **HIPÓTESE (spike T2):** o que a Groq faz com um `prompt` acima de 224 tokens — corta (e de que ponta) ou recusa com
  `400` — não está documentado. Por isso o app corta antes, por um orçamento de caracteres (D6) — 400 é HIPÓTESE: nomes raros se
  partem em muitos tokens, e a T2 mede e ajusta o número —, põe os termos mais novos no **fim** (a ponta que o Whisper
  mantém) e trata um `400` sem perder o ditado (FR-VOCAB-24).
- **HIPÓTESE (spike T2):** com `prompt`, um áudio curto ou quase silencioso pode voltar como o próprio texto do `prompt`
  (eco). O filtro de alucinações de hoje (`isKnownHallucination` e `isNoSpeech`, `frontend/src/main/transcribe/filters.ts:39-52`) não conhece o `prompt`;
  FR-VOCAB-25 cobre o eco inteiro, e o eco parcial fica como risco (RISK-072).
- **HIPÓTESE:** uma lista de nomes separados por vírgula no `prompt` não deixa o texto com "cara de lista" — conferido
  no V-DIC-4 (RISK-077).

> Nenhuma pendência do SDD cobre isto além do RISK-012, que esta feature mitiga.

---

## 2. Objetivo e não-objetivos

**Objetivo:** com pelo menos um par cadastrado, todo ditado em que o Whisper devolve a forma "quando ouvir" (ignorando
caixa e acento) chega ao app em foco com a forma "escrever", a partir do próximo ditado depois de cadastrar — e, com o
dicionário vazio, o ditado e a chamada à Groq são idênticos aos de hoje.

**Não-objetivos:**

- Aprender termos sozinho (o `learned` do plano antigo) — exige observar correções da pessoa no app em foco, o que o app
  não vê (FR-CTX-01, Fase 3).
- Editar um termo — apagar e adicionar de novo resolve; edição em linha é mais tela sem pedido.
- Importar, exportar ou sincronizar o dicionário — sync é Fase 4 (ACC); arquivo de importação é canal e formato novos
  sem pedido.
- Usar os termos na limpeza por IA (o "e na limpeza" do FR-VOCAB-01) — a limpeza é o FR-CLEAN-01, Fase 2, e ainda não
  existe; a spec dela consome o dicionário.
- Corrigir a legenda ao vivo — as prévias não levam `prompt` nem trocas (D7); a legenda continua sendo a prévia crua.
- Contar quantas vezes cada termo foi usado (`use_count` do plano antigo) — seria uma escrita no banco por ditado, no
  caminho da colagem; o log já dá o total por ditado (FR-VOCAB-20).
- Interruptor para ligar e desligar o dicionário (D11).
- Expressões regulares ou curingas no "quando ouvir" — a pessoa escreve a forma ouvida; casamento só por palavra inteira.
- Termos por idioma — o dicionário vale com qualquer `language`.

### 2.1 Produto — a quem serve e como se mede

| | |
| --- | --- |
| **Para quem** | Dev multitarefa (Victor — persona da Fase 1, `docs/PRD.md`): ditado cheio de nomes de ferramentas, bibliotecas, clientes e colegas |
| **Dor** | "Toda vez que eu falo VS Code ele escreve 'vê esse code', e eu tenho que corrigir." |
| **Elo do fluxo que fortalece** | **Transcrição** (o `prompt` ajuda o Whisper a acertar) e **transcrição → inserção** (a troca garante a forma da pessoa) |
| **Hipótese** | Acreditamos que deixar a pessoa ensinar as grafias dela faz o Victor parar de corrigir nomes à mão, e saberemos quando os ditados com `dictionary > 0` no log forem frequentes e os mesmos erros pararem de aparecer no Histórico. Mexe na H1 (uso diário "sem pós-edição pesada", `PROJECT_CONTEXT.md`) |
| **Como se mede** | Campos novos `dictionary` (trocas feitas) e `prompt_terms` (termos no `prompt`) no `dictation_done` (FR-VOCAB-20): fração de ditados com `dictionary > 0`, e `transcribe_ms` com e sem `prompt` (NFR latência). Acerto de primeira por causa do `prompt` **não dá para medir pelo log** (exigiria o texto) — vem do V-DIC-4 e da percepção do Victor |
| **Custo de não fazer** | Correção manual em todo ditado com termo que o Whisper não conhece; a seção continua "em breve" na tela |
| **Alcance × esforço** | Toca todo ditado de quem tem termos (o passo roda sempre; só muda o texto quando casa). Esforço estimado em 3 a 4 dias: meio dia de spike do `prompt` (T2), 1 dia de banco e serviço (T3), 1 dia do passo puro e da sessão (T4, T5), 1 dia de tela (T6), meio dia de roteiro e docs |

> O gesto, a tecla e a pílula não mudam. O `README.md` ganha uma linha sobre o Dicionário (§16).

---

## 3. Rastreabilidade

| Origem | Referência |
| --- | --- |
| PRD | FR-VOCAB-01 — "Dicionário pessoal: termos enviados no `prompt` do Whisper e na limpeza", Planejado (Fase 2) (`docs/PRD.md:90`) |
| SDD | §4.3 FR-VOCAB-01 (`spec-driven-development.md:416`); FR-UI-17, "em breve" (`:533`); "o SQLite local já existe … e a tabela do dicionário vem numa migration própria" (`:253`); `prompt` planejado (`:645`); RISK-012 (`:1625`); BR-017 (texto ditado só no banco local); ADR-09 |
| Código atual | `transcribe/groq.ts:34-39`, `:66-71`; `transcribe/transcriber.ts:15-28`; `transcribe/filters.ts:39-52`; `session.ts:56`, `:62`, `:278-281`, `:284-290`, `:296-297`, `:307-319`, `:338-347`; `index.ts:245`, `:247`, `:255-267`, `:318`; `history/store.ts:101-102`, `:155-161`, `:190-194`, `:217-231`; `history/migrations.ts:48-70`; `history/service.ts:77-107`; `history/search.ts:8-15`; `history/ipc.ts:15`, `:80-85`; `main-window-ipc.ts:17`, `:23`; `shared/ipc.ts:20-54`; `strings.ts:101`, `:103`, `:163`; `renderer/main-window/index.html:68-71`, `:300-306`; `renderer/main-window/main-window.ts:9`, `:13`, `:692-733`; `live-caption.ts:263`; `database/local/0001_init.sql:4-12` (todos sob `frontend/src/` salvo o `.sql`) |
| Dados | `docs/DATABASE.md:18`, `:65`, `:279-291` (a `dictionary_terms` planejada, substituída aqui), `#migrations` |
| Estudo de referência (não normativo) | não usado (ADR-07) |
| Referência visual externa | Arara (MIT), citada no pedido — só a ideia de formulário + tabela; nada copiado |
| Milestone | `docs/milestones/M2-app-com-interface.md` (pela D1, esta spec entra nela) |

---

## 4. Atores e permissões

| Ator | O que pode | Como o código confere |
| --- | --- | --- |
| usuário | cadastra e apaga pares na seção Dicionário; dita como sempre | nada novo no hook; o formulário é da janela principal |
| processo main | abre o banco, aplica a `0002`, guarda os termos num cache em memória, aplica as trocas ao texto, monta o `prompt` | dono único do banco e do cache; valida todo `dictionary:*` (FR-VOCAB-30) |
| janela principal (renderer) | `dictionary:list`, `dictionary:add`, `dictionary:delete` | remetente = janela principal (FR-UI-33); chaves exatas e tipos (`hasExactKeys`, `main-window-ipc.ts:23`) |
| pílula (renderer) | nada muda | — |
| Groq | recebe o áudio e, com termos, o `prompt` com as formas "escrever" | `groq.ts`; nunca recebe as formas "quando ouvir" |
| app em foco | recebe o texto já corrigido | inserção de hoje (ADR-03) |

---

## 5. Requisitos funcionais

Área `VOCAB` (ver "IDs registrados no SDD"). Origem "pedido" = cabeçalho.

**Tela (janela principal › Dicionário)**

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-VOCAB-02 | QUANDO a pessoa escolhe Dicionário na barra lateral O SISTEMA DEVE mostrar a seção com o formulário ("Quando ouvir", "Escrever", "Adicionar"), o contador de termos e a tabela, sem a marca "em breve" | pedido; revê FR-UI-17 | P1 |
| FR-VOCAB-03 | QUANDO a seção mostra a lista O SISTEMA DEVE listar os termos do mais novo para o mais antigo, uma linha por par, com "quando ouvir", "escrever" e "Apagar", e o contador "N termos" ("1 termo" no singular) | pedido | P1 |
| FR-VOCAB-04 | QUANDO não há termos O SISTEMA DEVE mostrar o contador "0 termos" e um estado vazio com uma frase que explica o par e um exemplo, no lugar da tabela | pedido | P2 |
| FR-VOCAB-05 | QUANDO a pessoa aciona "Adicionar" (ou Enter num dos campos) com os dois campos válidos O SISTEMA DEVE gravar o par, limpar os dois campos, mostrar o termo no topo da tabela, atualizar o contador, anunciar "Termo adicionado" e devolver o foco a "Quando ouvir" | pedido | P1 |
| FR-VOCAB-06 | SE, depois de aparar as pontas, um campo fica vazio, passa de 60 caracteres, tem quebra de linha ou caractere de controle, ou o "quando ouvir" tem algo além de letras, números, espaços e hífens, ou nenhuma letra nem número ENTÃO O SISTEMA DEVE recusar com `invalid` e mostrar a mensagem junto do campo, sem gravar | D9; D5 | P1 |
| FR-VOCAB-07 | SE o "quando ouvir", sem caixa e sem acento, já existe no dicionário ENTÃO O SISTEMA DEVE recusar com `duplicate` e mostrar que já existe um termo para essa forma, sem gravar | §9 unicidade | P1 |
| FR-VOCAB-08 | SE o dicionário já tem 200 termos ENTÃO O SISTEMA DEVE recusar com `limit_reached`; ENQUANTO houver 200 termos a tela DEVE manter "Adicionar" desabilitado com o aviso do limite | D9 | P2 |
| FR-VOCAB-09 | QUANDO a pessoa aciona "Apagar" numa linha O SISTEMA DEVE pedir confirmação na própria linha ("Cancelar" e "Apagar" destrutivo), e `Esc` ou "Cancelar" DEVEM desfazer a confirmação, com o foco de volta no "Apagar" da linha | D10; padrão do Histórico (`main-window.ts:692-733`) | P1 |
| FR-VOCAB-10 | QUANDO a pessoa confirma "Apagar" O SISTEMA DEVE apagar o par do banco, tirá-lo da tabela, atualizar o contador, anunciar "Termo apagado" e pôr o foco no "Apagar" da linha seguinte (ou em "Quando ouvir", se a lista ficou vazia) | pedido | P1 |
| FR-VOCAB-11 | SE o banco local não abriu ENTÃO O SISTEMA DEVE mostrar na seção "Dicionário indisponível — o ditado continua funcionando", com o formulário desabilitado, e os ditados DEVEM seguir sem trocas e sem `prompt` | C4; FR-HIST-16 | P1 |
| FR-VOCAB-12 | SE gravar ou apagar falha no banco ENTÃO O SISTEMA DEVE mostrar a mensagem de falha, manter a tabela e o contador como estavam e registrar `dictionary_write_failed` com o nome do erro | C4 | P1 |
| FR-VOCAB-13 | QUANDO um par é gravado ou apagado com sucesso O SISTEMA DEVE usar o dicionário novo a partir do próximo ditado, sem reiniciar; um ditado já em transcrição usa o dicionário do momento em que a transcrição começou | D13 | P1 |

**Ditado**

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-VOCAB-14 | QUANDO a transcrição volta com texto e há termos no dicionário O SISTEMA DEVE aplicar o dicionário ao texto depois dos comandos de pontuação e antes do `Refiner` | D4; `session.ts:296-297` | P1 |
| FR-VOCAB-15 | QUANDO compara o texto com os termos O SISTEMA DEVE ignorar caixa e acento, exigir palavra inteira (a frase não pode começar nem terminar colada a letra ou número de qualquer escrita) e, onde dois termos casam no mesmo ponto, escolher o de mais palavras e, no empate, o de mais caracteres | D5 | P1 |
| FR-VOCAB-16 | QUANDO aplica o dicionário O SISTEMA DEVE percorrer o texto uma vez, da esquerda para a direita, sem examinar de novo o trecho já trocado (um "escrever" nunca dispara outro termo) | D5 | P1 |
| FR-VOCAB-17 | QUANDO o "quando ouvir" tem mais de uma palavra O SISTEMA DEVE aceitar entre elas, no texto, espaço, hífen ou uma vírgula seguida de espaço, e nunca `.` `?` `!` `:` `;` nem quebra de linha; a pontuação antes e depois da frase fica como está | D5 | P1 |
| FR-VOCAB-18 | QUANDO um termo casa O SISTEMA DEVE trocar a frase pelo "escrever" exatamente como gravado (caixa, acento e sinais), sem mexer em nenhum outro caractere do texto; QUANDO nenhum termo casa ou o dicionário está vazio O SISTEMA DEVE devolver o texto idêntico, caractere a caractere | D5; C3 | P1 |
| FR-VOCAB-19 | SE o passo do dicionário lançar uma exceção ENTÃO O SISTEMA DEVE seguir com o texto que entrou nele (já com os comandos de pontuação) e registrar `dictionary_failed` com o nome do erro, sem o texto e sem erro na pílula | C3, C4; padrão de `applyTextCommands` (`session.ts:338-347`) | P1 |
| FR-VOCAB-20 | QUANDO um ditado termina com texto O SISTEMA DEVE gravar no `dictation_done` os campos `dictionary` (trocas feitas, 0 sem termos ou sem casamento) e `prompt_terms` (termos enviados no `prompt`, 0 sem `prompt`) | §2.1 | P2 |
| FR-VOCAB-21 | QUANDO o ditado é inserido O SISTEMA DEVE gravar no histórico o texto **já corrigido** — o mesmo que foi colado | D14; FR-HIST-01 | P1 |

**`prompt` da transcrição**

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-VOCAB-22 | QUANDO há ao menos um termo O SISTEMA DEVE mandar na transcrição final o campo `prompt` com as formas "escrever" distintas, cada uma inteira, escolhidas do termo mais novo para o mais antigo enquanto couberem no orçamento (400 caracteres; HIPÓTESE dimensionada na T2), pulando a que não cabe, e escritas na ordem inversa — a mais nova no **fim**, a ponta que o Whisper mantém se cortar (§1.5) —, separadas por `, ` | FR-VOCAB-01; D6 | P1 |
| FR-VOCAB-23 | QUANDO o dicionário está vazio, ou o `prompt` foi desligado pela FR-VOCAB-24 O SISTEMA DEVE fazer a chamada à Groq exatamente como hoje, sem o campo `prompt` | ADR-04; C3 | P1 |
| FR-VOCAB-24 | SE a Groq responde `400` a uma transcrição final enviada com `prompt` ENTÃO O SISTEMA DEVE refazer a mesma transcrição uma vez sem `prompt`; SE a refeita volta sem erro ENTÃO O SISTEMA DEVE deixar de mandar o `prompt` até o app reiniciar e registrar `dictionary_prompt_refused`; SE a refeita também falha ENTÃO o ditado falha como hoje e o `prompt` continua ligado | D6; §1.5; C3 | P1 |
| FR-VOCAB-25 | QUANDO o `prompt` tem dois termos ou mais e o texto devolvido, sem caixa, acento e pontuação, é igual ao `prompt` nas mesmas condições O SISTEMA DEVE tratar o ditado como sem fala (sessão termina em silêncio, como `no_speech`) | §1.5 eco; C3 | P2 |
| FR-VOCAB-26 | ENQUANTO a legenda ao vivo pede prévias O SISTEMA DEVE mandá-las sem `prompt` e sem aplicar o dicionário | D7; ADR-14 | P2 |
| FR-VOCAB-27 | QUANDO registra qualquer evento ligado ao dicionário O SISTEMA DEVE gravar só números, códigos e nomes de erro — nunca o "quando ouvir", o "escrever", o `prompt` ou um trecho deles | C1 | P1 |

**Dados e contrato**

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-VOCAB-28 | QUANDO o app abre O SISTEMA DEVE aplicar a migration `0002_dictionary` junto com as do histórico, carregar os termos para a memória e registrar `dictionary_ready` com `terms` e `prompt_terms` | §9; FR-HIST-27 | P1 |
| FR-VOCAB-29 | QUANDO a retenção do histórico purga, está em "Nunca guardar" ou a pessoa usa "Apagar tudo" no Histórico O SISTEMA DEVE manter o dicionário intacto | §1.4 | P1 |
| FR-VOCAB-30 | QUANDO chega um `dictionary:*` O SISTEMA DEVE aceitar só da janela principal, com as chaves e os tipos exatos do §10, e recusar o resto com `ipc_rejected`, sem tocar no banco | NFR-05; padrão de `history/ipc.ts` | P1 |

### 5.1 Requisitos existentes revistos

| FR | Muda para |
| --- | --- |
| FR-UI-17 (janela-principal) | o item Dicionário perde o "em breve" e a seção passa a ser a desta spec (FR-VOCAB-02…12); o texto `dictionarySoon` sai do `strings.ts` |
| FR-VOCAB-01 (PRD, SDD §4.3) | decomposto nos FR-VOCAB-02…30; o "e na limpeza" continua planejado com o FR-CLEAN-01 |

### 5.2 Casos de borda

- **Toque acidental, sem chave, sem rede, limite da Groq, microfone, `.env`, 5 min, `Esc`:** acontecem antes do passo
  novo e não mudam. Exceção: com `prompt`, um `400` é tratado pela FR-VOCAB-24.
- **Sem fala / alucinação:** o filtro de hoje (BR-006) roda antes; o eco do `prompt` inteiro é a FR-VOCAB-25.
- **Colagem bloqueada (BR-009):** o texto corrigido vai ao clipboard, como hoje.
- **Foco muda durante a transcrição (RISK-006):** igual a hoje.
- **Termo que contém palavra de comando** ("dois pontos zero" → "2.0") com a pontuação por voz ligada: os comandos
  rodam antes e podem trocar a palavra, e o termo deixa de casar (RISK-076). Fora de escopo resolver; a ajuda da tela
  não promete.
- **"Quando ouvir" igual ao "escrever" a menos da caixa** ("kubernetes" → "Kubernetes"): permitido — corrige a caixa e
  alimenta o `prompt`.
- **Sinal no "quando ouvir"** ("c++", ".net"): recusado (FR-VOCAB-06) — a chave sem sinais casaria qualquer "c" ou "net"
  solto, e "c++" viraria "C++++"; o sinal vai no "escrever" ("c mais mais" → "C++").
- **Dois pares com o mesmo "escrever"** ("vê esse code" e "vs code" → "VS Code"): permitido; o `prompt` leva "VS Code"
  uma vez (FR-VOCAB-22).
- **"Escrever" de um par igual ao "quando ouvir" de outro:** sem cadeia (FR-VOCAB-16).
- **Termo no início da frase com "escrever" em minúscula** ("kubectl"): fica minúsculo (D5).
- **Idioma diferente de `pt`:** o dicionário vale do mesmo jeito; o `prompt` também (são nomes).
- **Janela principal aberta durante um ditado:** gravar um par no meio da transcrição não muda aquele ditado
  (FR-VOCAB-13).
- **Banco somente leitura ou disco cheio:** FR-VOCAB-12.
- **Banco apagado à mão** (`Remove-Item … touch-speaker.db*`, `docs/DATABASE.md`): apaga também o dicionário (§16).
- **App anterior aberto com o banco novo:** RISK-070.

---

## 6. Requisitos não-funcionais

| Categoria | Requisito (com limiar) | Como se verifica |
| --- | --- | --- |
| Performance — passo do dicionário | **< 5 ms** para um texto de 6 000 caracteres com 200 termos, no PC do Victor; o NFR-01 não muda | medida à mão na T8; o teste (TEST-043) afirma mediana de 50 execuções **< 25 ms**, folga para o CI do release (mesma regra do TEST-030) |
| Performance — caminho do ditado | nenhuma leitura de banco entre soltar a tecla e colar: termos e `prompt` vêm do cache em memória, recalculado só em gravação ou exclusão | review + TEST-046 (fake de banco que falha se for lido durante o ditado) |
| Latência da Groq com `prompt` | `transcribe_ms` p50 com `prompt` ≤ p50 sem `prompt` + 150 ms, em 10 + 10 ditados iguais (HIPÓTESE: o `prompt` quase não pesa) | V-DIC-12, `transcribe_ms` do `main.log` |
| Abertura | a `0002` e a carga de 200 termos somam **≤ 50 ms** ao `open_ms` do `history_ready` | V-DIC-11 (`history_ready.open_ms` antes e depois) |
| Tela | `dictionary:list`, `add` e `delete` respondem em **≤ 100 ms** com 200 termos | V-DIC-6, DevTools (Performance) |
| Tamanho do `prompt` | **≤ orçamento**, sempre (400 caracteres na proposta; HIPÓTESE ajustada pela T2) | TEST-042 |
| Consumo em repouso | NFR-03 inalterado: o cache tem no máximo 200 × 2 × 60 caracteres (~50 KB) | review |
| Privacidade (C1) | termos só no banco local e no `prompt` da transcrição final; nunca no log, no `config.json` nem nas prévias; testes só com termos sintéticos | review do `logger`; V-DIC-10 (`Select-String` de um termo no `main.log`) |
| Segurança Electron | três canais novos, validados no main (remetente, chaves exatas, tipos, tamanhos); preload expõe só as três funções; CSP intacta (NFR-05) | TEST-044 |
| Foco (C2) | N/A — a pílula não muda; a janela principal só recebe foco quando a pessoa a abre | — |
| Acessibilidade | campos com rótulo associado; tabela com cabeçalhos de coluna; contador e anúncios ("Termo adicionado", "Termo apagado", erros) por região `aria-live="polite"`; tudo por teclado; confirmação de "Apagar" no padrão do Histórico; contraste dos tokens (≥ 4,5:1) | V-DIC-5 com Narrador |
| Observabilidade | `dictionary_ready`, `dictionary_added`, `dictionary_deleted`, `dictionary_rejected`, `dictionary_write_failed`, `dictionary_failed`, `dictionary_prompt_refused`; `dictation_done.dictionary` e `.prompt_terms` (§10) | review |
| Degradação | banco indisponível → seção desabilitada e ditado sem dicionário (FR-VOCAB-11); exceção no passo → texto sem dicionário (FR-VOCAB-19); `400` ao `prompt` → ditado refeito sem `prompt` (FR-VOCAB-24); o app nunca fecha | TEST-045, TEST-046 |
| i18n | N/A — produto em pt-BR; textos em `strings.ts`; o dicionário em si aceita qualquer escrita | — |
| Fuso horário | N/A — a tela não mostra data; `created_at` em ISO-8601 UTC só ordena | — |

---

## 7. Telas e estados

**Onde monta:** janela principal, seção Dicionário (`frontend/src/renderer/main-window/index.html:300-306`, que hoje
só tem título e aviso; lógica em `main-window.ts`; tipos em `renderer/main-window/global.d.ts`; textos em
`frontend/src/main/strings.ts`, entregues por `app:get-strings`). Cores, espaçamento e componentes de `tokens.css` e do
`docs/DESIGN.md` — campos e botões no estilo dos de Configurações, linhas no estilo das entradas do Histórico.
**Onde NÃO aparece:** a pílula, a bandeja, o Início, Configurações.

| Estado da seção | O que aparece |
| --- | --- |
| carregando | o formulário desabilitado e "Carregando o dicionário…" (só se a resposta passar de ~200 ms, como o Histórico) |
| vazio | formulário ativo, contador "0 termos" e o estado vazio (FR-VOCAB-04) |
| com termos | formulário, contador "N termos" e a tabela, do mais novo para o mais antigo (FR-VOCAB-03) |
| erro no campo | mensagem junto do campo (`invalid`, `duplicate`), o valor digitado continua lá (FR-VOCAB-06, 07) |
| limite | "Adicionar" desabilitado e "Limite de 200 termos — apague um para adicionar outro" (FR-VOCAB-08) |
| confirmando "Apagar" | na linha: "Cancelar" e "Apagar" destrutivo (FR-VOCAB-09) |
| falha ao gravar ou apagar | "Não foi possível concluir — tente de novo" (o texto `failed` do Histórico), tabela como estava (FR-VOCAB-12) |
| indisponível | "Dicionário indisponível — o ditado continua funcionando", formulário desabilitado, sem tabela (FR-VOCAB-11) |

| Estado da pílula | O que aparece |
| --- | --- |
| `hidden`, `listening`, `transcribing`, `notice`, `error` | **inalterados** — o eco descartado (FR-VOCAB-25) termina como `no_speech`, em silêncio; o `400` refeito sem `prompt` (FR-VOCAB-24) só demora mais naquele ditado |

**Interação:** mouse e teclado na janela principal. Tab: "Quando ouvir" → "Escrever" → "Adicionar" → "Apagar" de cada
linha. Enter num campo = "Adicionar". `Esc` só desfaz uma confirmação aberta (nunca apaga nada, como no Histórico).

### 7.1 Wireframe — diagrama 1 de 4

Estado principal (com termos) e o de confirmação na linha:

```text
┌─ Touch Speaker ──────────────────────────────────────────────────────────────────┐
│ ┌────────────┐  Dicionário                                                       │
│ │ Início     │  Ensine o app a escrever nomes e termos do seu jeito. Os termos   │
│ │ Histórico  │  também vão para a Groq, junto com o áudio, para ajudar o         │
│ │▌Dicionário │  reconhecimento.                                    ← ajuda (D8)  │
│ │ Config.    │                                                                   │
│ └────────────┘  Quando ouvir              Escrever                               │
│                 ┌──────────────────────┐  ┌──────────────────────┐ [ Adicionar ] │
│                 │ vê esse code         │  │ VS Code              │               │
│                 └──────────────────────┘  └──────────────────────┘               │
│                 (mensagem de erro do campo aparece aqui)                         │
│                                                                                  │
│                 3 termos                                         ← contador      │
│                 ┌────────────────────────┬────────────────────────┬────────────┐ │
│                 │ Quando ouvir           │ Escrever               │            │ │
│                 ├────────────────────────┼────────────────────────┼────────────┤ │
│                 │ uísper                 │ Whisper                │  [Apagar]  │ │
│                 │ vê esse code           │ VS Code                │  [Apagar]  │ │
│                 │ groque                 │ Groq                   │  [Apagar]  │ │
│                 └────────────────────────┴────────────────────────┴────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────┘

confirmando na linha:   │ vê esse code │ VS Code │ [Cancelar] [Apagar ▮destrutivo] │
vazio:      0 termos + "Nenhum termo ainda. Ex.: quando ouvir "vê esse code", escrever "VS Code"."
indisponível: "Dicionário indisponível — o ditado continua funcionando" e o formulário desabilitado
```

Mesmo layout nos dois temas, nas duas plataformas e com a barra lateral recolhida; na janela estreita, os dois campos
empilham e o botão vai para baixo deles. Textos finais no `strings.ts` (T6).

---

## 8. Arquitetura — onde isso encaixa

**Lados envolvidos:** processo main (módulos novos em `frontend/src/main/dictionary/`; `session.ts`, `index.ts`,
`transcribe/groq.ts`, `transcribe/transcriber.ts`, `strings.ts`, `main-window-ipc.ts`), migration
`database/local/0002_dictionary.sql`, preload `frontend/src/preload/main-window.ts`, tipos `shared/ipc.ts` e o renderer
da janela principal. Canal novo mexe nos três arquivos que mudam juntos: `shared/ipc.ts`, `preload/main-window.ts` e
`renderer/main-window/global.d.ts`. Nada na pílula.

**Componentes:**

| Módulo | O que faz | Puro? |
| --- | --- | --- |
| `dictionary/match.ts` | `applyDictionary(text, terms) → { text, replaced }` (FR-VOCAB-14…18); chave de comparação = `normalizeForSearch` de `history/search.ts:8-15`, reusada | sim, sem `electron` |
| `dictionary/prompt.ts` | `buildPrompt(terms) → { prompt, terms }` (FR-VOCAB-22) e `isPromptEcho(text, prompt)` (FR-VOCAB-25) | sim |
| `dictionary/store.ts` | SQL de `dictionary_terms` sobre a **mesma** conexão aberta por `history/store.ts` (recebe o `DatabaseSync`, só pelos tipos) | não |
| `dictionary/ipc.ts` | validadores dos três canais (FR-VOCAB-30), no padrão de `history/ipc.ts` | sim |
| `dictionary/service.ts` | dono do cache em memória: carrega na abertura, grava/apaga e troca o retrato (termos, `prompt`, `apply`); expõe `current()` e `refusePrompt()` | não |

O banco continua um só e aberto num lugar só. **Implementado (T3):** `openSqliteHistory` devolve também o acesso ao
dicionário (`HistoryStore.dictionary`, um `SqliteDictionaryStore` sobre a mesma conexão, criado só com o banco na
versão 2 ou mais), e o `index.ts` o entrega ao `DictionaryService`; a regra "só os arquivos do banco local tocam o
driver" vale para `history/store.ts`, `history/migrations.ts` e `dictionary/store.ts` (§16, `docs/DATABASE.md`).

**Onde o passo entra (D4):** `SessionDeps` ganha `dictionary?: DictionaryPort` — `{ current(): DictionarySnapshot | null; refusePrompt(): void }`,
com `DictionarySnapshot = { prompt: string | null; promptTerms: number; apply(text): { text, replaced } }`, um retrato
imutável que o serviço troca inteiro a cada gravação ou exclusão. Na sessão, em `onRecorderResult`:

1. pega `current()` uma vez no começo da transcrição e usa esse retrato no ditado inteiro (FR-VOCAB-13);
2. `transcribe(..., { language, speechEndMs, prompt })` — `prompt` só quando não é `null` (FR-VOCAB-23);
3. resultado `error` com `status: 400` e `prompt` enviado → uma nova chamada sem `prompt`; se ela volta sem erro,
   `refusePrompt()` e log `dictionary_prompt_refused`; se volta com erro, ele segue como hoje (FR-VOCAB-24);
4. texto igual ao eco do `prompt` → `finishEmpty` (FR-VOCAB-25);
5. `applyTextCommands` (como hoje) → **`applyDictionary`** com `try` próprio (FR-VOCAB-19) → `refine` → inserir →
   `dictation_done` com `dictionary` e `prompt_terms` → histórico com o texto corrigido (FR-VOCAB-20, 21).

Ausente (`dictionary` indisponível) → hoje: sem `prompt`, sem troca, contagens 0.

**Por que não dentro do `textCommands` nem como `Refiner`:** o `textCommands` é escolhido na abertura e só com `pt`
(`voice-commands.ts:246-250`); o dicionário vale em qualquer idioma e muda sem reiniciar. Como `Refiner`, perderia a
contagem e mexeria no encaixe da ADR-05 — os mesmos motivos da D10 da `pontuacao-por-voz`.

**`Transcriber`:** `TranscribeOptions` ganha `prompt?: string`; o `GroqTranscriber` faz `form.append('prompt', …)` só
com string não vazia. A `LiveCaptionController` não passa `prompt` (`live-caption.ts:263`, FR-VOCAB-26, D7).

**Provedor externo?** O mesmo (Groq), com um campo a mais; `docs/INTEGRATION.md` e `docs/API.md` mudam (§16).

**Estado:** o cache é do `DictionaryService` no main; a sessão só o lê por função. Nada de estado do ditado fora do
`SessionController`.

**Configuração:** nenhum campo novo no `config.json` (D11: sem interruptor).

```text
tecla → uiohook → HotkeyController → SessionController → recorder:start → pílula grava
      → recorder:result → [novo] retrato do dicionário (current) → GroqTranscriber (prompt se houver termos)
      → filtros (BR-006) + [novo] eco do prompt → applyVoiceCommands (se ligado e pt)
      → [novo] applyDictionary → Refiner (identidade) → TextInserter → app em foco
      → dictation_done (chars, commands, dictionary, prompt_terms) → histórico (texto corrigido) → pill:state hidden

janela principal › Dicionário → dictionary:add / delete → DictionaryService → dictionary_terms (SQLite)
      → cache em memória recalculado → próximo ditado
```

### 8.1 UML de sequência — diagrama 2 de 4

**Ditado com termos:**

```mermaid
sequenceDiagram
    actor U as Usuario
    participant M as Main - SessionController
    participant D as DictionaryService - cache em memoria
    participant P as Pilula
    participant G as Groq
    participant A as App em foco

    U->>M: solta a tecla depois de falar abre o ve esse code
    M->>P: recorder:stop + pill:state transcribing
    P->>M: recorder:result - audio
    M->>D: current() - retrato do dicionario
    alt dicionario indisponivel ou vazio
        D-->>M: null ou retrato sem prompt
        M->>G: POST transcriptions como hoje, sem prompt
    else com termos
        D-->>M: retrato com prompt Groq, Whisper, VS Code - mais novo no fim
        M->>G: POST transcriptions com prompt
        alt Groq responde 400
            G-->>M: 400
            M->>G: POST transcriptions sem prompt
            alt refeita sem erro
                M->>D: refusePrompt()
                M->>M: log dictionary_prompt_refused
            end
        end
    end
    alt erro ou sem fala ou eco do prompt
        G-->>M: erro ou texto descartado
        M->>P: pill:state error ou hidden
    else texto valido
        G-->>M: Abre o ve esse code.
        M->>M: comandos de pontuacao, se ligados e pt
        M->>M: retrato.apply(texto)
        alt sucesso
            M->>M: Abre o VS Code. + replaced 1
        else excecao
            M->>M: log dictionary_failed - nome - e segue com o texto de entrada
        end
        M->>M: Refiner identidade
        M->>A: clipboard + Ctrl+V
        M->>P: pill:state hidden
        M->>M: log dictation_done com dictionary e prompt_terms, historico com o texto corrigido
    end
```

**Tela — adicionar e apagar:**

```mermaid
sequenceDiagram
    actor U as Usuario
    participant W as Janela principal
    participant M as Main - ipc
    participant D as DictionaryService
    participant B as SQLite - dictionary_terms

    U->>W: preenche os dois campos e Adicionar
    W->>M: dictionary:add heard, written
    alt remetente, chaves ou tipos errados
        M->>M: log ipc_rejected, nada gravado
    else payload valido
        M->>D: add
        alt invalido, duplicado ou limite
            D-->>W: ok false + code
            D->>D: log dictionary_rejected - code
        else banco indisponivel
            D-->>W: ok false + unavailable
        else grava
            D->>B: INSERT na transacao, conferindo o limite de 200
            alt falha de escrita
                B-->>D: erro
                D-->>W: ok false + write_failed
                D->>D: log dictionary_write_failed - nome
            else ok
                B-->>D: ok
                D->>D: recalcula termos e prompt
                D-->>W: ok true + termo + count
                D->>D: log dictionary_added - terms
            end
        end
    end
    U->>W: Apagar e confirma na linha
    W->>M: dictionary:delete id
    M->>D: delete
    D->>B: DELETE + checkpoint do WAL
    D-->>W: ok true + count, ou ok false + not_found, unavailable, write_failed
```

---

## 9. Modelo de dados

**Onde vive:** SQLite local, o mesmo `touch-speaker.db` do histórico (D2), numa tabela nova criada pela migration
`database/local/0002_dictionary.sql`. Nenhum campo novo no `config.json`.

**Muda o formato de dado persistido?** **sim** — tabela nova, `schema_migrations` passa a 2. Pelo
`docs/templates/README.md`, isso pede a spec de migração companheira (`dicionario-dados-v1`, modo leve: cria tabela,
não transforma dado existente — D3, T1). O desenho dela está aqui e no §15.

**Migration (no código em 14/dez/2026, `database/local/0002_dictionary.sql`):**

```sql
-- 0002_dictionary — o dicionário pessoal (spec dicionario-pessoal §9, spec dicionario-dados-v1).
-- Pares "quando ouvir" → "escrever" digitados pela pessoa. Nunca áudio, nunca texto ditado.
-- Os limites (60 caracteres, 200 termos) ficam no main, não aqui: migration aplicada não muda (D9).
-- Aplicada por frontend/src/main/history/migrations.ts numa transação; nunca editada depois de aplicada.
CREATE TABLE dictionary_terms (
  id          TEXT PRIMARY KEY,                                          -- UUID v4
  heard       TEXT NOT NULL CHECK (length(heard) > 0),                    -- "quando ouvir", como digitado (aparado)
  heard_key   TEXT NOT NULL UNIQUE CHECK (length(heard_key) > 0),        -- normalizeForSearch(heard)
  written     TEXT NOT NULL CHECK (length(written) > 0),                  -- "escrever", como digitado (aparado)
  created_at  TEXT NOT NULL                                              -- ISO-8601 UTC, com ms
);
```

| Onde | Coluna | Tipo | Default | Faixa válida e o que acontece se for inválido |
| --- | --- | --- | --- | --- |
| `dictionary_terms` | `id` | `TEXT PRIMARY KEY` | gerado pelo main (`randomUUID`) | UUID v4; o `dictionary:delete` só aceita esse formato (`history/ipc.ts:15`) |
| `dictionary_terms` | `heard` | `TEXT NOT NULL` | — | 1 a 60 caracteres depois de aparar, só letras, números, espaços e hífens (D5), conferido pelo main, que responde `invalid` antes do SQL; o `CHECK` só barra o vazio, para o limite poder mudar sem migration nova |
| `dictionary_terms` | `heard_key` | `TEXT NOT NULL UNIQUE` | — | `normalizeForSearch(heard)` não vazio (ao menos uma letra ou número); repetido → `duplicate`. Como o "quando ouvir" só tem letras, números, espaços e hífens, a chave não perde sinal nenhum (o hífen vira espaço, como no casamento — FR-VOCAB-17) |
| `dictionary_terms` | `written` | `TEXT NOT NULL` | — | 1 a 60 caracteres depois de aparar, sem controle nem quebra, conferido pelo main; qualquer letra, número ou sinal (".NET", "C#"); o `CHECK` só barra o vazio |
| `dictionary_terms` | `created_at` | `TEXT NOT NULL` | `Date.toISOString()` | ordena a tabela e o `prompt` (mais novo primeiro) |

- **Por que não o desenho planejado** (`docs/DATABASE.md:279-291`): o pedido é um par, não um termo; `source`
  `learned` é não-objetivo (§2); `use_count` seria uma escrita por ditado (§2); `COLLATE NOCASE` só ignora caixa ASCII,
  não acento — daí a coluna `heard_key`, que também deixa a unicidade e o casamento usarem a mesma normalização.
- **Contagem de caracteres:** o main conta pontos de código (`[...s].length`), a mesma medida do `length()` do SQLite,
  não o `.length` do JavaScript.
- **Índices:** nenhum além do `UNIQUE` de `heard_key` (que o SQLite indexa). A lista e o cache leem as até 200 linhas
  de uma vez, `ORDER BY created_at DESC, id DESC` — índice não compensa.
- **Unicidade / idempotência:** `heard_key UNIQUE`; o limite de 200 é conferido pelo main dentro da transação do
  `INSERT` (`BEGIN IMMEDIATE`, `COUNT(*)`, `INSERT`, `COMMIT`), o que impede passar de 200 com dois cliques rápidos.
- **Retenção:** nenhuma — o par vive até a pessoa apagar (ou apagar o banco à mão). A retenção do histórico não se
  aplica (FR-VOCAB-29).
- **Exclusão:** `DELETE` + `PRAGMA wal_checkpoint(TRUNCATE)`, com o `secure_delete=ON` de hoje (`docs/DATABASE.md`,
  `touch-speaker.db`) — o termo apagado não fica legível no arquivo.
- **Privacidade:** o banco já guarda texto ditado; os termos podem ter nomes de pessoas e clientes, guardados em texto
  puro sob a proteção da conta do sistema, como o histórico (RISK-030, RISK-074). Nunca no log.

### 9.1 ER — diagrama 3 de 4

```mermaid
erDiagram
    DICTIONARY_TERMS {
        string id PK
        string heard
        string heard_key UK
        string written
        string created_at
    }
    DICTATIONS {
        string id PK
        string created_at
        string text
        int audio_ms
        string status
    }
    SCHEMA_MIGRATIONS {
        int version PK
        string applied_at
    }
    CONFIG_JSON {
        string language
        boolean voiceCommands
        int history_retentionDays
    }
    DICTIONARY_TERMS ||--o{ DICTATIONS : "as trocas decidem o texto gravado, sem chave estrangeira"
    SCHEMA_MIGRATIONS ||--|| DICTIONARY_TERMS : "versao 2 cria a tabela"
    CONFIG_JSON ||--o{ DICTATIONS : "retencao purga so dictations"
```

`DICTIONARY_TERMS` é a única entidade nova (marcada aqui em texto: o mermaid não aceita comentário dentro da entidade).
Sem chave estrangeira entre as tabelas: `dictations.text` guarda o resultado já trocado, não uma referência ao termo.
`history.retentionDays` não alcança o dicionário; `language` e `voiceCommands` são lidos, não mudam.

---

## 10. Contrato

**Canais IPC** (janela principal → main, `ipcRenderer.invoke`; sem `sessionId`, porque não pertencem a uma sessão —
como `settings:*` e `history:*`). Nomes no padrão de `history:*` (D12).

| Canal | Payload | Resposta | Validação no main |
| --- | --- | --- | --- |
| `dictionary:list` | nenhum | `{ status: 'ok' \| 'unavailable', terms: DictionaryTerm[], max: 200 }`, `DictionaryTerm = { id, heard, written }`, mais novo primeiro | nenhum argumento (`isEmptyPayload`, como `history:stats`) |
| `dictionary:add` | `{ heard: string, written: string }` | `{ ok: true, term: DictionaryTerm, count: number }` ou `{ ok: false, code: 'invalid' \| 'duplicate' \| 'limit_reached' \| 'unavailable' \| 'write_failed', field?: 'heard' \| 'written' }` | chaves exatas, duas strings de até 200 unidades cada (acima disso, `ipc_rejected`); aparar, contar e conferir as regras da FR-VOCAB-06 no serviço, com resposta `invalid` e o `field` |
| `dictionary:delete` | `{ id: string }` | `{ ok: true, count: number }` ou `{ ok: false, code: 'not_found' \| 'unavailable' \| 'write_failed' }` | uma chave, UUID v4 (como `asHistoryIdInput`, `history/ipc.ts:80-85`) |

Remetente: só a janela principal (FR-UI-33). Os três canais entram em `Channel` (`shared/ipc.ts:20-54`), no preload
(`window.touchSpeakerApp.dictionary.list/add/delete`) e no `global.d.ts`. Sem canal de aviso (`dictionary:changed`):
só a própria janela muda o dicionário.

**HTTP (Groq)** — a chamada de hoje, com um campo opcional:

| Método | URL | Campo novo | Quando |
| --- | --- | --- | --- |
| `POST` | `https://api.groq.com/openai/v1/audio/transcriptions` | `prompt`: as formas "escrever", `, ` entre elas, a mais nova no fim, dentro do orçamento (400 caracteres, T2) | só na transcrição final e só com termos; nunca nas prévias da legenda |

**Códigos de erro:** nenhum código novo na `ErrorCode` (a pílula não ganha mensagem). Os `code` dos canais acima são
respostas da tela, com textos em `strings.ts`.

**Eventos de log:**

| Evento | Nível | Campos |
| --- | --- | --- |
| `dictionary_ready` (novo) | info | `terms`, `prompt_terms` |
| `dictionary_unavailable` (novo, na implementação) | warn | `name` — o banco abriu, mas a leitura dos termos falhou na abertura; a seção fica indisponível e o ditado segue sem dicionário (FR-VOCAB-11) |
| `dictionary_added` (novo) | info | `terms` (total depois) |
| `dictionary_deleted` (novo) | info | `terms` (total depois) |
| `dictionary_rejected` (novo) | info | `code` (`invalid`, `duplicate`, `limit_reached`) |
| `dictionary_write_failed` (novo) | warn | `name` |
| `dictionary_failed` (novo) | warn | `session` (8 caracteres), `name` |
| `dictionary_prompt_refused` (novo) | warn | `session` |
| `dictation_done` (existente) | info | + `dictionary`, `prompt_terms` (inteiros ≥ 0) |

**Efeitos colaterais:** o `prompt` sai da máquina a cada transcrição final com termos (C1, D8).

**Compatibilidade:** renderer, preload e main mudam juntos. O banco migrado para a versão 2, aberto por um app anterior,
cai em `schema_too_new`: histórico indisponível, ditado normal (RISK-070, §15).

---

## 11. Fluxo ponta a ponta

```text
1. abertura: banco abre → migrations (0001, 0002) → dictionary_ready → cache em memória
2. tela: a pessoa adiciona ou apaga um par → dictionary:add/delete → banco → cache recalculado
3. ditado: tecla, fala, solta (inalterado)
4. main lê o prompt do cache → Groq (com prompt se houver termos; 400 → refaz sem e desliga o prompt)
5. filtros + eco do prompt → comandos de pontuação (se ligados e pt) → dicionário → Refiner → insere
6. pílula some (ou "texto copiado"); log com dictionary e prompt_terms; histórico com o texto corrigido
```

### 11.1 Fluxograma — diagrama 4 de 4

Três entradas: a abertura do app, a tela e o ditado.

```mermaid
flowchart TD
    O[App abre] --> O1{Banco abriu e migrou ate a 0002? FR-VOCAB-28}
    O1 -- nao --> O2[Dicionario indisponivel, ditado sem dicionario - FR-VOCAB-11]
    O1 -- sim --> O3[Termos no cache, log dictionary_ready - FR-VOCAB-28]

    S[Janela principal, Dicionario] --> S0{Banco disponivel?}
    S0 -- nao --> S1[/Secao indisponivel, formulario desabilitado - FR-VOCAB-11/]
    S0 -- sim --> S2{Ha termos?}
    S2 -- nao --> S3[/Estado vazio, 0 termos - FR-VOCAB-02, 04/]
    S2 -- sim --> S4[/Tabela do mais novo ao mais antigo, N termos - FR-VOCAB-02, 03/]
    S3 --> T[Adicionar ou Apagar]
    S4 --> T
    T -- Adicionar --> V0{IPC valido? FR-VOCAB-30}
    V0 -- nao --> V9[Ignorado, ipc_rejected]
    V0 -- sim --> V1{Campos validos? FR-VOCAB-06}
    V1 -- nao --> V2[/Mensagem no campo, nada gravado/]
    V1 -- sim --> V3{Ja existe a forma ouvida? FR-VOCAB-07}
    V3 -- sim --> V2
    V3 -- nao --> V4{Menos de 200 termos? FR-VOCAB-08}
    V4 -- nao --> V5[/Aviso do limite, Adicionar desabilitado/]
    V4 -- sim --> W{Gravou no banco?}
    W -- nao --> W1[/Falha, tabela como estava, dictionary_write_failed - FR-VOCAB-12/]
    W -- sim --> W2[/Termo no topo, contador, foco em Quando ouvir - FR-VOCAB-05/]
    T -- Apagar --> X1[/Confirmacao na linha - FR-VOCAB-09/]
    X1 -- Esc ou Cancelar --> S4
    X1 -- Apagar --> X2{IPC valido e apagou? FR-VOCAB-30}
    X2 -- nao --> W1
    X2 -- sim --> X3[/Linha some, contador, foco na seguinte - FR-VOCAB-10/]
    W2 --> C[Cache recalculado, vale no proximo ditado - FR-VOCAB-13]
    X3 --> C

    A[Tecla, fala e solta] --> P{Ha prompt no cache? FR-VOCAB-22, 23}
    P -- nao --> G0[Groq como hoje, sem prompt]
    P -- sim --> G1[Groq com prompt, mais novo no fim, dentro do orcamento]
    G1 --> R{Groq respondeu 400? FR-VOCAB-24}
    R -- sim --> R1[Refaz uma vez sem prompt]
    R1 --> R2{Refeita voltou sem erro?}
    R2 -- nao --> E1
    R2 -- sim --> R3[Log dictionary_prompt_refused, prompt desligado ate reiniciar] --> E
    R -- nao --> E
    G0 --> E{Texto valido?}
    E -- erro --> E1[/Pilula: erro como hoje/]
    E -- sem fala --> E2[/Descartado em silencio/]
    E -- texto --> EC{Texto e eco do prompt inteiro? FR-VOCAB-25}
    EC -- sim --> E2
    EC -- nao --> VC[Comandos de pontuacao se ligados e pt]
    VC --> DD{Ha termos? FR-VOCAB-14}
    DD -- nao --> RF
    DD -- sim --> DX{Passo terminou sem excecao? FR-VOCAB-19}
    DX -- nao --> DX1[Log dictionary_failed, segue com o texto de entrada] --> RF
    DX -- sim --> DM{Algum termo casou? FR-VOCAB-15, 16, 17}
    DM -- nao --> DM1[Texto identico - FR-VOCAB-18] --> RF
    DM -- sim --> DM2[Troca pelo escrever literal - FR-VOCAB-18] --> RF
    RF[Refiner identidade] --> K{Colagem permitida?}
    K -- nao --> K1[/Pilula: texto copiado/]
    K -- sim --> K2[/Texto corrigido no cursor/]
    K1 --> L[dictation_done com dictionary e prompt_terms, so numeros - FR-VOCAB-20, 27]
    K2 --> L
    L --> H[Historico com o texto corrigido - FR-VOCAB-21]

    PV[Legenda ao vivo pede previa] --> PV1[Sem prompt e sem dicionario - FR-VOCAB-26]
    HR[Retencao purga, Nunca guardar ou Apagar tudo] --> HR1[So dictations, dicionario intacto - FR-VOCAB-29]
```

Conferência nos dois sentidos: FR-VOCAB-02…30 aparecem em ao menos um ramo; todo ramo tem FR ou é comportamento de hoje
("erro como hoje", "colagem permitida").

---

## 12. Alternativas consideradas

| Alternativa | Por que foi rejeitada |
| --- | --- |
| Guardar os pares no `config.json` (um array `dictionary`) | o `config.json` é de preferências, editável à mão, lido uma vez na abertura e regravado inteiro pela fila de gravadores; 200 pares de conteúdo pessoal ali iriam para a pasta Roaming e para qualquer cópia de configuração. Ganharia rollback sem atrito (campo desconhecido é preservado) — é a vantagem que se perde (RISK-070). O SDD já planeja a tabela no SQLite (`:253`) |
| Um arquivo SQLite só do dicionário (`dictionary.db`) | evitaria o `schema_too_new` no histórico ao voltar de versão, mas cria segunda conexão, segundo caminho de migrations e segunda regra de "indisponível", contra a ADR-09 (um banco local) |
| Só o `prompt`, sem troca no texto | o `prompt` é dica, não garantia (§1.5): o Whisper pode continuar errando; a troca é o que garante a forma da pessoa |
| Só a troca, sem `prompt` | não ajuda o Whisper a reconhecer o termo quando a pessoa diz certo; o FR-VOCAB-01 pede o `prompt` |
| Contar tokens de verdade para o `prompt` | exigiria o tokenizador do Whisper — dependência nova (ADR) para um limite que um orçamento conservador de caracteres cobre (D6) |
| Mandar também os "quando ouvir" no `prompt` | ensinaria ao Whisper a grafia errada |
| Aplicar o dicionário como `Refiner` (decorador) | perde a contagem e mexe no encaixe da ADR-05 (§8) |
| Desfazer ("Termo apagado · Desfazer") em vez de confirmar | componente novo (aviso temporário com ação, tempo para sumir, foco) sem par na janela; a confirmação na linha já existe no Histórico e já foi conferida com teclado (D10) |
| Casamento por expressão regular escrita pela pessoa | poder demais para o problema, fácil de errar e de travar (regex catastrófica); palavra inteira cobre o pedido |

---

## 13. Riscos

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| RISK-070 — voltar para uma versão do app anterior à `0002` com o banco já migrado: `schema_too_new` deixa o **histórico** indisponível | Histórico some na tela (o ditado funciona) até reabrir a versão nova ou apagar o banco | aceito na D2; documentado no §15 e no `docs/DATABASE.md`; ensaio no V-DIC-13. Rollback é raro (Release por tag, sem auto-update) |
| RISK-071 — a Groq recusa (`400`) ou corta o `prompt` de um jeito não documentado (§1.5) | ditado falharia ou o `prompt` perderia os termos de uma ponta | orçamento local (400 caracteres, ajustado na T2) com os termos mais novos no fim; `400` → refaz sem `prompt` e só desliga se a refeita der certo (FR-VOCAB-24); spike T2 confere com nomes raros somando o orçamento |
| RISK-072 — eco do `prompt`: áudio curto ou silencioso volta como os termos | texto que a pessoa não disse colado (C3) | FR-VOCAB-25 descarta o eco inteiro; eco parcial fica — conferido no V-DIC-7 |
| RISK-073 — falso positivo: "quando ouvir" que também é palavra comum ("code" → "Code") troca em todo ditado | texto alterado onde a pessoa não queria | é escolha da pessoa; palavra inteira; apagar o par desfaz; a ajuda da tela diz "palavra inteira" |
| RISK-074 — termos com nomes de pessoas e clientes vão à Groq e ficam em texto puro no banco | exposição de dado pessoal | aviso na tela (D8); mesma proteção do histórico (RISK-030); nunca no log; `secure_delete` |
| RISK-075 — a `0002` falha ao aplicar | histórico **e** dicionário indisponíveis | DDL de uma tabela, testada em banco limpo e num banco com a `0001` e dados (TEST-045); `ROLLBACK` da migration deixa a `0001` intacta |
| RISK-076 — termo com palavra de comando de pontuação não casa com a pontuação por voz ligada | troca não acontece | fora de escopo (§5.2); ordem fixa da D4 |
| RISK-077 — a lista no `prompt` muda o estilo do texto (vírgulas, maiúsculas, "cara de lista") | texto pior do que sem dicionário | V-DIC-4 compara ditados iguais com e sem termos; se piorar, o formato do `prompt` muda nesta spec antes do código |
| RISK-012 — Whisper erra termos técnicos | **melhora** — é o risco que esta feature mitiga | — |
| RISK-030 — banco local sem criptografia além da conta | **piora um pouco** — passa a guardar também os termos | o mesmo aceite; RISK-074 |

---

## 14. Critérios de aceite

| # | Critério | Verifica |
| --- | --- | --- |
| 1 | DADO a janela principal QUANDO a pessoa escolhe Dicionário ENTÃO aparece o formulário, o contador e a tabela (ou o vazio), sem "em breve" | FR-VOCAB-02, 03, 04 |
| 2 | DADO "vê esse code" / "VS Code" válidos QUANDO "Adicionar" (ou Enter) ENTÃO o par fica no topo, os campos limpam, o contador sobe, "Termo adicionado" é anunciado e o foco volta a "Quando ouvir" | FR-VOCAB-05 |
| 3 | DADO um campo vazio, com 61 caracteres, com quebra de linha, ou "quando ouvir" com sinal ("c++", ".net", "?!") QUANDO "Adicionar" ENTÃO a resposta é `invalid` com o `field`, a mensagem aparece junto do campo e nada é gravado; DADO "c mais mais" → "C++" ENTÃO é aceito (o "escrever" aceita qualquer sinal) | FR-VOCAB-06 |
| 4 | DADO "vê esse code" gravado QUANDO a pessoa adiciona "VE ESSE CODE" ou "ve esse code" ENTÃO `duplicate` e nada é gravado | FR-VOCAB-07 |
| 5 | DADO 200 termos QUANDO chega um `dictionary:add` ENTÃO `limit_reached`, e a tela mostra o aviso com "Adicionar" desabilitado; dois `add` simultâneos com 199 termos gravam só um | FR-VOCAB-08 |
| 6 | DADO uma linha QUANDO "Apagar" ENTÃO aparecem "Cancelar" e "Apagar" na linha; `Esc` desfaz com o foco no "Apagar" da linha | FR-VOCAB-09 |
| 7 | DADO a confirmação aberta QUANDO "Apagar" ENTÃO o par sai do banco e da tabela, o contador desce, "Termo apagado" é anunciado e o foco vai à linha seguinte (ou ao campo, com a lista vazia) | FR-VOCAB-10 |
| 8 | DADO o banco que não abriu QUANDO a seção abre ENTÃO mostra "Dicionário indisponível — o ditado continua funcionando" com o formulário desabilitado, e um ditado sai sem trocas e sem `prompt` | FR-VOCAB-11 |
| 9 | DADO uma falha de escrita no banco (fake) QUANDO adicionar ou apagar ENTÃO a tela mostra a falha, a tabela fica como estava e o log tem `dictionary_write_failed` só com `name` | FR-VOCAB-12 |
| 10 | DADO um par gravado agora QUANDO o próximo ditado termina ENTÃO a troca acontece, sem reiniciar; um ditado que já estava transcrevendo usa o dicionário de antes | FR-VOCAB-13 |
| 11 | DADO "vê esse code" → "VS Code" QUANDO o Whisper devolve `Abre o Vê Esse Code.` ENTÃO o texto inserido é `Abre o VS Code.`, depois dos comandos de pontuação e antes do `Refiner` | FR-VOCAB-14, 15, 18 |
| 12 | DADO "code" → "Code" QUANDO o texto é `encode e decoder.` ENTÃO nada muda (palavra inteira); DADO "vs" → "VS" e "vs code" → "VS Code" QUANDO o texto é `use o vs code` ENTÃO sai `use o VS Code` (mais palavras vence) | FR-VOCAB-15 |
| 13 | DADO "groque" → "Groq" e "groq" → "Groq API" QUANDO o texto é `groque` ENTÃO sai `Groq` (sem cadeia) | FR-VOCAB-16 |
| 14 | DADO "vê esse code" QUANDO o texto é `Vê, esse code`, `vê-esse-code` e `vê. Esse code` ENTÃO os dois primeiros viram `VS Code` e o terceiro fica idêntico; DADO `(vê esse code)!` ENTÃO sai `(VS Code)!` | FR-VOCAB-17 |
| 15 | DADO termos que não casam, ou o dicionário vazio, QUANDO o texto passa pelo passo ENTÃO volta idêntico, caractere a caractere | FR-VOCAB-18 |
| 16 | DADO um passo que lança (fake) QUANDO a sessão processa um ditado ENTÃO insere o texto que entrou no passo, registra `dictionary_failed` só com `name` e não mostra erro | FR-VOCAB-19 |
| 17 | DADO duas trocas e três termos no `prompt` QUANDO o ditado termina ENTÃO o `dictation_done` traz `dictionary: 2` e `prompt_terms: 3`; sem termos, `0` e `0` | FR-VOCAB-20 |
| 18 | DADO um ditado com troca QUANDO aberto no Histórico ENTÃO mostra o texto corrigido, igual ao colado | FR-VOCAB-21 |
| 19 | DADO termos cujo total passa do orçamento e dois pares com o mesmo "escrever" QUANDO o `prompt` é montado ENTÃO cabe no orçamento e só tem formas "escrever", cada uma inteira e uma vez, escolhidas da mais nova para a mais antiga (pulando a que não cabe) e escritas com a mais nova no fim | FR-VOCAB-22 |
| 20 | DADO o dicionário vazio QUANDO um ditado é transcrito ENTÃO o corpo da requisição tem exatamente os campos de hoje, sem `prompt` | FR-VOCAB-23 |
| 21 | DADO a Groq (fake) respondendo `400` à chamada com `prompt` e texto à refeita sem `prompt` QUANDO um ditado termina ENTÃO o texto é inserido, o log tem `dictionary_prompt_refused` e os ditados seguintes vão sem `prompt` até reiniciar; DADO `400` também na refeita ENTÃO o ditado falha como hoje (`provider_error`), sem `dictionary_prompt_refused`, e o próximo ditado volta a mandar o `prompt` | FR-VOCAB-24 |
| 22 | DADO o `prompt` `VS Code, Whisper` QUANDO a Groq devolve `VS Code, Whisper.` ENTÃO nada é inserido e a sessão termina como `no_speech`; DADO o `prompt` de um termo `VS Code` QUANDO volta `VS Code.` ENTÃO é inserido | FR-VOCAB-25 |
| 23 | DADO a legenda ao vivo ligada e termos QUANDO uma prévia é pedida ENTÃO a requisição não tem `prompt` e a legenda mostra a prévia sem trocas | FR-VOCAB-26 |
| 24 | DADO o roteiro completo QUANDO o `main.log` é lido ENTÃO nenhum "quando ouvir", "escrever", `prompt` ou trecho aparece; só contagens, códigos e nomes | FR-VOCAB-27, C1 |
| 25 | DADO um banco com a `0001` e ditados QUANDO o app novo abre ENTÃO `schema_migrations` chega a 2, os ditados continuam, `dictionary_ready` sai com `terms: 0`; DADO a `0002` que falha (fake) ENTÃO nada dela fica e o histórico fica indisponível como hoje | FR-VOCAB-28 |
| 26 | DADO termos gravados QUANDO a retenção purga, muda para "Nunca guardar" ou a pessoa usa "Apagar tudo" ENTÃO `dictionary_terms` continua com as mesmas linhas | FR-VOCAB-29 |
| 27 | DADO `dictionary:add` com chave a mais, tipo errado ou string de 201 unidades, ou `dictionary:delete` com id fora do UUID v4, ou um remetente que não é a janela principal ENTÃO `ipc_rejected` e o banco não é tocado | FR-VOCAB-30 |
| 28 | DADO o texto de referência de 6 000 caracteres e 200 termos QUANDO processado ENTÃO a mediana de 50 execuções fica abaixo de 25 ms no `npm test` e abaixo de 5 ms no PC do Victor (T8) | NFR performance |

**Testes previstos**

| Arquivo | O que cobre |
| --- | --- |
| `frontend/src/test/dictionary-match.test.ts` (TEST-041) | tabela `[texto, termos, saída, replaced]` só com termos e frases sintéticos: caixa, acento, palavra inteira Unicode, mais longo primeiro, uma passada, separadores, pontuação em volta, texto idêntico — critérios 11–15 |
| `frontend/src/test/dictionary-prompt.test.ts` (TEST-042) | escolha do mais novo, escrita com o mais novo no fim, distintos, inteiros, dentro do orçamento, pulo do que não cabe, vazio → `null`; eco inteiro e eco de um termo só — critérios 19, 22 |
| `frontend/src/test/dictionary-match.test.ts` (TEST-043) | desempenho — critério 28 |
| `frontend/src/test/dictionary-ipc.test.ts` (TEST-044) | validadores dos três canais — critério 27 |
| `frontend/src/test/dictionary-store.test.ts` (TEST-045) | `0002` em `:memory:` e sobre um banco com a `0001` e dados; `UNIQUE`, `CHECK`, limite na transação, `delete` + checkpoint, purga e `clear` do histórico sem tocar no dicionário, falha de escrita — critérios 4, 5, 9, 25, 26 |
| `frontend/src/test/session-dictionary.test.ts` (TEST-046) | ordem comandos → dicionário → `Refiner`; `try` próprio; contagens no `dictation_done`; histórico com texto corrigido; `prompt` lido uma vez por ditado e nunca do banco; `400` → refaz e desliga; eco → `no_speech`; dicionário ausente = hoje — critérios 8, 10, 16–18, 21, 22 |
| `frontend/src/test/groq.test.ts` (ampliado, TEST-047) | `prompt` no corpo só quando não vazio; corpo idêntico ao de hoje sem ele — critério 20; prévias sem `prompt` no `live-caption.test.ts` — critério 23 |
| Roteiro manual V-DIC-1…13 | abaixo |

**Roteiro manual** (app aberto por `npm run dev`; ao fim, `Stop-Process` nos `electron.exe` do `touch-speaker`; só
termos e frases sintéticos, nada de nome real de cliente):

| # | Passo | Verifica |
| --- | --- | --- |
| V-DIC-1 | Abrir Dicionário: sem "em breve", estado vazio, "0 termos" | critério 1 |
| V-DIC-2 | Adicionar "vê esse code" → "VS Code"; no Bloco de Notas, ditar "abre o vê esse code agora"; abrir o Histórico | critérios 2, 11, 18 |
| V-DIC-3 | Tentar vazio, 61 caracteres, "VÊ ESSE CODE" (duplicado), "?!" no "quando ouvir": mensagens no campo, nada gravado | critérios 3, 4 |
| V-DIC-4 | **Spike do efeito do `prompt`:** 10 frases sintéticas com "Whisper", "Groq", "Kubernetes" ditas certo, sem termos e depois com os pares; comparar o texto devolvido (copiado da tela, nunca do log) e o estilo (RISK-077) | hipótese do §2.1, RISK-077 |
| V-DIC-5 | Apagar com mouse e com teclado; `Esc` na confirmação; Narrador lê rótulos, cabeçalhos da tabela, contador e anúncios | critérios 6, 7, acessibilidade |
| V-DIC-6 | Com 200 termos sintéticos (gerados por um script de teste fora do repositório): limite na tela, tempo de `list`/`add`/`delete` no DevTools | critério 5, NFR tela |
| V-DIC-7 | Com 10 termos: tocar a tecla e soltar em silêncio, e ditar uma palavra curta; nada de termo inventado colado | critério 22, RISK-072 |
| V-DIC-8 | **Spike do limite da Groq (T2):** nomes raros somando o orçamento; conferir que não há `400`; se houver, `dictionary_prompt_refused` no log e o texto inserido | critério 21, RISK-071 |
| V-DIC-9 | Pontuação por voz ligada: "abre o vê esse code vírgula depois" → `abre o VS Code, depois`; legenda ao vivo ligada: a prévia mostra a forma crua | critérios 11, 23 |
| V-DIC-10 | "Nunca guardar", depois "Apagar tudo" no Histórico: dicionário intacto; ler o `main.log` e `Select-String` de um termo: nada | critérios 24, 26 |
| V-DIC-11 | Reiniciar: termos voltam; `history_ready.open_ms` antes e depois da `0002` | FR-VOCAB-28, NFR abertura |
| V-DIC-12 | 10 ditados iguais sem termos e 10 com termos: `transcribe_ms` p50 dos dois | NFR latência da Groq |
| V-DIC-13 | **Ensaio da migração e do rollback:** cópia do `touch-speaker.db` real fora do repositório; abrir o app novo (vai à versão 2, ditados intactos); abrir o commit anterior (Histórico indisponível, ditado normal — RISK-070); voltar ao novo (tudo volta); `$env:LOCALAPPDATA=''` ao abrir → seção indisponível e ditado normal | critérios 8, 25, RISK-070 |

---

## 15. Rollout

1. **Ordem:** spec de migração companheira (T1) → spike do `prompt` (T2) → `0002` + `dictionary/store.ts` +
   `service.ts` + testes (T3) → `match.ts` e `prompt.ts` puros + testes (T4) → `TranscribeOptions.prompt`, `groq.ts`,
   sessão e `index.ts` (T5) → canais, preload, `global.d.ts`, tela e `strings.ts` (T6) → docs (T7) → roteiro (T8).
2. **Configuração nova:** nenhuma no `config.json` nem no ambiente.
3. **Dados:** `0002_dictionary.sql` aplicada sozinha na abertura, na transação de hoje. **Ponto de não retorno:** a
   primeira abertura do app novo grava `schema_migrations` versão 2. A partir daí, uma versão anterior abre com o
   histórico indisponível (`schema_too_new`) e dita normalmente; reabrir a versão nova devolve tudo. **Backup:** não há
   cópia automática (a `0002` só cria tabela, não transforma dado); o ensaio (V-DIC-13) usa uma cópia manual fora do
   repositório.
4. **Distribuição:** no próximo Release por tag `v*` (ADR-10) ou para quem roda `npm run dev`.
5. **Rollback:** reverter o commit volta o código. O banco já migrado faz o app anterior mostrar o histórico
   indisponível; para recuperá-lo sem a versão nova, com o app fechado, apagar `touch-speaker.db`, `-wal` e `-shm` de
   `%LOCALAPPDATA%\Touch Speaker\` (perde histórico e dicionário) ou restaurar a cópia do item 3. Aceito na D2.

---

## 16. Impacto na documentação (mesmo PR da implementação)

- [x] `docs/CHANGELOG.md` — o quê e o porquê (RISK-012; por que SQLite e não `config.json`; o `prompt` como dado que
      sai da máquina)
- [x] `docs/spec/features/dicionario-dados-v1.md` — spec de migração companheira, modo leve (D3, T1)
- [x] `docs/PRD.md` — FR-VOCAB-01 decomposto, fase e status (D1)
- [x] SDD — §4.3 (FR-VOCAB-02…, ver abaixo), §4 FR-UI-17 revista, §9 (`dictionary_terms`), §10 (canais), §20 (TEST),
      §23 (eventos), §26 (RISK novos, RISK-012 e RISK-030 atualizados), §29 (fase), Apêndices B (PEND) e C (AC), §0.3
      (versão) — **feito por quem registrar os IDs, não nesta spec**
- [x] `docs/DECISIONS.md` — ADR-09: nota de consequência "o mesmo banco guarda o dicionário; uma migration nova deixa
      o app anterior sem histórico (`schema_too_new`)". Sem ADR nova
- [x] `docs/DATABASE.md` — `dictionary_terms` de PLANEJADO para FATO com o desenho do §9 (substitui o `term`/`source`/
      `use_count`), diagrama, `schema_migrations` em 2, regra dos três arquivos que tocam o driver, e o aviso de que
      apagar `touch-speaker.db*` à mão apaga também o dicionário
- [x] `docs/API.md` — `dictionary:list`, `dictionary:add`, `dictionary:delete`; `prompt` de "não enviado" para
      enviado com termos; eventos de log
- [x] `docs/INTEGRATION.md` — `prompt` enviado (o que sai da máquina, quando, teto de 400 caracteres, `400` tratado)
- [x] `docs/ARCHITECTURE.md` — o passo do dicionário no fluxo e o módulo `dictionary/`
- [x] `docs/DESIGN.md` — a seção Dicionário (§7)
- [x] `docs/Security-Guide.md` — o `prompt` como dado de usuário enviado à Groq
- [x] `docs/spec/features/janela-principal.md` — FR-UI-17 revista (§5.1)
- [x] `docs/templates/README.md` — índice de specs
- [x] `README.md` — uma linha sobre o Dicionário
- [x] `CLAUDE.md` — estado atual (só ao implementar)
- [x] `docs/ENVIRONMENT.md` — eventos de log novos na lista

---

## 17. Decisões

Todas decididas pelo Victor em 14/dez/2026 com a recomendação marcada ("termine de subir o que eu lhe pedi, as outras
specs que você montou").

| # | Questão | Decisão (a recomendação aceita) | Decidiu |
| --- | --- | --- | --- |
| D1 | Fase e milestone (C8) | **Fase 2 (FR-VOCAB-01) adiantada na M2**, como o histórico e a pontuação por voz | Victor, 14/dez/2026 |
| D2 | Onde guardar os pares: SQLite (`0002`), `config.json` ou arquivo SQLite próprio | **Tabela `dictionary_terms` no `touch-speaker.db`, migration `0002`**, com o desenho do §9 no lugar do planejado; aceitar o RISK-070 (versão anterior do app sem histórico depois da migração) | Victor, 14/dez/2026 |
| D3 | Spec de migração companheira | **Escrever `dicionario-dados-v1` em modo leve** (cria tabela, não transforma dado) na T1, antes do código, como a `historico-dados-v1` | Victor, 14/dez/2026 |
| D4 | Onde aplicar | **Depois da transcrição e dos comandos de pontuação, antes do `Refiner`**, como passo próprio da sessão (dependência opcional, `try` próprio), fora do `textCommands` e do `Refiner` | Victor, 14/dez/2026 |
| D5 | Regras de casamento e troca | **Sem caixa e sem acento, palavra inteira Unicode, mais palavras e depois mais caracteres primeiro, uma passada, separadores espaço/hífen/vírgula dentro da frase, troca pelo "escrever" literal** (sem ajustar maiúscula de início de frase); o "quando ouvir" só com letras, números, espaços e hífens (sinais como `++` e `.` vão no "escrever") | Victor, 14/dez/2026 |
| D6 | Mandar os termos no `prompt` da Groq e como cortar | **Sim:** só as formas "escrever", distintas, escolhidas da mais nova para a mais antiga dentro de um orçamento de 400 caracteres (HIPÓTESE: a T2 mede com nomes raros e ajusta) e escritas com a mais nova no fim — a ponta que o Whisper mantém; nada com o dicionário vazio; `400` → refaz sem `prompt` e, se a refeita der certo, desliga até reiniciar | Victor, 14/dez/2026 |
| D7 | `prompt` e trocas nas prévias da legenda ao vivo | **Não na v1**: não muda a spec `legenda-ao-vivo` nem arrisca o `refused` das prévias por causa do `prompt`; rever depois do V-DIC-9 | Victor, 14/dez/2026 |
| D8 | Avisar que os termos vão à Groq | **Sim, na linha de ajuda da seção** ("Os termos também vão para a Groq, junto com o áudio, para ajudar o reconhecimento.") | Victor, 14/dez/2026 |
| D9 | Limites | **200 termos e 60 caracteres por campo**; "quando ouvir" com ao menos uma letra ou número | Victor, 14/dez/2026 |
| D10 | Apagar: confirmação ou desfazer | **Confirmação em dois passos na própria linha**, o padrão do Histórico (`main-window.ts:692-733`) | Victor, 14/dez/2026 |
| D11 | Interruptor | **Sem interruptor**: o dicionário vazio é o comportamento de hoje, e apagar os pares desliga | Victor, 14/dez/2026 |
| D12 | Nomes dos canais | **`dictionary:list`, `dictionary:add`, `dictionary:delete`** — espelho de `history:list`/`history:delete`; `dictionary:remove` (do pedido, como `groq-key:remove`) é a alternativa | Victor, 14/dez/2026 |
| D13 | Quando um par passa a valer | **No próximo ditado, sem reiniciar** (cache em memória no main), diferente das preferências de Ditado | Victor, 14/dez/2026 |
| D14 | Texto guardado no histórico | **O texto já corrigido**, o mesmo que foi colado, como na pontuação por voz | Victor, 14/dez/2026 |

Nenhum marcador de esclarecimento aberto: o que depende da Groq (corte do `prompt`, eco) está como HIPÓTESE com spike
(T2, PEND-018) e proteção no código (FR-VOCAB-24, FR-VOCAB-25). O orçamento de 400 caracteres segue HIPÓTESE até a T2
(`PROMPT_BUDGET`, `frontend/src/main/dictionary/prompt.ts`).

---

## 18. Anexo — tarefas

**Dicionário pessoal**

*Objetivo:* a seção Dicionário cadastra pares "quando ouvir" → "escrever", guardados no SQLite local, aplicados a todo
ditado e mandados como `prompt` à Groq.

*Requisitos:* FR-VOCAB-02 · 2 · 3 · 4 · 5 · 6 · 7 · 8 · 9 · 10 · 11 · 12 · 13 · 14 · 15 · 16 · 17 · 18 · 19 · 20 · 21 ·
22 · 23 · 24 · 25 · 26 · 27 · 28 · 29

*Resultados:* `0002_dictionary.sql`; `frontend/src/main/dictionary/`; o `prompt` no `GroqTranscriber`; o passo na
sessão; a seção na janela; docs do §16; roteiro V-DIC anotado aqui.

Subtarefas:

1. [x] T1 — Spec de migração `dicionario-dados-v1` (modo leve) e o formato em `docs/DATABASE.md` antes do código (D3).
   (FR-VOCAB-28, 29)
2. [ ] T2 — **Spike do `prompt`** (meio dia, com a chave do Victor; **pendente — PEND-018**: não dá para fazer sem a chave; o código já se protege com o orçamento, o `400` refeito e o eco): nomes raros somando o orçamento aceitos ou `400`, e o número do orçamento; eco em
   silêncio e em palavra curta; efeito no estilo. Resultado anotado no §1.5 e nos riscos 2, 3 e 8. (FR-VOCAB-22, 24, 25)
3. [x] T3 — `database/local/0002_dictionary.sql`, `dictionary/store.ts` na conexão do histórico, `dictionary/service.ts`
   com o cache e `dictionary_ready`; `TEST-045`. (FR-VOCAB-05…08, 10, 11, 12, 13, 28, 29)
4. [x] T4 — `dictionary/match.ts` e `dictionary/prompt.ts` puros; `TEST-041`, `2`, `3`. (FR-VOCAB-15…18, 22, 25)
5. [x] T5 — `TranscribeOptions.prompt`, `groq.ts` (campo só quando não vazio), `DictionaryPort` em `SessionDeps`, ordem,
   `try`, `400` refeito, eco, contagens, histórico; ligação no `index.ts`; prévias sem `prompt`; `TEST-046`, `7`.
   (FR-VOCAB-13, 14, 19, 20, 21, 23, 24, 26, 27)
6. [x] T6 — Canais `dictionary:*` em `shared/ipc.ts`, preload e `global.d.ts`; `dictionary/ipc.ts` e registro no main;
   seção no `index.html`/`main-window.ts`/`main-window.css` com os tokens; textos no `strings.ts` (sai o
   `dictionarySoon` e o "em breve"); `TEST-044`. (FR-VOCAB-02…12, 30)
7. [x] T7 — Documentação afetada (§16).
8. [ ] T8 — Testes (`npm run typecheck`, `npm test`), roteiro V-DIC-1…13 anotado nesta spec, medida dos 5 ms no PC do
   Victor, self-review. **Parcial:** `npm run typecheck` limpo e `npm test` 859/859 (56 testes novos, TEST-041…047) e self-review feitos em 14/dez/2026; roteiro
   V-DIC-1…13 e a medida dos 5 ms pendentes (PEND-017).

---

## IDs registrados no SDD

Registrados no SDD 1.11 (14/dez/2026) como **proposta**, sem colidir com a `atualizacao-automatica`, a
`microfone-e-atalho` e a `primeira-execucao`, registradas na mesma passada. A numeração provisória desta spec seguia a
mesma ordem (o requisito N provisório é o FR-VOCAB-(N+1)).

| ID definitivo | O que é |
| --- | --- |
| FR-VOCAB-02…30 | requisitos do §5 (SDD §4.3) |
| — | FR-UI-17 revista e FR-VOCAB-01 com status atualizado — feito com a aprovação (14/dez/2026) |
| TEST-041…047 | testes previstos do §14 (SDD §20.1) |
| RISK-070…077 | riscos do §13 (SDD §26.1) |
| PEND-017 | roteiro V-DIC-1…13 e a medida dos 5 ms (T8) |
| PEND-018 | spike do `prompt` na Groq (T2): corte ou `400` acima de 224 tokens, eco, estilo |
| — | AC no Apêndice C: os critérios do §14 desta spec valem como estão aqui |
| — | eventos `dictionary_*` e campos `dictionary`, `prompt_terms` (SDD §23) — registrados na implementação (14/dez/2026), mais `dictionary_unavailable` (leitura dos termos falhou na abertura) |
| — | RISK-012 (mitigado), RISK-030 (alcance maior) (SDD §26) — atualizados com a aprovação |
