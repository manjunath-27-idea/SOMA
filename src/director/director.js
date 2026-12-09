/**
 * director.js — plays a script on the 3D scene, in sync with the narrator's voice.
 *
 * Responsibilities
 *   - run beats one after another (pause / resume / next / previous / stop)
 *   - at the start of a beat: frame the beat's structures, set layers/view/slice
 *   - while speaking: fire "cues" at the exact character where each structure is
 *     named (explicit cues from the AI + automatic cues found by the mesh index)
 *   - tell the UI where we are (captions, progress)
 *
 * It does not know about React or three.js. The app provides `apply(action)`:
 *
 *   { type: 'beat',   beat, index, total }   set layers / view / slice / physiology
 *   { type: 'frame',  ids }                  camera frames + highlights these meshes
 *   { type: 'cursor', ids, phrase }          "reading cursor": what is being said right now
 *   { type: 'speech', speaking }             narrator started / stopped (jaw, mic UI)
 *   { type: 'restore' }                      put the scene back as it was
 */

const MAX_CURSOR_IDS = 12;

/** Merge explicit AI cues with automatic cues found in the sentence. */
export function planBeat(beat, index) {
  const auto = index
    ? index.findMentions(beat.say).map((m) => ({
        at: m.start,
        end: m.end,
        phrase: m.phrase,
        ids: m.ids.slice(0, MAX_CURSOR_IDS),
        source: 'auto',
      }))
    : [];
  const explicit = (beat.cues || []).map((c) => ({
    at: c.at,
    end: c.at + (c.phrase || '').length,
    phrase: c.phrase,
    ids: c.ids.slice(0, MAX_CURSOR_IDS),
    source: 'ai',
  }));

  // explicit cue wins over an auto cue that starts within the same phrase
  const kept = auto.filter((a) => !explicit.some((e) => a.at >= e.at - 2 && a.at < e.end));
  const cues = [...kept, ...explicit].sort((a, b) => a.at - b.at);

  let frameIds = beat.focusIds && beat.focusIds.length
    ? beat.focusIds
    : [...new Set(auto.flatMap((m) => m.ids))];
  frameIds = frameIds.slice(0, 60);
  return { cues, frameIds };
}

export function createDirector({ index, speech, apply, emit = () => {}, setTimeoutFn, clearTimeoutFn } = {}) {
  const st = setTimeoutFn || ((...a) => setTimeout(...a));
  const ct = clearTimeoutFn || ((...a) => clearTimeout(...a));

  let script = null;
  let status = 'idle'; // idle | playing | paused
  let beatIndex = -1;
  let token = 0;
  let holdTimer = null;
  let holdPending = false; // paused while waiting between beats
  let options = { voice: true, rate: 1 };
  let plan = null;
  let nextCue = 0;

  const setStatus = (s) => { status = s; emit({ type: 'status', status }); };
  const clearHold = () => { if (holdTimer != null) { ct(holdTimer); holdTimer = null; } };

  function runBeat(i) {
    clearHold();
    holdPending = false;
    const myToken = ++token;
    if (!script || i < 0 || i >= script.beats.length) { finish(); return; }

    beatIndex = i;
    const beat = script.beats[i];
    plan = planBeat(beat, index);
    nextCue = 0;

    apply({ type: 'beat', beat, index: i, total: script.beats.length });
    apply({ type: 'frame', ids: plan.frameIds });
    apply({ type: 'cursor', ids: [] });
    emit({ type: 'beat', index: i, total: script.beats.length, beat, cues: plan.cues, frameIds: plan.frameIds });

    speech.speak(beat.say, {
      rate: options.rate,
      muted: !options.voice,
      onStart: () => apply({ type: 'speech', speaking: true }),
      onChar: (c) => {
        if (myToken !== token) return;
        while (nextCue < plan.cues.length && plan.cues[nextCue].at <= c) {
          const cue = plan.cues[nextCue++];
          apply({ type: 'cursor', ids: cue.ids, phrase: cue.phrase });
          emit({ type: 'cue', cue, beatIndex: i });
        }
        emit({ type: 'progress', beatIndex: i, charIndex: c, length: beat.say.length });
      },
      onEnd: () => {
        if (myToken !== token) return;
        apply({ type: 'speech', speaking: false });
        apply({ type: 'cursor', ids: [] });
        const wait = beat.pauseMs ?? 350;
        if (status === 'paused') { holdPending = true; return; }
        holdTimer = st(() => { holdTimer = null; runBeat(i + 1); }, wait);
      },
    });
  }

  function finish() {
    token += 1;
    clearHold();
    apply({ type: 'speech', speaking: false });
    apply({ type: 'cursor', ids: [] });
    setStatus('idle');
    emit({ type: 'end', script });
    beatIndex = -1;
  }

  const api = {
    get status() { return status; },
    get beatIndex() { return beatIndex; },
    get script() { return script; },

    play(newScript, opts = {}) {
      if (!newScript || !newScript.beats || !newScript.beats.length) return false;
      api.stop({ restore: false, silent: true });
      script = newScript;
      options = { voice: opts.voice !== false, rate: opts.rate || 1 };
      setStatus('playing');
      emit({ type: 'start', script });
      runBeat(Math.max(0, opts.startAt || 0));
      return true;
    },

    pause() {
      if (status !== 'playing') return;
      const betweenBeats = holdTimer !== null;
      setStatus('paused');
      if (betweenBeats) { clearHold(); holdPending = true; } else speech.pause();
    },

    resume() {
      if (status !== 'paused') return;
      setStatus('playing');
      if (holdPending) { holdPending = false; runBeat(beatIndex + 1); } else speech.resume();
    },

    next() {
      if (!script || status === 'idle') return;
      speech.cancel();
      if (status === 'paused') setStatus('playing');
      runBeat(beatIndex + 1);
    },

    prev() {
      if (!script || status === 'idle') return;
      speech.cancel();
      if (status === 'paused') setStatus('playing');
      runBeat(Math.max(0, beatIndex - 1));
    },

    setVoice(on) {
      options.voice = !!on;
      // takes effect from the next beat; restart current beat so audio switches immediately
      if (status !== 'idle' && beatIndex >= 0) { speech.cancel(); runBeat(beatIndex); }
    },

    setRate(rate) { options.rate = rate; },

    stop({ restore = true, silent = false } = {}) {
      const wasActive = status !== 'idle';
      token += 1;
      clearHold();
      speech.cancel();
      apply({ type: 'speech', speaking: false });
      apply({ type: 'cursor', ids: [] });
      if (wasActive && restore) apply({ type: 'restore' });
      status = 'idle';
      beatIndex = -1;
      if (!silent) { emit({ type: 'status', status }); emit({ type: 'stop' }); }
    },
  };
  return api;
}
