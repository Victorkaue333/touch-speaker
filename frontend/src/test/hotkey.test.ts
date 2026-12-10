import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { DEFAULT_HOTKEY_TIMING, HotkeyController, type HotkeyHost, type SessionPhase } from '../main/hotkey';

class FakeHost implements HotkeyHost {
  phaseValue: SessionPhase = 'idle';
  inserting = false;
  calls: string[] = [];
  phase() {
    return this.phaseValue;
  }
  isInserting() {
    return this.inserting;
  }
  start() {
    this.calls.push('start');
    this.phaseValue = 'recording';
  }
  stop() {
    this.calls.push('stop');
    this.phaseValue = 'busy';
  }
  cancel(reason: 'escape' | 'shortcut') {
    this.calls.push(`cancel:${reason}`);
    this.phaseValue = 'idle';
  }
  switchToHandsFree() {
    this.calls.push('handsfree');
  }
}

describe('HotkeyController', () => {
  let clock = 0;
  let host: FakeHost;
  let hotkey: HotkeyController;

  beforeEach(() => {
    clock = 1_000_000;
    host = new FakeHost();
    hotkey = new HotkeyController(host, { holdThresholdMs: 500, ...DEFAULT_HOTKEY_TIMING, now: () => clock });
  });

  it('hold ≥ threshold starts on press and stops on release (FR-DICT-01)', () => {
    hotkey.onKeyDown('hotkey');
    clock += 1200;
    hotkey.onKeyUp('hotkey');
    assert.deepEqual(host.calls, ['start', 'stop']);
  });

  it('ignores keyboard auto-repeat while held', () => {
    hotkey.onKeyDown('hotkey');
    for (let i = 0; i < 20; i++) {
      clock += 33;
      hotkey.onKeyDown('hotkey');
    }
    clock += 400;
    hotkey.onKeyUp('hotkey');
    assert.deepEqual(host.calls, ['start', 'stop']);
  });

  it('short tap switches to hands-free; next tap stops (FR-DICT-02)', () => {
    hotkey.onKeyDown('hotkey');
    clock += 150;
    hotkey.onKeyUp('hotkey');
    assert.deepEqual(host.calls, ['start', 'handsfree']);

    clock += 15_000;
    hotkey.onKeyDown('hotkey');
    clock += 120;
    hotkey.onKeyUp('hotkey');
    assert.deepEqual(host.calls, ['start', 'handsfree', 'stop']);
  });

  it('Escape cancels a recording (FR-DICT-03)', () => {
    hotkey.onKeyDown('hotkey');
    clock += 150;
    hotkey.onKeyUp('hotkey');
    clock += 2000;
    hotkey.onKeyDown('escape');
    assert.deepEqual(host.calls, ['start', 'handsfree', 'cancel:escape']);
  });

  it('Escape does nothing when idle', () => {
    hotkey.onKeyDown('escape');
    assert.deepEqual(host.calls, []);
  });

  it('another key right after the dictation key means a shortcut: cancel silently', () => {
    hotkey.onKeyDown('hotkey');
    clock += 80;
    hotkey.onKeyDown('other');
    clock += 100;
    hotkey.onKeyUp('hotkey');
    assert.deepEqual(host.calls, ['start', 'cancel:shortcut']);
  });

  it('another key late in a long hold is ignored', () => {
    hotkey.onKeyDown('hotkey');
    clock += 3000;
    hotkey.onKeyDown('other');
    clock += 500;
    hotkey.onKeyUp('hotkey');
    assert.deepEqual(host.calls, ['start', 'stop']);
  });

  it('ignores every event while inserting (synthetic Ctrl+V)', () => {
    host.inserting = true;
    hotkey.onKeyDown('hotkey');
    hotkey.onKeyDown('other');
    hotkey.onKeyUp('hotkey');
    assert.deepEqual(host.calls, []);
  });

  it('a press while transcribing does nothing until the session is idle', () => {
    host.phaseValue = 'busy';
    hotkey.onKeyDown('hotkey');
    clock += 800;
    hotkey.onKeyUp('hotkey');
    hotkey.onSessionUpdate();
    assert.deepEqual(host.calls, []);
  });

  describe('press while busy (spec ditado-por-voz §4.1, revision of 10/dez/2026)', () => {
    it('a tap while busy starts hands-free once idle', () => {
      host.phaseValue = 'busy';
      hotkey.onKeyDown('hotkey');
      clock += 150;
      hotkey.onKeyUp('hotkey');
      host.phaseValue = 'idle';
      hotkey.onSessionUpdate();
      assert.deepEqual(host.calls, ['start', 'handsfree']);
    });

    it('a key held from busy into idle is hold-to-talk: release stops', () => {
      host.phaseValue = 'busy';
      hotkey.onKeyDown('hotkey');
      for (let i = 0; i < 10; i++) {
        clock += 33;
        hotkey.onKeyDown('hotkey'); // auto-repeat
      }
      host.phaseValue = 'idle';
      hotkey.onSessionUpdate();
      clock += 2000;
      hotkey.onKeyUp('hotkey');
      assert.deepEqual(host.calls, ['start', 'stop']);
    });

    it('held time counts from the real press: a short press that spans idle is a tap', () => {
      host.phaseValue = 'busy';
      hotkey.onKeyDown('hotkey');
      clock += 100;
      host.phaseValue = 'idle';
      hotkey.onSessionUpdate();
      clock += 150;
      hotkey.onKeyUp('hotkey');
      assert.deepEqual(host.calls, ['start', 'handsfree']);
    });

    it('Escape clears the queued press', () => {
      host.phaseValue = 'busy';
      hotkey.onKeyDown('hotkey');
      hotkey.onKeyUp('hotkey');
      hotkey.onKeyDown('escape');
      host.phaseValue = 'idle';
      hotkey.onSessionUpdate();
      assert.deepEqual(host.calls, []);
    });

    it('a shortcut while busy (another key right after the press) is not queued', () => {
      host.phaseValue = 'busy';
      hotkey.onKeyDown('hotkey');
      clock += 80;
      hotkey.onKeyDown('other');
      hotkey.onKeyUp('hotkey');
      host.phaseValue = 'idle';
      hotkey.onSessionUpdate();
      assert.deepEqual(host.calls, []);
    });

    it('two presses while busy start a single session', () => {
      host.phaseValue = 'busy';
      hotkey.onKeyDown('hotkey');
      hotkey.onKeyUp('hotkey');
      clock += 300;
      hotkey.onKeyDown('hotkey');
      hotkey.onKeyUp('hotkey');
      host.phaseValue = 'idle';
      hotkey.onSessionUpdate();
      hotkey.onSessionUpdate();
      assert.deepEqual(host.calls, ['start', 'handsfree']);
    });

    it('the press that ends hands-free is not queued', () => {
      hotkey.onKeyDown('hotkey');
      clock += 150;
      hotkey.onKeyUp('hotkey');
      clock += 5000;
      hotkey.onKeyDown('hotkey'); // stops: the session becomes busy
      clock += 120;
      hotkey.onKeyUp('hotkey');
      host.phaseValue = 'idle';
      hotkey.onSessionUpdate();
      assert.deepEqual(host.calls, ['start', 'handsfree', 'stop']);
    });

    it('a start that stays idle (no key) is not retried', () => {
      host.phaseValue = 'busy';
      hotkey.onKeyDown('hotkey');
      hotkey.onKeyUp('hotkey');
      host.phaseValue = 'idle';
      host.start = () => host.calls.push('start'); // rejected: phase stays idle
      hotkey.onSessionUpdate();
      hotkey.onSessionUpdate();
      assert.deepEqual(host.calls, ['start', 'handsfree']);
    });
  });

  it('a press long after a lost keyup is treated as a new press and stops the recording', () => {
    hotkey.onKeyDown('hotkey'); // keyup never arrives
    clock += 10_000;
    hotkey.onKeyDown('hotkey');
    assert.deepEqual(host.calls, ['start', 'stop']);
  });
});
