# Ditado por voz — spec

> **Status:** aprovada (17/out/2026) · em implementação · **Fase:** 1 · **Data:** 17/out/2026
> **Requisitos:** FR-DICT-01 … FR-DICT-13, NFR-01 … NFR-07

> Spec anterior ao template atual (seções §0–§15 do SDD 1.0). Specs novas usam docs/templates/TEMPLATE-spec-feature.md.

## 0. Constituição (gate)

| Princípio | Como esta spec respeita |
| --- | --- |
| C1 Privacidade | Áudio só em memória; log sem texto/clipboard/teclas (§8, §11) |
| C2 Foco | Pílula `focusable: false`, `showInactive()`, ignora mouse (§6) |
| C3 Sem lixo | Filtro de duração + `no_speech_prob` + lista de alucinações (§4.4) |
| C4 Falha visível | Todo código de erro tem mensagem (API.md §4) |
| C5 Trocável | `Transcriber` e `Refiner` são interfaces (§7) |
| C6 Segredo | Chave só em `.env`, só no main (§8) |
| C7 Sala limpa | Implementação a partir de docs públicos da Microsoft/Electron/Groq |
| C8 Escopo | Sem limpeza por IA, histórico ou contexto (§2) |

**Violação:** nenhuma.

## 1. Problema

O Victor dita o dia inteiro em VS Code, terminal, navegador e mensageiros. Hoje depende do Typeless
(pago, fechado). Precisa do mesmo gesto, "segura, fala, solta, aparece escrito", num app próprio.

## 2. Objetivo e não-objetivos

**Objetivo:** segurar (ou tocar) uma tecla, falar em pt-BR e ter o texto colado no cursor do app em
foco em ~1,5 s, sem perder o clipboard e sem nunca digitar lixo.

**Não-objetivos:** limpeza por IA, dicionário, histórico, tela de configurações, contexto do app,
tradução, comandos por voz, streaming, instalador, outras plataformas.

## 3. Rastreabilidade

| FR | Componente | Contrato | Dado | Verificação |
| --- | --- | --- | --- | --- |
| FR-DICT-01/02 | `HotkeyController`, `SessionController` | uiohook events | `config.hotkey`, `holdThresholdMs` | Teste unitário (§12.1) + V1, V2 |
| FR-DICT-03 | `HotkeyController` | `recorder:cancel` | — | V3 |
| FR-DICT-04 | `GroqTranscriber` | API.md §2 | `config.transcription` | Teste com fixture + V4 |
| FR-DICT-05/06/10 | `TextInserter`, `win32.ts` | `SendInput` | — | V5, V6, V10 |
| FR-DICT-07 | Pílula (renderer) | `pill:state` | — | V7 |
| FR-DICT-08 | `GroqTranscriber` (filtros) | — | — | Teste unitário + V8 |
| FR-DICT-09 | `SessionController` | API.md §4 | — | V9 |
| FR-DICT-11 | `SessionController` | `maxMs` | `maxRecordingMs` | V11 |
| FR-DICT-12 | `Tray` | — | — | V12 |
| FR-DICT-13 | `Config` | — | `config.json` | V13 |

## 4. Requisitos funcionais

### 4.1 Tecla de ditado (FR-DICT-01, 02, 03)

Estado do `HotkeyController`: `down: boolean`, `downAt: number`, `otherKeyWhileDown: boolean` e, desde a
revisão de 10/dez/2026, `queued: boolean` (tecla apertada com a sessão ocupada).

| Evento | Condição | Ação |
| --- | --- | --- |
| keydown da tecla | `down == true` | Ignora (auto-repetição) |
| keydown da tecla | sessão `idle` | `down = true`, `downAt = agora`, **start** (modo provisório `hold`) |
| keydown da tecla | sessão `recording` em `handsfree` | **stop** (encerra mãos livres) |
| pílula detecta fim da fala | sessão `recording` em `handsfree` | **stop** automático ou "Nada ouvido" (§4.7, revisão de 13/dez/2026) |
| keydown da tecla | sessão `transcribing`/`inserting` | `down = true`, `downAt = agora`, `queued = true` (guarda a tecla; revisão de 10/dez/2026) |
| sessão volta a `idle` | `queued == true`, tecla ainda pressionada | **start**; o keyup segue as duas linhas abaixo, com `downAt` do aperto real |
| sessão volta a `idle` | `queued == true`, tecla já solta | **start** em `handsfree` (foi um toque) |
| keyup da tecla | gravação iniciada por este keydown, `agora - downAt ≥ holdThresholdMs` | **stop** (modo `hold`) |
| keyup da tecla | gravação iniciada por este keydown, `agora - downAt < holdThresholdMs` | Muda modo para `handsfree`; continua gravando |
| keydown de **outra** tecla | tecla de ditado pressionada e gravação < 1 s | **cancel** silencioso: era um atalho (ex.: Ctrl direito + C), não um ditado |
| keydown de **outra** tecla | `queued == true`, tecla pressionada há < 1 s | `queued = false` (era um atalho) |
| keydown `Esc` | `queued == true` | `queued = false` |
| keydown `Esc` | sessão `recording` | **cancel** |
| qualquer evento | `inserting == true` | Ignora (Ctrl+V sintético) |

Sobre "outra tecla": o controller registra **só o fato** de que outra tecla foi pressionada, nunca qual
([Security Guide §7](../../Security-Guide.md#7-entrada-teclado-global-e-ipc)).

> **Revisão de 10/dez/2026 (aval do Victor 10/dez/2026):** a tecla apertada durante `transcribing`/`inserting`
> era engolida — o keydown só marcava `down`, os seguintes viravam auto-repetição e o keyup saía cedo, então o
> ditado novo nunca começava. Agora ela fica guardada (`queued`) e o ditado começa quando a sessão volta a
> `idle`: tecla ainda pressionada → segurar para falar, e o tempo conta do aperto real (soltar ≥ 500 ms depois
> do aperto encerra; antes disso vira mãos livres); tecla já solta → foi um toque, mãos livres. Vale um ditado
> só, por mais apertos que haja; `Esc` ou um atalho (outra tecla em menos de 1 s) descartam a tecla guardada. O
> aperto que encerra o mãos livres não é guardado (ele mesmo leva a sessão a `transcribing`). Se o início
> falhar (ex.: sem chave), não há nova tentativa. A sessão avisa a volta a `idle` pela pílula, a que toda volta a
> `idle` atualiza (`HotkeyController.onSessionUpdate`, ligado em `frontend/src/main/index.ts`). Teste: TEST-001
> (`frontend/src/test/hotkey.test.ts`).

### 4.2 Gravação (FR-DICT-07, 11)

- A pílula é criada escondida no início do app (renderer já carregado → início rápido).
- `start`: `getUserMedia({ audio: { deviceId, channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })`
  → `MediaRecorder` com `audio/webm;codecs=opus`, `audioBitsPerSecond: 32000`, `timeslice` de 1 s.
- Nível do microfone por `AnalyserNode` (RMS) para as barras da pílula.
- `stop`: junta os chunks num `Blob`, envia `recorder:result` com o `ArrayBuffer`, para todas as trilhas.
- `cancel`: descarta os chunks, para as trilhas, nada é enviado.
- Limite: aos `maxRecordingMs - 30 s` a pílula avisa; aos `maxRecordingMs` o main manda `stop`.
- Desde a revisão de 13/dez/2026, o mesmo RMS alimenta a detecção de fala da §4.7, e o `recorder:result` leva
  `speechEndMs` (quando a pílula ouviu voz pela última vez) para o filtro da §4.4, regra 5.

### 4.3 Transcrição (FR-DICT-04)

Requisição conforme [API.md, "Transcrição (Groq)"](../../API.md#transcrição-groq). Timeout de 20 s.
Uma nova tentativa só em 5xx, após 500 ms. 429 não tenta de novo.

### 4.4 Filtros anti-lixo (FR-DICT-08)

Na ordem:

1. `durationMs < 500` → descarta **antes** de enviar (não gasta cota).
2. `text.trim()` vazio → descarta.
3. Todos os segmentos com `no_speech_prob ≥ 0.6` → descarta.
4. Texto normalizado (minúsculas, sem acento, sem pontuação) é uma alucinação conhecida **e**
   (`duration < 3 s` **ou** média de `no_speech_prob ≥ 0.3`) → descarta.
   Igualdade exata: "obrigado", "obrigada", "tchau", "inscrevase no canal",
   "legendas pela comunidade amaraorg". Prefixo (créditos seguidos de nome): "legendas pela comunidade",
   "legendado por".

5. *(Correção de 13/dez/2026, bug relatado pelo Victor: "sempre adiciona no final um 'tá' ou 'beleza'".)*
   Segmentos **finais** cujo texto normalizado é só uma palavra de enchimento ("tá", "bom", "beleza",
   "obrigado/a", "tchau", "valeu", "ok", "okay"; até 3 palavras, ex.: "tá bom") ou uma alucinação conhecida
   saem do texto **só com evidência** de que não foram ditos. Com a medida do microfone (`speechEndMs`), ela
   decide sozinha: sai se a pílula não ouviu som por mais de 0,2 s depois do fim do segmento anterior. Sem ela,
   sai com `no_speech_prob ≥ 0,3` ou `avg_logprob ≤ −1`. Sem evidência, o texto fica — "beleza?" dito de verdade é inserido. Se nada sobra, vira `no_speech`. Só vale quando os
   segmentos somam o `text`; um enchimento colado no mesmo segmento da última frase não é removido
   (`cleanTranscript`, `frontend/src/main/transcribe/filters.ts`).

Descarte = estado `hidden`, sem mensagem, log `no_speech`.

### 4.5 Inserção (FR-DICT-05, 06, 10)

1. Espera a tecla de ditado estar solta (até 2 s), para o Ctrl sintético não se misturar com o físico.
2. `inserting = true`.
3. Verifica se a janela em foco pertence a processo **elevado** e o Touch Speaker não é. Se sim →
   pula para o passo 8 (fallback).
4. Backup do clipboard: `text`, `html`, `rtf`, `image` (só os que não estão vazios).
5. `clipboard.writeText(texto)`.
6. Espera 20 ms. Envia **um** `SendInput` com 4 eventos: Ctrl↓, V↓, V↑, Ctrl↑ (`VK_CONTROL`,
   `0x56`). Retorno ≠ 4 → passo 8.
7. Após 250 ms: se o clipboard ainda contém o texto ditado, restaura o backup; se a pessoa copiou
   outra coisa nesse meio-tempo, não mexe. `inserting = false` 100 ms depois do `SendInput`.
8. **Fallback:** deixa o texto no clipboard (sem restaurar), estado `notice` "Texto copiado — cole com Ctrl+V".

O texto inserido é exatamente `text.trim()` da Groq (passando pelo `Refiner` identidade).

### 4.6 Bandeja e config (FR-DICT-12, 13)

Conforme [DESIGN.md §6](../../DESIGN.md#62-ícone-da-bandeja) e [DATABASE.md](../../DATABASE.md#configjson).
"Sair" chama `uIOhook.stop()`, cancela a sessão ativa e encerra o app.

### 4.7 Fim automático no mãos livres (revisão de 13/dez/2026, aval do Victor 13/dez/2026)

Pedido do Victor: "quando eu parar de falar, ele parar de transcrever". Antes, o mãos livres só terminava com
outro toque ou aos `maxRecordingMs` (5 min) — e um toque sem fala ficava 5 min ouvindo e mandava o silêncio
para a Groq, que devolvia texto inventado (log de 13/dez: 6 encerramentos aos 5 min, 4 com 41–119 caracteres).

- QUANDO a sessão está em `handsfree` E a pílula já ouviu fala E passam **2,5 s** seguidos sem fala, O SISTEMA
  DEVE encerrar a gravação e transcrever como se a pessoa tivesse tocado a tecla de novo.
- QUANDO a sessão está em `handsfree` E a pílula não ouviu nem fala baixa nos primeiros **8 s** da gravação, O
  SISTEMA DEVE encerrar sem enviar nada à Groq e mostrar "Nada ouvido" (`notice`, 600 ms, como o "Cancelado").
  Como esse caso joga o áudio fora, ele usa um limiar mais baixo (abaixo): qualquer som 2 × acima do piso por
  ~100 ms o impede, e a gravação segue até o toque ou os 5 min.
- Segurar para falar não muda: só a soltura da tecla encerra.
- Detecção na pílula, pelo RMS que já mede as barras (a cada ~33 ms), relativa ao ruído da sessão: o piso de
  ruído é o menor RMS visto desde o início (os primeiros 300 ms só calibram, e valores < 0,0001 — o silêncio
  digital do microfone abrindo — não contam); há fala quando o RMS passa de 3 × o piso (≈ +10 dB), nunca abaixo de
  0,003 (≈ −50 dBFS); a fala só "começou" depois de 3 leituras seguidas acima (~100 ms), para um clique ou a
  própria tecla não contarem. Limiar baixo ("talvez fala"): 2 × o piso (≈ +6 dB), nunca abaixo de 0,002 — impede
  o "Nada ouvido" e marca o último som (`speechEndMs`, 0 se nenhum; a calibração conta como som em 300 ms se o
  maior nível dela passou do limiar baixo). Constantes no código, sem campo no `config.json`.
- Sem canal novo: a pílula encerra a própria gravação e manda o `recorder:result` com `autoStop: 'silence'`
  (áudio normal) ou `autoStop: 'nothing_heard'` (áudio vazio); o main faz o `stop` (ou o fim com "Nada ouvido") a
  partir dele. Função pura `stepVoiceActivity` (`frontend/src/renderer/pill.ts`), testada com sequências de
  nível sintéticas.
- RISK-011 (primeiras sílabas): a detecção não corta nem atrasa o áudio — a gravação inteira continua indo
  para a Groq; ela só decide quando parar.

| Caso | Comportamento |
| --- | --- |
| Pausa longa para pensar (> 2,5 s) no meio do ditado | Encerra e transcreve o que foi dito; continuar exige novo toque. Aceito (pedido do Victor) |
| Barulho que varia acima de 3 × o piso (música, conversa ao lado) | Nunca "silencia": segue até o toque ou os 5 min, como antes (falha para o lado seguro) |
| Fala baixa num ambiente barulhento (menos de 3 × o piso) | Não conta como fala, mas impede o "Nada ouvido" (limiar baixo): segue até o toque ou os 5 min, e o áudio vai para a Groq |
| Toque e fala em cima | A fala nos primeiros 300 ms ainda vai para a Groq; só a decisão de "ouvi fala" espera a calibração |
| Toque na tecla no mesmo instante do fim automático | Vale o primeiro a chegar ao main; o outro é ignorado |
| Barras de áudio mostrando fala, mas a pessoa ficou em silêncio | Ruído acima do limiar conta como fala; encerra 2,5 s depois que ele parar |

## 5. Requisitos não-funcionais

| NFR | Meta nesta feature | Como medir |
| --- | --- | --- |
| NFR-01 | p50 ≤ 1,5 s / p95 ≤ 3 s, soltar → texto | Log: `t_release`, `t_upload_done`, `t_inserted`; 30 ditados de 3–30 s |
| NFR-02 | Gravação ativa ≤ 300 ms após a tecla | Log: `t_keydown` → `recorder:started` |
| NFR-03 | ≤ 220 MB de memória privada em repouso (medido: 205 MB) | Soma dos processos `electron.exe` após 10 min parado |
| NFR-04 | Indicador de microfone do Windows apaga ao fim de toda sessão | V3, V8, V9 |

## 6. Interface e estados

Estados da pílula e textos em [DESIGN.md §6](../../DESIGN.md#6-componentes). Máquina de estados da sessão:

```text
idle ──start──► recording ──stop──► transcribing ──texto ok──► inserting ──► idle
  ▲                │   │                 │                         │
  │             cancel │ erro            ├─ sem fala ──────────────┼──► idle (silencioso)
  │                │   ▼                 └─ erro ──► error ──4 s──►│
  └────────────────┴── idle                                        └─ bloqueado ─► notice ─4 s─► idle
```

> **Revisão de 14/dez/2026 (pedido do Victor, com capturas de outro app só como referência visual):** depois de
> uma colagem bem-sucedida (`outcome: 'inserted'`), `inserting → idle` passa a mostrar `notice` "Colado ✓" por
> 1,2 s, com o começo do texto colado entre aspas (até 60 caracteres, "…" quando corta; `pastedExcerpt`,
> `frontend/src/main/session.ts`), pelo mesmo `showMessage` do "Cancelado". A sessão já está em `idle` antes do
> aviso, então a tecla nesse meio-tempo começa outro ditado na hora (nem bloqueia nem fica guardada) e o timer do
> aviso não esconde a pílula nova. O texto só vai à pílula, nunca ao log. `copied` (janela de administrador,
> colagem recusada) continua com "Texto copiado — cole com Ctrl+V", sem mudança; erros também. Na pílula entram um
> selo de estado em cima ("Ouvindo", "Transcrevendo", "Erro", "Aviso", "Silêncio", "Pronto"), "Esc cancela" só
> enquanto ouve (o `Esc` não cancela a transcrição, §4.1) e, em "Nada ouvido", selo cinza com linha pontilhada no
> lugar das barras. Contrato: campos opcionais `badge`, `tone`, `quote`, `escHint` em `pill:state`
> ([API.md](../../API.md#pillstate)); `PillStateName` não muda. Visual em [DESIGN.md §6.1 e §7.2](../../DESIGN.md#61-pílula).
> Testes em `frontend/src/test/session-pill.test.ts`; roteiro V18–V19 abaixo.

> **Revisão de 14/dez/2026, fase 4 do redesign (brief do Victor de 14/dez/2026: "mascote pequeno, ondas,
> temporizador, indicador de estado"):** a pílula ganha o mascote **Teclinha** de 32 px à esquerda, um por estado
> real, escolhido só pelo `state` e `tone` que `pill:state` já traz — sem canal, campo nem estado novos:
> `listening` → atento, `transcribing` → concentrado, "Colado ✓" → feliz, "Nada ouvido" → dúvida, `error` e o aviso
> sem `tone` (texto só copiado) → preocupado, "Cancelado" → o "pronto" (a tecla volta a estar livre). O mascote é
> decoração (`alt=""`); o anúncio continua o da linha de estado. Troca em 150 ms (só o que entra), seca com
> "reduzir movimento". As barras afinam de 4 para 3 px, com a cor do áudio escolhida pela pessoa (teal por padrão);
> os glifos de erro e de aviso (FR-DS-08, FR-DS-09) e a linha pontilhada de "Nada ouvido" ficam, ao lado do mascote.
> Janela, posição, foco, hook, captura e inserção não mudam. O texto perde 42 px de largura: no macOS, a mensagem
> `mic_denied` passava de duas linhas e foi encurtada em 14/dez/2026 (DESIGN.md §19, fechada). Visual em [DESIGN.md §6.1](../../DESIGN.md#61-pílula); testes
> em `frontend/src/test/session-pill.test.ts` e `tokens.test.ts`; roteiro V20 abaixo.

> **Revisão de 13/dez/2026 (aval do Victor 13/dez/2026):** em `handsfree`, `recording` também sai sozinho
> (§4.7): 2,5 s sem fala depois de fala → `transcribing`, como o toque; nenhuma fala em 8 s → `notice` "Nada
> ouvido" (600 ms) → `idle`, sem passar por `transcribing` nem chamar a Groq.

> **Revisão de 10/dez/2026 (revisão de UX da pílula, aprovada pelo Victor; fora desta spec):** o tempo de
> `error` e `notice` deixou de ser 4 s fixos — passou a 4 s mais 40 ms por caractere, no máximo 10 s
> (`messageVisibleMs`, `frontend/src/main/session.ts`), porque mensagens longas sumiam antes de serem lidas; e o
> `cancel` (`Esc` ou atalho) passou a mostrar "Cancelado" por 600 ms (`notice`) antes de esconder a pílula, em vez
> de escondê-la na hora. A sessão continua voltando a `idle` no mesmo ponto; o diagrama acima fica como foi
> especificado. Estado atual em [DESIGN.md §7.2](../../DESIGN.md#72-estados-das-telas).

## 7. Arquitetura

Componentes e pastas em [ARCHITECTURE.md](../../ARCHITECTURE.md#diagrama-de-componentes). Pontos desta
feature:

- `SessionController` é o **único** dono do estado; os outros componentes recebem comandos e
  devolvem eventos.
- `win32.ts` declara via `koffi`: `SendInput` (`user32`), `GetForegroundWindow`,
  `GetWindowThreadProcessId` (`user32`), `OpenProcess`, `CloseHandle` (`kernel32`),
  `OpenProcessToken`, `GetTokenInformation` (`advapi32`) para checar `TokenElevation`.
  `INPUT` montado como buffer de 40 bytes por evento (layout x64 da documentação da Microsoft).
- Interfaces:

```ts
interface Transcriber {
  transcribe(audio: ArrayBuffer, mimeType: string, opts: { language: string }): Promise<TranscriptionResult>;
}
type TranscriptionResult =
  | { kind: 'text'; text: string; audioSeconds: number }
  | { kind: 'no_speech' }
  | { kind: 'error'; code: ErrorCode };

interface Refiner {
  refine(text: string): Promise<string>; // Fase 1: identidade
}
```

## 8. Dados

- `config.json` conforme [DATABASE.md](../../DATABASE.md#configjson).
- `frontend/.env`: `GROQ_API_KEY`.
- Sem banco. Sem arquivo de áudio.

## 9. Contrato

IPC e erros em [API.md, "Contratos" e "Códigos de erro"](../../API.md#contratos). Nada quebra: é a primeira versão.

## 10. Fluxo ponta a ponta

1. App inicia → lê config → cria pílula escondida → inicia `uiohook` → ícone na bandeja.
2. Victor segura Ctrl direito no VS Code → `start` → pílula "Ouvindo…" + bipe → microfone abre.
3. Fala 8 s → solta → `stop` → bipe → pílula "Transcrevendo…" → áudio chega ao main.
4. `GroqTranscriber` envia, recebe texto, filtros passam.
5. `Refiner` (identidade) → `TextInserter` cola no VS Code → clipboard restaurado.
6. Pílula some. Log: tempos e tamanhos, sem o texto.

## 11. Casos de borda

| Caso | Comportamento |
| --- | --- |
| Tecla tocada sem querer (< 500 ms, sem fala) | Vira mãos livres; ao tocar de novo, filtro descarta o silêncio. Se nunca tocar de novo, encerra aos 8 s com "Nada ouvido", sem enviar à Groq (§4.7, revisão de 13/dez/2026; antes ficava 5 min ouvindo) |
| Mãos livres e a pessoa para de falar | Encerra sozinho depois de 2,5 s de silêncio e transcreve (§4.7, revisão de 13/dez/2026) |
| Ctrl direito + C (atalho) | Cancelado em silêncio (§4.1) |
| Pessoa troca de janela enquanto transcreve | Texto vai para a janela em foco na hora da inserção (aceito) |
| App de destino como administrador | Fallback "Texto copiado" |
| Clipboard com imagem | Backup e restauração da imagem |
| Pessoa copia algo nos 250 ms após a colagem | Não restaura (não sobrescreve a cópia nova) |
| Sem microfone / microfone em uso exclusivo | `mic_unavailable` |
| Sem chave no `.env` | `no_api_key` ao tentar ditar; app abre normalmente |
| Sem internet | `network_error`; nada inserido |
| Limite gratuito da Groq | `rate_limited` |
| Duas telas | Pílula na tela da janela em foco (onde a pessoa está digitando); sem janela em foco, com uma janela do próprio Touch Speaker em foco, ou no macOS, na tela onde está o mouse (revisão de 10/dez/2026, aval do Victor 10/dez/2026: antes era sempre a do mouse) |
| Tecla apertada durante `transcribing`/`inserting` | Guardada; o ditado começa quando a sessão volta a `idle` (§4.1, revisão de 10/dez/2026) |
| Tecla guardada e ainda segurada quando o texto anterior vai ser colado | A colagem espera até 2 s pela soltura da tecla (`RELEASE_WAIT_MS`) e o ditado novo só começa depois dela: segurar a tecla durante a transcrição atrasa a colagem anterior e o começo da fala nesse intervalo não é gravado. Aceito |
| Erro do ditado anterior com uma tecla guardada | O ditado novo começa na hora e a pílula troca a mensagem de erro por "Ouvindo…". Aceito |
| Texto começa colado na palavra anterior | Aceito na Fase 1 (sem contexto do campo); Fase 3 resolve espaçamento |
| Tecla solta com janela de administrador em foco (o keyup não chega ao hook) | A próxima inserção pode esperar até 2 s pela "soltura"; o próximo toque na tecla normaliza. Aceito |

## 12. Plano de verificação

### 12.1 Testes automatizados (`node:test`, sem dependência extra)

- `HotkeyController`: auto-repetição, segurar ≥ limite, toque < limite, segundo toque, outra tecla,
  `Esc`, eventos durante `inserting` — com relógio injetado.
- Filtros anti-lixo: cada regra da §4.4 com respostas `verbose_json` de exemplo.
- `GroqTranscriber`: 200, 401, 413, 429, 5xx + nova tentativa, timeout — com `fetch` simulado.
- (13/dez/2026) Regra 5 da §4.4 em tabela com segmentos sintéticos (`filters.test.ts`, `groq.test.ts`); detecção
  de fala da §4.7 com sequências de nível sintéticas (`voice-activity.test.ts`, corta `stepVoiceActivity` do
  `pill.js` compilado); fim automático na sessão (`session-auto-stop.test.ts`).

### 12.2 Verificação manual

- [ ] V1 Segurar 3 s falando "teste de ditado" no Bloco de Notas → texto aparece
- [x] V2 Toque, fala, toque → texto aparece (17/out: 2 ditados de 4,6 s e 10,5 s no Bloco de Notas, inseridos em 0,88 s e 0,66 s; microfone abriu em 270 ms e 75 ms)
- [ ] V3 `Esc` durante gravação → nada aparece, indicador de microfone apaga
- [ ] V4 "Vou fazer o deploy no Docker e abrir um pull request" → termos em inglês corretos
- [ ] V5 Lista de apps do [PRD](../../PRD.md#critérios-de-aceite)
- [ ] V6 Copiar "ABC", ditar, Ctrl+V manual → "ABC"
- [ ] V7 Pílula aparece rápido, não rouba foco (cursor continua piscando no app)
- [ ] V8 Toque acidental + 3 s de silêncio + toque → nada inserido
- [ ] V9 Desligar Wi-Fi e ditar → "Sem conexão"; chave errada → "Chave da Groq inválida"
- [ ] V10 Prompt de Comando como administrador → "Texto copiado — cole com Ctrl+V"
- [ ] V11 `maxRecordingMs` reduzido para 40 s no config → aviso aos 10 s, encerra aos 40 s
- [ ] V12 "Sair" na bandeja → processo some do Gerenciador de Tarefas
- [ ] V13 Trocar `hotkey` para `RightAlt` → nova tecla funciona após reiniciar
- [ ] V14 (13/dez/2026) Toque, fala "teste de fim automático", silêncio → em ~2,5 s a pílula vai a "Transcrevendo…" sozinha e o texto aparece, sem "tá"/"beleza" no fim
- [ ] V15 (13/dez/2026) Toque e silêncio → aos 8 s "Nada ouvido", nada inserido, nenhuma chamada à Groq no log (`session_auto_stop` com `reason: nothing_heard`, sem `dictation_done`)
- [ ] V16 (13/dez/2026) Toque, fala, pausa de 1–2 s, mais fala → não encerra no meio; segurar para falar com pausa de 5 s → não encerra
- [ ] V17 (13/dez/2026) Terminar um ditado mãos livres dizendo "beleza?" → "beleza?" aparece no texto
- [ ] V18 (14/dez/2026) Ditar no Bloco de Notas → "Colado ✓" com o começo do texto por ~1,2 s; apertar a tecla logo em seguida → começa a ouvir na hora; o cursor continua no Bloco de Notas
- [ ] V19 (14/dez/2026) Selo e "Esc cancela" nos quatro fundos da pílula; "Nada ouvido" com selo cinza e linha pontilhada; Prompt de Comando como administrador → continua "Texto copiado — cole com Ctrl+V"
- [ ] V20 (14/dez/2026, fase 4) Mascote na pílula, nos quatro fundos e com 100 % e 150 % de escala do Windows: atento ao ouvir, concentrado ao transcrever, feliz no "Colado ✓", em dúvida no "Nada ouvido", preocupado num erro (sem chave) e no "Texto copiado", "pronto" no "Cancelado"; nítido (sem borrão), sem piscar o mascote do ditado anterior quando a pílula aparece; com "reduzir movimento" ligado, troca seca; barras mais finas na cor do áudio escolhida; glifos de erro e de aviso e a linha pontilhada ao lado do mascote; a pílula nunca rouba o foco
- [ ] Latência: 30 ditados, p50/p95 calculados do log

## 13. Tarefas

**Status em 17/out/2026:** T1–T8 implementadas; build estrito limpo; 30/30 testes automatizados
passando; app sobe no Electron 44 com hook de teclado e `koffi` carregados. **T9 depende do Victor**
(chave da Groq + roteiro V1–V13). T10 parcial (docs atualizados; spec vira `implementada` após o T9).

1. **T1 — Esqueleto:** `frontend/` com `package.json` (Electron 44, TypeScript, `koffi`, `uiohook-napi`),
   `tsconfig` estrito CommonJS, `npm run dev`, app de bandeja que abre e fecha.
2. **T2 — Win32:** `win32.ts` com `SendInput` e checagem de elevação; script manual que cola "teste" após 3 s.
3. **T3 — Tecla:** `HotkeyController` + testes unitários.
4. **T4 — Pílula e gravação:** janela, preload mínimo, `Recorder`, medidor de nível, IPC.
5. **T5 — Transcrição:** `GroqTranscriber` + filtros + testes.
6. **T6 — Inserção:** `TextInserter` com backup/restauração/fallback.
7. **T7 — Sessão:** `SessionController` ligando tudo, erros, limite de 5 min, sons.
8. **T8 — Config e log:** `config.json` com defaults e validação; log rotativo sem conteúdo sensível.
9. **T9 — Verificação:** rodar §12, medir latência, corrigir.
10. **T10 — Docs:** README com "como rodar"; atualizar docs que mudaram; spec → `implementada`.

## 14. Riscos

| Risco | Mitigação |
| --- | --- |
| `uiohook-napi` não carregar no Electron 44 | Testar no T1 antes de tudo; alternativa: hook próprio com `koffi` + thread dedicada |
| Primeiras sílabas cortadas | Pílula pré-carregada; se incomodar, manter o stream aberto por 30 s após cada uso |
| Whisper errar termos técnicos | Fase 2: `prompt` com dicionário pessoal |

## 15. Decisões tomadas nesta spec

- Tecla padrão **Ctrl direito**: sozinha não faz nada em nenhum app, existe em teclado ABNT2 e não
  conflita com o atalho do Typeless instalado na mesma máquina.
- **Um limite de 500 ms** separa segurar de tocar, sem detecção de duplo toque: mais simples e mais
  tolerante que um temporizador de 400 ms.
- **Limite de 5 min** por gravação: ditados reais são curtos; protege a cota gratuita.
