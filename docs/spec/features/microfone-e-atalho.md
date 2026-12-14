# Microfone e atalho no Início — spec

> Criado: 14/dez/2026 · Autor: agente de IA (pesquisa e redação), para revisão do Victor · Status: proposta | **aprovada** (aval do Victor em 14/dez/2026, com as recomendações marcadas) | implementada
> Implementação: T1–T7 no código em 14/dez/2026; falta o roteiro V-MIC (T8, PEND-019) para passar a `implementada`
> Origem: pedido do Victor de 14/dez/2026, transmitido pela orquestração (paráfrase, não a frase original): no card
> "Pronto para ditar" do Início, os botões "Testar microfone" e "Trocar atalho"; um card de status "Microfone" no
> Início; a versão do app no rodapé da barra lateral. Inspiração declarada: um app parecido (Arara, licença MIT) —
> **só a ideia**; nada de código, texto, ícone ou cor dele entra aqui.
> Fase: M2 — pedido dentro da milestone aberta (D16) · Requisitos: FR-UI-69…98 (área `UI`, registrados no SDD 1.11 e
> aceitos com a spec em 14/dez/2026 — §"IDs registrados no SDD") · NFR-14…20
> Contrato: SDD (`docs/spec/spec-driven-development.md`) · Decisões relacionadas: ADR-01, **ADR-02** (exceção pedida,
> §0), ADR-07, ADR-11; BR-007 e BR-015 revistas; decisão Q3 e FR-UI-27 da spec
> [`janela-principal`](janela-principal.md) revogadas (D2 aceita)
> Milestone: M2 — [`M2-app-com-interface`](../../milestones/M2-app-com-interface.md) (D16)

Hoje a pessoa só descobre que o microfone está mudo, errado ou bloqueado **depois** de ditar: a pílula mostra
"Microfone indisponível ou em uso" ou o Whisper devolve nada. E trocar a tecla de ditado é escolher um nome numa lista
de Configurações e reiniciar o app. Esta feature põe três coisas no Início: um botão **"Testar microfone"**, que abre o
microfone por 5 s e mostra um medidor ao vivo — sem gravar nada e sem enviar nada a lugar nenhum —; um card
**"Microfone"** que diz se ele está pronto, sem permissão ou ausente, e deixa escolher qual microfone usar; e um botão
**"Trocar atalho"**, em que a pessoa aperta a tecla nova e ela passa a valer na hora. No rodapé da barra lateral
aparece a **versão** do app, para saber qual build está aberto.

---

## 0. Constituição (gate — preencher ANTES de desenhar, reconferir DEPOIS)

| Decisão fixa | Esta feature respeita? | Nota |
| --- | --- | --- |
| ADR-01 — Electron + TypeScript estrito (CommonJS, `tsc`, sem bundler) | sim | Lógica pura nova sem `electron` (captura de tecla, árbitro do teste, estado do microfone); nenhuma dependência |
| ADR-02 — hook global com `uiohook-napi`; só a tecla configurada e o `Esc` são identificados | **não, em parte** | No **modo de troca de tecla** — aberto pela pessoa, com tempo máximo de 10 s — o hook também reconhece as teclas da lista branca de hoje (`hotkeysFor`, `frontend/src/main/keys.ts:33-38`); qualquer outra tecla continua sem identificação (vira "não aceita"). Ver a tabela de violação abaixo |
| ADR-03 — inserção por clipboard + atalho de colar, clipboard restaurado | sim | Não toca a inserção |
| ADR-04 — Groq Whisper, áudio inteiro ao soltar | sim | O teste de microfone **nunca** chama a Groq |
| ADR-05 — sem limpeza por IA; `Refiner` identidade | sim | Não toca |
| ADR-06 — sem backend; app sem chave | sim | Não toca |
| ADR-07 — sala limpa (Typeless) | sim | A inspiração é outro app (Arara, MIT), usada só como ideia de produto; nenhum código, texto, ícone ou cor dele. A ADR-07 fala do Typeless; a mesma disciplina vale aqui por escolha desta spec |
| C1 Privacidade por padrão | sim | O áudio do teste fica só na memória do renderer da pílula e só o **nível** (um número de 0 a 1) sai dele; nome e id do microfone nunca vão para o log; da tecla, o log só guarda o nome da tecla configurada (já registrado hoje no `app_ready`, `frontend/src/main/index.ts:593`) |
| C2 Nunca roubar o foco | sim | O teste roda na pílula **escondida** (`focusable: false`, `frontend/src/main/pill-window.ts:47`); nada aparece no app em foco |
| C3 Nunca digitar lixo | sim | Durante a troca de tecla o ditado não começa; durante o teste, a tecla de ditado encerra o teste antes de gravar (FR-UI-74) |
| C4 Falha visível | sim | Teste sem sinal, sem permissão, sem microfone, gravação do `config.json` falhando: mensagem no card, nunca silêncio |
| C5 Provedores trocáveis | sim | Não há provedor novo |
| C6 Sem segredo em app distribuído | sim | Não toca a chave |
| C7 Sala limpa | sim | Ver ADR-07 |
| C8 Escopo da fase | sim | A escolha de microfone é do FR-SET-01 do PRD (Fase 2), já adiantada em parte pela M2; não puxa nada de fase seguinte |
| Windows 10/11 e macOS 13+ Apple Silicon (ADR-11) | sim | Permissão de Microfone do macOS pelo `PermissionsPort` que já existe (`frontend/src/main/permissions.ts:30-38`); a tecla `RightMeta` só no macOS, como hoje |
| Produto em pt-BR; textos em `frontend/src/main/strings.ts` | sim | Textos propostos no §7 |
| `SessionController` é o único dono do estado da sessão | sim | O teste e a troca de tecla só **leem** a fase da sessão e se recusam fora de `idle`; a sessão não ganha estado novo |
| Código em `frontend/` é a fonte de fato | sim | Âncoras no §1 |
| Nenhum segredo em doc, código ou diff | sim | — |
| Sem dependência, provedor ou serviço novo sem ADR | sim | Nenhum: `getUserMedia`, `AudioContext`, `enumerateDevices`, `app.getVersion` e o `uiohook-napi` já em uso |

**Violação exige justificativa:**

| O que fura | Por que é necessário | Alternativa rejeitada e por quê | Aval |
| --- | --- | --- | --- |
| ADR-02, BR-007 e o guardrail do `CLAUDE.md` "nunca identificar teclas além da configurada e do `Esc`" — **só no modo de troca** | "Aperte a tecla nova" exige saber **qual** tecla foi apertada. O desenho limita o furo: o modo só existe depois de um clique da pessoa em "Trocar atalho", termina em 10 s, no `Esc`, ao perder o foco da janela ou ao aceitar uma tecla; e mesmo nele só se reconhecem as ~17 teclas que **já** podem ser tecla de ditado — qualquer outra vira "não aceita", sem código nem nome. O código de tecla continua sem sair de `keyboard.ts`/`keys.ts` | (a) Ler a tecla pelo `keydown` da própria janela principal: não enxerga `F13`–`F24` remapeadas nem distingue Ctrl direito de esquerdo de forma confiável no Windows, e duplica o mapa de teclas num segundo lugar. (b) Aceitar qualquer tecla: identificaria letras, números e o que a pessoa digita, e tecla que digita (Espaço, letras) viraria tecla de ditado — fura C1 e C3. (c) Não ter captura, só a lista de hoje: é o que existe, e é o que o pedido quer melhorar | Victor (D6) |
| BR-015 — "microfone aberto só entre `recorder:start` e `stop`/`cancel`" | O teste abre o microfone fora de uma sessão de ditado | Abrir o microfone na janela principal (D1, opção B): fura a outra metade da BR-015 ("permissão de mídia só para a pílula"). O desenho escolhido mantém a permissão só na pílula e só acrescenta a janela de tempo do teste (até 5 s) | Victor (D1) |

> Sem `[PRECISA ESCLARECER]` aberto. As decisões D1–D16 do §17 trazem a recomendação marcada e esperam o aval do
> Victor; a spec só vai ao gate depois delas.

### 0.1 Diagramas obrigatórios

| # | Diagrama | Seção |
| --- | --- | --- |
| 1 | Wireframe do Início (cards Estado e Microfone, teste, troca de tecla) e do rodapé da barra lateral | [§7.1](#71-wireframe--diagrama-1-de-4) |
| 2 | UML de sequência — teste de microfone; troca de tecla; ditado com o microfone escolhido ausente | [§8.1](#81-uml-de-sequência--diagrama-2-de-4) |
| 3 | ER — `config.json` (`hotkey`, `microphoneDeviceId`) e o que vai à tela | [§9.1](#91-er--diagrama-3-de-4) |
| 4 | Fluxograma da pessoa — testar, escolher microfone, trocar tecla | [§11.1](#111-fluxograma--diagrama-4-de-4) |

---

## 1. O problema, na tela

### 1.1 O microfone só é testado ditando

O único jeito de saber se o microfone funciona é ditar. A pílula abre o microfone só dentro de uma sessão
(`frontend/src/renderer/pill.ts:257-268`, `getUserMedia` dentro de `recorder:start`) e o erro vira `mic_denied` ou
`mic_unavailable` (`frontend/src/renderer/pill.ts:106-107`). Microfone **mudo** não dá erro nenhum: a gravação sai em
silêncio e o ditado termina em "Nada ouvido" ou em nada. O Início mostra só uma linha "Microfone: padrão do Windows" ou
"definido no config.json" (`frontend/src/main/index.ts:285`, `frontend/src/main/strings.ts:30-31`,
`frontend/src/renderer/main-window/main-window.ts:270`), que não diz se ele funciona.

### 1.2 Escolher o microfone é editar um id à mão

O campo `microphoneDeviceId` já existe e já é usado: o `config.json` o aceita (`frontend/src/main/config.ts:19`, `:63`,
`:115-119`), a sessão o manda à pílula a cada ditado (`frontend/src/main/session.ts:150`) e a pílula o pede ao
`getUserMedia` com `exact` (`frontend/src/renderer/pill.ts:259`). Mas o id é uma cadeia opaca do Chromium que ninguém
sabe de onde tirar; a tela não grava esse campo de propósito (decisão Q3 e FR-UI-27 da spec `janela-principal`).
Id que sumiu (microfone USB desplugado) faz **todo** ditado falhar com `mic_unavailable`
(`OverconstrainedError`, `frontend/src/renderer/pill.ts:107`).

### 1.3 Trocar a tecla é lista + reinício

A tecla se troca na lista de Configurações › Ditado (`frontend/src/renderer/main-window/index.html:318-319`), gravada
pelo `settings:save` com as outras oito preferências (`frontend/src/main/settings.ts:93-108`) e que só vale depois de
reiniciar (faixa "As mudanças valem depois de reiniciar", `frontend/src/renderer/main-window/main-window.ts:423`;
FR-DICT-13, FR-UI-31). O hook recebe o código da tecla uma vez, ao iniciar
(`frontend/src/main/index.ts:368`, `startKeyboardHook(HOTKEY_CODES[config.hotkey], …)`), e compara com ele para sempre
(`frontend/src/main/keyboard.ts:14-15`). A pessoa não vê a tecla funcionando antes de reiniciar.

### 1.4 Qual versão está aberta?

A versão só aparece no log (`app_ready`, `frontend/src/main/index.ts:587`). O `CLAUDE.md` registra a confusão real de
ter o app instalado aberto enquanto se testa o `npm run dev` ("`"packaged":true` no `app_ready` denuncia isso"): a tela
não ajuda a perceber.

> Pendências e riscos já registrados que esta spec toca: a escolha de microfone fora do escopo da M2 (SDD §2.3, linha
> "Escolha de microfone em Configurações", decisão Q3); RISK-011 (primeiras sílabas cortadas) não muda.

---

## 2. Objetivo e não-objetivos

**Objetivo:** pelo Início, a pessoa confirma em até 5 s que o microfone em uso capta som, escolhe outro microfone sem
editar arquivo e troca a tecla de ditado apertando-a, valendo no próximo ditado sem reiniciar; e vê a versão do app.

**Não-objetivos:**

- Gravar e reproduzir o teste ("ouvir a própria voz") — exigiria guardar áudio, mesmo que em memória, e um player; o
  medidor responde à pergunta "está captando?" sem isso (C1).
- Transcrever o teste na Groq — gasta cota e mistura teste de microfone com teste de chave (D5 da `janela-principal`
  já recusou testar a chave).
- Ajustar volume ou ganho do microfone — é do sistema operacional; o `autoGainControl` já está ligado
  (`frontend/src/renderer/pill.ts:263`).
- Combinações de teclas (Ctrl+Shift+Espaço) ou tecla qualquer — fora da lista branca de hoje (D6).
- Tecla de ditado diferente por app ou segunda tecla — não pedido.
- Tela de permissões do macOS da primeira execução — é da spec `distribuicao-windows-macos` (T5, D14); aqui só o
  card e o pedido na hora do teste.
- Aplicar sem reiniciar as **outras** preferências do `settings:save` — continuam como estão (FR-UI-31).

### 2.1 Produto — a quem serve e como se mede

| | |
| --- | --- |
| **Para quem** | dev multitarefa (Victor — persona do PRD) e quem recebe o instalador pelo link dele (D19 da `distribuicao-windows-macos`), que não edita `config.json` |
| **Dor** | "Ditei e não saiu nada — foi o microfone, a chave ou a tecla?" · "Queria usar o fone USB, não o microfone do notebook." · "Ctrl direito não existe no meu teclado / atrapalha meu atalho." |
| **Elo do fluxo que fortalece** | **tecla** (troca na hora) e **gravação** (microfone certo e testado antes de ditar) |
| **Hipótese** | Acreditamos que testar e escolher o microfone no Início, e trocar a tecla apertando-a, faz a pessoa resolver sozinha o "não saiu nada" antes de ditar; saberemos quando `recorder:error` com `mic_unavailable`/`mic_denied` e ditados "Nada ouvido" caírem nas primeiras sessões de quem instala. Não mexe em H1–H4 do `PROJECT_CONTEXT.md` diretamente; apoia a de uso diário |
| **Como se mede** | Log, só metadados: `mic_test` (`outcome`: `heard`/`silent`/`stopped`/`interrupted`/`mic_denied`/`mic_unavailable`, `custom`: bool), `microphone_set` (`custom`: bool), `microphone_fallback`, `hotkey_capture` (`outcome`), `hotkey_changed` (`hotkey`, `via`). A comparação "antes × depois" dos erros de microfone é manual, lendo o `main.log` — sem telemetria |
| **Custo de não fazer** | Microfone USB desplugado derruba todo ditado até alguém editar o `config.json`; quem não acha a tecla certa desiste no primeiro dia |
| **Alcance × esforço** | Toca todo ditado indiretamente (microfone e tecla) e toda primeira configuração; ~2–3 dias de trabalho (canais novos na pílula e na janela, modo de captura no hook) |

> A feature muda o gesto de **configurar** a tecla, não o de ditar: o `README.md` (seção da tecla) e os textos de
> `strings.ts` precisam ser reconferidos no mesmo trabalho (§16).

---

## 3. Rastreabilidade

| Origem | Referência |
| --- | --- |
| PRD | `docs/PRD.md` → **FR-SET-01** (tela de configurações: tecla, **microfone**, idioma) — esta spec cobre o microfone que faltava |
| SDD | BR-007 (hook) e BR-015 (permissão de mídia) — revistas · BR-012 (campo inválido → default) · FR-DICT-13 (vale ao reiniciar — a tecla vira exceção) · §2.3 linha "Escolha de microfone em Configurações" (sai da lista de fora) · FR-UI-11, 12, 14, 26…31 (Início e Configurações) · FR-MAC-04 (pedido de Microfone no macOS) · FR-PKG-12 (versão no log) |
| Código atual | `frontend/src/main/keyboard.ts:11-34` · `frontend/src/main/keys.ts:1-45` · `frontend/src/main/hotkey.ts:35-126` · `frontend/src/main/config.ts:19`, `:107`, `:115-119` · `frontend/src/main/settings.ts:17-108` · `frontend/src/main/session.ts:121-150` · `frontend/src/main/permissions.ts:1-87` · `frontend/src/main/index.ts:191-196`, `:270-287`, `:356-383`, `:424-434`, `:545`, `:587` · `frontend/src/renderer/pill.ts:106-107`, `:175-201`, `:257-268` · `frontend/src/renderer/main-window/index.html:74-82`, `:103-111`, `:318-319` · `frontend/src/shared/ipc.ts:144-229` |
| Specs irmãs | [`janela-principal`](janela-principal.md) (Q3, FR-UI-14, FR-UI-27, D4) · [`distribuicao-windows-macos`](distribuicao-windows-macos.md) (FR-MAC-04, FR-MAC-10/11, D5) · [`ditado-por-voz`](ditado-por-voz.md) (§4.1 gestos, erros de microfone) |
| Estudo de referência | Não usado |
| Inspiração externa | Arara (MIT) — só a ideia dos botões e do card, por relato do Victor; nada consultado ou copiado |

A escolha de microfone e a troca de tecla na hora **não** constam como FATO no SDD: o mesmo trabalho que implementar
esta spec registra os IDs (seção final) e uma linha no `CHANGELOG`.

---

## 4. Atores e permissões

| Ator | O que pode | Como o código confere |
| --- | --- | --- |
| usuário | aciona "Testar microfone", "Trocar atalho", escolhe o microfone, aperta a tecla nova | botões desabilitados fora de `idle`; o main confere de novo (não confia na tela) |
| processo main | arbitra teste e captura contra a fase da sessão; grava `hotkey` e `microphoneDeviceId` pela fila única (`ConfigWriter`); troca o código da tecla no hook; repassa à janela só números e nomes de tecla da lista branca | `fromPill` e `MainWindow.isSender` como hoje; validadores novos em `main-window-ipc.ts` e no lado da pílula |
| renderer (pílula) | **continua o único** com microfone: no ditado (como hoje) e no teste (novo, até 5 s); lista os microfones (`enumerateDevices`) | `setPermissionRequestHandler` inalterado — só a pílula, só áudio (`frontend/src/main/index.ts:191-196`) |
| renderer (janela principal) | mostra medidor, estado e lista; **nunca** recebe permissão de mídia nem áudio | inalterado (BR-015, FR-UI-07) |
| hook (`keyboard.ts`) | fora da troca: `hotkey`/`escape`/`other` como hoje; no modo de troca: nome da lista branca, `escape` ou `not_allowed` | função pura em `keys.ts`; o código numérico não sai do arquivo |
| sistema (macOS) | concede ou nega o Microfone (TCC) | `PermissionsPort.microphone()` / `requestMicrophone()` (`frontend/src/main/permissions.ts:34-36`) |

---

## 5. Requisitos funcionais

IDs definitivos FR-UI-69…98, registrados no SDD 1.11 como proposta (§"IDs registrados no SDD").

**Card Estado ("Pronto para ditar") e botões**

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-UI-69 | QUANDO o Início é mostrado com tudo pronto O SISTEMA DEVE mostrar no card Estado o valor "Pronto para ditar" e, abaixo, os botões "Testar microfone" e "Trocar atalho" | pedido do Victor; D15 | P1 |
| FR-UI-70 | ENQUANTO a sessão não está parada (gravando, transcrevendo ou inserindo) O SISTEMA DEVE mostrar os dois botões desabilitados | §13 (conflito com ditado); `AppStatus.recording` | P1 |

**Testar microfone**

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-UI-71 | QUANDO a pessoa escolhe "Testar microfone" E a sessão está parada O SISTEMA DEVE abrir, no renderer da pílula e sem mostrar a pílula nem tocar som, o microfone em uso (o escolhido, ou o padrão do sistema) por 5 s | pedido; D1, D4 | P1 |
| FR-UI-72 | ENQUANTO o teste roda O SISTEMA DEVE mostrar no card Microfone um medidor do nível do som atualizado ao menos 10 vezes por segundo, o tempo restante e o botão "Parar" | pedido | P1 |
| FR-UI-73 | QUANDO o teste termina (5 s ou "Parar") O SISTEMA DEVE parar todas as trilhas e fechar o `AudioContext` do teste e mostrar "Ouvimos você — o microfone está captando" se houve sinal (D5) ou "Não ouvimos nada. Confira se o microfone está ligado e sem mudo" se não houve | pedido; C4 | P1 |
| FR-UI-74 | QUANDO a tecla de ditado é apertada durante o teste O SISTEMA DEVE encerrar o teste antes de abrir o microfone do ditado e mostrar "Teste interrompido pelo ditado" | C3; D12 | P1 |
| FR-UI-75 | O SISTEMA DEVE manter o áudio do teste só na memória do renderer da pílula: nunca em disco, nunca no main, nunca na Groq, no histórico ou no log; do teste, só o nível (número de 0 a 1) e o desfecho saem da pílula | C1; guardrails "nunca gravar áudio em disco" e "nunca logar áudio" | P1 |
| FR-UI-76 | SE o microfone não abre no teste ENTÃO O SISTEMA DEVE mostrar no card a mensagem de `mic_denied` ("Sem permissão para usar o microfone") ou de `mic_unavailable` ("Microfone indisponível ou em uso"), com a ação do FR-UI-83 quando for permissão | C4; `docs/API.md` (códigos) | P1 |
| FR-UI-77 | QUANDO, no macOS, o Microfone está `not-determined` e a pessoa inicia o teste O SISTEMA DEVE pedir a permissão pelo diálogo do sistema (`requestMicrophone`) antes de abrir o microfone, e seguir com o teste só se ela for concedida | FR-MAC-04; ADR-11 | P1 |
| FR-UI-78 | QUANDO a janela fecha, é escondida ou sai do Início durante o teste O SISTEMA DEVE encerrar o teste | NFR-15 (microfone fechado) | P1 |
| FR-UI-79 | SE "Testar microfone" chega ao main com a sessão fora de `idle` ou com outro teste rodando ENTÃO O SISTEMA DEVE recusar com `busy`, sem abrir o microfone | defesa em profundidade (FR-UI-33) | P1 |

**Escolher o microfone**

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-UI-80 | QUANDO o card Microfone é mostrado O SISTEMA DEVE oferecer uma lista com "Padrão do sistema" e os microfones de entrada que a pílula enxerga, pelo nome, marcando o que está em uso | FR-SET-01; D2 | P1 |
| FR-UI-81 | QUANDO a pessoa escolhe outro item da lista O SISTEMA DEVE gravar só `microphoneDeviceId` no `config.json` pela fila única (`null` para "Padrão do sistema") e usá-lo no próximo ditado e no próximo teste, sem reiniciar | FR-SET-01; D2 | P1 |
| FR-UI-82 | SE, ao começar um ditado ou teste, o microfone escolhido não existe mais ENTÃO O SISTEMA DEVE gravar com o padrão do sistema, registrar `microphone_fallback` e o card Microfone mostrar "Microfone escolhido não encontrado — usando o padrão" | §1.2; C4; D3 | P1 |

**Card de status "Microfone"**

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-UI-83 | QUANDO o Início é mostrado, e de novo quando a lista de dispositivos do sistema muda, O SISTEMA DEVE mostrar no card Microfone um destes estados, nesta precedência: "Sem permissão" (sistema nega) › "Nenhum microfone" (nenhuma entrada de áudio) › "Microfone escolhido não encontrado" › "Pronto" | pedido; D13 | P1 |
| FR-UI-84 | ENQUANTO o estado é "Sem permissão" O SISTEMA DEVE mostrar o botão "Abrir configurações de privacidade", que abre o painel fixo do sistema (`SETTINGS_URLS.microphone`) e nunca uma URL vinda da tela | `frontend/src/main/permissions.ts:12-20`; Security Guide §9 | P1 |
| FR-UI-85 | QUANDO o teste termina com `mic_denied` O SISTEMA DEVE passar o card a "Sem permissão", mesmo que o sistema tenha dito "concedido" (RISK-081) | RISK-081 | P2 |
| FR-UI-86 | QUANDO `microphoneDeviceId` muda O SISTEMA DEVE atualizar a linha do microfone no menu da bandeja ("padrão do Windows"/"padrão do sistema" ou "escolhido no app") | consequência da D2; `frontend/src/main/tray.ts:114` | P2 |

**Trocar atalho**

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-UI-87 | QUANDO a pessoa escolhe "Trocar atalho" E a sessão está parada E o hook está rodando O SISTEMA DEVE entrar no modo de troca: o card mostra "Aperte a tecla nova (Esc cancela)" e as teclas deixam de chegar ao ditado | pedido; D6 | P1 |
| FR-UI-88 | ENQUANTO o modo de troca está ativo O SISTEMA DEVE reduzir cada tecla, dentro do hook, a um destes três: o nome de uma tecla da lista branca da plataforma (`hotkeysFor`), `Esc` ou "não aceita" — sem identificar qualquer outra tecla | BR-007 revista; D6 | P1 |
| FR-UI-89 | QUANDO uma tecla "não aceita" é apertada no modo de troca O SISTEMA DEVE mostrar "Essa tecla não pode ser a tecla de ditado. Use uma destas: …" (nomes da lista branca da plataforma) e continuar esperando | D6 | P1 |
| FR-UI-90 | QUANDO uma tecla da lista branca é apertada no modo de troca O SISTEMA DEVE sair do modo e mostrar o nome dela com "Usar esta tecla" e "Cancelar"; SE for a tecla atual ENTÃO mostrar "Essa já é a tecla de ditado" e só "Fechar" | D8 | P1 |
| FR-UI-91 | QUANDO a tecla capturada é Caps Lock ou Alt direito O SISTEMA DEVE mostrar, junto do "Usar esta tecla", o aviso do que ela também faz (Caps Lock liga e desliga maiúsculas; Alt direito é o AltGr do teclado ABNT2 e digita `/`, `?`, `°`) | D7 | P1 |
| FR-UI-92 | QUANDO chega `Esc`, passam 10 s sem tecla aceita, a janela perde o foco ou fecha O SISTEMA DEVE sair do modo de troca sem mudar nada | D11; NFR-18 | P1 |
| FR-UI-93 | QUANDO a pessoa confirma "Usar esta tecla", ou escolhe outra tecla no seletor de Configurações › Ditado, O SISTEMA DEVE gravar só `hotkey` no `config.json` pela fila única e, gravado, passar a usar a tecla nova na hora, sem reiniciar: o hook reconhece a nova, a antiga vira outra tecla qualquer, e o Início ("Como ditar", a tecla em destaque) e o menu da bandeja mostram a nova | D9, D10 | P1 |
| FR-UI-94 | SE a sessão não está parada quando a troca chega ao main ENTÃO O SISTEMA DEVE recusar com `busy` e manter a tecla atual; SE a gravação do `config.json` falhar ENTÃO O SISTEMA DEVE mostrar a falha e manter a tecla atual (nunca aplicar sem gravar) | C4; FR-UI-29 | P1 |
| FR-UI-95 | SE o hook não está rodando (tecla indisponível, ou Acessibilidade negada no macOS) ENTÃO O SISTEMA DEVE mostrar "Trocar atalho" desabilitado com o motivo; o seletor de Configurações continua gravando, e a tecla vale quando o hook começar | `frontend/src/main/index.ts:356-383` | P2 |
| FR-UI-96 | QUANDO a tecla muda O SISTEMA DEVE registrar `hotkey_changed` com o nome da tecla nova e a origem (`capture`/`select`); e cada modo de troca, ao terminar, `hotkey_capture` só com o desfecho (`accepted`, `same`, `cancelled`, `timeout`, `blur`, `closed`) e quantas teclas "não aceitas" vieram — nunca quais | C1; BR-007 | P1 |
| FR-UI-97 | O SISTEMA DEVE tirar `hotkey` do `settings:save` (de nove para **oito** chaves exatas); a faixa "As mudanças valem depois de reiniciar" deixa de considerar a tecla | D10; FR-UI-26, FR-UI-31 | P1 |

**Versão no rodapé**

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-UI-98 | QUANDO a janela principal é mostrada O SISTEMA DEVE exibir no rodapé da barra lateral, abaixo de Configurações, "Versão X.Y.Z" (`app.getVersion()`), acrescido de " · desenvolvimento" quando o app não está empacotado; ENQUANTO a barra lateral está recolhida, o texto fica escondido | pedido; D14 | P2 |

**Casos de borda**

- **Tecla acidental / atalho (BR-003):** durante a troca a tecla não chega ao `HotkeyController`, então não há ditado
  nem atalho cancelado. Ao sair do modo, o `keyup` da tecla capturada chega como hoje; o controlador o ignora porque
  não viu o `keydown` (`frontend/src/main/hotkey.ts:102-106`). Ao aplicar a tecla nova, o controlador é zerado
  (`down = false`, nada na fila).
- **AltGr no Windows:** o sistema manda um Ctrl esquerdo falso antes do Alt direito; no modo de troca ele vira "não
  aceita" por um instante, e o Alt direito em seguida é capturado (RISK-080).
- **Foco muda durante a transcrição (RISK-006):** inalterado; teste e troca só começam com a sessão parada.
- **Microfone ocupado ou sem permissão:** FR-UI-76, FR-UI-83–85.
- **Sem rede, chave inválida, limite da Groq:** não se aplica — o teste não fala com a Groq.
- **Clipboard e app elevado:** não se aplica.
- **Duas telas:** a pílula fica escondida no teste; a troca acontece na janela principal.
- **Sem chave da Groq (BR-013):** teste e troca funcionam sem chave — são justamente o que a pessoa faz antes de
  configurar tudo.
- **Gravação no limite de 5 min / `Esc` chegando ao app em foco (RISK-013):** no modo de troca o `Esc` chega também à
  própria janela principal (o hook não engole tecla); a janela não tem ação própria no `Esc` que conflite — a
  confirmação em dois passos de "Remover chave" e a do Histórico estão em outra seção.
- **Teste e troca ao mesmo tempo:** permitidos; a troca não abre microfone e o teste não usa o hook.
- **`hotkey` editada à mão com o app aberto:** como hoje, só vale ao reiniciar — a troca na hora é só pela tela.

> **Revistos pela spec [`primeira-execucao`](primeira-execucao.md) §19 (aval do Victor em 14/dez/2026; no código no mesmo dia):** FR-UI-69 e FR-UI-78 — o "Testar microfone" e o card Microfone também aparecem no passo 4 do guia (o mesmo componente, movido para o passo enquanto ele está na tela); "sair do Início" passa a ser "sair do Início ou do passo 4 do guia". FR-UI-87…95 — "Trocar atalho" também aparece no passo 5, com as mesmas regras (sessão parada, hook rodando, `busy`). IDs — o registro no SDD 1.11 deu números definitivos às duas specs na mesma passada, sem colidir (FR-UI-99…128, TEST-054…058, RISK-086…092 e PEND-020 são da `primeira-execucao`).

---

## 6. Requisitos não-funcionais

| Categoria | Requisito (com limiar) | Como se verifica |
| --- | --- | --- |
| Latência do medidor (NFR-14) | nível na tela ≤ 100 ms depois do som; ≥ 10 atualizações/s e ≤ 25 mensagens/s de `mic-test:level` | V-MIC-1 (bater palma e olhar); teste do árbitro conferindo o intervalo de envio |
| Microfone fechado (NFR-15) | todas as trilhas paradas e `AudioContext` fechado ≤ 500 ms depois do fim do teste, em todo desfecho; o indicador de microfone do Windows/macOS apaga | V-MIC-1, V-MIC-7, V-MIC-14; teste do árbitro (todo desfecho manda `stop` à pílula) |
| Consumo em repouso (NFR-03) | continua ≤ 220 MB e ~0% de CPU parado na bandeja: nenhum `AudioContext`, `setInterval` ou listener de nível vivo fora do teste | Gerenciador de Tarefas depois de V-MIC-1 |
| Captura da tecla (NFR-16) | nome da tecla capturada na tela ≤ 200 ms depois do `keydown` | V-MIC-8 |
| Troca na hora (NFR-17) | a tecla nova dita no primeiro aperto ≤ 1 s depois de "Usar esta tecla", sem reiniciar; a antiga não dita mais | V-MIC-8; teste do hook com fake |
| Tempo máximo do modo de troca (NFR-18) | 10 s sem tecla aceita → sai sozinho | teste da captura com relógio injetado |
| Tempo do teste (NFR-19) | 5 s (D4), com "Parar" a qualquer momento | teste do árbitro com relógio injetado |
| Privacidade (C1, NFR-04) | áudio do teste só em memória da pílula; o main só recebe `level` (0–1, finito) e o desfecho; nome e id de microfone nunca vão para o log (só `custom: bool`); da tecla, só o nome da configurada | review + leitura do `main.log` depois do roteiro (V-MIC-13) |
| Segurança Electron (NFR-05) | permissão de mídia continua só da pílula e só áudio; janela principal sem mídia; todo canal novo valida remetente, forma, tipos e tamanho (id ≤ 512 caracteres, nome ≤ 256, ≤ 32 dispositivos) | review + testes dos validadores |
| Foco (C2) | o teste não mostra a pílula nem muda o foco | V-MIC-1: o cursor continua onde estava |
| Acessibilidade (janela) | botões com rótulo; medidor `aria-hidden` (não anuncia 20 vezes por segundo); resultado do teste e instruções da troca em região `aria-live="polite"`; contraste ≥ 4,5:1 pelos tokens; respeita `prefers-reduced-motion` (medidor sem animação de transição) | V-MIC-15 com o Narrador |
| Observabilidade (NFR-20) | eventos novos `mic_test`, `microphone_set`, `microphone_fallback`, `hotkey_capture`, `hotkey_changed`, só com campos primitivos do §2.1 e FR-UI-96 | review do `logger` e de um `main.log` real |
| Degradação | pílula que não responde ao teste em 2 s → desfecho `mic_unavailable` no card; falha de gravação do `config.json` → mensagem e valor antigo; nada derruba o app | testes do árbitro e da gravação |
| i18n | N/A — pt-BR, textos em `strings.ts` | — |
| Fuso horário | N/A — nada de data ou hora | — |

---

## 7. Telas e estados

**Onde monta:** janela principal — Início (`frontend/src/renderer/main-window/index.html:86-123`), card Estado
(`:103-111`, ganha os botões), card **Microfone** novo ao lado dele (a linha `home-mic` sai do card Estado), rodapé
da barra lateral (`:74-82`, nova linha de versão); Configurações › Ditado (o seletor de tecla, `:318-319`, passa a
gravar na hora; a linha só-leitura do microfone passa a "escolha e teste no Início"). Bandeja: a linha do microfone
(`frontend/src/main/tray.ts:114`). Lógica da tela em `frontend/src/renderer/main-window/main-window.ts`.
**Onde NÃO aparece:** a pílula não muda de aparência — o teste usa o renderer dela escondido; nada aparece no app em
foco.

| Lugar | Estado | O que aparece |
| --- | --- | --- |
| Card Estado | pronto | "Pronto para ditar" + [Testar microfone] [Trocar atalho] |
| Card Estado | ditando / transcrevendo | o estado de hoje ("Ouvindo…") e os dois botões desabilitados |
| Card Estado | tecla indisponível | o erro de hoje; [Trocar atalho] desabilitado com "A tecla de ditado não está funcionando" |
| Card Estado | modo de troca | "Aperte a tecla nova (Esc cancela)" + contagem de 10 s + [Cancelar] |
| Card Estado | tecla não aceita | "Essa tecla não pode ser a tecla de ditado. Use uma destas: Ctrl direito, Alt direito, Shift direito, Caps Lock, F13–F24" (no macOS, Command direito na lista) — continua esperando |
| Card Estado | tecla capturada | "Nova tecla: **Shift direito**" + [Usar esta tecla] [Cancelar]; com Caps Lock/Alt direito, o aviso do FR-UI-91 |
| Card Estado | mesma tecla | "Essa já é a tecla de ditado" + [Fechar] |
| Card Estado | gravada | "Tecla trocada para Shift direito — já vale" por alguns segundos; volta a "Pronto para ditar" |
| Card Estado | falha | "Não deu para salvar a tecla. A tecla continua Ctrl direito." |
| Card Microfone | pronto | "Pronto" + lista [Padrão do sistema ▾] |
| Card Microfone | sem permissão | "Sem permissão" + "O sistema não deixa o Touch Speaker usar o microfone." + [Abrir configurações de privacidade] |
| Card Microfone | nenhum microfone | "Nenhum microfone" + "Conecte um microfone e tente de novo." |
| Card Microfone | escolhido não encontrado | "Microfone escolhido não encontrado — usando o padrão" + lista |
| Card Microfone | testando | medidor + "4 s" + [Parar] |
| Card Microfone | resultado | "Ouvimos você — o microfone está captando" ou "Não ouvimos nada. Confira se o microfone está ligado e sem mudo" ou o erro de `mic_denied`/`mic_unavailable` ou "Teste interrompido pelo ditado" |
| Rodapé da barra lateral | expandida | "Versão 0.1.2" (ou "Versão 0.1.2 · desenvolvimento") |
| Rodapé da barra lateral | recolhida | nada |

**Textos novos** (em `strings.ts`, nomes indicativos): `stateReady` passa a "Pronto para ditar" (D15) · `micTest`
"Testar microfone" · `micTestStop` "Parar" · `micTestHeard` · `micTestSilent` · `micTestInterrupted` · `micCardTitle`
"Microfone" · `micReady` "Pronto" · `micNoPermission` · `micNoDevice` · `micChosenMissing` · `micSystemDefault`
"Padrão do sistema" · `micOpenPrivacy` · `hotkeyChange` "Trocar atalho" · `hotkeyPress` · `hotkeyNotAllowed` ·
`hotkeyUse` "Usar esta tecla" · `hotkeySame` · `hotkeyWarnCapsLock` · `hotkeyWarnAltGr` · `hotkeyChanged` ·
`hotkeySaveFailed` · `version` "Versão {v}" · `versionDev` "desenvolvimento" · `trayMicCustom` passa de "definido no
config.json" a "escolhido no app".

**Interação:** tudo por botão, lista e teclado na janela principal; a pílula continua sem foco nem clique.

### 7.1 Wireframe — diagrama 1 de 4

```text
┌─ Touch Speaker ─────────────────────────────────────────────────────────────────────┐
│ ┌─ barra lateral ─┐ ┌─ Início ──────────────────────────────────────────────────────┐ │
│ │ ◐  ⟨             │ │ ┌─ Como ditar ─────────────────────────────────────────────┐ │ │
│ │ ⌂ Início         │ │ │ Tecla de ditado [Ctrl direito]   segure… / toque… / Esc… │ │ │
│ │ ⟲ Histórico      │ │ └──────────────────────────────────────────────────────────┘ │ │
│ │ ▤ Dicionário     │ │ ┌─ Estado ───────────────────┐ ┌─ Microfone ──────────────┐ │ │
│ │                  │ │ │ ✓ Pronto para ditar         │ │ ✓ Pronto                  │ │ │
│ │                  │ │ │ [Testar microfone]          │ │ [Padrão do sistema     ▾] │ │ │
│ │                  │ │ │ [Trocar atalho]             │ │                           │ │ │
│ │ ⚙ Configurações  │ │ └─────────────────────────────┘ └───────────────────────────┘ │ │
│ │ Versão 0.1.2     │ │ ┌─ Chave da Groq ─┐  (Seu uso, Ditados recentes: inalterados) │ │
│ └──────────────────┘ └───────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────────────┘

teste em andamento (card Microfone):          modo de troca (card Estado):
┌─ Microfone ──────────────────────┐          ┌─ Estado ─────────────────────────────┐
│ ▮▮▮▮▮▮▯▯▯▯▯▯   3 s       [Parar] │          │ Aperte a tecla nova (Esc cancela) 8 s │
│ Fone USB (Realtek)            ▾  │          │ [Cancelar]                            │
└──────────────────────────────────┘          └───────────────────────────────────────┘

resultado ruim:                                tecla capturada com aviso:
┌─ Microfone ──────────────────────┐          ┌─ Estado ─────────────────────────────┐
│ ⚠ Não ouvimos nada. Confira se o │          │ Nova tecla: Caps Lock                 │
│   microfone está ligado e sem    │          │ ⚠ Caps Lock também liga e desliga as  │
│   mudo.         [Testar de novo] │          │   maiúsculas.                         │
└──────────────────────────────────┘          │ [Usar esta tecla] [Cancelar]          │
                                               └───────────────────────────────────────┘
sem permissão:
┌─ Microfone ──────────────────────────────────────┐
│ ⚠ Sem permissão                                   │
│ O sistema não deixa o Touch Speaker usar o        │
│ microfone. [Abrir configurações de privacidade]   │
└───────────────────────────────────────────────────┘
```

Layout igual com uma ou duas telas e com `pill.position: top-center` (a pílula não aparece). Barra lateral recolhida:
a linha da versão some (FR-UI-98). Com a janela estreita, os cards Estado e Microfone empilham como os outros cards.

---

## 8. Arquitetura — onde isso encaixa

**Lados envolvidos:** main (`keyboard.ts`, `keys.ts`, `hotkey.ts`, `config.ts`, `settings.ts`, `index.ts`,
`main-window-ipc.ts`, `tray.ts`, `strings.ts`, módulos novos), preload da pílula e da janela, renderer da pílula
(`pill.ts`) e da janela (`main-window.ts`, `index.html`, CSS), tipos em `shared/ipc.ts` e os dois `global.d.ts`.

**Componentes:**

| Peça | Nova ou existente | Pura? | O que faz |
| --- | --- | --- | --- |
| `captureKind(keycode, platform)` em `keys.ts` | nova função | sim | `HotkeyName` da lista branca, `'escape'` ou `'not_allowed'` — o único lugar que olha o código no modo de troca |
| `HotkeyCapture` em `src/main/hotkey-capture.ts` | nova | sim (relógio injetado) | máquina do modo de troca: `begin` só com fase `idle`, prazo de 10 s, `Esc`, `blur`, `closed`, aceita/igual, conta "não aceitas" |
| `startKeyboardHook` em `keyboard.ts` | existente, muda | não (carrega o nativo) | o código da tecla passa a ser lido de uma referência mutável (`setHotkeyCode`) e há um desvio "modo de troca" que manda o evento ao `HotkeyCapture` em vez do `HotkeyController` |
| `HotkeyController.reset()` | existente, ganha método | sim | zera `down`, `queued`, `startedByThisPress` ao trocar a tecla |
| `MicTestArbiter` em `src/main/mic-test.ts` | nova | sim (relógio injetado) | um teste por vez, recusa fora de `idle`, prazo de 5 s + 2 s de folga, `testId`, interrompe no `start` da sessão, decide `heard`/`silent` pelos níveis (D5) |
| `microphoneStatus(perm, devices, chosenId)` em `src/main/mic-status.ts` | nova | sim | estado do card pela precedência do FR-UI-83 |
| `withHotkey`, `withMicrophone` em `config.ts` | novas, como `withTheme` | sim | regravação de um campo só pela fila única (`ConfigWriter`) |
| Pílula (`pill.ts`) | existente | não | `startMicTest`/`stopMicTest` reusando o cálculo do medidor (`startMeter`, `:175-201`), sem `MediaRecorder` e sem som; `listMicrophones` por `enumerateDevices`; `devicechange`; no ditado, nova tentativa sem `deviceId` quando o escolhido não existe (D3) |

**Lógica pura ou presa ao Electron?** As regras (captura, árbitro, estado, validadores, `with*`) ficam sem `electron`,
testáveis com `node:test`. Só `index.ts`, `keyboard.ts` e os renderers tocam Electron e o nativo.

**Provedor externo?** Nenhum.

**Estado:** a sessão continua dona do ditado (`SessionController`). O árbitro do teste e o modo de troca **leem**
`session.phase()`/`isInserting()` e se recusam fora de `idle`. A sessão ganha um único gancho: antes de mandar
`recorder:start`, o main chama `micTest.interrupt('dictation')` — que manda `mic-test:stop` à pílula **antes**, na
mesma fila de IPC (mensagens main → pílula chegam em ordem).

**Configuração:** nenhum campo novo. `hotkey` e `microphoneDeviceId` já existem (`frontend/src/main/config.ts:14`,
`:19`). Muda **quem escreve**: `hotkey` passa ao canal `hotkey:set` (sai do `settings:save`), `microphoneDeviceId`
ganha o `microphone:set`. O valor em memória (`config`, o mesmo objeto que a sessão lê a cada `start`,
`frontend/src/main/session.ts:130`) é atualizado depois da gravação dar certo.

**Por que o teste roda na pílula (D1):** é o único renderer com permissão de mídia (`frontend/src/main/index.ts:191-196`,
BR-015); o id de microfone do Chromium é por origem, e listar e abrir na mesma página garante que o id escolhido é o
que a pílula aceita; e testa o caminho real do ditado (mesmas restrições de `getUserMedia`, mesmo `deviceId`). A
pílula já roda com `backgroundThrottling: false` (`frontend/src/main/pill-window.ts:55`), então o medidor funciona com
ela escondida.

```text
Testar:  janela ─mic-test:start─► main (árbitro: idle? macOS pede Microfone) ─mic-test:start─► pílula
         pílula: getUserMedia(deviceId) → AnalyserNode → nível a cada 50 ms ─mic-test:level─► main ─► janela
         5 s / Parar / ditado → main ─mic-test:stop─► pílula para trilhas ─mic-test:end─► main ─► janela (resultado)

Trocar:  janela ─hotkey:capture-start─► main (idle? hook ok?) → keyboard em modo de troca
         tecla → keys.captureKind → HotkeyCapture → main ─hotkey:capture─► janela
         janela ─hotkey:set─► main → ConfigWriter.update(withHotkey) → setHotkeyCode + reset → app:status
```

### 8.1 UML de sequência — diagrama 2 de 4

**Testar microfone:**

```mermaid
sequenceDiagram
    actor U as Usuario
    participant W as Janela principal
    participant M as Main
    participant S as Sistema
    participant P as Pilula escondida

    U->>W: Testar microfone
    W->>M: mic-test:start
    alt sessao fora de idle ou teste rodando
        M-->>W: ok false, busy
    else macOS com Microfone not-determined
        M->>S: requestMicrophone
        S-->>M: negado
        M-->>W: ok false, mic_denied
    else pode testar
        M->>P: mic-test:start testId, deviceId, 5000 ms
        M-->>W: ok true, testId
        P->>P: getUserMedia e AnalyserNode
        alt microfone nao abre
            P->>M: mic-test:end testId, mic_unavailable ou mic_denied
            M->>W: mic-test:end com o desfecho
        else abriu
            loop a cada 50 ms ate o fim
                P->>M: mic-test:level testId, nivel 0 a 1
                M->>W: mic-test:level
            end
            alt tecla de ditado durante o teste
                M->>P: mic-test:stop testId
                M->>P: recorder:start do ditado
                P->>M: mic-test:end testId, interrupted
            else 5 s ou Parar
                M->>P: mic-test:stop testId
                P->>M: mic-test:end testId, stopped
            end
            M->>M: heard ou silent pelos niveis
            M->>W: mic-test:end heard ou silent
        end
    end
```

**Trocar atalho:**

```mermaid
sequenceDiagram
    actor U as Usuario
    participant W as Janela principal
    participant M as Main
    participant K as Hook de teclado
    participant C as config.json

    U->>W: Trocar atalho
    W->>M: hotkey:capture-start
    alt sessao fora de idle ou hook parado
        M-->>W: ok false, busy ou hook_unavailable
    else pode
        M->>K: modo de troca
        M-->>W: ok true, 10000 ms
        U->>K: aperta Espaco
        K->>M: not_allowed
        M->>W: hotkey:capture not_allowed
        U->>K: aperta Shift direito
        K->>M: RightShift
        M->>K: modo normal
        M->>W: hotkey:capture key RightShift
        alt Esc, 10 s, janela perde o foco ou fecha
            M->>K: modo normal
            M->>W: hotkey:capture cancelled
        else Usar esta tecla
            W->>M: hotkey:set RightShift
            alt sessao fora de idle
                M-->>W: ok false, busy, tecla atual
            else
                M->>C: ConfigWriter withHotkey
                alt gravacao falhou
                    M-->>W: ok false, write_failed, tecla atual
                else gravou
                    M->>K: setHotkeyCode e reset do controlador
                    M-->>W: ok true, RightShift
                    M->>W: app:status com a tecla e Como ditar novos
                end
            end
        end
    end
```

**Ditado com o microfone escolhido ausente (D3):**

```mermaid
sequenceDiagram
    participant M as Main SessionController
    participant P as Pilula

    M->>P: recorder:start deviceId escolhido
    P->>P: getUserMedia exact deviceId
    alt OverconstrainedError ou NotFoundError com deviceId
        P->>P: getUserMedia sem deviceId
        P->>M: recorder:started com fallback true
        M->>M: log microphone_fallback
    else abriu o escolhido
        P->>M: recorder:started
    end
```

---

## 9. Modelo de dados

**Onde vive:** `config.json` — campos **existentes**. Nada em SQLite.

**Muda o formato de dado persistido?** **não** — `hotkey` e `microphoneDeviceId` já existem com tipo, default e
validação (`frontend/src/main/config.ts:107`, `:115-119`); `version` fica `1`. Não há spec de migração.

| Onde | Campo | Tipo | Default | Faixa válida e o que acontece se for inválido |
| --- | --- | --- | --- | --- |
| `config.json` | `hotkey` | `HotkeyName` | `RightCtrl` (Windows), `RightMeta` (macOS) | só `hotkeysFor(platform)`; inválido → default com `config_invalid_field` (BR-012). **Escrito agora por `hotkey:set`** (antes por `settings:save`) |
| `config.json` | `microphoneDeviceId` | `string \| null` | `null` (padrão do sistema) | qualquer string ou `null`, como hoje; o canal novo limita a ≤ 512 caracteres. **Escrito agora por `microphone:set`** (antes só à mão) |

- **Unicidade / idempotência:** gravar o mesmo valor de novo não muda nada; a fila única (`ConfigWriter`) relê o
  arquivo e troca só o próprio campo (`withHotkey`, `withMicrophone`), como `withTheme` (`frontend/src/main/config.ts:180`).
- **Retenção:** nada expira.
- **Privacidade:** o id do microfone fica no `config.json` (como já podia); o **nome** do microfone nunca é gravado
  em disco nem no log — vem da pílula a cada vez que o card abre. Nenhum áudio é gravado (FR-UI-75).

### 9.1 ER — diagrama 3 de 4

```mermaid
erDiagram
    CONFIG_JSON ||--|| APP_STATUS : "lido em memoria"
    CONFIG_JSON ||--o| MICROPHONE_VIEW : "id escolhido"
    PILL_DEVICES ||--o{ MICROPHONE_VIEW : "lista de entradas"
    CONFIG_JSON {
        int version "1, inalterado"
        string hotkey "escrito por hotkey:set"
        string microphoneDeviceId "ou null, escrito por microphone:set"
        int holdThresholdMs "lido, Como ditar"
    }
    APP_STATUS {
        string hotkey "atualizado sem reiniciar"
        string_list howTo "recalculado ao trocar a tecla"
        string version "novo, app.getVersion"
        bool packaged "novo, app.isPackaged"
        string microphone "default ou custom"
    }
    MICROPHONE_VIEW {
        string status "novo: ready, no_permission, no_device, chosen_missing"
        string chosenId "ou null"
    }
    PILL_DEVICES {
        string deviceId "nunca no log"
        string label "nunca em disco nem no log"
    }
```

`MICROPHONE_VIEW` e `PILL_DEVICES` não são persistidos: montados a cada pedido da janela. Unicidade: um `hotkey` e um
`microphoneDeviceId` por arquivo, gravados pela fila única.

---

## 10. Contrato

Padrão de `frontend/src/shared/ipc.ts` (`Channel`); validadores no main (`main-window-ipc.ts` para a janela, junto de
`asStarted`/`asResult` para a pílula). Cada canal novo mexe em `shared/ipc.ts`, no preload correspondente e no
`global.d.ts` do renderer.

**Janela principal ⇄ main**

| Canal | Direção | Payload | Validação no main |
| --- | --- | --- | --- |
| `mic-test:start` | janela → main (`invoke`) | vazio → `{ ok: true, testId: string, durationMs: 5000 } \| { ok: false, code: 'busy' \| 'mic_denied' \| 'pill_unavailable' }` | `isSender`, payload vazio |
| `mic-test:stop` | janela → main (`invoke`) | `{ testId: string }` → `void` | `isSender`; `testId` ≤ 64 caracteres; id diferente do atual é ignorado |
| `mic-test:level` | main → janela | `{ testId: string, level: number }` (0–1) | o main só repassa o que validou da pílula |
| `mic-test:end` | main → janela | `{ testId: string, outcome: 'heard' \| 'silent' \| 'interrupted' \| 'mic_denied' \| 'mic_unavailable' }` | — |
| `microphone:get` | janela → main (`invoke`) | vazio → `{ status: 'ready' \| 'no_permission' \| 'no_device' \| 'chosen_missing', chosenId: string \| null, devices: { id: string, label: string }[] }` | `isSender`, payload vazio; pílula sem resposta em 2 s → `devices: []` e o status só pela permissão |
| `microphone:set` | janela → main (`invoke`) | `{ deviceId: string \| null }` → `{ ok: true } \| { ok: false, code: 'busy' \| 'write_failed' }` | `isSender`, chaves exatas, `deviceId` `null` ou string 1–512; recusa durante gravação (a próxima sessão é que usa) |
| `microphone:changed` | main → janela | vazio — a lista do sistema mudou; a janela chama `microphone:get` de novo | — |
| `microphone:open-settings` | janela → main (`send`) | vazio | `isSender`; abre `SETTINGS_URLS[plataforma].microphone`, fixo |
| `hotkey:capture-start` | janela → main (`invoke`) | vazio → `{ ok: true, timeoutMs: 10000 } \| { ok: false, code: 'busy' \| 'hook_unavailable' }` | `isSender`, payload vazio |
| `hotkey:capture-cancel` | janela → main (`invoke`) | vazio | `isSender` |
| `hotkey:capture` | main → janela | `{ outcome: 'key', hotkey: HotkeyName, same: boolean, warning: 'caps_lock' \| 'alt_gr' \| null } \| { outcome: 'not_allowed' } \| { outcome: 'cancelled', reason: 'escape' \| 'timeout' \| 'blur' \| 'closed' }` | — |
| `hotkey:set` | janela → main (`invoke`) | `{ hotkey: string, via: 'capture' \| 'select' }` → `{ ok: true, hotkey: HotkeyName } \| { ok: false, code: 'busy' \| 'invalid_hotkey' \| 'write_failed', hotkey: HotkeyName }` (na falha, a tecla em uso) | `isSender`, chaves exatas, `isHotkeyName(hotkey, platform)`, `via` na lista |

**Mudanças em canais existentes**

| Canal | Mudança |
| --- | --- |
| `app:status` / `app:get-status` | `AppStatus` ganha `version: string` e `packaged: boolean` (FR-UI-98, D14); `hotkey` e `howTo` passam a mudar sem reiniciar |
| `settings:save` | `EditableSettings` perde `hotkey`: **oito** chaves exatas (FR-UI-97, D10). `SettingsView` ganha `hotkey: HotkeyName` (a em uso, para o seletor) e perde `microphone` |
| `recorder:started` | ganha `fallback?: boolean` (D3) |

**Pílula ⇄ main**

| Canal | Direção | Payload | Validação |
| --- | --- | --- | --- |
| `mic-test:start` | main → pílula | `{ testId: string, deviceId: string \| null, durationMs: number }` | — |
| `mic-test:stop` | main → pílula | `{ testId: string }` | — |
| `mic-test:level` | pílula → main | `{ testId: string, level: number }` | `fromPill`; `testId` = o atual; `level` finito em 0–1; > 25 mensagens/s descartadas |
| `mic-test:end` | pílula → main | `{ testId: string, outcome: 'stopped' \| 'mic_denied' \| 'mic_unavailable' }` | `fromPill`; `testId` = o atual |
| `mic-devices:request` | main → pílula | `{ requestId: string }` | — |
| `mic-devices:result` | pílula → main | `{ requestId: string, devices: { id: string, label: string }[] }` | `fromPill`; ≤ 32 itens; `id` ≤ 512, `label` ≤ 256; só `kind === 'audioinput'`; as entradas virtuais `default` e `communications` do Chromium ficam de fora (o "Padrão do sistema" é o `null`) |
| `mic-devices:changed` | pílula → main | vazio (evento `devicechange`) | `fromPill`; no máximo 1 por segundo |

**HTTP:** nenhuma chamada nova.

**Códigos de erro:** nenhum código novo na união `ErrorCode` (`frontend/src/main/errors.ts`); o teste reusa
`mic_denied` e `mic_unavailable` com as mesmas mensagens. `busy`, `hook_unavailable`, `invalid_hotkey`,
`write_failed` e `pill_unavailable` são resultados de canal da janela, como os de `settings:save`.

**Efeitos colaterais:** grava `config.json` (só `hotkey` ou só `microphoneDeviceId`); eventos de log do §6; atualiza
a linha do microfone e a tecla no menu da bandeja; abre o painel de privacidade do sistema a pedido.

**Compatibilidade:** main e renderers saem juntos; `config.json` de quem já usa abre igual (mesmos campos). Um
`microphoneDeviceId` escrito à mão continua valendo e aparece como "escolhido" (ou "não encontrado").

---

## 11. Fluxo ponta a ponta

```text
Testar microfone
1. pessoa clica "Testar microfone" (sessão parada)
2. main: árbitro aceita? macOS pede Microfone se not-determined → pílula abre o microfone em uso, escondida
3. pílula manda o nível a cada 50 ms → main → janela desenha o medidor
4. 5 s, "Parar", janela fechada/fora do Início, ou tecla de ditado → main manda mic-test:stop → pílula fecha tudo
5. main decide heard/silent → janela mostra o resultado; log mic_test

Escolher microfone
1. Início abre → microphone:get → main pede a lista à pílula + lê a permissão → status e lista no card
2. pessoa escolhe → microphone:set → ConfigWriter(withMicrophone) → config em memória → próximo ditado/teste usa
3. microfone some → devicechange → card refaz; no ditado, a pílula cai no padrão e o log registra microphone_fallback

Trocar atalho
1. pessoa clica "Trocar atalho" (sessão parada, hook rodando) → hook em modo de troca
2. hook classifica: lista branca / Esc / não aceita → "não aceita" avisa e espera; Esc/10 s/blur/fechar cancelam
3. tecla aceita → janela mostra a tecla (e o aviso, se Caps Lock ou Alt direito) → "Usar esta tecla"
4. hotkey:set → sessão parada? → ConfigWriter(withHotkey) → setHotkeyCode + reset → app:status → próximo aperto dita
```

### 11.1 Fluxograma — diagrama 4 de 4

```mermaid
flowchart TD
    A[Inicio aberto] --> B{Qual acao?}

    B -- Testar microfone --> T1{Sessao parada?}
    T1 -- nao --> T1a[Botao desabilitado ou busy, nada abre]
    T1 -- sim --> T2{macOS sem decisao de Microfone?}
    T2 -- sim --> T3{Pessoa concede no dialogo?}
    T3 -- nao --> T3a[Card Microfone: Sem permissao com botao de privacidade]
    T3 -- sim --> T4
    T2 -- nao --> T4{Microfone abriu na pilula?}
    T4 -- negado --> T3a
    T4 -- indisponivel --> T4a[Card: Microfone indisponivel ou em uso]
    T4 -- sim --> T5[Medidor ao vivo por ate 5 s]
    T5 --> T6{Como terminou?}
    T6 -- tecla de ditado --> T6a[Teste interrompido pelo ditado e o ditado comeca]
    T6 -- janela fechada ou fora do Inicio --> T6b[Teste encerrado, microfone fechado]
    T6 -- 5 s ou Parar --> T7{Houve sinal?}
    T7 -- sim --> T7a[Ouvimos voce]
    T7 -- nao --> T7b[Nao ouvimos nada, confira o microfone]

    B -- Escolher microfone --> M1{Estado do microfone}
    M1 -- sem permissao --> T3a
    M1 -- nenhum microfone --> M1a[Card: Nenhum microfone]
    M1 -- escolhido nao encontrado --> M1b[Card avisa e o ditado usa o padrao]
    M1 -- pronto --> M2[Pessoa escolhe na lista]
    M2 --> M3{Gravou no config.json?}
    M3 -- nao --> M3a[Mensagem de falha, microfone anterior continua]
    M3 -- sim --> M3b[Proximo ditado e teste usam o escolhido]

    B -- Trocar atalho --> H1{Sessao parada e hook rodando?}
    H1 -- nao --> H1a[Botao desabilitado com o motivo]
    H1 -- sim --> H2[Aperte a tecla nova]
    H2 --> H3{Que tecla veio?}
    H3 -- fora da lista --> H3a[Essa tecla nao pode, use uma destas]
    H3a --> H2
    H3 -- Esc, 10 s, perdeu o foco ou fechou --> H3b[Troca cancelada, tecla atual continua]
    H3 -- a tecla atual --> H3c[Essa ja e a tecla de ditado]
    H3 -- outra da lista --> H4{Caps Lock ou Alt direito?}
    H4 -- sim --> H4a[Mostra o aviso do que ela tambem faz]
    H4a --> H5
    H4 -- nao --> H5{Pessoa confirma?}
    H5 -- nao --> H3b
    H5 -- sim --> H6{Sessao parada e gravou?}
    H6 -- nao --> H6a[Falha ou ocupado, tecla atual continua]
    H6 -- sim --> H6b[Tecla nova vale na hora, Inicio e bandeja atualizados]
```

Conferência FR × ramo: FR-UI-69/70 (B, T1, H1), 71/72 (T4, T5), 73 (T7a/T7b), 74 (T6a), 75 (todo o ramo do teste — nada sai
da pílula além do nível), 76 (T4a, T3a), 77 (T2/T3), 78 (T6b), 79 (T1a), 80/81 (M2, M3), 82 (M1b), 83 (M1), 84/85 (T3a),
86 (M3b, H6b — bandeja), 87/88 (H2, H3), 89 (H3a), 90 (H3c, H5), 91 (H4a), 92 (H3b), 93 (H6b), 94 (H6a), 95 (H1a),
96 (H3b, H6b — log), 97 (H6b pelo seletor: sem faixa de reinício), 98 (A — rodapé sempre visível no Início e nas
outras seções; não há ramo de erro).

---

## 12. Alternativas consideradas

| Alternativa | Por que foi rejeitada |
| --- | --- |
| Teste de microfone na própria janela principal, com permissão de áudio só durante o teste (D1, opção B) | Menos canais, mas dá microfone a um segundo renderer (fura BR-015 e FR-UI-07), o id de microfone listado na janela pode não valer na pílula (id do Chromium é por origem — RISK-079), e não testa o caminho real do ditado |
| Teste que grava 3 s e toca de volta | Guarda áudio (mesmo em memória) e precisa de player; o medidor basta para "está captando?" (§2) |
| Teste que transcreve na Groq | Gasta cota, depende de chave e rede, mistura dois problemas (§2) |
| Deixar a escolha de microfone para depois (D2, opção B — mantém a Q3) | O teste sem escolha só diz "o padrão não funciona" e manda a pessoa ao painel do sistema; o campo e o uso dele já existem (`session.ts:150`, `pill.ts:259`), falta só a tela |
| Captura de tecla pelo `keydown` da janela | Não distingue com segurança direito × esquerdo no Windows, não pega `F13`–`F24` vindas de remapeadores e cria um segundo mapa de teclas (§0) |
| Aceitar qualquer tecla na captura | Identificaria tudo o que se digita no modo e permitiria tecla que digita (Espaço, letras) como tecla de ditado — fura C1, C3 e BR-007 |
| Troca de tecla valendo só ao reiniciar (como hoje) | Mais simples (sem `setHotkeyCode`), mas a pessoa não confirma a tecla nova na hora; e a captura sem efeito imediato confunde (D9) |
| Manter `hotkey` no `settings:save` e aplicar na hora de dentro dele | Mistura no mesmo canal campos que valem na hora e campos que esperam reinício, e o `settings:save` não pode recusar só a tecla quando a sessão está ocupada; `theme:set` e `appearance:set` já mostram o padrão de "vale na hora = canal próprio" (D10) |
| Versão por canal próprio (`app:get-version`) | Um canal a mais para um valor que nunca muda com o app aberto; cabe no `AppStatus` que a janela já pede (D14) |

---

## 13. Riscos

| ID | Risco | Impacto | Mitigação |
| --- | --- | --- | --- |
| RISK-078 | Modo de troca preso ligado (prazo não dispara, janela some sem `closed`) deixa o ditado mudo e o hook identificando teclas da lista | ditado não funciona até reiniciar; furo maior que o desenhado | prazo de 10 s no main (não na janela); `blur`, `hide` e `closed` da janela cancelam; `quit` cancela; teste do `HotkeyCapture` cobre todos os fins (TEST-048) |
| RISK-079 | Id do microfone muda (driver reinstalado, outra porta USB, limpeza do perfil do Chromium) | ditado sem o microfone escolhido | queda para o padrão com aviso no card e `microphone_fallback` (D3, FR-UI-82); lista e abertura na mesma origem (pílula) |
| RISK-080 | AltGr no Windows manda Ctrl esquerdo falso antes do Alt direito | aviso "não aceita" pisca antes de capturar | "não aceita" não encerra o modo; a tecla aceita logo depois substitui a mensagem; V-MIC-11 |
| RISK-081 | `getMediaAccessStatus` no Windows pode não refletir o interruptor "permitir que apps da área de trabalho acessem o microfone" | card diz "Pronto" com o microfone bloqueado | o desfecho `mic_denied` do teste passa o card a "Sem permissão" (FR-UI-85); V-MIC-3 confere o comportamento real |
| RISK-082 | Teste e ditado disputando o microfone na pílula (tecla apertada no meio do teste) | primeiras sílabas cortadas (piora o RISK-011) ou `NotReadableError` | `mic-test:stop` sai antes do `recorder:start` na mesma fila; a pílula, ao começar um ditado, encerra qualquer teste antes do `getUserMedia`; V-MIC-7 mede |
| RISK-083 | Troca de tecla com a sessão mudando entre o clique e o `hotkey:set` | tecla trocada no meio de um ditado: `keyup` perdido, ditado preso | o main confere `idle` e `!isInserting()` no `hotkey:set` e recusa com `busy`; `HotkeyController.reset()` ao aplicar |
| RISK-084 | Caps Lock ou Alt direito como tecla de ditado atrapalham a digitação | maiúsculas trocadas ou AltGr que dita em vez de digitar `/` | aviso antes de confirmar (D7); a escolha continua da pessoa |
| RISK-085 | Nome do microfone vazar para log ou disco | dado do equipamento da pessoa em `main.log` | validadores só repassam; logger só recebe `custom: bool`; V-MIC-13 lê o log |
| RISK-005 (sala limpa) | — | fica igual | inspiração de outro app só como ideia (§0) |
| RISK-011 (primeiras sílabas) | — | fica igual fora do caso do RISK-082 | — |

---

## 14. Critérios de aceite

| # | Critério | Verifica |
| --- | --- | --- |
| 1 | DADO o Início com tudo pronto QUANDO a janela abre ENTÃO o card Estado diz "Pronto para ditar" com "Testar microfone" e "Trocar atalho" | FR-UI-69 |
| 2 | DADO um ditado em andamento QUANDO a pessoa olha o Início ENTÃO os dois botões estão desabilitados | FR-UI-70 |
| 3 | DADO a sessão parada QUANDO a pessoa testa e fala ENTÃO o medidor se move em ≤ 100 ms, a pílula não aparece, nenhum som toca, e ao fim aparece "Ouvimos você" | FR-UI-71, 72, 73; NFR-14 |
| 4 | DADO o microfone mudo QUANDO o teste termina ENTÃO aparece "Não ouvimos nada…" | FR-UI-73 |
| 5 | DADO um teste em andamento QUANDO a pessoa aperta a tecla de ditado ENTÃO o teste encerra com "Teste interrompido pelo ditado" e o ditado grava normalmente | FR-UI-74 |
| 6 | DADO qualquer teste QUANDO termina ENTÃO não há arquivo de áudio novo, nenhuma requisição à Groq, nada no histórico, e o `main.log` só tem `mic_test` com `outcome` e `custom` | FR-UI-75; NFR privacidade |
| 7 | DADO o microfone bloqueado QUANDO a pessoa testa ENTÃO o card mostra "Sem permissão" com o botão de privacidade | FR-UI-76, 84, 85 |
| 8 | DADO macOS com Microfone sem decisão QUANDO a pessoa testa ENTÃO o diálogo do sistema aparece antes de o microfone abrir | FR-UI-77 |
| 9 | DADO um teste em andamento QUANDO a janela fecha ou a pessoa vai ao Histórico ENTÃO o indicador de microfone do sistema apaga em ≤ 500 ms | FR-UI-78; NFR-15 |
| 10 | DADO um `mic-test:start` com a sessão gravando QUANDO chega ao main ENTÃO volta `busy` e o microfone não abre | FR-UI-79 |
| 11 | DADO dois microfones QUANDO o card abre ENTÃO a lista tem "Padrão do sistema" e os dois pelo nome, com o em uso marcado | FR-UI-80 |
| 12 | DADO o fone USB escolhido QUANDO a pessoa dita em seguida, sem reiniciar ENTÃO a gravação usa o fone, e o `config.json` só mudou `microphoneDeviceId` | FR-UI-81 |
| 13 | DADO o fone escolhido desplugado QUANDO a pessoa dita ENTÃO o ditado grava pelo padrão, o card diz "Microfone escolhido não encontrado — usando o padrão" e o log tem `microphone_fallback` | FR-UI-82 |
| 14 | DADO nenhum microfone conectado QUANDO o Início abre ENTÃO o card diz "Nenhum microfone"; ao plugar um, muda para "Pronto" sem reabrir a janela | FR-UI-83 |
| 15 | DADO um microfone escolhido no app QUANDO a pessoa abre o menu da bandeja ENTÃO a linha diz "escolhido no app" | FR-UI-86 |
| 16 | DADO a sessão parada e o hook rodando QUANDO a pessoa clica "Trocar atalho" ENTÃO aparece "Aperte a tecla nova (Esc cancela)" e apertar a tecla de ditado atual não começa ditado | FR-UI-87 |
| 17 | DADO o modo de troca QUANDO a pessoa aperta Espaço ou uma letra ENTÃO aparece "Essa tecla não pode ser a tecla de ditado…" e o modo continua; o log não diz qual tecla foi | FR-UI-88, 89, 96 |
| 18 | DADO o modo de troca QUANDO a pessoa aperta Shift direito e confirma ENTÃO o Início mostra Shift direito, o próximo aperto dele dita em ≤ 1 s, o Ctrl direito não dita mais, nenhuma faixa de reinício aparece e o `config.json` só mudou `hotkey` | FR-UI-90, 93, 97; NFR-17 |
| 19 | DADO o modo de troca QUANDO a pessoa aperta a tecla atual ENTÃO aparece "Essa já é a tecla de ditado" | FR-UI-90 |
| 20 | DADO o modo de troca QUANDO a pessoa aperta Caps Lock ENTÃO o aviso de maiúsculas aparece antes de "Usar esta tecla"; com Alt direito, o aviso do AltGr | FR-UI-91 |
| 21 | DADO o modo de troca QUANDO chega `Esc`, passam 10 s, a pessoa clica em outro app ou fecha a janela ENTÃO o modo termina e a tecla não muda | FR-UI-92; NFR-18 |
| 22 | DADO um `hotkey:set` com a sessão gravando, ou com o `config.json` sem poder ser gravado, QUANDO chega ao main ENTÃO volta `busy`/`write_failed` com a tecla atual, que continua ditando | FR-UI-94 |
| 23 | DADO o hook parado QUANDO o Início abre ENTÃO "Trocar atalho" está desabilitado com o motivo, e o seletor de Configurações ainda grava | FR-UI-95 |
| 24 | DADO uma troca de tecla QUANDO a pessoa lê o `main.log` ENTÃO há `hotkey_capture` com desfecho e contagem e `hotkey_changed` com o nome e a origem — nada mais sobre teclas | FR-UI-96 |
| 25 | DADO o seletor de tecla em Configurações QUANDO a pessoa troca ENTÃO vale na hora, como pela captura, e o `settings:save` com `hotkey` no payload é rejeitado (`ipc_rejected`) | FR-UI-93, 97 |
| 26 | DADO o app empacotado QUANDO a janela abre ENTÃO o rodapé diz "Versão 0.1.2"; em `npm run dev`, "Versão 0.1.2 · desenvolvimento"; com a barra recolhida, nada | FR-UI-98 |
| 27 | DADO qualquer falha desta feature QUANDO acontece ENTÃO há mensagem na tela e o app continua aberto e ditando | C4 |

**Testes previstos**

| ID | Arquivo | O que cobre |
| --- | --- | --- |
| TEST-048 | `frontend/src/test/hotkey-capture.test.ts` | `captureKind`: só nomes de `hotkeysFor(platform)`, `escape` ou `not_allowed` (todos os códigos 0–65535 varridos; `RightMeta` só no macOS); `HotkeyCapture`: recusa fora de `idle`, prazo de 10 s com relógio injetado, `Esc`, `blur`, `closed`, `same`, avisos de Caps Lock e Alt direito, contagem de "não aceitas" sem identificar |
| TEST-049 | `frontend/src/test/keyboard-hook.test.ts` (ou ampliação do de hook) | com `uiohook` falso: fora do modo, o código continua virando `hotkey`/`escape`/`other`; no modo, nada chega ao `HotkeyController`; `setHotkeyCode` faz a nova virar `hotkey` e a antiga `other`; `reset()` zera o controlador |
| TEST-050 | `frontend/src/test/mic-test.test.ts` | `MicTestArbiter`: um por vez, `busy` fora de `idle`, prazo 5 s + folga 2 s → `mic_unavailable`, `interrupt('dictation')` manda `stop` antes do `recorder:start`, `testId` velho descartado, nível fora de 0–1 ou não finito rejeitado, limite de 25/s, decisão `heard`/`silent` (D5) |
| TEST-051 | `frontend/src/test/mic-status.test.ts` | precedência do FR-UI-83 em todas as combinações; validação de `mic-devices:result` (32 itens, tamanhos, só `audioinput`, sem `default`/`communications`) |
| TEST-052 | ampliação de `frontend/src/test/config.test.ts` e `settings.test.ts` (TEST-004, TEST-008) | `withHotkey` e `withMicrophone` só trocam o próprio campo e preservam desconhecidos; `settings:save` com oito chaves exatas (com `hotkey` → rejeitado); `restartPending` não considera mais a tecla |
| TEST-053 | `frontend/src/test/mic-hotkey-ipc.test.ts` (arquivo próprio, ao lado do `main-window-ipc.test.ts`, que só mudou para as oito chaves) | validadores de `mic-test:*`, `microphone:*`, `hotkey:*`; `AppStatus.version`/`packaged`; o preload da janela expõe só os canais listados; os textos novos existem em `strings.ts` |
| Roteiro V-MIC-1…16 | §14.1 | o que só se vê com microfone, teclado e tela reais |

### 14.1 Roteiro manual V-MIC

App aberto por `npm run dev` (app instalado fechado antes, pela bandeja); ao fim, `Stop-Process` nos `electron.exe`
do `touch-speaker`.

| # | Passo | Esperado |
| --- | --- | --- |
| V-MIC-1 | Início → "Testar microfone", falar e bater palma | medidor reage na hora; pílula não aparece; cursor de outro app não perde o foco; "Ouvimos você"; indicador de microfone do Windows apaga ao fim |
| V-MIC-2 | Mutar o microfone (tecla física ou som do Windows) e testar | "Não ouvimos nada…" |
| V-MIC-3 | Windows: Privacidade › Microfone desligado para apps da área de trabalho; abrir o Início e testar | card "Sem permissão" (antes ou depois do teste — anotar qual, RISK-081); botão abre `ms-settings:privacy-microphone` |
| V-MIC-4 | Desplugar todos os microfones | card "Nenhum microfone"; plugar → "Pronto" sem reabrir |
| V-MIC-5 | Com fone USB: escolher na lista, ditar sem reiniciar | grava pelo fone; `config.json` só com `microphoneDeviceId` mudado; bandeja "escolhido no app" |
| V-MIC-6 | Desplugar o fone escolhido e ditar | ditado pelo padrão; card avisa; `microphone_fallback` no log |
| V-MIC-7 | Testar e, no meio, apertar a tecla de ditado e falar | "Teste interrompido pelo ditado"; o ditado sai inteiro, sem sílaba cortada |
| V-MIC-8 | "Trocar atalho" → Shift direito → "Usar esta tecla" → ditar com Shift direito | vale na hora; Ctrl direito não dita; "Como ditar" e bandeja mostram Shift direito; sem faixa de reinício |
| V-MIC-9 | No modo de troca, apertar Espaço, `A`, `1` | "Essa tecla não pode…", o modo continua |
| V-MIC-10 | No modo de troca: `Esc`; de novo e esperar 10 s; de novo e clicar em outro app | os três cancelam sem mudar a tecla |
| V-MIC-11 | No modo de troca, apertar Caps Lock e depois (de novo) Alt direito num teclado ABNT2 | os avisos certos; com AltGr, o "não aceita" pode piscar antes (RISK-080) |
| V-MIC-12 | Configurações › Ditado: trocar a tecla no seletor | vale na hora, como no V-MIC-8 |
| V-MIC-13 | Ler o `main.log` depois de V-MIC-1…12 | só `mic_test`, `microphone_set`, `microphone_fallback`, `hotkey_capture`, `hotkey_changed` com os campos do §6; nenhum nome de microfone, nenhum id, nenhuma tecla além do nome configurado |
| V-MIC-14 | Testar e fechar a janela no meio | indicador de microfone apaga em ≤ 500 ms |
| V-MIC-15 | Narrador ligado: testar e trocar a tecla | o resultado e as instruções são lidos uma vez; o medidor não é lido |
| V-MIC-16 | Rodapé: `npm run dev` e o app instalado; barra recolhida | "Versão 0.1.2 · desenvolvimento" × "Versão 0.1.2"; some com a barra recolhida |
| V-MIC-Mac (com o roteiro VDM) | macOS: testar com Microfone sem decisão; negar; "Trocar atalho" para Command direito | diálogo do sistema antes do teste; "Sem permissão" com o botão dos Ajustes; Command direito aceito e valendo |

---

## 15. Rollout

1. **Ordem:** contrato (`shared/ipc.ts`, `docs/API.md`) → funções puras e testes (`keys.ts`, `hotkey-capture.ts`,
   `mic-test.ts`, `mic-status.ts`, `config.ts`) → main (`keyboard.ts`, `index.ts`, validadores) → preloads → pílula →
   janela → textos → docs.
2. **Configuração nova:** nenhuma; só mudam os escritores de `hotkey` e `microphoneDeviceId` (linhas em
   `docs/DATABASE.md`).
3. **Dados:** formato não muda; sem spec de migração.
4. **Distribuição:** chega no próximo instalador (tag `v*`, ADR-10) e a quem roda `npm run dev`.
5. **Rollback:** reverter o commit basta. O `config.json` gravado pela versão nova abre igual na anterior: `hotkey`
   válido e `microphoneDeviceId` string continuam campos que ela já lê. Único efeito: um microfone escolhido que sumiu
   volta a dar `mic_unavailable` (sem a queda para o padrão).

---

## 16. Impacto na documentação (mesmo PR)

- [x] `docs/CHANGELOG.md` — o quê e o porquê (teste antes de ditar; escolha de microfone; tecla na hora).
- [x] SDD — os IDs da seção final; BR-007 e BR-015 revistas; FR-DICT-13 e FR-UI-26/27/29/31 com a exceção da tecla e
      o fim do só-leitura do microfone; §2.3 sem a linha "Escolha de microfone"; FR-SET-01 completo; eventos de log
      (§23); PEND do roteiro.
- [x] `docs/DECISIONS.md` — **nenhuma ADR nova**; nota na ADR-02 sobre o modo de troca (exceção limitada, com o aval).
- [x] `docs/API.md` — canais do §10, `AppStatus`, `settings:save` com oito chaves, `recorder:started.fallback`.
- [x] `docs/DATABASE.md` — escritores de `hotkey` e `microphoneDeviceId`.
- [x] `docs/Security-Guide.md` — §5 (a pílula também abre o microfone no teste, até 5 s), §7 (modo de troca do hook),
      §12 (eventos de log novos).
- [x] `docs/DESIGN.md` — cards Estado e Microfone, medidor, modo de troca, rodapé de versão.
- [x] `docs/ARCHITECTURE.md` — módulos novos e o fluxo do teste.
- [x] `README.md` — "Como trocar a tecla" (agora pelo Início, valendo na hora) e escolha de microfone.
- [x] `CLAUDE.md` — o guardrail "nunca identificar teclas além da configurada e do `Esc`" ganha a exceção do modo de
      troca (é decisão fixa — só com o aval do Victor); tabela de componentes e "Estado atual".
- [x] Spec `janela-principal` — nota de revisão em Q3, FR-UI-14, FR-UI-27 e D4 apontando para esta spec.

### 16.1 Notas da implementação (14/dez/2026)

- **Bandeja:** o menu não tem linha da tecla (só o estado, e só com problema — FR-PKG-15 revista em 10/dez/2026); da
  FR-UI-93 a bandeja só ganha a linha do microfone (FR-UI-86). A tecla nova aparece no Início e em "Como ditar".
- **Card Microfone:** fica em largura total logo abaixo do card Estado (`card-wide`), e não ao lado dele; a linha do
  microfone saiu do card Estado (o card Microfone diz o estado).
- **Sessão:** o `session.ts` não mudou. O teste é interrompido em `onRecordingChange(true)` (no `index.ts`), que roda
  antes do `recorder:start` na mesma fila de IPC, e o `microphone_fallback` é registrado no `recorder:started`.
- **Seletor de Configurações:** escuta o próprio `change` e chama `hotkey:set`; o `change` não sobe ao formulário das
  preferências (`settings:save` com oito chaves).

---

## 17. Decisões em aberto

Recomendação marcada com **→**. **Todas aceitas pelo Victor em 14/dez/2026** ("termine de subir o que eu lhe pedi, as
outras specs que você montou"), com as recomendações marcadas — inclusive a exceção controlada ao guardrail da tecla
(D6: modo de troca só depois de um clique, até 10 s, só teclas da lista de `hotkeysFor`).

| # | Questão | Opções | Decide |
| --- | --- | --- | --- |
| D1 | Onde o teste abre o microfone | **→ A: no renderer da pílula, escondida, com o nível repassado pelo main** (mantém a permissão de mídia só na pílula, testa o caminho real e o mesmo `deviceId`) · B: na janela principal, com permissão de áudio só durante o teste (menos canais, mas dois renderers com microfone) | Victor |
| D2 | A escolha do microfone entra nesta spec? | **→ Sim:** lista no card Microfone, gravando `microphoneDeviceId` (campo que já existe e que a pílula já usa), valendo no próximo ditado sem reiniciar; revoga a Q3 e a FR-UI-27 da `janela-principal` · Não: fica a Q3, o card só mostra estado e teste | Victor |
| D3 | Microfone escolhido sumiu na hora do ditado | **→ Gravar pelo padrão do sistema, com `microphone_fallback` no log e aviso no card** (o ditado não para por causa de um fone desplugado) · Como hoje: erro `mic_unavailable` na pílula até a pessoa escolher outro | Victor |
| D4 | Duração do teste | **→ 5 s, com "Parar"** · 3 s · até a pessoa parar | Victor |
| D5 | O que conta como "houve sinal" | **→ RMS ≥ 0,01 (cerca de −40 dBFS) somando ≥ 200 ms no teste**, com o mesmo processamento do ditado (supressão de ruído ligada); calibrável no V-MIC-1/2 · usar o limiar dinâmico da detecção de fala da pílula (`pill.ts:123-140`) | Victor |
| D6 | Quais teclas a captura aceita | **→ Só a lista de hoje (`hotkeysFor`: Ctrl direito, Alt direito, Shift direito, Caps Lock, F13–F24; Command direito no macOS)**; qualquer outra vira "não aceita", sem ser identificada · qualquer tecla (fura C1/C3 e BR-007) | Victor |
| D7 | Aviso de tecla que "faz algo" | **→ Avisar, sem bloquear, para Caps Lock (maiúsculas) e Alt direito (AltGr no ABNT2; Option no Mac)** — Espaço e letras nem entram na lista (D6) · bloquear as duas (muda a lista de hoje) | Victor |
| D8 | Confirmação depois de capturar | **→ Sempre: mostra a tecla com "Usar esta tecla" / "Cancelar"** · gravar direto ao apertar | Victor |
| D9 | A tecla nova vale sem reiniciar? | **→ Sim, na hora, só com a sessão parada** (o hook troca o código; Início e bandeja atualizam) · Não: grava e pede "Reiniciar agora", como hoje | Victor |
| D10 | O seletor de tecla em Configurações › Ditado | **→ Fica (é o único jeito de escolher F13–F24, que a maioria dos teclados não tem) e passa a gravar por `hotkey:set`, valendo na hora; `hotkey` sai do `settings:save` (oito chaves)** · sai o seletor e fica só a captura | Victor |
| D11 | Quando o modo de troca termina sozinho | **→ `Esc`, 10 s sem tecla aceita, janela perde o foco, janela fecha** · sem cancelar ao perder o foco (o hook seguiria reconhecendo teclas da lista enquanto a pessoa usa outro app) | Victor |
| D12 | Tecla de ditado durante o teste | **→ O ditado ganha: o teste encerra ("interrompido pelo ditado") e o ditado começa** · a tecla é ignorada durante o teste | Victor |
| D13 | Estados do card Microfone | **→ Pronto / Sem permissão / Nenhum microfone / Microfone escolhido não encontrado** (o quarto só existe com a D2 e a D3); atualiza ao abrir o Início e no `devicechange` · só os três pedidos | Victor |
| D14 | Versão no rodapé | **→ `version` e `packaged` no `AppStatus` (sem canal novo); "Versão X.Y.Z" e, em `npm run dev`, "· desenvolvimento"; some com a barra recolhida** · canal `app:get-version` · sem marca de desenvolvimento | Victor |
| D15 | Texto do card Estado quando pronto | **→ "Pronto para ditar"** (o nome que o pedido usa) no lugar de "Pronto" · manter "Pronto" | Victor |
| D16 | Milestone | **→ M2**, como pedido dentro da milestone aberta (FR-SET-01 já adiantado em parte por ela) · Fase 2 depois da M2 | Victor |

---

## 18. Anexo — tarefas

**M2 — Microfone e atalho no Início**

*Objetivo:* testar e escolher o microfone e trocar a tecla pelo Início, valendo sem reiniciar; versão no rodapé.

*Requisitos:* FR-UI-69 · FR-UI-70 · … · FR-UI-98 · NFR-14…20

*Resultados:* cards Estado e Microfone novos no Início; seletor de tecla valendo na hora; versão na barra lateral;
roteiro V-MIC pronto para o Victor.

Subtarefas:

1. [x] T1 — Contrato: canais do §10 em `shared/ipc.ts`, `AppStatus` com `version`/`packaged`, `EditableSettings` sem
   `hotkey`, `SettingsView.hotkey`; `docs/API.md` (FR-UI-97, 98 e o contrato de todos).
2. [x] T2 — Puras e testes: `captureKind` em `keys.ts`, `HotkeyCapture`, `MicTestArbiter`, `microphoneStatus`,
   `withHotkey`, `withMicrophone`, validadores (TEST-048, 050, 051, 052, 053) (FR-UI-79, 83, 88, 89, 90, 92, 94, 96).
3. [x] T3 — Hook e tecla na hora: `keyboard.ts` com `setHotkeyCode` e desvio do modo de troca; `HotkeyController.reset()`;
   `hotkey:capture-*` e `hotkey:set` no `index.ts`; `howTo`, bandeja e `app:status` atualizados; `settings:save` com
   oito chaves (TEST-049) (FR-UI-87…97).
4. [x] T4 — Pílula: teste de microfone escondido reusando o medidor, sem `MediaRecorder` nem som; lista de dispositivos e
   `devicechange`; queda para o padrão no ditado com `recorder:started.fallback`; encerrar teste antes de gravar
   (FR-UI-71…75, 80, 82).
5. [x] T5 — Main do microfone: árbitro ligado à sessão (`interrupt` antes do `recorder:start`), pedido de Microfone no
   macOS, `microphone:get`/`set`/`changed`/`open-settings`, bandeja, eventos de log (FR-UI-74, 76, 77, 81, 83…86).
6. [x] T6 — Janela: card Estado com os botões e "Pronto para ditar", card Microfone (estado, lista, medidor, resultado),
   modo de troca inline com avisos, seletor de Configurações por `hotkey:set`, rodapé de versão; `aria-live` e
   tokens; textos em `strings.ts` (FR-UI-69, 70, 72, 73, 78, 84, 87, 89…91, 95, 98).
7. [x] T7 — Documentação afetada (§16), incluindo o registro dos IDs no SDD e a nota no `CLAUDE.md` com o aval.
8. [ ] T8 — Testes + self-review (typecheck e testes feitos em 14/dez/2026; falta o roteiro): `npm run typecheck`, `npm test`; roteiro V-MIC-1…16 com o Victor (PEND-019).

---

## IDs registrados no SDD

Registrados no SDD 1.11 (14/dez/2026) como **proposta** e aceitos com a spec no mesmo dia, na mesma passada da `dicionario-pessoal` e da
`primeira-execucao` (que cita estes IDs), sem colidir com elas nem com a `atualizacao-automatica`. A numeração
provisória desta spec seguia a mesma ordem (o requisito N provisório é o FR-UI-(68+N); o NFR N, o NFR-(13+N)). Tudo
em `FR-UI-`, como na `janela-principal`, cujos FR de Configurações já cobrem parte do FR-SET-01: a janela fica numa
área só.

| ID definitivo | Assunto | Observação |
| --- | --- | --- |
| FR-UI-69, 70, 98 | Início e barra lateral | SDD §4.13 |
| FR-UI-71…86 | microfone | FR-SET-01 passa de "parcial" a FATO quando implementado |
| FR-UI-87…97 | troca de tecla | FR-UI-97 revisa FR-UI-26, 29, 31 (oito chaves; tecla fora do reinício) — só com a aprovação |
| NFR-14…20 | NFR do §6 | SDD §5 |
| TEST-048…053 | testes previstos do §14 | SDD §20.1 |
| RISK-078…085 | riscos do §13 | SDD §26.1 |
| PEND-019 | roteiro manual V-MIC-1…16 e V-MIC-Mac pendentes | Apêndice B |
| — | BR-007 (revisão, só com a aprovação) | "Fora do modo de troca, só a tecla configurada e o `Esc`; no modo de troca — aberto pela pessoa, até 10 s — também as teclas da lista branca da plataforma; qualquer outra vira `not_allowed`; o código não sai de `keyboard.ts`/`keys.ts`" |
| — | BR-015 (revisão, só com a aprovação) | "microfone aberto só entre `recorder:start` e `stop`/`cancel`, **ou** entre `mic-test:start` e o fim do teste (≤ 5 s); a permissão continua só da pílula" |
| — | FR-DICT-13 (nota) | a tecla trocada pela tela vale na hora (FR-UI-93); editada à mão no arquivo, continua ao reiniciar |
| — | FR-UI-14, FR-UI-27, Q3 da `janela-principal` | revogadas/revistas pela D2 |
| — | §2.3 | sai a linha "Escolha de microfone em Configurações" |
| — | §23 (eventos de log) | `mic_test`, `microphone_set`, `microphone_fallback`, `hotkey_capture`, `hotkey_changed` |
| — | Apêndice C | critérios 1–27 do §14 desta spec valem como estão aqui, sem cópia (padrão das specs da M2) |
