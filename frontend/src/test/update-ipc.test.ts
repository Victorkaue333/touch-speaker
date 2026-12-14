import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { DEFAULT_CONFIG, normalizeConfig, withUpdates } from '../main/config';
import { asUpdateActionInput } from '../main/main-window-ipc';
import { mainWindowStrings } from '../main/strings';
import { Channel, type UpdateStrings, type UpdateView } from '../shared/ipc';
import { rendererFunction } from './renderer-source';

// TEST-039 — spec atualizacao-automatica §10 and §14 (FR-PKG-34, 36, 37, 38; crit. 18): the update:action payload,
// the two config.json fields and what the window shows for each state.

describe('update:action (FR-PKG-34, crit. 18)', () => {
  it('accepts exactly the seven forms (seen: D19)', () => {
    for (const action of ['check', 'download', 'install', 'open-release', 'skip', 'seen'] as const) {
      assert.deepEqual(asUpdateActionInput([{ action }]), { action });
    }
    assert.deepEqual(asUpdateActionInput([{ action: 'set-auto-check', enabled: false }]), { action: 'set-auto-check', enabled: false });
  });

  it('an unknown action, an extra field, a non-boolean enabled or another shape is dropped', () => {
    for (const args of [
      [],
      [{ action: 'update' }],
      [{ action: 'download', url: 'https://example.com/x.exe' }],
      [{ action: 'install', path: 'C:\\x.exe' }],
      [{ action: 'set-auto-check' }],
      [{ action: 'set-auto-check', enabled: 'true' }],
      [{ action: 'set-auto-check', enabled: true, extra: 1 }],
      [{ action: 'seen', version: '0.2.1' }],
      [{ action: 'check' }, { action: 'check' }],
      ['check'],
      [null],
      [['check']],
      [Object.assign(Object.create({ inherited: true }) as object, { action: 'check' })],
    ]) {
      assert.equal(asUpdateActionInput(args), null, JSON.stringify(args));
    }
  });

  it('is a window channel, in the window preload only, passed through as is', () => {
    const preload = (name: string) => readFileSync(path.join(__dirname, '..', '..', 'src', 'preload', name), 'utf8');
    assert.equal(Channel.UpdateAction, 'update:action');
    assert.match(preload('main-window.ts'), /updateAction: \(input: unknown\) => ipcRenderer\.invoke\(CH\.updateAction, input\)/);
    assert.doesNotMatch(preload('pill.ts'), /update:action/);
  });

  it('update:reveal is main → window only, in the window preload only, with no payload (D19, FR-PKG-44)', () => {
    const preload = (name: string) => readFileSync(path.join(__dirname, '..', '..', 'src', 'preload', name), 'utf8');
    assert.equal(Channel.UpdateReveal, 'update:reveal');
    assert.match(preload('main-window.ts'), /ipcRenderer\.on\(CH\.updateReveal, \(\) => callback\(\)\)/);
    assert.doesNotMatch(preload('main-window.ts'), /invoke\(CH\.updateReveal/);
    assert.doesNotMatch(preload('pill.ts'), /update:reveal/);
  });
});

describe('config.json updates (FR-PKG-37, FR-PKG-38; §9)', () => {
  it('defaults: check on, nothing skipped, notified or seen', () => {
    assert.deepEqual(DEFAULT_CONFIG.updates, { autoCheck: true, skippedVersion: null, notifiedVersion: null, seenVersion: null });
  });

  it('notifiedVersion and seenVersion (D19): N.N.N or null kept, anything else back to null with "updates"', () => {
    const ok = normalizeConfig({ updates: { notifiedVersion: '0.2.4', seenVersion: '0.2.3' } }, () => assert.fail('unexpected warning'));
    assert.deepEqual(ok.updates, { autoCheck: true, skippedVersion: null, notifiedVersion: '0.2.4', seenVersion: '0.2.3' });
    for (const updates of [{ notifiedVersion: 'v0.2.4' }, { seenVersion: 3 }, { seenVersion: '0.2.4 ' }]) {
      const warnings: string[] = [];
      const config = normalizeConfig({ updates }, (f) => warnings.push(f));
      assert.deepEqual(warnings, ['updates'], JSON.stringify(updates));
      assert.equal(config.updates.notifiedVersion, null);
      assert.equal(config.updates.seenVersion, null);
    }
  });

  it('valid values are kept; each invalid field falls back to its default with config_invalid_field "updates"', () => {
    const ok = normalizeConfig({ updates: { autoCheck: false, skippedVersion: '0.2.1' } }, () => assert.fail('unexpected warning'));
    assert.deepEqual(ok.updates, { autoCheck: false, skippedVersion: '0.2.1', notifiedVersion: null, seenVersion: null });
    for (const updates of [
      { autoCheck: 'yes' },
      { skippedVersion: 'v0.2.1' },
      { skippedVersion: '0.2' },
      { skippedVersion: 21 },
      'on',
      [],
    ]) {
      const warnings: string[] = [];
      const config = normalizeConfig({ updates }, (f) => warnings.push(f));
      assert.deepEqual(warnings, ['updates'], JSON.stringify(updates));
      assert.equal(typeof config.updates.autoCheck, 'boolean');
    }
    const half = normalizeConfig({ updates: { autoCheck: false, skippedVersion: 'x' } }, () => undefined);
    assert.deepEqual(half.updates, { autoCheck: false, skippedVersion: null, notifiedVersion: null, seenVersion: null });
  });

  it('withUpdates changes only its keys and keeps the rest', () => {
    const raw = { version: 1, theme: 'dark', updates: { autoCheck: true, futureKey: 1 }, unknown: 'x' };
    assert.deepEqual(withUpdates(raw, { skippedVersion: '0.2.1' }), {
      version: 1,
      theme: 'dark',
      updates: { autoCheck: true, futureKey: 1, skippedVersion: '0.2.1' },
      unknown: 'x',
    });
    assert.deepEqual(withUpdates({ version: 1 }, { autoCheck: false }), { version: 1, updates: { autoCheck: false } });
  });
});

describe('what the window shows (FR-PKG-22, 23, 25, 26, 36; §7)', () => {
  const withVersion = rendererFunction<(t: string, v: string | null) => string>('withVersion');
  const card = rendererFunction<(u: UpdateStrings, v: UpdateView) => { text: string; note: string; primary: { action: string } | null; skip: boolean; percent: number | null; tone: string } | null>(
    'updateCardLine',
    { withVersion },
  );
  const updateCardLine = card;
  const row = rendererFunction<(u: UpdateStrings, v: UpdateView) => { text: string; primary: { action: string } | null; busy: boolean; tone: string }>(
    'updateRowLine',
    { withVersion, updateCardLine },
  );
  const u = mainWindowStrings('win32').update;
  const view = (state: UpdateView['state'], extra: Partial<UpdateView> = {}): UpdateView => ({
    state,
    current: '0.2.0',
    latest: '0.2.1',
    percent: null,
    error: null,
    autoCheck: true,
    canInstall: true,
    unseen: false,
    ...extra,
  });

  it('Início: a card only with something to offer or the error of a download', () => {
    assert.deepEqual(card(u, view('available')), {
      text: 'Versão 0.2.1 disponível',
      note: 'Você está na 0.2.0.',
      tone: 'normal',
      primary: { label: 'Baixar e instalar', action: 'download' },
      busy: false,
      skip: true,
      percent: null,
    });
    assert.equal(card(u, view('available', { canInstall: false }))?.primary?.action, 'open-release');
    assert.deepEqual(card(u, view('downloading', { percent: 48 }))?.note, '48%');
    assert.equal(card(u, view('ready'))?.primary?.action, 'install');
    assert.equal(card(u, view('waiting'))?.text, 'Atualiza assim que o ditado terminar');
    assert.equal(card(u, view('error', { error: { phase: 'download', code: 'checksum' } }))?.primary?.action, 'download');
    for (const state of ['disabled', 'idle', 'checking', 'up-to-date', 'skipped'] as const) assert.equal(card(u, view(state)), null);
    assert.equal(card(u, view('error', { error: { phase: 'check', code: 'offline' } })), null);
  });

  it('Geral: always the version in use, then the state; "(desenvolvimento)" without buttons when unpackaged', () => {
    assert.deepEqual(row(u, view('disabled')).text, 'Versão 0.2.0 (desenvolvimento)');
    assert.equal(row(u, view('disabled')).primary, null);
    assert.equal(row(u, view('idle')).primary?.action, 'check');
    assert.equal(row(u, view('up-to-date')).text, 'Versão 0.2.0 · Você está na versão mais recente');
    assert.equal(row(u, view('checking')).busy, true);
    assert.equal(row(u, view('skipped')).text, 'Versão 0.2.0 · Versão 0.2.1 pulada');
    assert.equal(row(u, view('available')).text, 'Versão 0.2.0 · Versão 0.2.1 disponível');
    const failed = row(u, view('error', { error: { phase: 'check', code: 'offline' } }));
    assert.equal(failed.text, 'Não foi possível procurar atualização');
    assert.equal(failed.tone, 'error');
    assert.equal(failed.primary?.action, 'check');
  });
});
