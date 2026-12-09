/**
 * speechClock.js — knows "where the voice is" inside a sentence.
 *
 * The Scene Director needs to fire a 3D action exactly when the narrator says
 * "left ventricle", not when the whole paragraph starts. Three sources of truth:
 *
 *   1. SpeechSynthesis `boundary` events (word-level charIndex)  — best
 *   2. A timer calibrated from earlier sentences                 — voices that never fire
 *      boundary events (several network voices in Chrome/Android/Safari)
 *   3. Muted / no TTS: the same timer drives silent "reading" with captions
 *
 * Dependencies are injected, so this runs under Node tests with fake timers.
 */

const DEFAULT_CPS = 15; // characters per second at rate 1.0 (~170 wpm)

export function createSpeechClock({
  synth = typeof globalThis !== 'undefined' ? globalThis.speechSynthesis : undefined,
  Utterance = typeof globalThis !== 'undefined' ? globalThis.SpeechSynthesisUtterance : undefined,
  now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  setIntervalFn = (...a) => setInterval(...a),
  clearIntervalFn = (...a) => clearInterval(...a),
  tickMs = 80,
  boundaryGraceMs = 700,
} = {}) {
  let cps = DEFAULT_CPS;     // learns from real utterances
  let session = 0;           // invalidates callbacks of cancelled sentences
  let current = null;        // running sentence state

  const ttsAvailable = () => !!(synth && Utterance);

  function stopTicker(s) {
    if (s?.ticker != null) { clearIntervalFn(s.ticker); s.ticker = null; }
  }

  function speak(text, { rate = 1, voice = null, muted = false, onStart, onChar, onEnd } = {}) {
    cancel();
    const id = ++session;
    const len = text.length;
    const s = {
      id, len, rate, text,
      startedAt: 0, pausedAt: 0, pausedTotal: 0,
      lastChar: 0, boundarySeen: false, ended: false, ticker: null,
      useTts: !muted && ttsAvailable(),
    };
    current = s;

    const emitChar = (c) => {
      const v = Math.max(s.lastChar, Math.min(len, Math.floor(c)));
      if (v !== s.lastChar || c === 0) { s.lastChar = v; onChar?.(v); }
    };
    const elapsedMs = () => (s.pausedAt ? s.pausedAt : now()) - s.startedAt - s.pausedTotal;
    const finish = (natural) => {
      if (s.ended || s.id !== session) return;
      s.ended = true;
      stopTicker(s);
      if (natural && s.useTts && elapsedMs() > 300) {
        const measured = len / (elapsedMs() / 1000) / rate;
        if (Number.isFinite(measured) && measured > 5 && measured < 40) cps = cps * 0.6 + measured * 0.4;
      }
      emitChar(len);
      onEnd?.();
    };

    const startTicker = (driveAlways) => {
      s.ticker = setIntervalFn(() => {
        if (s.id !== session || s.ended || s.pausedAt) return;
        const est = (elapsedMs() / 1000) * cps * rate;
        if (!s.useTts) {
          if (est >= len) finish(false); else emitChar(est);
          return;
        }
        // TTS: only drive from the timer while no boundary events arrive
        if (driveAlways || (!s.boundarySeen && elapsedMs() > boundaryGraceMs)) emitChar(Math.min(est, len - 1));
      }, tickMs);
    };

    s.startedAt = now();
    if (s.useTts) {
      const u = new Utterance(text);
      u.rate = rate;
      if (voice) u.voice = voice;
      u.onstart = () => { s.startedAt = now(); onStart?.(); };
      u.onboundary = (e) => {
        if (s.id !== session || s.ended) return;
        if (e.name && e.name !== 'word') return;
        s.boundarySeen = true;
        emitChar(e.charIndex ?? 0);
      };
      u.onend = () => finish(true);
      u.onerror = (e) => {
        if (s.id !== session) return;
        const kind = e?.error || '';
        if (kind === 'canceled' || kind === 'interrupted') return;
        finish(false);
      };
      startTicker(false);
      synth.speak(u);
    } else {
      onStart?.();
      startTicker(true);
    }
    emitChar(0);
    return id;
  }

  function pause() {
    const s = current;
    if (!s || s.ended || s.pausedAt) return;
    s.pausedAt = now();
    if (s.useTts) synth.pause?.();
  }

  function resume() {
    const s = current;
    if (!s || s.ended || !s.pausedAt) return;
    s.pausedTotal += now() - s.pausedAt;
    s.pausedAt = 0;
    if (s.useTts) synth.resume?.();
  }

  function cancel() {
    const s = current;
    session += 1; // invalidate callbacks first, so cancel() never fires onEnd
    if (s) {
      stopTicker(s);
      s.ended = true;
      if (s.useTts) synth.cancel?.();
    }
    current = null;
  }

  return {
    speak, pause, resume, cancel,
    get isPaused() { return !!current?.pausedAt; },
    get calibratedCps() { return cps; },
    ttsAvailable,
  };
}
