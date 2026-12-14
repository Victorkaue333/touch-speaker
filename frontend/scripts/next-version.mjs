// The version of the automatic Release of a push to main (spec atualizacao-automatica D18, FR-PKG-41; TEST-059):
// the highest `vN.N.N` tag with the last number + 1, or the version of package.json when it is higher than that
// tag (the middle number, raised by hand). Only strict `vN.N.N` tags count, compared number by number, as in
// src/main/release-check.ts. The workflow feeds it the output of `git ls-remote --tags` on stdin:
//   git ls-remote --tags --refs origin 'v*' | node scripts/next-version.mjs "$(node -p "require('./package.json').version")"

/** `N.N.N`, digits only, or null. */
export function parseVersion(text) {
  const m = /^(\d{1,9})\.(\d{1,9})\.(\d{1,9})$/.exec(String(text).trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function compare(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** The strict `vN.N.N` tags of `git ls-remote --tags` lines (`<sha>\trefs/tags/<tag>`) or of bare tag names. */
export function tagVersions(text) {
  const versions = [];
  for (const line of String(text).split(/\r?\n/)) {
    const ref = line.trim().split(/\s+/).pop() ?? '';
    const tag = ref.replace(/^refs\/tags\//, '');
    if (!tag.startsWith('v') || tag.endsWith('^{}')) continue;
    const version = parseVersion(tag.slice(1));
    if (version) versions.push(version);
  }
  return versions;
}

/** The next version, as `N.N.N`. Throws on an unreadable package version. */
export function nextVersion(tagsText, packageVersion) {
  const pkg = parseVersion(packageVersion);
  if (!pkg) throw new Error(`package.json version is not N.N.N: ${packageVersion}`);
  const tags = tagVersions(tagsText);
  if (tags.length === 0) return pkg.join('.');
  const latest = tags.reduce((max, v) => (compare(v, max) > 0 ? v : max));
  if (compare(pkg, latest) > 0) return pkg.join('.');
  return [latest[0], latest[1], latest[2] + 1].join('.');
}

// CLI: tags on stdin, package version as the argument; prints the version alone.
if (process.argv[1]?.endsWith('next-version.mjs')) {
  let input = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => (input += chunk));
  process.stdin.on('end', () => process.stdout.write(`${nextVersion(input, process.argv[2])}\n`));
}
