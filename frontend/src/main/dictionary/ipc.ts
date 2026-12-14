// Validation of the dictionary:* payloads (spec dicionario-pessoal §10, FR-VOCAB-30): the renderer is untrusted.
// Exactly the keys of §10 with the right types and sizes, or the message is dropped (ipc_rejected) without touching
// the database. The rules of the fields themselves (FR-VOCAB-06) answer `invalid` in the service. dictionary:list
// takes no argument (isEmptyPayload); the sender check is the main window's (FR-UI-33). Pure (TEST-044).
import { asHistoryIdInput } from '../history/ipc';
import { hasExactKeys, isPlainRecord } from '../main-window-ipc';

/** UTF-16 units of each field before validation; real values have at most 60 characters. */
export const MAX_TERM_INPUT = 200;

const field = (value: unknown): value is string => typeof value === 'string' && value.length <= MAX_TERM_INPUT;

/** dictionary:add — `{ heard, written }`, two strings, and nothing else. */
export function asDictionaryAddInput(args: readonly unknown[]): { heard: string; written: string } | null {
  const [payload] = args;
  if (args.length !== 1 || !isPlainRecord(payload) || !hasExactKeys(payload, ['heard', 'written'])) return null;
  return field(payload.heard) && field(payload.written) ? { heard: payload.heard, written: payload.written } : null;
}

/** dictionary:delete — `{ id }`, a UUID v4: the same shape as history:delete. */
export const asDictionaryIdInput = asHistoryIdInput;
