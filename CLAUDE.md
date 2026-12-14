# CLAUDE.md — Touch Speaker

Instruções para ferramentas de IA (Claude Code, Cursor, Codex, ChatGPT) que trabalham neste repositório (`touch-speaker`). Leia primeiro em toda sessão.

O **SDD** (`docs/spec/spec-driven-development.md`) é o **contrato de engenharia** — em conflito, vale a ordem do SDD §0.1: `docs/DECISIONS.md` → SDD → este `CLAUDE.md` (e o `AGENTS.md`) → docs específicos → spec aprovada da feature → READMEs. O código em `frontend/` é a fonte de fato sobre **o que existe**; a spec aprovada e o SDD são o contrato sobre **o que deve existir**. Divergência é defeito: código errado → corrige-se o código; spec errada → **corrige-se a spec primeiro** e só depois o código, com aval do Victor sempre que o comportamento muda. `docs/referencia/estudo-typeless.md` é estudo de referência, **não normativo** e **fonte proibida de código** (ADR-07). Decisões fixas só mudam com aval do **Victor**.

> Última atualização: 14/dez/2026 · Mantenedor: Victor Alves

## Identidade do projeto

- **O que é:** Touch Speaker é um app de bandeja para **Windows e macOS** que transforma fala em texto digitado no app em foco: segura uma tecla, fala, solta, o texto aparece no cursor. Roda no Windows; o porte para macOS (Apple Silicon) está no código desde 18/out/2026 (spec `distribuicao-windows-macos`, ADR-11), só compilado e testado com fakes — ainda não rodou num Mac. Quem só usa baixa o instalador (README, seção Download). Linux vem depois, sem data; mobile fica fora. Dono: Victor Alves. Idioma do produto e da documentação: **pt-BR**.
- **Problema que resolve:** escrever no computador é lento (~40 palavras por minuto digitando, ~150 falando) e o ditado do Windows (`Win + H`) não dá conta de pt-BR com termos técnicos — resumo em [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md).
- **Relação com outros sistemas:** uma só integração externa — o processo main envia o áudio à API de transcrição da Groq (`whisper-large-v3-turbo`) com a chave do próprio usuário, digitada em Configurações e guardada cifrada pelo `safeStorage` (ADR-08). Não há backend próprio, banco, telemetria nem outro serviço na Fase 1 — contrato em [`docs/INTEGRATION.md`](docs/INTEGRATION.md) e [`docs/API.md`](docs/API.md#transcrição-groq). Desde 14/dez/2026 (ADR-15) há uma segunda, só no app instalado e desligável: a leitura do Release público do GitHub para a atualização pelo app, sem nada da pessoa no pedido.
- **Estágio:** Fase 1 (MVP — ditado básico) com T1–T8 implementadas em `frontend/` em 17/out/2026; **funcionando de ponta a ponta no PC do Victor**, com 0,66–0,88 s do fim da fala ao texto. Faltam T9 (resto do roteiro V1–V13) e T10 (fechar a spec). Da M2, as quatro specs estão no código desde 18/out/2026 (roteiros manuais pendentes), a `aparencia-personalizavel` desde 12/dez/2026 e a `pontuacao-por-voz` e a `legenda-ao-vivo` desde 13/dez/2026; passe visual na pílula e na janela principal em 14/dez/2026; `atualizacao-automatica`, `dicionario-pessoal`, `microfone-e-atalho` e `primeira-execucao` no código em 14/dez/2026; 941/941 testes (14/dez/2026). Instalador do Windows gerado por `npm run dist:win`; o Release (`.exe` + `.dmg`) sai do GitHub Actions numa tag `v*` — `frontend/package.json` em `0.1.2`, tags `v0.1.0`…`v0.1.2` no GitHub, em commits de 18/out/2026 (o build da `v0.1.0` falhou nos testes do Windows; o resultado da `v0.1.2` não está conferido aqui).

| Componente | O que é | Status |
| --- | --- | --- |
| **Atalho global** (`hotkey.ts`, `keyboard.ts`) | Hook de teclado (`uiohook-napi`); segurar ≥ 500 ms = falar segurando, toque curto = mãos livres, `Esc` cancela; desde 14/dez/2026 a tecla troca na hora (`setHotkeyCode`) e há o modo de troca (`hotkey-capture.ts`, `captureKind`) | Funciona — lógica coberta por 10 testes (TEST-001); troca e captura em TEST-048 e TEST-049 |
| **Pílula** (`pill-window.ts`, `renderer/`) | Janela flutuante que não rouba foco (460 × 120 desde 10/dez/2026); grava o microfone (WebM/Opus) e mostra ouvindo / transcrevendo / erro (até duas linhas, `messageVisibleMs`) / "Cancelado" | Funciona — TEST-021; desde 10/dez/2026 (`4e2ceef`) aparece na tela do app em foco e guarda a tecla apertada durante a transcrição; fundo e cor do áudio escolhidos pela pessoa (`pillAppearance`, 12/dez, TEST-027); desde 14/dez/2026 o mascote Teclinha de 32 px por estado (`renderer/mascot/*.svg`, só CSS sobre `data-state`/`data-tone`) e barras de 3 px; conferência na tela pendente (PEND-012, PEND-013, V20) |
| **Transcrição** (`transcribe/`) | `GroqTranscriber` com filtros contra alucinações do Whisper em silêncio | Funciona — TEST-002 e TEST-003 |
| **Inserção** (`insert/`) | Clipboard + atalho de colar atrás de `PasteDriver`: Ctrl+V via `SendInput` no Windows (`win32.ts`), ⌘V via `CGEventPost` no Mac (`darwin.ts`), ambos por `koffi`; restaura o clipboard; fallback para janela de administrador (Windows) e falta de Acessibilidade ou entrada segura (Mac) | Colagem comprovada no Windows (V2); fallback de administrador (V10, PEND-001) e o Mac (VDM, PEND-011) ainda não verificados manualmente |
| **Plataforma** (`platform.ts`, `permissions.ts`) | Escolhe na abertura o que muda por sistema; no Mac, Acessibilidade antes do hook, Microfone, barra de menus, menu de edição, Command direito | No código desde 18/out/2026 — TEST-novo-1/2 da spec; roteiro VDM pendente |
| **Distribuição** (`electron-builder.yml`, `build/`, `scripts/verify-package.mjs`, `.github/workflows/release.yml`) | Instalador NSIS do Windows, `.dmg`/`.zip` arm64 do Mac (ad-hoc), Fuses, verificação do pacote, Release por tag (ADR-10) | Instalador do Windows gerado e conferido (107,2 MB); tags `v0.1.0`…`v0.1.2` enviadas ao GitHub, que disparam o workflow (o build da `v0.1.0` falhou nos testes do Windows; o resultado da `v0.1.2` não está conferido aqui); roteiro VDW pendente |
| **Sessão** (`session.ts`) | Máquina de estados, dono único do estado do ditado | Funciona |
| **Bandeja, config e log** (`tray.ts`, `config.ts`, `logger.ts`) | Ícone (o mascote Teclinha desde 14/dez/2026; os raios de gravação por tema da barra), status no menu só com problema (desde 10/dez/2026), "Abrir Touch Speaker", `config.json` (agora escrito também pela tela, por fila única), log só com metadados | Funciona — TEST-004 e TEST-006; gravação do `config.json` em TEST-008 |
| **Janela principal** (`main-window.ts`, `renderer/main-window/`, `preload/main-window.ts`) | Aberta pela bandeja (ou sozinha na primeira execução, no guia de primeiros passos — desde 14/dez/2026): Início (tecla, como ditar, estado ao vivo, uso e ditados recentes), Histórico, Configurações em sub-páginas (Geral: chave da Groq, "Iniciar com o Windows", tema · Ditado: nove preferências · Histórico: retenção · Aparência: acento, cantos, texto, densidade e as cores da pílula), gravadas ao mudar; botão de tema claro/escuro; Dicionário com os pares "quando ouvir" → "escrever" (desde 14/dez/2026) | No código desde 18/out/2026; sub-páginas e aparência em 12/dez/2026 (`appearance-setting.ts`, `shared/appearance.ts`) — TEST-009, TEST-018, TEST-019, TEST-022…028; roteiros VJ1–VJ27 e V-AP-1…14 pendentes (PEND-007, PEND-010, PEND-013) |
| **Chave da Groq** (`credentials.ts`) | `CredentialStore`: `groq-key.bin` cifrado pelo `safeStorage` → `.env` só em dev → nenhuma; a chave só no main (ADR-08) | No código desde 18/out/2026 — TEST-007 |
| **Design system** (`renderer/tokens.css`, `shared/palette.ts`) | Paleta "Sálvia" em tokens, tema claro/escuro (do sistema por padrão ou escolhido na janela), Inter embutida (ADR-12); desde 14/dez/2026 a paleta do redesign (D15): escuro grafite profundo (`#18181B`/`#222225`/`#2C2D30`), claro branco suave (`#FAFAFA`/`#FFFFFF`, texto `#28292B`), acento teal (`#08766F` no claro), `--ts-amber`/`--ts-coral` só no mascote, `--ts-font-mono` do sistema; pílula grafite nos dois temas | No código desde 18/out/2026 (D13/D14 em 10/dez, commit `c5cac70`; D15 em 14/dez) — TEST-005 e TEST-006; roteiro V-DS-1…6 pendente (PEND-006, PEND-012) |
| **Pontuação por voz** (`voice-commands.ts`) | Comandos falados em pt-BR ("vírgula", "ponto final", "nova linha"…) trocados pelos sinais por regras fixas, antes do `Refiner`; interruptor em Configurações › Ditado, desligado por padrão (`voiceCommands`) | No código desde 13/dez/2026 (commit `817b24e`) — TEST-029…031; roteiro V-PV pendente (PEND-014) |
| **Legenda ao vivo** (`live-caption.ts`) | Prévias HTTP à Groq a cada 3 s de áudio, nos primeiros 30 s, mostradas na pílula em até duas linhas; teto local de metade do plano gratuito; o texto inserido continua o do final (ADR-14); interruptor em Configurações › Ditado, desligado por padrão (`liveCaption`), canal `recorder:chunk` | No código desde 13/dez/2026 (não commitado) — TEST-032…037; roteiro V-LV pendente, a começar por confirmar que a Groq aceita a prévia (PEND-015) |
| **Microfone e atalho no Início** (`mic-test.ts`, `mic-status.ts`, `hotkey-capture.ts`) | "Testar microfone" (5 s na pílula escondida, sem gravar; só o nível vai à janela), card Microfone (pronto / sem permissão / nenhum / escolhido não encontrado, com a escolha do microfone valendo no próximo ditado e queda para o padrão), "Trocar atalho" (aperte a tecla nova, só da lista; vale na hora), versão no rodapé da barra lateral | No código desde 14/dez/2026 — TEST-048…053; roteiro V-MIC pendente (PEND-019) |
| **Limpeza por IA** (`refine.ts`) | Interface `Refiner` — hoje devolve o texto como veio | Encaixe pronto; implementação na Fase 2 |
| **Histórico** (`history/`, `database/local/0001_init.sql`, `0002_dictionary.sql`) | Texto dos ditados em SQLite local (`%LOCALAPPDATA%\Touch Speaker\`, `node:sqlite`, ADR-09), tela Histórico, retenção, cards do Início | No código desde 18/out/2026 (commit `864d487`) — testes TEST-010…017; roteiro VH pendente (PEND-009) |
| **Dicionário pessoal** (`dictionary/`, `database/local/0002_dictionary.sql`) | Pares "quando ouvir" → "escrever" (até 200) no mesmo SQLite do histórico; troca local por palavra inteira depois dos comandos de pontuação e antes do `Refiner`; as formas "escrever" no `prompt` da transcrição final à Groq (até 400 caracteres; `400` → refaz sem ele) | No código desde 14/dez/2026 — TEST-041…047; spike do `prompt` (PEND-018) e roteiro V-DIC pendentes (PEND-017) |
| **`backend/`** | API própria, contas, streaming | Planejado (Fase 4) |

## Estado atual

- **Fase 1 (MVP — ditado básico):** T1–T8 implementadas em `frontend/` (17/out/2026); 30/30 testes
  passando. **Funcionando de ponta a ponta no PC do Victor** (17/out): ditado em mãos livres no
  Bloco de Notas, 0,66–0,88 s do fim da fala ao texto. **Falta T9:** resto do roteiro V1–V13
  (segurar, Esc, clipboard, outros apps, admin) e T10 (fechar a spec).
- Spec ativa: [docs/spec/features/ditado-por-voz.md](docs/spec/features/ditado-por-voz.md) — tarefas T1–T10 na §13.
- A arquitetura foi informada por engenharia reversa do Typeless 2.8.2
  ([docs/referencia/estudo-typeless.md](docs/referencia/estudo-typeless.md)). Isso é **referência**,
  não fonte de código. O material bruto do estudo fica fora do repositório.
- **Histórico (git):** três commits em 17/out/2026 — `331de81` (Initial commit), `bae6eba` (Fase 1, T1–T8, e a primeira documentação) e `ed0a1f5` (este arquivo: commits sem `Co-Authored-By` e orquestração de agentes).
- **Documentação reestruturada em 17/out/2026** (commitada no mesmo dia, commits `1ac8ee8`…`0c0aa5b`): docs canônicos no padrão comum aos projetos do Victor, ADRs em [`docs/DECISIONS.md`](docs/DECISIONS.md) e o SDD como documento mestre, com os registros `BR-`, `RISK-`, `PEND-`, `TEST-`, `FLOW-`, `SCREEN-` e `AC-` — o porquê está em [`docs/CHANGELOG.md`](docs/CHANGELOG.md). A primeira milestone aberta é a M2 (abaixo); a M1 (Fase 1) ganha doc em `docs/milestones/` quando a T9 e a T10 fecharem.
- **M2 (app com interface) em execução** desde 18/out/2026: [docs/milestones/M2-app-com-interface.md](docs/milestones/M2-app-com-interface.md) — quatro specs aprovadas pelo Victor em 18/out/2026 (design-system, janela-principal, historico, distribuicao-windows-macos), com a T9 e a T10 da Fase 1 abertas em paralelo; a reprioritização do roadmap do PRD aguarda o aval do Victor.
  - **`design-system`** — implementada no código em 18/out/2026 (commit `89620e7`); falta o roteiro manual V-DS-1…6 (PEND-006).
  - **`janela-principal`** — implementada no código em 18/out/2026 (commit `b60113c`): janela pela bandeja, chave da Groq em Configurações com `safeStorage` (ADR-08), `.env` só em desenvolvimento; falta o roteiro manual VJ1–VJ24 (PEND-007). No mesmo dia, a pedido do Victor: tema claro/escuro escolhido na janela (FR-UI-39…42, `config.json` `theme`, `theme:set`), "Como ditar" compacto e listas suspensas/caixas no estilo da janela; roteiro VJ25–VJ27 pendente (PEND-010).
  - **`historico`** — **implementada no código em 18/out/2026** (commit `864d487`): banco SQLite em `%LOCALAPPDATA%\Touch Speaker\` pelo `node:sqlite` (ADR-09 aceita, spike T1), só texto e nunca áudio, tela Histórico (busca, copiar, apagar, apagar tudo), retenção em Configurações (30 dias por padrão), e — pedido do Victor — os cards "Seu uso" (`history:stats`) e "Ditados recentes" no Início. Spec de migração companheira [`historico-dados-v1`](docs/spec/features/historico-dados-v1.md) em `proposta` (implementação autorizada pelo Victor; a aprovação vem com a validação dele). Falta o roteiro VH1–VH13 (PEND-009).
  - **`distribuicao-windows-macos`** — **no código em 18/out/2026** (commits `6b73acb`, `acff340`, `80d642e` e o de docs, já no `origin/main`): instalador do Windows com `electron-builder` 26.15.3 (ADR-10 aceita) — `Touch-Speaker-Setup-0.1.0-win-x64.exe`, 107,2 MB, só para o usuário, sem UAC, atalho e "Iniciar com o Windows" opcionais — com a verificação do pacote no `afterPack` e os Fuses; workflow `.github/workflows/release.yml` (tag `v*` → `.exe` no `windows-latest` e `.dmg` + `.zip` arm64 ad-hoc no `macos-15` — era o `macos-14` até 14/dez/2026, commit `c7ac276` —, Release com `SHA256SUMS.txt`, só `GITHUB_TOKEN`); porte para o macOS (ADR-11) atrás de `PasteDriver` e `PermissionsPort`, só compilado e testado com fakes; seção "⬇️ Download" no README, com links de download direto (`releases/latest/download/…`) e instaladores de nome fixo, sem versão (FR-PKG-16 revisto). D19 decidido pelo Victor: repositório e Releases públicos, link passado por ele. Faltam o ensaio do workflow, o primeiro Release, os roteiros VDW e VDM, a tela de permissões (T5, D14) e o resto da T10 (PEND-011). Linux fica planejado para depois, sem data.
- **Revisão de código da M2** (18/out/2026): o ícone do botão de tema nunca trocava (o código usava a propriedade `.hidden` num `<svg>`, que não existe nele) — corrigido com o atributo `hidden`; mais cinco correções menores (recarga do Histórico que encolhia a lista, foco depois de "Apagar", busca em qualquer escrita e termo vazio, troca de fuso com o app aberto, transições na volta a "Seguir o sistema"). Os ícones Lucide ganharam a ADR-13 (proposta; **aceita pelo Victor em 10/dez/2026**). Detalhe no [`docs/CHANGELOG.md`](docs/CHANGELOG.md).
- **Tema claro branco neutro e logo do README** (18/out/2026, pedido do Victor; spec `design-system` D10 revista e D11): página e cards brancos, barra lateral `#F7F7F8`, cinzas neutros, tokens novos `--ts-card` e `--ts-hover` (escuro inalterado); a marca da barra lateral em `#13A89E` como no README.
- **Revisão de UX e paleta neutra** (10/dez/2026, aprovadas pelo Victor; commits `c5cac70` e `bb9acf4`): janela principal (hover × item atual, "Seu uso" 4/2 × 2 com "Palavras/min", Histórico carregando/falha com "Tentar de novo", "Apagar" de uma entrada com confirmação — D6 da `historico` revista —, cabeçalho fixo, foco no título, cards Estado/Chave); pílula (janela 460 × 120, erro em duas linhas e `messageVisibleMs`, "Cancelado" no `Esc`, animações) e bandeja (status no menu só com problema, FR-PKG-15 revista); paleta D13/D14 da `design-system` (RISK-020 fechado). Conferência na tela pendente (PEND-012).
- **Pílula sempre visível** (10/dez/2026, commit `4e2ceef`, spec `ditado-por-voz` revista com aval do Victor): a tecla apertada durante a transcrição fica guardada e o ditado começa quando a sessão volta a ficar livre; no Windows a pílula aparece na tela da janela em foco (`pill-placement.ts`, `GetForegroundWindow` via `koffi`).
- **Spec [`aparencia-personalizavel`](docs/spec/features/aparencia-personalizavel.md) aprovada pelo Victor em 10/dez/2026 e implementada no código em 12/dez/2026** (T1–T7, commit `65a47b3`; docs em `f28a21d`): campo `appearance` no `config.json`, canal `appearance:set`, `PillState.pillAppearance`, presets em `tokens.css` (acento, cantos, texto, densidade; fundo e cor do áudio da pílula), Configurações em sub-páginas com gravação ao mudar e confirmação antes de encurtar a retenção (FR-UI-68); SDD FR-UI-43…68, TEST-022…028, RISK-041…046. Falta o roteiro V-AP-1…14 (PEND-013).
- **Janela principal: cabeçalho fora da rolagem e barra lateral recolhível** (12/dez/2026, aprovado pelo Victor; commit `92ae7e9`): o título da seção (e a barra do Histórico) não cobre mais o conteúdo ao rolar; o botão de tema foi para o topo da barra lateral, ao lado do botão que a recolhe num trilho de ícones (estado só em memória, sem `localStorage`). Conferência na tela pendente — detalhe em `docs/DESIGN.md` §6.5 e no `docs/CHANGELOG.md`.
- **Spec [`pontuacao-por-voz`](docs/spec/features/pontuacao-por-voz.md) aprovada pelo Victor em 13/dez/2026 ("aceito pra todas", D1–D10) e implementada no código no mesmo dia** (commit `817b24e`; a lista estendida de determinantes da §8.3 confirmada pelo Victor em 13/dez/2026): Fase 2 adiantada dentro da M2 (D1); FR-DICT-14…33 e BR-020 no SDD; `src/main/voice-commands.ts` (função pura) chamado pelo `SessionController` entre a transcrição e o `Refiner` (D10, opção B), só com `voiceCommands` ligado e `language` `pt`; interruptor "Comandos de pontuação" em Configurações › Ditado, desligado por padrão (D3), valendo depois de reiniciar (D9); `settings:save` com oito chaves exatas; `dictation_done.commands` e `voice_commands_failed` no log, sem texto; TEST-029…031, RISK-047…052. Falta o roteiro V-PV-1…10 (PEND-014), com o `\n` em terminal (aviso no README, D7).
- **Spec [`legenda-ao-vivo`](docs/spec/features/legenda-ao-vivo.md) aprovada pelo Victor em 13/dez/2026 (todas as sugestões, D1–D15) e implementada no código no mesmo dia** (não commitada): M2, prévia por HTTP e não o streaming da Fase 4 (D1, SDD §29); ADR-14 aceita, complementando a ADR-04; FR-DICT-34…57, NFR-08…12, TEST-032…037, RISK-053…059 no SDD (versão 1.9). Com `liveCaption` ligado (desligado por padrão, D4; vale depois de reiniciar, D15), a pílula manda os pedaços de 1 s por `recorder:chunk` e o `LiveCaptionController` (`src/main/live-caption.ts`, puro) pede uma prévia a cada 3 s de áudio, só nos primeiros 30 s (depois a legenda congela, D3), sempre com o turbo (D7), timeout de 4 s e sem nova tentativa, dentro de 10/min, 3.600 s/h e 14.400 s/dia; o primeiro `429` suspende as prévias pelo `retry-after` ou 60 s (D6), um `400` as desliga até reiniciar, falha de prévia é silenciosa (D11); a legenda fica durante "Transcrevendo…" (D8), em duas linhas (D9). Janela da pílula de 160 px com a opção ligada; `aria-live` só na linha de cima. `settings:save` com nove chaves exatas. O spike T1 foi só local (ffmpeg); falta o roteiro V-LV-1…12 (PEND-015), cujo primeiro passo é confirmar que a Groq aceita a prévia.
- **Enchimento no fim e fim automático do mãos livres** (13/dez/2026, spec `ditado-por-voz` §4.4 regra 5 e §4.7, aval do Victor): `cleanTranscript` tira do fim o enchimento do Whisper ("tá", "beleza") só com evidência do microfone (`speechEndMs`) ou `no_speech_prob`/`avg_logprob` de silêncio; no mãos livres, 2,5 s de silêncio depois de fala encerram e transcrevem, e 8 s sem fala encerram com "Nada ouvido", sem envio à Groq; segurar para falar não muda. Falta o roteiro V14–V17.
- **Passe visual na pílula e na janela principal** (14/dez/2026, pedido do Victor, com capturas de um app parecido só como referência de ideia; sem canal IPC, campo de `config.json` nem dependência novos): na pílula, selo de estado, "Esc cancela" ao ouvir, palavras novas da legenda em destaque, "Colado ✓" por 1,2 s com o começo do texto e visual de silêncio no "Nada ouvido" (spec `ditado-por-voz` revista, roteiro V18–V19 pendente); na janela, saudação pela hora, selo de estado no cabeçalho, card "Pronto para ditar", cards de "Configuração" 2 × 2, card do provedor na barra lateral, Histórico mestre-detalhe a partir de 900 px e acentos Verde-limão e Âmbar. As specs `janela-principal` (FR-UI-11…14) e `historico` (§7.1) ficaram para trás e precisam de revisão — detalhe no `docs/CHANGELOG.md`.
- **Quatro specs propostas e aprovadas em 14/dez/2026, todas no código**: [`atualizacao-automatica`](docs/spec/features/atualizacao-automatica.md) (aprovada e no código em 14/dez/2026 — item abaixo), [`dicionario-pessoal`](docs/spec/features/dicionario-pessoal.md) (aprovada e no código em 14/dez/2026 — item abaixo), [`microfone-e-atalho`](docs/spec/features/microfone-e-atalho.md) (aprovada e no código em 14/dez/2026 — item abaixo) e [`primeira-execucao`](docs/spec/features/primeira-execucao.md) (aprovada e no código em 14/dez/2026 — item abaixo) — inspiradas no estudo de um app parecido pedido pelo Victor (só a ideia, nada de código, texto ou arte dele); IDs definitivos no SDD 1.10 e 1.11.
- **Spec [`atualizacao-automatica`](docs/spec/features/atualizacao-automatica.md) aprovada pelo Victor em 14/dez/2026 (D1–D16, com as recomendações marcadas) e implementada no código no mesmo dia**: o app instalado procura versão nova no Release público do GitHub (10 s depois de abrir e a cada 6 h, desligável; "Procurar agora" e "Pular esta versão" em Configurações › Geral), avisa no Início, na bandeja e em Geral e, no Windows, baixa a pedido, confere o SHA-256 contra o `SHA256SUMS.txt` e reinicia pelo NSIS em silêncio — nunca no meio de um ditado — ou instala ao sair; no Mac só avisa. `src/main/release-check.ts`, `update-controller.ts` e `update-port.ts`, canal `update:action`, campo `updates` no `config.json`; nada roda em `npm run dev`. ADR-15 aceita; GitHub vira a segunda integração externa. Falta o roteiro V-UP-1…10 com o app instalado e dois Releases (PEND-016); SmartScreen (RISK-061) e opções do instalador (RISK-067) não verificados; a conta do GitHub do Victor tem verificação em duas etapas desde 14/dez/2026, e segue aberto no RISK-065 só quem mais tem escrita no repositório.
- **Atualização sem mexer em nada — revisão D17–D20 da `atualizacao-automatica`** (14/dez/2026, pedido e decisões do Victor; spec §19, SDD 1.18, FR-PKG-40…46): todo push no `main` que muda `frontend/**` publica um Release com o último número + 1 (`.github/workflows/release.yml`, job `version`, `scripts/next-version.mjs` — TEST-059; a versão vai para o `package.json` só dentro do build, nada volta ao `main`; a tag é criada pelo Release; push mais novo cancela o anterior); o app instalado procura a cada 30 min, mostra uma notificação do sistema uma vez por versão (nunca no meio de um ditado; clique → Início, canal `update:reveal`) e o selo "Nova versão" na barra lateral e "Novo — " na bandeja até a janela mostrar a versão (`updates.notifiedVersion`/`seenVersion`, ação `seen`, `AppStatus.update.unseen` — TEST-060). Quem está na 0.2.2 vê a próxima só pelo card e pela bandeja; a notificação vale a partir da versão seguinte. Roteiro V-UP-11…16 pendente (PEND-016); a notificação do Windows (RISK-096) não foi vista.
- **Spec [`dicionario-pessoal`](docs/spec/features/dicionario-pessoal.md) aprovada pelo Victor em 14/dez/2026 (D1–D14, com as recomendações marcadas, inclusive os termos no `prompt` da Groq) e implementada no código no mesmo dia**, com a spec de migração [`dicionario-dados-v1`](docs/spec/features/dicionario-dados-v1.md) (modo leve, D3): seção Dicionário na janela (substitui o "em breve"; FR-UI-17 revista), tabela `dictionary_terms` pela migration `0002` no mesmo `touch-speaker.db`, `src/main/dictionary/` (`service.ts`, `store.ts`, `match.ts`, `prompt.ts`, `ipc.ts`), passo no `SessionController` depois dos comandos de voz e antes do `Refiner`, `prompt` opcional no `GroqTranscriber`, canais `dictionary:list`/`add`/`delete`; log só com contagens (`dictionary_*`, `dictation_done.dictionary`/`prompt_terms`). Faltam o spike do `prompt` na Groq (T2, PEND-018 — orçamento de 400 caracteres, eco e estilo são HIPÓTESE) e o roteiro V-DIC-1…13 (PEND-017).
- **Spec [`microfone-e-atalho`](docs/spec/features/microfone-e-atalho.md) aprovada pelo Victor em 14/dez/2026 (D1–D16, com as recomendações marcadas, inclusive a exceção controlada ao guardrail da tecla) e implementada no código no mesmo dia** (T1–T7): "Testar microfone" e "Trocar atalho" no card "Pronto para ditar" do Início; card Microfone com estado e escolha do microfone (`microphoneDeviceId` gravado pela tela, valendo sem reiniciar, com queda para o padrão — `recorder:started.fallback`); a tecla nova vale na hora, pela captura ou pelo seletor de Configurações (`hotkey:set`; `settings:save` com oito chaves); versão no rodapé da barra lateral (`AppStatus.version`/`packaged`); canais `mic-test:*`, `mic-devices:*`, `microphone:*`, `hotkey:*`; BR-007 e BR-015 revistas, FR-UI-27 e a Q3 da `janela-principal` revogadas; SDD 1.14. Falta o roteiro V-MIC-1…16 e V-MIC-Mac (PEND-019).
- **Spec [`primeira-execucao`](docs/spec/features/primeira-execucao.md) aprovada pelo Victor em 14/dez/2026 (D1–D9, com as recomendações marcadas, inclusive o ditado de teste num campo da própria janela) e implementada no código no mesmo dia** (T1–T6): na primeira execução (o `config.json` criado agora) a janela abre sozinha num guia — boas-vindas, chave da Groq (link fixo para `https://console.groq.com/keys` pelo main), permissões do macOS (só no Mac), microfone, tecla, primeiro ditado e resumo —, com cada passo pulável; campo `onboardingDone` (ausente = `true`: quem já usava o app nunca vê o guia sozinho), card "Continuar a configuração" no Início e "Abrir o guia" em Configurações › Geral; `src/shared/onboarding.ts`, `shouldOpenOnboarding`/`relaunchArgs` (`--onboarding-resume`), `automaticDialogs` (diálogos do Mac adiados com o guia aberto), canais `onboarding:finish`, `app:open-link`, `permissions:state`/`open`/`retry`; o painel de permissões do Mac também em Configurações › Geral (fecha a tela de permissões da T5 da distribuição); FR-UI-06, 35 e 59 revistas; SDD 1.15. Falta o roteiro V-ONB-1…15 (PEND-020); o caminho do Mac só foi testado com fakes.
- **Novo logo — o mascote Teclinha em pixel art** (14/dez/2026, pedido do Victor; spec `design-system` D5 e D10 revistas): uma tecla branca com fone teal, balão de fala e raios âmbar, redesenhada numa grade real (32 × 32 e 16 × 16) em `src/main/mascot.ts`, a fonte única; `scripts/make-icons.mjs` escreve dela `build/icon.ico`, `icon.icns` (novo, o do Mac), `icon.png`, `docs/assets/logo.svg`, `logo-vertical.svg`, a bandeja de 16 px (colorida, branca e preta) e os seis estados em `src/renderer/mascot/` (prontos para a pílula e as telas, ainda sem uso). Ícone do app em quadrado grafite; bandeja com o mascote e raios ao gravar; mascote na barra lateral. Detalhe em `docs/DESIGN.md` §14. Conferência na tela pendente.
- **Mascote nas imagens do Victor e conteúdo centralizado** (14/dez/2026, pedidos do Victor): as poses que ele gerou (`docs/assets/mascote/`), reduzidas a `src/renderer/mascot/*.png` e a `build/icon.*`, substituem a grade no ícone do app e da janela, na barra lateral, no card "Pronto para ditar", nos estados vazios e nos estados `pronto`/`ouvindo`/`transcrevendo`/`colado` da pílula; a grade fica na bandeja e em `sem-som`/`erro`; README com a imagem e o nome em texto (`docs/DESIGN.md` §14). A coluna de 880 px da janela principal fica centralizada (§6.5). Conferência na tela pendente.
- **Redesign, fase 1 — paleta e tokens** (14/dez/2026, pedido do Victor; spec `design-system` D15, que revê a D13/D14; SDD 1.17, FR-DS-19…21): só `tokens.css`, `palette.ts` e o hover do botão principal, a tecla e o cronômetro em mono — layout e componentes ficam para as fases seguintes. Conferência na tela pendente (PEND-012).
- **Redesign, fases 2 e 3 — janela principal** (14/dez/2026, brief do Victor; commits `b4e83ba`, `bb26251` e o das Configurações; sem canal, campo, requisito nem dependência novos): barra lateral com o nome inteiro, item atual com 8% do acento (contraste testado nos 7 acentos × 2 temas) e `title` no trilho; selo único `.badge` (tom `recording` no "Ouvindo"), card clicável único `.card-button`, confirmação única (`confirmControls`/`openConfirm`); o mascote no card de estado do Início e nos estados vazios do Histórico e do Dicionário; Configurações com "Sons" em interruptor, sucesso no acento e "Remover chave" em contorno; órfãos removidos. Toast, Tooltip, Dialog, Tabs e Dropdown ficaram para depois (Victor). Conferência na tela pendente — `docs/DESIGN.md` §6.5 e `docs/CHANGELOG.md`.
- **Testes:** 963/963 em 14/dez/2026 (+22 da revisão D17–D20 da `atualizacao-automatica`: TEST-059, TEST-060); antes, 941/941 (+1 da coluna centralizada, +2 dos arquivos do ícone com as imagens do Victor); antes, 938/938 (+28 das fases 2 e 3 do redesign da janela principal); antes, 910/910 (+3 da pílula com o mascote); antes, 907/907 (+18 da paleta do redesign); antes, 889/889 (+5 do novo logo); antes, 884/884 (+3 do polimento do Início); antes, 881/881 (+22 da `primeira-execucao`, TEST-054…058); antes, +40 da `microfone-e-atalho` (TEST-048…053) — 859/859 com as três specs do dia juntas na árvore de trabalho; antes, 718/718 em 14/dez/2026 (+27 do passe visual na pílula e na janela principal), mais 45 da `atualizacao-automatica` (TEST-038…040) e 56 da `dicionario-pessoal` (TEST-041…047) no mesmo dia; 691 em 13/dez/2026 (+52 da `legenda-ao-vivo`); 639 antes dela (+111 da `pontuacao-por-voz`, +35 da correção do enchimento e do silêncio do Whisper do mesmo dia); 493/493 em 12/dez/2026 (`npm test`, que também roda `scripts/**/*.test.mjs`; 485 antes do cabeçalho fixo fora da rolagem e da barra lateral recolhível, +8; 410 em 10/dez/2026, mais a correção da pílula `4e2ceef` e a `aparencia-personalizavel` (TEST-022…028); 390 em 18/out/2026 — 30 na Fase 1, +83 da `design-system`, +71 da `janela-principal`, +117 da `historico`, do tema e dos controles, +25 das correções da revisão de código, +26 do tema claro branco neutro, +1 da cor da marca, +37 da `distribuicao-windows-macos` —, +20 da revisão de UX e da paleta de 10/dez); `npm run typecheck` limpo nos três programas do `tsc`.
- **Pendências que mais pesam:** PEND-001 (T9 — roteiro manual V1 e V3–V13 e medição de latência; só o V2 foi feito), PEND-002 (T10 — a spec passa a `implementada` depois do T9), PEND-006 (roteiro V-DS-1…6), PEND-007 (roteiro VJ1–VJ24), PEND-009 (roteiro VH1–VH13 do histórico), PEND-010 (roteiro VJ25–VJ27 do tema e dos controles) PEND-011 (distribuição: ensaio do workflow, primeiro Release, roteiros VDW e VDM) PEND-012 (conferência na tela da revisão de UX e da paleta de 10/dez/2026) PEND-013 (roteiro V-AP-1…14 da aparência) PEND-014 (roteiro V-PV-1…10 da pontuação por voz) PEND-017 e PEND-018 (roteiro V-DIC e spike do `prompt` do dicionário), PEND-019 e PEND-020 (roteiros V-MIC e V-ONB) e PEND-015 (roteiro V-LV-1…12 da legenda ao vivo, a começar por confirmar que a Groq aceita a prévia) — registro no [SDD, Apêndice B](docs/spec/spec-driven-development.md#apêndice-b--pendências).
- **Riscos que mais pesam:** RISK-005 (copiar código ou assets do Typeless por engano — sala limpa, permanente) e RISK-011 (primeiras sílabas cortadas: a captura começa até 300 ms depois da tecla) — registro no [SDD §26](docs/spec/spec-driven-development.md#26-riscos-e-mitigações).

## Stack

- **App:** Electron 44 (44.9.0) + TypeScript (7.0.2; estrito, CommonJS, `tsc`, sem bundler na Fase 1) (ADR-01).
- **Hook de teclado:** `uiohook-napi` (1.5.5) (ADR-02).
- **Win32 (SendInput, elevação):** `koffi` (3.3.3) chamando `user32` / `kernel32` / `advapi32` (ADR-03); no macOS, o mesmo `koffi` chamando CoreGraphics (`CGEventPost`) e Carbon (`IsSecureEventInputEnabled`) (ADR-11). Cada sistema só carrega as suas bibliotecas.
- **Empacotamento:** `electron-builder` (26.15.3, devDependency) — NSIS no Windows, `.dmg`/`.zip` arm64 ad-hoc no macOS, Fuses, `scripts/verify-package.mjs` no `afterPack`; Release pelo GitHub Actions (ADR-10).
- **Gravação:** `getUserMedia` + `MediaRecorder` (`audio/webm;codecs=opus`) no renderer da pílula.
- **Transcrição:** Groq `whisper-large-v3-turbo` (plano gratuito), `language=pt` (ADR-04).
- **Chave da Groq:** `safeStorage` do Electron (DPAPI) em `%APPDATA%\Touch Speaker\groq-key.bin`; `frontend/.env` só como reserva de desenvolvimento (ADR-08).
- **Fonte:** Inter 4.1 embutida (ADR-12).
- **Interface:** HTML + CSS + TypeScript sem framework nem bundler; duas janelas (pílula e janela principal), cada uma com seu preload e seu programa do `tsc` (script clássico); cores, fonte e medidas só dos tokens de `renderer/tokens.css`.
- **Testes:** `node:test`.
- **Runtime de dev:** Node.js 24 LTS.
- **Banco local (M2):** SQLite pelo `node:sqlite` embutido no Electron 44 — sem dependência npm (ADR-09).
- **Ícones da janela principal:** Lucide 1.52.0 (ISC), SVG inline vendorizado, sem pacote npm (ADR-13, aceita em 10/dez/2026).
- **Qualidade:** `npm run typecheck` e `npm test` (963/963 em 14/dez/2026). Não há linter nem formatador; o único CI é o workflow de release (`.github/workflows/release.yml`), que roda typecheck e testes no Windows e no macOS antes de empacotar — detalhe em [`docs/Code-Style.md`](docs/Code-Style.md).

## Comandos essenciais

Da raiz do repositório (o app e o `package.json` ficam em `frontend/`):

```powershell
cd frontend
npm install
npm run dev              # compila e abre o app na bandeja; a chave da Groq vai em Configurações
npm start                # abre sem recompilar
npm test                 # compila e roda os testes (node:test)
npm run typecheck        # os três programas do tsc
npm run dist:win         # limpa, compila e gera o instalador do Windows em release/ (não abre nada)
npm run verify:package   # confere de novo o pacote em release/
copy .env.example .env   # opcional, só em desenvolvimento: GROQ_API_KEY como reserva
```

- **Publicar uma versão:** desde 14/dez/2026 é **automático** — todo push no `main` que muda `frontend/**` gera o Release com o último número + 1 (`v0.2.2` → `v0.2.3`; `scripts/next-version.mjs`), depois de typecheck e testes no Windows e no macOS; push só de docs não gera; pushes seguidos cancelam a rodada anterior. **Não comitar bump de versão nem criar tag à mão** depois de um push assim (RISK-095). Subir o número do meio: só editar a `version` de `frontend/package.json` (ex.: `0.3.0`) e dar push. A tag `v*` manual continua funcionando para casos raros (passo a passo no README, "Como publicar uma versão"). O `.dmg` só sai do workflow (`npm run dist:mac` só roda num Mac).
- Gerar o instalador não abre o app; **instalar** ou abrir o app empacotado é passo do roteiro VDW, do Victor.

- Sempre abrir o app por `npm run dev`/`npm start` (passam por `scripts/start.mjs`, que remove o `ELECTRON_RUN_AS_NODE` herdado do VS Code).
- **App instalado aberto = `npm run dev` não roda o código novo:** os dois usam a mesma pasta de dados e a mesma trava de instância única; o dev encerra (e avisa no terminal) e o instalado abre a janela dele. Antes de testar, sair do app instalado pela bandeja ("Sair"). No `main.log`, `"packaged":true` no `app_ready` + `second_instance_focus` denunciam isso.
- **Chave da Groq pela interface:** bandeja → "Abrir Touch Speaker" (ou duplo clique no ícone) → Configurações → colar a chave → "Salvar chave". Fica cifrada em `%APPDATA%\Touch Speaker\groq-key.bin` (`safeStorage`) e vale no próximo ditado, sem reiniciar. Na primeira execução sem chave salva, a janela abre sozinha em Configurações.
- O `frontend/.env` (`GROQ_API_KEY`) é só reserva de desenvolvimento: lido só com o app não empacotado e só quando não há chave salva no app (ADR-08).
- Log em `%APPDATA%\Touch Speaker\logs\main.log` (só metadados; rotação em 5 MB, até `main.2.log`).
- Para encerrar um app aberto por agente: `Stop-Process` nos `electron.exe` cujo caminho contém `touch-speaker`.
- Sem chave (nem salva nem no `.env`) o app abre normalmente; ao tentar ditar, a pílula avisa `no_api_key` — "Falta a chave da Groq — abra o Touch Speaker pela bandeja" (BR-013).
- Em `npm run dev`, F12 com a janela principal em foco abre o DevTools dela; "Iniciar com o Windows" fica desabilitado (só funciona no app instalado).
- `koffi` e `uiohook-napi` trazem binários prontos para win32-x64 e darwin-arm64; os scripts de instalação deles (e o do `electron-winstaller`, que vem com o `electron-builder`) ficam negados no `allowScripts` do `package.json`, e o aviso do npm sobre isso é esperado.

Setup completo em [`README.md`](README.md); variáveis em [`docs/ENVIRONMENT.md`](docs/ENVIRONMENT.md).

## Estrutura

O app fica em `frontend/`. Nas citações `arquivo.ts:linha` dos docs, os caminhos partem da raiz do repositório (`frontend/src/main/session.ts`) ou, quando o contexto já é o app, de `frontend/` (`src/main/session.ts`).

- `frontend/` — app desktop Electron (main, preload, renderer): `src/main/` (processo main: hook, sessão, transcrição, inserção, bandeja, janela principal, chave da Groq em `credentials.ts`, preferências em `settings.ts`, item de login, config, log e os textos de interface em `strings.ts`), `src/preload/` (`pill.ts` → `window.touchSpeaker`; `main-window.ts` → `window.touchSpeakerApp`), `src/renderer/` (pílula, `tokens.css`, `fonts/` e `main-window/`, a janela principal), `src/shared/` (tipos do IPC, paleta e contraste), `src/test/` (testes `node:test`), `scripts/` (`start.mjs`, `copy-static.mjs`, `verify-package.mjs` + `package-rules.mjs` e o teste dele, `make-icons.mjs`, `clean.mjs`), `electron-builder.yml`, `build/` (ícones, `installer.nsh`, `entitlements.mac.plist`) e `release/` (saída do empacotamento, fora do git). Três programas do `tsc`: `tsconfig.main.json`, `tsconfig.renderer.json` (pílula) e `tsconfig.main-window.json` (janela principal). A plataforma fica em `src/main/platform.ts` e `permissions.ts`; a colagem de cada sistema em `src/main/insert/` (`paste-driver.ts`, `win32-driver.ts` + `win32.ts`, `darwin.ts`).
- `.github/workflows/release.yml` — build e Release por tag `v*` (Windows e macOS).
- `backend/` — API própria — vazio até a Fase 4.
- `database/` — migrations: `local/` (SQLite, Fase 2) e `server/` (Fase 4).
- `docs/` — PRD, ARCHITECTURE, API, INTEGRATION, DATABASE, DESIGN, DECISIONS, ENVIRONMENT, CHANGELOG, Code-Style, Security-Guide · `spec/` (SDD e specs de feature) · `templates/` (processo e templates de feature, milestone e migração) · `referencia/` (estudo do Typeless, não normativo) · `assets/` (logo).
- Raiz — `README.md`, `PROJECT_CONTEXT.md`, este `CLAUDE.md`, `AGENTS.md`, `SECURITY.md`, `LICENSE.md` (software proprietário) e `.gitignore` (inclui a trava `targets/`, `analysis/`, `rea/` contra o material bruto do estudo).

## Decisões fixas (não rediscutir sem aval do Victor)

- Windows 10/11 x64 e macOS 13+ em Apple Silicon ([ADR-11](docs/DECISIONS.md#adr-11--macos-como-plataforma-suportada-e-distribuição-restrita-antes-da-fase-4)), com as diferenças de sistema atrás de interface (`PasteDriver`, `PermissionsPort`); Linux planejado para depois; mobile, Mac Intel e Windows arm64 fora. Distribuição por Release público do GitHub, sem chave (cada pessoa usa a sua), com o link passado pelo Victor (D19).
- Empacotamento com `electron-builder`, sem bundler, módulos nativos sem recompilar; Windows sem assinatura e macOS com assinatura ad-hoc por enquanto ([ADR-10](docs/DECISIONS.md#adr-10--empacotamento-com-electron-builder-sem-bundler-módulos-nativos-sem-recompilar)).
- Electron + TypeScript ([ADR-01](docs/DECISIONS.md#adr-01--electron--typescript)).
- Hook global com `uiohook-napi`, não `globalShortcut` ([ADR-02](docs/DECISIONS.md#adr-02--hook-global-com-uiohook-napi-não-globalshortcut)).
- Inserção por clipboard + Ctrl+V via `SendInput` ([ADR-03](docs/DECISIONS.md#adr-03--inserção-por-clipboard--ctrlv-via-sendinput)); no macOS, clipboard + ⌘V via `CGEventPost`, com o mesmo backup e a mesma restauração (ADR-11).
- Groq Whisper, áudio inteiro ao soltar ([ADR-04](docs/DECISIONS.md#adr-04--groq-whisper-large-v3-turbo-áudio-inteiro-ao-soltar)); o texto inserido é sempre o dessa transcrição final.
- Legenda ao vivo por prévias HTTP à mesma Groq, só com a opção ligada (desligada por padrão), a cada 3 s de áudio, só nos primeiros 30 s, sempre com o turbo, com teto local de metade dos limites do plano gratuito, e nunca atrasando o final; não é o streaming da Fase 4 ([ADR-14](docs/DECISIONS.md#adr-14--prévia-da-transcrição-durante-a-fala-legenda-ao-vivo), aceita pelo Victor em 13/dez/2026).
- Sem limpeza por IA na Fase 1; `Refiner` identidade como encaixe ([ADR-05](docs/DECISIONS.md#adr-05--sem-limpeza-por-ia-na-fase-1-mas-com-o-encaixe-pronto)).
- Sem backend na Fase 1; app não é distribuído com chave ([ADR-06](docs/DECISIONS.md#adr-06--sem-backend-na-fase-1)).
- Sala limpa em relação ao Typeless ([ADR-07](docs/DECISIONS.md#adr-07--sala-limpa-em-relação-ao-typeless)).
- Chave da Groq no `safeStorage` do Electron, digitada em Configurações; `.env` só como reserva de desenvolvimento, nunca lido no app empacotado; a chave nunca volta ao renderer, nunca vai para log nem para o `config.json` e nunca é gravada em texto puro ([ADR-08](docs/DECISIONS.md#adr-08--chave-da-groq-no-safestorage-do-electron-com-o-env-só-como-reserva-de-desenvolvimento)).
- Fonte Inter embutida, arquivo oficial sem modificação, com a licença OFL ao lado — a única exceção ao guardrail de binários de terceiros ([ADR-12](docs/DECISIONS.md#adr-12--fonte-inter-embutida-no-app)).
- Atualização pelo próprio app a partir do Release público do GitHub: verificador próprio, sem dependência nova, só no app empacotado, só a pedido, só instalador cujo SHA-256 bate com o `SHA256SUMS.txt` do mesmo Release, nunca reiniciando durante um ditado; no macOS só aviso ([ADR-15](docs/DECISIONS.md#adr-15--atualização-pelo-próprio-app-a-partir-do-release-público-do-github), aceita pelo Victor em 14/dez/2026).
- Ícones Lucide 1.52.0 embutidos como SVG inline na janela principal, sem modificar os `path`, com a licença ao lado ([ADR-13](docs/DECISIONS.md#adr-13--ícones-lucide-embutidos), aceita pelo Victor em 10/dez/2026). Nenhuma ADR em proposta; a ADR-10 e a ADR-11, da spec `distribuicao-windows-macos`, foram aceitas pelo Victor em 18/out/2026, a ADR-14, da spec `legenda-ao-vivo`, em 13/dez/2026, e a ADR-15, da spec `atualizacao-automatica`, em 14/dez/2026.

Detalhe (contexto, decisão, consequências, implementação) em [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Convenções

- Código e identificadores em inglês; textos de interface, docs e mensagens de commit em pt-BR.
- Textos da interface centralizados em `frontend/src/main/strings.ts`.
- TypeScript estrito; `any` só com comentário justificando.
- Commits: Conventional Commits citando o requisito — `feat(dict): FR-DICT-01 segurar para falar`.
- Commits **sem** trailer `Co-Authored-By` (nem do Claude, nem de ninguém): o autor é só o Victor.
- Um único dono de estado da sessão: `SessionController`.
- Provedores (transcrição, limpeza) sempre atrás de interface.
- **Estilo de código:** [`docs/Code-Style.md`](docs/Code-Style.md).
- **Doc no mesmo trabalho** que muda comportamento, contrato, dado ou interface.

## Feature nova — comece SEMPRE por aqui

**Antes de escrever a primeira linha de código de uma feature nova, leia
[`docs/templates/README.md`](docs/templates/README.md) e use os templates de lá.** Não improvise formato
de documentação: ele já existe, é o padrão do projeto e vale para humano e para IA.

O caminho, resumido:

1. **Ler o SDD** — [docs/spec/spec-driven-development.md](docs/spec/spec-driven-development.md): Constituição
   (C1–C8), requisitos, regras, pendências e riscos.
2. **Spec** — criar `docs/spec/features/<slug>.md` a partir de
   [`TEMPLATE-spec-feature.md`](docs/templates/TEMPLATE-spec-feature.md) e pedir aprovação. É onde entram o
   problema, com âncora `frontend/src/…ts:linha`, objetivos **e não-objetivos**, a leitura de produto
   (persona, dor, qual elo do fluxo tecla → gravação → transcrição → inserção → pílula ela fortalece,
   hipótese, como se mede), requisitos em EARS (`QUANDO … O SISTEMA DEVE …`), NFR com limiar numérico,
   telas e estados, arquitetura, dados, contrato, alternativas rejeitadas, critérios de aceite e rollout.
   Feature com tela ou fluxo desenha os diagramas `mermaid` que o template pede; `N/A` só com motivo
   escrito. **Gate:** a spec só passa com o checklist de *Definition of Ready* do README dos templates
   fechado e o aval do Victor. Ponto sem origem no PRD, no SDD ou no código vira
   **`[PRECISA ESCLARECER: <pergunta>]`** no doc — **nunca** uma escolha sua. Spec com marcador aberto
   não passa.
3. **Execução** — só então implementar, tarefa por tarefa, verificando contra os critérios de aceite da
   spec (§14 no template; §12 na spec da Fase 1, que é anterior ao template). Doc-pai a partir de
   [`TEMPLATE-milestone.md`](docs/templates/TEMPLATE-milestone.md) em `docs/milestones/M<N>-<slug>.md`
   (`M<N>` = Fase N; a pasta é criada quando a primeira milestone abrir). Não há ferramenta de tarefas: as
   tarefas vivem na própria spec.
4. **Docs** — atualizar os docs afetados no mesmo trabalho.

**Verificação antes do PR:** `cd frontend` · `npm run typecheck` · `npm test` · roteiro manual da spec
(app aberto por `npm run dev`; ao fim, `Stop-Process` nos `electron.exe` do `touch-speaker`) ·
`docs/CHANGELOG.md` com o **porquê**, não só o quê. Diga no PR o que foi testado e como.

**Quando pular a spec:** só se as três valerem — não cria canal IPC, campo de `config.json` nem
dependência; não toca decisão fixa nem abre ADR; e cabe em uma sessão. Bug, ajuste visual e refatoração
local entram aqui. Na dúvida, escreva a spec.

## Documentação de referência

Leia sob demanda antes de agir. **Docs canônicos:** [`README.md`](README.md) · [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md) · este `CLAUDE.md` · [`AGENTS.md`](AGENTS.md) · [`docs/PRD.md`](docs/PRD.md) · [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`docs/API.md`](docs/API.md) · [`docs/INTEGRATION.md`](docs/INTEGRATION.md) · [`docs/DATABASE.md`](docs/DATABASE.md) · [`docs/ENVIRONMENT.md`](docs/ENVIRONMENT.md) · [`docs/DECISIONS.md`](docs/DECISIONS.md) · [`docs/CHANGELOG.md`](docs/CHANGELOG.md).

Contrato, planejamento e apoio (aprofundamento):

1. **`docs/spec/spec-driven-development.md` — SDD, contrato de engenharia** (requisitos, regras, pendências, riscos, ADRs no §27 e roadmap no §29).
2. `docs/CHANGELOG.md` — o que de fato entrou, com o porquê.
3. **`docs/templates/`** — processo e templates de feature, milestone e migração. **Ponto de partida obrigatório** de qualquer feature.
4. [`SECURITY.md`](SECURITY.md) e [`docs/Security-Guide.md`](docs/Security-Guide.md) — política e guia de segurança (inclui a sala limpa, §15.3).
5. [`docs/Code-Style.md`](docs/Code-Style.md) e [`docs/DESIGN.md`](docs/DESIGN.md) — estilo de código e design da pílula, da janela principal e da bandeja.
6. [`docs/spec/features/ditado-por-voz.md`](docs/spec/features/ditado-por-voz.md) — spec ativa da Fase 1 (T1–T10, V1–V13); as specs da M2 em `docs/spec/features/` (`design-system`, `janela-principal`, `historico`, `distribuicao-windows-macos`) e o doc-pai em [`docs/milestones/M2-app-com-interface.md`](docs/milestones/M2-app-com-interface.md).
7. [`docs/referencia/estudo-typeless.md`](docs/referencia/estudo-typeless.md) — estudo de referência, **não normativo** e **fonte proibida de código** (ADR-07): dele saem ideias e comportamentos descritos com palavras próprias, nunca código, strings, constantes, nomes de canal, ícones, sons ou cores.

| Assunto | Documento |
| --- | --- |
| Por que existe, fases, métricas | [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) |
| Requisitos (FR/NFR) e roadmap | [docs/PRD.md](docs/PRD.md) |
| Regras, pendências, riscos, roadmap (contrato) | [docs/spec/spec-driven-development.md](docs/spec/spec-driven-development.md) |
| Componentes, fluxo, estrutura | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| ADR-01…15 | [docs/DECISIONS.md](docs/DECISIONS.md) |
| Groq, IPC, códigos de erro | [docs/API.md](docs/API.md) |
| Integração com a Groq: papéis, garantias, limites | [docs/INTEGRATION.md](docs/INTEGRATION.md) |
| `config.json`, log, SQLite (Fase 2) | [docs/DATABASE.md](docs/DATABASE.md) |
| Node, Electron, variáveis, `.env`, problemas comuns | [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) |
| Pílula, janela principal, cores, sons | [docs/DESIGN.md](docs/DESIGN.md) |
| Estilo de código | [docs/Code-Style.md](docs/Code-Style.md) |
| Segurança e sala limpa | [docs/Security-Guide.md](docs/Security-Guide.md) · [SECURITY.md](SECURITY.md) |
| Processo e templates de feature | [docs/templates/README.md](docs/templates/README.md) |
| O que mudou e por quê | [docs/CHANGELOG.md](docs/CHANGELOG.md) |

## Orquestração de agentes (IA)

Nunca execute o trabalho por conta própria.
Sempre delegue a tarefa a um subagente.
Não use sempre o Fable.
Use o Opus 5.5 para tarefas mais simples.

### Distribuição de modelos

- **Fable 5.1:** arquitetura, bugs complexos e revisão de código.
- **Opus 5.5:** edições, testes, documentação e refatoração.
- **Haiku 4.5:** pesquisas e resumos.
- Especifique o modelo em cada chamada de agente.

### Delegação

- Um subagente por tarefa. Planeje antes de executar.
- Execute subagentes independentes em paralelo.
- Leia o relatório, nunca os arquivos.

## Nunca faça (guardrails)

- **Nunca** copiar código, pseudocódigo, strings, constantes, nomes de canais, ícones, sons ou cores do
  Typeless ou do material bruto do estudo. Escrever do zero a partir de documentação pública.
- **Nunca** trazer para o repositório binários de terceiros, código decompilado ou o material bruto
  do estudo; o que pode ser publicado já está em `docs/referencia/estudo-typeless.md`.
- **Nunca** chamar a API do Typeless, usar tokens dele ou mexer em assinatura/gating dele.
- **Nunca** commitar `.env`, chaves ou dados de usuário.
- **Nunca** logar texto ditado, áudio, conteúdo do clipboard, teclas ou a chave.
- **Nunca** gravar áudio em disco.
- **Nunca** dar foco à janela da pílula.
- **Nunca** identificar teclas além da configurada e do `Esc` (outras viram só um booleano). **Única exceção** (aval do Victor em 14/dez/2026, spec `microfone-e-atalho`, BR-007 revista): o modo de troca, aberto por um clique em "Trocar atalho", por até 10 s, em que o hook reconhece só as teclas da lista de `hotkeysFor`; qualquer outra vira "não aceita", sem ser identificada.
- **Nunca** pedir elevação de administrador para contornar UIPI.
- **Nunca** puxar funcionalidade de fase seguinte para dentro da spec atual.
- **Não começar feature nova sem os templates** de [`docs/templates/`](docs/templates/README.md) — nem inventar estrutura de doc própria.
- **Zero invenção:** toda feature rastreia ao PRD, ao SDD ou ao código. Ponto sem origem vira `[PRECISA ESCLARECER: …]`, nunca escolha sua. O estudo de referência não conta como origem de fato.
- **Não introduzir dependência ou serviço sem registrar a decisão** numa ADR em [`docs/DECISIONS.md`](docs/DECISIONS.md).
- **Não alterar comportamento sem atualizar a documentação afetada** no mesmo trabalho.
- Em caso de dúvida ou conflito de regras, pergunte ao Victor antes de assumir — nunca invente.

## Ao terminar trabalho relevante

- Marcar as tarefas e verificações concluídas na spec.
- Atualizar `docs/` se contrato, dado, arquitetura ou interface mudaram.
- Atualizar a seção **Estado atual** deste arquivo.
- Registrar em `docs/CHANGELOG.md` o que entrou, com o porquê.
- Atualizar o SDD (pendências, riscos, requisitos) quando a mudança fechar ou abrir algum item; `docs/DECISIONS.md` e `docs/ENVIRONMENT.md` se a mudança mexeu neles.
- Atualizar o roadmap do `README.md` quando uma fase fechar, e **este arquivo** se alguma decisão fixa mudar ou uma fase fechar.
