// The card Microfone of Início (spec microfone-e-atalho FR-UI-80…85, D2, D13): its state in the precedence of
// FR-UI-83, the validation of the device list the pill sends (mic-devices:result) and of microphone:set, and the
// request/answer with the pill. The pill lists the devices: it is the renderer that opens them, and the Chromium id
// of a microphone is per origin (RISK-079). Names and ids never go to the log (RISK-085). Pure: no `electron`.
import { randomUUID } from 'node:crypto';
import { Channel, type MicDevice, type MicrophoneStatus } from '../shared/ipc';
import type { MicrophoneState } from './permissions';

export const MAX_DEVICES = 32;
export const MAX_DEVICE_ID = 512;
export const MAX_DEVICE_LABEL = 256;
/** A pill that does not answer within this time: no list, the state only by the permission. */
export const DEVICES_TIMEOUT_MS = 2000;
/** Chromium's virtual entries: "Padrão do sistema" is the `null` choice, not one of them. */
const VIRTUAL_IDS = new Set(['default', 'communications']);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * FR-UI-83: Sem permissão › Nenhum microfone › Microfone escolhido não encontrado › Pronto. `devices` null = the pill
 * did not answer: only the permission decides. `deniedByTest`: the last test ended mic_denied (FR-UI-85, RISK-081).
 */
export function microphoneStatus(
  permission: MicrophoneState,
  devices: readonly MicDevice[] | null,
  chosenId: string | null,
  deniedByTest = false,
): MicrophoneStatus {
  if (deniedByTest || permission === 'denied' || permission === 'restricted') return 'no_permission';
  if (devices === null) return 'ready';
  if (devices.length === 0) return 'no_device';
  if (chosenId !== null && !devices.some((d) => d.id === chosenId)) return 'chosen_missing';
  return 'ready';
}

/** mic-devices:result from the pill: ≤ 32 items, id ≤ 512, label ≤ 256, never Chromium's virtual entries. */
export function asMicDevicesResult(payload: unknown): { requestId: string; devices: MicDevice[] } | null {
  if (!isRecord(payload) || typeof payload.requestId !== 'string' || !Array.isArray(payload.devices)) return null;
  if (payload.devices.length > MAX_DEVICES) return null;
  const devices: MicDevice[] = [];
  for (const d of payload.devices as unknown[]) {
    if (!isRecord(d) || typeof d.id !== 'string' || typeof d.label !== 'string') return null;
    if (d.id.length === 0 || d.id.length > MAX_DEVICE_ID || d.label.length > MAX_DEVICE_LABEL) return null;
    if (!VIRTUAL_IDS.has(d.id)) devices.push({ id: d.id, label: d.label });
  }
  return { requestId: payload.requestId, devices };
}

/** microphone:set — `{ deviceId: string (1–512) | null }` and nothing else. */
export function asMicrophoneSetInput(args: readonly unknown[]): { deviceId: string | null } | null {
  const [p] = args;
  if (args.length !== 1 || !isRecord(p) || Object.keys(p).length !== 1 || !Object.hasOwn(p, 'deviceId')) return null;
  const id = p.deviceId;
  if (id === null) return { deviceId: null };
  return typeof id === 'string' && id.length > 0 && id.length <= MAX_DEVICE_ID ? { deviceId: id } : null;
}

export interface DeviceListerDeps {
  toPill(channel: string, payload: unknown): void;
  schedule?: (fn: () => void, ms: number) => () => void;
  newId?: () => string;
}

const defaultSchedule = (fn: () => void, ms: number): (() => void) => {
  const handle = setTimeout(fn, ms);
  return () => clearTimeout(handle);
};

/** Asks the pill for its microphones; answers null after 2 s without an answer. */
export class DeviceLister {
  private readonly pending = new Map<string, { resolve: (d: MicDevice[] | null) => void; cancel: () => void }>();

  constructor(private readonly deps: DeviceListerDeps) {}

  list(): Promise<MicDevice[] | null> {
    const requestId = (this.deps.newId ?? randomUUID)();
    return new Promise((resolve) => {
      const cancel = (this.deps.schedule ?? defaultSchedule)(() => this.settle(requestId, null), DEVICES_TIMEOUT_MS);
      this.pending.set(requestId, { resolve, cancel });
      this.deps.toPill(Channel.MicDevicesRequest, { requestId });
    });
  }

  /** mic-devices:result, already from the pill; false = malformed or not asked for. */
  onResult(payload: unknown): boolean {
    const result = asMicDevicesResult(payload);
    if (!result || !this.pending.has(result.requestId)) return false;
    this.settle(result.requestId, result.devices);
    return true;
  }

  private settle(requestId: string, devices: MicDevice[] | null): void {
    const entry = this.pending.get(requestId);
    if (!entry) return;
    this.pending.delete(requestId);
    entry.cancel();
    entry.resolve(devices);
  }
}
