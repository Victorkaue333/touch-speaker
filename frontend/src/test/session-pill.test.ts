import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { DEFAULT_CONFIG } from '../main/config';
import { messageVisibleMs, pastedExcerpt, SessionController } from '../main/session';
import { errorMessagesFor, strings } from '../main/strings';
import type { PillAppearance } from '../shared/appearance';
import type { PillState } from '../shared/ipc';
import { RecordingLog } from './history-fakes';

// What the session shows on the pill around messages: how long an error stays, and the "Cancelado" of Esc.

function rig(hasCredentials = () => true, pillAppearance?: () => PillAppearance) {
  const pillStates: PillState[] = [];
  const session = new SessionController({
    config: structuredClone(DEFAULT_CONFIG),
    transcriber: { hasCredentials, transcribe: async () => ({ kind: 'no_speech' }) },
    refiner: { refine: async (t: string) => t },
    inserter: { insert: async () => 'inserted' },
    pill: { setState: (s) => pillStates.push(s), send: () => undefined },
    log: new RecordingLog(),
    ...(pillAppearance ? { pillAppearance } : {}),
  });
  return { session, pillStates };
}

describe('messageVisibleMs', () => {
  it('is 4 s plus 40 ms per character', () => {
    assert.equal(messageVisibleMs(''), 4000);
    assert.equal(messageVisibleMs('Falha ao gravar'), 4000 + 40 * 15);
  });

  it('never goes past 10 s', () => {
    assert.equal(messageVisibleMs('x'.repeat(500)), 10_000);
  });

  it('gives every error message of both systems between 4 and 10 s', () => {
    for (const platform of ['win32', 'darwin'] as const) {
      for (const message of Object.values(errorMessagesFor(platform)).filter(Boolean)) {
        const ms = messageVisibleMs(message);
        assert.ok(ms > 4000 && ms <= 10_000, `${message}: ${ms}`);
      }
    }
  });
});

describe('Esc while listening', () => {
  it('shows "Cancelado" as a notice for 600 ms, then hides', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { session, pillStates } = rig();
    session.start();
    session.cancel('escape');
    assert.deepEqual(
      pillStates.map((s) => [s.state, s.message]),
      [
        ['listening', strings.listening],
        ['notice', strings.cancelled],
      ],
    );
    t.mock.timers.tick(599);
    assert.equal(pillStates.at(-1)?.state, 'notice');
    t.mock.timers.tick(1);
    assert.equal(pillStates.at(-1)?.state, 'hidden');
    session.shutdown();
  });

  it('quitting while listening hides the pill without "Cancelado"', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { session, pillStates } = rig();
    session.start();
    session.shutdown();
    assert.deepEqual(
      pillStates.map((s) => s.state),
      ['listening', 'hidden'],
    );
  });
});

describe('a new dictation right after a message', () => {
  // The timer of the old message must never hide the pill of the new session.
  it('starting during "Cancelado" keeps the pill on "listening"', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { session, pillStates } = rig();
    session.start();
    session.cancel('escape');
    t.mock.timers.tick(300);
    session.start();
    t.mock.timers.tick(10_000);
    assert.deepEqual(
      pillStates.map((s) => s.state),
      ['listening', 'notice', 'listening'],
    );
    session.shutdown();
  });

  it('starting while an error is on screen keeps the pill on "listening"', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let hasKey = false;
    const { session, pillStates } = rig(() => hasKey);
    session.start(); // no key: error message
    hasKey = true;
    t.mock.timers.tick(1000);
    session.start();
    t.mock.timers.tick(10_000);
    assert.deepEqual(
      pillStates.map((s) => s.state),
      ['error', 'listening'],
    );
    session.shutdown();
  });
});

// TEST-novo-6 — spec aparencia-personalizavel FR-UI-65 (crit. 26): the colours of the pill go in every pill:state,
// read when it is sent; no new channel.
describe('the colours of the pill in pill:state (FR-UI-65)', () => {
  it('without a reader, every state carries Grafite and Teal — the pill as before', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { session, pillStates } = rig();
    session.start();
    session.cancel('escape');
    t.mock.timers.tick(600);
    assert.equal(pillStates.length, 3);
    for (const state of pillStates) assert.deepEqual(state.pillAppearance, { background: 'grafite', meter: 'teal' });
  });

  it('each state reads the reader when it is sent: a change shows in the next state, the current one is not resent', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let colours: PillAppearance = { background: 'azul', meter: 'branco' };
    const { session, pillStates } = rig(() => true, () => colours);
    session.start();
    assert.deepEqual(pillStates.at(-1)?.pillAppearance, { background: 'azul', meter: 'branco' });
    colours = { background: 'laranja', meter: 'branco' };
    assert.equal(pillStates.length, 1, 'a colour change alone sends nothing');
    session.cancel('escape');
    assert.deepEqual(
      pillStates.map((s) => [s.state, s.pillAppearance.background]),
      [
        ['listening', 'azul'],
        ['notice', 'laranja'],
      ],
    );
    session.shutdown();
  });

  it('the colours ride on pill:state: since then only recorder:chunk (legenda-ao-vivo) and the mic-test/mic-devices channels (microfone-e-atalho)', () => {
    const preload = readFileSync(path.join(__dirname, '..', '..', 'src', 'preload', 'pill.ts'), 'utf8');
    const channels = [...preload.matchAll(/'([a-z-]+:[a-z-]+)'/g)].map((m) => m[1]).sort();
    assert.deepEqual(channels, [
      'mic-devices:changed',
      'mic-devices:request',
      'mic-devices:result',
      'mic-test:end',
      'mic-test:level',
      'mic-test:start',
      'mic-test:stop',
      'pill:state',
      'recorder:cancel',
      'recorder:chunk',
      'recorder:error',
      'recorder:result',
      'recorder:start',
      'recorder:started',
      'recorder:stop',
    ]);
    const pill = readFileSync(path.join(__dirname, '..', '..', 'src', 'renderer', 'pill.ts'), 'utf8');
    assert.match(pill, /pillEl\.dataset\.pillBg = state\.pillAppearance\.background;\s+pillEl\.dataset\.pillMeter = state\.pillAppearance\.meter;\s+pillEl\.dataset\.state = state\.state;/);
  });

  it('the meter bars read as bars at rest, in the colour of the meter (not dots)', () => {
    const src = (name: string) => readFileSync(path.join(__dirname, '..', '..', 'src', 'renderer', name), 'utf8');
    const rest = Number(src('pill.ts').match(/const BAR_REST = ([\d.]+);/)?.[1]);
    const bar = src('pill.css').match(/\.bars span \{([^}]*)\}/)?.[1] ?? '';
    const px = (prop: string) => Number(bar.match(new RegExp(`${prop}: (\\d+)px`))?.[1]);
    // pill.css rests where pill.ts rests, or the bars jump when the meter starts.
    assert.equal(Number(bar.match(/transform: scaleY\(([\d.]+)\)/)?.[1]), rest);
    assert.ok(rest >= 0.35, `BAR_REST ${rest}`);
    assert.ok(px('height') * rest >= 1.5 * px('width'), 'a resting bar is taller than wide');
    assert.match(bar, /background: var\(--ts-recording\)/);
    assert.match(src('pill.css').match(/\.dot \{([^}]*)\}/)?.[1] ?? '', /background: var\(--ts-recording\)/);
  });
});

// TEST-037 — spec legenda-ao-vivo FR-DICT-55 (criterion 17): the caption is out of the live region, painted only with
// the two text tokens that tokens.test.ts already checks at ≥ 4.5:1 on the four pill backgrounds, and never animated.
describe('the live caption on the pill (TEST-037)', () => {
  const src = (name: string) => readFileSync(path.join(__dirname, '..', '..', 'src', 'renderer', name), 'utf8');

  it('the live region is the state row only; the caption sits outside it', () => {
    const html = src('pill.html');
    assert.match(html, /<div id="pill" class="pill" data-state="hidden">/);
    const live = html.match(/<div class="row" role="status" aria-live="polite">([\s\S]*?)\n {6}<\/div>/)?.[1] ?? '';
    assert.ok(live.includes('id="label"') && live.includes('id="timer"'), 'the row keeps label, hint and timer');
    assert.ok(!live.includes('caption'), 'the caption is not inside the live region');
    assert.equal((html.match(/aria-live/g) ?? []).length, 1);
    assert.match(html, /<div class="caption"><span id="caption"><\/span><\/div>/);
  });

  it('the caption uses --ts-text, dimmed --ts-text-muted, and no motion', () => {
    const css = src('pill.css');
    const rules = [...css.matchAll(/([^{}]*\.caption[^{}]*)\{([^}]*)\}/g)];
    assert.ok(rules.length >= 3);
    for (const [, , body] of rules) {
      for (const color of body?.match(/(?<!-)color:\s*([^;]+);/g) ?? []) assert.match(color, /var\(--ts-text(-muted)?\)/);
      assert.doesNotMatch(body ?? '', /transition|animation/);
    }
    assert.match(css, /\.pill\[data-caption-frozen='true'\] \.caption \{\s*color: var\(--ts-text-muted\);/);
    assert.match(css, /\.caption \{[^}]*justify-content: flex-end;[^}]*max-height: 2lh;[^}]*overflow: hidden;/);
  });

  it('pill.ts replaces the caption whole, from pill:state, and stops forwarding pieces on stop and cancel', () => {
    const pill = src('pill.ts');
    assert.match(pill, /captionEl\.textContent = caption\.slice\(0, freshAt\);/);
    assert.equal((pill.match(/rec\.liveCaption = false;/g) ?? []).length, 3, 'finishRecording, cancel and a failed read');
  });
});


// Revision of 14/dez/2026 (Victor): badge, "Esc cancela", "Colado ✓" with a quote, "Nada ouvido" as silence.
describe('the pill states of the revision of 14/dez/2026', () => {
  const TEXT = 'zebracapivara disse   uma frase\nbem longa que passa dos sessenta caracteres com folga';

  function pasteRig(outcome: 'inserted' | 'copied' = 'inserted') {
    const pillStates: PillState[] = [];
    const log = new RecordingLog();
    const session = new SessionController({
      config: structuredClone(DEFAULT_CONFIG),
      transcriber: { hasCredentials: () => true, transcribe: async () => ({ kind: 'text', text: TEXT, audioSeconds: 3 }) },
      refiner: { refine: async (t: string) => t },
      inserter: { insert: async () => outcome },
      pill: { setState: (s) => pillStates.push(s), send: () => undefined },
      log,
    });
    const dictate = async () => {
      session.start();
      session.stop();
      const sessionId = (session as unknown as { sessionId: string }).sessionId;
      await session.onRecorderResult({ sessionId, audio: new ArrayBuffer(8), mimeType: 'audio/webm', durationMs: 3000 });
    };
    return { session, pillStates, log, dictate };
  }

  it('pastedExcerpt: one line, at most 60 characters, "…" when cut', () => {
    assert.equal(pastedExcerpt('  bom\n dia  '), 'bom dia');
    const cut = pastedExcerpt(TEXT);
    assert.equal(Array.from(cut).length, 60);
    assert.ok(cut.endsWith('…') && !cut.includes('\n') && !cut.includes('  '));
    assert.equal(pastedExcerpt('é'.repeat(60)), 'é'.repeat(60));
  });

  it('a paste shows "Colado ✓" with the quote for 1.2 s, then hides; the text never reaches the log', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const r = pasteRig();
    await r.dictate();
    const done = r.pillStates.at(-1);
    assert.deepEqual([done?.state, done?.tone, done?.message, done?.badge], ['notice', 'done', strings.pasted, strings.badgeDone]);
    assert.equal(done?.quote, strings.pastedQuote(pastedExcerpt(TEXT)));
    assert.equal(r.session.phase(), 'idle', 'idle before the notice: a press starts at once');
    t.mock.timers.tick(1199);
    assert.equal(r.pillStates.at(-1)?.state, 'notice');
    t.mock.timers.tick(1);
    assert.equal(r.pillStates.at(-1)?.state, 'hidden');
    assert.ok(!r.log.dump().includes('zebracapivara'), 'dictated text reached the log');
  });

  it('a press during "Colado ✓" starts listening at once and the old timer never hides it', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const r = pasteRig();
    await r.dictate();
    t.mock.timers.tick(300);
    r.session.start();
    t.mock.timers.tick(10_000);
    assert.deepEqual(r.pillStates.slice(-2).map((s) => [s.state, s.tone]), [['notice', 'done'], ['listening', undefined]]);
    r.session.shutdown();
  });

  it('copied (admin window, paste refused) keeps the paste_blocked notice, without "Colado"', async () => {
    const r = pasteRig('copied');
    await r.dictate();
    const last = r.pillStates.at(-1);
    assert.deepEqual([last?.state, last?.tone, last?.quote], ['notice', undefined, undefined]);
    assert.equal(last?.message, errorMessagesFor(process.platform).paste_blocked);
    assert.equal(last?.badge, strings.badgeNotice);
  });

  it('badges per state; "Esc cancela" only while listening; "Cancelado" has a tone and no badge', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { session, pillStates } = rig();
    session.start();
    session.stop();
    session.start(); // busy: ignored
    const [listening, transcribing] = pillStates;
    assert.deepEqual([listening?.badge, listening?.escHint], [strings.badgeListening, strings.escHint]);
    assert.deepEqual([transcribing?.badge, transcribing?.escHint], [strings.badgeTranscribing, undefined]);
    session.shutdown();

    const other = rig();
    other.session.start();
    other.session.cancel('escape');
    const cancelled = other.pillStates.at(-1);
    assert.deepEqual([cancelled?.tone, cancelled?.badge], ['cancelled', undefined]);

    const noKey = rig(() => false);
    noKey.session.start();
    assert.deepEqual([noKey.pillStates.at(-1)?.state, noKey.pillStates.at(-1)?.badge], ['error', strings.badgeError]);
  });

  it('pill.css paints the badge labels only with the text tokens checked at ≥ 4.5:1', () => {
    const css = readFileSync(path.join(__dirname, '..', '..', 'src', 'renderer', 'pill.css'), 'utf8');
    const rules = [...css.matchAll(/([^{}]*\.(?:badge|esc)\b[^{}]*)\{([^}]*)\}/g)];
    assert.ok(rules.length >= 4);
    for (const [, , body] of rules) {
      for (const color of body?.match(/(?<!-)color:\s*([^;]+);/g) ?? []) assert.match(color, /var\(--ts-(text|text-muted|error|notice)\)/);
    }
  });
});

// Revision of 14/dez/2026 (Victor's brief, phase 4): the mascot Teclinha on the pill, per state, as decoration.
describe('the mascot on the pill', () => {
  const RENDERER = path.join(__dirname, '..', '..', 'src', 'renderer');
  const src = (name: string) => readFileSync(path.join(RENDERER, name), 'utf8');

  it('pill.html stacks the six state pictures, 32 px, alt="", out of the live region', () => {
    const html = src('pill.html');
    const imgs = [...html.matchAll(/<img class="m-([\w-]+)" src="mascot\/([\w.@-]+)" alt="" width="32" height="32" \/>/g)];
    assert.deepEqual(imgs.map((m) => m[1]).sort(), ['colado', 'erro', 'ouvindo', 'pronto', 'sem-som', 'transcrevendo']);
    for (const [, cls, file] of imgs) {
      // Victor's pictures at 2× where he drew the pose; the grid SVG for the two he did not.
      assert.equal(file, ['sem-som', 'erro'].includes(cls ?? '') ? `${cls}.svg` : `${cls}-64.png`);
      assert.ok(existsSync(path.join(RENDERER, 'mascot', file ?? '')), file);
    }
    assert.ok(html.indexOf('class="mascot"') < html.indexOf('aria-live'), 'the mascot sits before, not inside, the row');
  });

  it('pill.css shows one picture per real state, smoothly scaled, and fades it in only without reduced motion', () => {
    const css = src('pill.css');
    const shown = css.match(/((?:\.pill[^{},]*\.m-[\w-]+,?\s*)+)\{\s*opacity: 1;\s*transition: opacity var\(--ts-duration-enter\) ease-out;/)?.[1] ?? '';
    for (const pair of [
      `[data-state='listening'] .m-ouvindo`,
      `[data-state='transcribing'] .m-transcrevendo`,
      `[data-tone='done'] .m-colado`,
      `[data-tone='silence'] .m-sem-som`,
      `[data-tone='cancelled'] .m-pronto`,
      `[data-state='error'] .m-erro`,
      `[data-state='notice'][data-tone=''] .m-erro`,
    ]) {
      assert.ok(shown.includes(pair), pair);
    }
    // The PNGs are not on a grid: nearest-neighbour would make them jagged at 32 px. The SVGs are vectors.
    assert.match(css, /\.mascot img \{[^}]*opacity: 0;/);
    assert.doesNotMatch(css, /image-rendering/);
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    assert.match(reduced, /\.mascot img \{\s*transition: none !important;/);
  });
});
