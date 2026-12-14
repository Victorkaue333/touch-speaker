// What counts as a valid Release of the app (spec atualizacao-automatica FR-PKG-32, FR-PKG-35, D16; ADR-15): the
// JSON of GET releases/latest, the line of the installer in SHA256SUMS.txt, and the version comparison. Strict and
// failing closed — anything unexpected is "invalid", never a download. Pure: no `electron`, no network (TEST-040).

export const RELEASE_OWNER = 'Victorkaue333';
export const RELEASE_REPO = 'touch-speaker';
export const LATEST_RELEASE_URL = `https://api.github.com/repos/${RELEASE_OWNER}/${RELEASE_REPO}/releases/latest`;
/** The only page the macOS button opens (FR-PKG-30). */
export const RELEASES_PAGE_URL = `https://github.com/${RELEASE_OWNER}/${RELEASE_REPO}/releases/latest`;
/** Fixed names, without version (spec distribuicao-windows-macos FR-PKG-16; electron-builder.yml). */
export const WIN_INSTALLER_NAME = 'Touch-Speaker-Setup-win-x64.exe';
/** The macOS image: only looked for, never downloaded — a Release without it offers nothing on the Mac (D21). */
export const MAC_IMAGE_NAME = 'Touch-Speaker-mac-arm64.dmg';
export const SUMS_NAME = 'SHA256SUMS.txt';
export const MAX_INSTALLER_BYTES = 300 * 1024 * 1024;
export const MAX_SUMS_BYTES = 16 * 1024;

export type Version = readonly [number, number, number];

/** `<n>.<n>.<n>`, digits only (no sign, suffix or space); each part a safe integer. */
export function parseVersion(text: unknown): Version | null {
  if (typeof text !== 'string') return null;
  const m = /^(\d{1,9})\.(\d{1,9})\.(\d{1,9})$/.exec(text);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** The version of a tag `v<n>.<n>.<n>`, or null for any other format (`v0.2.1-beta`, `v0.2`, `0.2.1`). */
export function tagVersion(tag: unknown): string | null {
  if (typeof tag !== 'string' || !tag.startsWith('v')) return null;
  const version = tag.slice(1);
  return parseVersion(version) ? version : null;
}

/** Part by part, as integers: `0.10.0` > `0.9.9` (RISK-063). */
export function compareVersions(a: Version, b: Version): number {
  for (let i = 0; i < 3; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** `latest` is a valid version strictly greater than `current` (an unreadable `current` offers nothing). */
export function isNewer(latest: string, current: string): boolean {
  const l = parseVersion(latest);
  const c = parseVersion(current);
  return l !== null && c !== null && compareVersions(l, c) > 0;
}

/** The exact download URL of `name` in the Release `tag` of this repository (FR-PKG-35). */
export function assetUrl(tag: string, name: string): string {
  return `https://github.com/${RELEASE_OWNER}/${RELEASE_REPO}/releases/download/${tag}/${name}`;
}

export interface ReleaseAsset {
  url: string;
  size: number;
}

export type ReleaseRead =
  | { kind: 'invalid' }
  /** A tag in another format: "no update", not an error (FR-PKG-32). */
  | { kind: 'other_tag' }
  /** macOS: a Release published without the Mac build (D21) — "no update" there, not an error. */
  | { kind: 'no_mac_build' }
  | { kind: 'ok'; tag: string; version: string; sums: ReleaseAsset; installer: ReleaseAsset | null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function findAsset(assets: unknown[], tag: string, name: string, maxBytes: number): ReleaseAsset | null | 'invalid' {
  const found = assets.filter((a) => isRecord(a) && a.name === name);
  if (found.length === 0) return null;
  const asset = found[0];
  if (found.length > 1 || !isRecord(asset)) return 'invalid';
  const { size, browser_download_url: url } = asset;
  if (url !== assetUrl(tag, name)) return 'invalid';
  if (typeof size !== 'number' || !Number.isInteger(size) || size <= 0 || size > maxBytes) return 'invalid';
  return { url, size };
}

/**
 * The JSON of releases/latest. Required: `draft` and `prerelease` false, a `v<n>.<n>.<n>` tag, SHA256SUMS.txt and —
 * when `needsInstaller` (Windows) — the installer, each by its exact name, once, at exactly
 * https://github.com/<owner>/<repo>/releases/download/<tag>/<name>, with a declared size within the limit.
 */
export function readRelease(json: unknown, needsInstaller: boolean): ReleaseRead {
  if (!isRecord(json) || json.draft !== false || json.prerelease !== false || !Array.isArray(json.assets)) return { kind: 'invalid' };
  const tag = json.tag_name;
  if (typeof tag !== 'string') return { kind: 'invalid' };
  const version = tagVersion(tag);
  if (!version) return { kind: 'other_tag' };
  const sums = findAsset(json.assets, tag, SUMS_NAME, MAX_SUMS_BYTES);
  if (sums === null || sums === 'invalid') return { kind: 'invalid' };
  const installer = needsInstaller ? findAsset(json.assets, tag, WIN_INSTALLER_NAME, MAX_INSTALLER_BYTES) : null;
  if (needsInstaller && (installer === null || installer === 'invalid')) return { kind: 'invalid' };
  if (!needsInstaller) {
    const image = findAsset(json.assets, tag, MAC_IMAGE_NAME, MAX_INSTALLER_BYTES);
    if (image === 'invalid') return { kind: 'invalid' };
    if (image === null) return { kind: 'no_mac_build' };
  }
  return { kind: 'ok', tag, version, sums, installer: installer === 'invalid' ? null : installer };
}

/**
 * The SHA-256 of `name` in a SHA256SUMS.txt made by `sha256sum` (`<64 hex>  <name>`, or ` *<name>` in binary mode),
 * lowercased; null when the file is too big, the line is missing or repeated, or the hash is not exactly 64 hex.
 */
export function findChecksum(sums: string, name: string): string | null {
  if (sums.length > MAX_SUMS_BYTES) return null;
  const hashes: string[] = [];
  for (const line of sums.split(/\r?\n/)) {
    const m = /^(\S+) [ *](.+)$/.exec(line);
    if (!m || m[2] !== name) continue;
    const hash = m[1] ?? '';
    if (!/^[0-9a-fA-F]{64}$/.test(hash)) return null;
    hashes.push(hash.toLowerCase());
  }
  return hashes.length === 1 ? (hashes[0] ?? null) : null;
}
