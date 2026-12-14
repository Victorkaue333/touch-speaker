// Pill renderer: records the microphone between start and stop, shows the session state.
// Classic script (no imports): loaded by pill.html with `defer`. Texts come from main.

interface Recording {
  sessionId: string;
  stream: MediaStream | null;
  recorder: MediaRecorder | null;
  chunks: Blob[];
  startedAt: number;
  stopRequested: boolean;
  cancelled: boolean;
  meter: { context: AudioContext; analyser: AnalyserNode; frame: number } | null;
  /** The session went hands-free (from pill:state): only then may the pill end the recording by itself. */
  handsFree: boolean;
  voice: VoiceActivity;
  autoStop: RecorderAutoStop | null;
  /**
   * Live caption (spec legenda-ao-vivo FR-DICT-35): each recorder piece also goes to main, in order. Turned off
   * once stop or cancel is asked, so the piece the recorder flushes on stop never reaches main.
   */
  liveCaption: boolean;
  nextSeq: number;
  /** arrayBuffer() is async: the sends are chained so `seq` leaves in order (main refuses gaps — FR-DICT-53). */
  sendChain: Promise<void>;
}

/** Voice detection of one recording (spec ditado-por-voz §4.7). Times in ms from the start of the recorder. */
interface VoiceActivity {
  /** Noise floor: the lowest RMS seen so far (0 = none yet). */
  floor: number;
  /** Consecutive readings above the speech threshold. */
  run: number;
  /** Speech confirmed at least once. */
  heard: boolean;
  /** Consecutive readings above the lower "maybe speech" threshold; 3 of them rule out "nothing heard". */
  maybeRun: number;
  maybeHeard: boolean;
  /** Loudest reading of the calibration (-1 once judged): speech right at the start still counts as voice. */
  calibrationPeak: number;
  /** Last reading above the threshold, or null. */
  lastVoiceMs: number | null;
  /** Last reading above the lower threshold, or null: the conservative "voice ended" sent with the audio. */
  lastSoundMs: number | null;
}

const api = window.touchSpeaker;
const pillEl = document.getElementById('pill') as HTMLDivElement;
const labelEl = document.getElementById('label') as HTMLSpanElement;
const hintEl = document.getElementById('hint') as HTMLSpanElement;
const timerEl = document.getElementById('timer') as HTMLSpanElement;
const captionEl = document.getElementById('caption') as HTMLSpanElement;
const badgeEl = document.getElementById('badge') as HTMLSpanElement;
const escEl = document.getElementById('esc') as HTMLSpanElement;
const barEls = Array.from(pillEl.querySelectorAll<HTMLSpanElement>('.bars span'));

const BAR_SHAPE = [0.55, 0.8, 1, 0.9, 1, 0.75, 0.5];
const METER_INTERVAL_MS = 33;
// Per 33 ms tick: the meter rises almost at once and falls over ~120 ms (1 - e^(-33/120) ≈ 0.25).
const METER_ATTACK = 0.6;
const METER_RELEASE = 0.25;
// Same as the resting scaleY of pill.css: 7 of 20 px, so a quiet bar still reads as a bar, not a dot.
const BAR_REST = 0.35;
const RESIZE_MS = 180;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let current: Recording | null = null;
let timerHandle: number | null = null;

// ---- Sounds (generated, docs/DESIGN.md §6) ----------------------------------------------------------

let toneContext: AudioContext | null = null;

function tone(frequencies: number[], noteMs: number): void {
  // One context for every tone: creating one per sound costs time and an audio device handle each time.
  const ctx = (toneContext ??= new AudioContext());
  const gain = ctx.createGain();
  gain.connect(ctx.destination);
  let t = ctx.currentTime;
  for (const frequency of frequencies) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    osc.connect(gain);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + noteMs / 1000);
    osc.start(t);
    osc.stop(t + noteMs / 1000);
    t += noteMs / 1000;
  }
  setTimeout(() => gain.disconnect(), frequencies.length * noteMs + 100);
}

const sound = {
  start: () => tone([880], 60),
  stop: () => tone([660], 60),
  error: () => tone([440, 330], 80),
};

// ---- Recording ---------------------------------------------------------------------------------------

function pickMimeType(): string {
  const preferred = 'audio/webm;codecs=opus';
  return MediaRecorder.isTypeSupported(preferred) ? preferred : 'audio/webm';
}

/**
 * Opens the microphone with the constraints of the dictation. The chosen one gone (unplugged, new id): the system
 * default instead, and `fallback` says so (spec microfone-e-atalho D3, FR-UI-82). Used by dictation and test alike.
 */
async function openMicrophone(deviceId: string | null): Promise<{ stream: MediaStream; fallback: boolean }> {
  const open = (id: string | null) =>
    navigator.mediaDevices.getUserMedia({
      audio: {
        ...(id ? { deviceId: { exact: id } } : {}),
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  try {
    return { stream: await open(deviceId), fallback: false };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (!deviceId || (name !== 'OverconstrainedError' && name !== 'NotFoundError')) throw err;
    return { stream: await open(null), fallback: true };
  }
}

function errorCodeFor(err: unknown): RecorderErrorCode {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'mic_denied';
  if (name === 'NotFoundError' || name === 'NotReadableError' || name === 'OverconstrainedError') return 'mic_unavailable';
  return 'recorder_failed';
}

// ---- Voice detection: hands-free ends by itself (spec ditado-por-voz §4.7, revision of 13/dez/2026) -----------

function newVoiceActivity(): VoiceActivity {
  return { floor: 0, run: 0, heard: false, maybeRun: 0, maybeHeard: false, calibrationPeak: 0, lastVoiceMs: null, lastSoundMs: null };
}

/**
 * One meter reading (`rms`, linear, of the raw samples) at `atMs` from the start of the recording; changes `v`.
 * Pure apart from `v`. Says whether a hands-free recording should end now: after 2.5 s without speech once speech
 * was heard, or with not even quiet speech in the first 8 s ("nothing heard" throws the audio away, so it uses a
 * lower bar: anything sustained 2 × above the room keeps listening). Hold-to-talk (`handsFree` false) only tracks.
 */
function stepVoiceActivity(v: VoiceActivity, rms: number, atMs: number, handsFree: boolean): RecorderAutoStop | null {
  const CALIBRATION_MS = 300; // the first readings only teach the noise floor
  const DIGITAL_SILENCE = 0.0001; // a microphone that is still opening sends zeros: not the room's noise
  const FLOOR_RATIO = 3; // speech is at least ~10 dB above the room
  const MAYBE_RATIO = 2; // ~6 dB: soft speech over a noisy room still blocks "nothing heard"
  const MIN_THRESHOLD = 0.003; // about -50 dBFS: with noise suppression the floor can be near zero
  const MIN_MAYBE_THRESHOLD = 0.002;
  const SPEECH_READINGS = 3; // ~100 ms in a row, so a click or the key itself is not speech
  const SILENCE_MS = 2500;
  const NOTHING_HEARD_MS = 8000;

  if (rms >= DIGITAL_SILENCE && (v.floor === 0 || rms < v.floor)) v.floor = rms;
  if (atMs < CALIBRATION_MS) {
    v.calibrationPeak = Math.max(v.calibrationPeak, rms);
    return null;
  }
  const threshold = Math.max(v.floor * FLOOR_RATIO, MIN_THRESHOLD);
  const maybeThreshold = Math.max(v.floor * MAYBE_RATIO, MIN_MAYBE_THRESHOLD);
  if (v.calibrationPeak >= 0) {
    if (v.calibrationPeak >= maybeThreshold) v.lastSoundMs = CALIBRATION_MS;
    v.calibrationPeak = -1;
  }
  if (rms >= maybeThreshold) {
    v.lastSoundMs = atMs;
    v.maybeRun += 1;
    if (v.maybeRun >= SPEECH_READINGS) v.maybeHeard = true;
  } else {
    v.maybeRun = 0;
  }
  if (rms >= threshold) {
    v.run += 1;
    v.lastVoiceMs = atMs;
    if (v.run >= SPEECH_READINGS) v.heard = true;
  } else {
    v.run = 0;
  }
  if (!handsFree) return null;
  if (!v.heard) return atMs >= NOTHING_HEARD_MS && !v.maybeHeard ? 'nothing_heard' : null;
  return v.lastVoiceMs !== null && atMs - v.lastVoiceMs >= SILENCE_MS ? 'silence' : null;
}

function releaseRecording(rec: Recording): void {
  if (rec.meter) {
    clearInterval(rec.meter.frame);
    void rec.meter.context.close();
    rec.meter = null;
  }
  rec.stream?.getTracks().forEach((track) => track.stop());
  rec.stream = null;
  for (const bar of barEls) bar.style.transform = '';
}

function startMeter(rec: Recording, stream: MediaStream): void {
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  context.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  let shown = 0;
  const frame = window.setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const s of samples) sum += s * s;
    const rms = Math.sqrt(sum / samples.length);
    const autoStop = stepVoiceActivity(rec.voice, rms, performance.now() - rec.startedAt, rec.handsFree);
    // Only while still recording: a tap may have stopped it already, and its audio must not go out empty.
    if (autoStop && !rec.autoStop && !rec.cancelled && rec.recorder?.state === 'recording') {
      rec.autoStop = autoStop;
      finishRecording(rec);
      return;
    }
    const level = Math.min(1, rms * 6);
    shown += (level - shown) * (level > shown ? METER_ATTACK : METER_RELEASE);
    barEls.forEach((bar, i) => {
      bar.style.transform = `scaleY(${(BAR_REST + (1 - BAR_REST) * shown * (BAR_SHAPE[i] ?? 1)).toFixed(3)})`;
    });
  }, METER_INTERVAL_MS);
  rec.meter = { context, analyser, frame };
}

function finishRecording(rec: Recording): void {
  const recorder = rec.recorder;
  if (!recorder || recorder.state === 'inactive') return;
  const durationMs = performance.now() - rec.startedAt;
  rec.liveCaption = false;
  recorder.onstop = async () => {
    releaseRecording(rec);
    if (rec.cancelled) return;
    // Nothing heard: the main never transcribes it, so the audio is not even sent.
    const audio =
      rec.autoStop === 'nothing_heard'
        ? new ArrayBuffer(0)
        : await new Blob(rec.chunks, { type: recorder.mimeType }).arrayBuffer();
    // Past calibration, "never heard voice" is evidence too (0): the filter may then drop a lone filler.
    const voice = rec.voice;
    const judged = voice.calibrationPeak < 0;
    api.result({
      sessionId: rec.sessionId,
      audio,
      mimeType: recorder.mimeType,
      durationMs,
      ...(judged ? { speechEndMs: Math.round(voice.lastSoundMs ?? 0) } : {}),
      ...(rec.autoStop ? { autoStop: rec.autoStop } : {}),
    });
  };
  recorder.stop();
}

async function beginRecording(payload: RecorderStartPayload): Promise<void> {
  // A test still open gives the microphone back before the dictation opens it (RISK-082).
  stopMicTest();
  if (current) {
    current.cancelled = true;
    releaseRecording(current);
  }
  const rec: Recording = {
    sessionId: payload.sessionId,
    stream: null,
    recorder: null,
    chunks: [],
    startedAt: 0,
    stopRequested: false,
    cancelled: false,
    meter: null,
    handsFree: false,
    voice: newVoiceActivity(),
    autoStop: null,
    liveCaption: payload.liveCaption === true,
    nextSeq: 0,
    sendChain: Promise.resolve(),
  };
  current = rec;
  if (payload.sounds) sound.start();

  let stream: MediaStream;
  let fallback = false;
  try {
    ({ stream, fallback } = await openMicrophone(payload.deviceId));
  } catch (err) {
    if (current === rec) current = null;
    api.error({ sessionId: rec.sessionId, code: errorCodeFor(err) });
    return;
  }

  rec.stream = stream;
  if (rec.cancelled) {
    releaseRecording(rec);
    return;
  }

  try {
    const recorder = new MediaRecorder(stream, { mimeType: pickMimeType(), audioBitsPerSecond: 32_000 });
    recorder.ondataavailable = (event) => {
      if (event.data.size === 0) return;
      rec.chunks.push(event.data);
      if (!rec.liveCaption) return;
      const piece = event.data;
      const seq = rec.nextSeq++;
      rec.sendChain = rec.sendChain
        .then(async () => {
          const data = await piece.arrayBuffer();
          if (rec.liveCaption) api.chunk({ sessionId: rec.sessionId, seq, mimeType: recorder.mimeType, data });
        })
        .catch(() => {
          // A piece that could not be read leaves a gap: stop forwarding; the final recording is not affected.
          rec.liveCaption = false;
        });
    };
    rec.recorder = recorder;
    recorder.start(1000);
    rec.startedAt = performance.now();
  } catch {
    releaseRecording(rec);
    if (current === rec) current = null;
    api.error({ sessionId: rec.sessionId, code: 'recorder_failed' });
    return;
  }

  startMeter(rec, stream);
  api.started({ sessionId: rec.sessionId, startedAt: Date.now(), ...(fallback ? { fallback: true } : {}) });
  if (rec.stopRequested) finishRecording(rec);
}

api.onStart((payload) => void beginRecording(payload));

api.onStop(({ sessionId }) => {
  const rec = current;
  if (!rec || rec.sessionId !== sessionId) return;
  if (rec.recorder) finishRecording(rec);
  else rec.stopRequested = true;
});

api.onCancel(({ sessionId }) => {
  const rec = current;
  if (!rec || rec.sessionId !== sessionId) return;
  rec.cancelled = true;
  rec.liveCaption = false;
  if (rec.recorder && rec.recorder.state !== 'inactive') rec.recorder.stop();
  releaseRecording(rec);
  current = null;
});

// ---- Microphone test (spec microfone-e-atalho FR-UI-71…75, D1) -----------------------------------------------
// The pill stays hidden and silent: no MediaRecorder, no sound, nothing kept. Only the RMS of the samples (a number
// 0–1) goes to main every 50 ms; the stream stops and the AudioContext closes on stop, at the end of the time, or
// when a dictation starts. Never console.* a device name or id here: the pill's console goes to the log.

interface MicTest {
  testId: string;
  stream: MediaStream | null;
  context: AudioContext | null;
  frame: number | null;
  stopTimer: number | null;
  ended: boolean;
}

const LEVEL_INTERVAL_MS = 50;
let micTest: MicTest | null = null;

function stopMicTest(): void {
  const test = micTest;
  if (!test) return;
  micTest = null;
  test.ended = true;
  if (test.frame !== null) clearInterval(test.frame);
  if (test.stopTimer !== null) clearTimeout(test.stopTimer);
  test.stream?.getTracks().forEach((track) => track.stop());
  test.stream = null;
  void test.context?.close();
  test.context = null;
  api.micTestEnd({ testId: test.testId, outcome: 'stopped' });
}

async function startMicTest(payload: { testId: string; deviceId: string | null; durationMs: number }): Promise<void> {
  stopMicTest();
  if (current) {
    // A dictation is on: the test never takes the microphone from it.
    api.micTestEnd({ testId: payload.testId, outcome: 'mic_unavailable' });
    return;
  }
  const test: MicTest = { testId: payload.testId, stream: null, context: null, frame: null, stopTimer: null, ended: false };
  micTest = test;
  let stream: MediaStream;
  try {
    ({ stream } = await openMicrophone(payload.deviceId));
  } catch (err) {
    if (micTest === test) micTest = null;
    if (test.ended) return;
    const code = errorCodeFor(err);
    api.micTestEnd({ testId: test.testId, outcome: code === 'mic_denied' ? 'mic_denied' : 'mic_unavailable' });
    return;
  }
  if (test.ended) {
    // Stopped while the microphone was opening: give it back at once.
    stream.getTracks().forEach((track) => track.stop());
    return;
  }
  test.stream = stream;
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  context.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  test.context = context;
  test.frame = window.setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const v of samples) sum += v * v;
    api.micTestLevel({ testId: test.testId, level: Math.min(1, Math.sqrt(sum / samples.length)) });
  }, LEVEL_INTERVAL_MS);
  // Main ends it at 5 s; this is the pill's own limit, should that message be lost.
  test.stopTimer = window.setTimeout(stopMicTest, payload.durationMs + 500);
}

api.onMicTestStart((payload) => void startMicTest(payload));
api.onMicTestStop(({ testId }) => {
  if (micTest?.testId === testId) stopMicTest();
});

// ---- Microphones of the card (spec microfone-e-atalho FR-UI-80, FR-UI-83) ----------------------------------------
// Listed here, where they are opened: the Chromium id of a microphone is per origin (RISK-079). Chromium's virtual
// entries ("default", "communications") stay out — "Padrão do sistema" is the null choice.

api.onDevicesRequest(({ requestId }) => {
  void navigator.mediaDevices
    .enumerateDevices()
    .then((all) =>
      all
        .filter((d) => d.kind === 'audioinput' && d.deviceId !== '' && d.deviceId !== 'default' && d.deviceId !== 'communications')
        .slice(0, 32)
        .map((d) => ({ id: d.deviceId.slice(0, 512), label: d.label.slice(0, 256) })),
    )
    .catch(() => [])
    .then((devices) => api.devicesResult({ requestId, devices }));
});

let devicesChangedTimer: number | null = null;
navigator.mediaDevices.addEventListener('devicechange', () => {
  // At most one a second (main also limits it).
  if (devicesChangedTimer !== null) return;
  devicesChangedTimer = window.setTimeout(() => {
    devicesChangedTimer = null;
    api.devicesChanged();
  }, 1000);
});

// ---- View --------------------------------------------------------------------------------------------

function formatElapsed(ms: number): string {
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function setTimerRunning(running: boolean): void {
  if (running && timerHandle === null) {
    const shownFrom = performance.now();
    timerEl.textContent = '0:00';
    timerHandle = window.setInterval(() => {
      const since = current?.startedAt ? current.startedAt : shownFrom;
      timerEl.textContent = formatElapsed(performance.now() - since);
    }, 250);
  } else if (!running && timerHandle !== null) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
}

let previousState: PillStateName = 'hidden';
let resizeAnimation: Animation | null = null;

/**
 * Runs `update` and, if the pill was already on screen, eases its width from the old to the new size instead of
 * jumping. While it runs the label keeps its final width (the pill clips it), so the text never rewraps mid-way.
 */
function resizeAround(update: () => void, animate: boolean): void {
  const from = pillEl.offsetWidth; // mid-way through a previous resize, this is where it is now
  resizeAnimation?.cancel();
  resizeAnimation = null;
  labelEl.style.minWidth = '';
  update();
  const to = pillEl.offsetWidth;
  if (!animate || from === to || reducedMotion.matches) return;
  labelEl.style.minWidth = `${labelEl.offsetWidth}px`;
  const resize = pillEl.animate([{ width: `${from}px` }, { width: `${to}px` }], { duration: RESIZE_MS, easing: 'ease' });
  resizeAnimation = resize;
  resize.onfinish = () => {
    if (resizeAnimation !== resize) return;
    resizeAnimation = null;
    labelEl.style.minWidth = '';
  };
}

api.onState((state) => {
  setTimerRunning(state.state === 'listening');
  if (current && state.state === 'listening') current.handsFree = state.mode === 'handsfree';
  if (state.state === 'hidden') {
    // Keep what is on screen while it fades out (pill.css, data-leaving); the window hides after the fade.
    pillEl.dataset.leaving = 'true';
  } else {
    resizeAround(() => {
      pillEl.dataset.leaving = 'false';
      // The two colours the person picked (aparencia-personalizavel FR-UI-65), with the state, in the same frame;
      // a hiding pill keeps the colours it fades out with. An unknown value matches no block of tokens.css.
      pillEl.dataset.pillBg = state.pillAppearance.background;
      pillEl.dataset.pillMeter = state.pillAppearance.meter;
      pillEl.dataset.state = state.state;
      pillEl.dataset.warn = String(Boolean(state.warn));
      // Which notice (revision of 14/dez/2026): "Cancelado", "Nada ouvido", "Colado ✓", or '' for the others.
      pillEl.dataset.tone = state.tone ?? '';
      pillEl.dataset.badge = String(Boolean(state.badge));
      badgeEl.textContent = state.badge ?? '';
      escEl.textContent = state.escHint ?? '';
      labelEl.textContent = state.message ?? '';
      hintEl.textContent = state.hint ?? '';
      // Live caption (legenda-ao-vivo FR-DICT-41, 54, 56): replaced whole, never animated; main sends it only in
      // listening and transcribing. The words of the last preview go in a heavier span. "Colado ✓" puts its quote
      // in the same place. The anchor is fixed for the app run (the window height is read at startup).
      const caption = state.caption ?? state.quote ?? '';
      const freshAt = Math.min(state.captionFreshAt ?? caption.length, caption.length);
      captionEl.textContent = caption.slice(0, freshAt);
      if (freshAt < caption.length) {
        const fresh = document.createElement('span');
        fresh.className = 'fresh';
        fresh.textContent = caption.slice(freshAt);
        captionEl.append(fresh);
      }
      pillEl.dataset.caption = String(caption !== '');
      pillEl.dataset.captionFrozen = String(caption !== '' && Boolean(state.captionFrozen));
      document.body.dataset.anchor = state.anchor ?? '';
    }, previousState !== 'hidden');
  }

  if (state.sounds && state.state !== previousState) {
    if (state.state === 'transcribing' && previousState === 'listening') sound.stop();
    if (state.state === 'error') sound.error();
  }
  previousState = state.state;
});

// Ask for Inter while the pill is still hidden, so the first dictation already shows it (FR-DS-13). If
// the file does not load, the text stays in the fallback stack of --ts-font-sans (FR-DS-12).
void document.fonts.load('500 13px Inter').catch(() => undefined);
