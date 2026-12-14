-- 0002_dictionary — the personal dictionary (spec dicionario-pessoal §9, spec dicionario-dados-v1 §6.6).
-- Pairs "quando ouvir" → "escrever" typed by the person. Never audio, never dictated text.
-- The limits (60 characters, 200 terms) live in main, not here: an applied migration never changes (D9).
-- Applied by frontend/src/main/history/migrations.ts inside a transaction; never edited once applied.
CREATE TABLE dictionary_terms (
  id          TEXT PRIMARY KEY,                                    -- UUID v4
  heard       TEXT NOT NULL CHECK (length(heard) > 0),              -- "quando ouvir", as typed (trimmed)
  heard_key   TEXT NOT NULL UNIQUE CHECK (length(heard_key) > 0),  -- normalizeForSearch(heard)
  written     TEXT NOT NULL CHECK (length(written) > 0),            -- "escrever", as typed (trimmed)
  created_at  TEXT NOT NULL                                        -- ISO-8601 UTC, with ms
);
