# Banco local — tabela `dictionary_terms` (`schema_migrations` 1 → 2) — spec da migração

> Como preencher: TEMPLATE-spec-migracao.md (cabeçalho)

> **ID / slug:** `dicionario-dados-v1` · **Template:** `TEMPLATE-spec-migracao.md` v1
> **O que muda:** migration `database/local/0002_dictionary.sql` (banco local, ADR-09): cria `dictionary_terms`; `schema_migrations` passa a 2
> **Fase:** 2 (FR-VOCAB-01), adiantada na M2 (D1 da `dicionario-pessoal`) · **Módulo dono do dado:** `database/local/` + `frontend/src/main/dictionary/store.ts` · **Milestone:** `M2` ([`M2-app-com-interface`](../../milestones/M2-app-com-interface.md))
> **Status:** proposta | revisada | **aprovada** | implementada — aval do Victor em 14/dez/2026 (D3 da `dicionario-pessoal`, "termine de subir o que eu lhe pedi, as outras specs que você montou"); no código em 14/dez/2026; passa a `implementada` depois do ensaio V-DIC-13 (PEND-017) · **Modo:** leve (motivo: a migration **cria** uma tabela, mas não transforma nem move nenhum dado existente — `dictations` e `schema_migrations` ficam como estão. O template reserva o modo leve a mudanças que não criam tabela; a D3 aprovada pelo Victor pediu o modo leve mesmo assim, como na `historico-dados-v1`, e a diferença fica registrada aqui)
> **Criado:** 14/dez/2026 · **Autor:** agente de IA, para revisão do Victor · **Última revisão:** 14/dez/2026 · **Código conferido em:** `96e1053` + árvore de trabalho · 14/dez/2026
> **Origem:** spec de feature [`dicionario-pessoal`](dicionario-pessoal.md) (§9, §15, D2, D3) · **ADRs de que depende:** ADR-09 (SQLite pelo `node:sqlite`), ADR-01, ADR-06

O dicionário pessoal guarda pares "quando ouvir" → "escrever" digitados pela pessoa. Eles vão para o mesmo
`touch-speaker.db` do histórico, numa tabela nova criada pela migration `0002`, aplicada sozinha na abertura, na
transação de sempre. Nada do que já existe muda de forma; o único efeito para trás é que um app anterior, aberto com
o banco já na versão 2, cai em `schema_too_new` e mostra o **histórico** indisponível (RISK-070, aceito na D2).

## 0. Constituição

> Como preencher: TEMPLATE-spec-migracao.md §0

#### A. Decisões fixas e Constituição

| Itens | Respeita? | Nota |
| --- | --- | --- |
| ADR-01 · ADR-06 | sim | lido e gravado só no main (`dictionary/store.ts`, `dictionary/service.ts`); só na máquina |
| C1 · ADR-03 · ADR-04 | sim | nenhum áudio nem texto ditado na tabela; termos nunca no log (só contagens) |
| C6 | sim | sem chave |
| ADR-02 | sim | não toca `hotkey` |
| C2 · C3 · C4 | sim | falha da `0002` deixa o banco indisponível como hoje (`history_unavailable`) e o ditado segue (FR-VOCAB-11) |
| C5 · ADR-05 · C8 | sim | Fase 2 adiantada com aval (D1 da feature) |
| C7 · ADR-07 | sim | desenho próprio; nada do Typeless |

#### B. Princípios de dados

| # | Respeita? | Nota |
| --- | --- | --- |
| 1–2 | sim | só pares digitados; texto ditado continua só em `dictations` |
| 3 | sim | arquivo numerado, aplicado na abertura em transação (`history/migrations.ts:48-70`), nunca editado |
| 4 | sim | o `config.json` não muda |
| 5 | sim | — |

#### C. Regras mantidas

Conferido, sem desvio (migrations pendentes aplicadas na abertura, cada uma na sua transação, registradas em
`schema_migrations`; retenção, "Nunca guardar" e "Apagar tudo" seguem só em `dictations` — FR-VOCAB-29).

#### D. ADRs que esta spec assume

ADR-09 — um banco local, `node:sqlite`, uma conexão. Dependem dela o §6.5 e o §6.7; se for substituída, esta spec volta
a `proposta`. ADR-01 e ADR-06 como em toda migração.

#### E. Guardrails

Conferido, sem desvio (nenhum banco real no diff nem nos testes — só `:memory:` e pastas temporárias; termos nunca no
log; `DATABASE.md` no mesmo trabalho).

#### F. Violação exige justificativa

Nenhuma além da C8 da feature (Fase 2 na M2), com aval do Victor em 14/dez/2026 (D1).

### 0.1 Diagramas

| # | Diagrama | Seção |
| --- | --- | --- |
| 1 | ER antes e depois | §6.6 |
| 2 | Sequência | §6.8 |
| 3 | Fluxograma | §6.8 |
| 4 | Máquina de estados | N/A — `dictionary_terms` não tem campo de status |

## 1. AS-IS — o formato de hoje

**Código conferido:** `96e1053` · 14/dez/2026 · **Arquivos lidos:** `database/local/0001_init.sql`,
`frontend/src/main/history/migrations.ts`, `history/store.ts`, `history/service.ts`

| Dado | Onde | Formato | Dono no código |
| --- | --- | --- | --- |
| Banco local | `%LOCALAPPDATA%\Touch Speaker\touch-speaker.db` (+ `-wal`, `-shm`) | `dictations` (5 colunas) e `schema_migrations` na versão 1 (`0001_init.sql:4-12`) | `history/store.ts` (`openSqliteHistory`), `history/migrations.ts` (`applyMigrations`) |

**O problema, por evidência:** o dicionário pedido não tem onde morar — o `docs/DATABASE.md` só o planejava, com outro
desenho (`term`, `source`, `use_count`). **Fora desta spec:** o comportamento do dicionário (tela, troca, `prompt`) é da
spec de feature.

## 2. Objetivo, não-objetivos e produto

**Objetivo:** o app abre um banco na versão 1 (ou nenhum banco), cria `dictionary_terms` e passa a versão 2 sem tocar em
nenhuma linha de `dictations`.

**Não-objetivos herdados:** persistir áudio, levar texto ditado para fora da máquina ou guardar chave (C1, C6); mudar o
ditado sob pretexto da migração (C8); editar migration aplicada ou migrar para trás.

- **Da mudança:** importar termos de outro lugar — não há de onde (§8).

### 2.1 Produto

| | |
| --- | --- |
| **Para quem** | Dev multitarefa (Victor) |
| **Dor** | "Os meus ditados antigos não podem sumir porque o app ganhou um dicionário." |
| **Elo do fluxo que protege** | transcrição → inserção (o dicionário) sem quebrar o histórico |
| **Como se mede** | `history_ready.schema_version` 2 e `entries` igual ao de antes; `dictionary_ready` com `terms: 0` na primeira abertura |
| **Custo de não fazer** | o dicionário não tem onde guardar os pares |

## 3. Rastreabilidade

| Origem | Referência | Nota |
| --- | --- | --- |
| Spec de feature | [`dicionario-pessoal`](dicionario-pessoal.md) §9, §15; FR-VOCAB-28, 29 | pede a tabela |
| SDD e código | §9; RISK-070, RISK-075; `history/migrations.ts:48-70`; `history/store.ts` | código como FATO |
| Dados e ADRs | `docs/DATABASE.md#migrations`, `#dictionary_terms` · ADR-09 | — |

## 4. Invariantes preservadas

| Invariante | Como o novo formato garante | Teste |
| --- | --- | --- |
| Os ditados de antes sobrevivem | a `0002` só faz `CREATE TABLE`; nenhum `UPDATE`/`DELETE` | `dictionary-store.test.ts` — "on a database with 0001 and dictations" |
| Migration que falha não deixa meia tabela nem versão gravada | transação de `applyMigrations` | `history-store.test.ts` — "a failing migration rolls back whole" |
| Nenhum texto ditado, áudio ou termo no log | o serviço só loga contagens e nomes de erro | `dictionary-store.test.ts` (dump do log) |
| Retenção e "Apagar tudo" não alcançam o dicionário | os `DELETE` de `history/store.ts` só citam `dictations` | `dictionary-store.test.ts` — "purge, Nunca guardar e Apagar tudo" |

## 5. Limitações corrigidas e mantidas

| Limitação | Evidência | Corrigida / mantida | O que muda, ou por que fica | Verificação ou aval |
| --- | --- | --- | --- | --- |
| App anterior com o banco na versão 2 perde o histórico na tela | `migrations.ts:52-53` (`schema_too_new`) | mantida | rollback raro (Release por tag); reabrir a versão nova devolve tudo | aval do Victor na D2 (14/dez/2026); V-DIC-13 |

## 6. TO-BE

### 6.1 Quem lê e escreve o dado

| Ator | Lê | Escreve | Quando | Nota |
| --- | --- | --- | --- | --- |
| Processo main | sim | sim | `list()` na abertura (cache em memória); `add`/`remove` pelos canais `dictionary:*` | único dono do banco |
| Renderer (janela principal) | não | não | — | só pelos canais, validados no main |
| Usuário editando o arquivo | — | — | — | não suportado; apagar `touch-speaker.db*` à mão apaga também o dicionário |

### 6.2 Requisitos funcionais

Os da feature: FR-VOCAB-28 (aplicar a `0002` junto com as do histórico e carregar os termos, com `dictionary_ready`) e
FR-VOCAB-29 (retenção e "Apagar tudo" não tocam o dicionário). Nenhum FR próprio.

**Casos de borda:** primeiro uso sem banco → `0001` e `0002` na mesma abertura · banco na versão 1 → só a `0002` ·
versão maior que 2 → `schema_too_new`, histórico e dicionário indisponíveis, banco intacto · falha no meio (disco cheio)
→ `ROLLBACK` da `0002`, versão 1 intacta, histórico e dicionário indisponíveis nessa abertura (RISK-075) · duas
instâncias → a segunda sai antes de abrir o banco (`index.ts`, `requestSingleInstanceLock`).

### 6.3 Requisitos não-funcionais

| Categoria | Requisito | Como se verifica |
| --- | --- | --- |
| Integridade | zero linha de `dictations` perdida | teste "on a database with 0001 and dictations" |
| Boot | a `0002` e a carga de 200 termos somam ≤ 50 ms ao `history_ready.open_ms` | V-DIC-11 (PEND-017) |
| Privacidade | termos só no banco local e no `prompt`; nunca no log | teste + revisão |
| Degradação | falha → `history_unavailable` com o nome do erro, ditado normal | `history-service.test.ts` (padrão existente) |
| i18n e fuso | i18n: N/A — sem texto. Fuso: `created_at` ISO-8601 UTC, como `dictations.created_at` | — |

### 6.4 Telas e estados

N/A — sem superfície de tela; a seção Dicionário é da spec de feature.

### 6.5 Arquitetura

| Camada | Onde | Dono | Nota |
| --- | --- | --- | --- |
| Migration | `database/local/0002_dictionary.sql`, copiada para `dist/database/local/` pelo `copy-static.mjs` | main | aplicada por `applyMigrations` |
| Acesso | `dictionary/store.ts` sobre a conexão de `openSqliteHistory` (`HistoryStore.dictionary`, criado só com `schemaVersion ≥ 2`) | main | os três arquivos que tocam o driver: `history/store.ts`, `history/migrations.ts`, `dictionary/store.ts` |

**Ordem no boot:** `loadConfig` → `openHistory` (abre, aplica `0001`/`0002`, purga, `history_ready`) →
`DictionaryService` (`list()`, `dictionary_ready`) → `SessionController`.

### 6.6 Modelo de dados

**Precisa de migration?** sim · **Versão:** `schema_migrations` 1 → 2 · `database/local/0002_dictionary.sql`

| Coluna | Antes | Depois | Mudança |
| --- | --- | --- | --- |
| `dictionary_terms.id` | — | `TEXT PRIMARY KEY` (UUID v4) | novo |
| `dictionary_terms.heard` | — | `TEXT NOT NULL`, `CHECK (length > 0)` | novo |
| `dictionary_terms.heard_key` | — | `TEXT NOT NULL UNIQUE`, `CHECK (length > 0)` — `normalizeForSearch(heard)` | novo |
| `dictionary_terms.written` | — | `TEXT NOT NULL`, `CHECK (length > 0)` | novo |
| `dictionary_terms.created_at` | — | `TEXT NOT NULL` (ISO-8601 UTC, ms) | novo |
| `dictations.*` | 5 colunas | 5 colunas | igual |

```mermaid
erDiagram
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
    DICTIONARY_TERMS {
        string id PK
        string heard
        string heard_key UK
        string written
        string created_at
    }
    SCHEMA_MIGRATIONS ||--|| DICTIONARY_TERMS : "versao 2 cria a tabela"
```

Antes: `DICTATIONS` e `SCHEMA_MIGRATIONS` (versão 1). Depois: as mesmas, mais `DICTIONARY_TERMS` (versão 2), sem chave
estrangeira. **Constraints:** `UNIQUE (heard_key)` sustenta o `duplicate` (FR-VOCAB-07) e é o único índice; os `CHECK`
só barram o vazio — os limites de 60 caracteres e 200 termos ficam no main, para mudarem sem migration nova (D9).

### 6.7 Contrato

**Formato novo:** o `CREATE TABLE` de `database/local/0002_dictionary.sql` (e `docs/DATABASE.md#dictionary_terms`).

**Compatibilidade:** o app novo lê o banco na versão 1 e o migra; o app anterior, com o banco na versão 2, cai em
`schema_too_new` — histórico indisponível, ditado normal (RISK-070).

### 6.8 Fluxo ponta a ponta

```mermaid
sequenceDiagram
    participant I as index.ts
    participant S as history/store.ts
    participant M as history/migrations.ts
    participant B as touch-speaker.db
    participant D as DictionaryService
    participant L as Logger
    I->>S: openSqliteHistory
    S->>B: abre, WAL, secure_delete
    S->>M: applyMigrations
    alt versao maior que 2
        M-->>S: schema_too_new
        S-->>I: erro
        I->>L: history_unavailable - nome
    else versao 1 ou banco novo
        M->>B: BEGIN, CREATE TABLE dictionary_terms, versao 2, COMMIT
        alt falha
            M->>B: ROLLBACK
            S-->>I: erro
            I->>L: history_unavailable - nome
        else ok
            S-->>I: store com dictionary
            I->>L: history_ready - schema_version 2
            I->>D: list na abertura
            D->>L: dictionary_ready - terms, prompt_terms
        end
    end
```

```mermaid
flowchart TD
    A[App abre] --> B{Banco abre?}
    B -- nao --> X[Historico e dicionario indisponiveis, ditado normal - FR-VOCAB-11]
    B -- sim --> C{Versao conhecida?}
    C -- maior que 2 --> X
    C -- 1 ou nenhuma --> D[Aplica 0002 em transacao]
    C -- 2 --> F[Nada a aplicar]
    D --> E{Aplicou?}
    E -- nao --> X
    E -- sim --> F
    F --> G[Termos no cache, dictionary_ready - FR-VOCAB-28]
    G --> H[Retencao e Apagar tudo so em dictations - FR-VOCAB-29]
```

## 7. Critérios de equivalência e de aceite

| # | Critério | Verifica |
| --- | --- | --- |
| 1 | DADO um banco com a `0001` e ditados QUANDO o app novo abre ENTÃO `schema_migrations` chega a 2, os ditados continuam e `dictionary_ready` sai com `terms: 0` | FR-VOCAB-28; §4 |
| 2 | DADO uma `0002` que falha QUANDO o app abre ENTÃO nada dela fica, a versão continua 1 e o histórico fica indisponível como hoje | §4; RISK-075 |
| 3 | DADO termos gravados QUANDO a retenção purga ou a pessoa usa "Apagar tudo" ENTÃO `dictionary_terms` fica com as mesmas linhas | FR-VOCAB-29 |
| 4 | DADO o banco na versão 2 QUANDO uma versão anterior do app abre ENTÃO o histórico aparece indisponível e o ditado funciona; reabrir a versão nova devolve tudo | §6.7; RISK-070 (V-DIC-13) |

## 8. Dados a importar

N/A — sem mudança de formato de dado existente: a tabela nasce vazia e nada é copiado nem transformado.

## 9. Riscos de migração

| # | Risco | Tipo | Prob. | Impacto | Mitigação | Ligação |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Versão anterior do app sem histórico depois da migração | compatibilidade | baixa | médio | aceito na D2; reabrir a versão nova; ensaio V-DIC-13 | RISK-070 |
| 2 | A `0002` falha ao aplicar | operação | baixa | médio | DDL de uma tabela, transação, testes em banco limpo e com dados | RISK-075 |
| 3 | Termos com nomes de pessoas em texto puro no banco | privacidade | média | baixo | mesma proteção do histórico (conta do sistema), `secure_delete`, nunca no log | RISK-074, RISK-030 |

## 10. Validação

| Camada | Onde | O que cobre |
| --- | --- | --- |
| Unidade | `src/test/dictionary-store.test.ts` (TEST-045), `src/test/history-store.test.ts` (TEST-015, versões revistas) | critérios 1–3 |
| Tipos | `npm run typecheck` | `HistoryStore.dictionary`, `DictionaryStore` |
| Ensaio com dado real | máquina do Victor (V-DIC-13 da feature, PEND-017) | critério 4; cópia do banco fora do repositório |

## 11. Alternativas consideradas

| Alternativa | Por que foi rejeitada |
| --- | --- |
| Não migrar: pares no `config.json` | conteúdo pessoal na pasta Roaming, arquivo regravado inteiro pela fila; o SDD já planejava a tabela (alternativa da feature, §12) |
| Arquivo SQLite só do dicionário | segunda conexão e segundo caminho de migrations, contra a ADR-09 |
| O desenho planejado (`term`, `source`, `use_count`) | o pedido é um par; `learned` e `use_count` são não-objetivos da feature |

## 12. Rollout e rollback

1. **Ordem:** formato em `DATABASE.md` → testes → código → ensaio (V-DIC-13) → commit.
2. **Backup:** nenhum automático (a `0002` só cria tabela); o ensaio usa uma cópia manual do `touch-speaker.db` fora do
   repositório.
3. **Ponto de não retorno e app antigo:** a primeira abertura grava a versão 2; o app anterior abre com o histórico
   indisponível e dita normalmente.
4. **Rollback:** reverter o commit e reabrir a versão nova, ou, com o app fechado, apagar `touch-speaker.db`, `-wal` e
   `-shm` (perde histórico e dicionário) ou restaurar a cópia do item 2.

## 13. Impacto na documentação

- [x] `docs/DATABASE.md` (tabela, versão 2, três arquivos que tocam o driver) e `docs/CHANGELOG.md`.
- [x] SDD §9 e os RISK-070, RISK-075 (registrados na `dicionario-pessoal`).
- [x] `docs/API.md` (canais `dictionary:*`); `docs/DECISIONS.md` (nota de consequência na ADR-09).

## 14. Decisões em aberto

Nenhuma: as decisões são as D2 e D3 da `dicionario-pessoal`, aceitas pelo Victor em 14/dez/2026.

## 15. Anexo — task

**`dictionary_terms` — migração 1 → 2** · milestone `M2` · *Objetivo:* a tabela existe e o histórico continua · *Requisitos:*
FR-VOCAB-28, 29 · *Resultados:* `0002_dictionary.sql`, `dictionary/store.ts`, testes.

1. [x] T1 — formato em `docs/DATABASE.md` (§6.7).
2. [x] T2 — testes do §10.
3. [x] T3 — migration e `dictionary/store.ts` (FR-VOCAB-28).
4. [ ] T4 — ensaio com dado real e rollback conferido (V-DIC-13, PEND-017).
5. [x] T5 — documentação afetada (§13).
6. [x] T6 — testes + self-review.

## Gate — Definition of Ready da migração

Herdado do template, não repetir.

| Item | Passa / não passa | Motivo |
| --- | --- | --- |
| 1-R Marcadores | passa | nenhum `[PRECISA ESCLARECER]` |
| 2 Diagramas | passa | ER, sequência e fluxograma; estados N/A com motivo |
| 3 §2.1 e critérios | passa | §2.1 e §7 |
| 4 Formato fechado | passa | §6.6; §8 N/A com motivo |
| 5 Constituição | passa | §0 |
| 6 Rollback | passa | §12 |
| 1-E Nenhum marcador | passa | — |
| 7 `DATABASE.md` antes do código | passa | no mesmo trabalho |
| 8 ADRs aceitas | passa | ADR-09 aceita |

## Definition of Done da migração

Herdada do template, não repetir. Falta só o ensaio com dado real (T4, V-DIC-13).
