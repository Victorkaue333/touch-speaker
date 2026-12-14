# DESIGN.md — Touch Speaker

Guia de interface para quem escreve tela (gente e agente de IA). Diz **o que existe**, **o que não fazer** e
**o que ainda não está decidido**. A interface segue o design system **Sálvia** (spec
[`design-system`](spec/features/design-system.md), 18/out/2026): uma paleta de seis cores de baixa saturação,
tokens semânticos em CSS com tema claro e escuro — o do sistema por padrão, ou o escolhido no botão da janela
principal (D4 revista em 18/out/2026, §12) —, a fonte Inter embutida e uma
regra de contraste travada por teste. Não há biblioteca de componentes: hoje a interface tem duas janelas — a
**pílula** flutuante (`pill.html`, `tokens.css`, `pill.css` e `pill.ts`, sem framework) e a **janela
principal** (`main-window/index.html`, `main-window.css` e `main-window.ts`, sobre o mesmo `tokens.css`) — e o
**ícone da bandeja** com o seu menu, desenhados e montados em código. Este arquivo descreve o que esse
conjunto faz, extraído do código.

> Última atualização: 14/dez/2026 · Mantenedor: Victor Alves
> Ordem de precedência: [`DECISIONS.md`](DECISIONS.md) → [SDD](spec/spec-driven-development.md) →
> [`CLAUDE.md`](../CLAUDE.md) → este arquivo. Em qualquer divergência com o código, **o código é a fonte de
> fato** sobre o que existe (`frontend/src/renderer/`, `frontend/src/main/`). O
> [estudo de referência](referencia/estudo-typeless.md) não é normativo e é fonte proibida de cor, ícone, som
> e texto ([ADR-07](DECISIONS.md#adr-07--sala-limpa-em-relação-ao-typeless)).

**Estado atual — a interface é a pílula, a janela principal e o ícone da bandeja, sobre a Sálvia.** As âncoras
foram conferidas em 18/out/2026 sobre o código das specs `design-system` e
[`janela-principal`](spec/features/janela-principal.md), ainda não commitado (base `0c0aa5b`), com a Fase 1
implementada (T1–T8) e funcionando de ponta a ponta no PC do Victor (V2). O roteiro manual que confere a
pílula, a bandeja e a janela (V7, V12 e os demais da Fase 1 — PEND-001 —, o V-DS-1…6 da spec `design-system` —
PEND-006 — e o VJ1–VJ24 da spec `janela-principal` — PEND-007) está pendente. O histórico (spec
[`historico`](spec/features/historico.md)) entrou no código em 18/out/2026, ainda não commitado: a seção
Histórico tem o conteúdo real, Configurações tem "Guardar histórico" e o Início tem os cards do histórico
(roteiro VH1–VH13 pendente — PEND-009). No mesmo dia entraram, a pedido do Victor, o botão de tema claro/escuro
com revelação circular e as listas suspensas, caixas de seleção e campos numéricos no estilo da janela (roteiro
VJ25–VJ27 pendente — PEND-010). Em 10/dez/2026, com aprovação do Victor, entraram a revisão de UX da janela
principal (§6.5), a da pílula e da bandeja (§5, §6.1, §6.3, §7.2) e a paleta neutra das decisões D13 e D14 da
spec `design-system` (§3.2, §12), ainda não commitadas; a conferência na tela é a PEND-012.

**Âncoras.** Todo caminho é relativo a `frontend/`. A pílula mora em `src/renderer/` (`pill.html`,
`tokens.css`, `pill.css`, `pill.ts`, `global.d.ts`, `fonts/`) e a janela dela em `src/main/pill-window.ts`; a
janela principal, em `src/renderer/main-window/` (`index.html`, `main-window.css`, `main-window.ts`,
`global.d.ts`) e `src/main/main-window.ts`; o ícone e o menu da bandeja, em `src/main/icon-bitmap.ts`,
`src/main/icon.ts` e `src/main/tray.ts`; as cores que o main precisa, em `src/shared/palette.ts`; todos os
textos, em `src/main/strings.ts`; os estados, em `src/shared/ipc.ts`. Não há §15: a seção de painel
administrativo do modelo destes guias não se aplica a um app de bandeja.

---

## 1. Princípios

1. **Invisível até ser útil.** Nada na tela enquanto a pessoa não está ditando, a não ser a janela principal
   quando ela a abre — e, sozinha, uma única vez: na primeira execução, no guia de primeiros passos (desde
   14/dez/2026; a retomada do guia depois do "Reabrir o Touch Speaker" do Mac é pedido da pessoa).
2. **Nunca roubar o foco.** O texto vai para o app em que a pessoa está; a pílula e tudo o que aparece
   durante o ditado não recebem foco, clique nem teclado. A janela principal é uma janela comum, que recebe
   foco só porque a pessoa a pediu; nenhum erro, aviso ou sessão de ditado a abre (FR-UI-06).
3. **Estado sempre legível de relance.** Ouvindo, transcrevendo, erro: cor + forma + 1–4 palavras.
4. **Feedback imediato.** A pílula aparece em ≤ 150 ms depois da tecla; o som confirma sem precisar olhar.
5. **Identidade própria.** Inspiração de comportamento em produtos do mercado, mas cores, ícones,
   sons e textos são do Touch Speaker ([ADR-07](DECISIONS.md#adr-07--sala-limpa-em-relação-ao-typeless)).

## 2. Fontes da verdade

| O quê | Onde |
| --- | --- |
| Tokens (cor, fonte, tamanho, peso, espaço, raio, sombra, duração, foco) | `src/renderer/tokens.css` — primitivos da paleta, base não-cor e tokens semânticos do tema claro (`:root`) e do escuro (`@media (prefers-color-scheme: dark)`) |
| Cores que o processo main desenha (ícone da bandeja e fundo da janela principal antes de a página pintar) | `src/shared/palette.ts` — repete os hex de `tokens.css`; o `tokens.test.ts` falha se os dois divergirem |
| Regra de contraste | `src/shared/contrast.ts` (razão do WCAG 2.x) e os pares de `src/test/tokens.test.ts` (§13) |
| Fonte | `src/renderer/fonts/InterVariable.woff2`, com `OFL.txt` ao lado ([ADR-12](DECISIONS.md#adr-12--fonte-inter-embutida-no-app)) |
| Textos da interface | `src/main/strings.ts` — um lugar só, pronto para i18n; nenhum renderer tem strings próprias. Os da janela principal saem de `mainWindowStrings()` (`strings.ts:57-123`) e chegam por `app:get-strings` |
| Estados da pílula | `src/shared/ipc.ts` (`PillStateName`, `PillState`), espelhados em `src/renderer/global.d.ts` |
| Estados da janela principal | `src/shared/ipc.ts` (`AppStatus`, `SettingsView` e os resultados de salvar), espelhados em `src/renderer/main-window/global.d.ts` |
| Marcação e comportamento da pílula | `src/renderer/pill.html`, `src/renderer/pill.ts` |
| Marcação, estilo e comportamento da janela principal | `src/renderer/main-window/index.html`, `main-window.css`, `main-window.ts` |
| Janela da pílula (tamanho, posição, foco) | `src/main/pill-window.ts` |
| Janela principal (tamanho, posição, fundo, ícone, quando abre) | `src/main/main-window.ts`; abertura em `src/main/index.ts` e `src/main/tray.ts` |
| Ícone e menu da bandeja | `src/main/mascot.ts` (grades do mascote), `src/main/icon-bitmap.ts`, `src/main/icon.ts`, `src/main/tray.ts` |
| Sons | `src/renderer/pill.ts` (gerados com Web Audio) |
| Quando cada estado aparece | `src/main/session.ts` (`SessionController`, dono único do estado do ditado); o estado do Início é montado no main (`AppStatus`, `src/main/index.ts:207-220`) |
| Preferências que mudam a interface | `config.json`: `pill.position`, `sounds` ([`DATABASE.md`](DATABASE.md#configjson)), editáveis também em Configurações; e `theme` (`"system"`, o padrão, `"light"` ou `"dark"`), escolhido no botão de tema da janela principal (§12) |
| Ícones da janela principal | Lucide 1.52.0, inline em `src/renderer/main-window/index.html`, com a licença ISC em `src/renderer/main-window/LICENSE-lucide.txt` (§11) |
| Marca | O mascote **Teclinha** (§14): as imagens do Victor (`docs/assets/mascote/`, reduzidas em `src/renderer/mascot/*.png` e `build/icon.*`) e as grades de pixel art (`src/main/mascot.ts`: bandeja, `logo.svg`, estados `sem-som` e `erro`) |

Tocam a interface a ADR-07 (sala limpa), a ADR-12 (fonte Inter embutida) e os princípios C1 (privacidade por
padrão), C2 (nunca roubar o foco) e C3 (nunca digitar lixo) da Constituição
([SDD §1.5](spec/spec-driven-development.md#15-princípios-do-produto--constituição-c1c8)). Este documento
descreve; o código é a referência final.

## 3. Cor

Paleta **Sálvia**: seis cores de baixa saturação, neutras, de gosto pastel. Origem: post público no Instagram de
**@suraj.dsgn**, "Best Luxury Color Palettes for Premium Designs", de 22 de setembro (sem link disponível),
escolhido pelo Victor em 18/out/2026 — nada vem do estudo do Typeless. Há **dois temas**, claro e escuro, com o
mesmo conjunto de tokens semânticos; o do sistema por padrão, ou o escolhido no botão da janela principal (§12). Toda cor das janelas sai de
`src/renderer/tokens.css`; o CSS de cada janela só usa `var(--ts-…)` e não tem cor literal (FR-DS-01, conferido
pelo `tokens.test.ts`, para o `pill.css` e o `main-window.css`). O ícone da bandeja, desenhado pixel a pixel
pelo main, e o fundo da janela principal antes de a página pintar (`backgroundColor`) tiram as cores de
`src/shared/palette.ts`, que repete os mesmos hex.

### 3.1 Primitivos — a paleta (`tokens.css:24-31`)

| Primitivo | Token | Hex | Papel |
| --- | --- | --- | --- |
| Alabaster | `--ts-palette-alabaster` | `#F4F1EB` | texto sobre o destaque secundário no escuro (texto principal do escuro até 10/dez/2026; `#FFFFFF` até 14/dez/2026, hoje `#F5F5F5`) |
| Candle | `--ts-palette-candle` | `#EFE9D7` | "transcrevendo" no escuro (desde 18/out/2026, não pinta mais o tema claro) |
| Black Hole | `--ts-palette-black-hole` | `#222222` | texto sobre o acento no escuro e sobre o destaque secundário no claro (texto do claro até 14/dez/2026, hoje `#28292B`) (fundo escuro até 10/dez/2026) |
| Slate Green | `--ts-palette-slate-green` | `#2D5A4A` | destaque secundário no escuro (acento do claro até 18/out/2026) |
| Moss Green | `--ts-palette-moss-green` | `#7AA05A` | aviso no escuro; destaque secundário no claro (acento do escuro até 18/out/2026) |
| Apricot | `--ts-palette-apricot` | `#D78B30` | ponto de gravação da bandeja (a pílula grava em verde-azulado desde 18/out/2026) |
| Verde-azulado da marca | `--ts-palette-teal` | `#13A89E` | **cor da marca** (o do `docs/assets/logo.svg`, Victor, 18/out/2026): preenchimento do botão principal, foco e gravação no escuro (o acento de **texto** do escuro é o `#20B2A7`, um pouco mais claro, desde 14/dez/2026, D15); fone e corpo do mascote (§14); no claro, escurecido para contraste |

### 3.2 Tokens semânticos por tema (`tokens.css:70-91` claro, `:97-120` escuro; `:128-172` repetem os dois para o tema escolhido na janela; `:178-185` a pílula)

**P** = valor da paleta. **D** = derivado, aprovado pelo Victor em 18/out/2026 (spec `design-system`, D6–D8):
no escuro, mantém o matiz do primitivo de origem ou mistura Black Hole com Alabaster. **Tema claro branco
neutro** (Victor, 18/out/2026, depois de ver o tema claro creme): página e cards brancos, barra lateral cinza
neutro bem claro (branca desde 10/dez/2026, D13), cinzas neutros no texto secundário e nas bordas, sem o tom de Alabaster/Candle. **Cor da marca** (Victor, 18/out/2026, D12 da spec): o verde-azulado do logo
`#13A89E` é o acento, o foco e a gravação no escuro; no claro, o mesmo matiz escurecido — `#0D7A72` no acento, no
foco e no botão principal (texto branco), `#0F8A81` na gravação — porque `#13A89E` fica em 2,95:1 sobre branco. O
Slate Green e o Moss Green deixam de ser acento.

**Revisão de 10/dez/2026 (Victor; spec `design-system` D13 e D14).** **Claro branco puro**: a barra lateral também
é branca e se separa da página só pela borda direita. **Escuro cinza neutro**, com os valores amostrados de uma
captura de referência (**A**): página e barra lateral `#28292B`, card/linha/item selecionado `#424345`, divisória
`#494A4C`, texto `#FFFFFF`, texto secundário `#B2B5BB`. O verde-azulado `#13A89E` segue no preenchimento, no foco e
na gravação; como **texto** sobre o card ele fica em 3,36:1, então o acento de texto clareia para `#45CCC0`, e o
aviso e o erro clareiam pelo mesmo motivo. **Pílula grafite `#28292B` nos dois temas**: no claro, branca, ela sumia
sobre páginas brancas; dentro dela texto e cores de estado são os do escuro (bloco `.pill` do `tokens.css`).
Contraste de cada par na spec, §9.4 C.

**Revisão de 14/dez/2026 (Victor, redesign; spec `design-system` D15) — valores em vigor na tabela abaixo.**
**Escuro grafite profundo**: página `#18181B`, barra lateral `#222225`, card `#2C2D30`, borda `#37373D`, texto
`#F5F5F5`, secundário `#A1A1AA` (**B** = brief do Victor). **Claro branco suave**: página `#FAFAFA`, barra lateral e
cards `#FFFFFF` (brancos sobre a página levemente cinza, com a borda de sempre), texto grafite `#28292B`. O acento
continua teal: no claro `#08766F` (texto branco 5,48:1; o `#13A89E` daria 2,95:1); no escuro `#13A89E` no
preenchimento, no foco e na gravação, e `#20B2A7` como texto, porque o `#13A89E` fica em 4,09:1 sobre o hover. Âmbar
`#F5A623` e coral `#FF8A9A` entram como tokens só de decoração (mascote, atenção), nunca texto. Contraste no §9.4 D
da spec. A pílula não muda de cor: grafite `#28292B`, borda `#494A4C`, texto `#F5F5F5` e secundário `#A1A1AA`.

| Token | Papel | Tema claro | Tema escuro |
| --- | --- | --- | --- |
| `--ts-bg` | fundo da janela (página) | `#FAFAFA` (B: branco suave) | `#18181B` (B: grafite profundo) |
| `--ts-surface` | barra lateral, popup | `#FFFFFF` (B: branca sobre a página, com a borda direita) | `#222225` (B) |
| `--ts-card` | card, entrada do Histórico, popup das listas, item selecionado | `#FFFFFF` (B, com borda `--ts-border`) | `#2C2D30` (B) |
| `--ts-hover` | hover de botão, de opção e de item | `#F4F4F5` (D: cinza neutro) | `#35363A` (D: acima do card; secundário 4,71:1, acento 4,59:1) |
| `--ts-text` | texto principal | `#28292B` (B: grafite) | `#F5F5F5` (B) |
| `--ts-text-muted` | texto secundário, dica, cronômetro | `#65656D` (D: cinza neutro) | `#A1A1AA` (B) |
| `--ts-accent` | texto, ícone e link no tom da marca | `#08766F` (B: verde-azulado escurecido; 5,25:1 sobre a página) | `#20B2A7` (D: verde-azulado um pouco clareado; 5,24:1 sobre o card) |
| `--ts-accent-fill` | fundo da ação principal | `#08766F` (texto branco 5,48:1) | `#13A89E` (P; texto Black Hole 5,40:1) |
| `--ts-accent-hover` | hover do botão principal | `color-mix` 85% preenchimento + texto → `#0D6A65` (branco 6,43:1) | → `#35B4AB` (Black Hole 6,26:1) |
| `--ts-on-accent` | texto sobre `--ts-accent-fill` | `#FFFFFF` (D: branco) | Black Hole (P) |
| `--ts-secondary-fill` | fundo de destaque secundário | Moss Green (P) | Slate Green (P) |
| `--ts-on-secondary` | texto sobre `--ts-secondary-fill` | Black Hole (P) | Alabaster (P) |
| `--ts-border` | divisória e borda de card (sem limiar de contraste) | `#E4E4E7` (B) | `#37373D` (B) |
| `--ts-border-strong` | limite de campo e de controle | `#817F7C` (D) | `#939599` (D: 4,02:1 sobre o hover) |
| `--ts-focus` | anel de foco | `#08766F` (= acento) | `#13A89E` (P; 4,67:1 sobre o card) |
| `--ts-recording` | gravando na pílula: ponto e barras | `#0F8A81` (D: verde-azulado escurecido — só gráfico, nunca texto) | `#13A89E` (P) |
| `--ts-working` | transcrevendo (neutro de propósito, para não competir com a gravação) | `#65656D` (D: = muted) | Candle (P) |
| `--ts-notice` | aviso e cronômetro nos últimos 30 s | `#567140` (D: Moss escurecido) | `#A0C480` (D: Moss clareado) |
| `--ts-error` | erro | `#A84A3A` (D: terracota) | `#F2A494` (D: terracota clara) |
| `--ts-pill-surface` | fundo da pílula, **opaco** | `#28292B` (D14: grafite) | `#28292B` (D14: grafite) |
| `--ts-pill-border` | borda de 1 px da pílula (própria: a `--ts-border` do escuro daria 1,23:1 sobre o grafite) | `#494A4C` | `#494A4C` |
| `--ts-amber` / `--ts-coral` | detalhes do mascote e atenção — **só decoração**, nunca texto nem único sinal (FR-DS-20) | `#F5A623` / `#FF8A9A` | iguais |

Na pílula (bloco `.pill`), `--ts-text`, `--ts-text-muted`, `--ts-recording`, `--ts-working`, `--ts-notice` e
`--ts-error` valem os do tema escuro nos dois temas (o `tokens.test.ts` confere).

Regras de uso, que evitam derivado novo: Moss Green, Apricot e o verde-azulado `#13A89E` **nunca como texto
sobre fundo claro** (ficam abaixo de 3:1); no tema claro, o verde-azulado só aparece escurecido (`#08766F`,
`#0F8A81`) e o Apricot só nos raios escurecidos da bandeja (`#BB7624`). A exceção é o mascote na barra lateral,
decorativo (§6.5, §14). O limite de um botão vem do texto ou de `--ts-border-strong`, nunca só do preenchimento. Cor
nova entra só como token em `tokens.css`, com o par de contraste no `tokens.test.ts` (§17).

### 3.3 Cor de estado

| Estado | Cor | Forma | Onde |
| --- | --- | --- | --- |
| Ouvindo (`listening`) | `--ts-recording` | Ponto de 8 px + 7 barras do microfone | `pill.css:90-108`, `:156-159` |
| Últimos 30 s da gravação | `--ts-notice` no cronômetro | Igual ao "ouvindo" | `pill.css:71-73` |
| Transcrevendo (`transcribing`) | `--ts-working` | 3 pontos pulsando | `pill.css:110-139`, `:161-163` |
| Erro (`error`) | `--ts-error` no glifo e no texto | Triângulo de alerta | `pill.css:146-148`, `:165-172` |
| Aviso (`notice`) | `--ts-notice` no glifo | Prancheta (clipboard) em contorno | `pill.css:150-154`, `:165-168` |
| Bandeja gravando | cor de gravação da variante do tema da barra (§6.2) | Raios no canto do mascote | `src/main/icon-bitmap.ts` (`renderTrayBitmap`), `src/shared/palette.ts` (`TRAY_COLORS`) |
| Janela principal — aviso (falta a chave, chave ilegível) | `--ts-notice` na borda do card, no glifo e no texto do estado | Triângulo de alerta, 16 px | `main-window.css:151-154`, `:176-183` |
| Janela principal — erro (tecla de ditado indisponível) | `--ts-error` na borda do card, no glifo e no texto do estado | Triângulo de alerta, 16 px | `main-window.css:156-158`, `:185-192` |

"Gravando" (verde-azulado na pílula, Apricot no ponto da bandeja) e erro (terracota) têm cores diferentes: até
17/out/2026 o ponto da bandeja usava o vermelho do erro. Cor nunca é o único sinal: todo estado tem forma e texto
próprios (§13) — para esta paleta a regra é obrigatória, porque o verde-azulado, o Moss Green do aviso, o Apricot
e a terracota podem se confundir para quem não distingue vermelho e verde.

### 3.4 Aparência escolhida pela pessoa (spec `aparencia-personalizavel`, 10/dez/2026)

Em Configurações › Aparência a pessoa escolhe, da janela principal, a **cor de destaque**, os **cantos**, o **tamanho
do texto** e a **densidade** e, da pílula, o **fundo** e a **cor do áudio** (`config.json` `appearance`,
[`DATABASE.md`](DATABASE.md#appearance)). Os defaults (Teal, Padrão, 100%, Confortável, Grafite, Teal) desenham a
janela e a pílula como antes (FR-UI-50). Só presets fechados, todos em `tokens.css`; nenhum valor livre.

- **Cor de destaque** (D1, FR-UI-45, FR-UI-46): os temas apontam `--ts-accent`, `--ts-accent-fill` e `--ts-focus` para
  seis primitivos (`--ts-accent-text|fill|focus-light|dark`, `tokens.css:41-48`), e cada `:root[data-accent=…]`
  (`tokens.css:201-250`) redefine só esses seis — vale no claro, no escuro e em "Seguir o sistema". O
  `--ts-on-accent` não muda. O ícone da bandeja e a marca da barra lateral ficam no teal (FR-UI-51).

| Preset | Claro (texto, preenchimento e foco) | Escuro — texto | Escuro — preenchimento e foco |
| --- | --- | --- | --- |
| Teal (default; D15, 14/dez/2026) | `#08766F` | `#20B2A7` | `#13A89E` |
| Azul | `#1D5FD1` | `#8CBAFF` | `#5B97F5` |
| Violeta | `#6E3FD1` | `#C4ADFF` | `#A184F5` |
| Laranja | `#B25000` | `#FFAE5C` | `#F08C28` |
| Rosa | `#C2185B` | `#FF9DCA` | `#F06AA6` |
| Verde-limão (14/dez/2026) | `#4F7A0A` | `#B9E46C` | `#8FC93A` |
| Âmbar (14/dez/2026) | `#8A5A00` | `#F5CC6A` | `#E0A526` |

- **Fundo da pílula** (D13, FR-UI-66): `.pill[data-pill-bg=…]` (`tokens.css:313-347`) troca a superfície e a borda e, nos
  fundos coloridos, o texto apagado, o erro e o aviso, que ganham tons claros próprios; a pílula continua opaca.

| Fundo | Superfície | Borda | Texto apagado | Erro | Aviso |
| --- | --- | --- | --- | --- | --- |
| Grafite (default) | `#28292B` | `#494A4C` | `#A1A1AA` (D15) | `#F2A494` | `#A0C480` |
| Vermelho | `#8E1B1B` | `#A83636` | `#F3C9C4` | `#FFD3CB` | `#D4EEBF` |
| Laranja | `#943C00` | `#AD5717` | `#F6D6BD` | `#FFD9CF` | `#DCF0C8` |
| Azul | `#1B4496` | `#3560B0` | `#CFDCF5` | `#FFD7CF` | `#D8EFC4` |

- **Cor do áudio** (FR-UI-67): `.pill[data-pill-meter=…]` (`tokens.css:349-372`) pinta as barras e o ponto de
  gravação (`--ts-recording`): Teal `#13A89E` (default), Branco `#FFFFFF`, Vermelho `#FF6B6B`, Laranja `#FF9F43`,
  Azul `#5EA2FF`. A cor **efetiva** é a escolhida, salvo quando ela fica abaixo de 3:1 sobre o fundo ou tem o nome
  dele: aí é Branco (`effectivePillMeter`, `src/shared/appearance.ts:82-92`) — Vermelho sobre Vermelho; Teal,
  Vermelho, Laranja e Azul sobre Laranja; Azul sobre Azul. A linha "Cor do áudio" mostra então "Sobre este fundo, o
  áudio fica branco." O texto branco da pílula e o "transcrevendo" não mudam.
- **Amostras:** as listas de cor de destaque, fundo e cor do áudio mostram um círculo de 12 px com a cor do preset
  (`.swatch`, `main-window.css:1320-1338`), que reusa os mesmos blocos de `tokens.css`; o nome do preset vem sempre
  junto (cor nunca é o único sinal).
- O `tokens.test.ts` (TEST-novo-4) refaz, por preset e tema, todos os pares do FR-DS-17 com acento e foco; por
  fundo, texto ≥ 4,5:1 e "transcrevendo" ≥ 3:1; e por fundo × cor efetiva, áudio ≥ 3:1 e diferente do erro.

## 4. Tipografia

- Fonte: **Inter 4.1**, arquivo variável embutido no app (`src/renderer/fonts/InterVariable.woff2`, licença SIL
  OFL 1.1 em `OFL.txt` ao lado — [ADR-12](DECISIONS.md#adr-12--fonte-inter-embutida-no-app)). `@font-face` em
  `tokens.css:13-19`, com `src` relativo e `font-display: swap`; nenhuma requisição de rede (a CSP continua
  `'self'`).
- Família: `--ts-font-sans` = `'Inter', 'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif`
  (`tokens.css:33`). Se o arquivo não carregar, o texto sai na pilha de reserva, sem aviso e sem afetar o
  ditado (FR-DS-12).
- Pré-carga: a pílula pede a Inter ao abrir, ainda escondida (`document.fonts.load`, `src/renderer/pill.ts:228-230`),
  para o primeiro ditado já mostrar a fonte certa (FR-DS-13).
- Escala (`tokens.css:34-41`): `--ts-font-size-xs` 12 px · `-sm` 13 px · `-md` 15 px · `-lg` 18 px · `-xl` 24 px;
  pesos `--ts-font-weight-regular` 400 · `-medium` 500 · `-semibold` 600. A pílula usa 13 px / 500
  (`pill.css:34-35`) e, na dica e no cronômetro, 12 px / 400 (`:55-59`, `:65-69`). A janela principal usa o
  resto da escala: corpo e itens da barra lateral em 15 px / 400 (`main-window.css:33-40`), título de seção em
  24 px / 600, título de card e nome do app em 15 px / 600, rótulos e botões em 13 px / 500, dicas e campos em
  13 px, o selo "em breve" em 12 px (§6.5).
- Números (cronômetro): 12 px com `font-variant-numeric: tabular-nums` (`pill.css:65-69`).
- Mono (D15, 14/dez/2026): `--ts-font-mono` = `ui-monospace, 'Cascadia Mono', Consolas, 'SF Mono', Menlo, monospace`
  — a fonte mono do sistema, sem arquivo embutido nem ADR; usada na tecla (`.kbd`, `main-window.css`) e no
  cronômetro da pílula (FR-DS-19). Fonte pixelada nunca entra na interface.

## 5. Forma, espaço, sombra e movimento

| Elemento | Especificação | Onde |
| --- | --- | --- |
| Pílula | Altura mínima 40 px (uma linha; mensagem longa quebra em até duas, ~46 px), raio 20 px (`--ts-radius-pill`), padding 6 × 14 px, largura automática (mín. 120, máx. 400 px), 10 px entre os elementos | `pill.css:20-44` |
| Sombra | `--ts-shadow-float` = `0 8px 24px rgba(0,0,0,0.35)` (a janela não tem sombra própria: `hasShadow: false`); a janela de 460 × 120 px deixa ≥ 30 px de cada lado e ≥ 36 px abaixo da pílula, então a sombra não é cortada | `pill.css:32`, `tokens.css:55`, `src/main/pill-window.ts:7-12` |
| Entrada | Fade + escala 0,96→1 em 150 ms (`--ts-duration-enter`; 120 ms até 14/dez/2026), `ease-out` | `pill.css:41-43` |
| Saída | Espelho da entrada: fade + escala 1→0,96 em 160 ms (`--ts-duration-exit`), `ease-in`, **com o último conteúdo na tela** (`data-leaving`); a janela se esconde 200 ms depois | `pill.css:46-54`, `src/renderer/pill.ts` (`onState`), `src/main/pill-window.ts` (`setState`) |
| Troca de estado | A largura vai da antiga à nova em 180 ms, `ease` (Web Animations, `resizeAround`), sem pular; o rótulo fica na largura final durante a troca, então o texto não requebra no meio. Não anima ao aparecer | `src/renderer/pill.ts` (`resizeAround`) |
| Barras do microfone | 7 barras de 4 × 20 px, cantos de 2 px, escaladas na vertical (`transform: scaleY`, 0,35–1, sem relayout; em repouso 7 px de altura, para ler como barra e não como ponto), na cor do áudio (`--ts-recording`, a mesma do ponto de gravação) pelo nível RMS a cada 33 ms, suavizado: sobe quase na hora (fator 0,6 por quadro) e desce em ~120 ms (fator 0,25) | `pill.css` (`.bars span`), `src/renderer/pill.ts` (`startMeter`) |
| Ponto de gravação | Pulso lento de opacidade (0,3↔1, ciclo de 1,8 s = 2 × `--ts-duration-pulse`) enquanto ouve | `pill.css` (`.dot`) |
| Transcrevendo | 3 pontos de 6 px pulsando em sequência, ciclo de 900 ms (`--ts-duration-pulse`), atraso de 150 ms entre eles (`--ts-duration-pulse-stagger`) | `pill.css` (`.working`) |

A pílula mantém as suas medidas próprias (altura, padding e os espaços de 10/6/4/2 px); as escalas de
`tokens.css:32-60` são as que a janela principal usa (§6.5):

| Token | Valor |
| --- | --- |
| `--ts-space-1` … `--ts-space-6` | 4 / 8 / 12 / 16 / 24 / 32 px |
| `--ts-space-4-5` / `-7` / `-8` (D15) | 20 / 40 / 48 px — completam a escala 4/8/12/16/20/24/32/40/48 sem renumerar os nomes em uso |
| `--ts-radius-sm` / `-md` / `-pill` | 6 / 10 / 20 px (campos e botões / cards / pílula e switch; dentro das faixas 6–8 e 8–12 da D15) |
| `--ts-shadow-float` | `0 8px 24px rgba(0, 0, 0, 0.35)` |
| `--ts-duration-enter` / `-exit` | 150 / 160 ms (interação de 150–250 ms, D15; param com "reduzir movimento") |
| `--ts-focus-ring` / `--ts-focus-ring-offset` | 2 px sólido em `--ts-focus` / afastado 2 px |
| `--ts-control-lg` / `-md` / `-sm` / `-xs` | 36 / 34 / 32 / 28 px — alturas de botão, campo e item; lista suspensa; opção e botão pequeno (spec `aparencia-personalizavel` T3); o mascote da barra lateral fica em 32 px fixos (§14) |

**Presets da janela principal** (spec `aparencia-personalizavel` §8.2; `tokens.css:252-291`), no `<html>` só da
janela principal — a pílula mantém as suas medidas:

| Atributo | Preset | Tokens |
| --- | --- | --- |
| `data-radius` | Retos · Padrão (default) · Arredondados | `--ts-radius-sm` / `-md`: 2 / 4 · 6 / 10 · 10 / 16 px; `--ts-radius-pill` e os círculos não mudam |
| `data-font-scale` | 100% (default) · 112% · 125% | xs/sm/md/lg/xl: 12/13/15/18/24 · 13/15/17/20/27 · 15/16/19/23/30 px — nunca abaixo de 12 px |
| `data-density` | Compacta · Confortável (default) | Compacta: `--ts-space-1…6` 3/6/9/12/18/24 px e `--ts-control-*` 32/30/28/24 px |

O `main-window.css` só tem px literal de forma (bordas, ícones, pontos, interruptor) e de largura de layout; o resto
vem dos tokens, e o `tokens.test.ts` recusa px fora da lista permitida.

**Camadas.** A pílula fica acima de tudo, no nível `screen-saver` do `alwaysOnTop`
(`src/main/pill-window.ts:50`). A janela principal é uma janela comum, no nível normal: quando as duas aparecem
juntas, a pílula fica por cima. A moldura da janela principal é a nativa do Windows.

**Movimento.** `prefers-reduced-motion` na pílula: sem escala, sem pulso do ponto, sem animação de largura;
troca de estado instantânea; os três pontos de "Transcrevendo…" ficam parados em opacidades decrescentes
(1 / 0,65 / 0,3), para "trabalhando" continuar legível sem movimento (`pill.css`, bloco `@media`;
`src/renderer/pill.ts`, `reducedMotion`). Na janela principal, as transições são curtas (`--ts-duration-enter`): fundo e cor do
item da barra lateral, fundo e borda dos botões e borda dos campos (`main-window.css:109-128`, `:308-329`,
`:379-391`); ao ser pressionado, o botão desce 1 px (`:331-333`). Com `prefers-reduced-motion`, nenhuma
transição e nenhum deslocamento (`main-window.css:514-525`).

## 6. Componentes

Não há biblioteca de componentes: cada peça é marcação de `pill.html` ou de `main-window/index.html` com
estilo em `pill.css` ou `main-window.css` sobre os tokens de `tokens.css`, ou objeto nativo do Electron
(`Tray`, `Menu`, a moldura da `BrowserWindow`).

| Precisa de | O que existe | Onde |
| --- | --- | --- |
| Mostrar o estado do ditado | A pílula (§6.1) | `src/renderer/pill.html:15-28`, `src/main/pill-window.ts` |
| Mostrar que o app está rodando e gravando | Ícone da bandeja (§6.2) | `src/main/icon-bitmap.ts`, `src/main/icon.ts`, `src/main/tray.ts` |
| Ações do usuário na bandeja | Menu da bandeja (§6.3) | `src/main/tray.ts:58-67` |
| Confirmação não visual | Sons (§6.4) | `src/renderer/pill.ts:28-53` |
| Ver como ditar e o estado do app; configurar chave, preferências e início com o sistema | Janela principal (§6.5) | `src/renderer/main-window/`, `src/main/main-window.ts` |

### 6.1 Pílula

**Janela.**

- `BrowserWindow` de 460 × 120 px (folga para a sombra e para a mensagem em duas linhas) sem moldura, transparente (`backgroundColor: '#00000000'`), sem
  redimensionar nem mover, `skipTaskbar`, `focusable: false`, `alwaysOnTop` nível `screen-saver`,
  `setIgnoreMouseEvents(true)`, exibida com `showInactive()` (`src/main/pill-window.ts:8-9`, `:22-52`,
  `:79-82`). A pílula fica centralizada dentro da janela; a janela é transparente, mas a **superfície da pílula
  é opaca**: grafite `#28292B` (`--ts-pill-surface`) com borda `#494A4C`, **nos dois temas** desde 10/dez/2026
  (D14 da spec `design-system`). Até essa data ela tinha a cor `--ts-bg` do tema e, no claro, branca, sumia sobre
  páginas brancas. Grafite é o default: desde a spec `aparencia-personalizavel` (10/dez/2026) a pessoa escolhe o
  fundo (Grafite, Vermelho, Laranja, Azul) e a cor do áudio, que chegam em `pill:state` (`pillAppearance`) e viram
  `data-pill-bg` e `data-pill-meter` no `.pill` (`src/renderer/pill.ts:258-259`) — §3.4.
- Tema: a superfície não muda com o tema; dentro dela, texto e cores de estado são sempre os do escuro (bloco
  `.pill` de `tokens.css`, que vence o `:root` e o `data-theme`). O resto do `tokens.css` continua carregado, e a
  pílula segue recebendo a troca de tema sem reiniciar, mas nada nela muda de cor (§12).
- Posição: centralizada horizontalmente na tela da janela em foco — onde a pessoa está digitando — no Windows
  (desde 10/dez/2026); sem janela em foco, com uma janela do próprio app em foco, e no macOS, na tela onde está o
  cursor do mouse. O **centro da pílula fica a 60 px**
  da borda inferior da área de trabalho (respeita a barra de tarefas) — a pílula de uma linha fica 40 px acima
  dela, como antes de a janela crescer. Com `pill.position: "top-center"` no `config.json`, o centro fica 60 px
  abaixo da borda superior, sempre dentro da área de trabalho (`src/main/pill-placement.ts`, `pillBounds`). A posição é calculada quando a janela
  aparece; durante a sessão ela não muda de tela.
- Criada escondida quando o app inicia, com o renderer já carregado, para aparecer rápido
  (`src/main/index.ts:136`, `:154`).
- `pill.html` carrega `tokens.css` antes de `pill.css` (`src/renderer/pill.html:10-11`).
- **Legenda ao vivo** (desde 13/dez/2026, spec [`legenda-ao-vivo`](spec/features/legenda-ao-vivo.md) FR-DICT-54, só com
  `liveCaption: true`, desligada por padrão): a janela passa a ter 460 × **160** px (`PILL_HEIGHT_CAPTION`,
  `src/main/pill-placement.ts:19`) e mantém a borda de fora de hoje; a pílula encosta nela, 40 px para dentro
  (`pill:state.anchor` → `body[data-anchor]`, `pill.css`), então a pílula de uma linha fica onde fica hoje e a legenda a
  faz crescer para o centro da tela. Com a opção desligada, nada muda (janela de 120 px, pílula centralizada).

**Anatomia** (`src/renderer/pill.html:15-45`), da esquerda para a direita:

| Parte | O que é | Quando aparece |
| --- | --- | --- |
| Mascote (desde 14/dez/2026, fase 4 do redesign) | O **Teclinha** (§14) de 32 px — as imagens do Victor de um PNG de 64 px (redução suave) em `pronto`, `ouvindo`, `transcrevendo` e `colado`, a grade SVG em `sem-som` e `erro` —, na borda esquerda, centralizado na altura da pílula (`.mascot`, `position: absolute`; o `padding-left` da pílula é 56 px = 14 + 32 + 10). Seis `<img alt="">` empilhados de `src/renderer/mascot/`, um visível por estado, escolhido só pelo `data-state` e `data-tone` que a pílula já recebe — sem canal nem campo novo. O que entra aparece em `--ts-duration-enter` (150 ms); o que sai some na hora (o mascote do ditado anterior nunca pisca na entrada); com "reduzir movimento", troca seca. Decoração: o estado está em texto na `.row` | `listening` → `ouvindo` (atento, ondas); `transcribing` → `transcrevendo` (concentrado); "Colado ✓" → `colado` (feliz, ✓); "Nada ouvido" → `sem-som` (dúvida, "?"); `error` e o aviso sem `tone` (texto só copiado) → `erro` (preocupado, "!"); "Cancelado" → `pronto` (a tecla volta a estar livre) |
| Selo de estado (desde 14/dez/2026) | Linha de cima (`.top`, `aria-hidden`): ponto de 6 px na cor do estado (`--ts-recording` ouvindo, com pulso lento parado com "reduzir movimento"; `--ts-working` transcrevendo; `--ts-error` erro; `--ts-notice` aviso e "Pronto"; `--ts-text-muted` silêncio) + rótulo curto (`badge`), 12 px / 500, em `--ts-text-muted` (em `--ts-error` no erro e `--ts-notice` nos avisos) — só tokens de texto já conferidos em ≥ 4,5:1 nos quatro fundos | Todo estado visível, menos "Cancelado" |
| "Esc cancela" (desde 14/dez/2026) | Na ponta direita da linha de cima (`#esc`, `escHint`), 12 px / 400, `--ts-text-muted` | Só em `listening` (o `Esc` não cancela a transcrição) |
| Barras | 7 barras de 3 px (4 px até 14/dez/2026), 3 px entre elas, em `--ts-recording` (a cor do áudio), cantos arredondados, nunca abaixo de 7 px, escala vertical pelo nível do microfone | `listening` |
| Três pontos | Círculos de 6 px em `--ts-working`, pulsando (parados em opacidades 1 / 0,65 / 0,3 com "reduzir movimento") | `transcribing` |
| Glifo de erro | Triângulo de alerta preenchido, 16 px, em `--ts-error` (SVG inline), entre o mascote e o texto (FR-DS-08) | `error` |
| Glifo de aviso | Prancheta em contorno, 16 px, traço `--ts-notice` (SVG inline), entre o mascote e o texto (FR-DS-09) | `notice` sem `tone` (o texto só copiado); "Cancelado", "Nada ouvido" e "Colado ✓" não têm |
| Rótulo | Texto principal (`message`), 13 px / 500, em `--ts-text` (em `--ts-error` no erro); quebra em até 2 linhas, reticências só como último recurso. | Todo estado visível |
| Linha pontilhada (desde 14/dez/2026) | 40 px, traço de 2 px pontilhado em `--ts-text-muted`, no lugar das barras | `notice` "Nada ouvido" (`tone: 'silence'`) |
| Dica | Texto secundário (`hint`), 12 px / 400, em `--ts-text-muted`, numa linha, some quando vazio | Mãos livres; últimos 30 s |
| Cronômetro | `m:ss`, 12 px / 400, em `--ts-text-muted` (em `--ts-notice` nos últimos 30 s) | Só em `listening` |
| Legenda (desde 13/dez/2026) | Embaixo da linha de cima (`.caption`, `#caption`): o texto da prévia, `--ts-font-size-sm` / 400 em `--ts-text`, até **duas linhas** (`max-height: 2lh`), alinhado por baixo — o que passa some por cima, nunca as palavras novas; o main já corta em ~110 caracteres com "…" no começo. Depois de 30 s fica parada em `--ts-text-muted` (`data-caption-frozen`). Desde 14/dez/2026 as palavras que a última prévia trouxe ficam em 600 (`.fresh`, a partir de `captionFreshAt`), o resto como antes — só peso, sem cor nova e sem animação. Sem animação de altura nem de texto (nada a parar com "reduzir movimento"); com legenda, o cronômetro vai para a borda direita | Só com `liveCaption`, em `listening` e `transcribing`, depois da primeira prévia (D8, D9) |
| Citação (desde 14/dez/2026) | No lugar da legenda: o começo do texto colado entre aspas (`quote`, até 60 caracteres, "…" quando corta), `--ts-text-muted` | `notice` "Colado ✓" (`tone: 'done'`) |

Hierarquia: o rótulo é o texto principal; selo, "Esc cancela", dica e cronômetro são secundários (menores e em
`--ts-text-muted`, o selo com a cor do estado no ponto).

Altura (desde 14/dez/2026, não conferida na tela): com o selo, a pílula de uma linha passa de 40 para ~52 px, e
~90 px com duas linhas de legenda ou com a citação de "Colado ✓" — cabe na janela de 120 px (160 com a legenda).
O mascote não muda a altura (fica fora do fluxo, 32 px dentro do mínimo de 40) e tira 42 px da largura do texto
(a pílula segue no máximo de 400 px, na janela de 460): o rótulo de erro fica com até 304 px por linha (346 antes).
Todas as mensagens cabem em duas linhas. A `mic_denied` do macOS, que passava (~661 px), foi encurtada em
14/dez/2026 para "Sem permissão do microfone — Ajustes › Privacidade e Segurança › Microfone" (~490 px em Inter
13 px / 500, medido no Chromium do Electron: duas linhas de 304 px) — divergência fechada no §19.
Os glifos de erro e de aviso e a linha pontilhada continuam ao lado do mascote: FR-DS-08 e FR-DS-09 pedem os glifos,
e a cor nunca é o único sinal.

Contraste do mascote (decoração, `alt=""`): a face branca fica ≥ 7:1 nos quatro fundos (`tokens.test.ts`), e é ela
que desenha a forma. O contorno grafite `#28292B` some sobre a pílula grafite, e as ondas teal do `ouvindo` ficam
em 2,45:1 sobre o Laranja (3,07 Vermelho, 3,08 Azul) — aceito por ser decoração; o estado está no texto.

- O conjunto de ícones fica num `span` com `aria-hidden="true"`. Desde 13/dez/2026 o `role="status"` e o
  `aria-live="polite"` ficam na linha de cima (`.row`: ícones, rótulo, dica e cronômetro), não mais no `.pill`: a
  legenda fica **fora** da região anunciada, para o leitor de tela não ler cada prévia (FR-DICT-55, RISK-057).
- Estados e textos de cada estado: §7.2.

### 6.2 Ícone da bandeja

- **O mascote Teclinha** (§14) na versão de 16 × 16 desenhada para a bandeja — sem balão, olhos em ponto —, pintado
  a partir da grade de `src/main/mascot.ts` (`MASCOT_16`) por `src/main/icon-bitmap.ts` (módulo sem `electron`,
  testado em `src/test/icon.test.ts`), sem arquivo de imagem. Desde 14/dez/2026 (pedido do Victor); antes era um
  glifo de microfone.
- **Cores próprias em toda barra:** o rosto branco e o contorno grafite `#28292B` se leem na barra escura (branco
  21:1 contra preto) e na clara (contorno 14,6:1 contra branco); o tema da barra muda só a **cor dos raios de
  gravação**, de `TRAY_COLORS` (`src/shared/palette.ts`, spec `design-system` D5). O main lê o **modo do Windows** — o
  da barra de tarefas e da bandeja, que o Windows deixa separado do modo de aplicativo — por
  `nativeTheme.shouldUseDarkColorsForSystemIntegratedUI` (`src/main/icon.ts`, `readTaskbarTheme`):

  | Variante | Barra escura | Barra clara | Sem leitura do tema (reserva) |
  | --- | --- | --- | --- |
  | Parado | mascote, sem raios | mascote, sem raios | mascote, sem raios |
  | Gravando | mascote + raios Apricot `#D78B30` (7,63:1 contra preto) | mascote + raios `#BB7624` (3,67:1 contra branco) | mascote + raios `#BB7624` |

  Contraste medido contra os extremos (preto e branco); a cor real da barra se mede no roteiro V-DS-2. Os raios
  ficam Apricot, e não no âmbar `#F5A623` do logo, porque este dá 2,0:1 sobre branco.
- Gerado em 16 px e nas escalas 1,5× e 2×, isto é, 16/24/32 px, por vizinho mais próximo (o 24 repete uma linha e
  uma coluna sim, outra não); o Windows escolhe pela escala da tela (`src/main/icon.ts`).
- O ícone da janela principal na barra de título e na barra de tarefas (`windowIcon`, `src/main/icon.ts`) é o
  ícone do app — a imagem do Victor, a mesma do `build/icon.ico` (§14) —, `src/renderer/mascot/icone.png` (32 px),
  com `icone@1.5x.png` e `icone@2x.png` ao lado, que o Electron carrega sozinho; não depende do tema da barra.
- Variante "gravando": o mascote com os **raios** no canto superior direito, onde antes ficava o ponto (forma, não
  só cor). Troca enquanto a sessão grava e volta ao normal ao parar, cancelar ou falhar (`src/main/tray.ts`,
  `src/main/session.ts`).
- Troca de tema com o app aberto: o `AppTray` escuta o evento `updated` do `nativeTheme` e redesenha os dois
  ícones na nova variante, mantendo "gravando" se a gravação está em andamento (`src/main/tray.ts:19-26`,
  `:34`, `:70-77`). Sem polling.
- A dica (tooltip) do ícone é o texto de estado ("Touch Speaker — pronto", "— ouvindo"…). No menu, esse texto
  só aparece quando há um problema (§6.3).
- **Duplo clique** no ícone abre a janela principal, como o item "Abrir Touch Speaker"; o clique simples não
  faz nada (`src/main/tray.ts:31-32`).
- macOS: o ícone da barra de menus é *template image* — monocromático, pintado pelo próprio sistema (decisão do
  Victor de 18/out/2026) —: o traço do mascote de 16 px (contorno, traços do rosto e raios, preenchimentos
  vazados; `monoGrid`), com os raios só gravando (`renderTemplateTrayBitmap`). As cores da tabela não se aplicam.

### 6.3 Menu da bandeja

Menu nativo do Windows (`Menu.buildFromTemplate`), refeito a cada mudança de estado
(`src/main/tray.ts:53-68`). Menu e tooltip são nativos e não aceitam cor nem fonte do app. Textos exatos de
`src/main/strings.ts:12-19`:

| Item | Texto | Comportamento |
| --- | --- | --- |
| Estado (desabilitado) — **só com problema** | "Touch Speaker — falta a chave da Groq" · "— teclado indisponível" · "— falta permissão de Acessibilidade" (macOS) | Encabeça o menu, acima do que fazer, só nesses casos; "pronto" e "ouvindo" ficam só na dica do ícone, para o menu não repetir o tooltip (`src/main/tray.ts`, `render`). Muda na hora quando a chave é salva ou removida na janela, sem reiniciar (`setGroqKeyState`) |
| Atualização — **só com algo a fazer** (spec `atualizacao-automatica`, 14/dez/2026) | "Baixar e instalar a versão X" · "Abrir página de download (versão X)" (macOS) · "Baixando atualização… N%" (desabilitado) · "Reiniciar e atualizar" · "Atualiza assim que o ditado terminar" (desabilitado) | Logo depois do status; some quando não há versão nova, quando a versão foi pulada e sem empacotar. O clique chama o mesmo `UpdateController` da janela, sem abrir a janela nem tirar o foco (`trayUpdateItem`, `src/main/update-controller.ts`; `setUpdateItem`, `src/main/tray.ts`). Desde a revisão D19 (14/dez/2026), enquanto a janela não mostrou a versão: "Novo — " antes do texto e "· nova versão disponível" na dica do ícone; o ícone não muda |
| Microfone (desabilitado) | "Microfone: padrão do Windows" (no Mac, "padrão do sistema") · "Microfone: escolhido no app" | O segundo quando `microphoneDeviceId` não é `null` — desde 14/dez/2026 o microfone se escolhe e se testa no card Microfone do Início (spec `microfone-e-atalho`), não mais à mão no `config.json` (`src/main/tray.ts`) |
| — | separador | — |
| Abrir a janela | "Abrir Touch Speaker" | Mostra a janela principal com foco: cria se não existe, restaura se está minimizada, traz para a frente se está atrás de outras (`src/main/tray.ts:63`; `src/main/main-window.ts:59-70`) |
| Abrir pasta | "Abrir pasta de configuração" | Abre `%APPDATA%\Touch Speaker` (`shell.openPath`, `src/main/tray.ts:64`) |
| Sair | "Sair" | Cancela a sessão em andamento, encerra o hook de teclado e fecha o app, com a janela principal junto (`src/main/index.ts:273-281`). Com uma atualização baixada e conferida, instala em silêncio ao sair, sem reabrir (FR-PKG-29) |

O status vem de `trayStatus` (`src/main/platform.ts`), que olha também o hook de teclado: com o hook indisponível
(ou, no macOS, sem Acessibilidade), o menu abre com esse status e as ações de `trayActions` ("Tentar de novo"…)
(spec `distribuicao-windows-macos`, FR-PKG-15).

### 6.4 Sons

Gerados em tempo real com Web Audio (sem arquivos de áudio de terceiros), volume baixo (ganho 0,08,
`src/renderer/pill.ts:40`):

| Evento | Som | Quando toca |
| --- | --- | --- |
| Início da gravação | Senoide 880 Hz, 60 ms, fade-out | Ao receber `recorder:start` (`src/renderer/pill.ts:128`) |
| Fim da gravação | Senoide 660 Hz, 60 ms, fade-out | Na passagem de `listening` para `transcribing` (`src/renderer/pill.ts:222`) |
| Erro | Duas notas 440→330 Hz, 80 ms cada | Ao entrar em `error` (`src/renderer/pill.ts:223`) |

- Cancelar (`Esc` ou atalho) e o aviso `notice` não tocam som.
- Um só `AudioContext` para todos os sons, criado no primeiro som e reaproveitado (antes, um por som).
- Desligáveis com `"sounds": false` no `config.json` (ou em Configurações, valendo depois de reiniciar).
- A janela principal não toca som.

### 6.5 Janela principal

Spec [`janela-principal`](spec/features/janela-principal.md) (SCREEN-003), implementada no código em
18/out/2026; o roteiro VJ1–VJ24 que a confere na tela está pendente (PEND-007).

**Janela** (`src/main/main-window.ts`).

- Janela comum do Windows, com a **moldura nativa** (barra de título do sistema, que segue o tema em vigor — o do
  sistema ou o escolhido no botão de tema, pelo `nativeTheme.themeSource`, §12) e sem
  menu (`setMenu(null)`): 960 × 640 px lógicos ao abrir, mínimo de 760 × 520, centralizada na tela onde está o
  mouse — a mesma regra da pílula (`src/main/main-window.ts:18-21`, `:79-100`, `:139-145`). `pill.position` não
  a afeta.
- Fica escondida até `ready-to-show` e então aparece com foco (`src/main/main-window.ts:104-109`). O `backgroundColor`
  é o `--ts-bg` do tema em vigor — `#18181B` (`DERIVED.bgDark`, desde 14/dez/2026, D15) no escuro, `#FAFAFA` (`DERIVED.bgLight`) no claro, de `src/shared/palette.ts` —, para
  a janela não piscar branco; quando o tema muda, ele é trocado (`src/main/main-window.ts:86`, `:147-154`).
- Aparece na barra de tarefas enquanto aberta, com o ícone do microfone (§6.2). Minimizar vai para a barra de
  tarefas; fechar (X ou Alt+F4) **destrói** a janela, e o app, o hook e uma gravação em andamento seguem na
  bandeja. "Sair" continua só na bandeja.
- **Quando abre:** pelo menu "Abrir Touch Speaker" ou pelo duplo clique no ícone (§6.3); ao abrir o app de
  novo com ele rodando (a segunda instância sai e a primeira mostra a janela); e, sozinha, **uma única vez**: na
  primeira execução (o `config.json` criado nesta abertura), no **guia de primeiros passos** (`#onboarding`, spec
  `primeira-execucao`, desde 14/dez/2026; antes, Configurações com o foco no campo da chave). O reinício pedido no
  passo 3 do Mac reabre no guia (`#onboarding-resume`). Se ela já existe, é
  restaurada e ganha foco, sem criar outra (`src/main/main-window.ts:59-70`). Nenhum erro, aviso ou sessão de ditado abre a janela.
- **Interação:** recebe foco, mouse e teclado quando a pessoa a abre, como qualquer janela. A pílula continua
  sem foco nem clique. Ditar com a janela em foco cola o texto no campo dela, como em qualquer app (RISK-024).
- `index.html` carrega `../tokens.css` antes de `main-window.css` (`src/renderer/main-window/index.html:10-11`)
  e não tem nenhum texto: tudo chega por `app:get-strings` e entra por `textContent`.

**Layout e estilo** (`src/renderer/main-window/main-window.css`). Desde 18/out/2026 a janela segue o estilo do
**shadcn/ui**, refeito em CSS puro sobre os tokens da Sálvia — sem React, sem biblioteca, sem dependência npm e
sem biblioteca de componentes. Foi pedido do Victor depois de ver a janela pela primeira vez: logo no topo da barra lateral,
item atual sem a barra verde, ícone em todo item e cards, botões e campos no estilo shadcn. Ficou assim: cards
planos com borda de 1 px e sem sombra, controles de 36 px e o item atual da barra lateral como um retângulo
preenchido. **Fundos:** a página é `--ts-bg`, a barra lateral é `--ts-surface` e os cards, as entradas e o
popup das listas são `--ts-card`. **Hover:** na barra lateral, o item e o botão de tema enchem com metade de
`--ts-hover` misturada à barra lateral (`color-mix`), e o item atual com `--ts-hover` inteiro (desde 10/dez/2026;
antes os dois enchiam com `--ts-bg` e ficavam iguais); sobre card, botão de contorno, botão fantasma e opção de
lista, o fundo é `--ts-hover`. Desde 14/dez/2026 (D15 da spec `design-system`), no claro a página é `#FAFAFA`,
barra lateral e cards são brancos (a barra lateral se separa também pela borda direita) e o hover é `#F4F4F5`; no
escuro a página é `#18181B`, a barra lateral `#222225`, os cards `#2C2D30` e o hover `#35363A`. Texto, texto secundário e acento passam de 4,5:1
sobre todos esses fundos nos dois temas (pares travados no `tokens.test.ts`).

- Duas colunas: **barra lateral de 256 px** — ou, recolhida, um **trilho** da largura de um botão de 36 px com o
  padding (abaixo) — e conteúdo flexível (`main-window.css:83-92`). Eram 216 px até 18/out/2026 e 232 px até
  12/dez/2026; os 24 px a mais fazem caber logo, nome e os dois botões do topo numa linha.
- **Barra lateral** (`nav`, rotulada pelo nome do app): fundo `--ts-surface`, borda direita `--ts-border`
  (`main-window.css:49-57`).
  - **Topo — mascote e botões** (botões desde 12/dez/2026, pedido do Victor): o mascote **Teclinha** (§14) em
    32 px ao lado de "Touch Speaker" em 15 px / 600 e, no fim da linha, o **botão de tema** e o **botão da barra
    lateral** (`src/renderer/main-window/index.html`, `.brand`; `main-window.css`, `.brand-logo`). **O nome nunca é
    cortado** (brief do Victor de 14/dez/2026 — aparecia "Touch Spea…"): ele não encolhe, os dois botões da linha
    têm 32 px (`--ts-control-sm`) e, quando os quatro não cabem (escala de texto grande), os botões descem para uma
    linha própria, à direita (`flex-wrap`); não há mais reticências. Desde 14/dez/2026 (pedido do
    Victor) o mascote é um `<img>` com `alt=""` (decorativo; o nome ao lado é o rótulo), em **32 px fixos**, nas
    cores dele nos dois temas — desde a troca para as imagens do Victor (14/dez/2026), o ícone do app,
    `../mascot/icone@2x.png` (64 px reduzidos a 32); a CSP já permitia `img-src 'self'`. Até essa data era o quadrado `#13A89E` com
    microfone, em SVG inline de 28 px.
  - **Botão de tema** (18/out/2026, FR-UI-39…41): no topo da barra lateral, na linha do logo (até 12/dez/2026 ficava
    no rodapé, ao lado de Configurações; continua um só), um botão
    quadrado de 32 px (36 px até 14/dez/2026), fantasma (sem fundo nem borda; hover igual ao dos itens, abaixo), com o **sol** da Lucide no tema claro e a
    **lua** no escuro, em `--ts-text-muted` (`--ts-text` no hover); o nome acessível e a dica dizem o que o clique
    faz: "Mudar para tema escuro" / "Mudar para tema claro". Foco: o anel `--ts-focus-ring`. O clique revela o
    outro tema num círculo que cresce a partir do botão (§12).
  - **Botão da barra lateral** (12/dez/2026): à direita do botão de tema, o mesmo botão quadrado de 32 px,
    fantasma. Aberta, mostra o `panel-left-close` da Lucide e se chama "Recolher barra lateral"; recolhida, o `menu`
    (três barras) e "Abrir barra lateral". Nome acessível e dica (`title`) vêm de `strings.ts`, e `aria-expanded`
    diz o estado (`main-window.ts:1343-1383`). É o mesmo botão nos dois estados, então o foco fica nele ao alternar.
  - **Estados da barra lateral** (12/dez/2026): **aberta** (256 px, como descrito aqui) ou **recolhida**, um trilho
    só de ícones (`.app.sidebar-collapsed`). No trilho, o botão da barra lateral (agora "menu") fica no topo e o
    de tema embaixo dele; o logo e o nome somem; os itens mostram só o ícone, centrado, com o nome em `aria-label`
    e na dica nativa (`title`; sem tooltip próprio, decisão do Victor de 14/dez/2026); o item atual continua com o
    fundo e o texto no acento; Configurações continua embaixo, depois da divisória. Quem esconde rótulos e logo é a
    largura da própria barra (`@container (max-width: 160px)`, `main-window.css:252-278`), então nada quebra de
    linha enquanto ela desliza. A largura muda com transição de `--ts-duration-exit` e sem animação com "reduzir
    movimento" (a regra única de `transition: none`). **Onde fica o estado:** só na memória da janela — o
    contrato proíbe guardar no navegador (sem `localStorage`, SDD §3.2 e §9.3) e um campo no `config.json`
    pediria spec. Como a janela é destruída ao fechar, cada abertura começa **aberta**, ou **recolhida** quando a
    janela abre com menos de 860 px de largura (o breakpoint do §8); redimensionar depois não muda o estado.
  - **Itens:** Início, Histórico e Dicionário; embaixo, depois de uma divisória, Configurações
    (`main-window.css:94-162`). Cada item tem à esquerda um **ícone Lucide** de 16 px em `currentColor` (§11),
    com o rótulo ao lado. O selo "em breve" (`.nav-soon`, `navSoon`), que o Dicionário levou até ele existir, saiu
    do código em 14/dez/2026 (§16).
  - **Estados do item** (revistos em 10/dez/2026, revisão de UX aprovada pelo Victor: hover e item atual tinham
    o mesmo fundo): em repouso, texto `--ts-text-muted` sem fundo. Ao passar o mouse, um fundo **mais sutil** —
    metade de `--ts-hover` misturada à barra lateral (`color-mix`, só com tokens) — e texto `--ts-text`. O **item
    atual** (`aria-current="page"`) é uma **pílula preenchida própria**, desde 14/dez/2026 (brief do Victor) com um
    **fundo sutil do acento** — 8% de `--ts-accent-fill` sobre a barra (`color-mix`; antes, `--ts-hover`) — e
    **texto e ícone em `--ts-accent`**, em 500, num retângulo de raio `--ts-radius-sm` com 36 px de altura mínima.
    O `tokens.test.ts` confere `--ts-accent` sobre esse fundo (≥ 4,5:1) nos sete acentos e nos dois temas; com 12%
    o Laranja e o Verde-limão do claro ficavam em 4,40:1 e 4,35:1. A **barra verde de 3 px à esquerda saiu**
    (pedido do Victor, 18/out/2026). O item atual muda fundo, cor do texto, peso e cor do ícone — cor nunca é o
    único sinal (§13). Foco pelo teclado: o anel `--ts-focus-ring`.
- **Conteúdo:** padding `--ts-space-6`, seção com até 880 px de largura e título da seção em 24 px / 600, com
  `letter-spacing: -0.01em`. As descrições (`.muted`) ficam em 13 px, em `--ts-text-muted`.
  - **Cabeçalho fixo, fora da rolagem** (10/dez/2026; refeito em 12/dez/2026): o título da seção — no Histórico
    também a busca, "Apagar tudo" e a faixa de confirmação dele — fica **acima** da área que rola, nunca por cima
    dela. O conteúdo não rola como um todo (`.content`, `main-window.css:283-332`): cada seção tem o cabeçalho e,
    embaixo, a `.section-body`, que rola sozinha; em Configurações só a sub-página rola (abaixo). Até 12/dez/2026
    o título era `position: sticky` no mesmo contêiner que rolava, e a sub-navegação e os cards passavam por baixo
    dele ("Geral" ficava cortado ao meio) — o Victor não quis. Assim, o controle em foco nunca fica escondido atrás
    do cabeçalho, sem `scroll-padding`. As áreas que rolam vão até a borda da janela (a barra de rolagem fica lá),
    com o padding por dentro, para não cortar o anel de foco; o que elas mostram continua com até 880 px.
  - **Coluna centralizada** (14/dez/2026, pedido do Victor): a coluna de até 880 px fica **no meio** da área à
    direita da barra lateral, e não mais encostada à esquerda — numa tela de 1920 px sobravam ~700 px vazios à
    direita e o selo de estado ficava no canto da janela, longe da coluna. O `.content` é um contêiner
    (`container-type: inline-size`) e toda margem lateral das seções vale
    `max(var(--ts-space-6), calc((100cqi - 880px) / 2))`: título, subtítulo, cabeçalho e busca do Histórico, a
    `.section-body` (padding nos dois lados, a barra de rolagem continua na borda), o selo de estado (na borda
    direita da coluna), o mestre-detalhe do Histórico e Configurações (a sub-navegação começa na borda esquerda da
    coluna e a sub-página termina na direita). O guia da primeira execução (600 px) centra dentro dela. Em janela
    estreita (≤ 860 px) as margens voltam a `--ts-space-5`, como antes, sem rolagem horizontal.
  - **Troca de seção:** o conteúdo volta ao topo e o **foco vai para o título** (`<h1 tabindex="-1">`), para o
    leitor de tela anunciar onde chegou; na abertura da janela o foco não é movido (na primeira execução ele vai
    para o título do passo do guia). Com o mouse o título não mostra anel (só `:focus-visible`).
- **Cards:** fundo `--ts-card` (branco no claro), borda de 1 px `--ts-border`, raio `--ts-radius-md` (10 px), **sem sombra**,
  padding `--ts-space-5`, título em 15 px / 600. No Início, uma grade de cards com no mínimo 240 px, e "Como
  ditar" ocupa a linha inteira (`main-window.css:186-213`). Desde 18/out/2026 (pedido do Victor), o Início tem
  nesta ordem: **"Como ditar" compacto** (padding menor; à esquerda o título, "Tecla de ditado" e a tecla num
  `<kbd>` — borda `--ts-border-strong` com a de baixo de 3 px, fundo `--ts-bg`, 15 px / 600 —; à direita as três
  linhas em 13 px `--ts-text-muted`; abaixo de 860 px, uma coluna), **"Estado"** e **"Chave da Groq"**, **"Seu
  uso"** e **"Ditados recentes"** (os dois de largura inteira, descritos no bloco "Histórico e Início" abaixo).
- **Botões:** altura mínima de 36 px (cresce com escala de texto grande), raio `--ts-radius-sm` (6 px),
  13 px / 500, padding horizontal de 16 px (`main-window.css:308-376`), em quatro variantes:

  | Variante | Em repouso | Ao passar o mouse | Onde |
  | --- | --- | --- | --- |
  | Primário (`.button-primary`) | fundo `--ts-accent-fill`, texto `--ts-on-accent` | o fundo recebe 15% de `--ts-text` (`color-mix`, só com tokens): escurece no claro, clareia no escuro. O fundo se afasta do texto, então o contraste só sobe — 6,17:1 no claro, 6,20:1 no escuro (calculado; o teste trava o par em repouso) | "Salvar chave", "Salvar preferências", "Configurar chave" |
  | Secundário / contorno (`.button-outline`) | sem fundo, borda `--ts-border-strong` (≥ 3:1) | fundo `--ts-hover` | "Reiniciar agora" |
  | Fantasma (`.button-ghost`) | sem fundo nem borda: o texto é o limite | fundo `--ts-hover` | "Cancelar" (na confirmação de remover a chave) |
  | Destrutivo (`.button-destructive`) | fundo `--ts-error`, texto `--ts-on-accent` — 5,67:1 no claro (branco), 6,13:1 no escuro, par travado no `tokens.test.ts` | 15% de `--ts-text`, como o primário (6,69:1 / 6,99:1) | Só o botão que **confirma**: "Confirmar remoção", "Apagar tudo" e "Apagar" da faixa ou da linha, "Apagar e salvar". O primeiro passo ("Remover chave" desde 14/dez/2026, "Apagar tudo") é contorno, e o "Apagar" de uma entrada ou termo é fantasma |

  Pressionado (`:active`), o botão desce 1 px. Desabilitado: opacidade 0,5, cursor `not-allowed` e sem hover
  (o WCAG isenta controle desabilitado de contraste); **contorno e fantasma** desabilitados — que podem ficar assim
  por muito tempo, como "Seguir o sistema" enquanto já segue — não perdem opacidade: o rótulo vai para
  `--ts-text-muted` (≥ 4,5:1, legível) e a borda do contorno para `--ts-border`. Foco pelo teclado: o anel
  `--ts-focus-ring`.
- **Campos e listas:** altura mínima de 36 px, borda de 1 px `--ts-border-strong`, raio `--ts-radius-sm`,
  fundo `--ts-bg`, 13 px. No foco, a borda passa a `--ts-focus` e o anel aparece. O placeholder fica em
  `--ts-text-muted`, mas hoje nenhum campo tem placeholder (FR-UI-10). Desabilitado: opacidade 0,5. Inválido:
  borda reforçada em `--ts-error`. Rótulos em 13 px / 500. Os controles nativos que sobram (barras de rolagem)
  seguem o tema por `color-scheme` — `light dark` sem escolha, `light` ou `dark` com `data-theme` (§12).
  No hover (fora do foco), a borda de campos e listas passa a `--ts-text-muted`. **Desde 18/out/2026 (pedido do
  Victor), nada mais tem o visual padrão do sistema:**
  - **Listas suspensas** ("Tecla de ditado", "Modelo de transcrição", "Posição da pílula") são o `select`
    **personalizável** do Chromium 152 do Electron 44.9.0 (`appearance: base-select` no `select` e no
    `::picker(select)`), que mantém o teclado (setas, Home/End, letra, Enter, Esc) e o leitor de tela nativos e
    abre o popup dentro da janela. **Gatilho:** 36 px, borda 1 px `--ts-border-strong`, raio `--ts-radius-sm`,
    fundo `--ts-bg`, o texto da opção escolhida (`<selectedcontent>`) e o `chevron-down` da Lucide em
    `--ts-text-muted`, que gira 180° com a lista aberta; aberta, a borda fica `--ts-focus`. **Popup:** fundo
    `--ts-card`, borda 1 px `--ts-border`, raio 8 px (`--ts-radius-sm` + 2), a sombra `--ts-shadow-float`,
    padding 4 px, no mínimo a largura do gatilho e no máximo 280 px de altura, com rolagem. **Opções:** linhas de
    32 px, raio `--ts-radius-sm`, 13 px; sob o mouse ou o teclado, fundo `--ts-hover`, e pelo teclado também o
    anel `--ts-focus-ring`, para dentro (o popup corta o que sai dele); a escolhida em 500, com o
    `check` da Lucide em `--ts-accent` (as outras guardam o espaço dele). A seta e o visto padrão do sistema ficam
    escondidos.
  - **Caixa de seleção** (desde 14/dez/2026 nenhuma: "Sons" virou interruptor, como as outras preferências de ligar
    e desligar; o estilo fica para uma caixa futura): 18 px, borda `--ts-border-strong`, raio 4 px, fundo `--ts-bg`; marcada, fundo e
    borda `--ts-accent-fill` com o visto desenhado em `--ts-on-accent` (≥ 4,5:1, par travado).
  - **Interruptor** ("Iniciar com o Windows", "Sons", "Comandos de pontuação", "Legenda ao vivo", "Procurar
    atualizações automaticamente"; `role="switch"`): trilho de 36 × 20 px, raio `--ts-radius-pill`,
    bolinha de 16 px em `--ts-border-strong`; ligado, trilho `--ts-accent-fill` e bolinha `--ts-on-accent`, que
    desliza para a direita.
  - **Opções de rádio** ("Guardar histórico"): círculo de 18 px com a mesma borda; marcada, borda e ponto de 8 px
    em `--ts-accent-fill`.
  - **Campos numéricos** sem as setinhas nativas (as setas do teclado continuam somando e subtraindo).
  - Tudo com transição `--ts-duration-enter` e sem animação com "reduzir movimento" — desde 10/dez/2026 por uma
    regra única (`*`, `*::before`, `*::after` com `transition: none !important`), porque a lista anterior perdia em
    especificidade para `input[type='checkbox']::before` e afins e o visto e a bolinha do interruptor ainda
    deslizavam.
- **Configurações em sub-páginas** (spec `aparencia-personalizavel`, 10/dez/2026, FR-UI-57…64): à esquerda, a
  sub-navegação Geral · Ditado · Histórico · Aparência (item atual com `aria-current="page"` e o fundo de hover);
  à direita, uma sub-página por vez (`main-window.css:1277-1341`). A sub-navegação nunca rola e só a sub-página
  rola (desde 12/dez/2026), então nenhuma das duas passa por baixo do título. Cada sub-página agrupa os controles em cards,
  com o rótulo do grupo acima do card ("Chave da Groq", "Sistema", "Janela", "Pílula"…) e cada controle numa linha
  "rótulo … valor" (`.field`, `main-window.css:826-866`; `.card-rows`, `:1275-1318`), separada da seguinte por
  uma divisória. Nas linhas, a lista suspensa usa o mesmo chevron Lucide, girado para a direita, que aponta para
  baixo com a lista aberta. Configurações sempre abre em Geral; "Configurar chave" abre Geral no campo da chave, e
  "Abrir Configurações" do Histórico e de "Ditados recentes" abre Histórico. Com a janela abaixo de 860 px, a
  sub-navegação vira uma linha acima da sub-página — fixa, com só a sub-página rolando embaixo dela — e o rótulo
  vai para cima do campo, sem rolagem horizontal (`main-window.css:1458`).
- **Faixa de reinício:** borda `--ts-notice`, raio `--ts-radius-md`, o texto e o botão "Reiniciar agora"
  (`main-window.css:460-473`).
- **Passe visual de 14/dez/2026** (pedido do Victor, com capturas de um app parecido só como referência de ideia —
  nada de texto, mascote ou cor copiado). Sem canal IPC, campo de `config.json` nem dependência novos:
  - **Saudação no Início:** o título vira "Bom dia" (5h–11h), "Boa tarde" (12h–17h) ou "Boa noite", pela hora local
    (`greetingFor`), com uma linha curta embaixo — "Suas palavras, seu ritmo." (o texto do brief do Victor de
    14/dez/2026, a voz da marca; antes "Dite em qualquer app, sem trocar de janela.", e antes ainda ela repetia
    "Segure {tecla}, fale e solte…", a primeira linha de "Como ditar" no card logo abaixo; o como ditar fica só no
    card). "Início" continua o nome do item na barra lateral.
  - **Card "Pronto para ditar"** (`#home-state-card`), no lugar dos antigos "Como ditar", "Estado" e "Chave da
    Groq": o **mascote Teclinha** em 64 px (a imagem do Victor de um PNG de 128 px, ou a grade SVG no `erro`, `alt=""`; até
    14/dez/2026 era o `mic` da Lucide num círculo `--ts-hover`), com a figura do estado que a janela recebe —
    `pronto`, `ouvindo`, `colado` nos 4 s de "Colado" e `erro` sem chave ou com a tecla com problema
    (`MASCOT_OF_CHIP`, trocada junto com o selo do cabeçalho; não há `transcrevendo`, a janela não recebe esse
    estado); o título é o estado — "Pronto para ditar"
    com o `check` em `--ts-accent`, "Ouvindo…", "Falta a chave da Groq" (aviso) ou "A tecla de ditado não está
    funcionando — reinicie o app" (erro), com a borda, o glifo e a cor do item abaixo —, a
    tecla de ditado num `<kbd>` à direita e as três linhas de "Como ditar" (segurar, tocar, `Esc`). "Configurar
    chave" continua no card quando falta a chave. Desde 14/dez/2026 (spec `microfone-e-atalho`) a linha do microfone
    saiu (o card Microfone diz o estado) e o card ganhou dois botões contornados, **"Testar microfone"** e **"Trocar
    atalho"** (`.hero-actions`), desabilitados enquanto a sessão não está parada; sem o hook, "Trocar atalho" fica
    desabilitado com o motivo numa nota abaixo.
  - **Modo de troca da tecla** (14/dez/2026), dentro do card, sob os botões (`.capture`): caixa com borda de 1 px
    `--ts-border-strong`, raio `--ts-radius-md` e fundo `--ts-surface`. Mostra "Aperte a tecla nova (Esc cancela)"
    numa região `aria-live="polite"`, a contagem dos 10 s (escondida do leitor de tela) e "Cancelar"; uma tecla não
    aceita troca o texto pela lista das teclas aceitas; a aceita mostra o nome com "Usar esta tecla" (primário) e
    "Cancelar", e, para Caps Lock e Alt direito/Option, um aviso em `--ts-notice` (`.capture-warning`) do que a tecla
    também faz. Não há cor nova: tudo dos tokens.
  - **Card "Microfone"** (14/dez/2026, `#mic-card`, largura total logo abaixo do card Estado): título e selo
    (`.badge`) "Pronto", "Sem permissão", "Nenhum microfone" ou "Microfone escolhido não encontrado" (aviso/erro com
    contorno e palavra, nunca só cor), uma nota com o caminho e, sem permissão, "Abrir configurações de
    privacidade"; a lista customizável "Microfone em uso" (o mesmo `<select>` com `selectedcontent` e o chevron) com
    "Padrão do sistema" e os microfones pelo nome; durante o teste, o **medidor** (`.meter`): trilho de 8 px
    `--ts-border` em pílula, preenchimento `--ts-accent-fill` que cresce da esquerda por `transform: scaleX()` (o
    nível × 6, como o medidor da pílula), com transição de `--ts-duration-enter`, parada no movimento reduzido; ao lado, os
    segundos que faltam e "Parar". O medidor e a contagem ficam escondidos do leitor de tela; o resultado ("Ouvimos
    você…", "Não ouvimos nada…", "Teste interrompido pelo ditado", falhas do microfone) vai numa região
    `role="status"`. Configurações › Ditado não lista mais o microfone: uma nota aponta para o Início.
  - **"Configuração"** (rótulo de grupo) com quatro cards 2 × 2 (`.card-button.setup-card`, padding 12 × 16 px desde
    14/dez/2026), todos da mesma altura por linha
    (`grid-auto-rows: 1fr`, polimento de 14/dez/2026), com o selo centrado na altura do card; cada um um **botão** com ícone,
    título, nota e um selo (`.badge`, contorno e palavra, nunca só cor): **Chave da Groq** (`key-round`; nota = o
    estado da chave — "Salva no app", "Vinda do .env…", "Falta a chave da Groq", "A chave salva não pôde ser
    lida…"; selo "Pronta" ou "Falta") → Configurações › Geral no campo da chave; **Histórico**
    (`rotate-ccw-clock`; nota = a retenção do `history:stats`; selo "Ligado", "Desligado" ou "Indisponível") →
    Configurações › Histórico; **Pontuação por voz** (`pilcrow`; nota "Vírgula, ponto e nova linha") e **Legenda ao
    vivo** (`captions`; nota "Texto aparece enquanto você fala"), lidos do `settings:get` (selos "Ligada"/"Desligada"
    e "Ligada"/"Opcional"; com reinício pendente a nota diz "Vale depois de reiniciar", porque o valor mostrado é o
    salvo). Títulos e notas curtos (`home.voiceCommandsTitle`, `home.liveCaptionTitle`; o rótulo do interruptor em
    Configurações › Ditado continua "Comandos de pontuação") → Configurações › Ditado, no
    interruptor. Nome acessível = título + selo; a nota é a descrição. "Seu uso" e "Ditados recentes" ficam
    embaixo, como antes.
  - **Selo de estado ao vivo** (`#status-chip`, um só, `role="status"` + `aria-live="polite"`), no canto direito da
    linha do título de toda seção — desde 14/dez/2026 o `.badge` único (abaixo), só a posição é dele: "Pronto"
    (tom `ok`: ponto e palavra em `--ts-accent` desde o polimento de 14/dez/2026 — antes cinza, parecia desligado;
    `--ts-accent` sobre `--ts-bg` é par testado, ≥ 4,5:1 em todo acento e nos dois temas), "Ouvindo" (tom
    `recording`: palavra em `--ts-text`, ponto `--ts-recording`),
    "Colado" com o `check` em `--ts-accent` por 4 s depois de um ditado colado, "Falta a chave" (`--ts-notice`,
    triângulo) e "Tecla com problema" (`--ts-error`, triângulo). Só muda (e só fala) quando o estado muda. "Colado"
    vem do `history:changed` `saved`: a janela lê o `status` da entrada mais nova (nunca o texto) e só o mostra se
    for `inserted` — **com o histórico desligado ele não aparece**. Não há "Transcrevendo" nem
    erro do ditado: a janela não recebe esses estados (moram na sessão). Verde = o acento: não há token de
    sucesso, e o verde de `--ts-notice` aqui quer dizer aviso.
  - **Card do provedor** no pé da barra lateral (`.sidebar-status`), depois de Configurações: "Groq · nuvem" e o
    selo "Pronto" ou "Falta a chave" (o `.badge` com ponto, desde 14/dez/2026); some no trilho de ícones. Desde 14/dez/2026 (spec `microfone-e-atalho`,
    FR-UI-98), uma última linha no mesmo card, em 12 px `--ts-text-muted` (`.sidebar-version`): "Versão 0.1.2" e,
    com o app não empacotado (`npm run dev`), "Versão 0.1.2 · desenvolvimento"; some junto no trilho.
  - **Histórico em mestre-detalhe** com a janela a partir de 900 px de largura (`matchMedia`) e entradas na tela: o
    script põe `data-split` na seção, o corpo deixa de rolar e as duas colunas (2fr / 3fr) rolam cada uma. À
    esquerda, cada linha é um **botão** (`.card-button.entry-pick`, o mesmo card clicável de "Configuração") com
    hora, duração, aviso de colagem e duas linhas do texto;
    a escolhida tem a borda de 2 px `--ts-accent-fill`, `aria-current="true"` e é a única parada de `Tab` da lista (as outras
    têm `tabindex="-1"`), para o `Tab` seguinte chegar a "Copiar" do detalhe. À direita, o dia como título e a
    entrada inteira, com "Copiar" e "Apagar" (que pede confirmação, como antes). Setas ↑/↓ movem o foco e a
    escolha entre as linhas; a entrada que sai (apagada, expirada, fora da busca) passa a escolha para a que ficou
    no lugar — a mesma regra do foco depois de "Apagar". Abaixo de 900 px, ou sem entradas, as duas camadas viram
    `display: contents` e o Histórico é o de antes. Busca, "Apagar tudo", "Carregar mais", carregando/falha e a
    retenção não mudaram.
- **Redesign de 14/dez/2026 — fases 2 e 3 do brief do Victor** (identidade e telas; sem canal IPC, campo de
  `config.json`, token nem dependência novos). Os itens acima já descrevem o resultado; aqui, os componentes únicos
  que ele deixou, para nenhuma tela criar outro:
  - **Selo único (`.badge`)** — no lugar de `.status-chip`, `.entry-status` e dos selos dos cards: contorno de 1 px,
    raio `--ts-radius-pill`, 20 px de altura mínima, 12 px / 500, a palavra sempre escrita. Tons por `data-tone`:
    nenhum (neutro, `--ts-text-muted` e borda `--ts-border-strong`), `ok` (`--ts-accent`), `recording` (`--ts-text`
    com ponto `--ts-recording`), `warning` (`--ts-notice`) e `error` (`--ts-error`); ponto opcional (`data-dot`,
    8 px na cor do texto) ou glifo de 12 px antes da palavra. Usos: o selo do cabeçalho, o do provedor, os de
    "Configuração", Microfone e Permissões, e o aviso de colagem das entradas ("Não colado…" em aviso, "A colagem
    falhou" em erro, com o triângulo), que pode quebrar linha numa linha estreita em vez de vazar.
  - **Card clicável único (`.card-button`)** — os cards de "Configuração" e as linhas do Histórico em
    mestre-detalhe: fundo `--ts-card`, borda `--ts-border`, raio `--ts-radius-md`, padding 12 × 16 px, `--ts-hover`
    no hover, o anel de foco, e o escolhido (`aria-current="true"`) com a borda dupla `--ts-accent-fill`. Só o
    arranjo interno é de cada um.
  - **Confirmação única** — as duas faixas de perigo (`.banner-danger`: "Apagar tudo" e encurtar a retenção) abrem
    pelo mesmo `openConfirm`, com o foco em "Cancelar"; o "Apagar" que pergunta na linha (entrada do Histórico,
    termo do Dicionário) vem de um só `confirmControls`.
  - **Estado vazio com o mascote (`.empty-state`)** — só na lista de fato vazia: Histórico sem nenhum ditado e sem
    busca ("Ainda não há transcrições." / "Segure {tecla} e comece a falar.", com o nome da tecla) e Dicionário sem
    termos ("Seu jeito de falar, suas palavras." / o exemplo de antes). O mascote `pronto` em 64 px, `alt=""`,
    título em 15 px / 600 e a linha em `--ts-text-muted`, no quadro tracejado das frases de estado. Busca sem
    resultado, carregando, falha, desligado, indisponível e "Ditados recentes" do Início continuam com a frase; o
    mascote nunca aparece em cada entrada.
  - **Barras de rolagem discretas** — barra lateral, corpos das seções, sub-páginas e as duas colunas do Histórico:
    `scrollbar-width: thin` e `scrollbar-color: var(--ts-border-strong) transparent`.
  - **Configurações padronizadas** — toda preferência de ligar e desligar é interruptor (`role="switch"`; "Sons" era
    caixa de seleção); a resposta de uma ação sai na linha `role="status"` do card com `data-tone`: `ok` em
    `--ts-accent` ("Chave salva", "Chave removida", "Preferências salvas", "Salvo…", "Ouvimos você…"), `error` em
    `--ts-error`; o primeiro passo de uma ação destrutiva é contorno ("Remover chave", "Apagar tudo") e só o botão
    que confirma é destrutivo.
  - **Fica para depois** (decisão do Victor sobre o brief): Toast global, Tooltip próprio (o trilho usa o `title`
    nativo), Dialog modal, Tabs e Dropdown genéricos.
- **Destaque nunca só por cor:** card em aviso ou em erro ganha a **borda**, o **glifo** — o triângulo de
  alerta, a mesma forma do erro da pílula, em SVG inline (`src/renderer/main-window/index.html:84`, `:92`) — e
  o **texto** do estado na cor do destaque: `--ts-notice` no aviso, `--ts-error` no erro
  (`main-window.css:216-256`).

**Histórico e Início** (spec [`historico`](spec/features/historico.md) §7, FR-HIST-22…26; 18/out/2026). O texto
ditado entra sempre por `textContent`, nunca `innerHTML` (ele pode conter qualquer coisa).

- **Entrada** (`.entry`): bloco de fundo `--ts-card` (no Início, `--ts-bg`, dentro do card), borda 1 px
  `--ts-border`, raio `--ts-radius-md`. Em cima, a linha de metadados em 13 px `--ts-text-muted` com algarismos
  tabulares — no Histórico, hora e duração ("14:32", "0:12"); no Início, dia e hora ("Hoje", "14:32") — e, quando
  a colagem não aconteceu, o aviso com o triângulo de alerta e o texto, no `.badge` desde 14/dez/2026: "Não colado
  — o texto ficou no clipboard" em `--ts-notice` ou "A colagem falhou" em `--ts-error` (forma + texto, nunca só cor). À direita, botões
  fantasma pequenos (32 px) com ícone Lucide e rótulo: **"Copiar"** (`copy`) e, no Histórico, **"Apagar"**
  (`trash`); o nome acessível inclui o dia e a hora ("Copiar ditado — Hoje, 14:32"). Embaixo, o texto inteiro
  (Histórico) ou as duas primeiras linhas (Início), quebrando palavras longas.
- **"Copiado":** o botão troca por alguns segundos para o `check` e "Copiado", em `--ts-accent`, e a região
  `aria-live` da janela anuncia "Copiado". **"Apagar" de uma entrada pede confirmação** desde 10/dez/2026
  (revisão de UX aprovada pelo Victor; antes não pedia, D6 da spec `historico`), no mesmo padrão de "Apagar tudo",
  sem faixa: o botão dá lugar a "Cancelar" (fantasma, com o foco) e "Apagar" (destrutivo, com o nome acessível
  "Apagar ditado — Hoje, 14:32"); "Cancelar" ou `Esc` desfazem e devolvem o foco a "Apagar"; abrir outra entrada
  fecha a anterior. Apagado, anuncia "Ditado apagado".
- **Tela Histórico:** faixa de aviso no topo (borda e texto `--ts-notice`, triângulo) quando houve gravação que
  falhou desde que o app abriu ("1 ditado não foi guardado no histórico desde que o app abriu"); barra com a
  **busca** (campo com a lupa da Lucide dentro, à esquerda; rótulo e dica "Buscar no histórico") e **"Apagar
  tudo"** (contorno, com `trash`); os grupos por dia, com o rótulo ("Hoje", "Ontem", "1 de outubro", "30 de
  dezembro de 2025") em 13 px / 600 `--ts-text-muted`; "Carregar mais" (contorno, centralizado) quando há próxima
  página; no rodapé, a retenção ("Guardando os ditados dos últimos 30 dias"). **"Apagar tudo"** pede confirmação
  na própria tela, em dois passos como "Remover chave": aparece a faixa de borda `--ts-error` com "Apagar todo o
  histórico? Isso não pode ser desfeito.", "Cancelar" (fantasma, com o foco) e "Apagar tudo" (destrutivo); `Esc`
  desfaz.
- **Estados sem lista** (frase em `--ts-text-muted`, centralizada, num quadro de borda tracejada
  `--ts-border-strong`): "Carregando o histórico…" (enquanto não há lista na tela), "Não foi possível carregar o
  histórico" com o botão **"Tentar de novo"** (contorno, centralizado; o foco vai para o título e a lista recarrega
  — antes a falha só era anunciada ao leitor de tela), a lista vazia (sem busca nem "Apagar tudo"; desde 14/dez/2026 o
  estado vazio com o mascote, "Ainda não há transcrições." — no lugar de "Nenhum ditado guardado ainda", que ficou
  só em "Ditados recentes"), "Nenhum ditado com esse
  termo" (a busca continua), "O histórico está desligado — nada é guardado. Ligue em Configurações" (com o botão
  "Abrir Configurações") e "Histórico indisponível — o ditado continua funcionando".
- **Início · "Seu uso":** quatro blocos (`.stat`, fundo `--ts-bg`, borda `--ts-border`, raio `--ts-radius-md`)
  em **quatro colunas iguais**; com o card abaixo de 600 px (janela estreita ou texto grande; container query),
  **2 × 2** — nunca um bloco sozinho numa linha: **Palavras** (`whole-word`), **Ditados** (`mic`), **Tempo falando** (`clock`) — cada um
  com o valor de **Hoje**, em `--ts-accent`, e o de **Todo o histórico**, em `--ts-text`, 18 px / 600 tabulares,
  com o rótulo em 12 px embaixo — e **Palavras/min** (`gauge`; era "Média de palavras por minuto"), um valor só, em `--ts-accent`
  ("—" sem dado). Embaixo, a retenção em uso. Só números: nenhum texto ditado.
- **Início · "Ditados recentes":** título e, à direita, "Ver todos" (fantasma, com `arrow-right`), que abre o
  Histórico; os 3 ditados mais recentes como entradas compactas, só com "Copiar". É o **único lugar fora do
  Histórico que mostra texto ditado** — pedido do Victor de 18/out/2026 (§18).
- **Desligado ou indisponível no Início:** "Seu uso" mostra "O histórico está desligado — os ditados recentes e os
  números aparecem quando ele estiver ligado em Configurações" (ou "Histórico indisponível — o ditado continua
  funcionando") no lugar dos blocos, e "Ditados recentes" mostra o aviso da tela Histórico com "Abrir
  Configurações". Com a janela aberta, os dois cards se atualizam a cada ditado (`history:changed`).
- **Salvar ao mudar** (FR-UI-64, 10/dez/2026): Geral, Ditado e Histórico não têm botão "Salvar" — cada controle
  grava no `change` (lista, rádio, caixa, interruptor; no campo de texto ou número, ao sair dele ou com Enter). Só
  "Salvar chave" continua. Vale a resposta do pedido mais recente; falha ao gravar devolve a tela ao valor salvo.
- **Configurações › Histórico:** "Guardar histórico" com três opções de rádio — "Nunca guardar", "Por [N] dias"
  (campo de 96 px, "1 a 3650 dias" ao lado; digitar no campo marca a opção) e "Para sempre" —, a frase "Vale na
  hora, sem reiniciar. Os ditados ficam só neste computador, sem o áudio.", sem a faixa de reinício. Um prazo
  **menor** que o salvo ("Nunca guardar" < dias < "Para sempre") pede confirmação na própria tela antes de gravar
  (FR-UI-68): faixa de perigo com "Os ditados mais antigos que o novo prazo serão apagados agora. Isso não pode ser
  desfeito.", "Cancelar" (com o foco) e "Apagar e salvar"; "Cancelar", `Esc` ou sair da sub-página voltam ao prazo
  salvo sem gravar. Respostas: "Salvo", "Salvo · 12 ditados mais antigos foram apagados" ou "Não foi possível
  salvar — o config.json não pôde ser lido ou gravado"; número fora da faixa → "Escolha de 1 a 3650 dias"
  embaixo, sem enviar.
- **Configurações › Geral · "Tema"** (FR-UI-42, FR-UI-63): no grupo "Sistema", a linha "Tema" com "Seguindo o
  sistema / Claro / Escuro" e o botão "Seguir o sistema" (contorno; desabilitado quando já segue); falha ao gravar
  → "Não foi possível salvar o tema".
- **Configurações › Aparência** (FR-UI-62): grupo "Janela" com "Cor de destaque", "Cantos", "Tamanho do texto" e
  "Densidade"; grupo "Pílula" com "Fundo da pílula" e "Cor do áudio". Cada escolha vale na hora (otimista) e é
  gravada pelo `appearance:set`; falha → a tela volta à aparência em uso e mostra "Não foi possível salvar a
  aparência" (§3.4).

**Seções e estados** (como implementados em 18/out/2026; textos de `mainWindowStrings()`,
`src/main/strings.ts:57-123`, e de `strings.homeHold`/`homeTap`/`homeEsc`, `:20-23`):

| Seção | Estado | O que aparece |
| --- | --- | --- |
| Início | pronto | Título "Bom dia"/"Boa tarde"/"Boa noite" e a linha curta "Suas palavras, seu ritmo." (14/dez/2026). Card **"Pronto para ditar"**: o mascote `pronto` (64 px), o estado com o `check`, a tecla de ditado num `<kbd>` (ex.: "Ctrl direito") e as três linhas — "Segure {tecla} por {ms} ms ou mais, fale e solte: o texto aparece no cursor.", "Toque rápido em {tecla}: grava com as mãos livres até o próximo toque." e "Esc cancela a gravação.", com "Testar microfone" e "Trocar atalho". Card **Microfone**: o estado ("Pronto", "Sem permissão", "Nenhum microfone", "Microfone escolhido não encontrado — usando o padrão") e a lista para escolher o microfone. **"Configuração"**: Chave da Groq ("Salva no app" ou "Vinda do .env de desenvolvimento", selo "Pronta"), Histórico, Pontuação por voz e Legenda ao vivo com seus selos, os quatro da mesma altura. Selo do cabeçalho: "Pronto", em `--ts-accent` |
| Início | ouvindo | O card passa a "Ouvindo…" e o selo do cabeçalho a "Ouvindo" enquanto a sessão grava; voltam sozinhos, sem reabrir a janela. Depois de um ditado colado (com o histórico ligado), o selo mostra "Colado" por 4 s |
| Início | sem chave | Card em aviso: "Falta a chave da Groq" e o botão **"Configurar chave"**, que abre Configurações com o foco no campo da chave. Card "Chave da Groq" de "Configuração" com o selo "Falta"; selo do cabeçalho e card da barra lateral "Falta a chave" |
| Início | chave ilegível | Como "sem chave", com "A chave salva não pôde ser lida — salve de novo" como nota do card "Chave da Groq" |
| Início | tecla indisponível | Card em erro: "A tecla de ditado não está funcionando — reinicie o app"; selo do cabeçalho "Tecla com problema". Precedência tecla indisponível → ouvindo → falta a chave → (colado) → pronto (`renderStatus` e `renderChip` em `src/renderer/main-window/main-window.ts`) |
| Início | com histórico | Cards **"Seu uso"** (palavras, ditados e tempo falando de hoje e de todo o histórico; "Palavras/min") e **"Ditados recentes"** (3 mais recentes com "Copiar" e "Ver todos") — FR-UI-15, FR-HIST-22…26 |
| Início | sem ditados guardados | "Seu uso" com zeros e "—" na média; "Ditados recentes": "Nenhum ditado guardado ainda", sem "Ver todos" |
| Início | histórico desligado · indisponível | Os dois cards com o aviso no lugar dos números e da lista; "Abrir Configurações" no de recentes quando desligado |
| Histórico | lista | Busca, "Apagar tudo", grupos por dia, "Copiar"/"Apagar" por entrada, "Carregar mais", retenção no rodapé; com a janela a partir de 900 px (14/dez/2026), a lista à esquerda e o ditado escolhido inteiro à direita, com "Copiar" e "Apagar" |
| Histórico | vazio · sem resultado · desligado · indisponível | Vazio: o mascote, "Ainda não há transcrições." e "Segure {tecla} e comece a falar." (14/dez/2026); os outros, as frases do bloco acima — nunca uma lista vazia sem explicação (FR-HIST-11) |
| Histórico | confirmar "Apagar tudo" · falhas de gravação | Faixa de confirmação em dois passos; faixa de aviso com o número de ditados não guardados |
| Histórico | carregando · falha ao carregar | "Carregando o histórico…" enquanto não há lista; "Não foi possível carregar o histórico" com "Tentar de novo" (10/dez/2026) |
| Histórico | confirmar "Apagar" de uma entrada | "Cancelar" (com o foco) e "Apagar" destrutivo no lugar do botão; `Esc` desfaz (10/dez/2026) |
| Dicionário (spec `dicionario-pessoal`, 14/dez/2026) | lista | Ajuda no topo ("Ensine o app a escrever nomes e termos do seu jeito… Os termos também vão para a Groq, junto com o áudio…", D8); formulário com "Quando ouvir" e "Escrever" lado a lado (empilhados abaixo de 600 px), 60 caracteres cada, e "Adicionar" (botão primário; Enter num campo também adiciona); contador "N termos"; tabela de duas colunas com cabeçalho e "Apagar" (ícone `trash` + texto) por linha, o mais novo em cima (FR-VOCAB-02…05) |
| Dicionário | carregando · vazio · indisponível | "Carregando o dicionário…" só depois de 200 ms sem resposta; vazio: o mascote, "Seu jeito de falar, suas palavras." e "Nenhum termo ainda. Ex.: quando ouvir "vê esse code", escrever "VS Code"." (14/dez/2026), com "0 termos"; "Dicionário indisponível — o ditado continua funcionando", com o formulário desabilitado (FR-VOCAB-04, 11) |
| Dicionário | campo inválido · repetido · limite | Mensagem embaixo do campo apontado, com `aria-invalid` e o foco nele: "Use de 1 a 60 caracteres: só letras, números, espaços e hífens" ("Quando ouvir") ou "Use de 1 a 60 caracteres, sem quebra de linha" ("Escrever"); "Já existe um termo para essa forma"; com 200 termos, formulário desabilitado e "Limite de 200 termos — apague um para adicionar outro" (FR-VOCAB-06…08) |
| Dicionário | adicionado · confirmar "Apagar" · apagado · falha | Linha nova em cima, campos limpos, foco em "Quando ouvir" e "Termo adicionado" anunciado; "Apagar" vira "Cancelar" (com o foco) + "Apagar" destrutivo, `Esc` desfaz — o mesmo padrão do Histórico; depois de apagar, foco na linha seguinte (ou na anterior, ou no campo) e "Termo apagado"; falha → "Não foi possível concluir — tente de novo" em `role="status"`, a tabela como estava (FR-VOCAB-09, 10, 12) |
| Configurações · chave | `stored` · `env` · `none` · `unreadable` | Card "Chave da Groq": "Estado: …" com o mesmo texto do Início; campo de senha "Chave da Groq", sem preenchimento automático nem corretor; "Salvar chave"; a ajuda "A chave fica cifrada neste computador e só é usada para falar com a Groq."; "Remover chave" só quando o estado é `stored` |
| Configurações · chave | salvando · salvo · erro | Campo e botão desabilitados enquanto salva; depois, "Chave salva" ou a mensagem do erro — "Chave em formato inválido — confira se colou a chave inteira", "Este computador não permite guardar a chave com segurança" ou "Não foi possível salvar a chave" —, em `role="status"`. O campo é limpo depois de toda resposta, sucesso ou erro (`src/renderer/main-window/main-window.ts:188-206`) |
| Configurações · chave | confirmar remoção | "Remover chave" vira "Confirmar remoção" + "Cancelar", na própria tela, sem diálogo nativo; o foco vai para "Cancelar"; `Esc` desfaz a confirmação; depois, "Chave removida" (`src/renderer/main-window/main-window.ts:208-251`) |
| Configurações › Ditado | sem mudanças | Card com os nove campos e os valores do disco: "Tecla de ditado" (lista das 16 teclas pelo nome), "Tempo para segurar (ms)" (dica "200 a 1500"), "Duração máxima da gravação (s)" (dica "10 a 300"), "Idioma (código de duas letras)", "Modelo de transcrição", "Posição da pílula" ("Embaixo, no centro" · "Em cima, no centro"), "Sons" e, desde 13/dez/2026 (spec `pontuacao-por-voz` FR-DICT-30), o interruptor "Comandos de pontuação" (o mesmo desenho de "Iniciar com o Windows", desligado por padrão) com a linha de ajuda "Diga "vírgula", "ponto final", "nova linha"… e o sinal entra no lugar da palavra. Só em português." embaixo; desde 13/dez/2026 (spec `legenda-ao-vivo` FR-DICT-57) o interruptor "Legenda ao vivo" (mesmo desenho, desligado por padrão, vale depois de reiniciar) com a ajuda "Mostra na pílula o que você está falando, nos primeiros 30 segundos. Envia trechos extras do áudio à Groq, com a sua chave."; no lugar do microfone, a nota "O microfone se escolhe e se testa no Início." (desde 14/dez/2026, spec `microfone-e-atalho`); sem botão — cada campo grava no `change` |
| Configurações › Ditado | campo inválido | O campo apontado pelo main fica marcado (`aria-invalid`), com "Valor fora do permitido" embaixo; o foco fica onde a pessoa está; nada gravado |
| Configurações › Ditado | salvo · reinício pendente | "Preferências salvas"; enquanto o disco difere do que o app usa, a faixa "As mudanças valem depois de reiniciar o app" com "Reiniciar agora" |
| Configurações › Ditado | falha ao gravar | "Não foi possível salvar as configurações"; a tela volta aos valores salvos e o arquivo anterior fica intacto |
| Configurações › Geral · início com o sistema | ligado · desligado · falha | Grupo "Sistema", linha com o interruptor "Iniciar com o Windows" no estado real do sistema; vale na hora, sem a faixa de reinício; falha → "Não foi possível mudar o início automático" e o interruptor volta ao estado real |
| Configurações › Geral · início com o sistema | em desenvolvimento | Interruptor desabilitado, com "Disponível no app instalado" |
| Configurações › Histórico | salvo · salvando · falha · inválido · confirmar encurtar | "Guardar histórico" (FR-UI-38): as três opções, gravadas no `change`, vale na hora; prazo menor pede "Apagar e salvar" ou "Cancelar" antes (FR-UI-68) |
| Configurações › Geral · tema | seguindo o sistema · claro · escuro · falha | Linha "Tema" com o tema em uso e "Seguir o sistema" (FR-UI-42, FR-UI-63) |
| Início · card "Atualização" (spec `atualizacao-automatica` §7) | escondido · disponível · baixando · pronta · esperando o ditado · fechando · erro de download/instalação | No topo do Início, só com algo a oferecer: título ("Versão X disponível", "Baixando a versão X…", "Versão X pronta para instalar", "Atualiza assim que o ditado terminar"), linha de apoio ("Você está na 0.2.0.", "N%"), "Pular esta versão" (botão fantasma) e o botão principal ("Baixar e instalar", "Abrir página de download" no macOS, "Reiniciar e atualizar", "Tentar de novo"); barra `<progress>` (papel `progressbar`) só no download, nas cores `--ts-secondary-fill`/`--ts-accent-fill`; erro com borda `--ts-error`. "Pronta para instalar" é anunciada uma vez na região viva. Falha da procura automática nunca aparece aqui; nada abre janela nem rouba o foco |
| Configurações › Geral · atualização | desenvolvimento · versão · procurando · mais recente · pulada · disponível · baixando · pronta · erro | No card "Sistema": linha "Atualização" com "Versão 0.2.0" (ou "(desenvolvimento)", sem botões, sem empacotar) e o estado depois de " · ", com "Procurar agora" (desabilitado enquanto procura), os mesmos botões do card ou "Tentar de novo" (texto em `--ts-error`); interruptor "Procurar atualizações automaticamente" (ligado por padrão, desabilitado sem empacotar) com a ajuda "Consulta a página de versões do Touch Speaker no GitHub. Nada seu é enviado." |
| Barra lateral · selo de versão nova (spec `atualizacao-automatica` §19.3, D19, 14/dez/2026) | escondido · versão não vista | Ponto de 8 px em `--ts-accent-fill` no item "Configurações" (`.nav-dot`, também no trilho de ícones) e o `.badge` de tom `ok` com ponto "Nova versão" sob a versão, no card do provedor. Some quando a janela visível e em foco mostra o Início com o card ou Configurações › Geral (`update:action` `seen`); o card e a linha de Geral ficam. Nunca só cor: o rodapé escreve "Nova versão" |
| Notificação do sistema (D19) | uma vez por versão | "Nova versão do Touch Speaker" / "A versão X chegou. Clique para ver e atualizar." (Mac: "…ver e baixar."); só da procura automática, nunca durante um ditado; não toma o foco; o clique abre a janela no Início |
| Configurações › Aparência | default · escolhido · falha | Seis linhas com o preset em uso (com amostra de cor nas três de cor) e, quando a cor do áudio vira branca, "Sobre este fundo, o áudio fica branco."; falha → volta à aparência em uso e "Não foi possível salvar a aparência" |
| Guia de primeiros passos (spec `primeira-execucao`, 14/dez/2026) | passo 1 · 2 · 3 (só Mac) · 4 · 5 · 6 · pronto | Ocupa a janela sem a barra lateral nem o selo do cabeçalho, numa coluna de até 600 px: bolinhas de progresso e "Passo n de N" (7 no Mac, 6 no Windows), o título do passo (com o foco) e o conteúdo. 1 "Boas-vindas ao Touch Speaker" com "Começar" e "Pular o guia"; 2 o **mesmo card da chave** de Configurações, mais "Criar uma chave na Groq" (abre `console.groq.com/keys` no navegador, pelo main); 3 o painel de permissões (Acessibilidade e Microfone, cada uma com selo "Concedida"/"Falta"/"Ainda não pedida" e seus botões; "Reabrir o Touch Speaker" quando o macOS só vê a permissão depois de reabrir); 4 o card Microfone e o "Testar microfone" do Início; 5 a tecla num `<kbd>`, o gesto, "Trocar atalho" e "Toque a tecla agora e depois aperte Esc" (✓ quando a gravação começa e termina); 6 um campo de texto da própria janela, com o foco, para o primeiro ditado (✓ no primeiro texto; dica depois de 10 s sem nada); pronto: cada passo "feito" ou "pulado", o gesto e "Concluir". Rodapé: "Voltar", "Pular este passo", "Pular o guia" e "Continuar" (desabilitado até o passo estar feito). O resultado de cada verificação sai numa região `aria-live`, com `check` ou o triângulo de alerta. Os componentes de Configurações e do Início são **movidos** para o passo e voltam ao fechar o guia |
| Início · card "Continuar a configuração" | `onboardingDone: false` | No topo do Início, enquanto o guia não foi concluído nem pulado: "Faltam alguns passos do guia de primeiros passos." com "Continuar", que abre o guia no primeiro passo pendente; se a gravação de "concluído" falhar, o aviso "Não deu para salvar que o guia terminou…" aparece nele |
| Configurações › Geral · guia e permissões | sempre · só Mac | Linha "Guia de primeiros passos" com "Abrir o guia" (abre no passo 1); no Mac, o grupo "Permissões do macOS" com o mesmo painel do passo 3 |
| qualquer | tema claro ou escuro | O do sistema por padrão, trocando sozinho com a janela aberta; ou o escolhido no botão de tema, que fica até "Seguir o sistema" (§12) |

As mensagens de salvar ficam em regiões `role="status"` com `aria-live="polite"`
(`src/renderer/main-window/index.html:143`, `:194`, `:207`), uma por card; em erro, o texto sai em
`--ts-error` (`main-window.css:480-488`).

## 7. Estados de tela

### 7.1 Hoje: Fase 1 e o que a M2 já trouxe

Duas janelas — a pílula, **nunca focável**, e a **janela principal**, aberta pela bandeja (§6.5) — mais o ícone
e o menu da bandeja. Desde 14/dez/2026 há um guia de primeiros passos (§6.5): na primeira execução a janela principal abre sozinha,
uma vez, nele. A configuração tem duas portas: Configurações (a chave da Groq, nove campos do
`config.json` e o início com o Windows) e o próprio `config.json`, aberto pelo menu "Abrir pasta de
configuração". Desde 18/out/2026 o Histórico tem o conteúdo real (§6.5); desde 14/dez/2026 o Dicionário também (spec `dicionario-pessoal`, §6.5).
Quem decide o estado do ditado é o
`SessionController` (`src/main/session.ts`); a pílula só mostra o que recebe por `pill:state`
([`API.md`](API.md#pillstate)), e a janela principal só observa, pelo `app:status`
([`API.md`](API.md#contratos)).

### 7.2 Estados das telas

Os estados da pílula estão abaixo; os da janela principal, no §6.5.

| Estado | Visual | Texto | Saída |
| --- | --- | --- | --- |
| `listening` (segurando) | Selo "Ouvindo" + "Esc cancela" em cima; mascote `ouvindo`, barras do microfone + cronômetro | "Ouvindo…" | Ao soltar → `transcribing` |
| `listening` (mãos livres) | Igual + linha muted | "Ouvindo…" / "toque de novo para terminar" | No próximo toque → `transcribing`; desde 13/dez/2026 também sozinho, 2,5 s depois de a pessoa parar de falar → `transcribing`, ou sem fala nos primeiros 8 s → `notice` "Nada ouvido" (spec `ditado-por-voz` §4.7) |
| `listening` (últimos 30 s) | Cronômetro em `--ts-notice` | "Ouvindo…" / "Termina em 0:30" (texto fixo, sem contagem regressiva) | Aos 5:00 (ou no `maxRecordingMs` do `config.json`) → `transcribing` |
| `listening` com legenda (desde 13/dez/2026, só com `liveCaption`) | Igual + a legenda embaixo, até duas linhas; depois de 30 s, parada e esmaecida | "Ouvindo…" + o texto da prévia | Como os outros `listening`; a legenda segue em `transcribing` (D8) e some com a pílula; não aparece em `notice` nem `error`. Prévia que falha não muda nada na tela (D11) |
| `transcribing` | Selo "Transcrevendo" + 3 pontos `--ts-working` + mascote `transcrevendo` | "Transcrevendo…" | Texto inserido → `notice` "Colado ✓" (desde 14/dez/2026; antes `hidden`); sem fala → `hidden`; falha → `error`; texto só copiado (app elevado ou colagem recusada) → `notice` |
| `notice` (colado, desde 14/dez/2026) | Selo "Pronto" em `--ts-notice`, mascote `colado`, citação do texto colado embaixo | "Colado ✓" + “começo do texto…” | Some após 1,2 s; a tecla nesse meio-tempo começa outro ditado na hora (a sessão já está `idle`) |
| `notice` | Selo "Aviso" + mascote `erro` + glifo de clipboard em `--ts-notice` | "Texto copiado — cole com Ctrl+V" | Some após 4 s + 40 ms por caractere (máx. 10 s) |
| `notice` (cancelado) | Sem selo; mascote `pronto` | "Cancelado" | Some após 600 ms |
| `notice` (nada ouvido, desde 13/dez/2026) | Selo cinza "Silêncio", mascote `sem-som` e linha pontilhada no lugar das barras (desde 14/dez/2026) | "Nada ouvido" | Some após 600 ms; nada foi enviado à Groq |
| `error` | Selo "Erro", mascote `erro`, glifo de alerta e texto em `--ts-error` | Mensagem de [`API.md`](API.md#códigos-de-erro) (tabela abaixo) | Some após 4 s + 40 ms por caractere (máx. 10 s; `messageVisibleMs`) |
| `hidden` | — | — | — |

Valores de cada estado — **os mesmos nos dois temas** desde 10/dez/2026 (D14: superfície grafite `#28292B`, com
as cores do tema escuro dentro dela; bloco `.pill` de `tokens.css`):

| Estado | Claro e escuro |
| --- | --- |
| `listening` | ponto do selo e barras no verde-azulado `#13A89E`; "Ouvindo…" em `#F5F5F5`; selo, "Esc cancela", cronômetro e dica em `#A1A1AA` (desde 14/dez/2026, D15); últimos 30 s: cronômetro em `#A0C480` |
| `transcribing` | ponto do selo e três pontos em Candle `#EFE9D7`; selo em `#A1A1AA` |
| `notice` | ponto, selo e glifo em `#A0C480`, texto em `#F5F5F5`; "Colado ✓" igual, com a citação em `#A1A1AA`; "Nada ouvido": ponto, selo e linha pontilhada em `#A1A1AA` |
| `error` | ponto, selo, glifo e texto em `#F2A494` |

Até 10/dez/2026 a pílula seguia o tema: no escuro, Black Hole com texto Alabaster, muted `#ABA9A5`, aviso Moss
Green e erro `#E08A7A`; no claro, branca com gravação `#0F8A81`, muted e transcrevendo `#65656D`, aviso `#567140`
e erro `#A84A3A`.

Fontes: `src/main/session.ts:274-298` (texto e dica de cada estado), `messageVisibleMs` e `showMessage` (duração), `:55` e
`:115-125` (aviso de 30 s e limite); `src/renderer/pill.ts:214-226` (aplicação na tela).

Mensagens de erro e aviso na pílula (`src/main/strings.ts:125-138`):

| Código | Texto |
| --- | --- |
| `no_api_key` | "Falta a chave da Groq — abra o Touch Speaker pela bandeja" (desde 18/out/2026; antes, "… — veja o README"). A pílula continua sem clique: o texto aponta o caminho, não é um link |
| `invalid_api_key` | "Chave da Groq inválida" |
| `rate_limited` | "Limite gratuito da Groq atingido — tente em instantes" |
| `network_error` | "Sem conexão — tente de novo" |
| `provider_error` | "A Groq falhou — tente de novo" |
| `audio_too_large` | "Gravação longa demais" |
| `mic_denied` | "Sem permissão para usar o microfone" |
| `mic_unavailable` | "Microfone indisponível ou em uso" |
| `recorder_failed` | "Falha ao gravar" |
| `paste_blocked` | "Texto copiado — cole com Ctrl+V" (estado `notice`, não erro) |
| `no_speech`, `session_timeout` | Sem texto: silêncio é descartado sem aviso; o limite de tempo encerra e transcreve normalmente |

Cancelar com `Esc` ou com um atalho (Ctrl direito + C) mostra "Cancelado" por 600 ms (estado `notice`, sem ícone
e sem som) e depois leva a `hidden`. Fechar o app durante a gravação vai direto a `hidden`.

## 8. Layout e responsividade

A pílula cresce na horizontal entre 120 e 400 px e, com mensagem longa, quebra em até duas linhas, dentro de
uma janela fixa de 460 × 120 px — 460 × 160 com a legenda ao vivo ligada, §6.1 — (`pill.css`, `.pill` e `.label`; `src/main/pill-window.ts:7-12`). Funciona com
escala de tela de 100% a 200% (o Electron entrega pixels lógicos); a mensagem mais longa (`mic_denied` no macOS,
~490 px) cabe em duas linhas de 304 px — medido no Chromium do Electron com a Inter embutida; confere-se no Mac
(roteiro VDM).
Acima de duas linhas, o rótulo termina em reticências. Com duas
telas, aparece na tela da janela em foco no Windows, e na do mouse no macOS (§6.1). A pílula não tem breakpoint.

A janela principal abre com 960 × 640 px lógicos e não fica menor que 760 × 520 (`src/main/main-window.ts:18-21`).
A barra lateral tem 256 px, ou o trilho de ícones quando recolhida (§6.5); o conteúdo rola na vertical, abaixo do
cabeçalho fixo da seção, que fica fora da rolagem (`main-window.css:283-332`). Um único
breakpoint, em 860 px de largura, põe a sub-navegação de Configurações numa linha, os rótulos acima dos campos, reduz o padding
e faz a janela que abre estreita começar com a barra lateral recolhida
(`main-window.css:358-380`). Com duas telas, abre na tela onde está o mouse; o layout é o mesmo. Escala de 100%
a 200% no tamanho mínimo, sem rolagem horizontal nem texto cortado na barra lateral, é a meta da spec,
conferida no roteiro (VJ18).

## 9. Navegação e rotas

A navegação existe só na **janela principal**: a barra lateral com Início, Histórico, Dicionário e, separado embaixo, Configurações. Escolher um item, com mouse ou teclado, troca a seção **na
mesma página** — a URL não muda — e marca o item atual com `aria-current="page"`
(`src/renderer/main-window/main-window.ts:110-118`). A janela abre em Início, ou no guia de primeiros passos na primeira
execução (`#onboarding`; `#onboarding-resume` na retomada, §6.5). Histórico mostra a lista da spec [`historico`](spec/features/historico.md) (desde 18/out/2026);
Dicionário mostra os termos e o formulário da spec [`dicionario-pessoal`](spec/features/dicionario-pessoal.md) (desde 14/dez/2026; até então, "em breve"). No Início, "Configurar chave" leva
a Configurações, "Ver todos" leva ao Histórico e o aviso de histórico desligado tem "Abrir Configurações"; no
Histórico, o estado desligado também. O botão de tema e o da barra lateral, no topo dela, não navegam: um troca o tema, o outro recolhe ou abre a barra. Não há rotas: navegar para outro endereço e abrir janela nova
são negados em todo `webContents` (`src/main/index.ts:131-134`).

A pílula não recebe clique nem teclado; fora da janela principal, a única interação com a interface é o menu
da bandeja.

### Por papel

Não se aplica: há um único usuário, sem papéis, até a Fase 4 (contas — FR-ACC-01, PLANEJADO).

### Menus

Um só, o menu da bandeja (§6.3): estado (só com problema), microfone, separador, ações do problema, "Abrir
Touch Speaker", "Abrir pasta de configuração", "Sair". A janela principal não tem menu (`setMenu(null)`, `src/main/main-window.ts:100`).

## 10. Idioma, número e data

- O texto da interface é **pt-BR**, centralizado em `src/main/strings.ts`; a pílula e a janela principal
  declaram `<html lang="pt-BR">` (`src/renderer/pill.html:2`, `src/renderer/main-window/index.html:2`). Não há
  camada de tradução; `strings.ts` está pronto para recebê-la.
- Cronômetro em `m:ss`, a partir de `0:00`, atualizado a cada 250 ms, com `tabular-nums`
  (`src/renderer/pill.ts:193-210`, `pill.css:68`).
- Aviso de fim: "Termina em 0:30" (`src/main/strings.ts:10`).
- Nenhuma data aparece na interface. Na janela principal, os números são o tempo de segurar em uso ("… por
  500 ms ou mais …"), as faixas dos campos ("200 a 1500", "10 a 300") e os próprios valores dos campos, sem
  separador de milhar; a duração máxima aparece em segundos, embora o `config.json` a guarde em ms.

### Escrita (voz da interface)

- pt-BR, curto, verbo no gerúndio para estados ("Ouvindo…", "Transcrevendo…").
- Erro diz o que aconteceu e, quando houver, o que fazer ("Sem conexão — tente de novo").
- Nunca culpar a pessoa; nunca mostrar código técnico na interface.

## 11. Ícones

| Fonte | Como carrega | Onde aparece |
| --- | --- | --- |
| SVG inline próprio | O triângulo de alerta de 16 px, escrito em `src/renderer/main-window/index.html` (card `#home-state-card`; e o `<template id="icon-alert">`, clonado no selo de estado e nos avisos das entradas) | Janela principal, card "Pronto para ditar" e selo de estado em aviso ou erro (no estado pronto, o `check` da Lucide, abaixo) |
| SVG inline próprio | Dois glifos de 16 px escritos em `src/renderer/pill.html` (triângulo de alerta; prancheta) | Pílula, estados `error` e `notice`, ao lado do mascote |
| PNG do Victor | O mascote Teclinha, `src/renderer/mascot/*.png` (`pronto`, `ouvindo`, `transcrevendo`, `colado` em 64 e 128 px; `icone` em 32/48/64), reduzidos das imagens dele (§14) | Barra lateral (`icone@2x.png`), card "Pronto para ditar", estados vazios, pílula e ícone da janela |
| SVG próprio | O mascote em grade, `src/renderer/mascot/{sem-som,erro}.svg` (gerados por `scripts/make-icons.mjs`) | Pílula e card "Pronto para ditar" nos dois estados que as imagens do Victor não têm (§6.1, §6.5) |
| **Lucide 1.52.0** (licença ISC), SVG inline | Vinte e um ícones de 16 px em `src/renderer/main-window/index.html` — quatro na barra lateral e, desde 18/out/2026, os do botão de tema, desde 12/dez/2026 os do botão da barra lateral, do Histórico, do Início e das listas (tabela abaixo); os que o script clona ficam em `<template>` no mesmo arquivo | Barra lateral, Histórico, Início e Configurações da janela principal |
| Desenho em código | O mascote, das grades de `src/main/mascot.ts` (`src/main/icon-bitmap.ts`) | Ícone da bandeja (16 px) |

**Lucide.** É a biblioteca de ícones que o shadcn/ui usa, com licença ISC. Entrou em 18/out/2026, a pedido do
Victor, junto com o estilo shadcn da janela principal (§6.5). Os ícones estão **vendorizados**: copiados do
repositório oficial na tag [`1.52.0`](https://github.com/lucide-icons/lucide/tree/1.52.0/icons) (lançada em
04/out/2026), sem dependência npm, sem fonte de ícones e sem requisição de rede (a CSP continua `'self'`).

| Item | Ícone Lucide | Arquivo de origem na tag 1.52.0 (SHA-256) |
| --- | --- | --- |
| Início | `house` | `icons/house.svg` (`28216c479005731ef5e382e7d8627eda2b129b019eb1f3d9de9f5915576d448e`) |
| Histórico | `rotate-ccw-clock` — nessa tag, `history` é um alias obsoleto dele | `icons/rotate-ccw-clock.svg` (`a98ff758157910b9fc9d42d5d5dc80c2f4e037afa5f8ea4dee5f5649f03d438d`) |
| Dicionário | `book-open` | `icons/book-open.svg` (`9b9bed0ff057283d5c5c5a1c71f8d3e927db26a56639603a92fdf7b25961510e`) |
| Configurações | `settings` | `icons/settings.svg` (`0ae27fd0f81999229e3127ac96c5b32edfea448e291d509e76212b917551d66b`) |
| Botão de tema, claro (18/out/2026) | `sun` | `icons/sun.svg` (`a3955c8b0425fcc5c9ba12d2bdd77fe53b2cd5dd05e7742a56f342e996fb2ef8`) |
| Botão de tema, escuro | `moon` (F) | `icons/moon.svg` (`205b959e940d5841f0ce1d09c933153da9d9c94130a54d5cc0c68c2af1d403da`) |
| "Copiar" (Histórico e Início) | `copy` | `icons/copy.svg` (`ea80e566c7a12628a447cb53179b19aea4f60b9143e2becd0d0f20bf260e5718`) |
| "Apagar" e "Apagar tudo" e, desde 14/dez/2026, o "Apagar" de cada termo do Dicionário (o mesmo `<template>`, nenhum ícone novo) | `trash` (F) — na 1.52.0 não existe mais `trash-2` | `icons/trash.svg` (`27299f69ad7c6272be64b1b8e2d48cbd6dcf0ef0d4f92827a1affa945c91700e`) |
| Busca do Histórico | `search` (F) | `icons/search.svg` (`283d371c2e433817bb9c0c8310caa6c77fa4177c0f4f1168d9c83b97af7389dc`) |
| "Copiado", opção escolhida das listas, o card "Pronto para ditar" pronto e, desde 14/dez/2026, o "Colado" do selo de estado | `check` (F) | `icons/check.svg` (`7f33acc9a77a61659531044525fc008edebe215bf4dcf1c789c8674ad3277db0`) |
| "Ver todos" | `arrow-right` (F) | `icons/arrow-right.svg` (`288397fdb73bb4f783cf9eabb726ff47357df1d4e3f1201dd748090579f108b9`) |
| "Seu uso": Palavras | `whole-word` | `icons/whole-word.svg` (`765a70faebbdb145e029040ec777d58e8ce7536fc2db395d91822421ce55ebe4`) |
| "Seu uso": Ditados e, desde 14/dez/2026, o card "Pronto para ditar" | `mic` | `icons/mic.svg` (`9b940cd735d1ffa270ba670c4e677d9a09400f3fa81d6b3f405b12a3b67a59a8`) |
| "Seu uso": Tempo falando | `clock` (F) | `icons/clock.svg` (`e9d3e3acf4d1c280fcf8092293439dc0a4756a908ceb859de144b12451cd1cb9`) |
| "Seu uso": Palavras/min (era "Média de palavras por minuto" até 10/dez/2026) | `gauge` | `icons/gauge.svg` (`d7710543a5085c5a61d0bbac1da8b89ef28e541b38ed739357991dff33d475b5`) |
| Gatilho das listas suspensas e, desde 14/dez/2026, os cards de "Configuração" do Início (girado para a direita por CSS, `path` intacto) | `chevron-down` (F) | `icons/chevron-down.svg` (`66ea878e72ed3488bb3b464c39dfdccee8d1f78e560dccea40e5e12da0e87e87`) |
| Botão da barra lateral, aberta: "Recolher barra lateral" (12/dez/2026) | `panel-left-close` | `icons/panel-left-close.svg` (`8f5b1fc9255e60f212379e8e315087a2f0a595a639ad2fb25c255dc3295c4e7d`) |
| Botão da barra lateral, recolhida: "Abrir barra lateral" (12/dez/2026) | `menu` | `icons/menu.svg` (`af6491988ac1ba30dc5414f485bc48713e957e1edb0fbef4a0dd8691c3c21598`) |
| Início · "Configuração": Chave da Groq (14/dez/2026); o card Histórico usa o `rotate-ccw-clock` da barra lateral | `key-round` | `icons/key-round.svg` (`f8cdea843754ed360e36b04bf6aa2c2b3610935dd39ffc685a36c4d0a05be248`) |
| Início · "Configuração": Comandos de pontuação (14/dez/2026) | `pilcrow` | `icons/pilcrow.svg` (`23a80c0bba874b7b6c9a8cee0651ea72b189cbe4ae826e6539a3344cfb85b1d8`) |
| Início · "Configuração": Legenda ao vivo (14/dez/2026) | `captions` | `icons/captions.svg` (`37c4e3ed84224b7d07ee6f5b0f51cc2c5d17e8bf80f86c48059cdcc747607a55`) |

(F) = na lista dos ícones derivados do Feather, cobertos pela parte MIT do mesmo `LICENSE` (abaixo).

- Os `path` e o `viewBox` 24 × 24 são os do arquivo, sem modificação, e `stroke="currentColor"`,
  `stroke-width="2"`, `fill="none"` e as pontas arredondadas também. Só mudaram `width`/`height` (16) e entraram
  `class`, `aria-hidden="true"` e `focusable="false"`. A cor é a do texto do item (§6.5).
- Licença: o `LICENSE` da mesma tag, sem modificação (SHA-256
  `b495047bd93a9b06913511076f504daba17d5bbeb3e0650f3bb53a4220329c57`), em
  `src/renderer/main-window/LICENSE-lucide.txt`. O `copy-static.mjs` leva o arquivo para `dist/` ao lado da
  página, e o `tokens.test.ts` confere que ele está lá. Os quatro ícones da barra lateral não estão na lista dos
  derivados do Feather; dos que entraram em 18/out/2026, os marcados (F) estão, e a parte MIT (aviso de copyright
  de Cole Bemis e permissão) já vem no mesmo arquivo, sem nada a acrescentar.
- Ícone novo da janela principal sai da Lucide, de uma tag fixa e sem mexer nos `path`, com a versão e a origem
  registradas nesta tabela; fora da janela principal, ícone novo continua desenhado do zero (§18). Nunca ícone do
  Typeless ([ADR-07](DECISIONS.md#adr-07--sala-limpa-em-relação-ao-typeless)).
- Arte de terceiros embutida no app, como a Inter (ADR-12): decisão em
  [ADR-13](DECISIONS.md#adr-13--ícones-lucide-embutidos) (aceita pelo Victor em 10/dez/2026).

Nenhum emoji na interface e nenhum arquivo de imagem além do mascote (§14). A única fonte embutida é a Inter, de
texto (§4).

## 12. Tema

Dois temas, **claro e escuro**, com o mesmo conjunto de tokens semânticos (`tokens.css`; o `tokens.test.ts`
confere a paridade). **O tema do sistema escolhe por padrão.** A decisão D4 de 18/out/2026 ("sem escolha manual")
foi **revista pelo Victor no mesmo dia**: há um botão claro/escuro na janela principal, e a escolha fica no
`config.json` (`theme`: `"system"`, o padrão, `"light"` ou `"dark"`; spec `janela-principal` FR-UI-39…42).

- **Como a escolha vale em tudo:** o main aplica `nativeTheme.themeSource` com o valor do `config.json` ao abrir
  o app, antes de criar qualquer janela, e de novo a cada troca gravada (`src/main/theme-setting.ts`). Com isso o
  `prefers-color-scheme` de **todas** as janelas — a pílula incluída — e a moldura nativa do Windows passam a
  seguir a escolha; a janela principal abre já no tema certo, sem piscar o outro.
- **Troca pelo botão** (janela principal): o script põe `data-theme="light"` ou `"dark"` no `<html>` de forma
  síncrona — os blocos `:root[data-theme='…']` no fim do `tokens.css`, mais específicos que o `:root` e que a
  media query, repetem os valores de cada tema (o TEST-018 confere que não divergem), e o `main-window.css` fixa o
  `color-scheme` do mesmo jeito —, e só depois pede ao main, por `theme:set`, para gravar e aplicar. A revelação:
  `document.startViewTransition`, com a troca do `data-theme` **dentro** do callback, e um círculo que cresce a
  partir do centro do botão até cobrir a janela (`clip-path` no `::view-transition-new(root)`, 500 ms,
  `cubic-bezier(0.4, 0, 0.2, 1)`); a animação padrão de cruzamento fica desligada, as transições de cor dos
  controles ficam desligadas durante a troca (`data-theme-switching`), e cliques no botão são ignorados até a
  revelação acabar. Com "reduzir movimento" ou sem a API, a troca é direta. Se a gravação falhar, a janela volta
  ao tema em uso e o card "Aparência" mostra a falha.
- **"Seguir o sistema"** (Configurações · Aparência) tira o `data-theme` e grava `"system"`: a janela volta a
  acompanhar o modo do Windows sozinha, e o ícone do botão acompanha (sol no claro, lua no escuro).

- **Janelas** seguem o **modo de aplicativo** do Windows (Configurações > Personalização > Cores), que
  o Chromium expõe como `prefers-color-scheme`: tema claro no `:root` de `tokens.css`, escuro na media query.
  Quando o modo muda com o app aberto, as janelas trocam sozinhas, sem reiniciar (FR-DS-03, FR-DS-04). A
  **pílula** recebe a mesma troca, mas desde 10/dez/2026 (D14) a superfície dela é grafite nos dois temas, com as
  cores do escuro dentro, então nada nela muda de cor. No macOS, a aparência do sistema chega pela mesma media query.
- **Janela principal**, seguindo o sistema (decisão Q2 da spec
  [`janela-principal`](spec/features/janela-principal.md), revista em 18/out/2026 com a D4): o
  conteúdo troca pela media query de `tokens.css`; os controles nativos, por `color-scheme: light dark`
  (`main-window.css:12-15`); a moldura nativa do Windows troca sozinha; e o `backgroundColor` da janela é trocado
  no evento `updated` do `nativeTheme` (`src/main/main-window.ts:102`, `:151-154`), tudo sem reabrir a janela e
  sem perder o que a pessoa digitou. A conferência na tela é o VJ21.
- **Ícone da bandeja** segue o **modo do Windows** (barra de tarefas), que pode ser diferente do modo de
  aplicativo no modo "Personalizado" (§6.2) — e **não** segue a escolha do botão de tema: no Windows, o
  `shouldUseDarkColorsForSystemIntegratedUI` lê o sistema e ignora o `themeSource` (no macOS ele é igual ao
  `shouldUseDarkColors`; nota para a spec `distribuicao-windows-macos`, onde o ícone é *template image*). O ícone da janela principal (`windowIcon`) é o ícone do app, o mesmo nos dois modos (§6.2).
- A pílula é opaca (D3) e, desde 10/dez/2026, **grafite `#28292B` nos dois temas** (D14, que revê a D2 — até
  então ela seguia o tema como as janelas). No tema claro a pílula branca sumia sobre páginas brancas; o grafite
  fica em 14,56:1 contra o branco, e o RISK-novo-6 da spec (RISK-020 do SDD) está fechado.
- Alto contraste do Windows (`forced-colors`): o Chromium troca as cores do CSS pelas do sistema; a pílula
  segue legível porque todo estado tem glifo e texto. Fora do escopo da Sálvia; o resultado se anota no roteiro
  V-DS-6.

Desde 12/dez/2026 a cor de destaque (§3.4) vale nos dois temas e em "Seguir o sistema": os temas só apontam para os primitivos do acento, e a troca de tema não mexe na escolha.

## 13. Acessibilidade

Meta: texto ≥ 4,5:1 (WCAG 1.4.3), gráfico e limite de componente ≥ 3:1 (WCAG 1.4.11), nos dois temas e na
pílula, e cor nunca como único sinal. Estado conferido no código em 18/out/2026:

| Tema | Estado | Evidência |
| --- | --- | --- |
| Cor não é o único sinal | Todo estado da pílula tem ícone + texto. Na janela principal, aviso e erro têm **borda + glifo + texto**, e o item atual da barra lateral tem fundo, peso 500 e o texto que passa de secundário a principal, além do `aria-current` | `src/renderer/pill.html:16-27`; `main-window.css:136-140`, `:216-256` |
| Contraste | **Medido e travado por teste**: o `npm test` falha se um par texto/fundo cair abaixo de 4,5:1 ou um par gráfico/fundo (ponto, barras, pontos, anel de foco, limite de campo) abaixo de 3:1, nos dois temas e contra a superfície da pílula. Desde 18/out/2026, também o texto do botão destrutivo da janela principal (`--ts-on-accent` sobre `--ts-error`: 5,67:1 no claro, 6,13:1 no escuro) e, também desde 18/out/2026, os pares sobre `--ts-card` e `--ts-hover`. Menores margens com a paleta de 10/dez/2026 (D13, D14): no claro, `--ts-accent` sobre `--ts-hover` (4,72:1); no escuro, `--ts-text-muted` sobre `--ts-hover` (4,53:1), `--ts-error` sobre `--ts-hover` (4,66:1), `--ts-accent` sobre `--ts-hover` (4,72:1) e, em gráfico, `--ts-border-strong` (3,30:1) e `--ts-focus` (3,36:1) sobre `--ts-card`. Os blocos `:root[data-theme]` e o bloco `.pill` (cores do escuro nos dois temas) também são conferidos: o teste falha se divergirem | `src/test/tokens.test.ts`, `src/shared/contrast.ts`; pares na spec `design-system` §9.4 C |
| Contraste da bandeja | Glifo e ponto ≥ 3:1 contra a barra da variante (preto ou branco); a reserva neutra passa nos dois | `src/test/icon.test.ts`; §6.2 |
| Confirmação não visual | Sons de início, fim e erro (desligáveis) | §6.4 |
| Contraste da janela principal | O `main-window.css` só usa tokens (o `tokens.test.ts` falha com cor literal ou token próprio). Na barra lateral, o item atual usa `--ts-hover` e o hover metade dele sobre `--ts-surface` (desde 10/dez/2026; o texto sobre a mistura fica entre os dois pares travados); sobre os cards, `--ts-hover`, cujos pares com texto, texto secundário e acento estão travados. O hover dos botões cheios mistura 15% de `--ts-text` no fundo (`color-mix`), o que só aumenta o contraste do texto — calculado (≥ 6,17:1), não travado por teste. A medição na tela, nos dois temas, é do roteiro da spec `janela-principal` (VJ17, VJ21) | `main-window.css`; `src/test/tokens.test.ts` |
| Movimento | `prefers-reduced-motion` respeitado: sem escala, sem pulso do ponto e sem animação de largura na pílula, com os três pontos de "Transcrevendo…" parados em opacidades decrescentes; na janela, nenhuma transição (regra única com `!important`, desde 10/dez/2026) e sem o deslocamento de 1 px do botão pressionado | `pill.css:178-189`; `main-window.css:514-525` |
| Anúncio | A linha de cima da pílula (`.row`) é `role="status"` com `aria-live="polite"`; a legenda ao vivo fica fora dela (FR-DICT-55); ícones e o mascote com `aria-hidden="true"` (o mascote também com `alt=""`). O anúncio por leitor de tela numa janela que nunca recebe foco não foi verificado. Na janela principal, as mensagens de salvar ficam em `role="status"` com `aria-live="polite"`, a barra lateral é um `nav` rotulado pelo nome do app, cada card é rotulado pelo seu título e todo campo tem `label` associado. O glifo e os ícones da barra lateral são `aria-hidden` e o mascote tem `alt=""` (o rótulo do item é o texto). O Narrador na janela se confere no VJ17 | `src/renderer/pill.html:18`, `:33`; `src/renderer/main-window/index.html:17-64`, `:73-96`, `:143`, `:194`, `:207` |
| Idioma | `lang="pt-BR"` | `src/renderer/pill.html:2`; `src/renderer/main-window/index.html:2` |
| Foco e teclado | A pílula nunca recebe foco nem clique, por princípio (C2); o comando é a tecla de ditado, e o menu da bandeja é o menu nativo do Windows. Na janela principal, tudo se opera pelo teclado (Tab, Shift+Tab, Enter, Espaço), com **foco visível** pelo `--ts-focus-ring` em `:focus-visible`; campo inválido recebe o foco; ao trocar de seção, o foco vai para o título dela (`<h1 tabindex="-1">`, desde 10/dez/2026); nas confirmações de remover a chave, "Apagar tudo" e, desde 10/dez/2026, "Apagar" de uma entrada, o foco vai para "Cancelar", e `Esc` desfaz a confirmação — é a única coisa que o `Esc` faz na janela (nunca nada destrutivo), porque ele também cancela um ditado em andamento (RISK-013) | `src/main/pill-window.ts:36`, `:51`; `main-window.css:429-432`; `src/renderer/main-window/main-window.ts:215-251`, `:270` |
| Escala de tela | 100% a 200%; a janela principal no tamanho mínimo, conferida no VJ18 | §8 |
| Aparência escolhida | Tamanho do texto 100/112/125% (nunca abaixo de 12 px); todo acento × tema e todo fundo × cor do áudio passam as metas acima, travados no `tokens.test.ts`; o preset aparece pelo nome, a amostra de cor é só reforço; conferência no V-AP-2, V-AP-4 e V-AP-9 | §3.4, §5 |

## 14. Marca e assets

| Arquivo | O que é | Usado em |
| --- | --- | --- |
| `docs/assets/mascote/estado-{pronto,ouvindo,transcrevendo,colado}.png`, `mascote-principal.png` (1254 × 1254) | **As imagens do Victor**, geradas por ele numa IA de imagem em 14/dez/2026, sem alteração: a fonte das versões do app | `mascote-principal.png` no topo do `README.md` (com o nome em texto); as outras, reduzidas, abaixo |
| `frontend/src/renderer/mascot/{pronto,ouvindo,colado}-{64,128}.png`, `transcrevendo-64.png` | Os quatro estados reduzidos, numa escala e num alinhamento só (alguns KB cada) | Pílula (64 px mostrados em 32) e janela principal (128 px mostrados em 64) |
| `frontend/src/renderer/mascot/icone.png`, `icone@1.5x.png`, `icone@2x.png` (32/48/64 px) | O ícone do app | Ícone da janela (`windowIcon`) e topo da barra lateral |
| `frontend/build/icon.ico` (16…256 px: DIB de 32 bits abaixo de 256, PNG em 256), `icon.icns` (16…1024 px, PNG por entrada), `icon.png` (1024 px) | Ícone do app: o corpo do `estado-pronto.png` (sem as ondas), fundo transparente; no macOS com a margem de 100/1024 | Instalador e executável do Windows; app do macOS (`electron-builder.yml`) |
| `frontend/src/renderer/mascot/{sem-som,erro}.svg` | Os dois estados sem imagem do Victor, na grade de 32 × 32 | Pílula e card "Pronto para ditar" |
| `docs/assets/logo.svg` (720 × 200) e `logo-vertical.svg` (360 × 320) | O mascote em grade (32 × 32) e "Touch Speaker" em SVG | Não usados no README desde a troca; ficam como versão vetorial (o `tokens.test.ts` lê o `logo.svg`) |
| `docs/assets/bandeja-16.svg`, `-branco.svg`, `-preto.svg` | O mascote de 16 px da bandeja, colorido e no traço monocromático branco e preto | Referência da bandeja (§6.2) |
| `frontend/src/renderer/fonts/InterVariable.woff2` + `OFL.txt` | Inter 4.1, variável, sem modificação, sob SIL OFL 1.1 | Todo texto das janelas (§4) |
| `frontend/src/renderer/main-window/LICENSE-lucide.txt` | Licença ISC da Lucide 1.52.0, sem modificação | Ícones da barra lateral da janela principal (§11) |

- **O mascote Teclinha** (Victor, 14/dez/2026): uma tecla branca com sombra teal, rosto feliz, bochechas coral,
  fone teal e contorno escuro; raios âmbar, ondas de som, balão "…" ou ✓ conforme a pose. **Origem:** imagens que o
  **Victor gerou** numa IA de imagem (ChatGPT) e escolheu; são dele e entram no app desde 14/dez/2026 (antes, o
  mascote fora redesenhado à mão numa grade de 32 × 32, que fica para a bandeja e os estados sem imagem).
- **Qual imagem vai onde:** `pronto` = a pose sem raios, de olhos abertos e com ondas (a mais limpa, e a que lê
  melhor pequena); `ouvindo` = olhos abertos, raios e ondas; `transcrevendo` = olhos fechados sorrindo e balão
  "…"; `colado` = o mesmo com o balão ✓ verde; o ícone do app = o corpo do `pronto`, sem as ondas, para encher o
  quadrado em 16 px. `sem-som` e `erro` continuam a grade (`src/main/mascot.ts`): não há pose do Victor para eles,
  nem versão monocromática — a bandeja segue na grade de 16 px, porque a imagem grande vira um borrão em 16 px.
- **Como foram reduzidas** (uma vez, com Python + Pillow, fora do projeto; os arquivos vão no git): os pixels quase
  transparentes (alfa < 16) foram zerados — eram as "franjas" amarelas e vermelhas em volta dos raios, invisíveis
  sobre fundo, mas que mancham ao reduzir —; os quatro estados ficaram na mesma escala (altura do corpo) e no mesmo
  alinhamento (canto inferior esquerdo do corpo), num quadrado comum, para o mascote não pular ao trocar de estado;
  a redução é Lanczos com alfa pré-multiplicado. Para refazer, repita o processo a partir de `docs/assets/mascote/`.
- **Nunca `image-rendering: pixelated`** nas imagens do Victor: elas não estão numa grade, e o vizinho mais próximo
  as serrilha em 32 px. Os PNG vêm em 2× do tamanho mostrado e o navegador reduz. Os SVGs da grade usam
  `shape-rendering="crispEdges"` e são vetores, então também dispensam a regra.
- **A grade** (`src/main/mascot.ts`: `mascotGrid(estado)`, `MASCOT_16`, `monoGrid`) pinta a bandeja em código e,
  por `scripts/make-icons.mjs`, os SVGs da tabela acima (`npm run build` antes); o script não escreve mais o ícone
  do app nem os quatro estados das imagens do Victor. Paleta da grade: grafite `#28292B`, branco, sombra `#D5DDDD`,
  teal `#13A89E` / `#0D7A72` / `#45CCC0`, coral `#FF8A9A`, âmbar `#F5A623` e, só no "!" do erro, `#E5484D` — arte,
  fora dos tokens.
- **Ícone sem o quadrado grafite** (até 14/dez/2026 o mascote em grade ia num quadrado grafite): a imagem do Victor
  tem contorno escuro e face branca, e lê nas barras clara e escura sem fundo; o quadrado só a encolheria em 16 px.
- **Uso na janela principal** (§6.5): `icone@2x.png` no topo da barra lateral (32 px), `pronto` nos estados vazios
  do Histórico e do Dicionário e `pronto`, `ouvindo`, `colado` e `erro` no card "Pronto para ditar" (64 px), sempre
  com `alt=""`; na pílula, por estado (§6.1). Conferência na tela pendente.
- **Logo horizontal do ChatGPT** (mascote + "Touch Speaker" em teal e preto): veio com uma névoa branca e cinza
  borrada em volta, sem transparência limpa, e por isso não foi usado; para usá-lo, precisa ser refeito com fundo
  transparente.
- O verde-azulado `#13A89E` continua a cor do app (D12): o primitivo `--ts-palette-teal`, o preenchimento do botão
  principal, o foco e a gravação no escuro (o acento de **texto** do escuro é o `#20B2A7`, um pouco mais claro, D15) e,
  escurecido (`#08766F`, `#0F8A81`), no claro. O `tokens.test.ts` confere que o `logo.svg` traz o primitivo.
- Nome: "Touch Speaker" — nome do app (`app.setName`, `src/main/index.ts:51`), `productName` do
  `package.json`, `<title>` da pílula (`src/renderer/pill.html:9`) e da janela principal
  (`src/renderer/main-window/index.html:9`; título da `BrowserWindow`, `src/main/main-window.ts:84`), o topo da
  barra lateral e a pasta de dados `%APPDATA%\Touch Speaker` (`src/main/index.ts:52`).
- A pílula não aparece na barra de tarefas; a janela principal aparece, com o ícone do app (`windowIcon`, a imagem
  do Victor, §6.2), e a bandeja com o mascote de 16 px em grade (§6.2).

## 16. Herança: código órfão e morto

Nenhum registrado em 18/out/2026. Em 14/dez/2026 (redesign, brief do Victor) saíram o selo "em breve" da barra
lateral (`.nav-soon`, a string `navSoon` e o ramo dele em `renderSidebar`: nenhum item o tinha desde o Dicionário),
as strings sem uso `homeHowTo`, `homeState` e `stateReady` (esta repetia `home.heroReady`), o círculo do microfone
do card "Pronto para ditar" (`.hero-icon`) e os estilos duplicados que o `.badge` e o `.card-button` absorveram
(`.status-chip` como selo, `.entry-status`, o visual próprio de `.setup-card` e `.entry-pick`).

## 17. Tela nova sem quebrar

Checklist para um estado novo da pílula ou da janela principal (spec
[`janela-principal`](spec/features/janela-principal.md)), ou para uma tela nova. Não há teste automatizado de
interface: a conferência visual é manual (roteiro V da spec, app aberto por `npm run dev`); cor e contraste são
conferidos pelo `npm test`. Tela nova de verdade começa por spec ([`docs/templates/README.md`](templates/README.md)).

1. **Estado novo** no tipo de `src/shared/ipc.ts` **e** no `.d.ts` do renderer — `PillStateName` e
   `src/renderer/global.d.ts` na pílula; `AppStatus`, `SettingsView` ou o resultado do canal e
   `src/renderer/main-window/global.d.ts` na janela (o renderer é script clássico e não importa o arquivo
   compartilhado).
2. **Texto** em `src/main/strings.ts`; a pílula recebe `message` e `hint` prontos, a janela recebe os textos
   por `app:get-strings` (texto com valor chega pronto, como `AppStatus.howTo`), e nenhum renderer tem string
   própria — no HTML da janela, só `data-text`/`data-label`, aplicados por `textContent`.
3. **Estilo só com tokens:** a janela carrega `tokens.css` antes do seu CSS; o CSS da janela usa só
   `var(--ts-…)` — nenhuma cor literal, nenhuma paleta própria, nenhum `:root` com token novo. Cor nova entra
   como token semântico em `tokens.css`, **nos dois temas**, com o par de contraste no `tokens.test.ts`; se o
   main precisar dela, também em `src/shared/palette.ts`. Na pílula, por `.pill[data-state='…']`; na janela,
   por `data-tone` no card (`warning`, `error`), com borda, glifo e texto; sempre com versão sem movimento em
   `prefers-reduced-motion`.
4. **Quem dispara** na pílula é o `SessionController`, pelo canal `pill:state` já existente; na janela, o
   main, pelo `app:status` ou pela resposta do canal. Nenhum canal IPC novo só para isso.
5. **Foco:** a pílula nunca é focável — nada de `focus()`, `show()` ou clique; ela continua `focusable: false`
   e `showInactive()`. A janela principal recebe foco só quando a pessoa a abre; nenhum estado novo pode
   abri-la nem trazê-la para a frente sozinho (FR-UI-06).
6. **Atualize** a tabela do §7.2 (pílula) ou do §6.5 (janela) e o contrato em [`API.md`](API.md#contratos)
   no mesmo PR.

## 18. Nunca faça

- Dar foco à pílula ou abrir janela durante o ditado.
- Abrir a janela principal por erro, aviso, permissão faltando ou sessão de ditado: ela só abre quando a
  pessoa pede, e sozinha uma única vez, na primeira execução, no guia de primeiros passos.
- Usar ícone, cor, som ou texto copiado de outro produto.
- Carregar fonte, ícone ou estilo de servidor externo (a CSP é `'self'`; a fonte é arquivo local — ADR-12).
- Pôr cor literal no CSS de uma janela, ou uma cor só para um tema.
- Pôr texto no HTML da janela principal ou usar `innerHTML`.
- Mostrar a chave da Groq na tela depois de salvar — nem inteira, nem em parte —, ou deixá-la no campo.
- Fazer o `Esc` disparar ação destrutiva na janela principal.
- Mostrar o texto transcrito na pílula na Fase 1, ou em qualquer seção da janela principal fora do Histórico
  (o texto aparece no app de destino; mostrar em dois lugares confunde). **Única exceção**, pedida pelo Victor em
  18/out/2026: o card "Ditados recentes" do Início, com o começo dos 3 ditados mais recentes (§6.5; spec
  `historico` FR-HIST-25).
- Animação que atrase a inserção do texto.

## 19. Divergências conhecidas

- **Mensagem `mic_denied` do macOS na pílula com o mascote** (aberta e fechada em 14/dez/2026): com o mascote de
  32 px, o rótulo de erro tem até 304 px por linha, e "Sem permissão para usar o microfone — veja Ajustes do Sistema →
  Privacidade e Segurança → Microfone" (~661 px) passava de duas linhas e perdia o caminho nas reticências.
  **Resolvida** encurtando a mensagem em `strings.ts` (pedido do Victor): "Sem permissão do microfone — Ajustes ›
  Privacidade e Segurança › Microfone", ~490 px, duas linhas medidas no Chromium do Electron com a Inter embutida
  (cabe em duas linhas até no texto de 16 px). A do Windows ("Sem permissão para usar o microfone", ~236 px) cabe
  numa linha e não mudou.
- **Logo × paleta do app** (fechada em 18/out/2026, D12): o acento, o foco e a gravação da pílula passaram ao
  verde-azulado do logo. Sobra uma diferença de propósito: no tema claro o acento é o verde-azulado escurecido
  (`#08766F` desde 14/dez/2026, D15; antes `#0D7A72`), não o `#13A89E` do mascote, porque este fica abaixo de 4,5:1 sobre branco. Os raios de gravação da
  bandeja seguem Apricot (§6.2). As capturas de tela do README são anteriores a essa troca e ao mascote
  (14/dez/2026).
- **Bandeja "pronto" com o hook indisponível** (fechada no código em 18/out/2026 pela FR-PKG-15 da spec
  `distribuicao-windows-macos`; PEND-008): o status vem de `trayStatus` (`src/main/platform.ts`) e diz "teclado
  indisponível" com "Tentar de novo" (§6.3). Falta a conferência VDW-10 (PEND-011).
- **Linha "Tema" sem chevron** (10/dez/2026, spec `aparencia-personalizavel`): o wireframe do §8 da spec desenha
  "Tema … >", mas a linha mantém o comportamento da FR-UI-42 — mostra o tema em uso e o botão "Seguir o sistema";
  a troca claro/escuro continua no botão da barra lateral. A confirmar com o Victor no V-AP.

Corrigidas em 17/out/2026: textos do menu da bandeja (o item de microfone não mostra o nome do dispositivo —
§6.3); cor do ponto de gravação do ícone da bandeja (na época, vermelho `#F87171`, o valor de `--ts-error`; desde
a Sálvia, a cor de gravação da variante — §6.2); tamanhos do ícone da bandeja (16/24/32 px, não 16/20/24/32 —
§6.2).
