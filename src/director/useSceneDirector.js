/**
 * useSceneDirector — connects the Director engine to SOMA's real scene state.
 *
 * App.jsx passes one `scene` object (current values + setters). The hook:
 *   - owns the Director + speech clock
 *   - translates Director actions into the same state setters the UI buttons use
 *   - remembers how the scene looked before narration so "Restore view" works
 *   - exposes caption / progress state for <DirectorBar/>
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createDirector } from './director';
import { createSpeechClock } from './speechClock';
import { createSceneAdapter } from './sceneAdapter';

const IDLE_UI = {
  status: 'idle', beatIndex: -1, total: 0, title: '', text: '', charIndex: 0, cue: '', canRestore: false, source: '',
};

export function useSceneDirector({ scene, index }) {
  const sceneRef = useRef(scene);
  useEffect(() => { sceneRef.current = scene; });

  const [ui, setUi] = useState(IDLE_UI);
  const [voice, setVoiceState] = useState(() => {
    try { return localStorage.getItem('soma_narration_voice') !== 'off'; } catch { return true; }
  });
  const [rate, setRateState] = useState(1);

  const director = useMemo(() => {
    if (!index) return null;

    // getScene reads a ref, but only when the Director acts (timers, speech events, buttons) — never during render.
    // eslint-disable-next-line react-hooks/refs
    const adapter = createSceneAdapter({
      index,
      getScene: () => sceneRef.current,
      onSnapshotChange: (has) => setUi((u) => ({ ...u, canRestore: has })),
    });
    const { apply, restore } = adapter;

    const emit = (e) => {
      switch (e.type) {
        case 'start': setUi((u) => ({ ...u, status: 'playing', total: e.script.beats.length, title: e.script.title || '', source: e.script.source || '', beatIndex: 0, canRestore: true })); break;
        case 'beat': setUi((u) => ({ ...u, beatIndex: e.index, total: e.total, text: e.beat.say, charIndex: 0, cue: '' })); break;
        case 'progress': setUi((u) => (u.charIndex === e.charIndex ? u : { ...u, charIndex: e.charIndex })); break;
        case 'cue': setUi((u) => ({ ...u, cue: e.cue.phrase })); break;
        case 'status': setUi((u) => ({ ...u, status: e.status })); break;
        case 'end': setUi((u) => ({ ...u, status: 'idle', cue: '', charIndex: u.text.length })); break;
        case 'stop': setUi((u) => ({ ...u, status: 'idle', cue: '', beatIndex: -1, text: '', charIndex: 0 })); break;
        default: break;
      }
    };

    const d = createDirector({ index, speech: createSpeechClock(), apply, emit });
    d.restoreScene = restore;
    return d;
  }, [index]);

  useEffect(() => () => director?.stop({ restore: false, silent: true }), [director]);

  const play = useCallback((script) => director?.play(script, { voice, rate }) ?? false, [director, voice, rate]);
  const setVoice = useCallback((on) => {
    setVoiceState(on);
    try { localStorage.setItem('soma_narration_voice', on ? 'on' : 'off'); } catch { /* storage unavailable */ }
    director?.setVoice(on);
  }, [director]);
  const setRate = useCallback((r) => { setRateState(r); director?.setRate(r); }, [director]);

  return {
    ready: !!director,
    ui, voice, rate,
    play,
    stop: useCallback(() => director?.stop({ restore: true }), [director]),
    pause: useCallback(() => director?.pause(), [director]),
    resume: useCallback(() => director?.resume(), [director]),
    next: useCallback(() => director?.next(), [director]),
    prev: useCallback(() => director?.prev(), [director]),
    restore: useCallback(() => director?.restoreScene(), [director]),
    setVoice, setRate,
  };
}
