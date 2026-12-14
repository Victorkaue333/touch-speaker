// The real UpdatePort (spec atualizacao-automatica §8, ADR-15): fetch of the Node, the update folder
// (%LOCALAPPDATA%\Touch Speaker\updates\, never the Roaming profile), node:crypto and a detached child process.
// Only HTTPS; the installer only ever runs from the update folder, never from a path that came from the network or
// the window. No `electron` import: the browser opener comes in.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { UpdateErrorCode } from '../shared/ipc';
import { RELEASES_PAGE_URL, WIN_INSTALLER_NAME } from './release-check';
import type { DownloadOutcome, FetchOutcome, UpdatePort } from './update-controller';

export const UPDATES_DIR_NAME = 'updates';
const REQUEST_TIMEOUT_MS = 10_000;
/** No total timeout for the installer: only this long without a byte (spec §10). */
const DOWNLOAD_IDLE_MS = 30_000;
const MAX_JSON_BYTES = 1024 * 1024;
const HEADERS = { Accept: 'application/vnd.github+json', 'User-Agent': 'Touch-Speaker' };

export interface UpdatePortOptions {
  /** The update folder, or null when it cannot exist (no LOCALAPPDATA): downloads fail with write_failed. */
  dir: string | null;
  openExternal: (url: string) => Promise<void>;
  fetchImpl?: typeof fetch;
}

function statusCode(status: number): UpdateErrorCode {
  if (status === 403 || status === 429) return 'rate_limited';
  if (status === 404) return 'not_found';
  return 'unknown';
}

/** Reads a body up to `maxBytes`, or null past it. */
async function readLimited(response: Response, maxBytes: number): Promise<Buffer | null> {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  if (!response.body) return Buffer.alloc(0);
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.byteLength;
    if (total > maxBytes) return null;
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export function createUpdatePort(opts: UpdatePortOptions): UpdatePort {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const installer = opts.dir ? path.join(opts.dir, WIN_INSTALLER_NAME) : null;
  const part = installer ? `${installer}.part` : null;

  const get = async (url: string, maxBytes: number, headers: Record<string, string>): Promise<FetchOutcome<Buffer>> => {
    let response: Response;
    try {
      response = await fetchImpl(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch {
      return { ok: false, code: 'offline' };
    }
    if (!response.ok) return { ok: false, code: statusCode(response.status), status: response.status };
    if (!response.url.startsWith('https://')) return { ok: false, code: 'invalid_release' };
    try {
      const body = await readLimited(response, maxBytes);
      return body ? { ok: true, value: body } : { ok: false, code: 'invalid_release' };
    } catch {
      return { ok: false, code: 'offline' };
    }
  };

  const remove = (file: string | null) => {
    if (!file) return;
    try {
      fs.rmSync(file, { force: true });
    } catch {
      // Locked or already gone: the next opening empties the folder (FR-PKG-39).
    }
  };

  return {
    async getJson(url) {
      const got = await get(url, MAX_JSON_BYTES, HEADERS);
      if (!got.ok) return got;
      try {
        return { ok: true, value: JSON.parse(got.value.toString('utf8')) as unknown };
      } catch {
        return { ok: false, code: 'invalid_release' };
      }
    },

    async getText(url, maxBytes) {
      const got = await get(url, maxBytes, { 'User-Agent': HEADERS['User-Agent'] });
      return got.ok ? { ok: true, value: got.value.toString('utf8') } : got;
    },

    async download(url, maxBytes, onBytes): Promise<DownloadOutcome> {
      if (!opts.dir || !part) return { ok: false, code: 'write_failed' };
      const abort = new AbortController();
      let idle = setTimeout(() => abort.abort(), DOWNLOAD_IDLE_MS);
      const touch = () => {
        clearTimeout(idle);
        idle = setTimeout(() => abort.abort(), DOWNLOAD_IDLE_MS);
      };
      let file: fs.promises.FileHandle | null = null;
      try {
        let response: Response;
        try {
          response = await fetchImpl(url, { headers: { 'User-Agent': HEADERS['User-Agent'] }, redirect: 'follow', signal: abort.signal });
        } catch {
          return { ok: false, code: 'offline' };
        }
        if (!response.ok) return { ok: false, code: statusCode(response.status), status: response.status };
        if (!response.url.startsWith('https://') || !response.body) return { ok: false, code: 'invalid_release' };
        const declared = Number(response.headers.get('content-length'));
        if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, code: 'invalid_release' };
        try {
          await fs.promises.mkdir(opts.dir, { recursive: true });
          file = await fs.promises.open(part, 'w');
        } catch {
          return { ok: false, code: 'write_failed' };
        }
        const hash = createHash('sha256');
        let bytes = 0;
        try {
          for await (const chunk of response.body) {
            touch();
            bytes += chunk.byteLength;
            if (bytes > maxBytes) {
              abort.abort();
              return { ok: false, code: 'invalid_release' };
            }
            hash.update(chunk);
            try {
              await file.write(chunk);
            } catch {
              return { ok: false, code: 'write_failed' };
            }
            onBytes(bytes);
          }
        } catch {
          return { ok: false, code: 'offline' };
        }
        return { ok: true, sha256: hash.digest('hex'), bytes };
      } finally {
        clearTimeout(idle);
        await file?.close().catch(() => undefined);
      }
    },

    commitDownload() {
      if (!part || !installer) return false;
      try {
        fs.renameSync(part, installer);
        return true;
      } catch {
        return false;
      }
    },

    discardDownload() {
      remove(part);
      remove(installer);
    },

    async hashInstaller() {
      if (!installer) return null;
      try {
        const hash = createHash('sha256');
        for await (const chunk of fs.createReadStream(installer)) hash.update(chunk as Buffer);
        return hash.digest('hex');
      } catch {
        return null;
      }
    },

    launchInstaller(args) {
      const file = installer;
      if (!file) return Promise.resolve(false);
      return new Promise<boolean>((resolve) => {
        try {
          const child = spawn(file, [...args], { detached: true, stdio: 'ignore', windowsHide: false });
          // A detached spawn reports failure through 'error', never by throwing.
          child.once('error', () => resolve(false));
          child.once('spawn', () => {
            child.unref();
            resolve(true);
          });
        } catch {
          resolve(false);
        }
      });
    },

    openReleasePage() {
      void opts.openExternal(RELEASES_PAGE_URL).catch(() => undefined);
    },

    clearFolder() {
      if (!opts.dir) return;
      let names: string[];
      try {
        names = fs.readdirSync(opts.dir);
      } catch {
        return; // no folder yet
      }
      for (const name of names) remove(path.join(opts.dir, name));
    },
  };
}
