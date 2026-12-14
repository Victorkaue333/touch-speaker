# Aparência personalizável e Configurações em sub-páginas — spec

> Criado: 10/dez/2026 · Autor: Victor Alves (redação com agente de IA) · Status: proposta | **aprovada** (Victor, 10/dez/2026) | implementada
> Origem: escopo aprovado em princípio pelo Victor em 10/dez/2026, transmitido pela orquestração (a frase original
> não foi registrada): (1) personalizar a aparência **só da janela principal** — cor de destaque escolhida entre 4 a 6
> opções prontas, cantos, tamanho do texto e densidade —, com um campo aditivo `appearance` no `config.json` e um canal
> `appearance:set` no molde do `theme:set`; (2) redesenhar Configurações com sub-navegação interna (Geral, Ditado,
> Histórico, Aparência), linhas agrupadas "rótulo … valor >" e rótulo do grupo acima do card, inspirado **só nos
> padrões visuais** do design system Astryx, da Meta, e do modal de configurações do Meta AI.
> **Decisões D1–D13 com o aval do Victor em 10/dez/2026** ("aceito todas as suas sugestões", §17), e no mesmo dia um
> escopo novo: **as cores da pílula** — "quem escolhe a cor é a pessoa; personaliza tanto o background como o áudio
> que está sendo falado" (D13). Só cor: posição, tamanho, opacidade e estilo da pílula continuam fora (§2).
> Fase: o PRD não tem FR desta área (§3) — entra na M2 (D10) · Requisitos: FR-UI-43 … FR-UI-68
> (numeração provisória, a conferir no SDD na T7 — há trabalho paralelo na `design-system`)
> Contrato: SDD (`docs/spec/spec-driven-development.md`) · Decisões relacionadas: ADR-01, ADR-07, ADR-12, ADR-13
> (aceita pelo Victor em 10/dez/2026) · Revê FR aprovados da [`janela-principal`](janela-principal.md): FR-UI-26, 28,
> 31, 35, 36, 38 e 42 (§5.5) · Revê a D14 da [`design-system`](design-system.md): a pílula grafite passa a ser o
> **padrão** entre quatro fundos (D13 desta spec)
> Milestone: [M2 — app com interface](../../milestones/M2-app-com-interface.md) (D10)
> Depende de: [`design-system`](design-system.md) — paleta, tokens e contraste (FR-DS-01, 17, 18) e a **revisão de
> 10/dez/2026, D13 (claro branco puro) e D14 (escuro cinza neutro, pílula grafite)**, registrada lá no mesmo dia e
> commitada no `c5cac70`: os presets do §8.2 foram medidos contra os neutros delas em 10/dez/2026 (citados lá
> só como base das contas; a fonte continua `tokens.css`) e são revalidados pelo teste quando a T4 rodar (§13,
> RISK-novo-3). Para não confundir: "D13" sozinho, nesta spec, é a decisão das cores da pílula (§17); o par "D13/D14"
> é sempre o da `design-system` ·
> [`janela-principal`](janela-principal.md) — Configurações, `theme:set`, checagem de remetente
> Âncoras `arquivo:linha`: conferidas no `04ae6a6` (HEAD de 10/dez/2026). A árvore tem mudanças em paralelo (D13/D14 e
> outras) em `tokens.css`, `main-window.css`, `main-window.ts` e `index.html` que podem deslocar linhas; onde o valor
> mudou com a D14, o texto já diz o valor novo

Hoje a janela principal tem uma cara só: a cor de destaque é o verde-azulado da marca, o texto tem tamanho fixo, os
cantos e os espaços também; e Configurações é uma coluna única de cinco cards, cada um com um jeito diferente de salvar.
Esta spec deixa a pessoa **ajustar a aparência da janela principal** — escolher a cor de destaque numa lista curta de
opções que passam no contraste, cantos mais retos ou mais redondos, o texto um pouco menor ou maior e a densidade
compacta ou confortável —, e também **as duas cores da pílula**: o fundo e a cor do áudio (as barras e o ponto de
gravação), de listas curtas que passam no contraste. Tudo guardado no `config.json` e aplicado na hora (a pílula, no
próximo estado que ela mostra). E **reorganiza Configurações** em quatro sub-páginas (Geral, Ditado, Histórico,
Aparência), com os controles agrupados em linhas "rótulo … valor", salvos a cada mudança. A bandeja e o ditado não
mudam; da pílula, só as duas cores.

---

## 0. Constituição (gate — preencher ANTES de desenhar, reconferir DEPOIS)

As linhas do template são anteriores às ADR-08…13 e à ADR-11 (macOS); ficam como estão, anotadas, e as ADRs que
faltam vêm no fim.

| Decisão fixa | Esta feature respeita? | Nota |
| --- | --- | --- |
| ADR-01 — Electron + TypeScript estrito (CommonJS, `tsc`, sem bundler na Fase 1); outro runtime ou framework de interface exige ADR | sim | HTML, CSS e TypeScript sem framework, no renderer que já existe. Nada do Astryx nem de outro design system entra como pacote |
| ADR-02 — hook global com `uiohook-napi`, não `globalShortcut`; só a tecla configurada e o `Esc` são identificados | sim | Não toca o hook. Nenhum atalho novo |
| ADR-03 — inserção por clipboard + Ctrl+V via `SendInput` (`koffi`) | sim | Não toca a inserção |
| ADR-04 — Groq Whisper `large-v3-turbo`, áudio inteiro ao soltar | sim | Não toca a transcrição |
| ADR-05 — sem limpeza por IA na Fase 1; `Refiner` identidade | sim | Não toca o `Refiner` |
| ADR-06 — sem backend na Fase 1; o app não é distribuído com chave | sim | Nada de rede nem de chave |
| ADR-07 — sala limpa em relação ao Typeless | sim | Nada do estudo do Typeless é usado. Ver também a linha C7 |
| C1 Privacidade por padrão | sim | A aparência não é conteúdo: o log grava só os seis valores escolhidos, de listas fechadas (§6, §10) |
| C2 Nunca roubar o foco | sim | Nada abre sozinho. A pílula só recebe as duas cores dentro do `pill:state` que já recebe (FR-UI-65): nenhuma janela nova, nenhum `show`/`focus` a mais |
| C3 Nunca digitar lixo | sim | Nada é inserido |
| C4 Falha visível | sim | Falha ao salvar a aparência volta a tela ao que está em uso e mostra a mensagem (FR-UI-55) |
| C5 Provedores trocáveis | sim | Sem provedor |
| C6 Sem segredo em app distribuído | sim | Sem segredo. A chave da Groq só muda de lugar na tela (Geral), não de armazenamento (ADR-08) |
| C7 Sala limpa — "nada copiado do Typeless **ou de outro produto**" (SDD §1.5) | sim | A inspiração no Astryx (Meta) e no modal de configurações do Meta AI vale **só** para os três padrões que o brief nomeia: sub-navegação interna, linhas agrupadas "rótulo … valor >" com chevron e rótulo do grupo acima do card. Descritos aqui com palavras próprias; **nenhum** código, CSS, token, cor, ícone, texto, nome de componente ou asset deles; nenhuma dependência. Esta spec não consultou material da Meta além da descrição do brief e não reconstrói nada de memória. Ícones continuam da Lucide (ADR-13) e cores da Sálvia (`design-system`) |
| C8 Escopo da fase | sim | Não puxa nada de fase seguinte. Da pílula, só as duas cores (D13); posição, tamanho, opacidade e estilo ficam fora (§2). Entra na M2 (D10) |
| Windows primeiro — superada pela ADR-11 (Windows 10/11 x64 e macOS 13+ em Apple Silicon) | sim | Só CSS e IPC: o mesmo comportamento nas duas plataformas. Linux fica fora (§2) |
| Produto em pt-BR; todo texto de interface em `frontend/src/main/strings.ts` | sim | Rótulos da sub-navegação, dos grupos, das linhas e dos presets vêm de `strings.ts` por `app:get-strings` (FR-UI-62) |
| `SessionController` é o único dono do estado da sessão | sim | Toca `session.ts` só para juntar as cores da pílula ao `PillState` no `setPill`, por um leitor do `AppearanceSetting` em `SessionDeps` (§8); o estado da sessão e o dono dele não mudam. O `setPill` é o único que manda `pill:state` (conferido em `frontend/src/main`) |
| Código em `frontend/` é a fonte de fato; a feature rastreia ao PRD, ao SDD ou ao código | sim | Rastreia ao código e ao pedido do Victor (§3); o PRD não tem FR desta área |
| Nenhum segredo em doc, código novo ou diff | sim | — |
| Sem dependência, provedor ou serviço novo sem ADR | sim | Nenhum pacote. O chevron das linhas é um ícone Lucide (`chevron-right`), como o `chevron-down` que já está nas listas suspensas (`renderer/main-window/index.html:257`) |
| ADR-08 — chave da Groq no `safeStorage` | sim | O card da chave só muda de lugar (sub-página Geral); `groq-key:*` inalterados |
| ADR-09 — SQLite local pelo `node:sqlite` | sim | Não toca o banco; a retenção só muda de lugar (sub-página Histórico) |
| ADR-10 — empacotamento com `electron-builder` | sim | Sem asset nem módulo novo no pacote |
| ADR-11 — macOS como plataforma suportada | sim | Ver a linha "Windows primeiro" |
| ADR-12 — Inter embutida | sim | O tamanho do texto escala os tokens de tamanho; a família não muda |
| ADR-13 — ícones Lucide embutidos (**aceita** pelo Victor em 10/dez/2026) | sim | O chevron das linhas é Lucide (`chevron-right`), como os ícones que a janela já usa |
| design-system D3 (pílula opaca, FR-DS-05) e D14 (pílula grafite) | sim, revendo a D14 | A pílula continua opaca: nenhum preset tem transparência. A D14 deixa de ser a única cor e passa a ser o **padrão** (Grafite) entre quatro fundos, com o aval do Victor de 10/dez/2026 (D13); o registro na `design-system` entra na T7 (§16) |

**Violação exige justificativa:**

| O que fura | Por que é necessário | Alternativa rejeitada e por quê | Aval |
| --- | --- | --- | --- |
| Nenhuma | — | — | — |

> Os doze marcadores de esclarecimento (D1–D12) e o escopo da pílula (D13) foram decididos com o aval do Victor em
> 10/dez/2026 (§17). O gate ainda não fecha: falta o campo em `docs/DATABASE.md` e o contrato em `docs/API.md`
> (§17.1).

### 0.1 Diagramas obrigatórios

Feature com tela e com fluxo: os quatro diagramas estão no §7.1 (wireframe), §8.1 (sequência), §9.1 (ER) e §11.1
(fluxograma).

---

## 1. O problema, na tela

Do ponto de vista de quem abre a janela principal — para reler um ditado no Histórico, conferir a tecla ou mudar uma
preferência:

### 1.1 Uma cara só

A cor de destaque, os cantos, o tamanho do texto e os espaços são fixos. A cor de destaque é o verde-azulado da marca
(`--ts-accent`, `--ts-accent-fill` e `--ts-focus` em `frontend/src/renderer/tokens.css`: `#0d7a72` nos três no claro; no
escuro, desde a D14, `#45ccc0` como texto e o teal `#13a89e` como preenchimento e foco — desde 14/dez/2026, D15 da
`design-system`, `#08766f` no claro e `#20b2a7` como texto no escuro), os raios
são 6 e 10 px (`tokens.css:52-53`), a escala de texto vai de 12 a 24 px (`tokens.css:38-42`) e os espaços de 4 a 32 px
(`tokens.css:46-51`). Quem lê melhor com texto um pouco maior, ou prefere uma janela mais compacta, não tem o que
ajustar além do tema claro/escuro (`config.json` `theme`, FR-UI-39…42) e da escala do sistema.

A pílula também tem uma cor só: o fundo é o grafite `#28292b` nos dois temas (`--ts-pill-surface`, D14 da
`design-system`) e as barras e o ponto de gravação são o teal da marca (`--ts-recording` no bloco `.pill` de
`tokens.css`; `renderer/pill.css`, `.dot` e `.bars span`). A pílula só recebe do main o `PillState` pelo `pill:state`
(`shared/ipc.ts`, `PillState`; `renderer/pill.ts`, `api.onState`), e ele não tem nada de cor.

### 1.2 A densidade não é ajustável porque as medidas estão soltas no CSS

`main-window.css` declara-se "sem token próprio" e diz que "medidas de layout são valores simples desta janela"
(`frontend/src/renderer/main-window/main-window.css:2-5`). Contagem feita em 10/dez/2026 (comentários removidos, valores
`<número>px` não precedidos de letra, dígito ou hífen): **74 valores literais em px no `04ae6a6`, 78 na árvore com as
mudanças paralelas** — a T3 reconta no código de quando rodar. A maior parte não é densidade — ícones de 16 px (16 ocorrências), bordas
de 1 px e deslocamentos de 1–3 px —; o que é densidade são as alturas e larguras de controle (botões e campos de 36 px,
opções de 32 px, itens de 28 px e 34 px — ex.: `main-window.css:105`, `:149`, `:177`), o máximo de largura do conteúdo
(880 px) e o popup (280 px). Fonte e raio já vêm de tokens (`var(--ts-font-size-*)`, `var(--ts-radius-*)`), espaços
quase sempre (`var(--ts-space-*)`). Sem levar as alturas de controle para tokens, "densidade" não tem onde agir.

### 1.3 Configurações é uma coluna longa, com quatro jeitos de salvar

A seção é uma pilha de cinco cards (`renderer/main-window/index.html:217-364`): Chave da Groq, Preferências, Histórico,
Aparência e Iniciar com o Windows. Cada um salva de um jeito:

| Card | Como salva hoje | Origem |
| --- | --- | --- |
| Chave da Groq | botão "Salvar chave"; remover em dois passos | FR-UI-18, FR-UI-21 |
| Preferências (sete campos) | botão "Salvar preferências"; valem depois de reiniciar, com a faixa "Reiniciar agora" | FR-UI-28…32 |
| Guardar histórico | botão "Salvar" próprio; vale na hora | FR-UI-38 |
| Aparência (tema) | na hora, ao clicar ("Seguir o sistema") | FR-UI-40, FR-UI-42 |
| Iniciar com o Windows | na hora, ao mudar o interruptor | FR-UI-37 |

Com a aparência personalizável, o card Aparência ganharia seis controles, e a coluna fica mais longa. A T5 da
`distribuicao-windows-macos` ainda vai trazer a tela de permissões do macOS (PEND-011), e o Dicionário vem depois.

### 1.4 Problemas que existem independentes desta feature

- `--ts-on-accent` é também o texto do botão destrutivo sobre `--ts-error` (`main-window.css:428-433`; par conferido em
  `frontend/src/test/tokens.test.ts:354`). Qualquer mudança de acento que mexa no `--ts-on-accent` mexe no botão
  "Remover chave" e "Apagar tudo". Esta spec contorna (os presets nunca mudam o `--ts-on-accent` — FR-UI-45); separar um
  `--ts-on-error` seria trabalho da `design-system`, não daqui.
- O teste de tokens só lê blocos cujo seletor é exatamente `:root` (`tokens.test.ts:61`) e as cópias `data-theme`
  (`:177-185`) — e, desde a D14, o bloco `.pill` na árvore —: bloco com outro seletor passa sem conferência de contraste. É pré-requisito desta spec (T4).
- Nenhuma `PEND-` ou `RISK-` do SDD cobre isto hoje.

---

## 2. Objetivo e não-objetivos

**Objetivo:** a pessoa escolhe, em Configurações › Aparência, a cor de destaque, os cantos, o tamanho do texto e a
densidade da janela principal, e o fundo e a cor do áudio da pílula; a escolha vale na hora (a da pílula, no próximo
estado que ela mostra), fica no `config.json` e volta igual quando a janela ou o app reabrem — e Configurações passa a
ser quatro sub-páginas com controles em linhas agrupadas, salvos a cada mudança (menos a chave da Groq).

**No escopo, da pílula (D13):** **só cor** — o fundo (Grafite, Vermelho, Laranja, Azul) e a cor do áudio, que pinta as
barras e o ponto de gravação (Teal, Branco, Vermelho, Laranja, Azul), cada preset medido contra cada fundo (§8.2).

**Não-objetivos:**

- **Posição, tamanho, opacidade e estilo da pílula** — a pílula continua opaca (design-system D3, FR-DS-05) e com o
  mesmo desenho; a posição continua a de hoje (`pill.position`, em Ditado). A pílula carrega o mesmo `tokens.css`
  (`renderer/pill.html:10`), e por isso os quatro atributos da janela ficam só no `<html>` da janela principal e os
  dois da pílula só no elemento `.pill` (FR-UI-51, FR-UI-65).
- **Seletor de cor livre** (na janela ou na pílula) — com cor livre não há como garantir os pares de 4,5:1 e 3:1 do
  FR-DS-17 por teste; os presets existem para que cada um seja medido.
- **Pré-visualização da pílula em Configurações** — a linha mostra a cor escolhida (amostra e nome); a pílula de
  verdade aparece no próximo ditado.
- **Janela sem moldura ou botão de fechar próprio** — a moldura nativa segue o tema (FR-UI-34, FR-UI-39); trocar a
  moldura é outra decisão.
- **Linux** — continua planejado para depois (ADR-11).
- **Bandeja e marca** — o ícone da bandeja (glifo na cor da marca, `tokens.test.ts:404-419`) e a marca da barra lateral
  (`#13A89E` fixo no SVG, `index.html:22`; design-system D10) **não** seguem o acento escolhido.
- **Mudar o que as preferências fazem** — os sete campos, a chave, a retenção e o item de login continuam com as mesmas
  regras e canais; mudam de lugar, de desenho e de gatilho: salvam a cada mudança, sem botão, menos a chave (D6,
  FR-UI-64).
- **Animação na troca de aparência** — a revelação circular é só do botão de tema (FR-UI-41); a aparência troca direto.
- **Um design system novo** — tokens continuam em `tokens.css`, a paleta continua a Sálvia.

### 2.1 Produto — a quem serve e como se mede

| | |
| --- | --- |
| **Para quem** | Victor (dev multitarefa, Fase 1) e quem instala pelo Release público (D19 da `distribuicao-windows-macos`) |
| **Dor** | Pedido do Victor, sem frase registrada. Lido no código: a janela tem uma cara só (§1.1) e Configurações cresce como coluna única, com quatro modelos de salvar (§1.3) |
| **Elo do fluxo que fortalece** | **Pílula** (só a cor: fundo e áudio, D13) e a janela principal, onde a pessoa configura o ditado e relê o Histórico. Justificativa: o tamanho do texto é acessibilidade de leitura; as sub-páginas tornam as preferências do ditado (tecla, tempo, modelo) mais fáceis de achar; e a pessoa escolhe a cor da pílula que vê em todo ditado (pedido do Victor) |
| **Hipótese** | Acreditamos que poder ajustar texto, densidade e as cores da pílula e achar cada preferência numa sub-página faz a pessoa usar o app sem estranhar. Saberemos quando a escolha não-padrão se mantém por uma semana de uso (o `appearance_changed` não volta ao padrão). Não mexe em H1–H4 |
| **Como se mede** | Evento `appearance_changed` no `main.log` com os seis valores (listas fechadas, nunca conteúdo — C1). Não há telemetria: o número existe só no computador de cada pessoa |
| **Custo de não fazer** | Nada quebra. Texto e espaços seguem fixos, e Configurações vira uma coluna cada vez mais longa a cada spec que traz um card |
| **Alcance × esforço** | Toca toda abertura da janela principal e, pela cor, todo ditado (nada do fluxo do ditado muda). Esforço estimado em 5 a 7 dias, a maior parte na migração das medidas (T3) e no redesenho (T5); as cores da pílula (T6), cerca de um dia |

---

## 3. Rastreabilidade

| Origem | Referência |
| --- | --- |
| PRD | **Nenhum FR.** O PRD não tem área de aparência; FR-SET-01 (tela de configurações) é a origem mais próxima do redesenho. Prever linha no `CHANGELOG` e nota no SDD no mesmo trabalho |
| SDD | FR-DS-01, FR-DS-17, FR-DS-18 (§4.10); FR-UI-08…10, FR-UI-26…42 (§4.11); BR-012 (campo inválido cai no default com aviso); RISK-016 (cor não é o único sinal), RISK-040 (controles desenhados nos tokens); NFR-05 (CSP, preload mínimo) |
| Código atual | `shared/ipc.ts` (`PillState`), `main/session.ts` (`setPill`, que monta o `PillState` com `mode` e `sounds`), `renderer/pill.ts` (`api.onState`), `renderer/pill.css` (`.dot`, `.bars span`), bloco `.pill` de `renderer/tokens.css`; `main/config.ts:11-31` (`AppConfig`), `:75-130` (`normalizeConfig`; objetos conferidos inteiros em `:104-127`), `:143-145` (`withTheme`), `:206-234` (`ConfigWriter`); `main/theme-setting.ts:21-44`; `main/main-window-ipc.ts:22-25` (`hasExactKeys`), `:64-68` (`asThemeInput`), `:119-129` (remetente); `main/index.ts:130-138` (`ThemeSetting`), `:239-252` (`buildStatus`), `:357` (`handleWindow`), `:434-437` (`theme:set`); `shared/ipc.ts:39`, `:96-115`, `:250-260`; `preload/main-window.ts:45`; `renderer/main-window/main-window.ts:940-975` (`setDocumentTheme`, `applyTheme`, `persistTheme`), `:1042-1050` (abertura), `:230-232`, `:706`, `:793` (atalhos para Configurações); `renderer/tokens.css`; `renderer/main-window/index.html:217-364`; `main/settings.ts:87-100` (`mergeSettings` preserva campos desconhecidos) |
| Pedido do Victor | escopo de 10/dez/2026 (cabeçalho); respostas D1–D12 e o escopo das cores da pílula (D13), mesmo dia (§17) |
| Referência visual (não normativa) | Astryx (Meta) e o modal de configurações do Meta AI — só os três padrões do brief (§0, C7) |
| Estudo do Typeless | não usado |
| Milestone anterior | [`M2-app-com-interface`](../../milestones/M2-app-com-interface.md) — a `janela-principal` e a `design-system` vêm de lá |

---

## 4. Atores e permissões

| Ator | O que pode | Como o código confere |
| --- | --- | --- |
| usuário | escolhe a aparência e navega nas sub-páginas; pode editar o `config.json` à mão | `normalizeConfig` na abertura (FR-UI-43) |
| processo main | lê e grava o `config.json` pela fila única; guarda a aparência em uso; resolve a cor do áudio efetiva e a põe no `PillState` | `AppearanceSetting` (novo, sem `electron`); `ConfigWriter`; `effectivePillMeter` (§8.2) |
| renderer da janela principal | aplica os quatro atributos da janela no próprio `<html>`; pede `appearance:set` | `contextIsolation`, `sandbox`; remetente e payload conferidos no main (FR-UI-53) |
| preload da janela | expõe `setAppearance` em `window.touchSpeakerApp` | só repassa; não decide nada (`preload/main-window.ts`) |
| pílula | **só mostra** as duas cores que chegam no `PillState` (atributos no elemento `.pill`); não pede nem grava nada | não tem `appearance:set` no preload dela e o main recusa o remetente (FR-UI-33); o preload da pílula não muda (FR-UI-65) |

---

## 5. Requisitos funcionais

IDs `FR-UI-43…68`, provisórios (cabeçalho). Origem: "Brief" = escopo do Victor de 10/dez/2026; "D<n>" = decisão do
§17, com o aval do Victor do mesmo dia.

### 5.1 Dados e abertura

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-UI-43 | QUANDO o app lê o `config.json` O SISTEMA DEVE ler `appearance` (`accent`, `radius`, `fontScale`, `density`, `pillBackground`, `pillMeter`): ausente, ou com subchaves ausentes → o default de cada subchave ausente, sem aviso; objeto com as subchaves presentes todas válidas → os valores; `appearance` que não é objeto ou com qualquer subchave presente inválida → os seis defaults (D2) e `config_invalid_field` com `field: "appearance"`. O `version` continua `1` | Brief; D13; precedente de `transcription`, `pill` e `history` conferidos inteiros (`config.ts:104-127`); BR-012 | P1 |
| FR-UI-44 | QUANDO a janela principal carrega O SISTEMA DEVE receber a aparência em uso em `AppStatus.appearance` e pôr os quatro atributos da janela (`data-accent`, `data-radius`, `data-font-scale`, `data-density`) no `<html>` antes de mostrar o conteúdo, junto do tema (`main-window.ts:1042-1046`), sem pintar outra aparência antes | Brief; FR-UI-39 (mesma regra do tema) | P1 |

### 5.2 Tokens

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-UI-45 | QUANDO `data-accent` muda O SISTEMA DEVE trocar `--ts-accent`, `--ts-accent-fill` e `--ts-focus` da janela principal para os valores do preset **no tema em tela** — claro, escuro ou "Seguir o sistema" —, sem mudar `--ts-on-accent` (D1), os neutros, `--ts-error`, `--ts-notice`, `--ts-recording` e `--ts-secondary-*` | Brief; §1.4 (o `--ts-on-accent` é compartilhado) | P1 |
| FR-UI-46 | O SISTEMA DEVE manter, para cada preset de acento nos dois temas, todos os pares do FR-DS-17 que envolvem `--ts-accent`, `--ts-accent-fill` e `--ts-focus` (texto ≥ 4,5:1; foco ≥ 3:1), e falhar o `npm test` se um deles cair | Brief; FR-DS-17 | P1 |
| FR-UI-47 | QUANDO `data-radius` muda O SISTEMA DEVE redefinir `--ts-radius-sm` e `--ts-radius-md` da janela principal; `--ts-radius-pill` (D3) e os círculos (`50%`) não mudam, e nenhum raio derivado (`calc(var(--ts-radius-sm) ± 2px)`, `main-window.css:559`, `:638`) fica negativo | Brief | P2 |
| FR-UI-48 | QUANDO `data-font-scale` muda O SISTEMA DEVE redefinir os cinco `--ts-font-size-*` da janela principal pelo fator escolhido | Brief | P1 |
| FR-UI-49 | QUANDO `data-density` muda O SISTEMA DEVE redefinir os tokens de altura de controle criados pela T3 e os de espaço (`--ts-space-*`) na janela principal, com os valores do §8.2 | Brief; D5 | P2 |
| FR-UI-50 | ENQUANTO os seis campos estão no default O SISTEMA DEVE desenhar a janela principal e a pílula iguais a antes desta spec — a migração das medidas literais para tokens (T3) não muda nenhum pixel | Brief (T3); rollout (§15) | P1 |
| FR-UI-51 | O SISTEMA DEVE aplicar `accent`, `radius`, `fontScale` e `density` só à janela principal, e `pillBackground` e `pillMeter` só à pílula; o ícone da bandeja e a marca da barra lateral não mudam com nenhum valor de `appearance` | Brief; D13; design-system D10, D12 | P1 |

### 5.3 Gravar e voltar atrás

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-UI-52 | QUANDO a pessoa muda um controle da sub-página Aparência O SISTEMA DEVE mostrar o novo valor na hora (síncrono: o atributo no `<html>`, nos quatro da janela; o valor e a amostra na linha, nos dois da pílula) e chamar `appearance:set` com os seis campos, sem botão "Salvar" | Brief ("UI otimista com rollback"); FR-UI-40; D6 | P1 |
| FR-UI-53 | QUANDO chega `appearance:set` O SISTEMA DEVE aceitá-lo só da janela principal aberta (FR-UI-33) e só com exatamente `accent`, `radius`, `fontScale`, `density`, `pillBackground` e `pillMeter`, cada um da sua lista fechada; SE não ENTÃO O SISTEMA DEVE descartá-lo, registrar `ipc_rejected` com o canal e não tocar no `config.json` | Brief; D13; FR-UI-33; `asThemeInput` | P1 |
| FR-UI-54 | QUANDO o payload é válido O SISTEMA DEVE gravar pela fila única trocando só as seis subchaves de `appearance` — outras chaves dentro de `appearance`, os outros campos, os desconhecidos e o `version` ficam — e, só depois de gravar, passar a usar o valor, responder `{ ok: true, appearance }` e registrar `appearance_changed` com os seis valores | Brief ("write-then-apply"); FR-UI-40, FR-HIST-31 | P1 |
| FR-UI-55 | SE a gravação falhar (inclusive `config.json` que não é objeto JSON) ENTÃO O SISTEMA DEVE manter a aparência em uso, responder `{ ok: false, code: 'write_failed', appearance }` com a aparência em uso, registrar `appearance_write_failed` com `name`, e a tela DEVE voltar à aparência devolvida e mostrar a mensagem de falha na região de status da sub-página, anunciada ao leitor de tela | Brief; FR-UI-40; C4 | P1 |
| FR-UI-56 | QUANDO a pessoa faz outra mudança antes da resposta da anterior O SISTEMA DEVE considerar só a resposta do pedido mais recente; resposta de pedido antigo é ignorada. SE o pedido for rejeitado sem resposta (`ipc_rejected`) ENTÃO a tela volta à aparência que estava antes desse pedido e mostra a mesma mensagem da FR-UI-55. Um `app:status` que chega no meio não muda a aparência na tela enquanto há pedido pendente | Brief; `persistTheme` (`main-window.ts:957-975`) | P2 |

### 5.4 Configurações em sub-páginas

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-UI-57 | QUANDO Configurações é mostrada O SISTEMA DEVE exibir uma sub-navegação com Geral, Ditado, Histórico e Aparência e uma sub-página por vez, sem mudar de endereço, com o item atual em `aria-current="page"`, operável com Tab, Enter e Espaço | Brief; FR-UI-09 | P1 |
| FR-UI-58 | QUANDO a pessoa escolhe Configurações na barra lateral (ou chega por qualquer entrada que não seja a da FR-UI-59 nem a da FR-UI-60) O SISTEMA DEVE abrir sempre a sub-página Geral, não a última vista | Brief; D8 | P2 |
| FR-UI-59 | QUANDO a janela abre na primeira execução sem chave (FR-UI-35, `#settings`) ou a pessoa escolhe "Configurar chave" no Início O SISTEMA DEVE abrir Configurações › Geral, que tem a chave da Groq (D7), com o foco no campo da chave | FR-UI-12, FR-UI-35 (`main-window.ts:230-232`, `:1048-1050`); D7, D8 | P1 |
| FR-UI-60 | QUANDO a pessoa escolhe "Abrir Configurações" no Histórico ou no card "Ditados recentes" (histórico desligado ou indisponível) O SISTEMA DEVE abrir Configurações › Histórico | FR-HIST-25 (`main-window.ts:706`, `:793`) | P1 |
| FR-UI-61 | QUANDO uma sub-página é mostrada O SISTEMA DEVE agrupar os controles em cards, com o rótulo do grupo acima do card e cada controle numa linha "rótulo … valor atual", com chevron à direita quando a linha abre uma escolha; a escolha abre no lugar, na lista suspensa personalizável de hoje (o chevron no lugar da seta), sem tela de detalhe | Brief; D9 | P1 |
| FR-UI-62 | QUANDO a sub-página Aparência é mostrada O SISTEMA DEVE exibir, no grupo da janela, a cor de destaque, os cantos, o tamanho do texto e a densidade e, no grupo da pílula, o fundo da pílula e a cor do áudio — cada um com o valor em uso, amostra de cor nos quatro de cor, e nomes vindos de `strings.ts` | Brief; D7, D12, D13; FR-UI-10 | P1 |
| FR-UI-63 | QUANDO a sub-página Geral é mostrada O SISTEMA DEVE exibir a chave da Groq (FR-UI-18…21, inalterados), "Iniciar com o Windows" (FR-UI-36, FR-UI-37) e o tema do app com "Seguir o sistema" (o card da FR-UI-42, que muda para cá); a sub-página Ditado, os sete campos da FR-UI-26, o microfone só para leitura (FR-UI-27) e a faixa de reinício (FR-UI-31); a sub-página Histórico, "Guardar histórico por" (FR-UI-38) | D7 | P1 |
| FR-UI-64 | QUANDO a pessoa confirma a mudança de um controle de Geral, Ditado ou Histórico — escolha numa lista, rádio, caixa ou interruptor; nos campos de texto e número, o evento `change` (sair do campo ou Enter) — O SISTEMA DEVE salvar na hora pelo canal que já existe, sem botão: `settings:save` com os sete valores da tela (validação da FR-UI-28 inalterada: um inválido recusa a gravação inteira e marca o campo; a faixa de reinício da FR-UI-31 continua), `history:set-retention` (efeito imediato com purga e a mensagem "{N} ditados mais antigos foram apagados", FR-HIST-20; encurtar o prazo pede confirmação antes, FR-UI-68) e `login-item:set` (FR-UI-37); SE a gravação falhar ENTÃO o controle volta ao valor salvo e a sub-página mostra a mensagem de falha de hoje (FR-UI-30, FR-HIST-21, FR-UI-37); só a resposta do pedido mais recente de cada canal vale (regra da FR-UI-56). **A chave da Groq continua com o botão "Salvar chave"** e a remoção em dois passos (FR-UI-18, FR-UI-21) | D6 | P1 |
| FR-UI-68 | QUANDO a pessoa escolhe em "Guardar histórico por" um prazo menor que o salvo (inclusive de "Para sempre" para um prazo) O SISTEMA DEVE pedir confirmação antes de gravar, dizendo que os ditados mais antigos que o novo prazo serão apagados; SE a pessoa confirmar ENTÃO grava por `history:set-retention` como na FR-UI-64 (purga imediata e a mensagem da FR-HIST-20); SE cancelar ENTÃO o controle volta ao valor salvo e nada é gravado nem apagado. Aumentar o prazo ou escolher "Para sempre" salva sem confirmação | D6; RISK-novo-8 (aval do Victor 10/dez/2026) | P1 |

### 5.4.1 Cores da pílula (D13)

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-UI-65 | QUANDO o main manda um `pill:state` O SISTEMA DEVE pôr nele `pillAppearance` — `{ background, meter }`, com o fundo em uso e a cor do áudio **efetiva** (FR-UI-67) — lido do `AppearanceSetting` no momento do envio, e a pílula DEVE pôr `data-pill-bg` e `data-pill-meter` no elemento `.pill` antes de mostrar o estado; a escolha vale no próximo `pill:state`, sem reiniciar e sem canal novo (o preload da pílula não muda) | D13; `session.ts` (`setPill`); `pill.ts` (`api.onState`) | P1 |
| FR-UI-66 | QUANDO `data-pill-bg` muda O SISTEMA DEVE trocar, só dentro da pílula, `--ts-pill-surface`, `--ts-pill-border` e os tokens de texto e estado da pílula que o preset pedir (§8.2), mantendo a pílula opaca; e DEVE manter, para cada fundo, texto, texto secundário, erro e aviso ≥ 4,5:1 e o "transcrevendo" (`--ts-working`) ≥ 3:1 sobre o fundo, falhando o `npm test` se um deles cair | D13; FR-DS-05, FR-DS-17 | P1 |
| FR-UI-67 | QUANDO `data-pill-meter` muda O SISTEMA DEVE pintar as barras e o ponto de gravação (`--ts-recording` dentro da pílula) com o preset; a cor efetiva é a escolhida, **SALVO** se ela tiver menos de 3:1 contra o fundo escolhido ou o mesmo nome do fundo (Vermelho sobre Vermelho, Laranja sobre Laranja, Azul sobre Azul) — ENTÃO é Branco; o `config.json` guarda a escolha da pessoa (ela volta se o fundo mudar), a linha "Cor do áudio" mostra o aviso de que, sobre esse fundo, o áudio fica branco, e o `npm test` confere cada par fundo × cor efetiva ≥ 3:1 e a tabela de substituição | D13; FR-DS-17; RISK-016 | P1 |

O botão de tema da barra lateral fica (FR-UI-40, FR-UI-41 aprovados).

### 5.5 FR aprovados que esta spec revê

| FR | O que muda |
| --- | --- |
| FR-UI-26, FR-UI-28, FR-UI-31 | os sete campos saem do card "Preferências" e vão para linhas agrupadas na sub-página Ditado (D7); o botão "Salvar preferências" sai: cada mudança salva sozinha (FR-UI-64, D6); validação, `invalid_field` e a faixa de reinício continuam |
| FR-UI-35 | a primeira execução abre Configurações › Geral, com o foco no campo da chave (FR-UI-59) |
| FR-UI-36 | o interruptor vai para a sub-página Geral (D7); o modelo dele (na hora) já era o da D6 |
| FR-UI-38 | a retenção vai para a sub-página Histórico; o botão próprio sai e a escolha salva sozinha, com o efeito imediato e a purga da FR-HIST-20; encurtar o prazo pede confirmação antes (D6, FR-UI-64, FR-UI-68; RISK-novo-8) |
| FR-UI-42 | o card "Aparência" (tema e "Seguir o sistema") vai para a sub-página Geral (D7); a sub-página Aparência fica com os quatro controles da janela e os dois da pílula (FR-UI-62) |

> **Revisto pela spec [`pontuacao-por-voz`](pontuacao-por-voz.md) §5.3 (aval do Victor em 13/dez/2026; no código no mesmo dia):** FR-UI-63 e FR-UI-64 — a sub-página Ditado ganha o interruptor "Comandos de pontuação" (FR-DICT-30), e o `settings:save` leva **oito** valores, com as oito chaves exatas (os sete de antes e `voiceCommands`). Onde esta spec diz "sete campos" ou "sete chaves", leia-se oito a partir dessa data.

> **Revisto pela spec [`primeira-execucao`](primeira-execucao.md) §19 (aval do Victor em 14/dez/2026; no código no mesmo dia):** FR-UI-59 — a entrada "primeira execução sem chave (`#settings`)" deixa de existir: a primeira execução abre o guia (`#onboarding`, FR-UI-99), cujo passo 2 mostra o mesmo card da chave; "Configurar chave" no Início continua abrindo Geral com o foco no campo da chave. O critério 18 vale só para "Configurar chave".

### 5.6 Casos de borda

- **Acento × tema:** o preset vale nos três modos de tema — claro escolhido, escuro escolhido e "Seguir o sistema",
  inclusive quando o Windows troca de modo com a janela aberta (FR-UI-45; desenho no §8).
- **`config.json` com `appearance` inválido** (preset que não existe, `fontScale: 300`, `appearance: "azul"`): os
  seis defaults e `config_invalid_field` `field: "appearance"`; o arquivo não é corrigido no disco (BR-012).
- **Preset removido numa versão futura:** vira valor inválido → os seis defaults com aviso (mesma regra).
- **Voltar para uma versão anterior do app:** o `normalizeConfig` antigo ignora `appearance`, e os gravadores antigos
  preservam campo desconhecido (`mergeSettings`, `main/settings.ts:87-100`; `withTheme` e `withRetention` espalham o
  objeto) — a escolha sobrevive ao rollback.
- **`settings:save` com `appearance`:** chave a mais → `ipc_rejected`, como hoje (sete chaves exatas,
  `main-window-ipc.ts:54-61`).
- **Disco cheio ou `config.json` somente leitura:** FR-UI-55.
- **Cliques rápidos** em vários presets: FR-UI-56.
- **Janela fechada com pedido pendente:** o main termina a gravação; a próxima abertura lê o `AppStatus`.
- **Escala do Windows em 200% + texto maior + densidade folgada no tamanho mínimo (760 × 520):** NFR de layout (§6).
- **Alto contraste do Windows (forced-colors):** o sistema substitui as cores; o acento some, e é esperado (V-AP-9).
- **Movimento reduzido:** nada a fazer — a troca de aparência já não anima.
- **Pílula na tela quando a pessoa troca a cor dela:** a pílula muda no próximo `pill:state` (por exemplo, de
  "ouvindo" para "transcrevendo"); o estado que já está na tela não é reenviado só pela cor (FR-UI-65).
- **Pílula com valor desconhecido no `PillState`** (não acontece com o main e a pílula do mesmo pacote): nenhum bloco de
  `tokens.css` casa com o atributo, e ela fica em Grafite e Teal.
- **Cor do áudio que não passa sobre o fundo** (Teal, Vermelho ou Azul sobre Laranja) ou de mesmo nome do fundo: o
  áudio fica Branco e a linha avisa; trocar o fundo devolve a cor escolhida (FR-UI-67).
- **Fundo Vermelho e a mensagem de erro:** o erro da pílula continua com o glifo e o texto (RISK-016); sobre o fundo
  Vermelho, o texto de erro usa o tom claro do preset (§8.2), e o erro não depende só da cor.
- **Alto contraste do Windows na pílula:** o sistema substitui as cores, como na janela (V-AP-9).
- **Retenção encurtada por engano** (auto-salvar): nada é gravado nem apagado antes da confirmação; cancelar volta ao
  prazo salvo; confirmada, a purga é imediata, como já é hoje ao salvar (FR-HIST-20, FR-UI-68); RISK-novo-8.
- **Campo de número ou texto inválido em Ditado** (auto-salvar): a gravação dos sete é recusada, o campo fica marcado e
  nada é gravado até ele ser corrigido (FR-UI-28, FR-UI-64).
- Casos do template sem relação (tecla acidental, foco na transcrição, microfone, rede, clipboard, admin, duas telas
  para a pílula, `.env`, limite de 5 min, `Esc`): **fora de escopo** — a feature não toca o fluxo do ditado, só a cor
  da pílula.

---

## 6. Requisitos não-funcionais

| Categoria | Requisito (com limiar) | Como se verifica |
| --- | --- | --- |
| Performance / latência | a troca aparece na tela em ≤ 100 ms do clique (atributo síncrono, sem esperar o main); a resposta do `appearance:set` em ≤ 500 ms com disco local (D11, aval do Victor 10/dez/2026). Na pílula, nenhuma mensagem nem espera a mais: as cores vão no mesmo `pill:state` e os atributos entram no mesmo quadro do estado | DevTools da janela (Performance), 10 trocas — V-AP-2; TEST-novo-6 (a cor vai no `PillState`) |
| Consumo em repouso | NFR-03 inalterado: com a janela fechada, nada desta feature fica em memória além de seis valores no `AppearanceSetting` | V-AP-10 (mesma medida do VJ5) |
| Privacidade (C1) | o log grava só os seis valores (strings e número de listas fechadas) e o `name` do erro | TEST-novo-2; leitura do `main.log` no V-AP-11 |
| Segurança Electron | CSP da janela e da pílula intactas: a aparência é feita por atributos e blocos em `tokens.css`, sem estilo inline nem `insertCSS`; o preload da janela ganha só `setAppearance`, o da pílula nada; payload validado no main (NFR-05) | TEST-novo-3; TEST-005 (CSP); V-AP-6 |
| Foco (C2) | a pílula continua sem foco: a cor vai no `pill:state` que ela já recebe, sem `show`, `focus` nem janela nova | TEST-novo-6; V-AP-12 |
| Acessibilidade | anel de foco ≥ 3:1 e texto de acento ≥ 4,5:1 em todo preset e tema (FR-UI-46); na pílula, texto ≥ 4,5:1 e áudio e "transcrevendo" ≥ 3:1 em todo fundo e em toda cor efetiva (FR-UI-66, FR-UI-67); sub-navegação com `aria-current` e teclado; cor nunca é o único sinal (RISK-016) — o preset escolhido também aparece por texto e visto | TEST-novo-4; V-AP-8, V-AP-9, V-AP-12 |
| Layout | com o maior tamanho de texto e a densidade mais folgada, escala do Windows em 200% e a janela no mínimo (760 × 520), nenhuma rolagem horizontal e nenhum texto cortado na barra lateral nem na sub-navegação (mesma meta do VJ18) | V-AP-4 |
| Legibilidade | nenhum tamanho de texto abaixo de 12 px em nenhum fator (D4: só 100, 112 e 125%) | TEST-novo-4 (valor dos tokens) |
| Observabilidade | `appearance_changed` (`accent`, `radius`, `fontScale`, `density`, `pillBackground`, `pillMeter`) e `appearance_write_failed` (`name`); `ipc_rejected` com `channel: "appearance:set"` | TEST-novo-2; V-AP-11 |
| Degradação | falha ao gravar → a tela volta ao que está em uso, com mensagem (FR-UI-55); `config.json` inválido → defaults, app abre (FR-UI-43) | TEST-novo-1, TEST-novo-2; V-AP-6, V-AP-7 |
| i18n | N/A — produto em pt-BR; textos em `strings.ts` | — |
| Fuso horário | N/A — nada de data ou hora | — |

---

## 7. Telas e estados

**Onde monta:** janela principal — `frontend/src/renderer/main-window/index.html` (seção `settings`),
`main-window.ts`, `main-window.css`; tokens em `frontend/src/renderer/tokens.css`. Na pílula, só os dois atributos de
cor no elemento `.pill` (`renderer/pill.ts`) e os blocos `.pill[data-pill-…]` em `tokens.css`.
**Onde NÃO aparece:** bandeja, menu da bandeja, Início, Histórico e Dicionário (estes três só ganham a aparência
escolhida, não controles). A pílula não ganha controle nenhum: só mostra as duas cores.

| Estado da sub-página Aparência | O que aparece |
| --- | --- |
| normal | dois grupos, "Janela" e "Pílula", com o valor em uso de cada controle (amostra de cor nos de cor) |
| mudando | o valor novo já na tela (otimista); nada bloqueia |
| falha ao salvar | a tela volta ao valor em uso e a região de status mostra a mensagem de falha (`role="status"`) |
| cor do áudio substituída | a linha "Cor do áudio" mostra a escolha e, abaixo, o aviso de que sobre esse fundo o áudio fica branco (FR-UI-67) |
| `config.json` inválido na abertura | os defaults, sem aviso na tela (o aviso fica no log, como em todo campo — BR-012) |

| Estado de Geral, Ditado e Histórico | O que aparece |
| --- | --- |
| normal | linhas com o valor salvo; sem botão "Salvar", menos o "Salvar chave" (FR-UI-64) |
| salvando | o valor novo na tela; nada bloqueia |
| campo inválido (Ditado) | o campo marcado com a mensagem de hoje; nada gravado (FR-UI-28) |
| falha ao salvar | o controle volta ao valor salvo e a mensagem de falha de hoje aparece (FR-UI-30, FR-HIST-21, FR-UI-37) |
| reinício pendente (Ditado) | a faixa "Reiniciar agora" (FR-UI-31) |

**Interação:** mouse e teclado. Sub-navegação por botões; cada linha com escolha abre no lugar a lista suspensa
personalizável de hoje, com o chevron no lugar da seta (D9); rádio, caixa e interruptor ficam como são. O foco nunca
sai da janela por causa desta feature.

### 7.1 Wireframe — diagrama 1 de 4

Baixa fidelidade: caixa, rótulo e hierarquia. Cor, raio, fonte e espaço vêm dos tokens. `>` = chevron (Lucide). Os
valores mostrados são os defaults (D2); a distribuição dos cards segue a D7.

**Configurações › Aparência (estado principal):**

```text
┌─ Touch Speaker ───────────────────────────────────────────────────────── _  □  × ┐
│┌──────────────┐┌───────────────────────────────────────────────────────────────┐│
││ Touch Speaker││ Configurações                                                 ││
││              ││ ┌──────────┐                                                  ││
││  Início      ││ │ Geral    │  JANELA                                          ││
││  Histórico   ││ │ Ditado   │  ┌─────────────────────────────────────────────┐ ││
││  Dicionário  ││ │ Histórico│  │ Cor de destaque          ● Teal          >  │ ││
││    em breve  ││ │▌Aparência│  │─────────────────────────────────────────────│ ││
││              ││ └──────────┘  │ Cantos                     Padrão        >  │ ││
││              ││               │─────────────────────────────────────────────│ ││
││              ││               │ Tamanho do texto           100%          >  │ ││
││              ││               │─────────────────────────────────────────────│ ││
││              ││               │ Densidade                  Confortável   >  │ ││
││              ││               └─────────────────────────────────────────────┘ ││
││              ││               PÍLULA                                          ││
││              ││               ┌─────────────────────────────────────────────┐ ││
││              ││               │ Fundo da pílula          ● Grafite       >  │ ││
││              ││               │─────────────────────────────────────────────│ ││
││ ──────────── ││               │ Cor do áudio             ● Teal          >  │ ││
││ ▌Configuraçõe││               └─────────────────────────────────────────────┘ ││
││   [sol/lua]  ││               <região de status>                              ││
│└──────────────┘└───────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────────────────────┘
```

**Falha ao salvar (o estado mais fácil de esquecer):**

```text
│               ┌─────────────────────────────────────────────┐ │
│               │ Cor de destaque      ● VALOR_EM_USO      >  │ │   (voltou)
│               └─────────────────────────────────────────────┘ │
│               [!] Não foi possível salvar a aparência         │   (role="status")
```

**Cor do áudio substituída (fundo Laranja, áudio Teal escolhido — FR-UI-67):**

```text
│               ┌─────────────────────────────────────────────┐ │
│               │ Fundo da pílula          ● Laranja       >  │ │
│               │─────────────────────────────────────────────│ │
│               │ Cor do áudio             ● Teal          >  │ │
│               │   Sobre este fundo, o áudio fica branco.    │ │
│               └─────────────────────────────────────────────┘ │
```

**Configurações › Geral, aberta pela primeira execução ou por "Configurar chave" (FR-UI-59, FR-UI-63):**

```text
│ ┌──────────┐  CHAVE DA GROQ                                    │
│ │▌Geral    │  ┌─────────────────────────────────────────────┐  │
│ │ Ditado   │  │ Estado                    Falta a chave     │  │
│ │ Histórico│  │ [ |foco aqui••••••••••• ]  [ Salvar chave ] │  │
│ │ Aparência│  └─────────────────────────────────────────────┘  │
│ └──────────┘  SISTEMA                                          │
│               ┌─────────────────────────────────────────────┐  │
│               │ Iniciar com o Windows                 [==o] │  │
│               │─────────────────────────────────────────────│  │
│               │ Tema                   Seguindo o sistema > │  │
│               │ [ Seguir o sistema ]                        │  │
│               └─────────────────────────────────────────────┘  │
```

Com o maior tamanho de texto, a densidade mais folgada e a janela no mínimo, a sub-navegação pode subir para cima do
conteúdo, em linha, como o rótulo que já sobe abaixo de 860 px (`docs/DESIGN.md` §6.5) — a regra exata sai na T5 e é
conferida no V-AP-4. Com duas telas, o layout é o mesmo.

---

## 8. Arquitetura — onde isso encaixa

**Lados envolvidos:** main (`config.ts`, `appearance-setting.ts` novo, `main-window-ipc.ts`, `index.ts`, `strings.ts`,
`session.ts`), preload da janela (`preload/main-window.ts`), renderer da janela (`main-window.ts`, `index.html`,
`main-window.css`, `global.d.ts`), renderer da pílula (`renderer/pill.ts`), tokens (`renderer/tokens.css`), tipos
(`shared/ipc.ts`, `shared/appearance.ts` novo). Canal novo mexe nos três lugares que o review mantém em sincronia:
`shared/ipc.ts`, `preload/main-window.ts` e `renderer/main-window/global.d.ts`. O preload da pílula (`preload/pill.ts`)
**não** muda: o `pill:state` já existe e só o payload cresce.

**Componente novo ou existente?** Novo e pequeno: `AppearanceSetting`, no molde do `ThemeSetting`
(`main/theme-setting.ts:21-44`), sem o `apply` nativo — o main só guarda o valor em uso, grava e responde; quem aplica é o
renderer (a janela, e a pílula pelo `PillState`). Os tipos, listas, o guarda `isAppearance` e a função pura
`effectivePillMeter(background, meter)` (§8.2) ficam em `shared/appearance.ts`, como `shared/theme.ts`; o renderer da
janela (script clássico, não importa) espelha as listas e a tabela de substituição, e um teste compara as cópias
(TEST-novo-5, como o `resolveTheme` espelhado hoje).

**Lógica pura ou presa ao Electron?** Pura: `normalizeConfig`, `withAppearance`, `asAppearanceInput`,
`effectivePillMeter` e `AppearanceSetting` sem `import 'electron'`, testáveis com `node:test`.

**Provedor externo?** Nenhum.

**Estado:** a aparência em uso é do `AppearanceSetting` (main); a janela só mostra e pede; a pílula só mostra. A sessão
de ditado não guarda cor: o `SessionController` ganha em `SessionDeps` um leitor opcional `pillAppearance: () =>
PillAppearance`, ligado ao `AppearanceSetting` em `index.ts`, e o `setPill` (`session.ts`, que hoje junta `mode` e
`sounds` ao estado) junta também o resultado dele a cada envio. Sem o leitor (testes antigos), vai o default.

**Configuração:** campo novo `appearance` no `config.json` (§9), default no `defaultConfig`, validação no
`normalizeConfig`, gravação por `withAppearance` dentro do `ConfigWriter.update`.

**CSS — como o acento fica separado do tema.** Os blocos de tema (`:root`, `@media (prefers-color-scheme: dark)` e
`:root[data-theme]`, `tokens.css:69-168`) e um bloco `:root[data-accent]` têm a mesma especificidade, e "Seguir o
sistema" não tem `data-theme`: sobrepor `--ts-accent` direto obrigaria uma matriz de seletores por preset × modo de
tema. O desenho evita a matriz com **uma indireção**:

1. Primitivos do acento por tema — para o claro, `--ts-accent-text-light`, `--ts-accent-fill-light` e
   `--ts-accent-focus-light`; para o escuro, os três `-dark` —, com os valores de hoje no `:root` de primitivos. São
   três por tema porque, desde a D14, o escuro já usa um valor como texto (`#45ccc0`) e outro como preenchimento e foco
   (`#13a89e`); um preset pode repetir o mesmo valor nos três.
2. Os blocos de tema claro passam a dizer `--ts-accent: var(--ts-accent-text-light)`,
   `--ts-accent-fill: var(--ts-accent-fill-light)` e `--ts-focus: var(--ts-accent-focus-light)`; os de tema escuro, os
   `-dark`. `--ts-on-accent` continua literal por tema (D1: nenhum preset o muda).
3. Cada preset é um bloco `:root[data-accent='ID']` que só redefine esses seis primitivos. Como a variável é resolvida
   no `<html>`, o tema em tela escolhe quais valem — nos três modos, sem seletor combinado. O preset `teal` é o `:root`
   de primitivos (não precisa de bloco).
4. `data-radius`, `data-font-scale` e `data-density` são blocos `:root[data-…='ID']` que redefinem tokens não-cor
   (`--ts-radius-sm/md`; os cinco `--ts-font-size-*`; `--ts-space-*` e os tokens de altura de controle da T3). Não
   dependem do tema. Os defaults (`padrao`, `100`, `confortavel`) são o `:root` de hoje.
5. Tudo em `tokens.css` — o `main-window.css` e o `pill.css` não podem ter cor nem token próprio (FR-DS-01, FR-DS-18; o
   teste proíbe hex no CSS das janelas). Os quatro atributos da janela só são postos pelo script da janela principal no
   `<html>` dela; a pílula, que carrega o mesmo `tokens.css`, nunca os recebe (FR-UI-51).
6. **Pílula:** blocos `.pill[data-pill-bg='ID']` redefinem, no elemento, `--ts-pill-surface`, `--ts-pill-border` e os
   tokens de texto e estado que o fundo pede (§8.2); blocos `.pill[data-pill-meter='ID']` redefinem `--ts-recording`
   (que pinta `.dot` e `.bars span`, `pill.css`). Grafite e Teal são o bloco `.pill` de hoje. Como `.pill[…]` é mais
   específico que `.pill`, o preset vence; o tema da janela não entra (a pílula já usa os tokens do escuro dentro dela,
   D14). A substituição por Branco não é CSS: o main manda a cor **efetiva** (FR-UI-67), e o CSS só tem um bloco por
   preset.

```text
abertura: config.json → normalizeConfig → AppearanceSetting(inUse) → AppStatus.appearance
        → janela: data-theme + data-accent/radius/font-scale/density no <html> → #app visível
mudança:  clique → data-* no <html> e valor na linha (na hora) → setAppearance → appearance:set → handleWindow
        → asAppearanceInput → ConfigWriter.update(withAppearance) → inUse = novo → { ok, appearance }
        → falha: { ok: false, write_failed, appearance em uso } → janela volta → mensagem
pílula:   SessionController.setPill → PillState { …, pillAppearance: { background, meter: effectivePillMeter(…) } }
        → pill:state → pill.ts: data-pill-bg e data-pill-meter no .pill, junto do estado → tokens.css pinta
```

### 8.1 UML de sequência — diagrama 2 de 4

```mermaid
sequenceDiagram
    actor U as Pessoa
    participant R as Janela principal (renderer)
    participant P as Preload
    participant M as Main (handleWindow + AppearanceSetting)
    participant W as ConfigWriter + config.json
    participant L as main.log
    participant S as SessionController
    participant Q as Pilula (renderer)

    Note over M,W: Abertura do app
    W->>M: normalizeConfig le appearance
    alt appearance invalido
        M->>L: config_invalid_field field appearance
        M->>M: inUse = seis defaults
    else valido ou ausente
        M->>M: inUse = valores ou defaults
    end
    R->>P: getStatus
    P->>M: app:get-status
    M-->>R: AppStatus com theme e appearance
    R->>R: data-theme e os quatro data-* da janela no html, depois mostra o conteudo

    Note over U,R: Mudanca em Configuracoes - Aparencia
    U->>R: escolhe outro preset
    R->>R: data-* novo no html ou valor novo na linha da pilula (otimista)
    R->>P: setAppearance(seis campos)
    P->>M: appearance:set
    alt remetente ou payload invalido
        M->>L: ipc_rejected channel appearance:set
        M-->>R: promessa rejeitada
        R->>R: volta ao valor de antes do pedido e mostra a falha
    else payload valido
        M->>W: update(withAppearance)
        alt gravacao falhou
            W-->>M: write_failed
            M->>L: appearance_write_failed name
            M-->>R: ok false, appearance em uso
            R->>R: volta ao valor devolvido e mostra a falha
        else gravou
            W-->>M: ok
            M->>M: inUse = novo
            M->>L: appearance_changed com os seis valores
            M-->>R: ok true, appearance
            R->>R: so a resposta do pedido mais recente vale
        end
    end

    Note over S,Q: Proximo estado da pilula (ditado)
    S->>M: pillAppearance()
    M-->>S: fundo em uso e cor do audio efetiva
    S->>Q: pill:state com pillAppearance
    Q->>Q: data-pill-bg e data-pill-meter no .pill, junto do estado
```

### 8.2 Valores dos presets — derivados, verificados por contraste

Escolhidos em 10/dez/2026 pela orquestração (D1, D3, D4, D5, D13, com o aval do Victor ao método: "aceito todas as suas
sugestões") e **verificados por contraste** (WCAG 2.x, a mesma fórmula do `contrastRatio` de `shared/palette.ts`,
conferida contra os valores de referência do `tokens.test.ts`: `#222222` sobre `#f4f1eb` = 14,11; `#7aa05a` sobre branco
= 2,9985) contra os neutros da D13/D14 que estão em `tokens.css` em 10/dez/2026: claro — `--ts-bg`, `--ts-surface` e
`--ts-card` `#ffffff`, `--ts-hover` `#f4f4f5`, `--ts-on-accent` `#ffffff`; escuro — `--ts-bg` e `--ts-surface` `#28292b`,
`--ts-card` `#424345`, `--ts-hover` `#464749`, `--ts-on-accent` `#222222`. O TEST-novo-4 refaz cada conta no `npm test`
(RISK-novo-3); se a paleta neutra mudar antes da T4, os valores são refeitos pelo mesmo método.

> **Revisto em 14/dez/2026 (D15 da `design-system`, redesign do Victor).** Os neutros mudaram: claro — `--ts-bg`
> `#fafafa`, `--ts-surface` e `--ts-card` `#ffffff`, `--ts-hover` `#f4f4f5`, texto `#28292b`; escuro — `--ts-bg`
> `#18181b`, `--ts-surface` `#222225`, `--ts-card` `#2c2d30`, `--ts-hover` `#35363a`, texto `#f5f5f5`. Só o **Teal**
> mudou de valor (linhas abaixo); os outros seis presets de acento e os quatro fundos da pílula passam sem mudança
> sobre os fundos novos — os mínimos das linhas deles são os de 10/dez/2026, e o TEST-novo-4 refaz cada conta no
> `npm test`. Desde a D15 o hover do botão principal é `--ts-accent-hover` (o preenchimento 15% em direção ao
> texto), com o texto sobre ele ≥ 4,5:1 em todo preset nos dois temas (FR-DS-21), sem primitivo novo por preset.

**Cor de destaque (D1)** — "texto" é o pior caso de `--ts-accent` sobre `bg`, `surface`, `card` e `hover` (≥ 4,5);
"sobre o preenchimento" é `--ts-on-accent` sobre `--ts-accent-fill` (≥ 4,5); "foco" é o pior de `--ts-focus` sobre
`bg`, `surface` e `card` (≥ 3). O `--ts-on-accent` não muda em nenhum preset.

| ID | Nome | Tema | Texto | Preenchimento | Foco | Texto (mín.) | Sobre o preenchimento | Foco (mín.) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `teal` | Teal (padrão; D15) | claro | `#08766f` | `#08766f` | `#08766f` | 4,99 | 5,48 | 5,25 |
| `teal` | | escuro | `#20b2a7` | `#13a89e` | `#13a89e` | 4,59 | 5,40 | 4,67 |
| `azul` | Azul | claro | `#1d5fd1` | `#1d5fd1` | `#1d5fd1` | 5,29 | 5,82 | 5,82 |
| `azul` | | escuro | `#8cbaff` | `#5b97f5` | `#5b97f5` | 4,69 | 5,45 | 3,39 |
| `violeta` | Violeta | claro | `#6e3fd1` | `#6e3fd1` | `#6e3fd1` | 5,80 | 6,37 | 6,37 |
| `violeta` | | escuro | `#c4adff` | `#a184f5` | `#a184f5` | 4,77 | 5,41 | 3,36 |
| `laranja` | Laranja | claro | `#b25000` | `#b25000` | `#b25000` | 4,73 | 5,20 | 5,20 |
| `laranja` | | escuro | `#ffae5c` | `#f08c28` | `#f08c28` | 5,08 | 6,43 | 4,00 |
| `rosa` | Rosa | claro | `#c2185b` | `#c2185b` | `#c2185b` | 5,34 | 5,87 | 5,87 |
| `rosa` | | escuro | `#ff9dca` | `#f06aa6` | `#f06aa6` | 4,84 | 5,54 | 3,45 |
| `lima` | Verde-limão | claro | `#4f7a0a` | `#4f7a0a` | `#4f7a0a` | 4,64 | 5,10 | 5,10 |
| `lima` | | escuro | `#b9e46c` | `#8fc93a` | `#8fc93a` | 6,37 | 8,02 | 4,99 |
| `ambar` | Âmbar | claro | `#8a5a00` | `#8a5a00` | `#8a5a00` | 5,39 | 5,93 | 5,93 |
| `ambar` | | escuro | `#f5cc6a` | `#e0a526` | `#e0a526` | 6,08 | 7,26 | 4,52 |

> **Acréscimo de 14/dez/2026, pedido do Victor:** Verde-limão (`lima`) e Âmbar (`ambar`) entram na lista (agora sete
> presets), pelo mesmo método e com os mesmos pares — o TEST-novo-4 cobre os dois, porque percorre `ACCENTS`. O
> Verde-limão fica perto do verde de aviso (`--ts-notice`) e o Âmbar perto do Laranja, como o RISK-novo-4: nenhum estado
> depende só da cor (glifo e texto sempre juntos).

Teal é o acento de hoje (D12 da `design-system`), sem mudança. As margens mais curtas são o texto sobre o `--ts-hover`
no escuro (4,69 a 4,84) e o foco sobre o card no escuro (3,36 a 4,00). O Laranja fica perto do erro — RISK-novo-4.

**Cantos (D3)** — `--ts-radius-pill` (interruptor) e os círculos (`50%`) ficam fora. O menor `sm` é 2 px, para o
`calc(var(--ts-radius-sm) - 2px)` de `main-window.css` não ficar negativo.

| ID | Nome | `--ts-radius-sm` | `--ts-radius-md` |
| --- | --- | --- | --- |
| `retos` | Retos | 2px | 4px |
| `padrao` | Padrão (padrão) | 6px | 10px |
| `arredondados` | Arredondados | 10px | 16px |

**Tamanho do texto (D4)** — cada `--ts-font-size-*` de hoje × fator, arredondado ao px inteiro mais próximo (meio para
cima). O menor tamanho em qualquer fator é 12 px (NFR de legibilidade).

| `fontScale` | Nome | `xs` | `sm` | `md` | `lg` | `xl` |
| --- | --- | --- | --- | --- | --- | --- |
| `100` | 100% (padrão) | 12px | 13px | 15px | 18px | 24px |
| `112` | 112% | 13px | 15px | 17px | 20px | 27px |
| `125` | 125% | 15px | 16px | 19px | 23px | 30px |

**Densidade (D5)** — mexe nas alturas de controle (os tokens que a T3 cria, com os valores literais de hoje) e nos
`--ts-space-*`; o máximo de largura do conteúdo (880 px), o popup (280 px), ícones, bordas e a fonte não mudam. O menor
alvo da Compacta é 24 px (critério 2.5.8 da WCAG 2.2, alvo mínimo de 24 × 24).

| ID | Nome | Alturas de controle (hoje 36 · 34 · 32 · 28) | `--ts-space-1…6` (desde a D15 da `design-system`, também `-4-5`, `-7`, `-8`) |
| --- | --- | --- | --- |
| `confortavel` | Confortável (padrão = hoje) | 36 · 34 · 32 · 28 px | 4 · 8 · 12 · 16 · 24 · 32 px (+ 20 · 40 · 48) |
| `compacta` | Compacta | 32 · 30 · 28 · 24 px | 3 · 6 · 9 · 12 · 18 · 24 px (+ 15 · 30 · 36) |

**Fundo da pílula (D13)** — a pílula continua opaca. Texto (`--ts-text`, branco em todos; `#f5f5f5` desde a D15) e texto secundário (dica e
cronômetro, `--ts-text-muted`), erro e aviso são texto (≥ 4,5); `--ts-working` ("transcrevendo", `#efe9d7` em todos) é
gráfico (≥ 3). Nos três fundos coloridos, secundário, erro e aviso ganham tons claros próprios do preset, porque os
do grafite não passam: medidos sobre Vermelho, Laranja e Azul, o secundário `#b2b5bb` dá 4,40, 3,52 e 4,42, o erro
`#f2a494` 4,53, 3,62 e 4,54 e o aviso `#a0c480` 4,61, 3,68 e 4,63 — abaixo de 4,5 ou rente a ele. A borda é decorativa,
sem limiar.

| ID | Nome | `--ts-pill-surface` | `--ts-pill-border` | `--ts-text-muted` | `--ts-error` | `--ts-notice` | Texto | Secundário | Erro | Aviso | Transcrevendo |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `grafite` | Grafite (padrão) | `#28292b` | `#494a4c` | `#a1a1aa` (D15; era `#b2b5bb`) | `#f2a494` | `#a0c480` | 13,36 | 5,68 | 7,29 | 7,42 | 12,00 |
| `vermelho` | Vermelho | `#8e1b1b` | `#a83636` | `#f3c9c4` | `#ffd3cb` | `#d4eebf` | 8,29 | 6,01 | 6,64 | 7,22 | 7,45 |
| `laranja` | Laranja | `#943c00` | `#ad5717` | `#f6d6bd` | `#ffd9cf` | `#dcf0c8` | 6,63 | 5,26 | 5,53 | 5,97 | 5,96 |
| `azul` | Azul | `#1b4496` | `#3560b0` | `#cfdcf5` | `#ffd7cf` | `#d8efc4` | 8,32 | 6,57 | 6,86 | 7,37 | 7,48 |

Grafite é a pílula de hoje (D14), sem mudança.

**Cor do áudio (D13)** — `--ts-recording` dentro da pílula: barras e ponto de gravação. Gráfico (≥ 3) contra o fundo.

| ID | Nome | Valor | sobre Grafite | sobre Vermelho | sobre Laranja | sobre Azul |
| --- | --- | --- | --- | --- | --- | --- |
| `teal` | Teal (padrão) | `#13a89e` | 4,94 | 3,07 | **2,45 → Branco** | 3,08 |
| `branco` | Branco | `#ffffff` | 14,56 | 9,04 | 7,23 | 9,08 |
| `vermelho` | Vermelho | `#ff6b6b` | 5,25 | **mesmo nome → Branco** (3,26) | **2,60 → Branco** | 3,27 |
| `laranja` | Laranja | `#ff9f43` | 7,14 | 4,43 | **mesmo nome → Branco** (3,54) | 4,45 |
| `azul` | Azul | `#5ea2ff` | 5,61 | 3,48 | **2,78 → Branco** | **mesmo nome → Branco** (3,50) |

**Regra de substituição (FR-UI-67):** a cor efetiva é Branco quando a escolhida fica abaixo de 3:1 sobre o fundo
**ou** tem o mesmo nome do fundo — barras da mesma família de cor do fundo se perdem nele mesmo passando 3:1 por pouco
(Vermelho sobre Vermelho dá 3,26). Por que substituir e não proibir: a pessoa escolhe as duas linhas em qualquer ordem, e
proibir obrigaria a desabilitar opções que mudam com a outra linha; substituindo, a escolha fica guardada e volta quando o
fundo muda. Sobre o fundo Laranja, na prática, o áudio é sempre branco. As margens mais curtas que passam são o Teal sobre
Vermelho (3,07) e sobre Azul (3,08). Nenhuma cor do áudio é igual ao `--ts-error` do mesmo fundo (FR-DS-08).

---

## 9. Modelo de dados

**Onde vive:** `config.json` (`frontend/src/main/config.ts`: `defaultConfig`, `normalizeConfig`, `withAppearance`).

**Muda o formato de dado persistido?** **Não** no sentido do template de migração: o campo é **aditivo**, com default,
e o `version` continua `1` — mesma regra de `history` e `theme` (`docs/DATABASE.md`, "Migrations"; historico-dados-v1
§6.6). Não dá para reusar campo existente: `theme` é uma string de três valores lida também pelo `nativeTheme`, e
encaixar a aparência nele quebraria o `isThemePreference` e o `theme:set`. As cores da pílula também não vão para o
objeto `pill` (que tem `position`): ele é gravado pelo `settings:save`, com as sete chaves exatas e valendo depois de
reiniciar (FR-UI-29, FR-UI-31), e as cores valem na hora pelo `appearance:set`.

| Onde | Campo | Tipo | Default | Faixa válida e o que acontece se for inválido |
| --- | --- | --- | --- | --- |
| `config.json` | `appearance` | objeto | `{ "accent": "teal", "radius": "padrao", "fontScale": 100, "density": "confortavel", "pillBackground": "grafite", "pillMeter": "teal" }` (D2) | não-objeto → os seis defaults + `config_invalid_field` `field: "appearance"` |
| `config.json` | `appearance.accent` | string | `"teal"` | `teal`, `azul`, `violeta`, `laranja`, `rosa`, `lima`, `ambar` (D1; os dois últimos acrescentados em 14/dez/2026); inválido → os seis defaults + aviso |
| `config.json` | `appearance.radius` | string | `"padrao"` | `retos`, `padrao`, `arredondados` (D3); idem |
| `config.json` | `appearance.fontScale` | inteiro (percentual) | `100` | `100`, `112`, `125` (D4); idem |
| `config.json` | `appearance.density` | string | `"confortavel"` | `compacta`, `confortavel` (D5); idem |
| `config.json` | `appearance.pillBackground` | string | `"grafite"` | `grafite`, `vermelho`, `laranja`, `azul` (D13); idem |
| `config.json` | `appearance.pillMeter` | string | `"teal"` | `teal`, `branco`, `vermelho`, `laranja`, `azul` (D13) — a **escolha** da pessoa; a cor efetiva (FR-UI-67) não é gravada; idem |

- **Subchave ausente:** default daquela subchave, sem aviso (como `history` sem `retentionDays`, `config.ts:120-127`).
- **Gravação:** `withAppearance(raw, appearance)` troca só as seis subchaves; outras chaves dentro de `appearance`, os
  outros campos, os desconhecidos e o `version` ficam (molde de `withRetention`, `config.ts:137-140`). `config.json` que
  não é objeto JSON não é sobrescrito (`write_failed`); ausente é recriado com os defaults e a aparência nova
  (`ConfigWriter`, `config.ts:221-233`).
- **Unicidade / idempotência:** gravar o mesmo valor duas vezes dá o mesmo arquivo; a fila única serializa os gravadores.
- **Retenção:** N/A — preferência, fica até a pessoa mudar.
- **Privacidade:** nenhum conteúdo; nada disto é dado pessoal.

### 9.1 ER — diagrama 3 de 4

```mermaid
erDiagram
    CONFIG_JSON ||--|| TRANSCRIPTION : tem
    CONFIG_JSON ||--|| PILL : tem
    CONFIG_JSON ||--|| HISTORY : tem
    CONFIG_JSON ||--o| APPEARANCE : "tem (novo, aditivo)"
    CONFIG_JSON {
        int version "continua 1"
        string hotkey
        int holdThresholdMs
        int maxRecordingMs
        string language
        string microphoneDeviceId
        bool sounds
        string theme "system, light ou dark - lido junto"
    }
    TRANSCRIPTION {
        string provider
        string model
    }
    PILL {
        string position
    }
    HISTORY {
        int retentionDays "0, 1 a 3650 ou null"
    }
    APPEARANCE {
        string accent "novo - IDs da D1"
        string radius "novo - IDs da D3"
        int fontScale "novo - valores da D4"
        string density "novo - IDs da D5"
        string pillBackground "novo - IDs da D13"
        string pillMeter "novo - IDs da D13, a escolha"
    }
```

- Índices: N/A — não é tabela.
- Unicidade: um `config.json` por usuário; um objeto `appearance`; a fila única (`ConfigWriter`) impede que dois
  gravadores se apaguem.
- `theme` fica fora de `appearance` de propósito: já é aplicado no main (`nativeTheme.themeSource`) e tem canal próprio
  (`theme:set`). As cores da pílula ficam em `appearance`, e não em `PILL`, pelo motivo dado acima.

---

## 10. Contrato

**Canais IPC**

| Canal | Direção | Payload | Validação no main |
| --- | --- | --- | --- |
| `appearance:set` (novo) | janela → main (`invoke`) | `{ accent, radius, fontScale, density, pillBackground, pillMeter }` → `AppearanceResult` | `handleWindow` (remetente da FR-UI-33); `asAppearanceInput`: um argumento, objeto simples, `hasExactKeys` com as seis chaves, cada valor na sua lista fechada; senão `ipc_rejected` com o canal e a promessa rejeitada |
| `app:get-status` / `app:status` (existentes) | main → janela | `AppStatus` ganha `appearance: Appearance` | — |
| `pill:state` (existente) | main → pílula (`send`) | `PillState` ganha `pillAppearance: { background, meter }` — fundo em uso e cor do áudio **efetiva** (FR-UI-65, FR-UI-67) | — (sai do main; a pílula não manda nada). Valor fora da lista não casa com bloco nenhum de `tokens.css` e a pílula fica em Grafite e Teal |
| `settings:save` (existente) | janela → main | inalterado: sete chaves exatas; `appearance` nele é recusado | `asSettingsInput` (inalterado) |

Não há `sessionId`: como `theme:set`, o canal não pertence a uma sessão de ditado. O `pill:state` também não tem hoje.

**Por que estender o `PillState` (D13):** é a única entrada da pílula, já sai do main a cada estado e já carrega um
valor de preferência (`sounds`). Estendê-lo não cria canal, não muda o preload da pílula (`preload/pill.ts`) e faz a cor
chegar junto do estado, no mesmo quadro. Rejeitadas: um canal novo `pill:appearance` (mais uma superfície no preload da
pílula e uma ordem a garantir entre dois envios) e `webContents.insertCSS` ou atributo posto pelo main (estilo fora de
`tokens.css`, fora do teste de contraste, e um caminho de escrita do main no DOM que hoje não existe).

```ts
// shared/appearance.ts (novo) — listas da D1, D3, D4, D5 e D13 (valores no §8.2)
type AccentId = 'teal' | 'azul' | 'violeta' | 'laranja' | 'rosa' | 'lima' | 'ambar'; // lima e ambar: 14/dez/2026
type RadiusId = 'retos' | 'padrao' | 'arredondados';
type FontScale = 100 | 112 | 125;
type DensityId = 'compacta' | 'confortavel';
type PillBackgroundId = 'grafite' | 'vermelho' | 'laranja' | 'azul';
type PillMeterId = 'teal' | 'branco' | 'vermelho' | 'laranja' | 'azul';
interface Appearance {
  accent: AccentId; radius: RadiusId; fontScale: FontScale; density: DensityId;
  pillBackground: PillBackgroundId; pillMeter: PillMeterId; // pillMeter = a escolha
}
interface PillAppearance { background: PillBackgroundId; meter: PillMeterId } // meter = a efetiva
function effectivePillMeter(background: PillBackgroundId, meter: PillMeterId): PillMeterId; // §8.2, FR-UI-67

// shared/ipc.ts
Channel.AppearanceSet = 'appearance:set';
interface AppStatus { /* … */ appearance: Appearance }
interface PillState { /* state, mode, message, hint, warn, sounds — como hoje */ pillAppearance: PillAppearance }
type AppearanceResult =
  | { ok: true; appearance: Appearance }
  | { ok: false; code: 'write_failed'; appearance: Appearance }; // appearance = a que continua em uso

// preload/main-window.ts — window.touchSpeakerApp
setAppearance: (appearance: unknown) => ipcRenderer.invoke('appearance:set', appearance)

// main/session.ts — SessionDeps ganha um leitor; setPill junta o resultado a cada envio
pillAppearance?: () => PillAppearance; // ausente → { background: 'grafite', meter: 'teal' }

// renderer/pill.ts — api.onState, junto de data-state
pillEl.dataset.pillBg = state.pillAppearance.background;
pillEl.dataset.pillMeter = state.pillAppearance.meter;
```

**HTTP:** nenhum.

**Formato:** canal, tipos (inclusive o `PillState` ampliado, na seção da pílula), eventos de log e o campo do
`config.json` entram em `docs/API.md` (seção nova "Aparência (`appearance:set`)", ao lado de "Tema") e em
`docs/DATABASE.md` **antes** do código que os consome (T1) — e, pelo gate, antes da aprovação desta spec (§17.1).

**Códigos de erro:** nenhum novo — reusa `write_failed` de `MainWindowErrorCode`. Mensagem nova em `strings.ts` (texto
"Não foi possível salvar a aparência", no padrão de `theme.writeFailed` — D12), e o aviso da FR-UI-67 ("Sobre este
fundo, o áudio fica branco.").

**Efeitos colaterais:** grava `config.json`; eventos `appearance_changed` e `appearance_write_failed` no log; o próximo
`pill:state` sai com as cores novas. Não mexe em clipboard nem bandeja, e não reenvia o estado da pílula só pela cor.

**Compatibilidade:** só adiciona. `AppStatus` e `PillState` ganham um campo cada; o renderer novo com um main antigo não existe (vão no mesmo
pacote). O `config.json` com `appearance` abre numa versão anterior sem perda (§5.6).

---

## 11. Fluxo ponta a ponta

```text
1. o app abre → normalizeConfig lê appearance (válido, ausente ou inválido → defaults + aviso)
2. AppearanceSetting guarda a aparência em uso
3. a pessoa abre a janela → AppStatus → o renderer põe data-theme e os quatro data-* da janela → mostra o conteúdo
4. a pessoa vai a Configurações → Geral (D8); ou Geral com foco na chave; ou Histórico, conforme a entrada
5. em Geral, Ditado ou Histórico, muda um controle → salva sozinho pelo canal de hoje (a chave, só com "Salvar chave")
6. em Aparência, escolhe um valor → a tela muda na hora → appearance:set
7. main confere remetente e payload → grava só appearance → passa a usar → responde
8. falha ou recusa → a tela volta e mostra a mensagem; sucesso → nada mais acontece na janela
9. no próximo estado da pílula, o PillState sai com o fundo e a cor do áudio efetiva → a pílula pinta
```

### 11.1 Fluxograma — diagrama 4 de 4

```mermaid
flowchart TD
    A[App abre] --> B{"appearance no config.json"}
    B -- ausente --> B1[Defaults sem aviso]
    B -- invalido --> B2[Defaults e config_invalid_field]
    B -- valido --> B3[Valores do arquivo]
    B1 --> C[Pessoa abre a janela]
    B2 --> C
    B3 --> C
    B1 --> P[Main manda um pill:state]
    B2 --> P
    B3 --> P
    C --> D[/Atributos da janela no html antes do conteudo, FR-UI-44, tokens so da janela, FR-UI-45 a 51/]
    D --> E{Como chega a Configuracoes}
    E -- barra lateral ou outra entrada --> E1[/Geral, FR-UI-58/]
    E -- primeira execucao ou Configurar chave --> E2[/Geral com foco no campo da chave, FR-UI-59/]
    E -- Abrir Configuracoes do Historico --> E3[/Sub-pagina Historico, FR-UI-60/]
    E1 --> F{Escolhe outra sub-pagina}
    E2 --> F
    E3 --> F
    F -- Geral, Ditado ou Historico --> F1[/Linhas agrupadas, FR-UI-61, e chave, login e tema em Geral, FR-UI-63/]
    F1 --> F2{Qual controle}
    F2 -- chave da Groq --> F3[/Botao Salvar chave, como hoje, FR-UI-64/]
    F2 -- outro --> F4{Salvou pelo canal de hoje}
    F4 -- nao --> F5[/Controle volta ao valor salvo e mostra a falha, FR-UI-64/]
    F4 -- sim --> F6[/Valor salvo, faixa de reinicio ou purga como hoje, FR-UI-64/]
    F2 -- retencao menor que a salva --> R1{Confirma apagar os mais antigos, FR-UI-68}
    R1 -- nao --> R2[/Controle volta ao prazo salvo, nada gravado, FR-UI-68/]
    R1 -- sim --> F4
    F -- Aparencia --> G[/Quatro controles da janela e dois da pilula, FR-UI-62/]
    G --> H[Pessoa escolhe um valor]
    H --> I[/Tela muda na hora pelos tokens FR-UI-45 a 50 e pede appearance:set, FR-UI-52/]
    I --> J{Remetente e payload validos}
    J -- nao --> J1[/ipc_rejected, tela volta e mostra a falha, FR-UI-53 e 56/]
    J -- sim --> K{Gravou o config.json}
    K -- nao --> K1[/write_failed, tela volta ao valor em uso e mostra a falha, FR-UI-55/]
    K -- sim --> L{E o pedido mais recente}
    L -- nao --> L1[/Resposta ignorada, FR-UI-56/]
    L -- sim --> M[/Aparencia em uso e appearance_changed no log, FR-UI-54/]
    M --> P
    P --> P1[/PillState com o fundo em uso e a cor do audio, FR-UI-65/]
    P1 --> P2{Cor do audio passa 3 para 1 e nao tem o nome do fundo}
    P2 -- nao --> P3[/Audio em Branco e aviso na linha, FR-UI-67/]
    P2 -- sim --> P4[/Audio na cor escolhida, FR-UI-67/]
    P3 --> P5[/Pilula pinta fundo e textos do preset, FR-UI-66/]
    P4 --> P5
```

Conferência com o §5: FR-UI-43 (B), 44 (D), 45–50 (D e I: os tokens que os atributos ligam, verificados pelos
critérios 4–9), 51 (D: só a janela recebe os quatro atributos; P1: só a pílula recebe os dois dela), 52 (I), 53 (J), 54
(M), 55 (K1), 56 (J1, L1), 57 e 61 (F, F1), 58 (E1), 59 (E2), 60 (E3), 62 (G), 63 (F1), 64 (F3, F5, F6), 65 (P1), 66
(P5), 67 (P2, P3, P4), 68 (R1, R2). Nenhum ramo sem FR.

---

## 12. Alternativas consideradas

| Alternativa | Por que foi rejeitada |
| --- | --- |
| Seletor de cor livre | sem garantia de contraste por teste (FR-DS-17); não-objetivo do brief |
| Sobrepor `--ts-accent` direto em `:root[data-accent]`, com uma matriz de seletores por preset × claro × escuro × "Seguir o sistema" | mesma especificidade dos blocos de tema, ordem frágil e até quatro blocos por preset para manter iguais; a indireção (§8) faz o mesmo com um bloco por preset |
| Aplicar por `style.setProperty` no script, com os valores no TypeScript | tira cor de `tokens.css` (FR-DS-01) e escapa do teste de contraste |
| Seis canais, um por controle (`appearance:set-accent`…) | seis validadores e seis superfícies para o mesmo dado; um canal com o objeto inteiro basta, como o `theme:set` |
| Pôr a aparência no `settings:save` | ele vale depois de reiniciar (FR-UI-31) e tem sete chaves exatas; a aparência vale na hora |
| Guardar no `localStorage` do renderer | duas fontes de verdade; o main não sabe o valor para o `AppStatus` nem para o rollback; a janela pintaria o default antes de ler |
| Validar cada subchave separadamente (uma inválida não derruba as outras) | mais amigável, mas foge do precedente do `config.json` (objetos conferidos inteiros, `config.ts:104-127`); o precedente ficou com o aval do Victor de 10/dez/2026 |
| Adotar componentes ou tokens do Astryx (ou de outro design system) | dependência nova, framework e sala limpa (C7); só os padrões entram |
| Pílula com opacidade, posição nova, tamanho ou estilo próprios | a opacidade conflita com a pílula opaca (design-system D3) e com o contraste sobre qualquer app; o resto não foi pedido (D13: só cor) |
| Cores da pílula por canal novo (`pill:appearance`) | mais uma superfície no preload da pílula e uma ordem a garantir entre dois envios; o `PillState` já sai a cada estado (§10) |
| Cores da pílula por `webContents.insertCSS` ou atributo posto pelo main | estilo fora de `tokens.css` e do teste de contraste; um caminho de escrita do main no DOM que hoje não existe (§10) |
| Cores da pílula dentro do objeto `pill` do `config.json`, pelo `settings:save` | o `settings:save` tem sete chaves exatas e vale depois de reiniciar; as cores valem na hora (§9) |
| Proibir a combinação de fundo e áudio que não passa (opção desabilitada) | as opções de uma linha passariam a depender da outra; com a substituição por Branco a escolha fica guardada e volta quando o fundo muda (§8.2) |
| Só a regra do contraste, sem a do mesmo nome | Vermelho sobre Vermelho (3,26), Laranja sobre Laranja (3,54) e Azul sobre Azul (3,50) passam no número, mas barras da mesma família de cor se perdem no fundo |

---

## 13. Riscos

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| RISK-novo-1 — migrar 74 medidas literais muda algum pixel no default | regressão visual em toda a janela | T3 separada, sem mudança visual: comparar capturas antes/depois nos dois temas (V-AP-1); teste que só aceita px literal numa lista permitida |
| RISK-novo-2 — texto maior + densidade folgada estoura o mínimo de 760 × 520 ou a escala de 200% | rolagem horizontal, texto cortado | NFR de layout; sub-navegação que sobe em linha; V-AP-4 |
| RISK-novo-3 — a paleta neutra nova (design-system D13/D14, de 10/dez/2026, commit `c5cac70`) muda fundo, cards ou hover, e um preset deixa de passar | `npm test` falha ou contraste ruim | presets validados contra os tokens de quando a T4 roda; a T4 só começa depois da D13/D14 commitadas; o teste por preset (TEST-novo-4) trava o resto |
| RISK-novo-4 — o preset **Laranja** fica perto do erro: no claro, `#b25000` contra a terracota `#a84a3a`; no escuro, o preenchimento `#f08c28` contra o botão destrutivo `#f2a494`, os dois com texto `#222222`. A restrição prevista na D1 (acentos longe do erro) não segura o Laranja, que o Victor pediu | botão principal confundido com o destrutivo | o destrutivo só aparece em ações de dois passos com texto explícito ("Remover chave", "Apagar tudo"); cor nunca é o único sinal (RISK-016); conferir no V-AP-2 com os dois botões na mesma tela. **Risco aceito pelo Victor em 10/dez/2026**: o Laranja fica (§17, D1) |
| RISK-novo-5 — a numeração FR-UI-43… colide com outro trabalho em paralelo | IDs duplicados no SDD | conferir no SDD na T7 antes de registrar |
| RISK-novo-6 — o auto-salvar (D6) muda comportamento aprovado (FR-UI-28…32, 37, 38) | a pessoa salva sem querer | FR revistos listados no §5.5; validação e faixa de reinício mantidas (FR-UI-64) |
| RISK-novo-7 — áudio Vermelho na pílula lido como erro; fundo Vermelho lido como falha | susto durante o ditado | o erro tem glifo e texto próprios e não mostra barras; a cor do áudio nunca é igual ao `--ts-error` do fundo (FR-DS-08, §8.2); as duas cores são escolha da pessoa, nunca padrão |
| RISK-novo-8 — com o auto-salvar, encurtar a retenção num clique errado (ou digitar "7" em vez de "70" e sair do campo) apaga na hora os ditados mais antigos | perda de histórico sem volta | **confirmação antes de encurtar o prazo** (FR-UI-68, aval do Victor 10/dez/2026): nada é apagado sem o segundo passo; aumentar o prazo salva direto; a mensagem "{N} ditados mais antigos foram apagados" continua (FR-HIST-20); V-AP-14 |
| RISK-novo-9 — as cores da pílula revêem a D14 da `design-system` ("grafite nos dois temas") e a spec dela ainda diz cor única | doc desencontrado | registro na `design-system` e no `DESIGN.md` na T7 (§16) |
| RISK-016 (cor como único sinal) | fica igual | preset escolhido mostrado por texto e visto, não só pela cor |
| RISK-040 (controles desenhados nos tokens) | piora levemente: mais combinações de raio e densidade | V-AP-3, V-AP-4 nos dois temas |

---

## 14. Critérios de aceite

| # | Critério | Verifica |
| --- | --- | --- |
| 1 | DADO um `config.json` sem `appearance` QUANDO o app abre ENTÃO valem os seis defaults, sem `config_invalid_field`, e o arquivo não é reescrito | FR-UI-43 |
| 2 | DADO `appearance: { "accent": "NAO_EXISTE" }` (ou `appearance: "azul"`, ou `fontScale` fora da lista, ou `pillMeter: "roxo"`) QUANDO o app abre ENTÃO valem os seis defaults e o log tem `config_invalid_field` com `field: "appearance"` | FR-UI-43 |
| 3 | DADO uma aparência não-padrão salva QUANDO a janela abre ENTÃO ela aparece já com essa aparência, sem piscar a padrão | FR-UI-44 |
| 4 | DADO cada preset de acento QUANDO o tema é claro, escuro ou "Seguir o sistema" (com o Windows nos dois modos) ENTÃO botão principal, links, foco, rádio, caixa, interruptor e realce da lista usam o acento do preset no tema em tela, e o botão destrutivo e os neutros não mudam | FR-UI-45 |
| 5 | DADO o `npm test` QUANDO roda ENTÃO cada preset × tema passa todos os pares do FR-DS-17 com `--ts-accent`, `--ts-accent-fill` e `--ts-focus` | FR-UI-46 |
| 6 | DADO cada preset de cantos QUANDO aplicado ENTÃO cards, botões, campos, popups e opções mudam o raio, o interruptor continua em pílula e nenhum raio derivado fica negativo | FR-UI-47 |
| 7 | DADO cada fator de texto QUANDO aplicado ENTÃO os cinco tamanhos são os da tabela do §8.2 e nenhum fica abaixo de 12 px | FR-UI-48, NFR legibilidade |
| 8 | DADO cada densidade QUANDO aplicada ENTÃO espaços e alturas de controle mudam, sem rolagem horizontal no mínimo de 760 × 520 a 200% | FR-UI-49, NFR layout |
| 9 | DADO os seis defaults QUANDO a janela é comparada com capturas de antes desta spec ENTÃO não há diferença visível em Início, Histórico e Configurações, nos dois temas, nem na pílula | FR-UI-50 |
| 10 | DADO acento, cantos, texto e densidade não-padrão, com a pílula em Grafite e Teal, QUANDO a pílula aparece num ditado e a bandeja é olhada ENTÃO as duas estão como antes e a marca da barra lateral continua `#13A89E`; DADO fundo e áudio da pílula não-padrão ENTÃO a janela principal não muda | FR-UI-51 |
| 11 | DADO a sub-página Aparência QUANDO a pessoa escolhe outro valor ENTÃO a tela muda na hora, sem botão "Salvar", e o `config.json` passa a ter o valor | FR-UI-52, FR-UI-54 |
| 12 | DADO o DevTools QUANDO `appearance:set` vai com chave a mais, a menos, valor fora da lista ou não-objeto ENTÃO a promessa é rejeitada, o log tem `ipc_rejected` com o canal e o `config.json` não muda | FR-UI-53 |
| 13 | DADO um `config.json` com campo desconhecido e outra chave dentro de `appearance` QUANDO a aparência é salva ENTÃO só as seis subchaves mudam e o resto fica | FR-UI-54 |
| 14 | DADO o `config.json` somente leitura QUANDO a pessoa troca o acento ENTÃO a tela volta ao acento em uso, mostra "Não foi possível salvar a aparência" (anunciado) e o log tem `appearance_write_failed` | FR-UI-55 |
| 15 | DADO três trocas rápidas seguidas QUANDO as respostas chegam ENTÃO a tela fica com a última escolha (ou volta ao valor em uso, se a última falhar), e um `app:status` no meio não muda a aparência | FR-UI-56 |
| 16 | DADO Configurações QUANDO aberta ENTÃO há sub-navegação Geral, Ditado, Histórico, Aparência, uma sub-página por vez, item atual com `aria-current="page"`, tudo alcançável por teclado e lido pelo Narrador | FR-UI-57 |
| 17 | DADO a pessoa em Configurações › Aparência QUANDO vai ao Início e escolhe Configurações de novo na barra lateral ENTÃO abre Geral | FR-UI-58 |
| 18 | DADO a primeira execução sem chave, ou "Configurar chave" no Início, QUANDO Configurações abre ENTÃO está em Geral com o foco no campo da chave | FR-UI-59 |
| 19 | DADO o histórico desligado QUANDO a pessoa escolhe "Abrir Configurações" no Histórico ou no Início ENTÃO abre Configurações › Histórico | FR-UI-60 |
| 20 | DADO qualquer sub-página QUANDO mostrada ENTÃO os controles estão em cards com rótulo de grupo acima e linhas "rótulo … valor", com chevron nas que abrem uma escolha; QUANDO a pessoa escolhe uma linha com chevron ENTÃO a lista suspensa abre no lugar, sem tela de detalhe | FR-UI-61 |
| 21 | DADO a sub-página Aparência QUANDO mostrada ENTÃO tem, no grupo da janela, os quatro controles e, no grupo da pílula, fundo e cor do áudio, todos com o valor em uso, amostra nos de cor e textos vindos de `strings.ts` | FR-UI-62 |
| 22 | DADO `settings:save` com `appearance` no payload QUANDO chega ENTÃO é recusado (`ipc_rejected`) | §5.6, FR-UI-33 |
| 23 | DADO uma aparência não-padrão no `config.json` QUANDO uma versão anterior do app abre e salva preferências ENTÃO o app abre normalmente e `appearance` continua no arquivo | §5.6, §15 |
| 24 | DADO Configurações › Geral QUANDO mostrada ENTÃO tem a chave da Groq, "Iniciar com o Windows" e o tema com "Seguir o sistema" (que funciona como na FR-UI-40/42); Ditado tem os sete campos, o microfone só leitura e a faixa de reinício; Histórico tem "Guardar histórico por" | FR-UI-63 |
| 25 | DADO Ditado QUANDO a pessoa troca a tecla ENTÃO o `config.json` muda sem botão e a faixa "Reiniciar agora" aparece; QUANDO escreve um idioma inválido e sai do campo ENTÃO o campo fica marcado e nada é gravado; DADO Histórico QUANDO escolhe "Para sempre" ENTÃO `history.retentionDays` passa a `null` sem botão; DADO Geral QUANDO digita a chave ENTÃO nada é salvo até "Salvar chave"; DADO o `config.json` somente leitura QUANDO troca a tecla ENTÃO o controle volta ao valor salvo e a mensagem de falha aparece | FR-UI-64 |
| 26 | DADO o fundo Azul escolhido com a pílula escondida QUANDO a pessoa dita ENTÃO a pílula aparece Azul, sem reiniciar; DADO a pílula na tela em "ouvindo" QUANDO o fundo muda ENTÃO ela muda ao passar para "transcrevendo"; DADO os testes ENTÃO todo `pill:state` sai com `pillAppearance` e o preload da pílula não ganhou canal | FR-UI-65 |
| 27 | DADO o `npm test` QUANDO roda ENTÃO cada fundo da pílula passa texto, secundário, erro e aviso ≥ 4,5:1 e "transcrevendo" ≥ 3:1, e nenhum fundo tem transparência | FR-UI-66 |
| 28 | DADO o `npm test` QUANDO roda ENTÃO cada par fundo × cor do áudio efetiva passa ≥ 3:1, a tabela de substituição é a do §8.2 e nenhuma cor do áudio é igual ao `--ts-error` do fundo | FR-UI-67 |
| 29 | DADO o fundo Laranja e o áudio Teal QUANDO a pessoa dita ENTÃO as barras e o ponto ficam brancos, a linha "Cor do áudio" mostra o aviso e o `config.json` guarda `pillMeter: "teal"`; QUANDO o fundo volta a Grafite ENTÃO o áudio volta a Teal | FR-UI-67 |
| 30 | DADO "Guardar histórico por" em 90 dias e ditados mais antigos que 7 dias QUANDO a pessoa escolhe 7 dias ENTÃO aparece a confirmação e nada é gravado nem apagado; QUANDO cancela ENTÃO o controle volta a 90 dias e o `config.json` não muda; QUANDO escolhe de novo e confirma ENTÃO `history.retentionDays` passa a `7`, os mais antigos são apagados e a mensagem da FR-HIST-20 aparece; DADO 7 dias QUANDO escolhe 90 dias ou "Para sempre" ENTÃO salva sem confirmação | FR-UI-68 |

**Testes previstos**

| Arquivo | O que cobre |
| --- | --- |
| `frontend/src/test/config.test.ts` (**TEST-004**, ampliado — TEST-novo-1) | `normalizeConfig`: `appearance` ausente, parcial, válido, não-objeto, subchave inválida (um aviso `appearance`, seis defaults); `withAppearance` preserva os outros campos, desconhecidos, outras chaves de `appearance` e `version`; `defaultConfig` com os defaults (critérios 1, 2, 13) |
| `frontend/src/test/appearance.test.ts` (**TEST-novo-2**) | `AppearanceSetting` com `ConfigWriter` simulado: grava antes de usar; falha mantém o valor e devolve o em uso; eventos de log só com os seis valores e o `name`; guardas de `shared/appearance.ts`; `effectivePillMeter` com os 20 pares do §8.2 (critérios 11, 14, 29) |
| `frontend/src/test/main-window-ipc.test.ts` (**TEST-009**, ampliado — TEST-novo-3) | `asAppearanceInput`: chave a mais, a menos, tipo errado, valor fora da lista, não-objeto, protótipo diferente → recusa; o canal nos dois preloads (só no da janela); `asSettingsInput` continua recusando `appearance` (critérios 12, 22) |
| `frontend/src/test/tokens.test.ts` (**TEST-005**, ampliado — TEST-novo-4) | o leitor de blocos passa a entender `:root[data-accent=…]`, `[data-radius]`, `[data-font-scale]`, `[data-density]` e a indireção pelos seis primitivos de acento (`--ts-accent-text/-fill/-focus-light` e `-dark`); para cada preset × tema, todos os pares do FR-DS-17 com acento e foco (incluindo o `--ts-on-accent` sobre `--ts-accent-fill`); os blocos de acento só definem esses seis primitivos; raios derivados ≥ 0; menor tamanho de texto ≥ 12 px; o teste da bandeja e da marca (`:404-419`) passa a ler o acento **default**; `main-window.css` só com px literal da lista permitida. **Pílula:** o leitor entende `.pill[data-pill-bg=…]` e `.pill[data-pill-meter=…]`; para cada fundo, os pares de texto e "transcrevendo" do FR-UI-66; para cada fundo × cor efetiva, áudio ≥ 3:1; nenhum fundo com alfa. Asserções de hoje que mudam: "exatamente um bloco `.pill`" (`tokens.test.ts:76`) passa a "um bloco `.pill` sem atributo, mais os de preset"; o `#28292b` fixo da superfície (`:174`) passa a valer para o default; o conjunto `PILL_TOKENS` (`:180`) continua sendo o do bloco base, e os de preset só podem definir tokens dessa lista mais `--ts-pill-surface` e `--ts-pill-border` (critérios 5, 6, 7, 9, 27, 28) |
| `frontend/src/test/theme.test.ts` (**TEST-018**) ou `controls.test.ts` (**TEST-019**), ampliado — TEST-novo-5 | as listas espelhadas no renderer batem com `shared/appearance.ts`; a ordem da abertura (atributos antes de mostrar `#app`) e a regra do "pedido mais recente" lidas na fonte, como o TEST-018 já faz com o script (critérios 3, 15) |
| `frontend/src/test/session.test.ts` (ou o `session-pill.test.ts` da árvore), ampliado — TEST-novo-6 | todo `pill:state` sai com `pillAppearance` do leitor no momento do envio; sem leitor, Grafite e Teal; trocar o valor do leitor muda o próximo envio, sem reenviar o atual; `preload/pill.ts` sem canal novo (critério 26) |
| `frontend/src/test/main-window-ipc.test.ts` ou `controls.test.ts`, ampliado — TEST-novo-7 | o auto-salvar de Geral, Ditado e Histórico lido na fonte: nenhum botão "Salvar preferências" nem o "Salvar" da retenção; o "Salvar chave" continua; regra do pedido mais recente por canal; encurtar a retenção passa pela confirmação antes do `history:set-retention` (critérios 24, 25, 30) |
| `frontend/src/test/strings.test.ts` (ampliado) | todo `data-text` novo de Configurações tem texto em `strings.ts`, inclusive os nomes dos presets e o aviso da FR-UI-67 (critérios 16, 20, 21) |
| Roteiro manual V-AP-1…14 (abaixo) | o que só se vê na janela, com o app aberto por `npm run dev` |

**Roteiro manual** (app aberto por `npm run dev`; ao fim, `Stop-Process` nos `electron.exe` cujo caminho contém
`touch-speaker`):

| # | Passo | Critério |
| --- | --- | --- |
| V-AP-1 | Antes da T3, capturar Início, Histórico e Configurações nos dois temas a 100%; depois da T3 e da T4, com `config.json` sem `appearance`, capturar de novo e comparar | 1, 9 |
| V-AP-2 | Para cada preset de acento: claro escolhido, escuro escolhido e "Seguir o sistema" trocando o modo do Windows; conferir botão principal, link "Ver todos", anel de foco, rádio, caixa, interruptor, opção da lista; "Remover chave" e "Apagar tudo" iguais; medir o tempo da troca no DevTools | 4, 11, NFR performance |
| V-AP-3 | Para cada preset de cantos, nos dois temas: cards, botões, campos, lista aberta, opções, interruptor | 6 |
| V-AP-4 | Maior texto + densidade mais folgada, escala do Windows em 200%, janela no mínimo: sem rolagem horizontal, sem texto cortado na barra lateral e na sub-navegação; repetir com menor texto + compacta | 7, 8 |
| V-AP-5 | Escolher uma aparência não-padrão, fechar e reabrir a janela e depois o app: nada pisca na padrão | 3 |
| V-AP-6 | `config.json` somente leitura → trocar o acento; pelo DevTools, `window.touchSpeakerApp.setAppearance({ accent: 'x' })` e com chave a mais; três trocas rápidas | 12, 14, 15 |
| V-AP-7 | Editar o `config.json` com `appearance` inválido e reabrir: defaults, aviso no log, arquivo intacto | 2 |
| V-AP-8 | Percorrer Configurações só com teclado e com o Narrador; primeira execução (renomear `config.json` e `groq-key.bin`), "Configurar chave" e "Abrir Configurações" do Histórico desligado | 16–21 |
| V-AP-9 | Alto contraste do Windows e "Mostrar animações" desligado com uma aparência não-padrão | NFR acessibilidade |
| V-AP-10 | Com acento, cantos, texto e densidade não-padrão e a pílula no default, ditar com a janela aberta (pílula e bandeja iguais); fechar a janela e medir a memória 10 min depois | 10, NFR consumo |
| V-AP-11 | Ler o `main.log` depois do roteiro: `appearance_changed` só com os seis valores; abrir uma versão anterior do app (commit antes desta spec) com `appearance` no arquivo, salvar preferências e conferir que `appearance` ficou | 23, NFR privacidade |
| V-AP-12 | Para cada fundo da pílula, ditar e ver "ouvindo" (barras, ponto, cronômetro, dica), "transcrevendo", um erro (sem chave) e um aviso ("Cancelado" com `Esc`) sobre o Bloco de Notas claro e sobre uma janela escura: textos legíveis, pílula opaca, sem foco roubado | 26, 27, NFR acessibilidade, foco |
| V-AP-13 | Para cada cor do áudio sobre Grafite, Vermelho e Azul, e Teal sobre Laranja: barras e ponto na cor efetiva, aviso na linha quando substituída, `config.json` com a escolha; trocar o fundo com a pílula em "ouvindo" e ver a mudança no "transcrevendo" | 26, 28, 29 |
| V-AP-14 | Geral, Ditado e Histórico sem botão "Salvar" (menos "Salvar chave"): trocar a tecla (faixa de reinício), errar o idioma, escolher "Para sempre" (sem confirmação) e depois 7 dias com ditados mais antigos: a confirmação aparece; cancelar (nada muda) e depois confirmar (mensagem de purga) — FR-UI-68, RISK-novo-8; tema em Geral | 24, 25, 30 |

> Não há teste de interface: o que depende da janela, do Narrador ou da escala do Windows fica no roteiro, com o
> resultado anotado nesta spec.

---

## 15. Rollout

1. **Ordem:** a D13/D14 da `design-system` commitadas → contrato em `docs/API.md` e `docs/DATABASE.md` (antes da
   aprovação, §17.1) → T1 (dados) → T2 (main, preload, `global.d.ts`) → T3 (medidas para tokens, sem mudança visual,
   V-AP-1) → T4 (tokens de aparência e testes de contraste) → T5 (Configurações em sub-páginas, auto-salvar e a
   sub-página Aparência) → T6 (cores da pílula) → T7 (docs) → T8 (testes e roteiro).
2. **Configuração nova:** `appearance` com default no `defaultConfig`, validação no `normalizeConfig` e linha em
   `docs/DATABASE.md`. Sem variável de ambiente.
3. **Dados:** formato aditivo; `version` continua `1`; sem spec de migração (§9).
4. **Distribuição:** chega a quem roda `npm run dev` e, pelo instalador, no próximo Release (versão em
   `frontend/package.json` + tag `v*`, ADR-10). Sem auto-update.
5. **Rollback:** reverter os commits basta. O `config.json` de quem já usou continua abrindo na versão anterior: o campo
   é ignorado na leitura e preservado pelos gravadores (§5.6, critério 23); a pílula volta ao grafite e teal.

---

## 16. Impacto na documentação (mesmo trabalho)

- [x] `docs/CHANGELOG.md` — o quê **e o porquê** (pedido do Victor; aparência da janela e cores da pílula; auto-salvar;
      padrões visuais sem código de terceiros)
- [x] SDD — §4.11 (FR-UI-43…68 e a revisão de FR-UI-26, 28, 31, 35, 36, 38, 42), §0.3 (versão nova), §9 (campo
      `appearance`), §10.1 (`appearance:set` e o `PillState` ampliado), §13 (SCREEN-003 com as sub-páginas), §20.1
      (TEST-novo-1…7 numerados) e o roteiro V-AP-1…14, §23 (eventos de log novos), §25 (acessibilidade: tamanho do
      texto, acento, contraste da pílula), §26.1 (RISK-novo-1…9 numerados), Apêndice B (pendência do roteiro V-AP),
      Apêndice C (critérios 1–30 como AC), §27 (ADR-13 aceita em 10/dez/2026), §29 (a spec na M2, D10)
- [x] `docs/DECISIONS.md` — sem ADR nova; a ADR-13 passou a **aceita** com o aval do Victor de 10/dez/2026 (feito junto
      com as decisões do §17)
- [x] `docs/ENVIRONMENT.md` — N/A, sem variável nova
- [x] `docs/API.md` — seção "Aparência (`appearance:set`)", `AppStatus.appearance`, `AppearanceResult`, `setAppearance`
      no preload, eventos de log; na seção da pílula, `PillState.pillAppearance` — **registrado como planejado em
      10/dez/2026** (gate do §17.1); passa a FATO, com as âncoras de código, na T1/T7
- [x] `docs/DATABASE.md` — exemplo do `config.json`, linha de `appearance` (seis subchaves), regra de inválido, o quarto
      gravador da fila (`withAppearance`) — **registrado como planejado em 10/dez/2026** (gate do §17.1); passa a FATO
      na T1/T7
- [x] `docs/INTEGRATION.md` — N/A, sem provedor
- [x] `docs/DESIGN.md` — §3 (acento por preset e a indireção), §5 (raio, escala e densidade ajustáveis), §6.5
      (Configurações em sub-páginas, linhas agrupadas, chevron, auto-salvar), §7 (pílula: fundos e cor do áudio, regra de
      substituição), §12 (tema e acento), §13 (acessibilidade)
- [x] [`design-system`](design-system.md) — nota na D14 (grafite passa a ser o padrão entre quatro fundos, aval do Victor
      de 10/dez/2026, esta spec D13) e no FR-DS-08 (a cor do áudio nunca igual ao erro do fundo) — feito em 10/dez/2026,
      como "revisão prevista" enquanto esta spec não é implementada
- [x] [`janela-principal`](janela-principal.md) — nota nos FR revistos (§5.5)
- [x] `docs/milestones/M2-app-com-interface.md` — a spec na lista da M2 (D10), como proposta e depois aprovada (10/dez/2026)
- [x] `docs/templates/README.md` — linha no índice de specs (10/dez/2026, aprovada)
- [ ] `README.md` — só se as capturas de Configurações forem trocadas
- [x] `CLAUDE.md` — "Estado atual", a tabela de componentes (janela principal, pílula) e a ADR-13 nas decisões fixas
      (sai de "ADRs propostas") — a parte da ADR-13 feita em 10/dez/2026; "Estado atual" e a tabela, na T7

---

## 17. Decisões (aval do Victor em 10/dez/2026)

As doze perguntas D1–D12 foram respondidas pelo Victor em 10/dez/2026, nesta sessão, com "aceito todas as suas
sugestões" — as sugestões são as da orquestração, que em quatro linhas (D4, D6, D7, D10) diferem do default que esta
spec propunha; vale a coluna "Decisão". No mesmo dia ele abriu a D13 (cores da pílula). Nenhum marcador de
esclarecimento fica aberto. Os detalhes que a redação acrescentou ao detalhar as respostas estavam marcados "derivado, a confirmar"; o Victor
**confirmou todos em 10/dez/2026**, ao aprovar a spec (marcados abaixo como **"confirmado (aval do Victor
10/dez/2026)"**), e no mesmo dia decidiu a mitigação do RISK-novo-8 (FR-UI-68, na D6):

- cor do áudio cai para Branco quando fica abaixo de 3:1 ou tem o mesmo nome do fundo (D13, FR-UI-67);
- campos de texto e número salvam ao sair do campo ou com Enter, não a cada tecla (D6, FR-UI-64);
- o microfone (só leitura) fica em Ditado (D7);
- o preset Laranja fica, apesar de perto da cor de erro — RISK-novo-4 aceito (D1);
- os textos derivados da D13 ficam como propostos (D12);
- **novo:** encurtar a retenção do histórico (que salva sozinha, sem botão) pede confirmação antes de apagar os ditados
  mais antigos (D6, FR-UI-68, critério 30, V-AP-14, T5).

| # | Questão | Decisão (aval do Victor 10/dez/2026) |
| --- | --- | --- |
| D1 | Presets de cor de destaque: quantos, nome, ID e valores por tema | **Cinco:** Teal (`teal`, o acento de hoje, padrão), Azul (`azul`), Violeta (`violeta`), Laranja (`laranja`) e Rosa (`rosa`), cada um com texto, preenchimento e foco no claro e no escuro, **derivados e verificados por contraste** contra a paleta D13/D14 (tabela e razões no §8.2). **Nenhum preset muda o `--ts-on-accent`**. O Laranja fica perto do erro: **risco aceito, o Laranja fica — confirmado (aval do Victor 10/dez/2026)** (RISK-novo-4) · **Acréscimo de 14/dez/2026, pedido do Victor:** Verde-limão (`lima`) e Âmbar (`ambar`), sete presets ao todo (§8.2) |
| D2 | Defaults e nome da densidade de hoje | Defaults = a janela de hoje: `teal`, `padrao` (6 e 10 px), `100`, `confortavel`; a densidade de hoje se chama **"Confortável"**. Da pílula (D13): `grafite` e `teal`, a pílula de hoje |
| D3 | Presets de cantos e valores | **Retos** (`retos`, 2 e 4 px), **Padrão** (`padrao`, 6 e 10 px, hoje) e **Arredondados** (`arredondados`, 10 e 16 px) para `--ts-radius-sm` e `--ts-radius-md`; `--ts-radius-pill` (interruptor) fica fora (§8.2) |
| D4 | Fatores do tamanho do texto e menor tamanho | **100%, 112% e 125%** (sem 90%); cada tamanho × fator, arredondado ao px inteiro (meio para cima); o menor tamanho é 12 px (§8.2) |
| D5 | Densidades e o que mudam | **Compacta** e **Confortável**; a densidade muda as alturas de controle (−4 px na Compacta) e os `--ts-space-*` (× 0,75 na Compacta) (§8.2) |
| D6 | Modelo de salvar de Geral, Ditado e Histórico | **Salvar a cada mudança em todas as sub-páginas**, menos a chave da Groq, que mantém o botão "Salvar chave" (FR-UI-64). Herdados, sem decisão nova: a validação da FR-UI-28 (um campo inválido em Ditado segura a gravação dos outros seis até ser corrigido), a faixa de reinício da FR-UI-31 e o efeito imediato com purga da FR-HIST-20. **Confirmado (aval do Victor 10/dez/2026):** nos campos de texto e número, "mudança" é o evento `change` (sair do campo ou Enter), não cada tecla. **Decisão nova (aval do Victor 10/dez/2026), mitigação do RISK-novo-8:** encurtar "Guardar histórico por" pede confirmação antes de gravar e apagar os mais antigos; aumentar salva direto (FR-UI-68) |
| D7 | Em que sub-página fica cada card | **Geral:** chave da Groq, "Iniciar com o Windows" e o tema do app. **Ditado:** tecla, tempo para segurar, gravação máxima, idioma, modelo, sons e posição da pílula, com a faixa de reinício (FR-UI-31) e o microfone só leitura (FR-UI-27) — o microfone em Ditado está **confirmado (aval do Victor 10/dez/2026)**. **Histórico:** "Guardar histórico por". **Aparência:** cor de destaque, cantos, tamanho do texto, densidade e as cores da pílula (D13) |
| D8 | Que sub-página abre | **Sempre Geral**, menos as entradas da chave (primeira execução e "Configurar chave": Geral com foco no campo) e "Abrir Configurações" do Histórico e do Início (Histórico) |
| D9 | O que a linha com chevron faz | **Abre a escolha no lugar** — a lista suspensa personalizável de hoje, com o chevron no lugar da seta; sem tela de detalhe |
| D10 | Fase e milestone | **M2** (aberta) |
| D11 | Limiares de desempenho | **Sim:** troca visível em ≤ 100 ms do clique e resposta do `appearance:set` em ≤ 500 ms, medidos no V-AP-2 |
| D12 | Textos de interface | **Sim, como propostos**, a rever com eles na tela: Geral, Ditado, Histórico, Aparência; Cor de destaque, Cantos, Tamanho do texto, Densidade; "Não foi possível salvar a aparência"; nomes dos presets que o Victor deu (D1, D13) e os do §8.2. **Confirmados (aval do Victor 10/dez/2026)** (vieram com a D13, depois da pergunta): os grupos "Janela" e "Pílula", "Fundo da pílula", "Cor do áudio" e "Sobre este fundo, o áudio fica branco." |
| D13 | (escopo novo do Victor, 10/dez/2026) Cores da pílula | **No escopo, só cor:** fundo (Grafite padrão, Vermelho, Laranja, Azul) e cor do áudio — barras e ponto de gravação — (Teal padrão, Branco, Vermelho, Laranja, Azul). Texto da pílula ≥ 4,5:1 em todo fundo, com tons próprios por fundo onde preciso; áudio ≥ 3:1 contra o fundo, com **substituição por Branco** quando não passa (o pedido deixava escolher entre substituir e proibir; a substituição está no §12 — **confirmado (aval do Victor 10/dez/2026)**) ou tem o mesmo nome do fundo (**confirmado (aval do Victor 10/dez/2026)**: Vermelho sobre Vermelho passa no número, 3,26) (§8.2, FR-UI-65…67). Opacidade, posição, tamanho e estilo ficam fora. Pelo `PillState`, sem canal novo; vale no próximo estado da pílula, sem reiniciar (§10) |

**Dependências (não são perguntas desta spec):**

- **ADR-13 (Lucide): aceita** pelo Victor em 10/dez/2026 (`docs/DECISIONS.md`). O chevron das linhas é Lucide.
- **design-system D13/D14 (paleta neutra e pílula grafite), registradas em 10/dez/2026 e commitadas no `c5cac70`:** a
  dependência da T4 e da T6 está satisfeita; os valores do §8.2 foram medidos contra elas (RISK-novo-3).

### 17.1 Definition of Ready (`docs/templates/README.md`, estágio 2)

Conferido em 10/dez/2026:

- [x] Zero `[PRECISA ESCLARECER]` aberto (D1–D13 decididas acima).
- [x] Os quatro diagramas presentes: wireframe (§7.1), sequência (§8.1), ER (§9.1) e fluxograma (§11.1).
- [x] Fluxograma bate com os FR nos dois sentidos (conferência no fim do §11.1, FR-UI-43…68).
- [x] §2.1 preenchido.
- [x] Cada FR tem ao menos um critério DADO/QUANDO/ENTÃO (§14, critérios 1–30).
- [x] Cada NFR aplicável tem limiar numérico e verificação (§6; D11).
- [x] **Dados fechados em [`docs/DATABASE.md`](../../DATABASE.md)** — registrado em 10/dez/2026, marcado **planejado**
      (seção "`appearance` — planejado"): as seis subchaves com tipo, valores aceitos e default, a regra de inválido
      (`config_invalid_field` `field: "appearance"`, os seis defaults), `version` em `1`, quem grava (`withAppearance`,
      pela fila única) e a falha (`write_failed`).
- [x] **Contrato registrado em [`docs/API.md`](../../API.md)** — registrado em 10/dez/2026, marcado **planejado**
      (seção "Aparência (`appearance:set`) — planejado", a linha na tabela de canais, a nota no `pill:state`, o
      `setAppearance` do preload e o `write_failed` na tabela de códigos): `appearance:set`, `AppStatus.appearance`,
      `AppearanceResult`, `PillState.pillAppearance` e os eventos `appearance_changed` e `appearance_write_failed`.
- [x] Constituição conferida (§0), sem violação; a revisão da D14 da `design-system` tem o aval do Victor (D13).
- [x] Nenhuma dependência, provedor ou serviço novo; a ADR-13, de que o chevron depende, foi aceita.
- [x] Milestone conferida: M2 aberta em `docs/milestones/` e no SDD §29 (D10).

**Status:** as onze linhas do checklist estão fechadas desde 10/dez/2026 — o `DATABASE.md` e o `API.md` receberam o
campo e o contrato do §9 e do §10 como **planejado** (a parte da T1 que é só documentação, adiantada para antes do
gate). **Aprovada pelo Victor em 10/dez/2026**, com os pontos "derivado, a confirmar" do §17 confirmados, o RISK-novo-4
aceito e o RISK-novo-8 mitigado pela confirmação da FR-UI-68. Implementação em andamento (§18).

---

## 18. Anexo — tarefas (não há ferramenta de tarefas: elas vivem aqui e no doc-pai da milestone)

**M2 — Aparência personalizável, cores da pílula e Configurações em sub-páginas** (D10)

*Objetivo:* a pessoa ajusta acento, cantos, texto e densidade da janela principal e o fundo e a cor do áudio da pílula,
salvos na hora, e acha cada preferência numa sub-página de Configurações que salva sozinha.

*Requisitos:* FR-UI-43 · FR-UI-44 · FR-UI-45 · FR-UI-46 · FR-UI-47 · FR-UI-48 · FR-UI-49 · FR-UI-50 · FR-UI-51 ·
FR-UI-52 · FR-UI-53 · FR-UI-54 · FR-UI-55 · FR-UI-56 · FR-UI-57 · FR-UI-58 · FR-UI-59 · FR-UI-60 · FR-UI-61 · FR-UI-62 ·
FR-UI-63 · FR-UI-64 · FR-UI-65 · FR-UI-66 · FR-UI-67 · FR-UI-68

*Resultados:* campo `appearance` (seis subchaves) no `config.json`; canal `appearance:set`; `PillState` com as cores da
pílula; tokens de aparência e da pílula em `tokens.css` com contraste testado por preset; `main-window.css` sem medida de
densidade literal; Configurações em quatro sub-páginas com auto-salvar.

Subtarefas:

1. T1 — **Dados e contrato:** `docs/API.md` e `docs/DATABASE.md` primeiro (a parte de documentação fecha o gate,
   §17.1); `shared/appearance.ts` (tipos, listas, `isAppearance`, `effectivePillMeter`), `AppConfig.appearance`,
   `defaultConfig`, `normalizeConfig` e `withAppearance`; TEST-novo-1. (FR-UI-43, FR-UI-54) — **feito (12/dez/2026)**
2. T2 — **Main e ponte:** `AppearanceSetting` (sem `electron`), `asAppearanceInput`, `Channel.AppearanceSet`, handler por
   `handleWindow` em `index.ts`, `AppStatus.appearance` no `buildStatus`, eventos `appearance_changed` e
   `appearance_write_failed`; `setAppearance` no preload e em `global.d.ts`; TEST-novo-2 e TEST-novo-3. (FR-UI-53,
   FR-UI-54, FR-UI-55) — **feito (12/dez/2026)**
3. T3 — **Medidas para tokens, sem mudança visual:** classificar os px literais de `main-window.css` (**74** no `04ae6a6` e 78 na árvore em
   10/dez/2026, comentários removidos — recontar) — ficam literais os de forma (bordas de 1 px, ícones de 16 px, deslocamentos de
   1–3 px); viram tokens em `tokens.css` as alturas e larguras de controle (36, 34, 32, 28 px…) e o que a densidade deve
   mover; trocar o comentário "sem token próprio" do `main-window.css`; teste que só aceita px literal da lista
   permitida; V-AP-1. (FR-UI-49, FR-UI-50) — **feito (12/dez/2026)**
4. T4 — **Tokens de aparência:** depois da D13/D14 commitadas — indireção pelos seis primitivos de acento nos blocos de tema (§8);
   blocos `:root[data-accent]`, `[data-radius]`, `[data-font-scale]`, `[data-density]` com os valores do §8.2;
   TEST-novo-4 (preset × tema, raio ≥ 0, menor texto ≥ 12 px, bandeja e marca lendo o default). (FR-UI-45, FR-UI-46,
   FR-UI-47, FR-UI-48, FR-UI-49, FR-UI-51) — **feito (12/dez/2026)**
5. T5 — **Configurações em sub-páginas:** sub-navegação; cards com rótulo de grupo e linhas "rótulo … valor >"
   (chevron Lucide, lista suspensa no lugar); distribuição pela D7; auto-salvar de Geral, Ditado e Histórico pelos
   canais de hoje, com "Salvar chave" mantido (D6) e a confirmação antes de encurtar a retenção (FR-UI-68); entradas da primeira execução, "Configurar chave" e "Abrir
   Configurações"; sub-página Aparência com os quatro controles da janela e os dois da pílula, aplicação otimista,
   rollback e regra do pedido mais recente; atributos postos antes de mostrar `#app`; textos em `strings.ts`;
   TEST-novo-5, TEST-novo-7 e `strings.test.ts`. (FR-UI-44, FR-UI-52, FR-UI-56, FR-UI-57, FR-UI-58, FR-UI-59, FR-UI-60,
   FR-UI-61, FR-UI-62, FR-UI-63, FR-UI-64, FR-UI-68) — **feito (12/dez/2026)**
6. T6 — **Cores da pílula:** depois da D13/D14 commitadas — `pillAppearance` no `PillState` (`shared/ipc.ts`); leitor
   `pillAppearance` em `SessionDeps`, ligado ao `AppearanceSetting` em `index.ts`, e o `setPill` juntando o resultado;
   `data-pill-bg` e `data-pill-meter` no `.pill` em `pill.ts`; blocos `.pill[data-pill-bg]` e `.pill[data-pill-meter]`
   em `tokens.css` com os valores do §8.2; aviso da substituição na linha "Cor do áudio"; TEST-novo-4 (parte da
   pílula), TEST-novo-6; V-AP-12, V-AP-13. (FR-UI-51, FR-UI-65, FR-UI-66, FR-UI-67) — **feito (12/dez/2026)**
7. T7 — **Documentação afetada** (§16), com a numeração definitiva no SDD. — **feito (12/dez/2026)**: no SDD, FR-UI-43…68, TEST-022…028 (TEST-novo-1…7), RISK-041…046 (RISK-novo-1, 2, 4, 6, 7, 8; o 3 fica travado pelo TEST-025, o 5 não colidiu e o 9 foi resolvido na `design-system` e no `DESIGN.md`) e PEND-013.
8. T8 — **Testes + self-review:** `npm run typecheck`, `npm test`, roteiro V-AP-1…14 com o resultado anotado aqui. — **parcial (12/dez/2026)**: `npm run typecheck` limpo e `npm test` 484/484; o roteiro V-AP-1…14 fica com o Victor (PEND-013). Desvio anotado: a linha "Tema" de Geral mantém o botão "Seguir o sistema" da FR-UI-42, sem o chevron do wireframe (`DESIGN.md` §19).
