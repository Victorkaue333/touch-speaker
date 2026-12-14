# Primeira execução guiada — spec

> Criado: 14/dez/2026 · Autor: agente de IA (Claude), para revisão do Victor Alves · Status: proposta | **aprovada** (aval do Victor em 14/dez/2026, D1–D9 com as recomendações marcadas, inclusive o ditado de teste na própria janela) | implementada
> Implementação: T1–T6 no código em 14/dez/2026; falta o roteiro V-ONB (T7, PEND-020) para passar a `implementada`
> Origem: pedido do Victor (14/dez/2026), inspirado num app parecido (Arara, licença MIT — **só a ideia**, nada de
> código, texto, ícone ou arte dele): "primeira execução guiada, passo a passo — boas-vindas; chave da Groq
> (colar, validar, link para criar a chave); no macOS, permissões de Acessibilidade e Microfone; testar
> microfone; conhecer/testar a tecla; primeiro ditado de teste num campo da própria janela; pronto. Pode pular
> passos; reabrir o guia depois em Configurações."
> Fase: M2 (app com interface) · Requisitos: FR-UI-99…128 (registrados no SDD 1.11 e aceitos com a spec em 14/dez/2026, SDD 1.15 — §20)
> Contrato: SDD (`docs/spec/spec-driven-development.md`) · Decisões relacionadas: ADR-02, ADR-03, ADR-04, ADR-07,
> ADR-08, ADR-11
> Depende de: [`microfone-e-atalho`](microfone-e-atalho.md) (aprovada e no código em 14/dez/2026, commit `7823db8`) — "Testar microfone"
> (canais `mic-test:*`, árbitro `MicTestArbiter`), card de estado do microfone e "Trocar atalho" (`hotkey:set`).
> Esta spec **usa** essas peças e não as redefine. **IDs:** os desta spec são FR-UI-99…128; os da irmã,
> FR-UI-69…98, aparecem com o nome dela ("`microfone-e-atalho` FR-UI-N" ou "de lá"). Os dois blocos foram
> registrados no SDD 1.11 na mesma passada, sem colidir (§20).
> Revisa: [`janela-principal`](janela-principal.md) (FR-UI-06, FR-UI-35, Q4, §12 "marca persistida", critério 38,
> VJ20, RISK-028), [`aparencia-personalizavel`](aparencia-personalizavel.md) (FR-UI-59) e
> [`distribuicao-windows-macos`](distribuicao-windows-macos.md) (D14, parte da T5) — lista na §19.
> Milestone: M2 — [`docs/milestones/M2-app-com-interface.md`](../../milestones/M2-app-com-interface.md)

Na primeira vez que o Touch Speaker abre, em vez de cair direto em Configurações com o foco no campo da chave,
a janela principal mostra um **guia de primeiros passos**: boas-vindas, a chave da Groq (com o link para criar
uma), no macOS as permissões de Acessibilidade e Microfone, o teste do microfone, o teste da tecla e um primeiro
ditado de verdade num campo da própria janela — até a tela "Pronto". Todo passo, menos as boas-vindas e o
"Pronto", pode ser pulado; o guia inteiro também. Depois, o guia volta por um botão em Configurações e, enquanto
não for concluído, por um card no Início. É para quem baixou o instalador e nunca ditou: sai do guia sabendo
que funciona, em vez de descobrir no primeiro ditado num app de verdade que faltava alguma coisa.

> **Notas da implementação (14/dez/2026)** — o que o código fixou onde a spec deixava margem:
>
> - A `microfone-e-atalho` entrou antes (commit `7823db8`): os passos 4 e 5 saíram completos. O D9, o RISK-086 e o
>   ramo "Reiniciar agora da troca de tecla" da FR-UI-122 ficaram sem efeito; o RISK-091 fechou (a tecla nova vale na
>   hora). A PEND-020 ficou só com o roteiro V-ONB.
> - Endereço do `groq-keys` conferido na T2 em fonte pública: o quickstart da Groq (`console.groq.com/docs/quickstart`)
>   leva "create an API Key" a `/keys` — `https://console.groq.com/keys`, fixo em `APP_LINKS`
>   (`frontend/src/main/main-window-ipc.ts`).
> - A retomada abre pelo hash `#onboarding-resume` (`section: "onboarding-resume"` no `main_window_opened`), para começar
>   no primeiro passo pendente (FR-UI-106); a primeira execução usa `#onboarding` e começa nas boas-vindas.
> - `--onboarding-resume` só sai de `permissions:retry` `relaunch` com `onboardingDone: false` — o painel de permissões é
>   o mesmo no passo 3 e em Configurações › Geral; todo outro reinício ("Reiniciar agora", bandeja, atualização) tira a
>   flag (`relaunchArgs` em `settings.ts`), e ela nunca é lida do `second-instance`.
> - `onboarding_finished` leva os resultados como campos planos (`outcome`, `welcome`, `groq_key`, `permissions`,
>   `microphone`, `hotkey`, `test_dictation`), porque o log só aceita valores simples; a falha de gravação registra
>   `onboarding_write_failed`.
> - "Mesmo componente" (FR-UI-109, 112, 114, 116): o card da chave de Configurações, o painel de permissões, o card
>   Microfone com "Testar microfone" e o "Trocar atalho" do Início são **movidos** para o passo enquanto ele aparece e
>   voltam ao fechar o guia — sem cópia nem id duplicado. Sair de um passo encerra o teste e o modo de troca.
> - `permissions:state` também chega no Windows (só `platform` importa lá): o guia precisa saber se tem 6 ou 7 passos.
>   O main o manda logo antes da resposta de `app:get-status` e junto de cada `app:status`.
> - "Continuar" dos passos 2–6 fica desabilitado até o passo estar feito; "Pular este passo" está sempre lá.
> - O `settings:save` tem oito chaves (a `microfone-e-atalho` tirou a `hotkey`), não nove.

---

## 0. Constituição (gate — preencher ANTES de desenhar, reconferir DEPOIS)

| Decisão fixa | Esta feature respeita? | Nota |
| --- | --- | --- |
| ADR-01 — Electron + TypeScript estrito, sem bundler | sim | HTML + CSS + TS da janela principal, sem framework; o programa `tsconfig.main-window.json` ganha o guia |
| ADR-02 — `uiohook-napi`; só a tecla configurada e o `Esc` são identificados | sim | O passo da tecla **não** cria evento novo do hook: observa o `recording` que já existe no `AppStatus` (`AppStatus.recording` em `frontend/src/shared/ipc.ts`), que sobe quando a tecla configurada inicia uma sessão (D5). Nenhuma outra tecla é lida |
| ADR-03 — clipboard + Ctrl+V via `SendInput`, clipboard restaurado, fallback em janela elevada | sim | O ditado de teste usa o caminho normal. A janela do próprio app não é elevada (a menos que o app inteiro seja, e aí `selfElevated` desliga o bloqueio — `frontend/src/main/insert/win32-driver.ts:18-20`), então `targetBlocksPaste` não bloqueia (`frontend/src/main/insert/inserter.ts:63-69`, `insert/win32.ts:110-123`) |
| ADR-04 — Groq Whisper, áudio inteiro ao soltar | sim | O ditado de teste é um ditado comum. Nenhuma chamada nova à Groq (D3) |
| ADR-05 — sem limpeza por IA | sim | Não toca o `Refiner` |
| ADR-06 — sem backend; o app não é distribuído com chave | sim | A chave continua digitada pela pessoa; o guia só leva até o console da Groq |
| ADR-07 — sala limpa em relação ao Typeless | sim | Nada do Typeless. A inspiração declarada é outro app (Arara, MIT): **só a ideia** de um guia em passos; nenhum código, texto, ícone, arte ou ordem de tela copiados — textos escritos do zero em `strings.ts` |
| ADR-08 — chave no `safeStorage`, nunca no renderer, log ou `config.json` | sim | O passo 2 usa o mesmo `groq-key:set` de Configurações (`frontend/src/main/credentials.ts`); o guia nunca lê a chave de volta |
| ADR-11 — macOS 13+ arm64, diferenças atrás de `PermissionsPort` | sim | O passo 3 usa o `PermissionsPort` (`frontend/src/main/permissions.ts:30-38`) e os três canais `permissions:*` já desenhados na `distribuicao-windows-macos` §10 |
| C1 Privacidade por padrão | sim | O texto do campo de teste fica só no renderer: não vai por IPC, log nem disco pelo guia (o ditado em si segue as regras do histórico — D6). O log do guia leva só nomes de passo e resultados de lista fechada |
| C2 Nunca roubar o foco | **com ressalva** | O guia abre sozinho uma única vez, na primeira execução, antes de qualquer sessão — a mesma exceção da FR-UI-35. Mas no passo 6 a janela do Touch Speaker **é o app em foco** durante um ditado, de propósito (ver tabela abaixo). A pílula continua `focusable: false`; nada muda de foco por causa do ditado |
| C3 Nunca digitar lixo | sim | O ditado de teste cai num campo de texto do próprio app; o filtro de silêncio e o "Nada ouvido" valem como sempre |
| C4 Falha visível | sim | Todo passo mostra o estado com glifo e texto; falha ao gravar a marca do guia aparece na janela (FR-UI-123) |
| C5 Provedores trocáveis | sim | Não toca `Transcriber` nem `Refiner` |
| C6 Sem segredo em app distribuído | sim | Nenhum segredo novo |
| C7 Sala limpa | sim | Ver ADR-07 |
| C8 Escopo da fase | sim | Tudo M2; nada de conta, login ou backend (Fase 4) |
| Windows primeiro | sim | Os passos valem nos dois sistemas; o passo 3 só existe no macOS (ADR-11 já aceita) |
| Produto em pt-BR; texto só em `strings.ts` | sim | Textos novos em `MainWindowStrings` (`frontend/src/shared/ipc.ts`) |
| `SessionController` é o único dono do estado da sessão | sim | O guia não cria estado de sessão: o ditado de teste é uma sessão comum; o guia só lê `recording`, `keyboardHook`, `groqKey` e `hotkey` do `AppStatus` |
| Código em `frontend/` é a fonte de fato; rastreia ao PRD/SDD/código | sim | Rastreia ao pedido do Victor, à FR-UI-35 (que ele substitui), à D14/T5 da distribuição e ao `AppStatus` existente |
| Nenhum segredo em doc ou diff | sim | O endereço do console da Groq não é segredo |
| Sem dependência, provedor ou serviço novo sem ADR | sim | Nenhuma dependência; o link abre o console da Groq no navegador — o provedor já é a Groq (ADR-04) |

**Violação exige justificativa:**

| O que fura | Por que é necessário | Alternativa rejeitada e por quê | Aval |
| --- | --- | --- | --- |
| C2 (ressalva): durante o ditado de teste do passo 6, o app em foco é a própria janela principal | É a única forma de provar a cadeia inteira (tecla → gravação → Groq → colagem) sem colar em outro app que a pessoa não escolheu. Nada **muda** de foco: a pessoa já está na janela, clicou em "Continuar" e o campo recebe o foco por ação dela; a pílula segue sem foco nem clique | Pedir que a pessoa abra o Bloco de Notas e dite lá: mais um passo fora do guia, o guia não vê se deu certo (o texto está em outro processo) e o teste deixa de ser verificável. Modo de teste na sessão que não cola (só mostra o texto): não prova a colagem, que é o elo que mais falha (ADR-03, BR-009) e põe estado novo no `SessionController` | Victor |
| FR-UI-35 / Q4 da `janela-principal` e §12 "marca persistida de primeira execução" (rejeitada lá) | O guia precisa saber, entre aberturas, se a pessoa já o concluiu, para o card "Continuar a configuração" no Início; o `config.json` ausente só diz "primeira abertura", não "terminou o guia" | Sem marca (só o `config.json` criado agora): quem fecha o guia no meio não tem como voltar a ele, a não ser por Configurações. `localStorage` da janela: a decisão de 12/dez/2026 da barra lateral recolhível foi "sem `localStorage`", e o `config.json` é o lugar de preferência persistida (`docs/DATABASE.md`) | Victor |

> Sem `[PRECISA ESCLARECER]` aberto nesta spec; as escolhas que dependem do Victor estão no §17 com o default
> recomendado.

### 0.1 Diagramas obrigatórios

| # | Diagrama | Seção |
| --- | --- | --- |
| 1 | Wireframe do guia (moldura, passos 2, 3, 5 e 6, estados esquecíveis) | §7.1 |
| — | Diagrama de estados do guia (`stateDiagram-v2`, pedido do Victor) | §7.2 |
| 2 | UML de sequência (primeira execução, chave, permissões, ditado de teste, concluir, reinício no meio) | §8.1 |
| 3 | ER (`config.json` com o campo novo, `groq-key.bin`, `dictations`, `main.log`) | §9.1 |
| 4 | Fluxograma do usuário | §11.1 |

---

## 1. O problema, na tela

### 1.1 A primeira abertura só mostra um campo de chave

Hoje, na primeira execução sem chave salva, a janela abre sozinha em Configurações › Geral com o foco no campo
da chave (`frontend/src/main/index.ts:601-603`, `shouldOpenOnFirstRun` em `frontend/src/main/settings.ts:111`;
a página escolhe a seção pelo hash — `location.hash === '#settings'` em `frontend/src/renderer/main-window/main-window.ts`). Quem acabou
de instalar vê um formulário: não sabe de onde vem a chave (o caminho "console.groq.com → API Keys" só está nos
docs — `docs/INTEGRATION.md:69`), não sabe qual é a tecla nem se o microfone está ouvindo. A primeira prova de
que tudo funciona é o primeiro ditado num app de verdade — e, se falhar, a pessoa não sabe qual elo quebrou.

### 1.2 A chave errada só aparece no primeiro ditado

O `groq-key:set` só confere o formato defensivo (sem espaço nem caractere de controle, tamanho máximo —
`frontend/src/main/credentials.ts:40-46`). Testar a chave na Groq ao salvar foi **rejeitado pelo Victor em
18/out/2026** (`janela-principal` D5, linha 1427; alternativa rejeitada na linha 1191): "a chave errada aparece
no primeiro ditado como `invalid_api_key`". O pedido novo diz "validar"; esta spec propõe que a validação seja
**o ditado de teste do passo 6** (D3), sem chamada nova.

### 1.3 No macOS, os diálogos do sistema chegam antes de qualquer explicação

Na abertura do app no Mac sem Acessibilidade, o main já chama o diálogo do sistema
(`permissions.promptAccessibility()`, `frontend/src/main/index.ts:389`) e, com o hook de pé e o microfone
`not-determined`, o diálogo do microfone (`index.ts:383-385`). Numa primeira execução, isso aparece **antes** de
a pessoa ver qualquer tela do app. A tela de permissões que deveria explicar o porquê (D14 e T5 da
`distribuicao-windows-macos`, FR-MAC-02…05) ainda não existe: só a bandeja tem "Abrir Ajustes de
Acessibilidade…" e "Tentar de novo" (`index.ts:547-561`). É a PEND-011 (parte da T5).

### 1.4 Nada no app testa o microfone nem a tecla

Não há medidor nem tela de "aperte a tecla". A spec irmã [`microfone-e-atalho`](microfone-e-atalho.md) cria o
"Testar microfone", o "Trocar atalho" e o estado do microfone; esta spec só os encaixa no guia.

> **Problema independente, já registrado:** a primeira sílaba cortada (RISK-011) e a falha silenciosa do hook
> (corrigida pela FR-PKG-15) não são resolvidas aqui; o guia só as torna visíveis mais cedo.

---

## 2. Objetivo e não-objetivos

**Objetivo:** na primeira execução, levar a pessoa da janela recém-aberta a um ditado que funcionou de ponta a
ponta dentro do próprio app, em no máximo 7 passos, cada um pulável, e deixar o guia ao alcance depois.

**Não-objetivos:**

- Testar a chave na Groq ao salvar (chamada HTTP nova) — rejeitado pelo Victor (`janela-principal` D5); a
  validação é o ditado de teste (D3). Se o Victor quiser a chamada, é revisão do D5 (opção B do D3).
- Redefinir medidor de microfone, troca de tecla ou estado do microfone — são da
  [`microfone-e-atalho`](microfone-e-atalho.md).
- Mover para Aplicativos, item de login no Mac e segunda abertura (o resto da T5 da distribuição — FR-MAC-14,
  15, 16) — continuam na `distribuicao-windows-macos`.
- Tutorial de recursos avançados (pontuação por voz, legenda ao vivo, histórico, aparência) — o guia ensina só
  o gesto básico; os interruptores ficam em Configurações › Ditado.
- Conta, login, telemetria de funil (Fase 4) — a medida é só o log local (§2.1).
- Mostrar o guia a quem já usa o app — campo ausente = concluído (FR-UI-101).
- Modo de teste especial na sessão (não colar, não salvar no histórico) — o teste é um ditado comum (D6).

### 2.1 Produto — a quem serve e como se mede

| | |
| --- | --- |
| **Para quem** | quem recebeu o instalador pelo link do Victor (D19 da distribuição) e nunca compilou o app — o amigo do Mac, convidados no Windows; secundário: o próprio Victor numa máquina nova |
| **Dor** | "Instalei, abriu uma tela pedindo uma chave que eu não sei onde pegar, e quando apertei a tecla no Word nada aconteceu — não sei se é o microfone, a tecla ou a chave." |
| **Elo do fluxo que fortalece** | todos, na primeira vez: **tecla** (passo 5), **gravação** (passo 4, microfone), **transcrição** (chave, passo 2), **inserção** (passo 6) e **pílula** (vista nos passos 5 e 6) |
| **Hipótese** | Acreditamos que o guia faz quem acabou de instalar chegar a um ditado que funcionou na primeira sessão, e saberemos que deu certo quando, nas primeiras execuções que voltarem por `main.log`, houver `onboarding_finished` com `outcome: "completed"` e o passo `test_dictation` em `done`. Não mexe nas hipóteses H1–H4 do `PROJECT_CONTEXT.md`; o ditado de teste só dá à pessoa uma primeira amostra da H1 (qualidade do Whisper em pt-BR) |
| **Como se mede** | `main_window_opened` com `trigger: "first_run"` e `section: "onboarding"`; `onboarding_finished` com `outcome` e o resultado de cada passo (`done` / `skipped` / `not_shown`) — só nomes de lista fechada, nunca texto (C1). Sem telemetria: o `main.log` volta à mão (D6 da distribuição). Guia fechado no meio = `main_window_opened` sem `onboarding_finished` na mesma execução |
| **Custo de não fazer** | o primeiro contato de cada convidado é um formulário e um ditado às cegas; no Mac, dois diálogos do sistema sem contexto e a T5 continua sem tela (PEND-011) |
| **Alcance × esforço** | toca 100% das primeiras execuções e 0% do uso diário (só o card até concluir) × ~3–4 dias (guia, 2 canais novos, campo novo, tela de permissões, roteiro) |

> Muda o que a pessoa vê na primeira abertura: o `README.md` (seção Download / primeiros passos) passa a dizer
> que o guia abre sozinho; o `strings.ts` ganha os textos do guia.

---

## 3. Rastreabilidade

| Origem | Referência |
| --- | --- |
| Pedido | Victor, 14/dez/2026 (cabeçalho) |
| Spec que esta revisa | `janela-principal` FR-UI-06, FR-UI-35, Q4, D5, §12, critério 38, VJ20, RISK-028; `aparencia-personalizavel` FR-UI-59; `distribuicao-windows-macos` D14, T5, FR-MAC-02…05, §10 (canais `permissions:*`) |
| Spec irmã (dependência) | [`microfone-e-atalho`](microfone-e-atalho.md) — medidor, troca de tecla, estado do microfone |
| SDD | PEND-011 (distribuição: tela de permissões T5), PEND-007 (roteiro VJ), RISK-011, RISK-013 (`Esc` chega ao app em foco), BR-013 (`no_api_key`), C1–C8 |
| Código atual | `frontend/src/main/index.ts:383-389` (diálogos do Mac na abertura), `index.ts:547-561` (ações da bandeja e reinício), `index.ts:601-603` (abertura da primeira execução); `frontend/src/main/config.ts:184-204` (`loadConfig` com `created`); `frontend/src/main/settings.ts:111` (`shouldOpenOnFirstRun`); `frontend/src/main/main-window.ts:15-16` (`MainWindowTrigger`, `MainWindowSection`), `main-window.ts:133-134` (hash); `frontend/src/shared/ipc.ts`, interface `AppStatus`; `frontend/src/main/permissions.ts:30-38` (`PermissionsPort`); `frontend/src/main/index.ts:163-164` (janela sem `window.open` nem navegação) |
| Referência externa | Arara (MIT) — só a ideia de guia em passos, descrita com palavras próprias; nenhum artefato dele entra no repositório |
| Endereço da chave | `docs/INTEGRATION.md:69` ("console.groq.com → API Keys → Create API Key") |

A feature não consta como requisito no PRD nem no SDD: entra pelo pedido do Victor. Prever linha no `CHANGELOG`
e os IDs da §20 no SDD no mesmo PR da implementação.

---

## 4. Atores e permissões

| Ator | O que pode | Como o código confere |
| --- | --- | --- |
| pessoa | navega os passos, cola a chave, aciona links e botões, aperta a tecla configurada e o `Esc`, dita no campo de teste, pula passos ou o guia | o hook só distingue tecla configurada, `Esc` e `other` (`frontend/src/main/keyboard.ts`) |
| processo main | abre a janela no guia (primeira execução, retomada após reinício), grava `onboardingDone` pela fila única do `config.json`, abre o endereço fixo da Groq, lê e pede permissões | `ConfigWriter.update` (`config.ts:243-271`); validação de remetente, chaves exatas e listas fechadas em todo IPC novo (`main-window-ipc.ts`) |
| renderer da janela principal | mostra os passos, guarda o texto do campo de teste só em memória, envia `onboarding:finish` e `app:open-link` | `contextIsolation`, `sandbox`, preload mínimo (`frontend/src/preload/main-window.ts`); sem navegação nem `window.open` (`index.ts:163-164`) |
| macOS (TCC) | concede Acessibilidade e Microfone | `PermissionsPort` (`permissions.ts`) |
| navegador padrão | recebe o endereço fixo do console da Groq | `shell.openExternal` só com a URL fixa do main (Security Guide §9) |
| Groq | transcreve o ditado de teste como qualquer outro | `GroqTranscriber`, sem mudança |

---

## 5. Requisitos funcionais

IDs definitivos FR-UI-99…128, registrados no SDD 1.11 como proposta (§20).

### 5.1 Quando o guia aparece e o que ele grava

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-UI-99 | QUANDO o app abre e o `config.json` foi criado nesta abertura (`loadConfig` com `created: true`) O SISTEMA DEVE abrir a janela principal no guia, no passo 1, depois de a bandeja existir e antes de qualquer sessão de ditado, com o log `main_window_opened` `trigger: "first_run"`, `section: "onboarding"` — **com ou sem chave salva** (D2). Substitui a abertura em Configurações da FR-UI-35/FR-UI-59 | pedido; FR-UI-35 | P1 |
| FR-UI-100 | QUANDO o app abre e o `config.json` já existia O SISTEMA DEVE não abrir o guia sozinho, qualquer que seja o valor de `onboardingDone` (Q4 da `janela-principal`), salvo a retomada da FR-UI-122 | Q4; FR-UI-06 | P1 |
| FR-UI-101 | QUANDO o `config.json` é criado O SISTEMA DEVE gravá-lo com `onboardingDone: false`; QUANDO um `config.json` existente não tem o campo O SISTEMA DEVE tratá-lo como `true`, sem reescrever o arquivo e sem `config_invalid_field`; SE o campo existe e não é booleano ENTÃO O SISTEMA DEVE tratá-lo como `true` e registrar `config_invalid_field` com `field: "onboardingDone"` (BR-012) | pedido ("usuários existentes não veem"); D2 | P1 |
| FR-UI-102 | QUANDO a pessoa conclui o guia ("Concluir" no passo 7) ou o pula ("Pular o guia") O SISTEMA DEVE gravar `onboardingDone: true` pela fila única do `config.json`, mudando só esse campo (`withOnboardingDone`, como `withTheme`), e registrar `onboarding_finished` | D4 | P1 |
| FR-UI-103 | QUANDO a pessoa fecha a janela com o guia no meio O SISTEMA DEVE não gravar nada, manter `onboardingDone: false` e não reabrir o guia sozinho nas aberturas seguintes (FR-UI-100) | D4 | P1 |

### 5.2 A moldura do guia

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-UI-104 | ENQUANTO o guia está aberto O SISTEMA DEVE ocupar a área de conteúdo da janela principal sem a barra lateral, mostrando um passo por vez com título, "Passo n de N" (N = 7 no macOS, 6 no Windows, sem o passo 3), "Voltar" (menos no passo 1), a ação principal do passo, "Pular este passo" (nos passos 2–6) e "Pular o guia" (nos passos 1–6) | pedido; D1 | P1 |
| FR-UI-105 | QUANDO um passo é mostrado O SISTEMA DEVE pôr o foco no título do passo (como o foco no título das seções da janela) e anunciar o resultado das verificações do passo numa região `aria-live="polite"`, sempre com glifo **e** texto | DESIGN §13; `design-system` | P1 |
| FR-UI-106 | QUANDO o guia é aberto pelo card do Início ou pela retomada após reinício O SISTEMA DEVE começar no primeiro passo entre 2 e 3 ainda não satisfeito pelo estado (chave `stored`; no Mac, Acessibilidade e Microfone `granted`), ou no passo 4 se os dois estão satisfeitos; QUANDO aberto por "Abrir o guia de primeiros passos" em Configurações O SISTEMA DEVE começar no passo 1 | D4 | P2 |
| FR-UI-107 | ENQUANTO o guia está aberto O SISTEMA DEVE mostrar como já satisfeito (✓, com "Continuar") todo passo cujo resultado vem do estado do app — chave `stored` (passo 2), permissões `granted` (passo 3) —, sem pedir de novo | D4 | P2 |

### 5.3 Os passos

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-UI-108 | QUANDO o passo 1 (boas-vindas) é mostrado O SISTEMA DEVE dizer em uma frase o que o app faz, listar os passos que vêm a seguir e oferecer "Começar" e "Pular o guia" | pedido | P1 |
| FR-UI-109 | QUANDO o passo 2 (chave da Groq) é mostrado O SISTEMA DEVE oferecer o mesmo campo, a mesma validação e as mesmas mensagens da chave em Configurações › Geral (`groq-key:set`, FR-UI-18…20), e, com a chave salva com sucesso, marcar ✓ e habilitar "Continuar"; SE o `groq-key:set` falha (`invalid_format`, `encryption_unavailable`, `write_failed`) ENTÃO O SISTEMA DEVE mostrar a mensagem de Configurações e não avançar sozinho | pedido; ADR-08 | P1 |
| FR-UI-110 | QUANDO a pessoa aciona "Criar uma chave na Groq" no passo 2 O SISTEMA DEVE pedir ao main, por `app:open-link` com `target: "groq-keys"`, que abra no navegador padrão o endereço fixo do console da Groq, sem navegar a janela | pedido; `docs/INTEGRATION.md:69`; Security Guide §9 | P1 |
| FR-UI-111 | QUANDO o passo 2 é mostrado com a chave em `env` (só desenvolvimento) O SISTEMA DEVE dizer que a chave do `.env` está em uso e permitir salvar uma chave no app, como Configurações | ADR-08 | P3 |
| FR-UI-112 | QUANDO o app roda no macOS O SISTEMA DEVE mostrar o passo 3 (permissões) com o painel de permissões da D14 da distribuição: estado de Acessibilidade e Microfone (`permissions:state`), "Abrir Ajustes de Acessibilidade" e "Abrir Ajustes de Microfone" (`permissions:open`), "Permitir microfone", "Tentar de novo" e "Reabrir o Touch Speaker" (`permissions:retry`), com os comportamentos das FR-MAC-02…05; QUANDO o app roda no Windows O SISTEMA DEVE não mostrar o passo 3 | pedido; D14/T5 da distribuição; D7 | P1 |
| FR-UI-113 | ENQUANTO o guia da primeira execução está aberto no macOS O SISTEMA DEVE não disparar sozinho o diálogo de Acessibilidade (`promptAccessibility`, hoje na abertura — `index.ts:389`) nem o pedido automático de Microfone que o `startHook` faz ao subir o hook em qualquer gatilho (`startup`, `retry`, `activate` — `index.ts:383-385`); o diálogo de Acessibilidade só sai do passo 3, e o de Microfone só de "Permitir microfone" no passo 3 ou do teste do passo 4 (`microfone-e-atalho` FR-UI-77). Sem o guia aberto, vale o comportamento de hoje | §1.3; D8 | P1 |
| FR-UI-114 | QUANDO o passo 4 (microfone) é mostrado O SISTEMA DEVE embutir o card de estado do microfone e o "Testar microfone" da spec `microfone-e-atalho` (FR-UI-71…79 e 83…85 de lá: teste de 5 s na pílula escondida, medidor, desfecho), marcar ✓ quando o desfecho for "Ouvimos você" e encerrar o teste ao sair do passo, como ela encerra ao sair do Início | pedido; `microfone-e-atalho` | P1 |
| FR-UI-115 | SE o teste do passo 4 termina sem sinal, com `mic_denied` ou `mic_unavailable` ENTÃO O SISTEMA DEVE mostrar a mensagem e o caminho que a `microfone-e-atalho` define (FR-UI-73, 76, 84 de lá) e, no macOS, também "Voltar às permissões" (passo 3) | C4; FR-MAC-05 | P1 |
| FR-UI-116 | QUANDO o passo 5 (tecla) é mostrado O SISTEMA DEVE mostrar a tecla em uso (`AppStatus.hotkey`, pelo nome do sistema — FR-MAC-10), o gesto ("segure para falar; um toque liga o mãos livres; `Esc` cancela") e o "Trocar atalho" da `microfone-e-atalho` (FR-UI-87…95 de lá, com as regras dela: só com a sessão parada e o hook rodando), e pedir "toque a tecla e depois aperte `Esc`" | pedido; D5 | P1 |
| FR-UI-117 | QUANDO, no passo 5, `AppStatus.recording` passa a `true` O SISTEMA DEVE marcar "✓ A tecla funcionou" e pedir o `Esc`; QUANDO `recording` volta a `false` O SISTEMA DEVE marcar o passo como feito e habilitar "Continuar" | D5 | P1 |
| FR-UI-118 | SE `AppStatus.keyboardHook` é `false` no passo 5 ENTÃO O SISTEMA DEVE mostrar "o teclado não está disponível" com o caminho — no macOS, "Voltar às permissões"; no Windows, o "Tentar de novo" da bandeja; SE `AppStatus.groqKey` é `none` ou `unreadable` no passo 5 ENTÃO O SISTEMA DEVE avisar que, sem a chave, a tecla só mostra o aviso na pílula e não grava (a sessão recusa com `no_api_key` antes de gravar — `frontend/src/main/session.ts:156-158`, então o `recording` nunca sobe), com "Voltar ao passo da chave"; nos dois casos, mantém "Pular este passo" | FR-PKG-15; FR-MAC-02; BR-013; C4 | P1 |
| FR-UI-119 | QUANDO o passo 6 (ditado de teste) é mostrado O SISTEMA DEVE mostrar um campo de texto da própria janela com o foco nele e a instrução "segure a tecla, diga uma frase e solte"; QUANDO aparece texto no campo (evento `input` do campo) O SISTEMA DEVE marcar "✓ Funcionou" e habilitar "Continuar". O texto do campo não sai do renderer pelo guia: não vai por IPC, log nem disco, e some ao fechar o guia | pedido; C1; D3 | P1 |
| FR-UI-120 | SE, ao entrar no passo 6, `AppStatus.groqKey` é `none` ou `unreadable` ENTÃO O SISTEMA DEVE avisar que falta a chave, com "Voltar ao passo da chave", sem bloquear "Pular este passo"; no macOS, SE falta Acessibilidade ENTÃO O SISTEMA DEVE avisar que o texto não vai ser colado sozinho, com "Voltar às permissões" | BR-013; FR-MAC-07; C4 | P1 |
| FR-UI-121 | QUANDO, no passo 6, `recording` volta a `false` e em 10 s nada chega ao campo O SISTEMA DEVE mostrar a dica "Não apareceu? A pílula disse o motivo. Se ela falou da chave, volte ao passo da chave; se disse 'Texto copiado', cole com Ctrl+V (⌘V no Mac) no campo" — e colar à mão também marca ✓ | D3; BR-009; FR-MAC-07 | P2 |
| FR-UI-122 | QUANDO o app reinicia por pedido feito de dentro do guia ("Reabrir o Touch Speaker" do passo 3; ou o "Reiniciar agora" da troca de tecla do passo 5, só se a D9 da `microfone-e-atalho` — tecla nova vale na hora — for recusada) com `onboardingDone: false` O SISTEMA DEVE reabrir a janela no guia (FR-UI-106), com o log `main_window_opened` `trigger: "onboarding_resume"` | FR-MAC-03; D4 | P1 |
| FR-UI-123 | QUANDO o passo 7 (pronto) é mostrado O SISTEMA DEVE listar cada passo como feito (✓) ou pulado, lembrar o gesto e a tecla, e oferecer "Concluir", que grava `onboardingDone: true` (FR-UI-102) e leva ao Início; SE a gravação falha ENTÃO O SISTEMA DEVE avisar na janela ("Não deu para salvar que o guia terminou — ele pode aparecer de novo no Início") e ainda assim levar ao Início (C4) | pedido | P1 |

### 5.4 Depois do guia

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-UI-124 | ENQUANTO `onboardingDone` é `false` O SISTEMA DEVE mostrar no Início o card "Continuar a configuração", que abre o guia (FR-UI-106); com `true`, o card não aparece | pedido ("reabrir o guia depois"); D4 | P2 |
| FR-UI-125 | QUANDO Configurações › Geral é mostrada O SISTEMA DEVE oferecer "Abrir o guia de primeiros passos", que abre o guia no passo 1; concluir ou pular de novo grava `true` outra vez (idempotente) | pedido | P2 |
| FR-UI-126 | QUANDO o main recebe `onboarding:finish` O SISTEMA DEVE aceitar só a janela principal como remetente e só o payload com as chaves exatas `outcome` e `steps`, de listas fechadas; qualquer outro é descartado com `ipc_rejected` | NFR-05; Security Guide | P1 |
| FR-UI-127 | QUANDO o main recebe `app:open-link` O SISTEMA DEVE aceitar só a janela principal e só `{ target: "groq-keys" }`, abrir a URL fixa do main e nunca uma URL vinda do renderer; outro payload é `ipc_rejected` | Security Guide §9 | P1 |
| FR-UI-128 | QUANDO um ditado de teste termina O SISTEMA DEVE tratá-lo como qualquer ditado: entra no histórico e em "Seu uso" conforme a retenção, e registra `dictation_done` como sempre | D6 | P2 |

**Casos de borda:**

- **Toque acidental no passo 5 seguido de fala:** é um mãos livres de verdade. Se a pessoa falar em vez de
  apertar `Esc`, o ditado termina pelo fim automático (2,5 s de silêncio — `ditado-por-voz` §4.7) e o texto é
  colado na janela, onde nenhum campo editável tem o foco — o Ctrl+V não faz nada visível; o texto fica no
  histórico (FR-UI-128). Sem fala, 8 s depois a pílula diz "Nada ouvido". Os dois casos também marcam o passo
  (o `recording` subiu e desceu).
- **`Esc` no passo 5 chega à janela** (RISK-013): o guia não liga nenhuma ação ao `Esc`.
- **Foco muda durante o ditado de teste** (RISK-006): se a pessoa clicar em outro app, o texto vai para ele; o
  passo não marca ✓ e mostra a dica da FR-UI-121.
- **Microfone ocupado ou sem permissão:** passo 4 (FR-UI-115); no passo 6, a pílula mostra `mic_unavailable`
  / `mic_denied` como sempre e a dica da FR-UI-121 aparece.
- **Sem rede, chave inválida, limite da Groq** no ditado de teste: a pílula mostra `network_error`,
  `invalid_api_key` ou `rate_limited`; a dica da FR-UI-121 leva de volta à chave. É a "validação" da chave (D3).
- **Clipboard com imagem** antes do ditado de teste: backup e restauração como sempre (BR-010).
- **App inteiro elevado** (aberto como administrador): `selfElevated` desliga o bloqueio, a colagem funciona
  (`insert/win32-driver.ts:18-20`).
- **Duas telas:** com a própria janela em foco, `foregroundWindowRect` devolve `null` para janela do próprio
  processo (`insert/win32.ts:127-134`) e a pílula cai na tela do mouse (`pill-placement.ts:44-46`) — que é onde
  a pessoa está clicando.
- **`config.json` apagado** para voltar aos padrões: o guia aparece de novo (mesmo estado de quem instalou —
  RISK-028 da `janela-principal`, que esta spec mantém).
- **`config.json` inválido** na abertura: `loadConfig` devolve `created: false` e os padrões (`config.ts:198-203`):
  o guia não abre; `onboardingDone` padrão é `true`.
- **Gravação no limite de 5 min** no passo 6: como qualquer ditado (BR-011).
- **Chave salva no passo 2 enquanto uma sessão grava:** vale no próximo ditado, como em Configurações.
- **Segunda abertura do app com o guia aberto:** `second-instance` mostra a janela que já está no guia
  (`index.ts`, FR-UI-04) — sem trocar de seção.
- **Janela fechada pelo X durante o passo 4:** o medidor libera o microfone, como define a `microfone-e-atalho`.

---

## 6. Requisitos não-funcionais

| Categoria | Requisito (com limiar) | Como se verifica |
| --- | --- | --- |
| Performance / abertura | guia visível em ≤ 1,5 s depois do `app_ready` na primeira execução, no PC do Victor | diferença entre os carimbos de `app_ready` e `main_window_opened` no `main.log` + cronômetro no V-ONB-1 |
| Performance / troca de passo | ≤ 100 ms entre o clique e o passo seguinte desenhado; nenhuma troca de passo faz rede | DevTools (F12 em `npm run dev`), aba Performance, 5 trocas |
| Tempo do guia | guia completo em ≤ 3 min por quem já tem a chave da Groq copiada | cronômetro no V-ONB-2 |
| Latência do ditado | o ditado de teste continua no NFR-01 (soltar → texto p50 ≤ 1,5 s) | `total_ms` do `dictation_done` do teste |
| Consumo em repouso | NFR-03 inalterado (≤ 220 MB parado na bandeja): a janela é destruída ao fechar, como hoje; ao sair do passo 4 ou fechar a janela, o teste do microfone fecha no limite da `microfone-e-atalho` (indicador do sistema apaga em ≤ 500 ms — critério 9 / NFR-15 de lá) | Gerenciador de Tarefas depois de fechar o guia; V-ONB-5 |
| Privacidade (C1, NFR-04) | 0 bytes do texto do campo de teste em IPC, log ou disco pelo guia; o log do guia só tem `outcome` e os resultados de passo; a chave nunca volta ao renderer | review + leitura do `main.log` depois do roteiro (V-ONB-12) |
| Segurança Electron (NFR-05) | 2 canais novos validados no main (remetente, chaves exatas, listas fechadas); URL do console fixa no main; CSP da janela intacta; os 3 canais `permissions:*` validados como a distribuição §10 define | TEST-055, TEST-056 + review |
| Foco (C2) | o guia abre sozinho no máximo 1 vez por instalação (primeira execução) + retomadas pedidas pela pessoa; 0 aberturas sozinhas durante uma sessão; a pílula continua `focusable: false` | V-ONB-1, V-ONB-9; TEST-054 |
| Acessibilidade | foco no título a cada passo; resultados em `aria-live="polite"`; glifo + texto; contraste ≥ 4,5:1 (tokens da `design-system`); guia inteiro por teclado (Tab, Enter, Espaço); com "reduzir movimento", troca de passo sem animação; nenhuma ação no `Esc` | V-ONB-11 (Narrador no Windows; VoiceOver no Mac quando houver Mac) |
| Observabilidade | `main_window_opened` ganha `section: "onboarding"` e os `trigger` `first_run`/`onboarding_resume`; evento novo `onboarding_finished` `{ outcome, steps }` com valores de lista fechada | TEST-055 + `main.log` real |
| Degradação | falha ao gravar `onboardingDone` mostra aviso na janela e não prende a pessoa no guia; medidor ou troca de tecla indisponíveis (spec irmã não entregue) → o passo mostra "Pular este passo" e o guia segue | V-ONB-10; RISK-086 |
| i18n | N/A — pt-BR; textos em `strings.ts` | — |
| Fuso horário | N/A — o guia não mostra data nem hora | — |

---

## 7. Telas e estados

**Onde monta:** janela principal — `frontend/src/renderer/main-window/index.html` ganha a seção
`data-panel="onboarding"` (fora da barra lateral); `main-window.ts` ganha a navegação de passos;
`main-window.css` os estilos com os tokens de `tokens.css`. A seção abre pelo hash `#onboarding`
(`MainWindowSection` ganha `'onboarding'`, `frontend/src/main/main-window.ts:16`). O passo 3 é o painel de
permissões da D14, também reutilizado fora do guia (§19). O medidor e a troca de tecla são os componentes da
`microfone-e-atalho`, embutidos.

**Onde NÃO aparece:** na pílula (nenhum estado novo — o ditado de teste usa os estados de sempre); na bandeja
(nenhum item novo); durante uma sessão de ditado, o guia nunca **abre** sozinho.

| Estado da pílula | O que muda |
| --- | --- |
| `hidden`, `listening`, `transcribing`, `notice`, `error` | nada: nos passos 5 e 6 a pílula se comporta como em qualquer ditado |

**Interação:** botões e campos da janela; a tecla configurada e o `Esc` nos passos 5 e 6, pelo hook de sempre.

### 7.1 Wireframe — diagrama 1 de 4

Baixa fidelidade. Cores, espaçamento e ícones saem da `design-system` e do `docs/DESIGN.md`.

```text
┌─ Touch Speaker ──────────────────────────────────────────────────────────┐
│                                                     Passo 2 de 7         │
│  ● ● ○ ○ ○ ○ ○        (pontos de progresso; o atual também em texto)     │
│                                                                          │
│  Sua chave da Groq                                       (título, foco)  │
│  O Touch Speaker manda o áudio para a Groq com a sua própria chave.      │
│                                                                          │
│  [ cole a chave aqui ......................... ]  [ Salvar chave ]       │
│  ✓ Chave salva                                     (aria-live)           │
│                                                                          │
│  Não tem uma?  [ Criar uma chave na Groq ↗ ]                             │
│                                                                          │
│  ─────────────────────────────────────────────────────────────────────── │
│  [ Voltar ]          Pular este passo · Pular o guia        [ Continuar ]│
└──────────────────────────────────────────────────────────────────────────┘
```

Passo 3 (só macOS) — o painel de permissões da D14, como desenhado na distribuição §7.1:

```text
│  Permissões do macOS                                                     │
│  ✗ Acessibilidade   ouvir a tecla de ditado e colar o texto              │
│     [ Abrir Ajustes de Acessibilidade ]  [ Tentar de novo ]              │
│  ? Microfone        gravar enquanto você fala                            │
│     [ Permitir microfone ]                                               │
│  estado esquecível: ✓ Acessibilidade concedida — falta reabrir o app     │
│     [ Reabrir o Touch Speaker ]   (volta direto ao guia — FR-UI-122)    │
```

Passo 5 — a tecla:

```text
│  Sua tecla de ditado: Ctrl direito            [ Trocar atalho ]          │
│  Segure para falar · um toque liga o mãos livres · Esc cancela           │
│                                                                          │
│  Toque a tecla agora e depois aperte Esc.                                │
│  ✓ A tecla funcionou — agora aperte Esc        (aria-live)               │
│                                                                          │
│  estado esquecível (hook fora):                                          │
│  ✗ O teclado não está disponível — use "Tentar de novo" no ícone da      │
│    bandeja  (no Mac: [ Voltar às permissões ])                           │
```

Passo 6 — o ditado de teste:

```text
│  Seu primeiro ditado                                                     │
│  Segure Ctrl direito, diga uma frase e solte. O texto aparece aqui.      │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │ |                                         (campo com o foco)       │  │
│  └────────────────────────────────────────────────────────────────────┘  │
│  ✓ Funcionou!                                   (aria-live)              │
│                                                                          │
│  estados esquecíveis:                                                    │
│  ! Falta a chave da Groq         [ Voltar ao passo da chave ]            │
│  ? Não apareceu? A pílula disse o motivo… (dica da FR-UI-121)           │
```

Passo 7 — pronto:

```text
│  Tudo pronto                                                             │
│  ✓ Chave da Groq   ✓ Permissões   – Microfone (pulado)                   │
│  ✓ Tecla           ✓ Primeiro ditado                                     │
│  Em qualquer app: segure Ctrl direito, fale e solte.                     │
│                                                       [ Concluir ]       │
```

Início, enquanto `onboardingDone` é `false`: card "Continuar a configuração" acima de "Como ditar", com o
botão "Continuar". Configurações › Geral: linha "Guia de primeiros passos" com "Abrir o guia".

Duas telas: a janela abre centralizada na tela do mouse, como hoje. O layout não muda com `pill.position`.

### 7.2 Estados do guia

```mermaid
stateDiagram-v2
    state "Fechado" as Fechado
    state "1 Boas-vindas" as P1
    state "2 Chave da Groq" as P2
    state "3 Permissoes - so macOS" as P3
    state "4 Microfone" as P4
    state "5 Tecla" as P5
    state "6 Ditado de teste" as P6
    state "7 Pronto" as P7
    state "Concluido - onboardingDone true" as Fim

    [*] --> P1: primeira execucao FR-UI-99
    Fechado --> P1: Configuracoes, Abrir o guia FR-UI-125
    Fechado --> P2: card do Inicio ou retomada FR-UI-106
    P1 --> P2: Comecar
    P2 --> P3: Continuar ou Pular - macOS
    P2 --> P4: Continuar ou Pular - Windows
    P3 --> P4: Continuar ou Pular
    P4 --> P5: Continuar ou Pular
    P5 --> P6: Continuar ou Pular
    P6 --> P7: Continuar ou Pular
    P6 --> P2: Voltar ao passo da chave
    P6 --> P3: Voltar as permissoes - macOS
    P3 --> Fechado: Reabrir o Touch Speaker - reinicia e retoma FR-UI-122
    P7 --> Fim: Concluir FR-UI-123
    P1 --> Fim: Pular o guia FR-UI-102
    P4 --> Fim: Pular o guia
    P6 --> Fim: Pular o guia
    P2 --> Fechado: fechar a janela - nada gravado FR-UI-103
    P5 --> Fechado: fechar a janela
    Fim --> Fechado
```

"Pular o guia" e "fechar a janela" existem em todos os passos de 1 a 6; o diagrama mostra alguns para não
poluir. "Voltar" leva sempre ao passo anterior que se aplica ao sistema.

Dentro de cada passo, o resultado é um de três: `pendente`, `feito` (✓) ou `pulado`. Os passos 2 e 3 começam
como `feito` quando o estado do app já os satisfaz (FR-UI-107).

---

## 8. Arquitetura — onde isso encaixa

**Lados envolvidos:** main (`index.ts`, `main-window.ts`, `main-window-ipc.ts`, `config.ts`, `settings.ts`,
`strings.ts`), preload da janela principal (`preload/main-window.ts`), renderer da janela principal
(`renderer/main-window/`), tipos (`shared/ipc.ts`) e um módulo puro novo `shared/onboarding.ts`.

**Componente novo ou existente?** Existente, na maior parte:

| Peça | Hoje | Com esta spec |
| --- | --- | --- |
| Abertura na primeira execução | `shouldOpenOnFirstRun(configCreated, keyState)` → Configurações (`settings.ts:111`, `index.ts:603`) | `shouldOpenOnboarding(configCreated)` → `mainWindow.show('first_run', 'onboarding')`; a chave deixa de decidir (D2) |
| `config.json` | sem o campo | `onboardingDone`: `defaultConfig` com `true` (ausente = concluído), `loadConfig` grava `false` só quando cria o arquivo; `normalizeConfig` lê o booleano; `withOnboardingDone` na fila única |
| `MainWindowTrigger` / `MainWindowSection` | 4 triggers / `home`, `settings` | + `onboarding_resume` / + `onboarding` (hash `#onboarding`) |
| `AppStatus` | `groqKey`, `keyboardHook`, `recording`, `hotkey`… (interface `AppStatus`, `shared/ipc.ts`) | + `onboardingDone: boolean` (para o card) |
| Chave no passo 2 | `groq-key:set` de Configurações | o mesmo canal e o mesmo componente |
| Passo 3 | não existe (T5 pendente) | painel de permissões da D14, com os 3 canais `permissions:*` da distribuição §10, como desenhados lá |
| Diálogos do Mac na abertura | sempre que falta (`index.ts:383-389`) | adiados quando o guia da primeira execução abre (D8) |
| Reinício | `app.relaunch()` (`index.ts:536-537`, `558-559`) | com `onboardingDone: false` e a janela no guia, o main reinicia com o argumento fixo `--onboarding-resume` (string do main, nunca do renderer) |
| Medidor, troca de tecla | — | da `microfone-e-atalho`, embutidos nos passos 4 e 5 |

**Lógica pura ou presa ao Electron?** Puro e testável com `node:test`:

- `shared/onboarding.ts` — a lista de passos por sistema (`steps(platform)`), o passo inicial por entrada
  (`firstStep(entry, state)` — FR-UI-106), quais passos o estado já satisfaz (FR-UI-107) e o validador do payload
  de `onboarding:finish`.
- `config.ts` — `onboardingDone` em `defaultConfig`/`normalizeConfig`/`loadConfig` e `withOnboardingDone`.
- `settings.ts` — `shouldOpenOnboarding(configCreated, argv)` (primeira execução ou `--onboarding-resume` com
  `onboardingDone: false`).

Presos ao Electron: `shell.openExternal`, `app.relaunch`, a janela — roteiro manual.

**Provedor externo?** Nenhum novo. O link abre o console da Groq no navegador; o app não fala com ele.

**Estado:** o `SessionController` continua o dono único da sessão; o guia só **lê** o `AppStatus` que ele já
alimenta (`onRecordingChange`). O passo atual do guia vive só no renderer, em memória (não é persistido — §12).

**Configuração:** campo novo `onboardingDone` (§9).

```text
primeira execução: loadConfig cria config.json (onboardingDone false)
  → bandeja → app_ready → shouldOpenOnboarding → janela #onboarding (passo 1)
  → passo 2: groq-key:set (igual Configurações) · app:open-link groq-keys → navegador
  → passo 3 (Mac): permissions:state / open / retry
  → passo 4: Testar microfone (microfone-e-atalho)
  → passo 5: tecla → SessionController.start → app:status recording true → Esc → recording false
  → passo 6: campo com foco → tecla → pílula grava → Groq → TextInserter → Ctrl+V no campo → input → ✓
  → passo 7: onboarding:finish → ConfigWriter.update(withOnboardingDone) → Início
```

### 8.1 UML de sequência — diagrama 2 de 4

```mermaid
sequenceDiagram
    actor U as Pessoa
    participant M as Main
    participant W as Janela principal (guia)
    participant OS as macOS TCC
    participant H as Hook de teclado
    participant P as Pilula
    participant G as Groq
    participant B as Navegador

    M->>M: loadConfig cria config.json com onboardingDone false
    M->>M: bandeja, app_ready
    opt macOS com o guia da primeira execucao
        M->>M: nao chama promptAccessibility nem requestMicrophone - FR-UI-113
    end
    M->>W: show first_run, hash onboarding, log main_window_opened
    W->>M: app:get-status
    M-->>W: AppStatus com onboardingDone false
    U->>W: Comecar
    U->>W: cola a chave e Salvar
    W->>M: groq-key:set
    alt formato invalido ou cifra indisponivel
        M-->>W: ok false com o codigo
        W-->>U: mensagem de Configuracoes, sem avancar
    else salva
        M-->>W: ok true
        W-->>U: chave salva, Continuar
    end
    opt Criar uma chave na Groq
        W->>M: app:open-link groq-keys
        M->>B: openExternal da URL fixa
    end
    opt macOS - passo 3
        M->>W: permissions:state
        U->>W: Abrir Ajustes de Acessibilidade
        W->>M: permissions:open accessibility
        M->>OS: abre o painel fixo dos Ajustes
        U->>W: Tentar de novo
        W->>M: permissions:retry retry
        alt macOS exige reabrir
            M-->>W: permissions:state needsRelaunch true
            U->>W: Reabrir o Touch Speaker
            W->>M: permissions:retry relaunch
            M->>M: relaunch com --onboarding-resume
            M->>W: show onboarding_resume - FR-UI-122
        else hook inicia
            M-->>W: permissions:state accessibility granted
        end
    end
    Note over W,P: passo 4 - mic-test da spec microfone-e-atalho, na pilula escondida, sem redefinir
    U->>H: toque na tecla - passo 5
    H->>M: start, SessionController grava
    M->>W: app:status recording true
    U->>H: Esc
    H->>M: cancel
    M->>W: app:status recording false
    U->>W: Continuar - passo 6, campo com foco
    U->>H: segura a tecla, fala, solta
    H->>M: start e stop
    M->>P: recorder:start, listening, recorder:stop
    P->>M: recorder:result
    M->>G: transcricao
    alt erro - sem chave, chave invalida, sem rede
        G-->>M: erro
        M->>P: pill:state error
        W-->>U: dica da FR-UI-121 apos 10 s
    else texto
        G-->>M: texto
        M->>W: clipboard e Ctrl+V no campo em foco
        W-->>U: input no campo, Funcionou
    end
    U->>W: Concluir - passo 7
    W->>M: onboarding:finish outcome completed, steps
    M->>M: ConfigWriter.update withOnboardingDone, log onboarding_finished
    alt gravou
        M-->>W: ok true
    else falhou
        M-->>W: ok false
        W-->>U: aviso, segue para o Inicio
    end
```

---

## 9. Modelo de dados

**Onde vive:** `config.json` (`frontend/src/main/config.ts`).

**Muda o formato de dado persistido?** **Sim, de forma aditiva**, como `theme`, `appearance`, `voiceCommands`
e `liveCaption`: campo novo com valor padrão, `version` continua `1`, sem spec de migração. O que é **novo** é o
default assimétrico — quem cria o arquivo grava `false`; quem lê um arquivo sem o campo entende `true` —, para
que quem já usa o app não veja o guia (FR-UI-101). Isso entra no `docs/DATABASE.md` com essa explicação. Por que
não reusar campo existente: nenhum campo diz "o guia terminou"; `config.json` criado agora (o sinal da FR-UI-35)
só vale na primeira abertura e se perde ao fechar.

| Onde | Campo | Tipo | Default | Faixa válida e o que acontece se for inválido |
| --- | --- | --- | --- | --- |
| `config.json` | `onboardingDone` | boolean | `false` ao **criar** o arquivo; `true` quando **ausente** num arquivo existente | não booleano → `true` com `config_invalid_field` (`field: "onboardingDone"`); o arquivo não é reescrito na leitura |

- **Escrita:** só pela fila única `ConfigWriter.update` (`config.ts:243-271`), com `withOnboardingDone(raw, true)`
  mudando só esse campo — nunca pelo `settings:save`, que exige chaves exatas (nove hoje; oito se a
  FR-UI-97 da `microfone-e-atalho` entrar).
- **Unicidade / idempotência:** gravar `true` de novo não muda nada.
- **Retenção:** o campo vive enquanto o `config.json` existir; apagar o arquivo mostra o guia de novo.
- **Privacidade:** o guia **nunca** grava o texto do campo de teste, a chave ou o resultado do medidor. O
  ditado de teste vai para `dictations` só pelas regras do histórico (D6), como qualquer ditado.
- **Log:** `onboarding_finished` com `outcome` (`completed` | `skipped`) e `steps` (objeto com as chaves
  `welcome`, `groq_key`, `permissions`, `microphone`, `hotkey`, `test_dictation`, cada uma `done` | `skipped` |
  `not_shown`).

### 9.1 ER — diagrama 3 de 4

```mermaid
erDiagram
    CONFIG_JSON {
        int version "1, inalterado"
        string hotkey "lido no passo 5"
        int holdThresholdMs "lido no passo 5, Como ditar"
        string microphoneDeviceId "lido no passo 4, via microfone-e-atalho"
        boolean onboardingDone "NOVO - criado false, ausente true"
    }
    GROQ_KEY_BIN {
        bytes chave_cifrada "escrita pelo groq-key:set no passo 2"
    }
    DICTATIONS {
        string id
        string createdAt
        string text "ditado de teste entra como qualquer um - D6"
        int audioMs
        string status
    }
    MAIN_LOG {
        string event "main_window_opened, onboarding_finished"
        string trigger "first_run, onboarding_resume"
        string section "onboarding"
        string outcome "completed, skipped"
    }
    CONFIG_JSON ||--o| GROQ_KEY_BIN : "mesma pasta userData"
    CONFIG_JSON ||--o{ DICTATIONS : "retencao em history.retentionDays"
    CONFIG_JSON ||--o{ MAIN_LOG : "onboardingDone gravado gera onboarding_finished"
```

Nenhum índice novo; a consulta do card do Início é a leitura do campo no `AppStatus`. A idempotência vem de a
gravação ser sempre `true`.

---

## 10. Contrato

**Canais IPC** (janela principal; não são eventos de sessão, então não levam `sessionId`, como os outros canais
da janela):

| Canal | Direção | Payload | Validação no main |
| --- | --- | --- | --- |
| `onboarding:finish` | janela → main (`invoke`) | `{ outcome: 'completed' \| 'skipped', steps: { welcome, groq_key, permissions, microphone, hotkey, test_dictation: 'done' \| 'skipped' \| 'not_shown' } }` → `{ ok: true } \| { ok: false, reason: 'invalid_json' \| 'write_failed' }` | remetente = janela principal; chaves exatas nos dois níveis; valores de lista fechada; senão `ipc_rejected` (FR-UI-126) |
| `app:open-link` | janela → main (`invoke`) | `{ target: 'groq-keys' }` → `void` | remetente = janela principal; `target` de lista fechada com uma entrada; o main mapeia para a URL fixa e chama `shell.openExternal`; nunca recebe URL (FR-UI-127) |
| `app:get-status` / `app:status` | existente | `AppStatus` ganha `onboardingDone: boolean` | só o main envia |
| `permissions:state` / `permissions:open` / `permissions:retry` | existentes no desenho da distribuição §10 (ainda não no código) | **como a distribuição define** — esta spec não muda nome nem payload; acrescenta só que `permissions:retry` `relaunch`, com `onboardingDone: false`, reinicia com `--onboarding-resume` (FR-UI-122) | como a distribuição §10 |
| canais do medidor e da troca de tecla | da `microfone-e-atalho` | **definidos lá** | definidos lá |

A URL fixa do `groq-keys` é a página de chaves do console da Groq (`https://console.groq.com/keys`, que é o
"console.groq.com → API Keys" de `docs/INTEGRATION.md:69`); o endereço exato é conferido na T2 antes de entrar no
`docs/API.md`.

**HTTP (provedor externo):** nenhuma chamada nova (D3, opção A).

**Formato:** os dois canais novos, o campo novo do `AppStatus` e o argumento `--onboarding-resume` entram no
`docs/API.md` antes do código que os consome.

**Códigos de erro:** nenhum código novo na união `ErrorCode`. O passo 2 reaproveita os de `groq-key:set`.

**Efeitos colaterais:** o ditado de teste mexe no clipboard (backup e restauração, BR-010) e grava no histórico
(D6); `onboarding_finished` no log; o `config.json` ganha o campo.

**Compatibilidade:** um `config.json` com `onboardingDone` aberto por uma versão anterior do app é aceito (campo
desconhecido é preservado pelo `ConfigWriter` — `config.ts:236-242`). O hash `#onboarding` numa versão anterior
cai no Início.

---

## 11. Fluxo ponta a ponta

```text
1. app abre; config.json não existia → criado com onboardingDone false
2. macOS: com o guia a caminho, os diálogos de Acessibilidade e Microfone não saem na abertura (FR-UI-113)
3. bandeja e app_ready; janela abre em #onboarding, passo 1 (FR-UI-99)
4. passo 2: cola a chave → groq-key:set; "Criar uma chave" → app:open-link → navegador
5. passo 3 (Mac): painel de permissões; "Reabrir" reinicia e volta ao guia (FR-UI-122)
6. passo 4: medidor da microfone-e-atalho
7. passo 5: toque na tecla → recording true → Esc → recording false → ✓
8. passo 6: campo com foco; segura, fala, solta → pílula → Groq → Ctrl+V no campo → ✓
9. passo 7: Concluir → onboarding:finish → onboardingDone true → Início
   (fechar no meio: nada gravado, card no Início, guia não reabre sozinho)
```

### 11.1 Fluxograma — diagrama 4 de 4

```mermaid
flowchart TD
    A[App abre] --> B{config.json criado agora}
    B -- nao --> B1{onboardingDone false}
    B1 -- sim --> B2[/Inicio com o card Continuar a configuracao FR-UI-124/]
    B1 -- nao --> B3[/Nada abre sozinho FR-UI-100/]
    B -- sim --> C[Grava onboardingDone false FR-UI-101]
    C --> C1{macOS}
    C1 -- sim --> C2[Adia os dialogos do sistema FR-UI-113] --> D
    C1 -- nao --> D[/Janela no guia, passo 1 FR-UI-99 FR-UI-104 FR-UI-105 FR-UI-108/]
    D --> PG{Pular o guia}
    PG -- sim --> Z1[Grava true, log skipped FR-UI-102] --> INI[/Inicio/]
    PG -- nao --> K[Passo 2: chave FR-UI-109]
    K --> K0{Chave ja salva FR-UI-107}
    K0 -- sim --> K4
    K0 -- chave do .env em dev --> K0a[Diz que a do .env esta em uso, deixa salvar outra FR-UI-111] --> K1
    K0 -- nao --> K1{Tem chave}
    K1 -- nao --> K2[Criar uma chave na Groq: app:open-link validado, navegador FR-UI-110 FR-UI-127] --> K1
    K1 -- sim --> K3{groq-key:set ok}
    K3 -- nao --> K3a[/Mensagem de Configuracoes, nao avanca FR-UI-109/] --> K1
    K3 -- sim --> K4[Continuar]
    K1 -- pula --> K4
    K4 --> MAC{macOS FR-UI-112}
    MAC -- nao --> MIC
    MAC -- sim --> P3{Permissoes concedidas}
    P3 -- sim --> MIC
    P3 -- nao --> P3a[Abrir Ajustes, Permitir microfone, Tentar de novo]
    P3a --> P3b{macOS exige reabrir}
    P3b -- sim --> P3c[Reabrir: reinicia e volta ao guia FR-UI-122 FR-UI-106] --> P3
    P3b -- nao --> P3
    P3 -- pula --> MIC
    MIC[Passo 4: Testar microfone FR-UI-114] --> MIC1{Ouviu sinal}
    MIC1 -- sim --> T
    MIC1 -- negado ou ocupado --> MIC2[/Mensagem e caminho; no Mac, Voltar as permissoes FR-UI-115/] --> MIC
    MIC1 -- pula --> T
    T[Passo 5: tecla e Trocar atalho FR-UI-116] --> T0{keyboardHook e chave salva}
    T0 -- sem hook --> T0a[/Teclado indisponivel com o caminho FR-UI-118/] --> T5
    T0 -- sem chave --> T0b[/Sem chave a tecla nao grava, Voltar ao passo da chave FR-UI-118/] --> K
    T0 -- sim --> T1{recording subiu}
    T1 -- sim --> T2[Tecla funcionou, aperte Esc FR-UI-117] --> T3{recording desceu}
    T3 -- sim --> T5[Continuar]
    T1 -- pula --> T5
    T5 --> S[Passo 6: campo com foco FR-UI-119]
    S --> S0{Tem chave e, no Mac, Acessibilidade}
    S0 -- nao --> S0a[/Aviso com Voltar ao passo FR-UI-120/] --> K
    S0 -- sim --> S1{Texto chegou ao campo}
    S1 -- sim --> S2[Funcionou, historico como sempre FR-UI-128] --> F
    S1 -- nao em 10 s --> S3[/Dica: veja a pilula, volte a chave ou cole a mao FR-UI-121/] --> S1
    S1 -- pula --> F
    F[/Passo 7: resumo FR-UI-123/] --> F1[Concluir: onboarding:finish FR-UI-126 FR-UI-102]
    F1 --> F2{Gravou}
    F2 -- sim --> INI
    F2 -- nao --> F3[/Aviso, segue FR-UI-123/] --> INI
    INI --> X{Abrir o guia em Configuracoes}
    X -- sim --> D2[/Guia no passo 1 FR-UI-125/]
    X -- nao --> END[/Uso normal/]
    D -- fechar a janela --> FX[/Nada gravado; card no Inicio FR-UI-103/]
```

Conferência FR × ramo: FR-UI-99…128 aparecem nos ramos (FR-UI-111 em K0a; FR-UI-127 em K2; FR-UI-126 em F1;
FR-UI-122 em P3c; FR-UI-106 e 107 em K0 e P3c). Não há ramo sem FR.

---

## 12. Alternativas consideradas

| Alternativa | Por que foi rejeitada |
| --- | --- |
| Janela própria do guia (pequena, sem barra lateral) | Segunda janela com preload, CSP, IPC e ciclo de vida próprios; duplica o campo da chave e o painel de permissões; no Mac, mais uma janela que leva o ícone ao Dock (D10 da distribuição). Dentro da janela principal tudo já existe (D1) |
| Testar a chave na Groq ao salvar (`GET /openai/v1/models`) | Rejeitado pelo Victor em 18/out/2026 (`janela-principal` D5): contrato HTTP novo e uma requisição a mais. O ditado de teste prova a chave **e** o resto da cadeia (D3, opção B se o Victor revisar o D5) |
| Guia reabre sozinho a cada abertura até ser concluído | Fura a Q4 da `janela-principal` ("só na primeira execução… em nenhum outro momento"); quem fecha de propósito seria interrompido toda vez. O card no Início resolve sem abrir janela (D4, opção B) |
| Guardar o passo em que a pessoa parou | Mais estado persistido; o que importa (chave, permissões) já se deriva do estado do app (FR-UI-106, FR-UI-107) |
| Modo de teste na sessão (não cola; não salva no histórico) | Põe estado novo no `SessionController` e deixa de provar a colagem, o elo que mais falha (D6) |
| Evento novo do hook para "a tecla foi apertada", sem iniciar sessão | Canal novo saindo do hook e um modo especial do `HotkeyController`; o `recording` do `AppStatus` já diz o mesmo e ainda ensina o `Esc` (D5) |
| Ditado de teste no Bloco de Notas | Fora do guia, o guia não vê o resultado; não dá para marcar ✓ (tabela do §0) |
| `localStorage` para a marca do guia | Decisão de 12/dez/2026 (barra lateral): sem `localStorage`; preferências persistidas vivem no `config.json` |
| Sem marca, só o `config.json` criado agora | Sem como mostrar o card a quem fechou no meio; "reabrir pelo Início" deixaria de existir |

---

## 13. Riscos

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| RISK-086 — a `microfone-e-atalho` não é aprovada ou atrasa | passos 4 e 5 sem medidor e sem "Trocar atalho" | ordem das tarefas (§18) põe os passos 4 e 5 depois dela; até lá, o passo 4 fica fora (não mostrado, `not_shown`) e o passo 5 funciona só com o `recording` (sem "Trocar atalho") — decisão registrada em PEND-020 |
| RISK-087 — no passo 5, a pessoa fala em vez de apertar `Esc` | texto colado onde nenhum campo editável tem foco: some da tela (fica no histórico) | instrução "toque e aperte `Esc`"; o fim automático do mãos livres (2,5 s / 8 s) encerra; histórico guarda (FR-UI-128); caso de borda escrito |
| RISK-088 — no Mac, adiar os diálogos e a pessoa fechar o guia antes do passo 3 | hook parado até a próxima abertura | a barra de menus já mostra "falta permissão de Acessibilidade" com "Abrir Ajustes…" e "Tentar de novo" (FR-MAC-02/03, no código); a próxima abertura volta ao comportamento de hoje (FR-UI-113) |
| RISK-089 — o macOS exige reabrir o app depois da Acessibilidade e o guia se perde | a pessoa cai no Início sem saber que faltam passos | `--onboarding-resume` (FR-UI-122) + card no Início |
| RISK-090 — o passo 6 é verificado só pelo `input` do campo | se a pessoa digitar no campo, o passo marca ✓ sem ditado | aceito: o guia é ajuda, não prova; o `dictation_done` no log mostra se houve ditado |
| RISK-091 — hoje a troca de tecla só vale depois de reiniciar (FR-DICT-13, FR-UI-31) | o passo 5 testaria a tecla antiga | com a D9 da `microfone-e-atalho` aceita, a tecla nova vale na hora (`hotkey:set` → `app:status`) e o risco some; recusada, o passo mostra a tecla **em uso** (`AppStatus.hotkey`) e o reinício volta ao guia (FR-UI-122) |
| RISK-092 — ditado de teste consome cota da Groq | 1–2 requisições (cobrança mínima de 10 s cada — `legenda-ao-vivo` §1.4) | desprezível frente aos limites do plano gratuito |
| RISK-013 (SDD) — `Esc` chega também ao app em foco | no passo 5 o app em foco é a janela | o guia não liga nada ao `Esc` — fica igual |
| RISK-006 (SDD) — foco muda durante a transcrição | texto vai para outro app | fica igual; dica da FR-UI-121 |
| RISK-028 da `janela-principal` — apagar o `config.json` reabre a janela sozinha | agora reabre o **guia** | fica igual (aceito); `docs/DATABASE.md` explica |
| RISK-011 (SDD) — primeiras sílabas cortadas | o ditado de teste pode vir sem a primeira palavra | fica igual; a instrução do passo 6 diz "comece a falar depois que a pílula aparecer" |

---

## 14. Critérios de aceite

| # | Critério | Verifica |
| --- | --- | --- |
| 1 | DADO a pasta de dados sem `config.json` QUANDO o app abre ENTÃO a janela abre no guia, passo 1, e o log tem `main_window_opened` com `trigger: "first_run"` e `section: "onboarding"` — com ou sem `groq-key.bin` | FR-UI-99 |
| 2 | DADO um `config.json` existente sem `onboardingDone` QUANDO o app abre ENTÃO nada abre sozinho, o Início não mostra o card, o arquivo não é reescrito e não há `config_invalid_field` | FR-UI-100, FR-UI-101, FR-UI-124 |
| 3 | DADO `onboardingDone: "sim"` QUANDO o app abre ENTÃO vale `true` e o log tem `config_invalid_field` com `field: "onboardingDone"` | FR-UI-101 |
| 4 | DADO o guia aberto QUANDO a pessoa conclui ou pula o guia ENTÃO o `config.json` passa a ter `onboardingDone: true`, os outros campos e os desconhecidos ficam iguais, e o log tem `onboarding_finished` com o `outcome` | FR-UI-102, FR-UI-123 |
| 5 | DADO o guia no passo 3 ou 4 QUANDO a pessoa fecha a janela e reabre o app ENTÃO o guia não abre sozinho, o `config.json` continua com `false` e o Início mostra "Continuar a configuração", que abre o guia no primeiro passo não satisfeito | FR-UI-103, FR-UI-106, FR-UI-124 |
| 6 | DADO o guia aberto QUANDO cada passo aparece ENTÃO há título com foco, "Passo n de N" (7 no Mac, 6 no Windows), "Voltar" (menos no 1), "Pular este passo" (2–6) e "Pular o guia" (1–6); sem barra lateral; com a chave do `.env` em dev, o passo 2 diz que ela está em uso | FR-UI-104, FR-UI-105, FR-UI-108, FR-UI-111 |
| 7 | DADO uma chave já salva QUANDO o guia é aberto pelo card ENTÃO começa depois do passo 2, e o passo 2 aparece com ✓ se a pessoa voltar | FR-UI-106, FR-UI-107 |
| 8 | DADO o passo 2 QUANDO a pessoa cola uma chave válida e salva ENTÃO aparece "✓ Chave salva"; DADO uma chave com espaço no meio ENTÃO aparece a mesma mensagem de Configurações e o passo não avança | FR-UI-109 |
| 9 | DADO o passo 2 QUANDO a pessoa aciona "Criar uma chave na Groq" ENTÃO o navegador padrão abre a página de chaves do console da Groq e a janela continua no passo 2 | FR-UI-110, FR-UI-127 |
| 10 | DADO o Windows QUANDO o guia avança do passo 2 ENTÃO vai direto ao passo 4; DADO o macOS sem Acessibilidade QUANDO o passo 3 aparece ENTÃO mostra ✗ Acessibilidade com os botões, e nenhum diálogo do sistema apareceu antes do passo 3 | FR-UI-112, FR-UI-113 |
| 11 | DADO o passo 3 com a Acessibilidade recém-concedida e o macOS exigindo reabrir QUANDO a pessoa toca "Reabrir o Touch Speaker" ENTÃO o app reabre direto no guia, com `trigger: "onboarding_resume"` | FR-UI-122 |
| 12 | DADO o passo 4 QUANDO a pessoa fala ENTÃO o medidor da `microfone-e-atalho` se mexe e o passo marca ✓; ao sair do passo, o indicador de microfone do sistema apaga em ≤ 500 ms; DADO o microfone negado ENTÃO aparece a mensagem com o caminho (e "Voltar às permissões" no Mac) | FR-UI-114, FR-UI-115 |
| 13 | DADO o passo 5 QUANDO a pessoa toca a tecla configurada ENTÃO a pílula aparece ouvindo e o passo mostra "✓ A tecla funcionou — agora aperte Esc"; QUANDO aperta `Esc` ENTÃO a pílula mostra "Cancelado" e o passo libera "Continuar" | FR-UI-116, FR-UI-117 |
| 14 | DADO o hook indisponível QUANDO o passo 5 aparece ENTÃO mostra "o teclado não está disponível" com o caminho do sistema e "Pular este passo"; DADO a chave pulada no passo 2 QUANDO o passo 5 aparece ENTÃO mostra o aviso de que sem chave a tecla não grava, com "Voltar ao passo da chave" | FR-UI-118 |
| 15 | DADO o passo 6 com chave salva QUANDO a pessoa segura a tecla, diz uma frase e solta ENTÃO a frase aparece no campo da janela, o passo marca "✓ Funcionou", o clipboard anterior é restaurado e o ditado aparece no Histórico | FR-UI-119, FR-UI-128 |
| 16 | DADO o passo 6 sem chave salva QUANDO o passo aparece ENTÃO há o aviso com "Voltar ao passo da chave"; DADO um ditado que falhou QUANDO passam 10 s sem texto no campo ENTÃO aparece a dica da FR-UI-121 | FR-UI-120, FR-UI-121 |
| 17 | DADO a seção Configurações › Geral QUANDO a pessoa aciona "Abrir o guia" ENTÃO o guia abre no passo 1, e concluí-lo de novo deixa `onboardingDone: true` | FR-UI-125 |
| 18 | DADO um `onboarding:finish` com chave a mais, valor fora da lista ou vindo de outra janela ENTÃO nada é gravado e o log tem `ipc_rejected`; DADO um `app:open-link` com `target` desconhecido ou com uma URL ENTÃO nada abre e o log tem `ipc_rejected` | FR-UI-126, FR-UI-127 |
| 19 | DADO o `config.json` somente leitura QUANDO a pessoa conclui ENTÃO aparece o aviso e a janela vai ao Início | FR-UI-123, NFR degradação |
| 20 | DADO o roteiro inteiro feito QUANDO se lê o `main.log` ENTÃO não há texto ditado, texto do campo, nem a chave; só `outcome` e os resultados de passo | C1, NFR privacidade |
| 21 | DADO uma sessão de ditado em curso em outro app QUANDO ela grava, transcreve ou insere ENTÃO o guia não abre nem recebe foco | C2, FR-UI-100 |

**Testes previstos**

| Arquivo | O que cobre |
| --- | --- |
| `frontend/src/test/config.test.ts` (TEST-054) | `onboardingDone`: criado `false` por `loadConfig`; ausente → `true` sem aviso; não booleano → `true` com aviso; `withOnboardingDone` muda só o campo e preserva desconhecidos |
| `frontend/src/test/onboarding.test.ts` (TEST-055) | `steps('win32')` sem o passo 3 e `steps('darwin')` com ele; `firstStep` por entrada e estado (FR-UI-106); passos satisfeitos pelo estado (FR-UI-107); validador do `onboarding:finish` (chaves exatas, listas fechadas) |
| `frontend/src/test/settings.test.ts` (TEST-056) | `shouldOpenOnboarding`: criado → abre; existente → não abre; `--onboarding-resume` com `false` → abre; com `true` → não abre |
| `frontend/src/test/main-window-ipc.test.ts` (TEST-057) | `onboarding:finish` e `app:open-link`: remetente, chaves exatas, `target` fechado, `ipc_rejected`; o hash `#onboarding` aceito na navegação da janela; `AppStatus.onboardingDone` |
| `frontend/src/test/permissions.test.ts` (TEST-058) | validadores dos três `permissions:*` (os da distribuição §10) e o adiamento dos diálogos na primeira execução (FR-UI-113), com o `PermissionsSystem` falso |
| Roteiro V-ONB (abaixo) | o que depende da janela, do microfone, do teclado, da Groq e do macOS |

**Roteiro manual V-ONB** (app por `npm run dev`; ao fim, `Stop-Process` nos `electron.exe` do `touch-speaker`).
Para provocar a primeira execução: com o app fechado, renomear `%APPDATA%\Touch Speaker\config.json` (e, quando
pedido, `groq-key.bin`), como no VJ20. Os passos marcados **(Mac)** só podem ser feitos quando houver um Mac
(VDM da distribuição, PEND-011) — até lá ficam **não verificados**.

| # | Passo | Critério |
| --- | --- | --- |
| V-ONB-1 | Renomear `config.json` e `groq-key.bin`, abrir: o guia abre no passo 1 em ≤ 1,5 s; conferir `main_window_opened` no log. Repetir com `groq-key.bin` presente: o guia abre e o passo 2 vem com ✓ | 1, 7 |
| V-ONB-2 | Fazer o guia inteiro no Windows com a chave copiada, cronometrando: ≤ 3 min; `config.json` com `onboardingDone: true`; `onboarding_finished` `completed` | 4, 6 |
| V-ONB-3 | Passo 2: colar chave com espaço (mensagem), colar a certa (✓), "Criar uma chave na Groq" (navegador abre na página de chaves) | 8, 9 |
| V-ONB-4 | Abrir o app com um `config.json` antigo (sem o campo): nada abre, sem card, arquivo intacto; trocar para `"sim"`: aviso no log | 2, 3 |
| V-ONB-5 | Passo 4: falar e ver o medidor; sair do passo e conferir o indicador de microfone do Windows apagar; negar o microfone nas Configurações do Windows e ver a mensagem | 12 |
| V-ONB-6 | Passo 5: tocar Ctrl direito → pílula ouvindo + ✓; `Esc` → "Cancelado" + Continuar. Repetir falando em vez de `Esc`: o texto vai ao histórico, a janela não quebra | 13, RISK-087 |
| V-ONB-7 | Passo 6 com "ABC" no clipboard: ditar uma frase → aparece no campo, ✓, Ctrl+V manual depois cola "ABC", ditado no Histórico | 15 |
| V-ONB-8 | Passo 6 sem chave (removida em Configurações antes): aviso e "Voltar ao passo da chave"; com chave inválida: a pílula mostra `invalid_api_key` e a dica aparece em 10 s | 16 |
| V-ONB-9 | Fechar a janela no passo 4, sair, abrir: nada abre sozinho; card no Início → guia no passo 4 (chave já salva); concluir; card some. Durante um ditado no Bloco de Notas, o guia nunca abre | 5, 21 |
| V-ONB-10 | Tornar o `config.json` somente leitura e concluir: aviso e Início | 19 |
| V-ONB-11 | Guia inteiro só no teclado e com o Narrador: foco no título, resultados lidos, contraste; ligar "reduzir movimento" | NFR acessibilidade |
| V-ONB-12 | Ler o `main.log` do roteiro: nada de texto ditado, texto do campo ou chave | 20 |
| V-ONB-13 | Configurações › Geral → "Abrir o guia": passo 1; concluir de novo | 17 |
| V-ONB-14 **(Mac)** | Primeira execução no Mac sem permissões: nenhum diálogo do sistema antes do passo 3; passo 3 com ✗; "Abrir Ajustes", conceder, "Tentar de novo" ou "Reabrir" → volta ao guia; "Permitir microfone" → diálogo do macOS em pt-BR | 10, 11 |
| V-ONB-15 **(Mac)** | Passos 5 e 6 no Mac com Command direito: ✓ e texto colado com ⌘V no campo; sem Acessibilidade, aviso do passo 6 | 13, 15, 16 |

---

## 15. Rollout

1. **Ordem:** contrato no `docs/API.md` e `docs/DATABASE.md` → `config.ts` + `shared/onboarding.ts` + testes →
   main (abertura, canais, retomada, adiamento no Mac) → preload e `global.d.ts` → renderer (passos 1, 2, 6, 7,
   card, botão em Configurações) → passo 3 (painel de permissões) → passos 4 e 5 depois da `microfone-e-atalho`.
2. **Configuração nova:** `onboardingDone` em `defaultConfig` (`true`), `loadConfig` (grava `false` ao criar),
   `normalizeConfig`, `withOnboardingDone`; linha no `docs/DATABASE.md` com o default assimétrico.
3. **Dados:** aditivo, `version: 1`; sem migração.
4. **Distribuição:** chega no próximo instalador (`npm run dist:win` / Release por tag); quem atualiza já tem
   `config.json` e não vê o guia (FR-UI-101).
5. **Rollback:** reverter o commit basta. A versão anterior ignora `onboardingDone` (preservado pelo
   `ConfigWriter`) e volta a abrir Configurações na primeira execução sem chave (FR-UI-35).

---

## 16. Impacto na documentação (mesmo PR da implementação)

- [x] `docs/CHANGELOG.md` — o guia e o porquê (primeiro contato sem formulário; T5 com tela)
- [x] SDD — os IDs da §20; PEND-011 (parte da T5 fechada por esta spec); nota na FR-UI-35/Q4
- [x] `docs/DECISIONS.md` — nenhuma ADR nova
- [x] `docs/ENVIRONMENT.md` — o argumento `--onboarding-resume` (interno) e "como ver o guia de novo em dev"
- [x] `docs/API.md` — `onboarding:finish`, `app:open-link`, `AppStatus.onboardingDone`, os `permissions:*`, o
      `trigger` `onboarding_resume` e a `section` `onboarding`
- [x] `docs/DATABASE.md` — `onboardingDone` com o default assimétrico; apagar o `config.json` mostra o guia
- [x] `docs/DESIGN.md` — a seção do guia (moldura, passos, card do Início)
- [x] `README.md` — "na primeira abertura, um guia leva até o primeiro ditado"
- [x] `docs/templates/README.md` — linha no índice de specs
- [x] `CLAUDE.md` — Estado atual e a linha da janela principal

---

## 17. Decisões em aberto

Todas com o default **recomendado** marcado; decide o Victor.

| # | Questão | Opções | Recomendação | Decide |
| --- | --- | --- | --- | --- |
| D1 | Janela própria ou dentro da janela principal? | A) seção `#onboarding` da janela principal, sem a barra lateral; B) janela própria pequena | **A** — reusa chave, painel de permissões (D14 já diz "seção da janela principal"), preload, CSP e IPC; nada de segunda janela no Dock do Mac | Victor |
| D2 | Quando o guia aparece sozinho? | A) só na primeira execução (`config.json` criado agora), com ou sem chave; o campo `onboardingDone` (criado `false`, ausente = `true`) só controla o card do Início; B) a cada abertura enquanto `onboardingDone` é `false` **ou** não há chave salva (variante sugerida no pedido), com o campo ausente = `true` | **A** — mantém a Q4 ("só na primeira execução"); quem já usa não vê nada (campo ausente = concluído); a chave deixa de decidir porque o guia também cobre microfone, tecla e permissões. B obriga revisar a Q4 e interrompe quem fecha de propósito | Victor |
| D3 | Como "validar" a chave? | A) formato no `groq-key:set` (como hoje) + o ditado de teste do passo 6 como prova real (erro vira `invalid_api_key` na pílula e a dica leva de volta à chave); B) revisar o D5 da `janela-principal` e chamar a Groq ao salvar (ex.: listar modelos), com contrato HTTP novo no `API.md`/`INTEGRATION.md` | **A** — respeita a decisão do Victor de 18/out/2026 (D5) e prova a cadeia inteira, não só a chave | Victor |
| D4 | O que acontece se fechar no meio? | A) nada é gravado; `onboardingDone` fica `false`; o guia não reabre sozinho; card "Continuar a configuração" no Início e "Abrir o guia" em Configurações; reinício pedido de dentro do guia volta a ele (`--onboarding-resume`); B) reabre sozinho na próxima abertura; C) fechar = concluído | **A** — respeita a Q4, não perde o caminho de volta e cobre o "Reabrir" do Mac. A marca só vira `true` em "Concluir" ou "Pular o guia", nunca ao mostrar | Victor |
| D5 | Como o passo da tecla sabe que ela foi apertada? | A) pelo `AppStatus.recording` que já existe — o toque inicia um mãos livres de verdade, o `Esc` cancela; B) evento novo do hook sem iniciar sessão; C) fundir os passos 5 e 6 | **A** — zero canal novo, nada sai do hook além do que já sai, e ensina o `Esc`. C fica como plano B se o V-ONB-6 mostrar confusão | Victor |
| D6 | O ditado de teste entra no histórico e no "Seu uso"? | A) sim, como qualquer ditado; B) não (marca de teste na sessão) | **A** — sem estado novo no `SessionController`; a pessoa apaga no Histórico se quiser | Victor |
| D7 | A tela de permissões da T5 (D14 da distribuição) vira o passo 3? | A) sim: esta spec entrega o painel de permissões e os três canais `permissions:*` como a distribuição §10 os desenha, usado no passo 3 **e** fora do guia (card "Permissões do macOS" em Configurações › Geral, só no Mac); o resto da T5 (FR-MAC-14, 15, 16) fica na distribuição; B) não: o passo 3 só aponta para os Ajustes e a T5 segue separada | **A** — é a mesma tela; fazer duas vezes é desperdício. Os FR-MAC continuam com os IDs deles | Victor |
| D8 | No Mac, adiar os diálogos do sistema na primeira execução? | A) sim, enquanto o guia da primeira execução está aberto: os diálogos saem dos botões do passo 3; nas outras aberturas, como hoje; B) não: diálogos na abertura, como hoje (`index.ts:383-389`), antes das boas-vindas | **A** — o diálogo chega depois da explicação; o risco (guia fechado antes) já tem saída na barra de menus (RISK-088) | Victor |
| D9 | O passo 4 sem a `microfone-e-atalho` entregue | A) o passo 4 não aparece (`not_shown`) e o passo 5 vai sem "Trocar atalho" até a spec irmã entrar; B) esperar a spec irmã para entregar o guia | **A** — o guia entrega valor sem o medidor; registra PEND-020 | Victor |

---

## 18. Anexo — tarefas

**M2 — Primeira execução guiada**

*Objetivo:* a primeira abertura leva a pessoa a um ditado que funcionou, num guia pulável dentro da janela
principal, e o guia fica ao alcance depois.

*Requisitos:* FR-UI-99 · 2 · 3 · 4 · 5 · 6 · 7 · 8 · 9 · 10 · 11 · 12 · 13 · 14 · 15 · 16 · 17 · 18 · 19 · 20 ·
21 · 22 · 23 · 24 · 25 · 26 · 27 · 28 · 29 · 30

*Resultados:* guia em `#onboarding`; campo `onboardingDone`; canais `onboarding:finish` e `app:open-link`; painel
de permissões do Mac com os `permissions:*`; card no Início e botão em Configurações; roteiro V-ONB.

Subtarefas:

1. [x] **T1 — Dados e regra pura.** `onboardingDone` em `config.ts` (`defaultConfig`, `loadConfig`, `normalizeConfig`,
   `withOnboardingDone`); `shared/onboarding.ts` (passos por sistema, passo inicial, passos satisfeitos,
   validador); `shouldOpenOnboarding` em `settings.ts`. TEST-054, 055, 056. (FR-UI-99, 100, 101, 106, 107)
2. [x] **T2 — Main e contrato.** Abertura em `#onboarding` no lugar da FR-UI-35; `MainWindowTrigger`
   `onboarding_resume` e `MainWindowSection` `onboarding`; `onboarding:finish` e `app:open-link` validados (URL
   do console conferida e fixada); `AppStatus.onboardingDone`; `--onboarding-resume` no reinício; log
   `onboarding_finished`. `docs/API.md` e `docs/DATABASE.md` antes do código. TEST-057. (FR-UI-99, 102, 103, 110,
   122, 123, 126, 127)
3. [x] **T3 — Guia na janela (passos 1, 2, 6, 7), card e botão.** Seção `data-panel="onboarding"` sem barra lateral,
   moldura, foco e `aria-live`; passo 2 com o componente da chave de Configurações; passo 6 com o campo de
   teste, avisos e dica de 10 s; passo 7; card "Continuar a configuração"; "Abrir o guia" em Configurações ›
   Geral; textos em `strings.ts`. (FR-UI-104, 105, 108, 109, 111, 119, 120, 121, 123, 124, 125, 128)
4. [x] **T4 — Passo 3 e painel de permissões do Mac (parte da T5 da distribuição).** `permissions:state`, `open`,
   `retry` como a distribuição §10; painel reutilizável (passo 3 e card em Configurações › Geral no Mac);
   adiamento dos diálogos na primeira execução; "Reabrir" volta ao guia. TEST-058. (FR-UI-112, 113, 122)
5. [x] **T5 — Passos 4 e 5 com a `microfone-e-atalho`.** Embutir o "Testar microfone" e o "Trocar atalho" dela; passo
   5 pelo `recording` e o `keyboardHook`. A spec irmã já estava entregue: o D9 não se aplicou. (FR-UI-114, 115,
   116, 117, 118)
6. [x] **T6 — Documentação afetada (§16) e revisões das outras specs (§19).**
7. [ ] **T7 — Testes + self-review.** Typecheck e `npm test` feitos em 14/dez/2026 (TEST-054…058); falta o roteiro. `npm run typecheck`, `npm test`, roteiro V-ONB-1…13 no Windows; V-ONB-14 e 15
   anotados como pendentes até haver um Mac.

---

## 19. Revisões a aplicar em outras specs (no PR da implementação, com o aval do Victor)

Esta spec **não** edita as outras; lista o que muda nelas:

| Spec | Item | Revisão |
| --- | --- | --- |
| `janela-principal` | FR-UI-35 | a primeira execução abre o **guia** (`#onboarding`), com ou sem chave salva, em vez de Configurações (FR-UI-99) |
| `janela-principal` | FR-UI-06 / Q4 | a exceção "primeira execução" passa a abrir o guia; soma-se a retomada após reinício pedido de dentro do guia (FR-UI-122), que é ação da pessoa |
| `janela-principal` | §12 "marca persistida de primeira execução" (rejeitada) | revista: `onboardingDone` é a marca, com a justificativa do §0 desta spec |
| `janela-principal` | critério 38, VJ20, RISK-028 | a janela abre no guia, também com `groq-key.bin` presente; RISK-028 vale para o guia |
| `aparencia-personalizavel` | FR-UI-59 | a entrada "primeira execução sem chave (`#settings`)" deixa de existir; "Configurar chave" no Início continua |
| `distribuicao-windows-macos` | D14 | a tela de permissões é o painel do passo 3, também em Configurações › Geral (Mac); abre sozinha só dentro do guia da primeira execução (Q4) |
| `distribuicao-windows-macos` | T5 | a tela de permissões e os canais `permissions:*` saem para esta spec (T4 daqui); ficam lá FR-MAC-14, 15 e 16 |
| `distribuicao-windows-macos` | FR-MAC-02, FR-MAC-04 | na primeira execução com o guia, o diálogo de Acessibilidade e o de Microfone saem dos botões do passo 3, não da abertura (FR-UI-113) |
| `microfone-e-atalho` | FR-UI-69 e FR-UI-78 de lá ("Testar microfone" no card Estado do Início; teste encerra ao "sair do Início") | o teste e o card de estado do microfone também são mostrados no passo 4 do guia; "sair do Início" passa a ser "sair do Início ou do passo 4 do guia" |
| `microfone-e-atalho` | FR-UI-87…95 de lá ("Trocar atalho") | o botão também aparece no passo 5 do guia, com as mesmas regras (sessão parada, hook rodando, `busy`) |
| `microfone-e-atalho` | IDs | as duas specs usavam os mesmos IDs provisórios; o registro no SDD 1.11 deu números definitivos às duas na mesma passada, sem colidir: a irmã com FR-UI-69…98, NFR-14…20, TEST-048…053, RISK-078…085 e PEND-019; esta spec com FR-UI-99…128, TEST-054…058, RISK-086…092 e PEND-020 (§20) |

---

## 20. IDs registrados no SDD

Registrados no SDD 1.11 (14/dez/2026) como **proposta** e aceitos com a spec (SDD 1.15, mesmo dia), na mesma passada da
[`microfone-e-atalho`](microfone-e-atalho.md) (FR-UI-69…98, que esta spec cita com o nome dela) e da
`dicionario-pessoal`, sem colidir com elas nem com a `atualizacao-automatica`. A numeração provisória seguia a mesma
ordem (o requisito N provisório é o FR-UI-(98+N)). O RISK-028 citado nesta spec é o risco da `janela-principal`
sobre o `config.json` ausente.

| ID definitivo | Assunto |
| --- | --- |
| FR-UI-99…103 | quando o guia aparece e a marca `onboardingDone` |
| FR-UI-104…107 | moldura, foco, passo inicial, passos satisfeitos |
| FR-UI-108…123 | os sete passos, retomada após reinício, conclusão |
| FR-UI-124…128 | card do Início, botão em Configurações, validação dos canais, ditado de teste no histórico |
| TEST-054 | `onboardingDone` no `config.ts` |
| TEST-055 | `shared/onboarding.ts` |
| TEST-056 | `shouldOpenOnboarding` |
| TEST-057 | `onboarding:finish`, `app:open-link`, `AppStatus.onboardingDone` |
| TEST-058 | `permissions:*` e adiamento dos diálogos no Mac |
| RISK-086…092 | §13 |
| PEND-020 | roteiro V-ONB-1…15 (14 e 15 só com Mac); a dependência da `microfone-e-atalho` fechou com ela no código |
| — | nota na FR-UI-35, na Q4 e na PEND-011 — revisões da §19, só com a aprovação |
