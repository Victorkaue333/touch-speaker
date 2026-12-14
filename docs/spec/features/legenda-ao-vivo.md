# Legenda ao vivo na pílula — spec

> Criado: 13/dez/2026 · Autor: agente de IA (pesquisa e redação), para revisão do Victor · Status: proposta | **aprovada** (13/dez/2026 · Victor, todas as sugestões — D1–D15) | implementada
> No código em 13/dez/2026 (não commitado); a confirmação com a Groq real (V-LV-1) e o roteiro V-LV-1…12 estão pendentes (PEND-015)
> Origem: direção aprovada pelo Victor em 13/dez/2026, transmitida pela orquestração (paráfrase, não a frase original):
> "enquanto a pessoa fala, a cada ~2–3 s o app manda à Groq o áudio acumulado até ali e mostra o texto parcial na
> pílula, só como prévia; ao soltar, a transcrição final é colada exatamente como hoje; nada é digitado no app em foco
> até o fim".
> Fase: M2 — pedido do Victor dentro da milestone aberta; a legenda é uma prévia por HTTP, **não** o streaming da Fase 4 (D1, SDD §29) · Requisitos: FR-DICT-34…57 (D12; na proposta, FR-LV-01…24, na mesma ordem); NFR-08…12; TEST-032…037; RISK-053…059
> Contrato: SDD (`docs/spec/spec-driven-development.md`) · Decisões relacionadas: ADR-03, ADR-04, **ADR-14** (nova, aceita em 13/dez/2026 — D10), ADR-06, ADR-08, ADR-11
> Milestone: M2 — [`M2-app-com-interface`](../../milestones/M2-app-com-interface.md) (D1)

Hoje, enquanto a pessoa fala, a pílula só mostra "Ouvindo…", as barras do áudio e o cronômetro: ela só descobre o que
o Whisper entendeu quando o texto já foi colado. Esta feature põe uma **legenda ao vivo** na pílula: a cada ~3 s de
fala o app manda à Groq o áudio gravado até ali e mostra, embaixo de "Ouvindo…", o texto parcial que voltou, com
reticências no começo quando ele passa de duas linhas. A legenda é só prévia: **nada** é digitado no app em foco antes
de a pessoa soltar a tecla, e ao soltar a transcrição final é feita e colada exatamente como hoje. A legenda pode ser
desligada em Configurações › Ditado, e se protege sozinha dos limites do plano gratuito da Groq: nunca atrasa nem
derruba o texto final.

---

## 0. Constituição (gate — preencher ANTES de desenhar, reconferir DEPOIS)

| Decisão fixa | Esta feature respeita? | Nota |
| --- | --- | --- |
| ADR-01 — Electron + TypeScript estrito (CommonJS, `tsc`, sem bundler) | sim | Lógica pura nova no main (`live-caption.ts`, sem `electron`), mudanças pequenas na pílula; nenhuma dependência |
| ADR-02 — hook global com `uiohook-napi`; só a tecla configurada e o `Esc` | sim | Não toca o hook nem o gesto |
| ADR-03 — inserção por clipboard + Ctrl+V via `SendInput`, clipboard restaurado | sim | A inserção não muda e só acontece no fim; a legenda nunca passa pelo clipboard nem pelo `SendInput` |
| ADR-04 — Groq Whisper `large-v3-turbo`, áudio inteiro ao soltar; sem streaming antes da Fase 4 | **não, em parte** | O final continua "áudio inteiro ao soltar". As prévias são requisições **adicionais** durante a fala. Exceção aprovada pelo Victor em 13/dez/2026: [ADR-14](../../DECISIONS.md#adr-14--prévia-da-transcrição-durante-a-fala-legenda-ao-vivo), que complementa a ADR-04 sem substituí-la — tabela abaixo e D10 |
| ADR-05 — sem limpeza por IA; `Refiner` identidade | sim | A prévia não passa pelo `Refiner` nem pelo pós-processador de nenhuma outra spec: é o texto do Whisper, filtrado (FR-DICT-42) |
| ADR-06 — sem backend; o app não é distribuído com chave | sim | Mesma chamada HTTP, direto do main para a Groq, com a chave da pessoa |
| ADR-07 — sala limpa em relação ao Typeless | sim | Nada do estudo de referência foi usado; o desenho sai do código atual e da documentação pública da Groq e do MediaRecorder |
| C1 Privacidade por padrão | sim | Áudio parcial só em memória (pílula e main), descartado no fim da sessão; texto parcial nunca vai a log, disco, histórico nem clipboard; o log ganha só contagens, tempos e códigos (FR-DICT-50…52) |
| C2 Nunca roubar o foco | sim | A pílula continua `focusable: false`, `showInactive`, `setIgnoreMouseEvents(true)` (`frontend/src/main/pill-window.ts:43`, `:59`, `:89`); só cresce em altura |
| C3 Nunca digitar lixo | sim | Nada da prévia chega ao app em foco; os filtros anti-alucinação valem também para a prévia (FR-DICT-42) |
| C4 Falha visível | **não, em parte** | Falha de uma **prévia** é silenciosa por pedido do Victor (a legenda só para de atualizar); a falha do **final** continua visível como hoje. Exceção aprovada pelo Victor em 13/dez/2026 — tabela abaixo e D11 |
| C5 Provedores trocáveis | sim | A prévia usa a mesma interface `Transcriber`, com opções novas (abortar, timeout, sem nova tentativa, modelo) — §8 |
| C6 Sem segredo em app distribuído | sim | Mesma chave, só no main (ADR-08) |
| C7 Sala limpa | sim | Ver ADR-07 |
| C8 Escopo da fase | **não, em parte** | "Streaming durante a fala" está na Fase 4 (SDD §2, §29; RISK-014). A legenda não é streaming (é HTTP em lotes, sem servidor), mas entrega parte da experiência dele. Exceção aprovada pelo Victor em 13/dez/2026 (D1), registrada no SDD §29 |
| Plataformas: Windows 10/11 x64 e macOS 13+ Apple Silicon (ADR-11) | sim | Tudo em código comum (MediaRecorder do Chromium, IPC, CSS); conferido nos dois roteiros (V-LV-12) |
| Produto em pt-BR; todo texto de interface em `frontend/src/main/strings.ts` | sim | Rótulo e ajuda do interruptor em `strings.ts`; a legenda é texto do Whisper, não texto de interface |
| `SessionController` é o único dono do estado da sessão | sim | O `LiveCaptionController` (§8) é chamado pelo `SessionController` e não decide estado da sessão: só se pode mandar uma prévia e o que mostrar |
| Código em `frontend/` é a fonte de fato; a feature rastreia ao PRD, ao SDD ou ao código | **parcial** | Rastreia ao código (§1) e à direção do Victor de 13/dez/2026; não há FR no PRD (§3) |
| Nenhum segredo em doc, código novo ou diff | sim | — |
| Sem dependência, provedor ou serviço novo sem ADR | sim | Nenhuma dependência nem provedor; o mesmo endpoint da Groq |

**Violação exige justificativa:**

| O que fura | Por que é necessário | Alternativa rejeitada e por quê | Aval |
| --- | --- | --- | --- |
| ADR-04 — "um `POST` por ditado" | A prévia só existe se o áudio sair **durante** a fala; a Groq não oferece endpoint de streaming (§1.4) | Esperar o streaming por WebSocket da Fase 4, com backend: a legenda fica para quando houver servidor, provedor novo e contas (§12) | Victor (D10) — aprovado em 13/dez/2026 (ADR-14) |
| C4 — falha de prévia em silêncio | Uma prévia que falha não tira nada da pessoa: o texto final ainda vai ser feito. Mostrar erro a cada prévia (rede oscilando, limite) poluiria a pílula durante a fala | Mostrar erro de prévia na pílula: interrompe a fala por algo que não afeta o resultado; o erro do **final** continua sendo mostrado (FR-DICT-47) | Victor (D11) — aprovado em 13/dez/2026 |
| C8 — parte da experiência da Fase 4 | Pedido direto do Victor em 13/dez/2026 | Deixar para a Fase 4 (§12) | Victor (D1) — aprovado em 13/dez/2026 |

### 0.1 Diagramas obrigatórios

Os quatro estão presentes: wireframe da pílula com legenda e da linha nova em Configurações › Ditado (§7.1), sequência
(§8.1), ER (§9.1) e fluxograma (§11.1).

---

## 1. O problema, na tela

### 1.1 A pessoa fala no escuro

Durante a gravação a pílula tem só três coisas: as barras do nível do áudio, o rótulo "Ouvindo…" e o cronômetro
(`frontend/src/main/session.ts:294-301`, `showListening`; `frontend/src/renderer/pill.html:15-25`). Se o microfone
errado está captando, se o Whisper está trocando um termo técnico ou se a pessoa perdeu o fio da frase, ela só descobre
**depois** que o texto foi colado — e aí corrige à mão no app em foco. Em ditado longo em mãos livres (até 5 min,
`frontend/src/main/config.ts`, `MAX_RECORDING_MS`) isso é o mais caro: um minuto de fala perdido por um microfone mudo.

### 1.2 O texto só existe depois de soltar

O áudio fica na pílula até o fim: o `MediaRecorder` grava em pedaços de 1 s (`recorder.start(1000)`,
`frontend/src/renderer/pill.ts:171`), guardados em `rec.chunks` (`:167-169`), e só no `stop` vira um `Blob` único
enviado ao main por `recorder:result` (`:114-121`). O main chama a Groq uma vez, em `onRecorderResult`
(`frontend/src/main/session.ts:184-246`). Não há caminho para áudio parcial chegar ao main nem para texto chegar à
pílula: o `PillState` só tem `message`, `hint` e `warn` (`frontend/src/shared/ipc.ts:58-71`).

### 1.3 A pílula não tem lugar para texto corrido

A pílula tem no máximo 400 px de largura e duas linhas de rótulo (`frontend/src/renderer/pill.css:28`, `:63`), dentro
de uma janela fixa de 460 × 120 (`frontend/src/main/pill-placement.ts`, `PILL_WIDTH`, `PILL_HEIGHT`). E a pílula
inteira é uma região `role="status" aria-live="polite"` (`pill.html:15`): qualquer texto novo dentro dela seria lido
pelo leitor de tela — uma legenda que muda a cada 3 s viraria uma leitura sem fim.

### 1.4 O que a Groq permite (pesquisa de 13/dez/2026)

| Item | Valor | Fonte |
| --- | --- | --- |
| Limites do `whisper-large-v3-turbo` (e do `whisper-large-v3`, iguais) | **20 req/min · 2.000 req/dia · 7.200 s de áudio/hora (ASH) · 28.800 s de áudio/dia (ASD)** | [console.groq.com/docs/rate-limits](https://console.groq.com/docs/rate-limits) |
| Plano a que esses números se referem | a página tem **uma** tabela só e diz: "the limits shown below are the base limits for the Developer plan". Não há tabela pública do plano gratuito; os limites da organização só aparecem no console logado (`/settings/limits`) | mesma página; agregadores de terceiros repetem os mesmos números como "free tier", sem fonte primária |
| Escopo | por **organização**, não por chave nem por usuário; por modelo | mesma página |
| Ao estourar | `429 Too Many Requests` com cabeçalho `retry-after` (segundos), que só vem no `429` | mesma página |
| Cobrança mínima | **10 s por requisição**: "If you submit a request less than this, you will still be billed for 10 seconds" | [console.groq.com/docs/speech-to-text](https://console.groq.com/docs/speech-to-text) |
| Se o mínimo de 10 s também conta no ASH | **não documentado** — o orçamento abaixo é feito dos dois jeitos | — |
| Tamanho máximo do arquivo | 25 MB no plano gratuito, 100 MB no Developer | speech-to-text |
| Formatos | `flac`, `mp3`, `mp4`, `mpeg`, `mpga`, `m4a`, `ogg`, `wav`, **`webm`**; "for lower latency, convert your files to `wav`" | speech-to-text |
| Velocidade | fator de tempo real 216× no `large-v3-turbo` | speech-to-text; [model/whisper-large-v3-turbo](https://console.groq.com/docs/model/whisper-large-v3-turbo) |
| Preço (Developer) | US$ 0,04 por hora de áudio no turbo; US$ 0,111 no `large-v3` | speech-to-text |
| Latência medida neste app | 0,66–0,88 s do fim da fala ao texto colado, para falas de 4,6 s e 10,5 s (V2, 17/out/2026) | `docs/INTEGRATION.md`, "Garantias e limites" |
| Streaming ou tempo real | **nenhum endpoint de streaming, WebSocket ou realtime** foi encontrado na documentação da Groq; só os dois endpoints HTTP compatíveis com a OpenAI. A página do modelo cita "live captioning" como caso de uso, sem API própria. Comparativos de terceiros listam o Whisper da Groq como "sync API only" (a ausência não tem fonte primária) | speech-to-text; [docs.inworld.ai/stt/overview](https://docs.inworld.ai/stt/overview.md) |

**Limites da organização da chave (D5, 13/dez/2026):** o Victor aprovou o desenho sem passar os números do console (`console.groq.com/settings/limits`). A PEND-004 continua aberta; até lá, os números da tabela acima valem como teto, e o desenho só consome **metade** deles (§1.5 B).

### 1.5 Orçamento: quanto cada estratégia gasta

Premissas: uma prévia a cada intervalo, **com o áudio acumulado desde o começo** (o único recorte que o gravador atual
já entrega decodificável — §8.2), mais a requisição final. "Bruto" soma a duração real dos áudios enviados; "com mínimo"
cobra cada requisição por pelo menos 10 s.

**A — ingênua: a cada 2,5 s, áudio acumulado, sem teto** (a leitura literal de "~2–3 s"):

| Ditado | Prévias | Requisições | Áudio bruto | Com mínimo de 10 s | Ritmo de requisições |
| --- | --- | --- | --- | --- | --- |
| 10 s | 3 | 4 | 25 s | 40 s | — |
| 30 s | 11 | 12 | 195 s | 210 s | 24/min — **acima de 20 req/min** |
| 60 s | 23 | 24 | 750 s | 765 s | 24 em 60 s — `429` **dentro do ditado**, e o final pode ser o recusado |
| 5 min (mãos livres, `maxRecordingMs`) | 119 | 120 | 18.150 s | ≈ 18.165 s | estoura o ASH (7.200 s) **num só ditado** |

A estratégia A não é viável: a 2,5 s, as prévias sozinhas já passam de 20 req/min, e o reenvio cumulativo cresce com o
quadrado da duração. Mesmo a 3 s (20 prévias/min) não sobra nenhuma requisição para o final.

**B — recomendada:** primeira prévia com 3 s de áudio, depois a cada 3 s; **uma em voo** (se a anterior não voltou, o
tique é pulado); prévias só até 30 s de gravação (depois disso a legenda fica parada no último texto); no máximo **10
prévias por minuto móvel** no app inteiro; no máximo **3.600 s de áudio de prévia por hora** e **14.400 s por dia**
(metade do ASH e do ASD, contados com o mínimo de 10 s); o final nunca espera prévia:

| Ditado | Prévias | Requisições (hoje: 1) | Áudio bruto (hoje) | Com mínimo de 10 s (hoje) |
| --- | --- | --- | --- | --- |
| 5 s | 1 | 2 | 8 s (5 s) | 20 s (10 s) |
| 10 s | 3 | 4 | 28 s (10 s) | 40 s (10 s) |
| 30 s | 9 | 10 | 165 s (30 s) | 177 s (30 s) |
| 60 s | 9 | 10 | 195 s (60 s) | 207 s (60 s) |
| 5 min | 9 | 10 | 435 s (300 s) | 447 s (300 s) |

Capacidade com os números da §1.4 (contando o mínimo de 10 s — o caso pior):

| Uso | Hoje | Estratégia B | Limite que trava primeiro |
| --- | --- | --- | --- |
| ditados de 10 s por dia | 2.000 | **~480** com legenda (14.400 s ÷ 30 s); depois disso os ditados seguem **sem** legenda, como hoje (sem o teto local, o limite seria 2.000 req/dia ÷ 4 = 500) | orçamento diário de prévias |
| ditados de 30 s por dia | 960 | ~97 com legenda (14.400 ÷ 147), o resto sem legenda | orçamento diário de prévias |
| ditados de 10 s por hora | 720 | 120 com legenda (3.600 ÷ 30), o resto sem | orçamento horário de prévias |
| ditados de 30 s por hora | 240 | 24 com legenda (3.600 ÷ 147), o resto sem | orçamento horário de prévias |
| requisições por minuto de um ditado | 1 | ≤ 10 (9 prévias + o final) | — |

**Veredito:** viável no plano gratuito **para uso pessoal**, se os números da §1.4 valerem para a organização da chave
(D5) e com a estratégia B — os ditados medidos do Victor têm 4,6–10,5 s, e cada um passa a custar ~4 requisições e
~40 s de áudio cobrado. A legenda nunca consome mais da metade do ASH/ASD, nunca mais de 10 das 20 req/min, e desliga
sozinha no primeiro `429`. Os contadores são em memória: reiniciar o app zera o orçamento local (o `429` continua como
rede de proteção — RISK-054). A estratégia B **diverge** da direção "~2–3 s sem fim" do Victor: o intervalo é 3 s e
as prévias param em 30 s (D2, D3).

> Investigação que vale fora desta feature: o `retry-after` do `429` não é lido hoje (`docs/INTEGRATION.md`, "Fluxo:
> falha e nova tentativa"); a FR-DICT-46 passa a lê-lo só para o resfriamento das prévias. Os limites seguem na PEND-004.

---

## 2. Objetivo e não-objetivos

**Objetivo:** enquanto a pessoa dita, a pílula mostra em até ~4,5 s (p50) o texto que o Whisper está entendendo, sem
mudar o texto final, a hora em que ele é colado nem o que chega ao app em foco.

**Não-objetivos:**

- Digitar o texto parcial no app em foco — C3 e ADR-03 (§12).
- Mudar a transcrição final: mesma chamada, mesmo áudio inteiro, mesmos filtros, mesmo `Refiner`, mesma colagem
  (FR-DICT-48).
- Streaming de áudio por WebSocket, provedor de tempo real ou backend — Fase 4 (C8; §12).
- Usar o texto das prévias para montar ou acelerar o final (ex.: colar a última prévia) — fica para outra spec, se o
  uso mostrar que vale.
- Legenda depois de 30 s de gravação na primeira versão (D3).
- Guardar prévias no histórico, no log ou em disco (C1).
- Editar a legenda, clicar nela ou copiá-la — a pílula não recebe clique (C2).
- Configurar intervalo, tetos ou modelo da prévia na tela — constantes no código (§8).

### 2.1 Produto — a quem serve e como se mede

| | |
| --- | --- |
| **Para quem** | dev multitarefa (Victor — Fase 1), sobretudo em ditados longos e em mãos livres |
| **Dor** | "Só descubro que ele entendeu errado — ou que o microfone estava mudo — depois que o texto já entrou no documento." |
| **Elo do fluxo que fortalece** | **pílula** (retorno durante a gravação) e, indiretamente, **gravação** (microfone errado aparece em segundos, não no fim) |
| **Hipótese** | acreditamos que ver o texto parcial durante a fala faz o Victor confiar mais em ditados longos e cancelar (`Esc`) cedo os que estão errando, e saberemos se der certo quando a proporção de `session_cancel` depois de uma prévia mostrada subir e a de ditados > 30 s não cair. Mexe na H2 do `PROJECT_CONTEXT.md` (latência aceitável sem streaming): a legenda é a resposta mais barata a ela |
| **Como se mede** | eventos novos `live_caption_partial` (`latency_ms`, `audio_ms`, `outcome`) e `live_caption_off` (`reason`) (FR-DICT-50, 51), mais o `dictation_done.total_ms` que já existe, comparado com a legenda ligada e desligada (NFR-10). Só metadados (C1) |
| **Custo de não fazer** | ditados longos continuam "no escuro"; microfone errado só aparece no fim; a H2 continua sem resposta até a Fase 4 |
| **Alcance × esforço** | todo ditado com ≥ 3 s, com a opção ligada × ~3–4 dias (controlador puro + testes, IPC, pílula, Configurações, roteiro) |
| **Limite desta versão** | a legenda cobre só os **primeiros 30 s** da fala (D3). Em ditado longo em mãos livres ela serve para ver cedo se o microfone e o reconhecimento estão certos, não para acompanhar o minuto inteiro; depois de 30 s ela fica parada, com as barras e o cronômetro mostrando que a gravação continua. Uma legenda parada pode ser lida como "parou de me ouvir" — por isso o estado tem marca própria (FR-DICT-39) |

Muda texto da pílula e a tela de Configurações: o `README.md` ganha uma linha sobre a legenda (opcional, se ela vier
ligada por padrão — D4), e `strings.ts` ganha rótulo e ajuda do interruptor.

---

## 3. Rastreabilidade

| Origem | Referência |
| --- | --- |
| PRD | nenhum FR. A legenda não consta no PRD; o PRD e o SDD põem streaming na Fase 4 |
| SDD | §2 ("Streaming de áudio durante a fala — Fase 4"), §29 (Fase 4), RISK-014 (latência de falas longas), H2 (§1), PEND-004 (limites da Groq), BR-005/BR-006 (filtros), BR-014 (`sessionId`), NFR-01, NFR-04 |
| Código atual | `frontend/src/renderer/pill.ts:166-172` (gravador em pedaços de 1 s), `:110-122` (o `Blob` final), `frontend/src/main/session.ts:184-246` (transcrição final), `frontend/src/main/transcribe/groq.ts:27-32`, `:54-91` (erros e nova tentativa), `frontend/src/main/transcribe/filters.ts:41-54` (`isNoSpeech`), `frontend/src/shared/ipc.ts:58-78` (`PillState`, `RecorderStartPayload`), `frontend/src/main/index.ts:110-117` (`asResult`) |
| Specs vizinhas | `aparencia-personalizavel` (fundos da pílula, FR-UI-65/67; Configurações › Ditado, FR-UI-63/64); `pontuacao-por-voz` (proposta: também acrescenta um campo a `EditableSettings` — §10, compatibilidade) |
| Estudo de referência | não usado |
| Milestone anterior | `docs/milestones/M2-app-com-interface.md` |

A feature não consta no PRD nem no SDD: o mesmo PR que a implementar traz linha no `CHANGELOG` e nota no SDD (§16).

Âncoras conferidas em 13/dez/2026 no HEAD `92ae7e9` mais a árvore de trabalho. `session.ts`, `config.ts`,
`settings.ts` e `transcribe/**` estavam sendo mudados por outros trabalhos no mesmo dia (ex.: `TranscribeOptions` já
tem `speechEndMs`, que o `groq.ts` lido ainda não usa): a T2 reconfere as linhas e os filtros que a FR-DICT-42 reaproveita
antes de mexer.

---

## 4. Atores e permissões

| Ator | O que pode | Como o código confere |
| --- | --- | --- |
| usuário | liga ou desliga a legenda em Configurações › Ditado (vale depois de reiniciar, D15); dita como hoje | `settings:save` validado no main (§10) |
| processo main | recebe os pedaços do áudio durante a gravação, decide quando mandar uma prévia, chama a Groq, manda o texto parcial à pílula pelo `pill:state` | `SessionController` dono do estado; `LiveCaptionController` só aconselha; validação de remetente, `sessionId`, sequência e tamanho de todo `recorder:chunk` |
| renderer (pílula) | grava como hoje; **além disso**, com a legenda ligada, repassa cada pedaço do gravador ao main; mostra a legenda | `contextIsolation`, `sandbox`; CSP `connect-src 'none'` intacta — a pílula **não** fala com a rede (`pill.html:7`) |
| preload | expõe uma função nova, `chunk`, ao lado das de hoje | `contextBridge` (`frontend/src/preload/pill.ts:22-30`) |
| Groq | recebe o áudio parcial (prefixo do mesmo áudio) e devolve texto | `Authorization: Bearer` só no main; timeout curto e sem nova tentativa para prévia (FR-DICT-40) |
| app em foco | **nada muda**: só recebe o Ctrl+V do final | — |

---

## 5. Requisitos funcionais

IDs definitivos `FR-DICT-34…57` (D12, os próximos livres depois da `pontuacao-por-voz`; na proposta, `FR-LV-01…24`, na mesma ordem). "Sessão" = um ditado, identificado pelo `sessionId` (BR-014).

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-DICT-34 | QUANDO uma sessão começa e `liveCaption` é `true` O SISTEMA DEVE mandar `liveCaption: true` no `recorder:start` | direção do Victor | P1 |
| FR-DICT-35 | ENQUANTO grava com `liveCaption: true` A PÍLULA DEVE repassar ao main, por `recorder:chunk`, cada pedaço que o gravador entrega, na ordem, com `sessionId` e `seq` consecutivo a partir de 0 | §8.2 | P1 |
| FR-DICT-36 | QUANDO `liveCaption` é `false` O SISTEMA DEVE gravar, transcrever e mostrar a pílula exatamente como hoje, sem nenhum `recorder:chunk` e sem nenhuma requisição além da final | opt-out | P1 |
| FR-DICT-37 | ENQUANTO a sessão está gravando O SISTEMA DEVE pedir uma prévia quando o áudio recebido tem ≥ 3 s e já se passaram ≥ 3 s desde o último pedido de prévia da sessão | §1.5 B; D2 | P1 |
| FR-DICT-38 | QUANDO chega a hora de uma prévia e a anterior ainda não voltou O SISTEMA DEVE pular essa prévia (no máximo uma em voo por sessão) | §1.5 B | P1 |
| FR-DICT-39 | QUANDO a gravação passa de 30 s O SISTEMA DEVE parar de pedir prévias nesta sessão e manter na pílula a última legenda mostrada, em cor atenuada (`--ts-text-muted`, desde que passe 4,5:1 nos quatro fundos — FR-DICT-55), enquanto barras e cronômetro seguem | §1.5 B; D3 | P1 |
| FR-DICT-40 | QUANDO pede uma prévia O SISTEMA DEVE mandar à Groq a concatenação dos pedaços 0…n recebidos, com o mesmo `language`, `temperature=0` e `verbose_json` do final, timeout de 4 s e sem nova tentativa em `5xx` | §8.2; NFR-08 | P1 |
| FR-DICT-41 | QUANDO a prévia volta com texto e a sessão ainda está gravando e o `seq` dela é maior que o da última legenda mostrada O SISTEMA DEVE mostrar o texto na pílula, no `pill:state` de `listening`; todo `pill:state` de `listening` depois disso (mãos livres, aviso do fim do tempo — `showListening`, `session.ts:294-301`, reenviado pelo temporizador de `:128-133`) DEVE levar a legenda atual, para ela não sumir | — | P1 |
| FR-DICT-42 | QUANDO a prévia volta e `isNoSpeech` a reprova (vazio, silêncio, alucinação conhecida) O SISTEMA DEVE manter a legenda anterior, sem mostrar o texto | C3; BR-006 | P1 |
| FR-DICT-43 | QUANDO a tecla é solta, o limite de tempo encerra a gravação ou o `Esc` cancela O SISTEMA DEVE abortar a prévia em voo e descartar toda resposta de prévia que chegar depois | FR-DICT-48 | P1 |
| FR-DICT-44 | SE uma prévia falha (rede, timeout, `401`/`403`, `5xx`, corpo inválido) ENTÃO O SISTEMA DEVE descartá-la sem mostrar erro na pílula; SE duas prévias seguidas da mesma sessão falham ENTÃO O SISTEMA DEVE parar as prévias nesta sessão; SE a Groq recusa uma prévia com `400` (não aceita o áudio truncado — T1) ENTÃO O SISTEMA DEVE parar as prévias até o app reiniciar, já na primeira vez, sem afetar o final | direção do Victor; D11; T1 (acrescentado na implementação, 13/dez/2026) | P1 |
| FR-DICT-45 | SE uma prévia recebe `429` ENTÃO O SISTEMA DEVE parar as prévias pelo resto desta sessão, sem erro na pílula | direção do Victor | P1 |
| FR-DICT-46 | SE uma prévia ou um final recebe `429` ENTÃO O SISTEMA DEVE suspender as prévias de todas as sessões pelo tempo do `retry-after`, ou 60 s sem ele (resfriamento) | §1.4; D6 | P1 |
| FR-DICT-47 | QUANDO as prévias estão suspensas, paradas ou falharam O SISTEMA DEVE mandar a transcrição final como hoje e mostrar o erro dela, se houver, como hoje | C4; ADR-04 | P1 |
| FR-DICT-48 | QUANDO a gravação termina O SISTEMA DEVE fazer a transcrição final pelo `recorder:result`, com o áudio inteiro, os filtros, o `Refiner` e a inserção de hoje, sem esperar nenhuma prévia | direção do Victor; ADR-04 | P1 |
| FR-DICT-49 | ANTES de pedir uma prévia O SISTEMA DEVE conferir os tetos do app inteiro — no máximo 10 prévias nos últimos 60 s, 3.600 s de áudio de prévia na última hora e 14.400 s nas últimas 24 h, contando cada prévia por pelo menos 10 s e **no momento do envio**, inclusive as abortadas e as que falharem (a Groq conta a requisição) — e pular a prévia que passaria de um deles | §1.5 B; NFR-11; D13 | P1 |
| FR-DICT-50 | QUANDO uma prévia termina (texto, sem fala, descartada por atraso, abortada ou com erro) O SISTEMA DEVE registrar `live_caption_partial` com `session`, `seq`, `audio_ms`, `latency_ms` e `outcome` (`shown`, `empty`, `stale`, `aborted` ou o código de erro), sem texto | C1; §2.1 | P1 |
| FR-DICT-51 | QUANDO as prévias param numa sessão ou ficam suspensas O SISTEMA DEVE registrar `live_caption_off` com `session` e `reason` (`limit_30s`, `rate_limited`, `failures`, `budget`, `chunk_gap`, `refused`) e, no resfriamento, `cooldown_ms` | §2.1 | P2 |
| FR-DICT-52 | O SISTEMA NÃO DEVE gravar áudio parcial nem texto parcial em disco, log, histórico ou clipboard, e DEVE descartar os pedaços do main quando a sessão termina, é cancelada ou falha | C1; NFR-04 | P1 |
| FR-DICT-53 | QUANDO o main recebe um `recorder:chunk` fora de ordem, de outra sessão, de outro remetente, maior que 256 KB ou que levaria o total da sessão acima de 25 MB O SISTEMA DEVE recusá-lo (`ipc_rejected`) e, se for da sessão atual, parar as prévias nesta sessão (`chunk_gap`) | NFR-05 | P1 |
| FR-DICT-54 | QUANDO a pílula recebe `caption` no `listening` O SISTEMA DEVE mostrar o texto numa área abaixo de "Ouvindo…", em até duas linhas, com reticências no **começo** quando o texto é maior, e a pílula cresce em altura para ela, para longe da borda da tela | direção do Victor; D9 | P1 |
| FR-DICT-55 | O SISTEMA DEVE mostrar a legenda com contraste ≥ 4,5:1 em todos os fundos da pílula (Grafite, Vermelho, Laranja, Azul — FR-UI-65), sem animação de altura nem de texto quando o sistema pede movimento reduzido, e fora da região `aria-live` da pílula | NFR acessibilidade | P1 |
| FR-DICT-56 | QUANDO a sessão passa de `listening` a `transcribing` O SISTEMA DEVE manter a última legenda visível até a pílula sumir; QUANDO vai a `error`, `notice` (inclusive "Cancelado") ou `hidden` O SISTEMA DEVE tirar a legenda | D8 | P2 |
| FR-DICT-57 | QUANDO Configurações › Ditado é mostrada O SISTEMA DEVE exibir o interruptor "Legenda ao vivo" com uma linha de ajuda sobre o envio extra de áudio à Groq, salvando sozinho como os outros campos (FR-UI-64), e a mudança vale como a dos outros campos de Ditado: depois de reiniciar, com a faixa "Reiniciar agora" (FR-DICT-13, FR-UI-31; D15) | FR-UI-63, FR-UI-64 | P1 |

> **Revisão de 14/dez/2026 (pedido do Victor):** a pílula destaca as palavras que a última prévia trouxe — as que
> vêm depois do trecho que ela divide com a anterior, sem contar maiúsculas e pontuação (`freshStart`,
> `frontend/src/main/live-caption.ts`; campo `captionFreshAt` de `pill:state`). O destaque é só de peso (600 em
> `.caption .fresh`), sem cor nova e sem animação, então FR-DICT-55 segue valendo como está (cores só `--ts-text` e
> `--ts-text-muted`, nada a parar com movimento reduzido). Legenda congelada (FR-DICT-39) não destaca nada.
> FR-DICT-56: depois de uma colagem a pílula vai a `notice` "Colado ✓" (spec `ditado-por-voz`, revisão de
> 14/dez/2026), sem a legenda — a citação do texto colado ocupa o lugar dela.

**Casos de borda:**

- **Toque curto sem fala / ditado < 3 s:** nenhuma prévia (FR-DICT-37); igual a hoje.
- **Sem chave:** a sessão nem começa (`no_api_key`, `session.ts:106-110`); nenhuma prévia.
- **Chave inválida:** a prévia recebe `401` e é descartada em silêncio (FR-DICT-44); o final mostra `invalid_api_key` como
  hoje.
- **Sem rede:** prévias falham em silêncio, param após duas (FR-DICT-44); o final mostra `network_error`.
- **Limite da Groq (`rate_limited`):** prévias param na sessão e entram em resfriamento (FR-DICT-45, 46); o final ainda é
  tentado (FR-DICT-47) e, se também levar `429`, mostra o erro de hoje.
- **Foco muda durante a gravação (RISK-006):** sem efeito: a legenda não depende do app em foco.
- **Microfone ocupado ou sem permissão:** `mic_unavailable`/`mic_denied` antes de qualquer pedaço; nenhuma prévia.
- **Limite de 5 min (BR-011):** as prévias já pararam em 30 s (FR-DICT-39); o final é como hoje.
- **`Esc` (RISK-013):** prévia em voo abortada, legenda some, "Cancelado" como hoje (FR-DICT-43, 56).
- **Duas telas / `pill.position: top-center`:** a pílula cresce para baixo no topo e para cima embaixo (FR-DICT-54).
- **Prévia que volta fora de ordem** (a de `seq` 4 depois da de `seq` 5): descartada (`stale`, FR-DICT-41) — só com uma em
  voo isso não acontece, mas a regra fica.
- **Legenda mudando para trás:** a prévia n+1 pode reescrever palavras da prévia n (o Whisper relê o áudio todo). É
  esperado: a legenda é substituída inteira, nunca concatenada.
- **Áudio colado de outra sessão:** pedaço com `sessionId` antigo é ignorado (FR-DICT-53).
- **Tecla seguida de outra em até 1 s (atalho — BR-003):** a sessão é cancelada como hoje (`cancel('shortcut')`); a
  prévia em voo é abortada e a legenda some, como no `Esc` (FR-DICT-43, 56). Na prática não há prévia: a primeira sai
  com 3 s.
- **Clipboard (BR-010) e colagem bloqueada (`paste_blocked`, BR-009):** a legenda nunca toca o clipboard; o final cola
  ou cai em "Texto copiado — cole com Ctrl+V" exatamente como hoje, e esse aviso aparece sem legenda (FR-DICT-56).

---

## 6. Requisitos não-funcionais

| Categoria | Requisito (com limiar) | Como se verifica |
| --- | --- | --- |
| NFR-08 Latência da prévia | do pedido da prévia à legenda na tela: p50 ≤ 1,2 s, p95 ≤ 2,5 s, para áudio parcial ≤ 30 s; timeout da prévia 4 s — **provisório**: a T1 mede e a D13 confirma | `live_caption_partial.latency_ms`, 30 ditados de 10–30 s (V-LV-3) |
| NFR-09 Atraso da legenda | o texto mostrado cobre a fala até ≤ 4,5 s atrás (p50): intervalo de 3 s + pedaço de 1 s do gravador + latência | V-LV-3, cronômetro × legenda |
| NFR-10 Final intacto (NFR-01) | `dictation_done.total_ms` com a legenda ligada: p50 ≤ p50 desligada + 150 ms; o texto inserido é idêntico ao que sairia com ela desligada (mesmo áudio) | 20 ditados com e 20 sem, mesmas falas (V-LV-4); teste de unidade da FR-DICT-48 |
| NFR-11 Consumo da Groq | prévias ≤ 10 por minuto móvel e ≤ 9 por ditado; áudio de prévia ≤ 3.600 s/h e ≤ 14.400 s/dia contado com o mínimo de 10 s; nenhuma prévia em resfriamento | `live-caption.test.ts` com relógio injetado; contagem no log depois do V-LV-6 |
| NFR-12 Memória | cópia dos pedaços no main ≤ 1,3 MB por sessão (5 min a 32 kbps ≈ 1,2 MB), liberada no fim; NFR-03 em repouso inalterado | revisão + Gerenciador de Tarefas antes/depois de 10 ditados |
| Privacidade (C1, NFR-04) | áudio parcial e texto parcial só em memória, só durante a sessão; nunca em disco, log, histórico ou clipboard; o log da prévia só tem números e códigos | revisão do `logger`; leitura de `main.log` e do histórico depois do roteiro (V-LV-9) |
| Segurança Electron (NFR-05) | CSP de `pill.html` inalterada (`connect-src 'none'`); `recorder:chunk` validado no main (remetente, tipos, tamanho, sequência) | teste do validador; revisão |
| Foco (C2) | a pílula continua sem foco nem clique, mesmo maior | V-LV-1: o cursor continua piscando no app em foco |
| Acessibilidade | legenda ≥ 4,5:1 nos quatro fundos; fora da região `aria-live`; sem animação com movimento reduzido | TEST-025 ampliado (tokens); V-LV-10 com Narrador e "reduzir movimento" |
| Observabilidade | `live_caption_partial` e `live_caption_off` com campos primitivos | revisão de `main.log` (V-LV-9) |
| Degradação | prévia que falha não aparece; o final sempre roda e mostra o próprio erro (C4 só no final — D11) | V-LV-6, V-LV-7 |
| i18n | N/A — produto em pt-BR; o rótulo do interruptor em `strings.ts`; a legenda é o texto do Whisper | — |
| Fuso horário | N/A — a legenda não mostra data nem hora | — |

---

## 7. Telas e estados

**Onde monta:** pílula — `frontend/src/renderer/pill.html`, `pill.ts`, `pill.css`; estado em
`frontend/src/shared/ipc.ts` (`PillState.caption`); janela em `frontend/src/main/pill-window.ts` e
`pill-placement.ts`. Configurações › Ditado — `frontend/src/renderer/main-window/` (uma linha nova).
**Onde NÃO aparece:** bandeja, Início, Histórico; estados `error`, `notice` e `hidden`; sessões com a opção desligada.

| Estado da pílula | O que aparece |
| --- | --- |
| `hidden` | nada |
| `listening`, antes da primeira prévia | como hoje: barras, "Ouvindo…", cronômetro (e a dica de mãos livres ou do fim do tempo) |
| `listening`, com legenda | a mesma linha de cima e, embaixo, a legenda em até duas linhas, com "…" no começo quando é maior |
| `listening`, depois de 30 s | a última legenda, parada e atenuada (FR-DICT-39); barras e cronômetro seguem |
| `transcribing` | "Transcrevendo…" com os três pontos; a última legenda continua embaixo até a pílula sumir (D8) |
| `notice` | como hoje ("Texto copiado…", "Cancelado"); sem legenda |
| `error` | como hoje (erro do **final**); sem legenda. Erro de prévia nunca aparece |

**Interação:** nenhuma nova. Tecla e `Esc` como hoje; a legenda não recebe clique nem foco.

### 7.1 Wireframe — diagrama 1 de 4

```text
listening, sem legenda (igual a hoje)
┌──────────────────────────────────────────────────────┐
│  ●  ▂▃▅▇▅▃▂   Ouvindo…                        0:07   │
└──────────────────────────────────────────────────────┘

listening, com legenda (a pílula cresce para cima quando está embaixo da tela)
┌──────────────────────────────────────────────────────┐
│  ●  ▂▃▅▇▅▃▂   Ouvindo…                        0:14   │
│  …a gente sobe o deploy amanhã depois da revisão do  │
│  pull request e avisa o time no canal                │
└──────────────────────────────────────────────────────┘
      ↑ legenda: texto do Whisper, duas linhas, "…" no começo quando não cabe,
        fora da região aria-live, cor de texto da pílula

transcribing (a última legenda fica até a pílula sumir)
┌──────────────────────────────────────────────────────┐
│  •••  Transcrevendo…                                 │
│  …a gente sobe o deploy amanhã depois da revisão do  │
│  pull request e avisa o time no canal                │
└──────────────────────────────────────────────────────┘

erro do final (a legenda some; erro de prévia nunca chega aqui)
┌──────────────────────────────────────────────────────┐
│  ▲  Limite gratuito da Groq atingido — tente em      │
│     instantes                                        │
└──────────────────────────────────────────────────────┘
```

Duas telas: a pílula vai para a tela de hoje (`pillBounds`). `pill.position: top-center`: a pílula cresce para baixo.
A pílula de uma linha fica no mesmo lugar de hoje; só a parte nova se estende para o centro da tela. Mecanismo: hoje o
`body` centraliza a pílula na janela (`pill.css:15-18`) e `pillBounds` põe o **centro** da janela a 60 px da borda
(`pill-placement.ts`, `PILL_CENTER_FROM_EDGE`). Com a opção ligada, a janela fica mais alta (valor na T4, hoje 120 px),
`pillBounds` passa a posicionar pela borda da pílula de uma linha (mesmo lugar de hoje) e a pílula recebe
`anchor` no `pill:state` (§10) para se prender à borda de baixo (`bottom-center`) ou de cima (`top-center`) da janela.
Como a janela é transparente e não recebe clique, a área extra não atrapalha o app embaixo.

```text
Configurações › Ditado (linha nova, no grupo do comportamento do ditado)
┌──────────────────────────────────────────────────────────────┐
│ Legenda ao vivo                                    [ ●━━ ]   │
│ Mostra na pílula o texto enquanto você fala. Envia trechos   │
│ extras do áudio à Groq, com a sua chave.                     │
└──────────────────────────────────────────────────────────────┘
```

Texto final da ajuda em `strings.ts` na implementação; o sentido (envio extra de áudio à mesma Groq) é requisito
(FR-DICT-57, §9 privacidade).

---

## 8. Arquitetura — onde isso encaixa

**Lados envolvidos:** main (`session.ts`, um módulo novo `live-caption.ts`, `transcribe/groq.ts`,
`transcribe/transcriber.ts`, `index.ts` para o validador, `config.ts`, `settings.ts`, `strings.ts`), preload da pílula
(`preload/pill.ts`), renderer da pílula (`pill.ts`, `pill.html`, `pill.css`, `global.d.ts`), tipos
(`shared/ipc.ts`), janela (`pill-window.ts`, `pill-placement.ts`) e a janela principal (sub-página Ditado).

**Componente novo ou existente?**

- **Novo `LiveCaptionController`** (`frontend/src/main/live-caption.ts`), lógica pura, sem `electron`, com relógio e
  `Transcriber` injetados (como `hotkey.ts` e `groq.ts`). Guarda os pedaços da sessão, a sequência, a prévia em voo
  (`AbortController`), a última legenda mostrada, as falhas seguidas e — no app inteiro — a lista de prévias das
  últimas 24 h (instante e segundos cobrados) e o fim do resfriamento. Responde "posso pedir uma prévia agora?",
  monta o áudio, chama o `Transcriber` e devolve ao `SessionController` o texto a mostrar ou nada.
- **`SessionController`** continua o dono do estado: cria o controlador da sessão em `start`, repassa os
  `recorder:chunk`, chama o tique, põe a legenda no `pill:state` de `listening`, e em `stop`/`cancel`/`fail`/`shutdown`
  manda abortar e descartar. A transcrição final não muda de lugar (`onRecorderResult`).
- **`Transcriber`** ganha opções opcionais em `TranscribeOptions`: `signal?: AbortSignal`, `timeoutMs?: number`,
  `retry?: boolean` (padrão `true`, o de hoje) e `model?: string` (padrão o do `config.json`). O resultado de erro
  ganha `retryAfterMs?: number`, lido do cabeçalho `retry-after` só no `429`. Sem essas opções, o comportamento é o de
  hoje (C5: qualquer adapter pode ignorar `model` e `retryAfterMs`).
- **Pílula:** repassa os pedaços (só com a opção ligada) e mostra a legenda; não decide nada.

**Lógica pura ou presa ao Electron?** O controlador, o recorte da legenda (`captionTail`: últimos ~110 caracteres,
cortados em fronteira de palavra, com "…" no começo) e os tetos são puros e testados com `node:test`.

**Provedor externo?** O mesmo `GroqTranscriber`, atrás de `Transcriber` (C5). Nenhum provedor novo.

**Estado:** só o `SessionController`; todo `recorder:chunk` e toda resposta de prévia carregam ou são conferidos pelo
`sessionId` (BR-014) e pelo `seq`.

**Configuração:** campo novo `liveCaption` (§9), editável em Configurações › Ditado. Os tetos (3 s, 30 s, 10/min,
3.600 s/h, 14.400 s/dia, 4 s, 60 s) são constantes no código (`LIVE_CAPTION`, `frontend/src/main/live-caption.ts`),
documentadas em `docs/API.md` (D13, aprovadas em bloco em 13/dez/2026).

**Modelo da prévia:** sempre o `whisper-large-v3-turbo` (D7, aprovado em 13/dez/2026), qualquer que seja o modelo do final: os limites da Groq são por modelo, e com o final em `large-v3` as prévias não disputam a cota dele.

```text
tecla → uiohook → HotkeyController → SessionController.start
      → recorder:start { liveCaption: true } → pílula grava em pedaços de 1 s
      → recorder:chunk (seq 0, 1, 2, …) → SessionController → LiveCaptionController guarda
      → a cada 3 s, se cabe nos tetos e nada em voo: Transcriber (prefixo 0…n, timeout 4 s, sem retry)
      → filtros → pill:state listening { caption } → pílula mostra a legenda
tecla solta → SessionController.stop → aborta a prévia em voo → recorder:stop
      → recorder:result (áudio inteiro, como hoje) → GroqTranscriber → filtros → Refiner → TextInserter
      → pill:state hidden
```

### 8.1 UML de sequência — diagrama 2 de 4

```mermaid
sequenceDiagram
    actor U as Usuario
    participant H as Hook de teclado
    participant M as Main - SessionController e LiveCaption
    participant P as Pilula - renderer
    participant G as Groq
    participant A as App em foco

    U->>H: segura a tecla e fala
    H->>M: start
    M->>P: recorder:start com liveCaption true
    M->>P: pill:state listening
    loop a cada 1 s de gravacao
        P->>M: recorder:chunk sessionId, seq, pedaco
    end
    loop a cada 3 s, ate 30 s de gravacao
        alt cabe nos tetos, nada em voo, sem resfriamento
            M->>G: POST prefixo 0..n, timeout 4 s, sem retry
            alt texto valido
                G-->>M: texto parcial
                M->>P: pill:state listening com caption
            else sem fala ou alucinacao
                G-->>M: no_speech
                Note over M: legenda anterior fica
            else 429
                G-->>M: rate_limited e retry-after
                Note over M: previas param na sessao e resfriamento no app
            else rede, timeout, 401, 5xx
                G--xM: erro
                Note over M: descarta em silencio, duas seguidas param a sessao
            end
        else fora dos tetos ou em voo
            Note over M: pula o tique
        end
    end
    U->>H: solta a tecla
    H->>M: stop
    M->>M: aborta a previa em voo
    M->>P: recorder:stop
    M->>P: pill:state transcribing, legenda fica
    P->>M: recorder:result com o audio inteiro
    M->>G: POST audio inteiro, como hoje
    alt erro do final
        G-->>M: erro
        M->>P: pill:state error, sem legenda
    else texto valido
        G-->>M: texto final
        M->>A: clipboard e Ctrl+V
        M->>P: pill:state hidden
    end
```

### 8.2 O áudio parcial: o que o gravador de hoje já entrega

- O gravador grava `audio/webm;codecs=opus` a 32 kbps em pedaços de 1 s (`pill.ts:67-70`, `:166-171`). Num WebM gravado
  pelo `MediaRecorder` do Chromium, **só o primeiro pedaço** traz o cabeçalho (EBML, `Segment`, `Tracks`); os seguintes
  são continuação do mesmo fluxo (clusters), com o tamanho do segmento "desconhecido" (gravação ao vivo). Um pedaço
  sozinho, a partir do segundo, **não** é um arquivo decodificável.
- **A concatenação dos pedaços 0…n é** um WebM válido — é exatamente o que o app já manda hoje no final
  (`new Blob(rec.chunks)`, `pill.ts:117`), só que mais curto. É um fluxo ao vivo truncado, o mesmo formato que a Groq
  já aceita em todo ditado. Por isso a prévia manda **o prefixo acumulado** (FR-DICT-40), sem mudar o gravador.
- **"Só os últimos N s"** (pedaço 0 + pedaços k…n) **não está verificado**: o corte entre pedaços pode cair no meio de
  um cluster e os tempos dão um salto. Fica fora desta versão; se a D3 pedir legenda depois de 30 s, a T1 testa isso
  ou o caminho alternativo — capturar PCM do `AudioContext` que o medidor já abre (`pill.ts:90-108`) e montar um WAV da
  janela, que a Groq recomenda para latência (§1.4). Os dois são código novo de áudio; nenhum entra sem a T1.
- **Onde montar o prefixo:** no main, com os pedaços recebidos por `recorder:chunk` (Buffer.concat), porque a pílula não
  tem rede (`connect-src 'none'`, `pill.html:7`) e a chave só existe no main (ADR-08). A cópia no main é a mesma ordem
  de grandeza do final (≈ 4 KB por segundo) e some no fim da sessão.
- **Ordem dos pedaços:** `event.data.arrayBuffer()` é assíncrono; a pílula encadeia os envios para o `seq` sair em
  ordem, e o main recusa buraco ou repetição (FR-DICT-53).
- **Spike T1 (antes do resto):** confirmar com 5 gravações reais que o prefixo 0…n de 3, 6, 9, 12 e 30 s volta
  transcrito pela Groq, e medir a latência. Se o prefixo truncado falhar, o `recorder.requestData()`
  na hora da prévia **não** resolve (ele só esvazia o buffer como mais um pedaço do mesmo fluxo); o plano B é o
  caminho PCM → WAV acima (código novo de áudio), e a spec volta ao Victor antes dele.
- **Resultado da T1 (13/dez/2026, sem a chave do Victor):** o agente não leu nem decifrou a chave salva, então a parte
  "a Groq aceita" fica para o **V-LV-1**, primeiro passo do roteiro. O que se conferiu localmente: (a) pelo código, a
  prévia é um prefixo em bytes do mesmo `Blob` que o app já manda no final (`new Blob(rec.chunks)` = pedaços 0…n,
  sempre a partir do primeiro, que traz o cabeçalho EBML/`Segment`/`Tracks`); (b) com o `ffmpeg` 7 da máquina, um WebM
  Opus mono de 32 kbps em modo ao vivo (`-live 1`, tamanho de segmento desconhecido e sem `Cues`, como o do
  `MediaRecorder`) de 31 s, cortado em bytes arbitrários (7 %, 19 %, 33 %, 50 %, 71 % e 97 %, inclusive no meio de um
  bloco), foi decodificado pelo `ffprobe`/`ffmpeg` com código de saída 0 em todos os cortes — 2,47 s, 10,55 s e 30,09 s
  de áudio nos cortes de 7 %, 33 % e 97 % —, só com o aviso "File ended prematurely" no último pacote incompleto. Isso
  mostra que um decodificador comum aceita o WebM ao vivo truncado; **não** prova o layout exato de bytes do Chromium
  nem o decodificador da Groq. Proteção no código: se a Groq recusar a prévia com `400`, as prévias se desligam
  sozinhas até o app reiniciar (`live_caption_off` `refused`, FR-DICT-44) e o final segue como hoje. A latência
  (NFR-08) também só se mede no V-LV-3; o limiar fica provisório até lá.

---

## 9. Modelo de dados

**Onde vive:** `config.json` (`frontend/src/main/config.ts`: `AppConfig`, `defaultConfig`, `normalizeConfig`).
Nada em SQLite: prévias nunca vão ao histórico.

**Muda o formato de dado persistido?** **Não** no sentido de migração: `liveCaption` é campo aditivo com default, como
`history`, `theme` e `appearance` (`config.ts:22-36`); `version` continua 1 e um `config.json` sem ele usa o default.
Nenhum campo existente serve: `sounds` e os outros controlam outras coisas.

| Onde | Campo / coluna | Tipo | Default | Faixa válida e o que acontece se for inválido |
| --- | --- | --- | --- | --- |
| `config.json` | `liveCaption` | boolean | `false` (D4, aprovado em 13/dez/2026 — opt-in: a legenda multiplica por ~4 as requisições e o áudio enviado à Groq, §1.5) | `true`/`false`; outro valor → default com `config_invalid_field` `liveCaption` (BR-012), validado como `sounds` |
| `config.json` | `transcription.model` (existente) | string | `whisper-large-v3-turbo` | só do final: a prévia usa sempre o turbo (D7) |
| `config.json` | `language` (existente) | string `^[a-z]{2}$` | `pt` | a prévia usa o mesmo |
| memória do main | pedaços da sessão, prévias das últimas 24 h, fim do resfriamento | — | vazio | nunca persistido; zera ao reiniciar o app (RISK-054) |

- **Unicidade / idempotência:** `seq` consecutivo por `sessionId`; uma prévia em voo por sessão; legenda só avança com
  `seq` maior (FR-DICT-41).
- **Retenção:** pedaços apagados no fim da sessão; registros de prévias expiram em 24 h, em memória.
- **Privacidade:** nunca em disco: áudio parcial, texto parcial. No log, só `seq`, `audio_ms`, `latency_ms`, `outcome`,
  `reason`, `cooldown_ms`. **Mais áudio sai para a Groq:** o mesmo provedor, a mesma chave, a mesma voz — reenviada em
  prefixos (até ~6× o áudio de um ditado de 30 s). A política de dados da Groq ([Security Guide §13](../../Security-Guide.md#13-privacidade-lgpd))
  vale igual; a ajuda do interruptor diz isso (FR-DICT-57).

### 9.1 ER — diagrama 3 de 4

```mermaid
erDiagram
    CONFIG_JSON ||--|| TRANSCRIPTION : tem
    CONFIG_JSON ||--o{ SESSAO_EM_MEMORIA : configura
    SESSAO_EM_MEMORIA ||--o{ PEDACO_DE_AUDIO : guarda
    SESSAO_EM_MEMORIA ||--o{ PREVIA : pede
    ORCAMENTO_DO_APP ||--o{ PREVIA : conta
    CONFIG_JSON {
        int version "1, inalterado"
        string language "pt"
        boolean sounds
        boolean liveCaption "novo"
    }
    TRANSCRIPTION {
        string provider "groq"
        string model "whisper-large-v3-turbo"
    }
    SESSAO_EM_MEMORIA {
        string sessionId
        int nextSeq "novo"
        int lastShownSeq "novo"
        int consecutiveFailures "novo"
        boolean partialsOff "novo"
    }
    PEDACO_DE_AUDIO {
        int seq "novo, so memoria"
        bytes data "novo, so memoria"
    }
    PREVIA {
        int seq "novo"
        int audioMs "novo"
        int billedSeconds "novo, minimo 10"
        long requestedAt "novo"
    }
    ORCAMENTO_DO_APP {
        long cooldownUntil "novo, so memoria"
    }
```

Sem índice (não há SQLite). A unicidade vem do par `sessionId` + `seq`; o orçamento é uma lista em memória das prévias
das últimas 24 h, consultada antes de cada pedido (FR-DICT-49).

---

## 10. Contrato

**Canais IPC**

| Canal | Direção | Payload (sempre com `sessionId`) | Validação no main |
| --- | --- | --- | --- |
| `recorder:start` (existente) | main → pílula | `RecorderStartPayload` + `liveCaption: boolean` | — (main envia) |
| `recorder:chunk` (**novo**) | pílula → main | `{ sessionId: string; seq: number; mimeType: string; data: ArrayBuffer }` | remetente é a pílula; `sessionId` é o da sessão gravando; `seq` inteiro, igual ao próximo esperado; `mimeType` começa com `audio/`; `data` ≤ 256 KB; total da sessão ≤ 25 MB (`MAX_AUDIO_BYTES`, `index.ts:61`); senão `ipc_rejected` e, na sessão atual, prévias paradas (`chunk_gap`) |
| `pill:state` (existente) | main → pílula | `PillState` + `caption?: string` (só em `listening` e `transcribing`; ≤ ~110 caracteres, já recortado com "…" pelo main) + `captionFrozen?: boolean` (as prévias pararam em 30 s: legenda atenuada — FR-DICT-39; campo acrescentado na implementação) + `anchor?: 'bottom' \| 'top'` (só com a opção ligada; de `pill.position`: a pílula se prende à borda de baixo ou de cima da janela e cresce para o centro da tela) | — (main envia) |
| `settings:save` (existente) | janela → main | `EditableSettings` + `liveCaption: boolean` (nove chaves: as oito de hoje, que já incluem `voiceCommands`, mais esta) | `hasExactKeys` com a chave nova; `typeof liveCaption === 'boolean'` |
| `settings:get` (existente) | main → janela | `SettingsView` com `liveCaption` | — |

Extensão do `PillState` em vez de canal novo main → pílula: a legenda chega no mesmo quadro que estado, cores e
cronômetro, sem ordem a combinar entre dois canais. Os três arquivos de cada par mudam juntos: `shared/ipc.ts`,
`preload/pill.ts` (função `chunk`, nome do canal copiado) e `renderer/global.d.ts`.

**HTTP (provedor externo)**

| Método | URL | Autenticação | Retorno |
| --- | --- | --- | --- |
| `POST` (o mesmo de hoje, mais vezes) | `https://api.groq.com/openai/v1/audio/transcriptions` | `Authorization: Bearer <chave>` só no main | `text`, `duration`, `segments[].no_speech_prob`; no `429`, o cabeçalho `retry-after` |

Prévia: mesmos campos do final (`file` = prefixo `audio.webm`, `model` (D7), `language`, `temperature=0`,
`response_format=verbose_json`); timeout 4 s; nenhuma nova tentativa; abortável.

**Formato:** registrar em `docs/API.md` (canal `recorder:chunk`, campos novos de `recorder:start`, `pill:state` e
`settings:*`, as constantes da prévia) e em `docs/INTEGRATION.md` ("Uma requisição por ditado" passa a "uma final, mais
até 9 prévias") **antes** do código que os consome.

**Códigos de erro:** nenhum novo. A prévia reaproveita `ErrorCode` só para o `outcome` do log; nenhum chega à pílula.
O resultado de erro do `Transcriber` ganha `status?` (o HTTP que a Groq devolveu) e `retryAfterMs?` (do `retry-after`,
só no `429`): o controlador usa o `status` para distinguir o `400` (prévia recusada) do `5xx`.

**Efeitos colaterais:** mais requisições à Groq; dois eventos de log novos; nenhum efeito no clipboard, na bandeja ou
no histórico.

**Compatibilidade:** main, preload e renderer da pílula mudam juntos (o main novo com a pílula velha só não recebe
pedaços: as prévias não acontecem). `settings:save` exige as chaves exatas — a spec
[`pontuacao-por-voz`](pontuacao-por-voz.md) já acrescentou `voiceCommands` no código em 13/dez/2026 (oito chaves,
`frontend/src/main/settings.ts:1-4`); esta passa a nove e ajusta o validador e os testes dela. Um
`config.json` com `liveCaption` aberto por uma versão anterior é aceito: o campo desconhecido é ignorado.

---

## 11. Fluxo ponta a ponta

```text
1. usuário segura a tecla de ditado (ou toca, mãos livres) e fala
2. hook → HotkeyController → SessionController.start (sem chave: no_api_key, como hoje)
3. recorder:start { liveCaption } → pílula grava; com a opção ligada, repassa cada pedaço (recorder:chunk)
4. a cada 3 s, até 30 s: LiveCaptionController confere tetos, resfriamento e prévia em voo
   → pede a prévia do prefixo → texto válido vira legenda; sem fala mantém a anterior; erro some
5. tecla solta: aborta a prévia em voo; transcrição final como hoje; legenda fica no "Transcrevendo…"
6. texto final colado; pílula some (ou mostra o erro do final, sem legenda)
```

### 11.1 Fluxograma — diagrama 4 de 4

```mermaid
flowchart TD
    CFG[Configuracoes - Ditado: interruptor Legenda ao vivo FR-DICT-57] -.-> D
    A[Tecla de ditado] --> B{Tem chave da Groq?}
    B -- nao --> B1[/Pilula: erro no_api_key/]
    B -- sim --> C{Microfone abriu?}
    C -- nao --> C1[/Pilula: erro de microfone/]
    C -- sim --> D{liveCaption ligado? FR-DICT-34, 36}
    D -- nao --> R[Grava como hoje]
    D -- sim --> E[Grava e repassa pedacos ao main FR-DICT-35]
    E --> E0{Pedaco valido e em ordem? FR-DICT-53}
    E0 -- nao --> X[Previas param na sessao, chunk_gap FR-DICT-51]
    E0 -- sim --> F{Tique de 3 s com ao menos 3 s de audio? FR-DICT-37}
    F -- nao --> S
    F -- sim --> G{Gravacao passou de 30 s? FR-DICT-39}
    G -- sim --> G1[Para as previas, legenda parada FR-DICT-39, 51] --> S
    G -- nao --> H{Previa em voo? FR-DICT-38}
    H -- sim --> S
    H -- nao --> I{Dentro dos tetos e sem resfriamento? FR-DICT-46, 49}
    I -- nao --> S
    I -- sim --> J[Manda o prefixo a Groq, 4 s, sem retry FR-DICT-40]
    J --> K{Resposta da previa}
    K -- texto valido e seq mais novo --> K1[/Pilula: legenda atualizada FR-DICT-41, 54, 55/] --> S
    K -- sem fala ou alucinacao --> K2[Legenda anterior fica FR-DICT-42] --> S
    K -- 429 --> K3[Previas param na sessao e resfriamento FR-DICT-45, 46] --> S
    K -- outro erro --> K4{Segunda falha seguida? FR-DICT-44}
    K4 -- nao --> S
    K4 -- sim --> X
    X --> S
    K -.-> L[Log live_caption_partial de todo resultado, sem texto FR-DICT-50, 52]
    T -.-> L
    U -.-> L
    S{Fim da gravacao?}
    S -- nao, continua falando --> E
    S -- Esc --> T[Aborta a previa FR-DICT-43] --> T1[/Pilula: Cancelado, sem legenda FR-DICT-56/]
    S -- soltou ou limite --> U[Aborta a previa, descarta respostas tardias FR-DICT-43]
    R --> V
    U --> V[/Pilula: Transcrevendo, ultima legenda fica FR-DICT-56/]
    V --> W[Transcricao final como hoje FR-DICT-47, 48]
    W --> W1{Final deu certo?}
    W1 -- erro --> W2[/Pilula: erro do final, sem legenda FR-DICT-47, 56/]
    W1 -- 429 --> W3[Resfriamento das previas FR-DICT-46] --> W2
    W1 -- sem fala --> W4[/Descartado em silencio, como hoje/]
    W1 -- texto --> W5[/Texto colado como hoje, pilula some/]
```

O interruptor (FR-DICT-57, nó `CFG`) só decide o losango `liveCaption ligado?`, a partir do ditado seguinte ao reinício
(§8). O log (`L`) recebe todo resultado de prévia, inclusive as abortadas. Todo FR aparece num ramo, e todo ramo tem FR
(o ramo `R` é a FR-DICT-36).

---

## 12. Alternativas consideradas

| Alternativa | Por que foi rejeitada |
| --- | --- |
| **Digitar o texto parcial ao vivo no app em foco** e corrigir conforme a prévia muda | Fura o C3 (nunca digitar lixo): a prévia reescreve palavras a cada 3 s, e corrigir exige apagar e redigitar no app em foco (Backspace sintético ou seleção) — quebra o desfazer do app, briga com autocompletar e com corretor, num terminal pode executar comando pela metade, e se o foco mudar no meio as correções caem em outra janela (RISK-006). Também fura a ADR-03 (uma colagem por ditado, clipboard restaurado): seriam dezenas de colagens e restaurações por ditado, com o histórico do clipboard (Win+V) cheio de rascunhos (RISK-008) |
| **Ingênua: a cada 2–2,5 s, prefixo acumulado, sem teto** | Passa de 20 req/min num ditado de 30 s e estoura o ASH num ditado de 5 min (§1.5 A); o `429` pode cair justamente no final |
| **Janela dos últimos N s em WebM** (pedaço 0 + últimos pedaços) | Corte entre pedaços sem garantia de fronteira de cluster; não verificado (§8.2). Só com spike, se a D3 pedir legenda depois de 30 s |
| **Janela em WAV a partir de PCM** (AudioWorklet no contexto do medidor) | Funciona em teoria e é o formato de menor latência na Groq, mas é um segundo caminho de captura de áudio (código novo, mais memória: 16 kHz × 16 bit = 32 KB/s). Fica como evolução se a D3 pedir |
| **Whisper local** (whisper.cpp ou similar) para as prévias | Dependência nativa nova (ADR), modelo de centenas de MB a baixar, CPU/GPU disputada durante a fala, binários por plataforma (ADR-10, ADR-11), qualidade em pt-BR a medir. Continua possível atrás de `Transcriber` (C5) — outra spec |
| **Provedor de streaming por WebSocket** (ex.: os de tempo real de outros fornecedores) | Provedor novo, chave nova, segunda empresa recebendo a voz (privacidade), ADR, qualidade em pt-BR a medir; e é exatamente o item da Fase 4 (C8). A Groq não tem endpoint de streaming (§1.4) |
| **Mostrar erro de prévia na pílula** | Interrompe a fala por algo que não muda o resultado; o erro do final já é mostrado (D11) |
| **Colar a última prévia no fim** em vez de fazer o final | Mudaria o texto inserido (a prévia é de um áudio mais curto) e fura "final exatamente como hoje" |

---

## 13. Riscos

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| RISK-053 — prefixo WebM truncado recusado pela Groq ou mal transcrito | sem legenda nenhuma | spike T1 antes do resto; plano B: janela em WAV a partir de PCM (§8.2, §12), só com novo aval do Victor |
| RISK-054 — orçamento local zera ao reiniciar o app, e outros apps na mesma organização da Groq consomem a mesma cota | prévias levam `429` | `429` desliga as prévias e liga o resfriamento (FR-DICT-45, 46); o final nunca espera prévia |
| RISK-055 — prévia consome a cota do final | final com `rate_limited` | teto de 10 prévias/min (metade das 20), metade do ASH/ASD; D7 (turbo separado do `large-v3`) |
| RISK-056 — legenda distrai ou "pula" (palavras reescritas a cada prévia) | ditado pior, não melhor | opção desligável (FR-DICT-57); legenda substituída inteira, sem animação de texto; D4 |
| RISK-057 — leitor de tela lendo cada prévia | ruído para quem usa Narrador | legenda fora da região `aria-live` (FR-DICT-55); V-LV-10 |
| RISK-058 — pílula maior cobrindo conteúdo do app embaixo | atrapalha a leitura enquanto dita | cresce só com legenda, para o centro da tela, até duas linhas; janela continua sem clique |
| RISK-059 — colisão com a `pontuacao-por-voz` no `settings:save` | testes do validador quebram na segunda a entrar | §10, compatibilidade; ordem na T6 |
| RISK-014 (latência de falas longas) | **fica igual** — o final não muda; a legenda reduz a sensação de espera, não o `total_ms` | NFR-10 garante que não piora |
| RISK-001 (Groq muda o plano gratuito) | **piora** um pouco: a feature depende de mais folga | opção desligável; tetos em constantes |
| RISK-011 (primeiras sílabas cortadas) | igual | — |

---

## 14. Critérios de aceite

| # | Critério | Verifica |
| --- | --- | --- |
| 1 | DADO a opção ligada QUANDO a sessão começa ENTÃO o `recorder:start` leva `liveCaption: true` e a pílula manda `recorder:chunk` com `seq` 0, 1, 2… | FR-DICT-34, 35 |
| 2 | DADO a opção desligada QUANDO dito 20 s ENTÃO nenhum `recorder:chunk` é enviado e há exatamente uma requisição à Groq | FR-DICT-36 |
| 3 | DADO a opção ligada QUANDO dito 10 s ENTÃO há prévias em ~3, 6 e 9 s e nunca duas em voo | FR-DICT-37, 38 |
| 4 | DADO um ditado de 60 s QUANDO passa de 30 s ENTÃO nenhuma prévia nova é pedida, a última legenda fica e o log tem `live_caption_off` `limit_30s` | FR-DICT-39, 51 |
| 5 | DADO uma prévia QUANDO é pedida ENTÃO o corpo leva o prefixo 0…n, `language`, `temperature=0`, `verbose_json`, e um `fetch` lento é abortado em 4 s sem segunda tentativa | FR-DICT-40 |
| 6 | DADO duas respostas fora de ordem QUANDO chegam ENTÃO só a de `seq` maior fica na legenda | FR-DICT-41 |
| 7 | DADO uma prévia que volta "Legendas pela comunidade Amara.org" com `no_speech_prob` alto QUANDO chega ENTÃO a legenda anterior continua | FR-DICT-42 |
| 8 | DADO uma prévia em voo QUANDO a tecla é solta (ou `Esc`) ENTÃO a prévia é abortada e uma resposta tardia não muda a pílula | FR-DICT-43 |
| 9 | DADO prévias com `network_error` QUANDO a segunda seguida falha ENTÃO as prévias param na sessão, a pílula não mostra erro e o final roda | FR-DICT-44, 47 |
| 10 | DADO uma prévia com `429` e `retry-after: 20` QUANDO volta ENTÃO as prévias param na sessão, nenhuma prévia sai por 20 s em sessão nenhuma, a pílula não mostra erro e o final é enviado | FR-DICT-45, 46, 47 |
| 11 | DADO um final com `429` QUANDO volta ENTÃO a pílula mostra `rate_limited` como hoje e as prévias ficam 60 s suspensas | FR-DICT-46, 47 |
| 12 | DADO o mesmo áudio QUANDO transcrito com a opção ligada e desligada ENTÃO o texto inserido e a hora da colagem (NFR-10) são os mesmos | FR-DICT-48 |
| 13 | DADO 10 prévias no último minuto (ou 3.600 s na última hora, ou 14.400 s em 24 h, contadas com mínimo de 10 s) QUANDO chega o tique ENTÃO a prévia é pulada (`budget`) | FR-DICT-49 |
| 14 | DADO um roteiro de 10 ditados QUANDO leio `main.log` ENTÃO há `live_caption_partial` com `seq`, `audio_ms`, `latency_ms`, `outcome` e nenhuma palavra ditada; o histórico tem só os textos finais | FR-DICT-50, 52 |
| 15 | DADO um `recorder:chunk` com `seq` pulado, de outra sessão, de outra janela ou com 300 KB QUANDO chega ENTÃO é recusado com `ipc_rejected`, e na sessão atual as prévias param (`chunk_gap`) | FR-DICT-53 |
| 16 | DADO uma legenda de 300 caracteres QUANDO mostrada ENTÃO cabe em duas linhas, começa com "…" e termina com as últimas palavras ditas; a pílula cresce para longe da borda | FR-DICT-54 |
| 17 | DADO cada fundo da pílula (Grafite, Vermelho, Laranja, Azul) QUANDO a legenda aparece ENTÃO o contraste é ≥ 4,5:1; com "reduzir movimento" nada anima; o Narrador não lê a legenda | FR-DICT-55 |
| 18 | DADO uma legenda na tela QUANDO a tecla é solta ENTÃO ela fica no "Transcrevendo…" e some com a pílula; QUANDO o final dá erro ou o `Esc` cancela ENTÃO ela some | FR-DICT-56 |
| 19 | DADO Configurações › Ditado QUANDO ligo a "Legenda ao vivo" ENTÃO o `config.json` muda sem botão, a faixa "Reiniciar agora" aparece e, depois de reiniciar, o ditado tem legenda (D15) | FR-DICT-57 |
| 20 | DADO um toque acidental sem fala QUANDO a tecla é solta ENTÃO nada é inserido e nenhuma prévia foi pedida | C3, FR-DICT-37 |

**Testes previstos**

| Arquivo | O que cobre |
| --- | --- |
| `frontend/src/test/live-caption.test.ts` (novo) — TEST-032 | controlador com relógio e `Transcriber` falsos: cadência, uma em voo, 30 s, tetos por minuto/hora/dia com mínimo de 10 s, resfriamento com e sem `retry-after`, falhas seguidas, `seq` velho, aborto, `captionTail` (critérios 3–11, 13, 16) |
| `frontend/src/test/session-live-caption.test.ts` (novo) — TEST-033 | final idêntico com e sem a opção; legenda só em `listening`/`transcribing`; nada no histórico; aborto em `stop`/`cancel` (critérios 1, 2, 8, 12, 18, 20) |
| `frontend/src/test/groq.test.ts` (ampliado) — TEST-034 | `signal`, `timeoutMs`, `retry: false`, `model`, `retryAfterMs` do `429` (critérios 5, 10) |
| `live-caption.test.ts` (`asRecorderChunk`) e `main-window-ipc.test.ts` (ampliado) — TEST-035 | `recorder:chunk` e `settings:save` com `liveCaption` (critérios 15, 19) |
| `frontend/src/test/config.test.ts` (ampliado) — TEST-036 | `liveCaption` com default (D4) e valor inválido → `config_invalid_field` |
| `session-pill.test.ts` e `pill-placement.test.ts` (ampliados) — TEST-037; o contraste de `--ts-text` e `--ts-text-muted` nos quatro fundos já é afirmado pelo `tokens.test.ts` (FR-UI-66) | contraste da cor da legenda nos quatro fundos (critério 17) |
| Roteiro manual V-LV-1…12 (abaixo) | o que só se vê na pílula, na Groq real e no app em foco |

**Roteiro manual** (app aberto por `npm run dev`; ao fim, `Stop-Process` nos `electron.exe` do `touch-speaker`):

| # | Passo | Esperado |
| --- | --- | --- |
| V-LV-1 | **Primeiro passo — a Groq aceita a prévia?** Ligar a opção e "Reiniciar agora"; no Bloco de Notas, segurar e ditar 15 s; depois ler `%APPDATA%\Touch Speaker\logs\main.log` | `live_caption_partial` com `outcome: "shown"` (ou `"empty"` em silêncio): a Groq aceita o prefixo truncado — a T1 fica confirmada. Se vier `live_caption_off` `reason: "refused"` (a Groq respondeu `400`), a legenda se desliga sozinha até reiniciar e o final sai como hoje: parar o roteiro e voltar à spec (plano B, RISK-053). Na tela: legenda em ~3–4 s, atualizando; o cursor continua piscando no Bloco de Notas; nada é digitado antes de soltar |
| V-LV-2 | Soltar | "Transcrevendo…" com a última legenda; texto final colado; pílula some |
| V-LV-3 | 30 ditados de 10–30 s; ler `live_caption_partial.latency_ms` | p50 ≤ 1,2 s, p95 ≤ 2,5 s (NFR-08); legenda ≤ 4,5 s atrás da fala (NFR-09) |
| V-LV-4 | 20 ditados com e 20 sem a opção | `total_ms` p50 com ≤ sem + 150 ms (NFR-10) |
| V-LV-5 | Mãos livres, 60 s | prévias param em 30 s, legenda parada, final completo |
| V-LV-6 | Forçar `429` (ditar seguido até o limite, ou chave de organização no limite) | nenhuma mensagem de prévia; final tentado; `live_caption_off` `rate_limited` com `cooldown_ms` |
| V-LV-7 | Tirar a rede no meio de um ditado | legenda para sem aviso; final mostra "Sem conexão — tente de novo" |
| V-LV-8 | `Esc` com prévia em voo | "Cancelado", sem legenda; nenhuma legenda reaparece |
| V-LV-9 | Ler `main.log` e o Histórico depois do roteiro | nenhuma palavra ditada no log; histórico só com textos finais; nada novo em `%APPDATA%\Touch Speaker` além do log |
| V-LV-10 | Narrador ligado e "reduzir movimento" | legenda não é lida; sem animação de altura |
| V-LV-11 | Os quatro fundos da pílula; `top-center`; duas telas | legível em todos; cresce para baixo no topo; tela certa |
| V-LV-12 | Mesmo roteiro curto (V-LV-1, 2, 8) num Mac (quando houver — PEND-011) | igual ao Windows |

---

## 15. Rollout

1. **Ordem:** T1 (spike do prefixo) → contrato em `docs/API.md`/`INTEGRATION.md` e `shared/ipc.ts` → `Transcriber`/
   `GroqTranscriber` → `LiveCaptionController` + testes → `SessionController` → validador no `index.ts` → preload e
   renderer da pílula → janela da pílula → `config.json` e Configurações › Ditado → roteiro.
2. **Configuração nova:** `liveCaption`, default da D4 em `defaultConfig`, validação em `normalizeConfig`, linha em
   `docs/DATABASE.md`. Nenhuma variável de ambiente.
3. **Dados:** formato persistido não muda (campo aditivo); sem spec de migração.
4. **Distribuição:** chega no próximo Release por tag `v*` (ADR-10) e a quem roda `npm run dev`.
5. **Rollback:** desligar a opção resolve em uso (FR-DICT-36). Reverter o commit basta; um `config.json` com
   `liveCaption` continua abrindo na versão anterior (campo ignorado).

---

## 16. Impacto na documentação (mesmo PR)

- [x] `docs/CHANGELOG.md` — a legenda e o **porquê** (ditado "no escuro"; H2), e a estratégia B com os números da §1.5
- [x] SDD — §2 e §29 (a legenda por HTTP fora do "streaming" da Fase 4), §4 (FR-LV → numeração definitiva, D12),
      §5 (NFR-LV), §10 (canais), §13 (SCREEN da pílula), §16 (estados), §20 (TEST-novo), §23 (eventos), §26 (RISK-novo),
      Apêndice B (pendência do roteiro V-LV; PEND-004 com a D5)
- [x] `docs/DECISIONS.md` — ADR-14 aceita (13/dez/2026, D10); a revisão proposta que ficava sob a ADR-04 virou um ponteiro para ela
- [x] `docs/ENVIRONMENT.md` — N/A, nenhuma variável
- [x] `docs/API.md` — `recorder:chunk`, `recorder:start.liveCaption`, `pill:state.caption`, `settings:*`, constantes da
      prévia, "Rate limit" (`retry-after` lido para o resfriamento) · `docs/DATABASE.md` — `liveCaption`
- [x] `docs/INTEGRATION.md` — "Uma requisição por ditado" → uma final + até 9 prévias; fluxo da prévia; números da §1.4
- [x] `docs/DESIGN.md` — legenda na pílula (área, cor, duas linhas, "…", movimento reduzido, crescimento)
- [x] `docs/ARCHITECTURE.md` — `LiveCaptionController` no fluxo
- [x] `docs/Security-Guide.md` §13 — mais áudio à mesma Groq
- [x] `README.md` — como ligar a legenda e a nota sobre a cota da Groq (ela vem desligada — D4 —, mas a opção aparece na tela)
- [x] `CLAUDE.md` — Estado atual, contagem de testes e a ADR-14 na lista de decisões fixas
- [x] `docs/templates/README.md` — índice de specs; `docs/milestones/M2-app-com-interface.md`

---

## 17. Decisões (todas fechadas em 13/dez/2026)

| # | Questão | Default proposto | Decide |
| --- | --- | --- | --- |
| D1 | Fase e milestone; aval para o C8 (parte da experiência da Fase 4 antes dela) | M2, como pedido do Victor; §29 diz que a legenda é prévia por HTTP, não o streaming da Fase 4 | Victor |
| D2 | **Conflito declarado:** a direção diz "~2–3 s"; o orçamento pede intervalo fixo de 3 s (2,5 s passa de 20 req/min — §1.5 A), com o teto de 10/min (D14) | 3 s, primeira prévia com 3 s de áudio | Victor |
| D3 | **Conflito declarado:** a direção não limita a duração; o orçamento pede parar as prévias em 30 s (o reenvio cumulativo cresce com o quadrado) | parar em 30 s nesta versão; legenda depois de 30 s só com janela (WAV ou WebM verificado) numa evolução | Victor |
| D4 | Default de `liveCaption` | `false` (opt-in: ~4× requisições e áudio) | Victor |
| D5 | Limites reais do plano da chave (PEND-004) | Victor confere em console.groq.com/settings/limits; até lá, os da §1.4 | Victor |
| D6 | "Desligar pelo resto da sessão" no `429`: só o ditado atual ou o app aberto? | o ditado atual **e** resfriamento de app inteiro pelo `retry-after` (ou 60 s) | Victor |
| D7 | Modelo da prévia | sempre `whisper-large-v3-turbo` | Victor |
| D8 | Legenda durante "Transcrevendo…" | fica até a pílula sumir | Victor |
| D9 | Linhas da legenda | duas | Victor |
| D10 | Forma da mudança na ADR-04: revisão dentro dela ou ADR-14 nova que a complementa (a regra do `DECISIONS.md` é "mudar uma decisão = ADR nova") | ADR-14 "Prévia da transcrição durante a fala", complementando a ADR-04 sem substituí-la (o final não muda) | Victor |
| D11 | Exceção ao C4 para falhas de prévia | aceitar: prévia falha em silêncio, final continua visível, log conta | Victor |
| D12 | IDs definitivos | os próximos `FR-DICT` livres no SDD (hoje o maior em uso é FR-DICT-33, da `pontuacao-por-voz`), NFR e TEST com os próximos números livres | Victor |
| D13 | Constantes escolhidas por esta spec (sem origem no PRD/SDD; precisam do aval): 10 prévias/min; 50% do ASH/ASD; timeout de 4 s; parar após 2 falhas seguidas; resfriamento de 60 s sem `retry-after`; pedaço ≤ 256 KB; legenda ≤ ~110 caracteres; limiares NFR-08 (p50 ≤ 1,2 s, p95 ≤ 2,5 s — **provisório até a T1 medir**), NFR-09 (≤ 4,5 s) e NFR-10 (+150 ms) | os valores acima | Victor |
| D14 | Com o teto de 10 prévias/min, em ditados seguidos só ~30 s de fala por minuto ganham legenda: o 4º ditado de 10 s no mesmo minuto tem uma prévia ou nenhuma. Pular a prévia ou esticar o intervalo quando o teto se aproxima? | pular (mais simples, previsível no log); esticar fica como evolução | Victor |
| D15 | `liveCaption` segue a regra dos outros campos de Ditado ("vale depois de reiniciar", FR-DICT-13, FR-UI-31, `frontend/src/main/settings.ts:1-4`) ou vale no próximo ditado sem reiniciar? | seguir a regra de hoje (faixa "Reiniciar agora"); valer sem reiniciar exigiria ler o campo a cada sessão, fora do padrão da tela | Victor |

**Fechadas em 13/dez/2026:** o Victor aprovou **todas** as sugestões — cada linha vale com o default proposto. D1: M2, com o §29 do SDD dizendo que a legenda é prévia por HTTP e não o streaming da Fase 4 (exceções à ADR-04, ao C4 e ao C8 aprovadas). D5: o Victor não passou os números da organização; a PEND-004 segue aberta e o desenho fica na metade dos limites publicados. D10: ADR-14 aceita, complementar à ADR-04. D12: FR-DICT-34…57 (FR-DICT-14…33 já eram da `pontuacao-por-voz`), NFR-08…12, TEST-032…037, RISK-053…059, PEND-015. D13: constantes aprovadas em bloco (`LIVE_CAPTION`, `frontend/src/main/live-caption.ts:14`). Nenhum marcador `[PRECISA ESCLARECER]` aberto.

---

## 18. Anexo — tarefas

**M2 — Legenda ao vivo na pílula** (D1)

*Objetivo:* mostrar o texto parcial na pílula durante a fala, sem mudar o final nem estourar a cota da Groq.

*Requisitos:* FR-DICT-34 · 35 · 36 · 37 · 38 · 39 · 40 · 41 · 42 · 43 · 44 · 45 · 46 · 47 · 48 · 49 · 50 · 51 · 52 · 53 ·
54 · 55 · 56 · 57 · NFR-08…12

*Resultados:* opção "Legenda ao vivo" em Configurações › Ditado; legenda na pílula; prévias limitadas e silenciosas;
final idêntico ao de hoje; roteiro V-LV anotado.

Subtarefas:

1. [~] T1 — Spike: prefixo 0…n do WebM real aceito pela Groq em 3, 6, 9, 12 e 30 s; latência medida; plano B
   PCM → WAV se falhar, com novo aval (§8.2, RISK-053). Resultado anotado aqui antes da T2; a latência medida
   confirma ou corrige o NFR-08 (D13). **13/dez/2026:** parte local feita (§8.2, "Resultado da T1"); a parte com a
   Groq real ficou para o V-LV-1 (o agente não usa a chave do Victor), com o `400` desligando as prévias sozinho.
2. [x] T2 — Contrato: `docs/API.md`, `docs/INTEGRATION.md`, `shared/ipc.ts`; `TranscribeOptions` (`signal`, `timeoutMs`,
   `retry`, `model`) e `retryAfterMs` no `GroqTranscriber` (FR-DICT-40, 46). Feita em 13/dez/2026
   (`frontend/src/main/transcribe/transcriber.ts`, `groq.ts:29`, `:80`, `:100-106`; o erro ganhou também `status`).
3. [x] T3 — `LiveCaptionController` puro + `captionTail` + `live-caption.test.ts` (FR-DICT-37…46, 49…51). Feita em
   13/dez/2026 (`frontend/src/main/live-caption.ts`; TEST-032).
4. [x] T4 — `SessionController`, validador `recorder:chunk` no `index.ts`, preload e renderer da pílula (repasse em ordem,
   área da legenda fora do `aria-live`, crescimento, movimento reduzido, contraste), altura da janela (FR-DICT-34…36,
   41, 43, 47, 48, 52…56). Feita em 13/dez/2026 (`session.ts:206`, `:403`; `index.ts:349`; `preload/pill.ts`;
   `renderer/pill.ts:283-295`, `pill.html`, `pill.css`; `pill-placement.ts:19`, `pill-window.ts:31`; TEST-033, TEST-037).
   Conferência na tela pendente (V-LV-1…12).
5. [x] T5 — `config.json` `liveCaption`, `settings:*`, linha em Configurações › Ditado, `strings.ts`, conciliação com a
   `pontuacao-por-voz` no `settings:save` (FR-DICT-57, RISK-059). Feita em 13/dez/2026: `settings:save` com nove
   chaves (`shared/ipc.ts:190-203`, `main-window-ipc.ts:58-62`); TEST-035, TEST-036.
6. [x] T6 — Documentação afetada (§16). Feita em 13/dez/2026.
7. [~] T7 — Testes + self-review; roteiro V-LV-1…12 anotado. Testes e revisão feitos em 13/dez/2026 (`npm run
   typecheck` limpo; `npm test` 691/691); o roteiro V-LV-1…12 é do Victor (PEND-015).

**Desvios da implementação em relação ao texto aprovado** (13/dez/2026, para o Victor conferir):

- `400` numa prévia desliga as prévias **até o app reiniciar**, já na primeira vez (não espera a segunda falha):
  é o caso "a Groq não aceita o prefixo truncado" da T1, que se repetiria em todo ditado (FR-DICT-44, `refused`).
- `PillState.captionFrozen` (não estava no §10) leva o "parada e atenuada" da FR-DICT-39 à pílula; `anchor` só vai
  com a opção ligada (com ela desligada, a pílula e a janela ficam exatamente como antes).
- A janela da pílula com a opção ligada tem 160 px de altura (`PILL_HEIGHT_CAPTION`) e a pílula fica a 40 px da borda
  de fora; com a opção desligada, 120 px e centrada, como antes.
- O teto de 25 MB por sessão (FR-DICT-53) fica no código, mas na prática não é alcançado: a partir de 30 s de áudio
  as prévias param e os pedaços deixam de ser guardados (memória ≤ ~120 KB por ditado a 32 kbps).
- A pílula só começa a repassar pedaços se o main disser `liveCaption: true` no `recorder:start` (o main diz `false`
  depois de um `refused`), e deixa de repassar no `stop`/`cancel`: o último pedaço que o gravador solta ao parar
  nunca chega ao main.
