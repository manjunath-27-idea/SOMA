/**
 * sceneAdapter.js — turns Director actions into changes of SOMA's scene state.
 *
 * Pure logic (no React): `getScene()` returns the latest values + setters that
 * App.jsx owns. Kept separate from the hook so it can be tested without a browser.
 */
export const LAYERS = ['body', 'skeleton', 'cardio', 'heart', 'nervous', 'visceral', 'muscular', 'muscularInsertions'];
export const SHOW_SETTER = {
  body: 'setShowBody', skeleton: 'setShowSkeleton', cardio: 'setShowCardio',
  heart: 'setShowHeart', nervous: 'setShowNervous', visceral: 'setShowVisceral',
  muscular: 'setShowMuscular', muscularInsertions: 'setShowMuscularInsertions',
};
export const SHOW_VALUE = {
  body: 'showBody', skeleton: 'showSkeleton', cardio: 'showCardio',
  heart: 'showHeart', nervous: 'showNervous', visceral: 'showVisceral',
  muscular: 'showMuscular', muscularInsertions: 'showMuscularInsertions',
};
const ALL_NERVOUS = { brain: true, cranialNerves: true, spinalCord: true, peripheralNerves: true, autonomic: true, specialSenses: true };
const ALL_VISCERAL = { digestive: true, respiratory: true, urinary: true, endocrine: true, reproductive: true };

// Beat slice height is -1..1; the clip planes use world units (sliders in App.jsx: -1.5..1.5).
// Y spans the model's world height (feet at -1.2, head at about 1.24); X and Z are body half-extents.
export const sliceToWorld = (axis, h) => (axis === 'Y' ? -1.2 + ((h + 1) / 2) * 2.44 : axis === 'X' ? h * 0.5 : h * 0.3);

export function createSceneAdapter({ index, getScene, onSnapshotChange = () => {} }) {
  let snapshot = null;
  let explicitLayers = false; // current beat sets layers itself -> no automatic dimming

  const takeSnapshot = () => {
    if (snapshot) return;
    const S = getScene();
    snapshot = {
      show: Object.fromEntries(LAYERS.map((l) => [l, S[SHOW_VALUE[l]]])),
      opacities: { ...S.layerOpacities },
      nervousSubsystems: { ...S.nervousSubsystems },
      visceralSubsystems: { ...S.visceralSubsystems },
      clip: { x: S.clipX, y: S.clipY, z: S.clipZ, ex: S.clipEnabledX, ey: S.clipEnabledY, ez: S.clipEnabledZ },
      heartbeat: S.heartbeatActive,
      activeOrgan: S.activeOrgan,
      highlighted: [...(S.highlightedOrgans || [])],
    };
    onSnapshotChange(true);
  };

  const restore = () => {
    const S = getScene();
    S.setCursorOrgans([]);
    S.setCameraView(null);
    if (snapshot) {
      const snap = snapshot;
      LAYERS.forEach((l) => S[SHOW_SETTER[l]]?.(snap.show[l]));
      S.setLayerOpacities(snap.opacities);
      S.setNervousSubsystems(snap.nervousSubsystems);
      S.setVisceralSubsystems(snap.visceralSubsystems);
      S.setClipX(snap.clip.x); S.setClipY(snap.clip.y); S.setClipZ(snap.clip.z);
      S.setClipEnabledX(snap.clip.ex); S.setClipEnabledY(snap.clip.ey); S.setClipEnabledZ(snap.clip.ez);
      S.setHeartbeatActive(snap.heartbeat);
      S.setActiveOrgan(snap.activeOrgan);
      S.setHighlightedOrgans(snap.highlighted);
      snapshot = null;
    } else {
      S.setHighlightedOrgans([]);
      S.setActiveOrgan(null);
    }
    explicitLayers = false;
    onSnapshotChange(false);
  };

  const setLayer = (S, layer, visible, opacity) => {
    S[SHOW_SETTER[layer]]?.(visible);
    if (opacity != null) S.setLayerOpacities((p) => ({ ...p, [layer]: opacity }));
    if (visible && layer === 'nervous') S.setNervousSubsystems(ALL_NERVOUS);
    if (visible && layer === 'visceral') S.setVisceralSubsystems(ALL_VISCERAL);
  };

  const applyBeat = (beat) => {
    const S = getScene();
    explicitLayers = !!(beat.layers || beat.isolate);
    if (beat.isolate) {
      LAYERS.forEach((l) => setLayer(S, l, l === beat.isolate, l === beat.isolate ? 1 : undefined));
    } else if (beat.layers) {
      for (const [l, v] of Object.entries(beat.layers)) setLayer(S, l, v > 0, v);
    }
    if (beat.view) S.setCameraView(beat.view);
    if (beat.heartbeat) { S.setShowHeart(true); S.setHeartbeatActive(true); }
    if (beat.slice) {
      const w = sliceToWorld(beat.slice.axis, beat.slice.height);
      if (beat.slice.axis === 'X') { S.setClipX(w); S.setClipEnabledX(true); }
      if (beat.slice.axis === 'Y') { S.setClipY(w); S.setClipEnabledY(true); }
      if (beat.slice.axis === 'Z') { S.setClipZ(w); S.setClipEnabledZ(true); }
    }
  };

  /** Show the structures and fade everything else to "context". */
  const applyFrame = (ids) => {
    const S = getScene();
    S.setActiveOrgan(null);
    S.setHighlightedOrgans(ids);
    if (!ids.length || explicitLayers) return;
    const needed = new Set(index.layersOf(ids));
    LAYERS.forEach((l) => {
      if (needed.has(l)) {
        const cur = S.layerOpacities[l] ?? 1;
        setLayer(S, l, true, l === 'body' ? Math.max(cur, 0.55) : Math.max(cur, 0.9));
      } else if (S[SHOW_VALUE[l]]) {
        S.setLayerOpacities((p) => ({ ...p, [l]: l === 'body' ? 0.06 : 0.18 }));
      }
    });
  };

  const apply = (a) => {
    const S = getScene();
    switch (a.type) {
      case 'beat': takeSnapshot(); applyBeat(a.beat); break;
      case 'frame': applyFrame(a.ids); break;
      case 'cursor': S.setCursorOrgans(a.ids || []); break;
      case 'speech':
        S.setJawSpeechActive?.(!!a.speaking);
        if (a.speaking) S.setJawSpeechPhoneme?.('sentence');
        break;
      case 'restore': restore(); break;
      default: break;
    }
  };

  return { apply, restore, hasSnapshot: () => !!snapshot };
}
