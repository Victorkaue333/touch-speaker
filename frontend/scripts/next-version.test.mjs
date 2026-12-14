// TEST-059 (spec atualizacao-automatica D18, FR-PKG-41): the version of the automatic Release of a push to main.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { nextVersion, tagVersions } from './next-version.mjs';

const lsRemote = (...tags) => tags.map((t, i) => `${String(i).padStart(40, 'a')}\trefs/tags/${t}`).join('\n');

describe('nextVersion (TEST-059)', () => {
  it('raises the last number of the highest tag', () => {
    assert.equal(nextVersion(lsRemote('v0.1.0', 'v0.2.1', 'v0.2.2'), '0.2.2'), '0.2.3');
  });

  it('compares number by number, not as text or by date', () => {
    assert.equal(nextVersion(lsRemote('v0.10.0', 'v0.9.9'), '0.1.0'), '0.10.1');
    assert.equal(nextVersion(lsRemote('v0.2.10', 'v0.2.9'), '0.2.0'), '0.2.11');
  });

  it('takes package.json when it is higher (the middle number raised by hand)', () => {
    assert.equal(nextVersion(lsRemote('v0.2.7'), '0.3.0'), '0.3.0');
    assert.equal(nextVersion(lsRemote('v0.2.7'), '1.0.0'), '1.0.0');
  });

  it('ignores package.json when it is not higher than the last tag', () => {
    assert.equal(nextVersion(lsRemote('v0.3.0'), '0.3.0'), '0.3.1');
    assert.equal(nextVersion(lsRemote('v0.3.4'), '0.2.2'), '0.3.5');
  });

  it('counts only strict vN.N.N tags', () => {
    assert.deepEqual(tagVersions(lsRemote('v0.2.1', 'v0.9.0-beta', 'v1.0', '2.0.0', 'v0.2.1^{}', 'vx.1.1')), [[0, 2, 1]]);
    assert.equal(nextVersion(lsRemote('v0.9.0-beta', 'v0.2.1'), '0.2.1'), '0.2.2');
  });

  it('with no tag at all, uses package.json', () => {
    assert.equal(nextVersion('', '0.2.2'), '0.2.2');
  });

  it('refuses an unreadable package version', () => {
    assert.throws(() => nextVersion(lsRemote('v0.2.2'), '0.2'), /N\.N\.N/);
  });

  it('works as the CLI of the workflow (tags on stdin, version as argument)', () => {
    const script = fileURLToPath(new URL('./next-version.mjs', import.meta.url));
    const out = execFileSync(process.execPath, [script, '0.2.2'], { input: lsRemote('v0.2.1', 'v0.2.2') }).toString();
    assert.equal(out, '0.2.3\n');
  });
});
