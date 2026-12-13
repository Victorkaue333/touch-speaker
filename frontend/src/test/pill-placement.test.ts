import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { PILL_HEIGHT, PILL_HEIGHT_CAPTION, PILL_WIDTH, pillBounds, type Rect } from '../main/pill-placement';

const LEFT: Rect = { x: 0, y: 0, width: 1920, height: 1040 };
const RIGHT: Rect = { x: 1920, y: 0, width: 2560, height: 1400 };

describe('pillBounds (spec ditado-por-voz §11, revision of 10/dez/2026)', () => {
  it('uses the display of the window in focus, not the one under the mouse', () => {
    const b = pillBounds({ foregroundArea: () => RIGHT, cursorArea: () => LEFT }, 'bottom-center');
    assert.deepEqual(b, { x: 1920 + (2560 - PILL_WIDTH) / 2, y: 1400 - 60 - PILL_HEIGHT / 2, width: PILL_WIDTH, height: PILL_HEIGHT });
  });

  it('falls back to the cursor display when there is no foreground window', () => {
    const b = pillBounds({ foregroundArea: () => null, cursorArea: () => LEFT }, 'top-center');
    assert.deepEqual(b, { x: (1920 - PILL_WIDTH) / 2, y: 60 - PILL_HEIGHT / 2, width: PILL_WIDTH, height: PILL_HEIGHT });
  });

  it('falls back to the cursor display when the lookup throws', () => {
    const b = pillBounds(
      {
        foregroundArea: () => {
          throw new Error('koffi');
        },
        cursorArea: () => RIGHT,
      },
      'bottom-center',
    );
    assert.equal(b.x, 1920 + (2560 - PILL_WIDTH) / 2);
  });

  it('stays inside a work area smaller than the pill window', () => {
    const tiny: Rect = { x: 100, y: 50, width: 300, height: 80 };
    const b = pillBounds({ foregroundArea: () => tiny, cursorArea: () => LEFT }, 'bottom-center');
    assert.equal(b.x, 100);
    assert.equal(b.y, 50);
  });
});

// Spec legenda-ao-vivo FR-DICT-54: the taller window keeps today's outer edge, so a one-line pill stuck 40 px in
// (pill.css body[data-anchor]) sits exactly where the centred pill sits today, and the caption grows inwards.
describe('pillBounds with the live caption (TEST-037)', () => {
  const EDGE_PAD = 40; // pill.css: body[data-anchor] padding
  const ONE_LINE = 40; // pill.css: .pill min-height

  it('bottom-center: same bottom edge as today, one-line pill centred 60 px from the edge', () => {
    const today = pillBounds({ foregroundArea: () => LEFT, cursorArea: () => LEFT }, 'bottom-center');
    const b = pillBounds({ foregroundArea: () => LEFT, cursorArea: () => LEFT }, 'bottom-center', PILL_HEIGHT_CAPTION);
    assert.equal(b.height, PILL_HEIGHT_CAPTION);
    assert.equal(b.y + b.height, today.y + today.height);
    assert.equal(b.y + b.height - EDGE_PAD - ONE_LINE / 2, today.y + today.height / 2);
  });

  it('top-center: same top edge as today, the pill grows downwards', () => {
    const today = pillBounds({ foregroundArea: () => LEFT, cursorArea: () => LEFT }, 'top-center');
    const b = pillBounds({ foregroundArea: () => LEFT, cursorArea: () => LEFT }, 'top-center', PILL_HEIGHT_CAPTION);
    assert.equal(b.y, today.y);
    assert.equal(b.y + EDGE_PAD + ONE_LINE / 2, today.y + today.height / 2);
  });

  it('the CSS keeps the 40 px the placement counts on', () => {
    const css = readFileSync(path.join(__dirname, '..', '..', 'src', 'renderer', 'pill.css'), 'utf8');
    assert.match(css, /body\[data-anchor='bottom'\]\s*\{[^}]*align-items: flex-end;[^}]*padding-bottom: 40px;/);
    assert.match(css, /body\[data-anchor='top'\]\s*\{[^}]*align-items: flex-start;[^}]*padding-top: 40px;/);
    assert.match(css, /\.pill \{[^}]*min-height: 40px;/);
  });
});
