# Atualização pelo próprio app — spec

> Criado: 14/dez/2026 · Autor: agente de IA (pesquisa e redação), para revisão do Victor · Status: proposta | **aprovada** | implementada — aprovada pelo Victor em 14/dez/2026 ("termine de subir o que eu lhe pedi, as outras specs que você montou", com as recomendações D1–D16); implementada no código no mesmo dia (T1–T5); falta o roteiro V-UP-1…10 (PEND-016). **Revisão de 14/dez/2026 (D17–D20), aprovada pelo Victor no mesmo dia:** versão nova publicada sozinha a cada push na `main` que muda `frontend/`, número do patch automático, notificação do sistema uma vez por versão e selo "Nova versão" até a pessoa ver, procura a cada 30 min — §19; implementada no mesmo dia (T7–T9); roteiro V-UP-11…16 pendente (PEND-016)
> Origem: pedido do Victor, transmitido pela orquestração em 14/dez/2026: "quando o Touch Speaker recebeu uma nova
> atualização, eu subi no GitHub, o local, o do meu computador, já reconhece, para que eu atualize daqui". No mesmo dia,
> a orquestração acrescentou sugestões de desenho (interruptor, "Pular esta versão", falha silenciosa, verificador
> próprio, validação do Release) — descritas aqui com palavras próprias, sem código de terceiros.
> Fase: M2 — pedido do Victor dentro da milestone aberta; **adianta** a "atualização automática" que o PRD põe na Fase 4,
> sem o "instalador assinado", que continua lá (D12, §0) · Requisitos: FR-PKG-19…39 (D11), FR-PKG-40…46 (revisão D17–D20, §19); NFR-13; BR-021; TEST-038…040, TEST-059…060;
> RISK-060…069, RISK-093…096; PEND-016
> Contrato: SDD (`docs/spec/spec-driven-development.md`) · Decisões relacionadas: ADR-06, ADR-08, ADR-10, ADR-11,
> [**ADR-15**](../../DECISIONS.md#adr-15--atualização-pelo-próprio-app-a-partir-do-release-público-do-github) (aceita em 14/dez/2026 — D1)
> Milestone: M2 — [`M2-app-com-interface`](../../milestones/M2-app-com-interface.md)

Hoje, quando o Victor publica uma versão nova no GitHub, o app instalado não fica sabendo: cada pessoa precisa
lembrar de abrir a página do Release, baixar o instalador e rodá-lo por cima. Esta feature faz o Touch Speaker
instalado **procurar sozinho** se saiu versão nova no Release do GitHub e, quando sai, **avisar** no Início da janela
principal, no menu da bandeja e em Configurações › Geral. No Windows a pessoa clica "Baixar e instalar", vê o
progresso e depois "Reiniciar e atualizar": o app confere o arquivo pelo SHA-256 publicado no próprio Release, fecha,
instala em silêncio e abre de novo — nunca no meio de um ditado. No macOS, onde a assinatura ad-hoc não deixa instalar
sozinho, o app só avisa e abre a página de download. A procura automática pode ser desligada em Configurações › Geral,
uma versão pode ser pulada, e "Procurar agora" sempre funciona. Nada do usuário é enviado.

---

## 0. Constituição (gate — preencher ANTES de desenhar, reconferir DEPOIS)

| Decisão fixa | Esta feature respeita? | Nota |
| --- | --- | --- |
| ADR-01 — Electron + TypeScript estrito (CommonJS, `tsc`, sem bundler) | sim | Lógica pura nova no main (`update-controller.ts`, `release-check.ts`, sem `electron`) e uma porta fina para rede, disco e processo; nenhum bundler, **nenhuma dependência nova** (D1) |
| ADR-02 — hook global com `uiohook-napi`; só a tecla configurada e o `Esc` | sim | Não toca o hook nem o gesto |
| ADR-03 — inserção por clipboard + Ctrl+V via `SendInput` | sim | Não toca a inserção; o reinício espera a sessão livre, inclusive a colagem (FR-PKG-28) |
| ADR-04 / ADR-14 — Groq, áudio inteiro ao soltar; prévias só com a opção ligada | sim | Não toca a transcrição |
| ADR-05 — sem limpeza por IA | sim | — |
| ADR-06 — sem backend; o app não é distribuído com chave | sim | Sem servidor próprio: o app lê o Release público do GitHub, sem token (repositório público — D19 da `distribuicao-windows-macos`) |
| ADR-07 — sala limpa em relação ao Typeless | sim | Nada do estudo de referência foi lido ou usado; o desenho sai do código atual, da documentação pública do GitHub, do Electron e do electron-builder, e do código-fonte publicado do `electron-updater` (lido só para comparar — D1) |
| ADR-10 — empacotamento com `electron-builder` | sim | (Revisão D17/D18: o **workflow muda** — também publica a cada push na `main` que muda `frontend/`, com o número calculado; nomes, `SHA256SUMS.txt` e "Latest" iguais; nota de revisão na ADR-10.) O `electron-builder.yml` e o workflow **não mudam** com o D1 recomendado: o Release já traz o instalador de nome fixo (FR-PKG-16) e o `SHA256SUMS.txt` (`.github/workflows/release.yml:98-102`). A ADR-10 continua valendo quanto à dependência ("Sem `electron-updater`"); o parêntese "(sem atualização automática)" passa a ser substituído pela ADR-15 |
| ADR-11 — macOS ad-hoc, distribuição por Release público | sim | O macOS fica só com o aviso (D2), justamente porque a assinatura é ad-hoc |
| C1 Privacidade por padrão | sim, com a ADR-15 | **Segunda saída de rede do app** (hoje só a Groq — `docs/INTEGRATION.md:173`, Security Guide §4): pedidos de leitura públicos ao GitHub, sem dado do usuário. Pode ser desligada (D7). O log ganha só versões, fases, tempos e códigos (FR-PKG-33) |
| C2 Nunca roubar o foco | sim | Nenhuma janela abre sozinha e nenhum diálogo nativo; o aviso aparece onde a pessoa já olha (Início, menu da bandeja, Geral) e — desde a revisão D19 — numa notificação do sistema, uma vez por versão, que não toma o foco (a janela só abre se a pessoa clicar nela) |
| C3 Nunca digitar lixo | sim | Não toca o texto |
| C4 Falha visível | **não, em parte** | A falha da procura **automática** (rede, Release inválido) é silenciosa: só log (D13). A falha do que a pessoa **pediu** ("Procurar agora", baixar, instalar) aparece sempre. Exceção para o Victor decidir — tabela abaixo |
| C5 Provedores trocáveis | sim | Rede, disco e execução do instalador ficam atrás de uma porta (`UpdatePort`); o controlador e a validação do Release são puros (§8) |
| C6 Sem segredo em app distribuído | sim | Nenhum token; só endpoints públicos |
| C7 Sala limpa | sim | Ver ADR-07 |
| C8 Escopo da fase | **não, em parte** | "Instalador assinado, auto-update" é Fase 4 no PRD (`docs/PRD.md:221`, `:235`), no SDD (§2.3, §17, §29) e é não-objetivo da `distribuicao-windows-macos` (§2). Esta spec adianta **só** a atualização a pedido, sem assinatura. Exceção para o Victor decidir — tabela abaixo |
| Plataformas (ADR-11) | sim | Windows: completo. macOS: só aviso + página de download (D2) |
| Produto em pt-BR; todo texto em `frontend/src/main/strings.ts` | sim | Textos novos em `strings.ts` (§7) |
| `SessionController` é o único dono do estado da sessão | sim | O controlador de atualização só **lê** `session.phase()` e `isInserting()` (FR-PKG-28) |
| Código em `frontend/` é a fonte de fato | sim | Âncoras no §1 |
| Nenhum segredo em doc, código ou diff | sim | — |
| Sem dependência, provedor ou serviço novo sem ADR | sim, com a ADR-15 | Nenhuma dependência nova; serviço novo (GitHub como destino de rede do app em execução) → ADR-15 |

**Violação exige justificativa:**

| O que fura | Por que é necessário | Alternativa rejeitada e por quê | Aval |
| --- | --- | --- | --- |
| C8 — adianta da Fase 4 a atualização pelo app | É o pedido do Victor; o app já é distribuído por Release desde a M2 (ADR-11), e sem aviso cada pessoa fica presa na versão que instalou | Esperar a Fase 4: os convidados continuam sem receber correções; "avisar só no README" não chega a quem não abre o GitHub | Victor (D12) |
| C4 — falha da procura automática só no log | Sem rede, a cada 30 min viraria aviso permanente; a procura automática é um extra, não algo que a pessoa pediu | Mostrar sempre: ruído; mostrar só em Geral: a orquestração sugeriu só log, e "Procurar agora" já dá a resposta visível a quem quer saber (D13) | Victor (D13) |

> A ADR-15 foi aceita pelo Victor em 14/dez/2026, com a spec (§17, D1).

### 0.1 Diagramas obrigatórios

Os quatro estão nesta spec: wireframe (§7.1), sequência (§8.1), ER (§9.1) e fluxograma (§11.1). A máquina de estados
da atualização vai junto, no §8.2.

---

## 1. O problema, na tela

### 1.1 O app instalado não sabe que existe versão nova

O empacotamento não publica nem atualiza: `publish: null # no auto-update and no upload by the tool (§2); the GitHub
workflow publishes the Release` (`frontend/electron-builder.yml:61`); os scripts passam `--publish never`
(`frontend/package.json:18-19`); a ADR-10 registra "Sem `electron-updater` (sem atualização automática)". Nada no main
consulta versão remota: a única versão que o app conhece é a própria, que vai ao log no `app_ready`
(`frontend/src/main/index.ts:587`).

Hoje o Victor sobe a `version` do `frontend/package.json` (`0.1.2` em 14/dez/2026), cria a tag, o workflow publica o
Release, e **ninguém que já instalou fica sabendo**.

### 1.2 O que o Release já publica — e basta para o verificador próprio

O workflow sobe ao Release a lista exata de artefatos (`.github/workflows/release.yml:37` no Windows, `:42-43` no
macOS), com `if-no-files-found: error` (`:82`), e o job do Release gera o `SHA256SUMS.txt` com `sha256sum -- *` sobre
eles (`:98-102`) e publica tudo com `gh release create … --verify-tag` (`:117-121`). Os nomes são fixos, sem versão
(FR-PKG-16; `frontend/electron-builder.yml:88`, `:109`): `Touch-Speaker-Setup-win-x64.exe`, `Touch-Speaker-mac-arm64.dmg`,
`Touch-Speaker-mac-arm64.zip`. A tag tem de ser igual à `version` do `package.json` (`release.yml:65-67`).

Não há `latest.yml`, `latest-mac.yml` nem `.blockmap` — o formato que o `electron-updater` lê. **Confirmado pela
leitura do código-fonte instalado** (`app-builder-lib` 26.15.3), **não por um build**: com `publish: null` esses
arquivos não são gerados (`frontend/node_modules/app-builder-lib/out/publish/PublishManager.js:193-197`,
`updateInfoBuilder.js:72-76`); com um `publish` configurado, seriam gerados mesmo com `--publish never` (a escrita não
depende de `isPublish`, `PublishManager.js:64`, `:87-90`, `:158-163`). Só importa para a alternativa do
`electron-updater` (§1.4, D1).

### 1.3 Quem já instalou a 0.1.2 não recebe nada sozinho

A 0.1.2 não tem código de atualização. A **primeira** versão com este recurso é instalada à mão, como hoje; daí em
diante ela avisa das próximas (D9, §15).

### 1.4 Pesquisa de 14/dez/2026: GitHub, NSIS e `electron-updater`

**GitHub (documentação pública):**

| Fato | Fonte |
| --- | --- |
| `GET /repos/{owner}/{repo}/releases/latest` devolve "the most recent non-prerelease, non-draft release" — nunca rascunho nem pré-lançamento | [REST — Releases, "Get the latest release"](https://docs.github.com/en/rest/releases/releases#get-the-latest-release) |
| Cada arquivo do Release traz `name` e `browser_download_url` (e um `digest`, cujo formato a página não descreve — não usado) | idem |
| Pedido sem autenticação: "60 requests per hour", contado por IP de origem | [REST — Rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) |

**Instalador NSIS do `electron-builder` (lido em `frontend/node_modules/app-builder-lib/templates/nsis/`):** o
instalador assistido entende `--updated` (instalação por cima: o desinstalador antigo não apaga dados nem o início
automático — `include/installUtil.nsh:205-206`, `uninstaller.nsh:224`; nosso `build/installer.nsh:86-89`), `/S`
(silencioso) e `--force-run` (no assistido, reabre o app **só** se silencioso e com `--force-run` —
`installSection.nsh:104-109`; os mesmos argumentos que o `electron-updater` passa, `out/NsisUpdater.js:107-113`). Com
`--updated`, se o app ainda estiver aberto, o instalador espera ~1,3 s e o encerra à força
(`include/allowOnlyOneInstallerInstance.nsh:105-125`). Sem a página de opções (silencioso), o `installer.nsh` não mexe no início automático
(`frontend/build/installer.nsh:27-29`, `:73-83`).

**`electron-updater` (para comparar no D1)** — lido no pacote `electron-updater@6.8.12` (dist-tag `v26` do npm, a
linha do `electron-builder` 26), baixado com `npm pack` só para leitura:

| Fato | Fonte |
| --- | --- |
| Só age com o app empacotado | `out/AppUpdater.js:278-285` |
| `autoDownload` e `autoInstallOnAppQuit` são `true` por padrão; `allowDowngrade`/`allowPrerelease` viram `true` sozinhos se a versão instalada tiver sufixo | `out/AppUpdater.js:110`, `:115`, `:32-45`, `:219` |
| Lê `releases.atom` e o `latest.yml` do Release; confere `sha512`; no Windows sem `publisherName` não confere assinatura | `out/providers/GitHubProvider.js:43-48`, `:184`; `out/AppUpdater.js:650-656`; `out/NsisUpdater.js:84-99` |
| Roda o NSIS com `--updated`, `/S` e `--force-run`; download diferencial pelo `.blockmap` | `out/NsisUpdater.js:101-117`; `out/AppUpdater.js:662-745` |
| "macOS application must be signed in order for auto updating to work"; no Windows, só NSIS | [electron.build — Auto Update](https://www.electron.build/docs/features/auto-update/) (página da versão **próxima**, v27; o que ela traz de novo — chave Ed25519 para publicar metadados — não existe no 26.15.3) |
| "Your application must be signed for automatic updates on macOS. This is a requirement of `Squirrel.Mac`." | [Electron — autoUpdater](https://www.electronjs.org/docs/latest/api/auto-updater) |

A documentação não diz se a assinatura **ad-hoc** conta como "assinado" para o Squirrel.Mac; o RISK-novo-2 da
`distribuicao-windows-macos` já registra que cada versão ad-hoc tem outra identidade. Por isso o D2 é conservador.

> Investigação que vale fora desta feature: o não-objetivo da `distribuicao-windows-macos` (§2) diz que "no Windows
> exigiria canal de publicação e manifesto assinado" — não vale para o `electron-builder` 26 (o `latest.yml` não é
> assinado) e não vale para o verificador próprio (usa o `SHA256SUMS.txt` que já existe). Corrigir lá quando esta spec
> for aprovada (§16).

---

## 2. Objetivo e não-objetivos

**Objetivo:** com o app instalado e a procura ligada, até ~10 s depois de abrir ou a cada 30 min a pessoa vê que saiu
versão nova no Release do GitHub; no Windows atualiza com dois cliques sem sair do app e sem abrir o navegador, só
executando um instalador cujo SHA-256 bate com o publicado; no macOS chega à página de download com um clique.

**Não-objetivos:**

- **Instalar sem perguntar** — download e reinício são sempre a pedido (D4); só instala sem o clique final quando a
  pessoa já baixou e sai do app (FR-PKG-29).
- **Instalar sozinho no macOS** — exige Developer ID (D2); Fase 4.
- **Assinar o instalador** — FR-PKG-17 e a Fase 4 continuam; nada muda no D1/D2 da `distribuicao-windows-macos`.
- **Canais (beta), rollout gradual, voltar versão** — só versões estáveis maiores (FR-PKG-32).
- **Download diferencial** — o instalador é baixado inteiro (~107 MB); consequência do D1 (D14).
- **Notas da versão dentro do app** — o Release já tem as notas (YAGNI).
- **Servidor próprio de atualização** — Fase 4 (ADR-06).
- **Atualizar quem roda `npm run dev`** — D3.

### 2.1 Produto — a quem serve e como se mede

| | |
| --- | --- |
| **Para quem** | O Victor e as pessoas convidadas que instalaram pelo Release (ADR-11) — entre elas o amigo do Mac |
| **Dor** | "Subi uma versão nova e ninguém fica sabendo; eu mesmo tenho que ir ao GitHub, baixar e instalar por cima" |
| **Elo do fluxo que fortalece** | Nenhum elo do ditado diretamente; todos indiretamente, porque leva as correções de tecla, gravação, transcrição, inserção e pílula a quem já instalou |
| **Hipótese** | Acreditamos que avisar dentro do app faz quem instalou ficar na versão mais nova, e saberemos quando o `app_ready.version` dos `main.log` que o Victor recebe mostrar a versão nova dias depois do Release. Não mexe em H1–H4 |
| **Como se mede** | `update_check` (`outcome`, `current`, `latest`) e `update_install` (`from`, `to`) no `main.log` (FR-PKG-33); `app_ready.version` da abertura seguinte (`index.ts:587`). No GitHub, a contagem de downloads do instalador por Release — sem saber quem |
| **Custo de não fazer** | Cada correção (ex.: as de 10/dez e 13/dez) só chega a quem o Victor avisar e reinstalar; o amigo do Mac fica na versão do dia em que instalou |
| **Alcance × esforço** | Todo app instalado × ~3 dias (validação do Release e controlador puros com testes, porta de rede/disco/processo, três superfícies de interface, dois campos de configuração, roteiro em duas versões publicadas) |

> Não muda o gesto nem textos da pílula. O `README.md` muda na seção de atualização (§16).

---

## 3. Rastreabilidade

| Origem | Referência |
| --- | --- |
| PRD | Roadmap, Fase 4: "instalador assinado, auto-update" (`docs/PRD.md:221`, `:235`) — **adiantado em parte** (D12); FR-SET-01 (configurações) |
| SDD | §2.3 ("Instalador assinado e auto-update — Fase 4"), §17 (distribuição), §19 (integrações), §29 (Fase 4); BR-012 (campo inválido cai no default); BR-014 (uma sessão por vez); RISK-004 (inalterado: nada nativo novo) |
| Spec `distribuicao-windows-macos` | §2 (não-objetivo "Atualização automática", revisto por esta spec), FR-PKG-07 (instalar por cima mantém dados), FR-PKG-16 (nomes fixos), FR-PKG-17 (assinatura futura), D1 (Windows sem assinatura), D2 (macOS ad-hoc), D6 (Release do GitHub), D19 (repositório e Releases públicos), RISK-novo-2 (identidade ad-hoc a cada versão) |
| Código atual | `frontend/electron-builder.yml:61`, `:77`, `:88`, `:109`; `frontend/package.json:18-19`; `.github/workflows/release.yml:37`, `:42-43`, `:64-66`, `:82`, `:98-102`, `:117-121`; `frontend/build/installer.nsh:27-29`, `:73-90`; `frontend/src/main/index.ts:73`, `:81`, `:290`, `:307-310`, `:392-399`, `:476`, `:580-584`, `:587`; `frontend/src/main/session.ts:140-143`; `frontend/src/main/hotkey.ts:119-122`; `frontend/src/main/tray.ts:111-119`; `frontend/src/main/settings.ts:33-41`; `frontend/src/shared/ipc.ts:34`, `:157`; `frontend/src/renderer/main-window/index.html:94`, `:326`, `:358` |
| Estudo de referência | não usado |
| Repositório | `Victorkaue333/touch-speaker` (`git remote -v` em 14/dez/2026; SDD §0) |

---

## 4. Atores e permissões

| Ator | O que pode | Como o código confere |
| --- | --- | --- |
| usuário | ver o aviso, "Procurar agora", ligar/desligar a procura automática, pular uma versão, baixar, reiniciar e atualizar, abrir a página do Release (Mac) | só pela janela principal (`update:action`) e pelo item da bandeja; nada pela pílula |
| processo main | rede para o GitHub, gravar o instalador na pasta de atualização, conferir o SHA-256, executar o instalador e fechar o app | `UpdateController` e `release-check` (puros) decidem; `UpdatePort` executa; só no app empacotado (FR-PKG-21) |
| janela principal | receber o estado (`app:status.update`) e pedir ações | `update:action` com remetente e payload conferidos (FR-PKG-34; TEST-039); CSP `connect-src 'none'` inalterada |
| pílula | nada | — |
| GitHub (Release público) | servir o JSON do último Release, o `SHA256SUMS.txt` e o instalador | só HTTPS; URL inicial só do próprio repositório e da própria tag (FR-PKG-35); SHA-256 conferido antes de executar (FR-PKG-26) |
| instalador NSIS | instalar por cima, por usuário, sem UAC | `--updated /S --force-run` (§1.4); nunca elevação (o app nunca pede) |

---

## 5. Requisitos funcionais

Área `PKG` (distribuição), continuando a numeração da `distribuicao-windows-macos` (D11). Sem marca de sistema, vale
nos dois.

Regra de negócio que resume os FR abaixo — **BR-021** (planejada, SDD §6.2): atualização só com o app empacotado,
só a pedido, só versão estável `vN.N.N` maior que a instalada, só instalador cujo SHA-256 bate com o `SHA256SUMS.txt`
do mesmo Release (conferido antes de executar), nunca com a sessão de ditado ocupada; no macOS, só aviso.

### 5.1 Procurar

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-PKG-19 | QUANDO o app **empacotado** termina de abrir e `updates.autoCheck` é `true` O SISTEMA DEVE procurar versão nova 10 s depois, sem bloquear a abertura nem o primeiro ditado | Victor 14/dez; D4 | P1 |
| FR-PKG-20 | ENQUANTO o app empacotado está aberto e `updates.autoCheck` é `true` O SISTEMA DEVE procurar de novo a cada 30 min contadas da última procura terminada, e não procurar com uma procura, um download ou uma instalação em andamento | D4 | P1 |
| FR-PKG-21 | QUANDO o app não está empacotado (`npm run dev`, `npm start`) O SISTEMA NÃO DEVE procurar, baixar nem mostrar nada da atualização além da versão em Geral | D3; `index.ts:73` | P1 |
| FR-PKG-22 | QUANDO a pessoa clica "Procurar agora" em Configurações › Geral O SISTEMA DEVE procurar na hora — mesmo com a procura automática desligada e mesmo que a versão encontrada tenha sido pulada — e mostrar o resultado na mesma linha: "Procurando…", depois "Você está na versão mais recente", o estado de versão disponível ou o erro | D6, D7, D15 | P1 |
| FR-PKG-37 | QUANDO a pessoa muda o interruptor "Procurar atualizações automaticamente" em Geral O SISTEMA DEVE gravar `updates.autoCheck` no `config.json` pela fila única de escrita e valer na hora: desligado, cancela a próxima procura agendada; ligado, agenda uma procura em 10 s | D7 | P1 |

### 5.2 Avisar

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-PKG-23 | QUANDO a procura acha uma versão **maior** que a instalada e diferente de `updates.skippedVersion` (ou a procura foi "Procurar agora") O SISTEMA DEVE mostrar "Versão X disponível" num card no topo do Início, num item do menu da bandeja e na linha de atualização de Geral — sem abrir janela, sem diálogo nativo e sem dar foco a nada; a notificação do sistema é só a do FR-PKG-42 (revisão D19) | D6, D19; C2 | P1 |
| FR-PKG-24 | O SISTEMA NÃO DEVE baixar o instalador sem a pessoa pedir | D4 | P1 |
| FR-PKG-38 | QUANDO a pessoa clica "Pular esta versão" (Início, Geral) O SISTEMA DEVE gravar a versão em `updates.skippedVersion`, tirar o aviso do Início e da bandeja e não avisar dessa versão nas procuras automáticas; uma versão **maior** que a pulada volta a avisar | D15 | P2 |
| FR-PKG-36 | QUANDO Configurações › Geral é mostrada O SISTEMA DEVE exibir a versão instalada ("Versão 0.2.0"), de `app.getVersion()` | D6 | P2 |

### 5.3 Baixar e instalar — Windows

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-PKG-25 | QUANDO a pessoa clica "Baixar e instalar" (Windows; Início, bandeja ou Geral) O SISTEMA DEVE baixar o `SHA256SUMS.txt` e o `Touch-Speaker-Setup-win-x64.exe` da versão disponível para a pasta de atualização e mostrar o progresso em porcentagem inteira no card do Início e em Geral, e "Baixando atualização… N%" no item da bandeja | D4 | P1 |
| FR-PKG-26 | QUANDO o download termina O SISTEMA DEVE calcular o SHA-256 do arquivo e compará-lo com a linha do instalador no `SHA256SUMS.txt`; SE não bater ENTÃO DEVE apagar o arquivo, mostrar o erro de download e não executar nada; SE bater ENTÃO DEVE mostrar "Versão X pronta para instalar" com "Reiniciar e atualizar" (Início, Geral, bandeja). O SHA-256 DEVE ser conferido **de novo** imediatamente antes de executar o instalador | coordenação 14/dez; D1 | P1 |
| FR-PKG-27 | QUANDO a pessoa clica "Reiniciar e atualizar" e a sessão está livre O SISTEMA DEVE conferir o SHA-256, encerrar a sessão, o hook, a bandeja e o histórico **antes** de iniciar o instalador (o instalador com `--updated` espera ~1,3 s e depois encerra à força o app que ainda estiver aberto — `app-builder-lib/templates/nsis/include/allowOnlyOneInstallerInstance.nsh:105-125`), iniciar o instalador separado do app com `--updated /S --force-run` e sair; SE o instalador não inicia ENTÃO O SISTEMA DEVE registrar `update_failed` `spawn_failed` e reabrir o app (`app.relaunch()`) em vez de ficar meio encerrado | D4; §1.4 | P1 |
| FR-PKG-28 | ENQUANTO a sessão não está livre (`session.phase()` ≠ `idle` ou colagem em curso — `session.ts:140-143`) O SISTEMA DEVE adiar o "Reiniciar e atualizar", mostrar "Atualiza assim que o ditado terminar" e reiniciar na primeira vez que a sessão voltar a ficar livre **depois** de a tecla guardada, se houver, ter tido a vez (`index.ts:307-310`, `hotkey.ts:119-122`) | D5; BR-014 | P1 |
| FR-PKG-29 | QUANDO o instalador está conferido e pronto e a pessoa sai pelo "Sair" da bandeja sem clicar "Reiniciar e atualizar" O SISTEMA DEVE, ao sair, conferir o SHA-256 de novo, encerrar como no FR-PKG-27 e iniciar o instalador com `--updated /S` (sem reabrir); saída por outro caminho (fim de sessão do Windows, processo encerrado por outro instalador) não instala | D4 | P2 |
| FR-PKG-39 | QUANDO o app empacotado abre O SISTEMA DEVE esvaziar a pasta de atualização, ignorando arquivo ainda preso (o instalador que acabou de rodar); um instalador baixado e não instalado é descartado e, se a versão ainda for a mais nova, a pessoa baixa de novo | higiene de disco; o estado é só em memória (§9) | P2 |

### 5.4 macOS

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-PKG-30 | QUANDO há versão disponível (macOS) O SISTEMA DEVE mostrar "Versão X disponível" com "Abrir página de download", que abre no navegador `https://github.com/Victorkaue333/touch-speaker/releases/latest` (URL fixa no main), e NUNCA baixar nem instalar | D2 | P1 |

### 5.5 Validação, erros e registro

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-PKG-31 | SE a procura **automática** falha (sem rede, resposta que não passa na validação do FR-PKG-35, limite do GitHub) ENTÃO O SISTEMA DEVE só registrar `update_failed` e tentar de novo na próxima janela de 30 min, sem nada no Início, na bandeja ou em Geral; SE falha algo que a pessoa **pediu** ("Procurar agora", baixar, instalar) ENTÃO O SISTEMA DEVE mostrar a mensagem em Geral (e no card, se o pedido veio do card) com "Tentar de novo"; o ditado nunca é afetado | D13; C4 em parte | P1 |
| FR-PKG-32 | O SISTEMA DEVE aceitar só tag no formato `v<número>.<número>.<número>` (só dígitos e pontos) e oferecer só versão **maior** que a instalada, comparando número a número como inteiros (`0.10.0` > `0.9.9`); tag em outro formato, igual ou menor é tratada como "sem atualização" | coordenação 14/dez; RISK-063 | P1 |
| FR-PKG-35 | QUANDO lê o Release O SISTEMA DEVE recusar (`invalid_release`) o que não for: `draft` e `prerelease` falsos; os arquivos `Touch-Speaker-Setup-win-x64.exe` (Windows) e `SHA256SUMS.txt` presentes pelo nome exato; `browser_download_url` de cada um **exatamente** `https://github.com/Victorkaue333/touch-speaker/releases/download/<tag>/<nome>`; no `SHA256SUMS.txt` (≤ 16 KB), a linha do instalador com hash de exatamente 64 caracteres hexadecimais; instalador com tamanho declarado ≤ 300 MB e download que não passe disso | coordenação 14/dez; RISK-065 | P1 |
| FR-PKG-33 | QUANDO uma procura, um download ou uma instalação termina O SISTEMA DEVE registrar só metadados: `update_check` (`trigger`: `startup`/`interval`/`manual`, `outcome`: `available`/`none`/`skipped`/`error`, `current`, `latest`, `ms`), `update_download` (`outcome`, `ms`, `bytes`), `update_install` (`mode`: `restart`/`on_quit`, `from`, `to`), `update_failed` (`phase`, `code`, `status` HTTP quando houver); a troca de versão aparece no `app_ready.version` da abertura seguinte — nunca caminho do perfil, conteúdo baixado nem texto | C1; §2.1 | P1 |
| FR-PKG-34 | QUANDO o main recebe `update:action` O SISTEMA DEVE recusar (`ipc_rejected`) remetente que não seja a janela principal aberta, payload fora do §10 e ação que não vale no estado ou no sistema (ex.: `download` no macOS) | NFR-05; §10 | P1 |

**Casos de borda:**

- **Sem rede ao abrir:** falha silenciosa, só log (FR-PKG-31); nova tentativa em 30 min; "Procurar agora" mostra o erro.
- **Limite de 60 pedidos/h por IP** (rede compartilhada): `403`/`429` do GitHub → `rate_limited`, tratado como falha
  (FR-PKG-31); a cadência do app gasta ≤ 1 pedido a cada 30 min (NFR-13).
- **Release sem `SHA256SUMS.txt`, com arquivo renomeado ou URL de outro repositório:** `invalid_release` (FR-PKG-35);
  nada é baixado.
- **`SHA256SUMS.txt` de um build e instalador de outro:** hash não bate → arquivo apagado, nada executado (FR-PKG-26;
  RISK-060).
- **Versão nova publicada com a anterior já baixada e não instalada:** a próxima procura acha a mais nova; o
  instalador antigo é apagado e o estado volta a "disponível".
- **"Reiniciar e atualizar" gravando ou em mãos livres:** adia (FR-PKG-28).
- **Tecla guardada durante a transcrição (`4e2ceef`):** a tecla tem a vez primeiro (FR-PKG-28).
- **App fechado por erro com instalador pronto:** só o "Sair" da bandeja instala ao sair (FR-PKG-29); queda do
  processo não instala, e a próxima abertura descarta o arquivo (FR-PKG-39).
- **Instalação manual ou desinstalação com um instalador pronto:** o instalador manual encerra o app à força, sem
  passar pelo "Sair", então o baixado não roda depois dele; a próxima abertura descarta o arquivo.
- **Disco cheio ou antivírus apagando o arquivo no meio:** erro de download (`write_failed`) ou hash que não bate
  (FR-PKG-26); nada executado.
- **Release apagado, repositório renomeado ou privado:** `not_found` (FR-PKG-31); quem instalou precisa de instalação
  manual (RISK-064).
- **Tag com sufixo (`v0.3.0-beta.1`):** o endpoint não devolve pré-lançamentos e o FR-PKG-32 recusa o formato.
- **`config.json` com `updates` inválido:** cada campo cai no default com `config_invalid_field` (BR-012).
- **Itens do template fora de escopo:** tecla acidental, microfone, chave da Groq, clipboard, app elevado, limite de
  5 min — esta feature não toca nenhum.

---

## 6. Requisitos não-funcionais

| Categoria | Requisito (com limiar) | Como se verifica |
| --- | --- | --- |
| Rede e repouso (**NFR-13**) | Com a procura ligada, no máximo 1 procura na abertura + 1 a cada 30 min + as pedidas; cada procura = 1 pedido ao `releases/latest` (o `SHA256SUMS.txt` e o instalador só no download pedido); com a procura desligada ou sem empacotar, **zero** pedidos ao GitHub; o NFR-03 (≤ 220 MB e ~0% de CPU em repouso) continua valendo | TEST-038 (cadência com relógio injetado); `main.log` depois de 1 dia aberto (V-UP-8); Gerenciador de Tarefas (V-UP-8) |
| Ditado intacto | Download em curso não piora `dictation_done.total_ms` além de p50 com download ≤ p50 sem + 150 ms (o limiar provisório do NFR-10) | V-UP-4: 10 ditados durante um download |
| Privacidade (C1) | Só pedidos de leitura públicos ao GitHub; nenhum dado do usuário; log só com versões, fases, tempos, bytes e códigos | review; `Select-String` no `main.log` (V-UP-9) |
| Integridade | Nenhum instalador executado sem o SHA-256 bater com o `SHA256SUMS.txt` do mesmo Release, conferido no fim do download e de novo logo antes de executar | TEST-038 (comparação e conferência antes do `spawn`), TEST-040 (validação); V-UP-7 |
| Segurança Electron | Canal novo validado no main; CSP da janela intacta; `shell.openExternal` só com a URL fixa do FR-PKG-30; instalador executado só da pasta de atualização do app, nunca de caminho vindo da rede ou da janela | TEST-039; review |
| Foco (C2) | Nada desta feature abre janela ou diálogo, nem tira o foco do app em foco; a notificação do FR-PKG-42 (uma por versão) não toma o foco | V-UP-3, V-UP-12 |
| Acessibilidade | Card com título e botões com nome; progresso `role="progressbar"` com `aria-valuenow`; "pronta para instalar" anunciado uma vez (`aria-live="polite"`); interruptor com o mesmo controle dos outros de Configurações; tokens existentes (≥ 4,5:1) | review; Narrador no V-UP-3 |
| Degradação | Falha de atualização nunca fecha o app nem afeta o ditado | TEST-038; V-UP-5 |
| i18n | N/A — pt-BR em `strings.ts` | — |
| Fuso horário | N/A — nada de data ou hora nesta interface | — |

---

## 7. Telas e estados

**Onde monta:** card novo no topo do Início (`frontend/src/renderer/main-window/index.html:94`, antes do "Como
ditar"); linhas "Atualização" e "Procurar atualizações automaticamente" no card "Sistema" de Configurações › Geral
(`index.html:326`, card `group-system` em `:358`); item no menu da bandeja (`frontend/src/main/tray.ts:111-119`, depois
da linha de status). Textos em `frontend/src/main/strings.ts`.
**Onde NÃO aparece:** na pílula, em diálogo nativo, numa janela aberta sozinha. A notificação do sistema e o selo "Nova versão" vieram com a revisão D19 (§19.3).

| Estado (`UpdateState`) | Início | Bandeja | Configurações › Geral |
| --- | --- | --- | --- |
| `idle` / `up-to-date` | nada | nada | "Versão 0.2.0" · "Você está na versão mais recente" (só depois de procurar) · "Procurar agora" |
| `checking` | nada | nada | "Procurando…" ("Procurar agora" desabilitado) |
| `available` (Windows) | card "Versão X disponível" + "Baixar e instalar" + "Pular esta versão" | item "Baixar e instalar a versão X" | "Versão X disponível" + "Baixar e instalar" + "Pular esta versão" |
| `available` (macOS) | card + "Abrir página de download" + "Pular esta versão" | item "Abrir página de download (versão X)" | idem |
| `skipped` (procura automática achou a versão pulada) | nada | nada | "Versão X pulada" + "Procurar agora" |
| `downloading` | barra e "N%" | item desabilitado "Baixando atualização… N%" | barra e "N%" |
| `ready` | "Versão X pronta para instalar" + "Reiniciar e atualizar" | item "Reiniciar e atualizar" | idem |
| `waiting` | "Atualiza assim que o ditado terminar" | item desabilitado, mesmo texto | idem |
| `error` | nada se veio da procura automática; mensagem + "Tentar de novo" se veio de um pedido no card | nada | só se veio de um pedido: "Não foi possível procurar atualização" / "baixar a atualização" + "Tentar de novo" |
| `disabled` (sem empacotar) | nada | nada | "Versão 0.2.0 (desenvolvimento)", sem botões; o interruptor fica desabilitado |

O interruptor "Procurar atualizações automaticamente" fica em Geral em todos os estados (ligado por padrão), com a
ajuda: "Consulta a página de versões do Touch Speaker no GitHub. Nada seu é enviado."

### 7.1 Wireframe — diagrama 1 de 4

```text
Início (janela principal) — estado available (Windows)
┌─────────────────────────────────────────────────────────────────┐
│ Início                                                          │
│ ┌─ card "Atualização" ────────────────────────────────────────┐ │
│ │ Versão 0.2.1 disponível                                     │ │
│ │ Você está na 0.2.0.   Pular esta versão  [ Baixar e instalar ]│
│ └─────────────────────────────────────────────────────────────┘ │
│ ┌─ Como ditar ───────────┐ ┌─ Estado ─┐ ┌─ Chave da Groq ─┐     │
│ ...                                                             │
└─────────────────────────────────────────────────────────────────┘

mesmo card — downloading → ready → waiting
│ Baixando a versão 0.2.1…  [██████████░░░░░░░░░░]  48%           │
│ Versão 0.2.1 pronta para instalar.   [ Reiniciar e atualizar ]  │
│ Atualiza assim que o ditado terminar.                           │

mesmo card — macOS
│ Versão 0.2.1 disponível   Pular esta versão  [ Abrir página de download ] │

Menu da bandeja (available)
┌──────────────────────────────────────────┐
│ (status só com problema, como hoje)      │
│ Baixar e instalar a versão 0.2.1         │  ← item novo, só quando há versão
│ Microfone: padrão do sistema             │
│ ──────────────                           │
│ Abrir Touch Speaker                      │
│ Abrir pasta de configuração              │
│ Sair                                     │
└──────────────────────────────────────────┘

Configurações › Geral — card "Sistema", linhas novas
│ Atualização                          Versão 0.2.0 · Você está na versão mais recente  [ Procurar agora ] │
│ Procurar atualizações automaticamente                                              [■■ ligado]       │
│   Consulta a página de versões do Touch Speaker no GitHub. Nada seu é enviado.                       │
│ Atualização (erro de um pedido)      Não foi possível procurar atualização          [ Tentar de novo ]│
```

Sem diferença com duas telas, tema ou aparência: usa cards, botões, interruptor e tokens existentes.

---

## 8. Arquitetura — onde isso encaixa

**Lados envolvidos:** main — `release-check.ts` (novo, puro: validar o JSON do Release, ler o `SHA256SUMS.txt`,
comparar versões), `update-controller.ts` (novo, puro: estado, cadência, adiamento, pular versão), `update-port.ts`
(novo: `fetch`, arquivo, `node:crypto`, `child_process.spawn`, `shell.openExternal`), `index.ts` (liga), `tray.ts`
(item), `config.ts` (campo `updates`), `strings.ts` · janela — `shared/ipc.ts`, `preload/main-window.ts`,
`renderer/main-window/`. Empacotamento e workflow: **sem mudança** (D1).

**Componente novo ou existente?** Novos `release-check` e `UpdateController` — não cabem em nenhum existente. O resto
reusa: o push `app:status` com um campo `update` (D10); o ponto em que a sessão avisa que mudou (`index.ts:307-310`,
o mesmo que dispara a tecla guardada); o `quit` da bandeja (`:392-399`) e o `before-quit` (`:580-584`); a fila única de
escrita do `config.json` (a mesma do `theme:set` e do `appearance:set`); o `fetch` do Node no main (o mesmo do
`GroqTranscriber`).

**Lógica pura ou presa ao Electron?** `release-check` e `UpdateController` não importam `electron`: recebem `fetch`,
relógio, `isSessionFree()` e a porta. Testáveis com `node:test` (TEST-038, TEST-040). A `UpdatePort` real é fina:
grava o arquivo em streaming calculando o SHA-256, lê o arquivo para conferir de novo, inicia o instalador destacado
(`spawn(..., { detached: true, stdio: 'ignore' }).unref()`) e abre a URL fixa.

**Pasta de atualização:** `%LOCALAPPDATA%\Touch Speaker\updates\` (a mesma pasta local do banco do histórico, ADR-09 —
fora do perfil que viaja), só um instalador por vez; criada sob demanda, esvaziada a cada abertura (FR-PKG-39).

**Provedor externo?** O GitHub — segundo destino de rede do app em execução, registrado na ADR-15 e, na implementação,
no `docs/INTEGRATION.md` e no Security Guide §4 (§16).

**Estado:** o `UpdateController` é dono do estado da atualização, só em memória; o `SessionController` continua dono da
sessão, só lido.

**Configuração:** `updates.autoCheck` e `updates.skippedVersion` no `config.json` (§9).

```text
abertura (empacotado, autoCheck) → +10 s → check('startup')
   → GET api.github.com/repos/Victorkaue333/touch-speaker/releases/latest
   → validar (FR-PKG-35) → comparar (FR-PKG-32) → pulada? (FR-PKG-38)
   → available → app:status.update + item da bandeja
   → [Windows] Baixar → GET SHA256SUMS.txt → linha do .exe (64 hex)
                      → GET .exe → pasta de atualização, SHA-256 em streaming → bate? → ready : apaga + erro
       → Reiniciar → sessão livre? → confere SHA-256 de novo → encerra sessão/hook/histórico → spawn .exe --updated /S --force-run → sai
                   → ocupada → waiting → pill.setState → onSessionUpdate → (tecla guardada primeiro) → idem
       → Sair com ready → confere de novo → spawn .exe --updated /S
   → [macOS] Abrir página → shell.openExternal(URL fixa)
```

### 8.1 UML de sequência — diagrama 2 de 4

```mermaid
sequenceDiagram
    actor U as Pessoa
    participant W as Janela principal
    participant M as Main (UpdateController)
    participant S as SessionController
    participant G as GitHub
    participant D as Pasta de atualizacao
    participant I as Instalador NSIS

    M->>G: GET releases/latest (10 s apos abrir, a cada 30 min, ou Procurar agora)
    alt sem rede, limite, Release invalido
        G-->>M: erro ou JSON recusado
        M->>M: log update_failed
        opt foi Procurar agora
            M->>W: app:status.update error
        end
    else versao igual, menor ou pulada
        G-->>M: tag
        M->>W: app:status.update up-to-date ou skipped
    else versao maior
        G-->>M: tag vX e URLs validadas
        M->>W: app:status.update available X (e item da bandeja)
        U->>W: Baixar e instalar
        W->>M: update:action download
        M->>G: GET SHA256SUMS.txt
        M->>G: GET Touch-Speaker-Setup-win-x64.exe
        G-->>D: bytes (SHA-256 calculado no caminho)
        M->>W: app:status.update downloading N
        alt hash diferente
            M->>D: apaga o arquivo
            M->>W: app:status.update error (download)
        else hash igual
            M->>W: app:status.update ready
            U->>W: Reiniciar e atualizar
            W->>M: update:action install
            M->>S: phase() e isInserting()
            alt sessao ocupada
                M->>W: app:status.update waiting
                S-->>M: sessao livre (pill.setState, depois da tecla guardada)
            end
            M->>D: confere o SHA-256 de novo
            M->>M: encerra sessao, hook, bandeja e historico
            M->>I: spawn --updated /S --force-run (destacado)
            M->>M: sai (se o spawn falha, app.relaunch)
            I-->>U: app reaberto na versao X
        end
    end
```

### 8.2 Máquina de estados da atualização

```mermaid
stateDiagram-v2
    [*] --> disabled: nao empacotado
    [*] --> idle: empacotado
    idle --> checking: 10 s ou 30 min (autoCheck) ou Procurar agora
    up_to_date --> checking: 30 min (autoCheck) ou Procurar agora
    skipped --> checking: 30 min (autoCheck) ou Procurar agora
    error --> checking: 30 min (autoCheck) ou Tentar de novo
    checking --> up_to_date: versao igual, menor ou formato invalido
    checking --> skipped: versao = skippedVersion (procura automatica)
    checking --> available: versao maior
    checking --> error: falha
    available --> skipped: Pular esta versao
    available --> checking: 30 min (pode achar uma mais nova)
    available --> downloading: Baixar e instalar (Windows)
    available --> available: Abrir pagina de download (macOS)
    downloading --> ready: SHA-256 bate
    downloading --> error: falha ou SHA-256 diferente (arquivo apagado)
    ready --> installing: Reiniciar e atualizar, sessao livre
    ready --> waiting: Reiniciar e atualizar, sessao ocupada
    waiting --> installing: sessao livre
    ready --> installing: Sair do app (sem reabrir)
    installing --> [*]: instalador iniciado, app fecha
```

`error` lembra a fase (`check`/`download`/`install`) e a origem (automática ou pedido) — decide se aparece (FR-PKG-31).
Em `downloading`, `waiting` e `installing` a procura periódica não roda (FR-PKG-20). `installing` volta a `error` se o
SHA-256 não bater na conferência final (o app continua aberto); se o `spawn` falhar depois do encerramento, o app
reabre (FR-PKG-27).

---

## 9. Modelo de dados

**Onde vive:** `config.json` (dois campos novos, aditivos — o `config.json` continua em `version: 1`, como nos campos
aditivos anteriores, B.2 do SDD) e a pasta de atualização (só o instalador baixado).

**Muda o formato de dado persistido?** Só campos aditivos no `config.json`; sem spec de migração (a regra de BR-012 já
cobre ausente e inválido). **Por que não reusar campo existente:** nenhum campo trata de rede além da Groq nem guarda
versão.

| Onde | Campo | Tipo | Default | Faixa válida e o que acontece se for inválido |
| --- | --- | --- | --- | --- |
| `config.json` | `updates.autoCheck` | boolean | `true` (D7) | não booleano → `true` e `config_invalid_field` `field: "updates"` |
| `config.json` | `updates.skippedVersion` | string \| null | `null` | `null` ou `<n>.<n>.<n>` só com dígitos; outro valor → `null` e `config_invalid_field` |
| pasta de atualização | `Touch-Speaker-Setup-win-x64.exe` (+ `.part` durante o download) | arquivo | ausente | apagado se o SHA-256 não bate (FR-PKG-26) e em toda abertura do app (FR-PKG-39) |
| memória | `UpdateState` (§8.2), versão disponível, hash esperado | — | `idle` / `disabled` | — |

- **Gravação:** os dois campos são escritos só pela fila única do `config.json` (como `theme` e `appearance`), pelo
  `update:action`; campo desconhecido continua preservado.
- **Retenção:** `skippedVersion` fica até a pessoa pular outra versão (uma versão maior simplesmente não é igual a ele);
  o instalador, até a próxima abertura numa versão igual ou maior.
- **Privacidade:** nada do que a pessoa dita, configura ou guarda vai à rede ou a esses arquivos.

### 9.1 ER — diagrama 3 de 4

```mermaid
erDiagram
    CONFIG_JSON ||--|| UPDATES : "tem"
    UPDATES ||--o| GITHUB_RELEASE : "pula a versao de"
    GITHUB_RELEASE ||--|| SHA256SUMS_TXT : "publica"
    GITHUB_RELEASE ||--|{ INSTALADOR : "publica com nome fixo"
    SHA256SUMS_TXT ||--|{ INSTALADOR : "da o SHA-256 de"
    PASTA_ATUALIZACAO ||--o| INSTALADOR : "guarda o baixado"
    CONFIG_JSON {
        int version "inalterado, 1"
        string theme "existente"
        object appearance "existente"
    }
    UPDATES {
        boolean autoCheck "novo, true"
        string skippedVersion "novo, null"
    }
    GITHUB_RELEASE {
        string tag_name "vN.N.N"
        boolean draft "false"
        boolean prerelease "false"
    }
    SHA256SUMS_TXT {
        string linha "64 hex, dois espacos, nome"
    }
    INSTALADOR {
        string name "Touch-Speaker-Setup-win-x64.exe"
        string browser_download_url "so do proprio repo e tag"
        int size "ate 300 MB"
    }
    PASTA_ATUALIZACAO {
        string caminho "LOCALAPPDATA Touch Speaker updates"
    }
```

Unicidade: a versão é única por tag (o workflow exige tag = `version`, `release.yml:65-67`); o `SHA256SUMS.txt` é
gerado no mesmo job que publica os instaladores (`release.yml:98-102`); a pasta guarda um instalador por vez.

---

## 10. Contrato

**Canais IPC** (D10: reusa o push `app:status`; um canal novo de pedido)

| Canal | Direção | Payload | Validação no main |
| --- | --- | --- | --- |
| `app:status` (existente, `shared/ipc.ts:34`) | main → janela | `AppStatus` ganha `update: { state: 'disabled' \| 'idle' \| 'checking' \| 'up-to-date' \| 'skipped' \| 'available' \| 'downloading' \| 'ready' \| 'waiting' \| 'error'; current: string; latest: string \| null; percent: number \| null; error: { phase: 'check' \| 'download' \| 'install'; code: UpdateErrorCode } \| null; autoCheck: boolean; canInstall: boolean }` (`canInstall` = `false` no macOS) | — (saída) |
| `update:action` (novo) | janela → main (`invoke`) | `{ action: 'check' \| 'download' \| 'install' \| 'open-release' \| 'skip' }` ou `{ action: 'set-auto-check', enabled: boolean }` | remetente = janela principal aberta; objeto só com as chaves da forma escolhida; ação válida no estado e no sistema (FR-PKG-34) → senão `ipc_rejected`. Responde `{ ok: true }` ou `{ ok: false, code }` |

Sem `sessionId`: não é evento de ditado (como `theme:set` e `appearance:set`). O `settings:save` não muda (evita a
colisão do RISK-059). A bandeja chama o controlador direto.

**HTTP (provedor externo)** — só no main, sem autenticação, com o `fetch` do Node:

| Método | URL | Cabeçalhos | Retorno usado |
| --- | --- | --- | --- |
| `GET` | `https://api.github.com/repos/Victorkaue333/touch-speaker/releases/latest` | `Accept: application/vnd.github+json`, `User-Agent: Touch-Speaker` (sem versão nem dado da máquina); timeout 10 s | `tag_name`, `draft`, `prerelease`, `assets[].name`, `assets[].size`, `assets[].browser_download_url` |
| `GET` | `https://github.com/Victorkaue333/touch-speaker/releases/download/<tag>/SHA256SUMS.txt` | timeout 10 s; ≤ 16 KB | a linha `<64 hex>  Touch-Speaker-Setup-win-x64.exe` |
| `GET` | `https://github.com/Victorkaue333/touch-speaker/releases/download/<tag>/Touch-Speaker-Setup-win-x64.exe` | sem timeout total, 30 s sem bytes = falha; ≤ 300 MB | o instalador (só Windows, só a pedido) |

Os downloads de Release do GitHub redirecionam para outro host do próprio GitHub; o app segue o redirecionamento por
HTTPS e **não** fixa esse host — o que vale é a URL inicial (FR-PKG-35) e o SHA-256 (FR-PKG-26).

**Códigos de erro** (`UpdateErrorCode`, só da atualização; não entram na `ErrorCode` da pílula):
`offline`, `rate_limited` (`403`/`429` do GitHub), `not_found` (`404`), `invalid_release` (FR-PKG-35/32),
`checksum` (SHA-256), `write_failed` (disco), `spawn_failed` (instalador não iniciou), `busy`, `unsupported`,
`unknown`. Mensagens em `strings.ts`; contrato em `docs/API.md` na implementação.

**Efeitos colaterais:** rede para o GitHub; arquivo na pasta de atualização; ao instalar, o app fecha e o instalador
roda; item novo no menu da bandeja; dois campos no `config.json`; eventos novos no log (FR-PKG-33).

**Compatibilidade:** `AppStatus` ganha um campo — janela e main vêm sempre do mesmo pacote. Nenhum canal existente
muda. O `config.json` antigo abre com os defaults.

---

## 11. Fluxo ponta a ponta

```text
1. o Victor sobe a version, cria a tag v0.2.1; o workflow publica .exe, .dmg, .zip e SHA256SUMS.txt (como hoje)
2. no PC com a 0.2.0, o app abre (ou passam 30 min), com a procura ligada → GET releases/latest (FR-PKG-19, 20)
3. valida (FR-PKG-35), compara (FR-PKG-32), não é a pulada (FR-PKG-38) → aviso no Início, bandeja e Geral (FR-PKG-23)
4. Windows: "Baixar e instalar" → SHA256SUMS.txt + .exe com progresso (FR-PKG-25) → SHA-256 bate → pronta (FR-PKG-26)
5. "Reiniciar e atualizar" → sessão livre? sim → confere de novo → encerra → instalador silencioso → app reabre (FR-PKG-27)
                           não → "Atualiza assim que o ditado terminar" → ao ficar livre, passo 5 (FR-PKG-28)
   ou a pessoa sai → confere de novo → instala ao sair, sem reabrir (FR-PKG-29)
6. macOS: "Abrir página de download" → navegador na página do Release (FR-PKG-30)
7. abertura da 0.2.1 → esvazia a pasta de atualização (FR-PKG-39); app_ready.version mostra 0.2.1
```

### 11.1 Fluxograma — diagrama 4 de 4

```mermaid
flowchart TD
    A[App abre] --> B{Empacotado?}
    B -- nao --> B1[/Geral: versao, desenvolvimento, nada procurado - FR-PKG-21, 36/]
    B -- sim --> B2[Esvazia a pasta de atualizacao - FR-PKG-39]
    B2 --> C0{Procura automatica ligada? - FR-PKG-37}
    C0 -- nao --> C1[/Nada ate Procurar agora - FR-PKG-22/]
    C1 --> C
    C0 -- sim --> C[Espera 10 s ou 30 min, ou Procurar agora - FR-PKG-19, 20, 22]
    C --> D{GitHub respondeu e o Release passou na validacao? - FR-PKG-35}
    D -- nao --> D1{Foi Procurar agora?}
    D1 -- sim --> D2[/Geral: Nao foi possivel procurar + Tentar de novo - FR-PKG-31/]
    D1 -- nao --> D3[/So log update_failed - FR-PKG-31, 33/]
    D2 --> C
    D3 --> C
    D -- sim --> E{Tag vN.N.N maior que a instalada? - FR-PKG-32}
    E -- nao --> E1[/Geral: Voce esta na versao mais recente/]
    E1 --> C
    E -- sim --> E2{E a versao pulada e a procura foi automatica?}
    E2 -- sim --> E3[/Nada no Inicio e na bandeja, Geral: versao pulada - FR-PKG-38/]
    E3 --> C
    E2 -- nao --> F[/Inicio, bandeja e Geral: Versao X disponivel, nada baixado - FR-PKG-23, 24/]
    F --> F1{Pessoa pulou a versao?}
    F1 -- sim --> E3
    F1 -- nao --> G{Sistema}
    G -- macOS --> G1[/Abrir pagina de download no navegador - FR-PKG-30/]
    G -- Windows --> H{Pessoa clicou Baixar e instalar?}
    H -- nao --> C
    H -- sim --> I[Baixa SHA256SUMS e instalador com progresso - FR-PKG-25]
    I --> J{Download ok e SHA-256 bate? - FR-PKG-26}
    J -- nao --> J1[/Apaga o arquivo, erro + Tentar de novo - FR-PKG-26, 31/]
    J1 --> F
    J -- sim --> K[/Pronta: Reiniciar e atualizar - FR-PKG-26/]
    K --> L{O que a pessoa faz?}
    L -- sai do app --> L1[/Confere de novo e instala ao sair, sem reabrir - FR-PKG-29/]
    L -- clica Reiniciar --> M{Sessao livre?}
    M -- nao --> M1[/Atualiza assim que o ditado terminar - FR-PKG-28/]
    M1 --> M
    M -- sim --> N{SHA-256 ainda bate e o instalador iniciou?}
    N -- nao --> N1[/Erro registrado, app continua ou reabre - FR-PKG-27, 31/]
    N -- sim --> O[/App fecha, instalador silencioso, app reabre na versao X - FR-PKG-27/]
```

Conferência com o §5: FR-PKG-19…32 e 35…39 aparecem em ramo. Dois FR não são ramo da jornada e ficam fora de
propósito: FR-PKG-33 (log, em todos os ramos) e FR-PKG-34 (validação do IPC — mensagem inválida não tem tela).

---

## 12. Alternativas consideradas

**D1 — verificador próprio × `electron-updater`** (a comparação que a orquestração pediu):

| Critério | Verificador próprio (**recomendado**) | `electron-updater` 6.8.12 |
| --- | --- | --- |
| Dependência | **nenhuma**: `fetch`, `node:crypto`, `fs`, `child_process` e `shell` que o app já usa | dependência de **runtime** nova (+ `builder-util-runtime`, `js-yaml`, `semver`, `fs-extra`, `lazy-val`, `lodash.*`, `tiny-typed-emitter`) dentro do `app.asar` |
| ADR | ADR-15 pelo **serviço** novo (GitHub como destino de rede) | ADR-15 pelo serviço **e** pela dependência, e substitui a linha "Sem `electron-updater`" da ADR-10 |
| Empacotamento e workflow | **nada muda**: usa os nomes fixos (FR-PKG-16) e o `SHA256SUMS.txt` que o Release já tem | `publish` deixa de ser `null`; o workflow passa a subir `latest.yml`, `latest-mac.yml` e `.blockmap` (a confirmar num spike); ao subir o `electron-builder` para a linha 27, chave Ed25519 nos segredos |
| Integridade | SHA-256 do `SHA256SUMS.txt`, conferido antes de executar e de novo logo antes; URL e formatos validados por nós (FR-PKG-35) | `sha512` do `latest.yml`; mesma confiança (os dois vêm do mesmo Release) |
| Autenticidade (sem assinatura) | nenhuma — a conta do GitHub é a garantia (RISK-065) | nenhuma — sem `publisherName` não confere assinatura (§1.4) |
| macOS ad-hoc | mesmo caminho da procura; o botão abre a página | o `MacUpdater` usa o Squirrel.Mac, que exige assinatura; também ficaria só no aviso, com a procura funcionando a confirmar |
| Download | sempre inteiro (~107 MB) | diferencial pelo `.blockmap`, com volta ao inteiro; a primeira atualização é sempre inteira |
| Trabalho | +~1 dia: baixar com progresso, hash, `spawn` destacado, instalar ao sair, limpeza — tudo testável com `fetch` injetado | menos código de download e execução; mais configuração de build e um spike; o pacote decide coisas que hoje o projeto decide (padrões `true` a desligar, pré-lançamento) |
| Encaixe no projeto | o mesmo caminho das ADR-09, 12 e 13: preferir o que já vem no Electron/Node a pacote novo | segue a família do `electron-builder` já adotado |

**Recomendação: verificador próprio.** Zero dependência e zero mudança de build, usa o que o Release já publica, mesmo
caminho no Windows e no macOS, e a lógica sensível (o que é um Release válido, comparação de versão) fica pura e
testada. O preço é ~1 dia a mais e o download sem diferencial.

Outras alternativas:

| Alternativa | Por que foi rejeitada |
| --- | --- |
| Só avisar e abrir o link do Release também no Windows | Não atende "atualize daqui": a pessoa ainda baixa e roda o instalador à mão |
| `autoUpdater` nativo do Electron (Squirrel.Windows) | O instalador é NSIS (ADR-10); Squirrel.Windows é outro formato |
| `update-electron-app` / update.electronjs.org | Serviço de terceiros no meio; exige app assinado no macOS |
| Baixar sozinho e só avisar "pronta" | ~107 MB por versão sem a pessoa pedir; o Victor pediu "para que eu atualize daqui" (D4) |
| Notificação do sistema quando há versão | Fura o C2 |
| Ler o feed `releases.atom` em vez da API | XML para analisar à mão e sem a lista de arquivos com URL; a API devolve JSON com `draft`, `prerelease` e `assets` |
| Usar o campo `digest` dos arquivos na API em vez do `SHA256SUMS.txt` | A documentação não descreve o formato do `digest`; o `SHA256SUMS.txt` é nosso e o formato é conhecido (`sha256sum`) |
| Sem interruptor | É a segunda saída de rede do app; quem quiser só a Groq precisa poder desligar (D7) |
| Gravar o interruptor pelo `settings:save` | Muda as nove chaves exatas (colisão do RISK-059) e o `settings:save` vale depois de reiniciar; o interruptor vale na hora |

---

## 13. Riscos

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| **RISK-060** — Release sem `SHA256SUMS.txt`, com o instalador renomeado, ou com hash de outro build | Ninguém atualiza (`invalid_release`) ou o download é descartado | O workflow gera o `SHA256SUMS.txt` no mesmo job que publica (`release.yml:98-121`) e falha se faltar instalador (`:82`); o README proíbe subir arquivo à mão; nomes fixos (FR-PKG-16) |
| **RISK-061** — SmartScreen, Smart App Control ou antivírus diante do instalador **sem assinatura** iniciado pelo app em silêncio | Não se sabe se o aviso aparece (não há fonte); se o instalador for bloqueado, o app já fechou e fica na versão antiga até reabrir | Observar no V-UP-6 e registrar; o app antigo continua instalado; assinatura é o FR-PKG-17 (Fase 4) |
| **RISK-062** — macOS só avisa | O amigo do Mac continua instalando à mão, com Gatekeeper e permissões a cada versão (RISK-novo-2) | Aceito no D2; resolve-se com Developer ID (Fase 4) |
| **RISK-063** — tag fora do formato ou comparação de versão errada (texto em vez de número) | Oferecer versão menor (`0.9.9` "maior" que `0.10.0` como texto) ou pré-lançamento | FR-PKG-32: só `vN.N.N` e comparação número a número; TEST-040 com `0.10.0` > `0.9.9` |
| **RISK-064** — Release apagado, repositório renomeado ou privado | A procura falha para sempre nos apps instalados | Não apagar Releases (regra de rollback da `distribuicao-windows-macos` §15); URL fixa documentada; falha silenciosa (FR-PKG-31) |
| **RISK-065** — cadeia de fornecimento: quem publicar uma tag no repositório publica uma atualização que todo app aceita — o SHA-256 só prova que o arquivo é o do mesmo Release | Instalador malicioso em todo PC que clicar "Reiniciar e atualizar" | Só o `GITHUB_TOKEN` do job do Release escreve; actions fixadas por commit; URL inicial só do próprio repositório e tag (FR-PKG-35); verificação em duas etapas ativada na conta do GitHub do Victor em 14/dez/2026; a assinatura (FR-PKG-17) fecha de vez. **Mitigado em parte:** a verificação em duas etapas está ativa; **segue aberto, aguardando o Victor**, quem mais tem permissão de escrita no repositório |
| **RISK-066** — limite de 60 pedidos/h por IP da API do GitHub, e mudança no formato da resposta | Em rede compartilhada, a procura pode falhar com `403`/`429`; um campo renomeado vira `invalid_release` | Cadência de 30 min (NFR-13); falha silenciosa; validação estrita que falha fechada, nunca baixa nada duvidoso |
| **RISK-067** — instalação silenciosa muda as opções do assistente | Início automático ou atalho da área de trabalho somem ou voltam (fura o FR-PKG-07) | Lido no `installer.nsh`: sem a página de opções o início automático não é tocado (`:27-29`, `:78-82`) e o desinstalador antigo com `--updated` não o apaga (`:86-89`); o atalho segue o padrão do `electron-builder` (`createDesktopShortcut: true`, `electron-builder.yml:77`) — confirmar no V-UP-2 |
| **RISK-068** — reinício no meio de um ditado | Perde o que a pessoa falava | FR-PKG-28; TEST-038 |
| **RISK-069** — código próprio de download e execução: arquivo parcial, disco cheio, arquivo trocado entre a conferência e a execução, instalador que não inicia | App fecha sem atualizar, ou executa arquivo errado | Download em `.part` renomeado só depois do hash; SHA-256 conferido de novo logo antes do `spawn`; histórico fechado antes do `spawn` (o instalador encerra à força o app que demora); se o `spawn` falha, o app reabre (FR-PKG-27); pasta só do app; tudo testado com porta falsa (TEST-038) |

Riscos do SDD tocados: **RISK-004** igual (nada nativo, nenhuma dependência); **RISK-005** igual; **RISK-059** evitado
(o `settings:save` não muda); o **RISK-novo-2** da `distribuicao-windows-macos` explica o D2.

---

## 14. Critérios de aceite

| # | Critério | Verifica |
| --- | --- | --- |
| 1 | DADO o app empacotado na 0.2.0, a procura ligada e o Release 0.2.1 QUANDO o app abre ENTÃO em até 15 s o Início mostra "Versão 0.2.1 disponível" e a bandeja o item, sem janela nova nem foco roubado | FR-PKG-19, 23; C2 |
| 2 | DADO o app aberto há 30 min QUANDO o relógio passa dos 30 min ENTÃO acontece uma procura (`update_check` `trigger: "interval"`) | FR-PKG-20 |
| 3 | DADO `npm run dev` QUANDO o app abre ENTÃO nenhum `update_check` aparece e Geral mostra "(desenvolvimento)" | FR-PKG-21, 36 |
| 4 | DADO a procura desligada e a versão 0.2.1 pulada QUANDO a pessoa clica "Procurar agora" ENTÃO aparece "Versão 0.2.1 disponível" | FR-PKG-22, 37, 38 |
| 5 | DADO a procura desligada QUANDO o app fica aberto 1 dia ENTÃO nenhum pedido ao GitHub sai (nenhum `update_check` automático) | FR-PKG-37; NFR-13 |
| 6 | DADO "Versão 0.2.1 disponível" QUANDO a pessoa clica "Pular esta versão" ENTÃO o aviso some do Início e da bandeja, `updates.skippedVersion` é `"0.2.1"`, e a 0.2.2 publicada depois volta a avisar | FR-PKG-38 |
| 7 | DADO versão disponível QUANDO ninguém clica nada ENTÃO a pasta de atualização continua vazia | FR-PKG-24 |
| 8 | DADO versão disponível (Windows) QUANDO a pessoa clica "Baixar e instalar" ENTÃO o progresso sobe até 100% e aparece "Reiniciar e atualizar" | FR-PKG-25, 26 |
| 9 | DADO um `SHA256SUMS.txt` com o hash errado QUANDO a pessoa baixa ENTÃO aparece o erro de download, o arquivo some da pasta e nada é executado | FR-PKG-26; NFR integridade |
| 10 | DADO "pronta" e a sessão livre QUANDO a pessoa clica "Reiniciar e atualizar" ENTÃO o app fecha, nenhum assistente aparece, o app reabre sozinho, o log tem `update_install` `{mode: "restart", from: "0.2.0", to: "0.2.1"}` seguido de `app_ready.version: "0.2.1"`, e a pasta de atualização está vazia | FR-PKG-27, 33, 39 |
| 11 | DADO "pronta" e um ditado em mãos livres QUANDO a pessoa clica "Reiniciar e atualizar" ENTÃO aparece "Atualiza assim que o ditado terminar", o ditado termina e é colado, e só então o app fecha | FR-PKG-28 |
| 12 | DADO "pronta" QUANDO a pessoa usa "Sair" ENTÃO o instalador roda em silêncio e o app não reabre; abrir de novo mostra a versão nova | FR-PKG-29 |
| 13 | DADO o macOS com versão disponível QUANDO a pessoa clica "Abrir página de download" ENTÃO o navegador abre o último Release e nada é baixado pelo app | FR-PKG-30 |
| 14 | DADO o PC sem rede QUANDO a procura automática roda ENTÃO Início, bandeja e Geral não mudam, o log tem `update_failed` `code: "offline"`, e um ditado em seguida funciona; "Procurar agora" mostra o erro com "Tentar de novo" | FR-PKG-31; C4 em parte |
| 15 | DADO tags `v0.10.0` (Release) e `0.9.9` (instalada) QUANDO compara ENTÃO oferece; DADO `v0.2.1-beta`, `v0.2`, `0.2.1` sem `v` ou versão igual/menor ENTÃO não oferece | FR-PKG-32 |
| 16 | DADO um Release cuja `browser_download_url` aponta para outro repositório ou outra tag, ou sem `SHA256SUMS.txt`, ou com hash de 63 caracteres ENTÃO a procura dá `invalid_release` e nada é baixado | FR-PKG-35 |
| 17 | DADO um roteiro inteiro QUANDO se busca no `main.log` por texto ditado, caminho do perfil ou conteúdo baixado ENTÃO nada aparece; só os eventos do FR-PKG-33 | FR-PKG-33; C1 |
| 18 | DADO um teste ou o DevTools da janela (em dev) QUANDO se manda `update:action` com ação desconhecida, campo extra, `enabled` não booleano ou `download` no macOS ENTÃO é recusado com `ipc_rejected` | FR-PKG-34 |

**Testes previstos**

| Arquivo | O que cobre |
| --- | --- |
| `frontend/src/test/update-controller.test.ts` (**TEST-038**) | `UpdateController` com porta falsa e relógio injetado: 10 s e 30 min (nenhuma procura com `autoCheck` falso, em `downloading`/`waiting`/`installing`), `disabled` sem empacotar, transições do §8.2, pular versão e "Procurar agora" que ignora os dois, adiamento com sessão ocupada liberado só depois da tecla guardada, erro automático (só log) × pedido (visível), conferência de novo antes do `spawn` e app que não fecha se o `spawn` falha, macOS sem `download`/`install`, limpeza da pasta, eventos de log sem texto (FR-PKG-19…31, 33, 36…39) |
| `frontend/src/test/release-check.test.ts` (**TEST-040**) | puro, com JSON e `SHA256SUMS.txt` de exemplo: formato `vN.N.N`, comparação número a número (`0.10.0` > `0.9.9`, igual, menor), `draft`/`prerelease`, nome exato dos arquivos, URL só do próprio repositório e tag (outro dono, outro repo, outra tag, `http:`, host diferente → recusa), linha do `SHA256SUMS.txt` com 64 hex (63, 65, não hex, nome diferente → recusa), tamanhos (FR-PKG-32, 35) |
| `frontend/src/test/update-ipc.test.ts` (**TEST-039**; arquivo próprio em vez de ampliar `main-window-ipc.test.ts` e `config.test.ts`, que outras specs mexiam no mesmo dia) | `update:action` aceito só nas seis formas e com o remetente certo; `AppStatus.update` com a forma do §10; `updates.autoCheck`/`skippedVersion` com default, inválido → `config_invalid_field`, gravados pela fila e relidos (FR-PKG-34, 37, 38) |
| Roteiro manual **V-UP-1…10** (abaixo) | o que só se vê com dois Releases publicados e o app instalado |

**Roteiro manual V-UP** (app **instalado**, não `npm run dev`; resultado anotado aqui; PEND-016):

1. **V-UP-1 — primeira versão com o recurso:** publicar `v0.2.0` (D9); instalar à mão por cima da 0.1.2 (SmartScreen
   como hoje). Em Geral: "Versão 0.2.0", interruptor ligado, "Procurar agora" → "mais recente".
2. **V-UP-2 — atualizar pelo app:** publicar `v0.2.1`; abrir a 0.2.0 e esperar o aviso (1); "Baixar e instalar" (8);
   "Reiniciar e atualizar" (10). Depois: chave da Groq, `config.json`, histórico, início automático e atalho da área de
   trabalho como estavam (FR-PKG-07, RISK-067).
3. **V-UP-3 — foco e acessibilidade:** com o Bloco de Notas em foco quando o aviso chega, o cursor continua piscando;
   card, progresso e interruptor com o Narrador.
4. **V-UP-4 — ditado durante download e adiamento:** 10 ditados durante o download; "Reiniciar e atualizar" em mãos
   livres (11).
5. **V-UP-5 — sem rede e interruptor:** desligar a rede e abrir (14); desligar o interruptor e confirmar no log que não
   há procura (5); pular a versão e "Procurar agora" (4, 6).
6. **V-UP-6 — SmartScreen e antivírus:** anotar se algum aviso aparece quando o instalador silencioso roda (RISK-061).
7. **V-UP-7 — integridade:** num Release de ensaio (ex.: fork de teste, com o `owner`/`repo` trocados só num build de
   ensaio) com o `SHA256SUMS.txt` adulterado, o download falha e o arquivo some (9); os casos do 16 já ficam no TEST-040.
8. **V-UP-8 — repouso:** app aberto 1 dia: `update_check` só na abertura e a cada 30 min; memória dentro do NFR-03.
9. **V-UP-9 — log:** `Select-String` no `main.log` (17).
10. **V-UP-10 — macOS (com o amigo do Victor):** a 0.2.0 instalada à mão; publicada a 0.2.1, o aviso aparece e o botão
    abre a página do Release (13).

---

## 15. Rollout

1. **Ordem:** ADR-15 aceita → contrato em `docs/API.md` e `shared/ipc.ts`, campos em `docs/DATABASE.md` →
   `release-check` + TEST-040 → `UpdateController` + TEST-038 → `UpdatePort` e ligação no `index.ts` → `config.ts` →
   bandeja → janela + TEST-039 → docs.
2. **Configuração nova:** `updates.autoCheck` (`true`) e `updates.skippedVersion` (`null`) em `DEFAULT_CONFIG`, com
   validação em `normalizeConfig` e linha em `docs/DATABASE.md`. **Nada** muda no `electron-builder.yml`, no
   `package.json` (dependências) nem no workflow (D1).
3. **Dados:** campos aditivos; `config.json` continua em `version: 1`.
4. **Distribuição (D9):** a 0.1.2 instalada **não** tem o verificador. A primeira versão com ele (proposta: **0.2.0**)
   é instalada à mão, como hoje, por todos — o Victor avisa os convidados uma última vez. Daí em diante, cada Release
   chega pelo aviso no app (Windows: instala pelo app; macOS: abre a página).
5. **Rollback:** reverter o commit tira o recurso. Para quem já tem uma versão com o verificador: como o app **nunca**
   oferece versão menor (FR-PKG-32), voltar é publicar uma versão **maior** com a correção (ex.: 0.2.2) — nunca apagar o
   Release ruim antes de publicar o próximo (RISK-064). Instalar à mão um instalador antigo por cima continua
   funcionando. Em emergência, cada pessoa pode desligar a procura (D7).

---

## 16. Impacto na documentação

Nesta proposta (feito): esta spec; a ADR-15 em `docs/DECISIONS.md` (proposta); os IDs novos no SDD (FR-PKG-19…39,
NFR-13, BR-021 em §6.2, TEST-038…040, RISK-060…069, PEND-016, ADR-15 em §27, versão 1.10 em §0.3).

Na implementação (mesmo PR do código):

- [x] `docs/CHANGELOG.md` — o quê **e o porquê**
- [x] SDD — status dos FR, §2.3 e §29 (atualização adiantada em parte), §9.1 (`updates`), §10.1 (`update:action`), §17
      (distribuição), §18 (privacidade: segunda saída de rede, desligável), §19 (GitHub como integração), §23 (eventos
      `update_*`), Apêndice C (AC)
- [x] `docs/DECISIONS.md` — ADR-15 aceita
- [x] `docs/API.md` — `update:action`, `AppStatus.update`, chamadas HTTP ao GitHub, `UpdateErrorCode`
- [x] `docs/DATABASE.md` — `updates.autoCheck`, `updates.skippedVersion`; a pasta de atualização
- [x] `docs/INTEGRATION.md` — segunda integração externa: o Release do GitHub (hoje `:173` diz "sem atualização
      automática")
- [x] `docs/Security-Guide.md` §4 e `:402` — o GitHub como segundo destino de rede; RISK-065
- [x] `docs/DESIGN.md` — card do Início, item da bandeja, linhas de Geral
- [x] `docs/ARCHITECTURE.md` — `release-check.ts`, `update-controller.ts`, `update-port.ts`
- [x] `docs/ENVIRONMENT.md` — `%LOCALAPPDATA%\Touch Speaker\updates\`; atualizar não funciona em `npm run dev`
- [x] `docs/PRD.md` — roadmap: atualização pelo app entrou na M2; instalador assinado continua na Fase 4
- [x] `docs/spec/features/distribuicao-windows-macos.md` — §2 (não-objetivo "Atualização automática" revisto; a frase
      do "manifesto assinado" corrigida — §1.4)
- [x] `README.md` — "Como atualizar" (Windows pelo app; Mac pela página; como desligar) e "Como publicar uma versão"
      (nunca subir arquivo à mão; nunca apagar Release; o `SHA256SUMS.txt` é o que o app confere)
- [x] `docs/templates/README.md` — índice de specs
- [x] `CLAUDE.md` — Estado atual; decisão fixa da ADR-15 quando aceita

---

## 17. Decisões em aberto

Cada uma com a recomendação marcada; o Victor aceita ou muda.

| # | Questão | Default proposto (recomendação) | Decide |
| --- | --- | --- | --- |
| D1 | Como procurar e instalar | **Verificador próprio, sem dependência:** `GET` na API do último Release do próprio repositório, baixa o `SHA256SUMS.txt` e o `.exe` de nome fixo, confere o SHA-256 **antes** de executar (e apaga se não bater), roda o NSIS silencioso. Registrado na **ADR-15** (serviço novo: GitHub). Alternativa avaliada: `electron-updater` 6.8.12 — comparação no §12 | Victor |
| D2 | macOS | **Só avisar e abrir a página do Release**; nunca baixar nem instalar (assinatura ad-hoc; o Squirrel.Mac exige app assinado). Com Developer ID um dia, liga-se a instalação também no Mac | Victor |
| D3 | Onde roda | **Só no app empacotado** (`app.isPackaged`); em `npm run dev`, nada | Victor |
| D4 | Quando procurar e quanto é automático | (Cadência revista pelo **D20**: era 6 h.) **Procurar 10 s depois de abrir e a cada 30 min; sem download automático.** Avisa; "Baixar e instalar" com progresso; "Reiniciar e atualizar" (silencioso, reabre). Se baixou e não reiniciou, **instala ao sair** (sem reabrir) | Victor |
| D5 | Ditado em curso | **Nunca reiniciar nem instalar com a sessão ocupada**: espera a sessão livre (depois da tecla guardada) e mostra "Atualiza assim que o ditado terminar" | Victor |
| D6 | Onde aparece | **Card no topo do Início, item no menu da bandeja e linhas em Configurações › Geral** (versão atual, "Procurar agora", interruptor); nunca na pílula, em diálogo ou notificação — **revisto pelo D19**: notificação do sistema uma vez por versão e selo até ver | Victor |
| D7 | Interruptor | **Com interruptor "Procurar atualizações automaticamente", ligado por padrão** (`updates.autoCheck`), valendo na hora: é a segunda saída de rede do app (hoje só a Groq) e mexe na declaração de privacidade do SDD e do `INTEGRATION.md`. "Procurar agora" funciona mesmo desligado | Victor |
| D8 | Publicação | (**Revisto pelo D17/D18**: o workflow passa a publicar a cada push na `main` que muda `frontend/`.) **Nada muda no build nem no workflow**: o verificador usa os nomes fixos (FR-PKG-16) e o `SHA256SUMS.txt` que o Release já publica. O README ganha as regras "nunca subir arquivo à mão" e "nunca apagar Release" | Victor |
| D9 | Versão de entrada | **A 0.1.2 não tem o verificador: a primeira versão com ele (proposta: 0.2.0) é instalada à mão** por todos; daí em diante, pelo app | Victor |
| D10 | Contrato IPC | **Reusar o push `app:status` com o campo `update`** e criar **um** canal, `update:action` (`invoke`), que também grava o interruptor e a versão pulada pela fila única — o `settings:save` não muda | Victor |
| D11 | IDs | **`FR-PKG-19…39`**, continuando a área de distribuição, em vez de abrir uma área nova | Victor |
| D12 | Fase (C8) | **Adiantar para a M2 só a atualização a pedido, sem assinatura**; "instalador assinado" e o resto da Fase 4 ficam onde estão | Victor |
| D13 | Falha da procura automática (C4) | **Silenciosa, só log** (rede, Release inválido, limite do GitHub); nova tentativa em 30 min. Falha do que a pessoa pediu aparece sempre | Victor |
| D14 | Tamanho do download | **Sempre o instalador inteiro (~107 MB)**, sem diferencial — consequência do D1. Se virar problema, volta a comparação com o `electron-updater` | Victor |
| D15 | Pular versão | **Incluir "Pular esta versão"** (Início e Geral): a versão pulada não avisa mais nas procuras automáticas; uma versão mais nova volta a avisar; "Procurar agora" ignora o pulo e o interruptor | Victor |
| D16 | Validação do Release | **Estrita, falhando fechada:** URL de download só `https://github.com/Victorkaue333/touch-speaker/releases/download/<tag>/<nome>`; hash com exatamente 64 hexadecimais; versão só `vN.N.N` com dígitos; comparação número a número; tamanho ≤ 300 MB | Victor |

Aceitas pelo Victor em 14/dez/2026, todas com a recomendação marcada.

A pergunta que estava aqui como marcador — *a conta do GitHub do Victor tem verificação em duas etapas, e alguém mais
tem permissão de escrita no repositório?* — **não bloqueou** a aprovação: passou ao RISK-065 (§13 e SDD §26). A
primeira metade foi respondida: o Victor ativou a verificação em duas etapas na conta do GitHub em 14/dez/2026. A
segunda — quem mais tem permissão de escrita no repositório — segue aberta, aguardando o Victor. Sem assinatura, a
conta é a única coisa que garante que a atualização é dele.

---

## 18. Anexo — tarefas

**M2 — Atualização pelo próprio app**

*Objetivo:* o app instalado avisa da versão nova do Release e, no Windows, atualiza com dois cliques, só executando
instalador conferido.

*Requisitos:* FR-PKG-19 · 20 · 21 · 22 · 23 · 24 · 25 · 26 · 27 · 28 · 29 · 30 · 31 · 32 · 33 · 34 · 35 · 36 · 37 · 38 · 39 · NFR-13

*Resultados:* `release-check.ts` e `update-controller.ts` testados; aviso no Início, na bandeja e em Geral; interruptor
e "Pular esta versão"; roteiro V-UP feito com 0.2.0 → 0.2.1.

Subtarefas:

1. [x] T1 — `release-check` puro + TEST-040 (FR-PKG-32, 35).
2. [x] T2 — `UpdateController` puro + TEST-038 (FR-PKG-19…31, 33, 36…39).
3. [x] T3 — `UpdatePort` (`fetch`, arquivo `.part` com SHA-256 em streaming, `spawn` destacado, `openExternal`), ligação no
   `index.ts` (sessão livre no `pill.setState`, `quit`, `before-quit`), item da bandeja, `strings.ts`, campos do
   `config.ts` (FR-PKG-21, 23, 25…30, 37…39).
4. [x] T4 — Contrato (`update:action`, `AppStatus.update`) + preload + janela (card do Início, linhas de Geral) + TEST-039
   (FR-PKG-22, 23, 25, 26, 34, 36…38).
5. [x] T5 — Documentação afetada (§16).
6. [ ] T6 — Testes + self-review feitos em 14/dez/2026 (45 testes: TEST-038…040); **falta o roteiro V-UP-1…10** (PEND-016), que exige publicar a 0.2.0 e a 0.2.1.
7. [x] T7 — Workflow: Release a cada push na `main` que muda `frontend/**`, número pelo `scripts/next-version.mjs` + TEST-059 (FR-PKG-40, 41).
8. [x] T8 — Notificação do sistema, selo "Nova versão", `seen`, `update:reveal`, campos `notifiedVersion`/`seenVersion`, procura a cada 30 min + TEST-060 (FR-PKG-20, 42…46).
9. [ ] T9 — Roteiro V-UP-11…16 (§19.7), com o app instalado e dois Releases automáticos (PEND-016).

---

## 19. Revisão de 14/dez/2026 — versão a cada push, aviso do sistema e selo (D17–D20)

> Pedido do Victor (14/dez/2026): "Toda implementação que eu subir, ele já roda nas releases, a nova versão, e no meu
> app local já aparece a opção para atualizar, sem precisar mexer nisso. Coloca uma boa notificação, 'a nova
> atualização chegou'; quando a pessoa entra já visualiza, se não fica lá o badge." As quatro decisões abaixo são
> respostas dele, no mesmo dia; o que elas não cobriam foi resolvido pelo mais conservador e está marcado como
> **escolha conservadora**. Revê o D4 (cadência), o D6 (sem notificação) e o D8 (workflow intocado); o resto da spec vale.

### 19.1 Decisões

| # | Questão | Decisão (Victor, 14/dez/2026) |
| --- | --- | --- |
| D17 | Gatilho | Todo push na `main` que muda algo em `frontend/**` gera versão nova sozinho. Push só de docs, README ou specs não gera. Pushes seguidos: o build anterior é cancelado (`concurrency` com `cancel-in-progress` só na `main`) e só o último vira versão. A tag `v*` manual continua funcionando como antes |
| D18 | Número | Sobe sempre o último número (patch): a maior tag `vN.N.N` com o último número + 1, **ou** a versão do `frontend/package.json` quando ela é maior que essa tag (o número do meio, subido à mão pelo Victor). O workflow **não** comita o número de volta na `main`: grava a versão no `package.json` só dentro do build (`npm version <v> --no-git-tag-version --allow-same-version`), cria a tag `v<v>` no commit pelo próprio Release (`gh release create --target`) e publica no mesmo run. Nomes fixos dos instaladores, `SHA256SUMS.txt` e "Latest" iguais aos que o `release-check.ts` espera. Testes falhando → nada publicado |
| D19 | Aviso no app instalado | Notificação do sistema (`Notification` do Electron) **uma vez por versão**, nunca durante um ditado (espera a sessão livre): título "Nova versão do Touch Speaker", corpo "A versão X chegou. Clique para ver e atualizar." (no Mac, "…Clique para ver e baixar."). Clicar abre a janela principal no Início, onde está o card. Selo "Nova versão" na barra lateral (ponto no acento no item Configurações e o selo no rodapé, sob a versão) e "Novo — …" no item da bandeja, com uma linha na dica do ícone, **até a pessoa ver** a atualização; depois de visto, o selo some mesmo sem atualizar (o card do Início e a linha de Geral continuam). `updates.notifiedVersion` e `updates.seenVersion` no `config.json` (ausentes = nada). Mac: o mesmo aviso e selo (lá só avisa). Só no app empacotado |
| D21 | Mac sem build (decisão do Victor depois da `v0.2.2`, cujo build do macOS ficou sem máquina — "not acquired by Runner… capacity constraints") | Quando o build do macOS não sai (falha ou fica sem máquina), **publica só o Windows**: o Release espera o Windows (obrigatório) e o macOS por até 20 min depois dele; sai com `.exe` + `SHA256SUMS.txt` (só do que existe), com `.dmg`/`.zip` só se o Mac passou, e a nota diz que a versão do Mac fica para uma próxima. Continua "Latest". **Escolha conservadora:** o app do Mac não oferece Release sem `.dmg` (`release-check.ts` → `no_mac_build`, tratado como "sem atualização", sem notificação); o do Windows segue achando o `.exe` e a linha dele no `SHA256SUMS.txt`. Mudança no próprio workflow também dispara o Release (`paths`) |
| D20 | Frequência | Procurar a cada **30 min** (era 6 h); continua 10 s depois de abrir e o "Procurar agora". 48 pedidos por dia por app, abaixo do limite de 60/h da API do GitHub sem token |

**Escolhas conservadoras** (pontos que as decisões não cobriam):

- Só a procura **automática** notifica; o "Procurar agora" responde na própria janela, sem notificação.
- Versão pulada nunca notifica; uma notificação pendente (esperando a sessão livre) cai se a versão deixa de ser
  oferecida (pulada, ou substituída por outra).
- "Ver" = a janela visível **e em foco** mostrando o Início com o card de atualização ou Configurações › Geral; também
  conta agir sobre a versão (baixar, abrir a página, instalar — inclusive pela bandeja). Abrir só o menu da bandeja não
  conta.
- O `notifiedVersion` é marcado em memória antes de gravar: uma gravação que falha não repete a notificação no mesmo
  uso do app (no próximo, sim — uma vez).
- O ícone da bandeja **não** muda (ícones em revisão por outra frente no mesmo dia): o indicador da bandeja é o texto do
  item e a dica do ícone.
- O corpo da notificação não promete "o que mudou": o app não mostra notas de versão (o texto do Release é dado de fora
  e não é lido). Fica a sugestão do Victor só com "ver e atualizar".
- Clicar na notificação com o guia de primeiros passos aberto só traz a janela à frente; não tira a pessoa do guia.
- Push na `main` com o commit já marcado por uma tag `vN.N.N` (empurrada à mão) não publica pelo push — a tag publica.
- Rodada manual (`workflow_dispatch`) continua só ensaio, sem Release.

### 19.2 Requisitos

| # | Requisito | Origem | Prioridade |
| --- | --- | --- | --- |
| FR-PKG-40 | (D21: também `.github/workflows/release.yml`; sem build do Mac, o Release sai só com o Windows e a nota avisa; o app do Mac ignora Release sem `.dmg`.) QUANDO um push na `main` muda algum arquivo em `frontend/**` O SISTEMA (workflow `release.yml`) DEVE rodar typecheck e testes no Windows e no macOS, gerar os instaladores e publicar um Release com a versão do FR-PKG-41, marcado como "Latest", com os mesmos nomes fixos (FR-PKG-16) e o `SHA256SUMS.txt`; push sem mudança em `frontend/**` NÃO DEVE rodar; um push mais novo DEVE cancelar a rodada em curso do anterior; SE typecheck, testes ou o pacote falham ENTÃO nada é publicado | D17 | P1 |
| FR-PKG-41 | O SISTEMA (workflow) DEVE calcular a versão de cada Release automático como a maior tag `vN.N.N` (só dígitos, comparação número a número) com o último número + 1, ou a versão do `package.json` quando ela é maior que essa tag; DEVE gravá-la no `package.json` só dentro do build, nunca num commit; DEVE criar a tag `v<versão>` no commit do push pelo próprio Release, num único `gh release create` com todos os arquivos; e NÃO DEVE publicar pelo push quando o commit já tem uma tag `vN.N.N` | D18 | P1 |
| FR-PKG-42 | QUANDO uma procura **automática** acha versão disponível (FR-PKG-23) diferente de `updates.notifiedVersion` O SISTEMA DEVE mostrar uma notificação do sistema — "Nova versão do Touch Speaker" / "A versão X chegou. Clique para ver e atualizar." (macOS: "…ver e baixar.") —, uma única vez por versão, e gravar `updates.notifiedVersion`; "Procurar agora", versão pulada e app sem empacotar NÃO DEVEM notificar | D19 | P1 |
| FR-PKG-43 | ENQUANTO a sessão de ditado não está livre O SISTEMA DEVE adiar a notificação do FR-PKG-42 e mostrá-la na primeira vez que a sessão voltar a ficar livre, se a versão ainda estiver disponível | D19; D5 | P1 |
| FR-PKG-44 | QUANDO a pessoa clica na notificação O SISTEMA DEVE mostrar a janela principal no Início (criada no Início, ou, já aberta, levada ao Início pelo push `update:reveal`), sem sair do guia de primeiros passos se ele estiver aberto | D19 | P1 |
| FR-PKG-45 | ENQUANTO há versão oferecida diferente de `updates.seenVersion` O SISTEMA DEVE mostrar o selo: ponto no acento no item Configurações da barra lateral, "Nova versão" sob a versão no rodapé, "Novo — " antes do item da bandeja e "· nova versão disponível" na dica do ícone; QUANDO a janela visível e em foco mostra o Início com o card de atualização ou Configurações › Geral, ou a pessoa baixa, abre a página ou instala, O SISTEMA DEVE gravar `updates.seenVersion` e tirar o selo, mantendo o card e a linha de Geral | D19 | P1 |
| FR-PKG-46 | QUANDO notifica ou marca como vista O SISTEMA DEVE registrar só `update_notified` (`version`, `shown`) e `update_seen` (`version`) | C1; FR-PKG-33 | P2 |

O **FR-PKG-20** passa a 30 min (D20) e o **FR-PKG-23** deixa de proibir a notificação do sistema (a do FR-PKG-42 é a
única). **NFR-13** revisto: com a procura ligada, ≤ 1 procura na abertura + 1 a cada 30 min (≤ 48 por dia) + as
pedidas; desligada ou sem empacotar, zero.

### 19.3 Telas e estados

| Lugar | Com versão oferecida **não vista** | Depois de vista |
| --- | --- | --- |
| Notificação do sistema | uma vez por versão, só por procura automática e com a sessão livre; clicar → Início | — |
| Barra lateral | ponto de 8 px no acento em "Configurações" (também no trilho de ícones) e o selo "Nova versão" (o `.badge` de tom `ok`) sob a versão | nada |
| Início | o card de sempre (§7) | o card de sempre |
| Configurações › Geral | a linha de sempre (§7) | a linha de sempre |
| Bandeja | item "Novo — Baixar e instalar a versão X" (Mac: "Novo — Abrir página de download (versão X)"); dica "Touch Speaker — pronto · nova versão disponível" | item e dica de sempre |

O ícone da bandeja e a pílula não mudam.

```mermaid
stateDiagram-v2
    [*] --> sem_aviso
    sem_aviso --> aguardando: procura automática acha X (X ≠ notifiedVersion)
    aguardando --> notificado: sessão livre → Notification (grava notifiedVersion)
    aguardando --> sem_aviso: X pulada ou substituída
    sem_aviso --> nao_vista: procura acha X (X ≠ seenVersion)
    notificado --> nao_vista
    nao_vista --> vista: janela em foco mostra Início com o card ou Geral, ou baixar/abrir página/instalar (grava seenVersion)
    vista --> nao_vista: versão maior Y
```

### 19.4 Contrato e dados

- `config.json`: `updates.notifiedVersion` e `updates.seenVersion` — `"N.N.N"` ou `null`, ausentes = `null`; inválido
  cai em `null` com `config_invalid_field` `updates`. Aditivos; `version` continua 1.
- `update:action` ganha a ação `seen` (`{ action: 'seen' }`, chaves exatas): marca a versão oferecida como vista; sem
  versão ou já vista, não grava nada.
- `AppStatus.update` ganha `unseen: boolean`.
- Canal novo `update:reveal` (main → janela, sem payload): leva a janela aberta ao Início depois do clique na
  notificação.
- `MainWindowTrigger` ganha `update_notification` (`main_window_opened.trigger`).
- Eventos de log: `update_notified` (`version`, `shown`), `update_seen` (`version`).
- Workflow: job `version` (saídas `version` e `publish`), `scripts/next-version.mjs` (tags do `git ls-remote` na
  entrada, versão do `package.json` no argumento).

```mermaid
flowchart TD
    P[push na main] --> F{mudou frontend/**?}
    F -- não --> X[nada roda]
    F -- sim --> V[job version: maior tag vN.N.N + 1, ou package.json se maior]
    V --> T{commit já tem tag vN.N.N?}
    T -- sim --> D[só build, sem Release]
    T -- não --> B[build Windows e macOS: npm version, typecheck, testes, pacote]
    B -- falha --> N[nada publicado]
    B -- ok --> R[gh release create vX --target commit --latest + SHA256SUMS.txt]
    R --> A[apps instalados acham vX em até 30 min → notificação + selo]
    P2[push mais novo] -. cancela .-> B
```

### 19.5 Testes

| Arquivo | O que cobre |
| --- | --- |
| `frontend/scripts/next-version.test.mjs` (**TEST-059**) | próxima versão: patch + 1, comparação número a número, `package.json` maior vence, igual ou menor não, só tags `vN.N.N` estritas, sem tag nenhuma, versão ilegível recusada, a linha de comando do workflow (FR-PKG-41) |
| `frontend/src/test/update-controller.test.ts` (**TEST-060**, bloco "system notification and seen") e `update-ipc.test.ts` | notifica uma vez por versão (e não repete com a gravação falhando), "Procurar agora" não notifica, adia com a sessão ocupada, pendente cai com a versão pulada, pulada e sem empacotar não notificam, `unseen` até `seen`, `seen` grava uma vez, versão vista antes começa vista e a maior volta a não vista, baixar conta como ver, "Novo — " na bandeja, ação `seen` e canal `update:reveal` no contrato, campos novos do `config.json`, 30 min (FR-PKG-20, 42…46) |

### 19.6 Riscos

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| **RISK-093** — versão publicada sem roteiro manual: todo push em `frontend/` vira atualização oferecida a todos | um erro que passa no typecheck e nos testes chega a todos os apps instalados em até 30 min | testes no Windows e no macOS antes de publicar; nada é baixado sem a pessoa pedir; correção = outro push (versão maior); o app nunca oferece versão menor. **Aberto** — aceito pelo Victor no D17 |
| **RISK-094** — ruído de notificação com pushes seguidos | uma notificação por versão; vários pushes no dia → várias | só a última de uma rajada vira versão (cancelamento); uma por versão; só procura automática; nunca no ditado; "Pular esta versão" e o interruptor desligam. Aceito |
| **RISK-095** — tag manual e push automático para a mesma versão | dois runs tentando o mesmo Release; o segundo falha | regra do README: não criar tag à mão depois de push que muda `frontend/`; o número do meio sobe só editando o `package.json`; o push não publica se o commit já tem tag |
| **RISK-096** — a notificação do Windows depende do AppUserModelID do atalho do Menu Iniciar (o app usa `com.victoralves.touchspeaker`, o mesmo do `electron-builder.yml`) | sem atalho ou com o Windows em "Não incomodar", a notificação não aparece | o selo e o card continuam; `update_notified.shown` no log; conferir no V-UP-12. Aberto |

O **RISK-065** muda de tamanho: agora todo push na `main` que muda `frontend/` publica uma atualização que todo app
aceita, sem passo manual — a conta do GitHub (verificação em duas etapas ativa) segue sendo a garantia. O **RISK-066**
passa a 48 pedidos por dia por app.

### 19.7 Critérios de aceite e roteiro

| # | Critério | Verifica |
| --- | --- | --- |
| 19 | DADO um push na `main` só com docs ENTÃO o workflow não roda; DADO um push que muda `frontend/` ENTÃO sai o Release `v<última + 1>` com `.exe`, `.dmg`, `.zip` e `SHA256SUMS.txt`, marcado "Latest" | FR-PKG-40, 41 |
| 20 | DADO dois pushes seguidos ENTÃO a rodada do primeiro é cancelada e só a do segundo publica | FR-PKG-40 |
| 21 | DADO o app instalado e um Release novo QUANDO passam até 30 min ENTÃO aparece uma notificação; nas procuras seguintes, nenhuma outra para a mesma versão | FR-PKG-20, 42 |
| 22 | DADO um ditado em mãos livres quando a versão é achada ENTÃO a notificação só aparece depois de o ditado ser colado | FR-PKG-43 |
| 23 | DADO a notificação QUANDO a pessoa clica ENTÃO a janela abre no Início com o card; o selo some | FR-PKG-44, 45 |
| 24 | DADO o selo QUANDO a pessoa não abre a janela ENTÃO ele fica (barra lateral, bandeja) até ela abrir o Início ou Geral | FR-PKG-45 |

Roteiro (app **instalado**; PEND-016):

11. **V-UP-11 — publicação automática:** push só de docs (nada roda); push em `frontend/` (Release novo, "Latest", nomes
    e `SHA256SUMS.txt` iguais); dois pushes seguidos (19, 20).
12. **V-UP-12 — notificação no Windows:** com a 0.2.x instalada (que já tem a notificação) e o Bloco de Notas em foco,
    publicar a próxima: a notificação aparece em até 30 min sem tirar o foco; anotar se aparece com "Não incomodar"
    (21; RISK-096).
13. **V-UP-13 — durante o ditado:** ditado em mãos livres no momento da procura (22).
14. **V-UP-14 — clique e selo:** clicar na notificação (23); numa segunda versão, não clicar e conferir o selo na barra
    lateral e na bandeja até abrir o Início (24).
15. **V-UP-15 — macOS:** o mesmo aviso e selo; o botão abre a página.
16. **V-UP-16 — log:** `update_notified` e `update_seen` só com versão (FR-PKG-46).

A primeira versão que mostra a notificação é a **seguinte** à que a traz: quem está na 0.2.2 vê a versão nova pelo
card e pela bandeja (como antes), atualiza, e daí em diante recebe a notificação.
