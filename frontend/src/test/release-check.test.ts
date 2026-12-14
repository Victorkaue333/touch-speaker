import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assetUrl,
  compareVersions,
  findChecksum,
  isNewer,
  MAX_INSTALLER_BYTES,
  parseVersion,
  readRelease,
  SUMS_NAME,
  tagVersion,
  MAC_IMAGE_NAME,
  WIN_INSTALLER_NAME,
} from '../main/release-check';

// TEST-040 — spec atualizacao-automatica §14 (FR-PKG-32, FR-PKG-35, D16; crit. 15 and 16; RISK-063, RISK-065).

const HASH = 'a'.repeat(64);

function release(tag = 'v0.2.1', overrides: Record<string, unknown> = {}, assets?: unknown[]) {
  return {
    tag_name: tag,
    draft: false,
    prerelease: false,
    assets: assets ?? [
      { name: WIN_INSTALLER_NAME, size: 107_000_000, browser_download_url: assetUrl(tag, WIN_INSTALLER_NAME) },
      { name: 'Touch-Speaker-mac-arm64.dmg', size: 110_000_000, browser_download_url: assetUrl(tag, 'Touch-Speaker-mac-arm64.dmg') },
      { name: SUMS_NAME, size: 300, browser_download_url: assetUrl(tag, SUMS_NAME) },
    ],
    ...overrides,
  };
}

describe('versions (FR-PKG-32)', () => {
  it('only v<n>.<n>.<n> with digits is a release tag', () => {
    assert.equal(tagVersion('v0.10.0'), '0.10.0');
    for (const tag of ['v0.2.1-beta', 'v0.2', '0.2.1', 'V0.2.1', 'v0.2.1 ', 'v+1.0.0', 'v1.0.0.0', 'v-1.0.0', '', 42, null]) {
      assert.equal(tagVersion(tag), null, String(tag));
    }
    assert.equal(parseVersion('1.2.3')?.join(), '1,2,3');
    assert.equal(parseVersion('1.2.x'), null);
  });

  it('compares part by part as integers: 0.10.0 > 0.9.9 (RISK-063)', () => {
    assert.ok(isNewer('0.10.0', '0.9.9'));
    assert.ok(isNewer('1.0.0', '0.99.99'));
    assert.ok(isNewer('0.2.1', '0.2.0'));
    assert.ok(!isNewer('0.2.0', '0.2.0'));
    assert.ok(!isNewer('0.1.9', '0.2.0'));
    assert.ok(!isNewer('0.3.0', 'dev'));
    assert.equal(compareVersions([0, 10, 0], [0, 9, 9]) > 0, true);
  });
});

describe('readRelease (FR-PKG-35)', () => {
  it('a valid Release gives the version, the sums and the installer at their exact URLs', () => {
    const read = readRelease(release(), true);
    assert.equal(read.kind, 'ok');
    if (read.kind !== 'ok') return;
    assert.equal(read.version, '0.2.1');
    assert.equal(read.installer?.url, `https://github.com/Victorkaue333/touch-speaker/releases/download/v0.2.1/${WIN_INSTALLER_NAME}`);
    assert.equal(read.sums.url, `https://github.com/Victorkaue333/touch-speaker/releases/download/v0.2.1/${SUMS_NAME}`);
  });

  it('macOS does not need the Windows installer, but the .dmg; without it, "no update" (D21)', () => {
    const tag = 'v0.2.1';
    const dmg = { name: MAC_IMAGE_NAME, size: 110_000_000, browser_download_url: assetUrl(tag, MAC_IMAGE_NAME) };
    const sums = { name: SUMS_NAME, size: 300, browser_download_url: assetUrl(tag, SUMS_NAME) };
    assert.equal(readRelease(release(tag, {}, [dmg, sums]), false).kind, 'ok');
    assert.equal(readRelease(release(tag, {}, [sums]), false).kind, 'no_mac_build');
    // Windows-only Release (the Mac build did not come out): Windows still finds the .exe and its line.
    const exe = { name: WIN_INSTALLER_NAME, size: 107_000_000, browser_download_url: assetUrl(tag, WIN_INSTALLER_NAME) };
    assert.equal(readRelease(release(tag, {}, [exe, sums]), true).kind, 'ok');
    assert.equal(readRelease(release(tag, {}, [exe, sums]), false).kind, 'no_mac_build');
    assert.equal(readRelease(release(tag, {}, [{ ...dmg, browser_download_url: assetUrl('v9.9.9', MAC_IMAGE_NAME) }, sums]), false).kind, 'invalid');
    assert.equal(readRelease(release(tag, {}, [{ name: SUMS_NAME, size: 300, browser_download_url: assetUrl(tag, SUMS_NAME) }]), true).kind, 'invalid');
  });

  it('a tag in another format is "no update", not an error', () => {
    assert.equal(readRelease(release('v0.3.0-beta.1'), true).kind, 'other_tag');
  });

  it('draft, prerelease, missing or wrong fields are invalid', () => {
    for (const json of [
      null,
      [],
      'release',
      release('v0.2.1', { draft: true }),
      release('v0.2.1', { prerelease: true }),
      release('v0.2.1', { draft: undefined }),
      release('v0.2.1', { assets: 'x' }),
      release('v0.2.1', { tag_name: 7 }),
    ]) {
      assert.equal(readRelease(json, true).kind, 'invalid', JSON.stringify(json));
    }
  });

  it('URLs only of this repository and this tag, over https (crit. 16)', () => {
    const tag = 'v0.2.1';
    const good = assetUrl(tag, WIN_INSTALLER_NAME);
    for (const url of [
      good.replace('Victorkaue333', 'someone'),
      good.replace('/touch-speaker/', '/touch-speaker2/'),
      good.replace('/v0.2.1/', '/v0.2.0/'),
      good.replace('https:', 'http:'),
      good.replace('github.com', 'evil.example'),
      `${good}?x=1`,
      good.replace(WIN_INSTALLER_NAME, 'other.exe'),
    ]) {
      const assets = [
        { name: WIN_INSTALLER_NAME, size: 1000, browser_download_url: url },
        { name: SUMS_NAME, size: 300, browser_download_url: assetUrl(tag, SUMS_NAME) },
      ];
      assert.equal(readRelease(release(tag, {}, assets), true).kind, 'invalid', url);
    }
  });

  it('missing SHA256SUMS.txt, a renamed or repeated installer, or a size out of range is invalid', () => {
    const tag = 'v0.2.1';
    const installer = (size: unknown) => ({ name: WIN_INSTALLER_NAME, size, browser_download_url: assetUrl(tag, WIN_INSTALLER_NAME) });
    const sums = { name: SUMS_NAME, size: 300, browser_download_url: assetUrl(tag, SUMS_NAME) };
    for (const assets of [
      [installer(1000)],
      [sums, { ...installer(1000), name: 'Touch-Speaker-Setup-0.2.1-win-x64.exe' }],
      [sums, installer(1000), installer(1000)],
      [sums, installer(MAX_INSTALLER_BYTES + 1)],
      [sums, installer(0)],
      [sums, installer('1000')],
      [{ ...sums, size: 17 * 1024 }, installer(1000)],
    ]) {
      assert.equal(readRelease(release(tag, {}, assets), true).kind, 'invalid', JSON.stringify(assets));
    }
  });
});

describe('findChecksum (FR-PKG-26, FR-PKG-35)', () => {
  it('reads the line of sha256sum, in text or binary mode, lowercased', () => {
    const sums = `${'b'.repeat(64)}  Touch-Speaker-mac-arm64.dmg\n${HASH.toUpperCase()}  ${WIN_INSTALLER_NAME}\n`;
    assert.equal(findChecksum(sums, WIN_INSTALLER_NAME), HASH);
    assert.equal(findChecksum(`${HASH} *${WIN_INSTALLER_NAME}\r\n`, WIN_INSTALLER_NAME), HASH);
  });

  it('63 or 65 characters, not hex, another name, a repeated line or a huge file → null', () => {
    for (const sums of [
      `${'a'.repeat(63)}  ${WIN_INSTALLER_NAME}`,
      `${'a'.repeat(65)}  ${WIN_INSTALLER_NAME}`,
      `${'g'.repeat(64)}  ${WIN_INSTALLER_NAME}`,
      `${HASH}  Touch-Speaker-Setup-win-x64.exe.bak`,
      `${HASH}  ${WIN_INSTALLER_NAME}\n${HASH}  ${WIN_INSTALLER_NAME}`,
      `${HASH}  ${WIN_INSTALLER_NAME}\n${'x'.repeat(17 * 1024)}`,
      '',
    ]) {
      assert.equal(findChecksum(sums, WIN_INSTALLER_NAME), null, sums.slice(0, 80));
    }
  });
});
