import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PILL_HEIGHT, PILL_WIDTH, pillBounds, type Rect } from '../main/pill-placement';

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
