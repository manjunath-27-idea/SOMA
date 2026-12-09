// Run with:  node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createMeshIndex, heightBand } from '../src/director/meshIndex.js';
import { normalizeScript, scriptFromText, splitSentences, extractJson, cleanSpeech } from '../src/director/script.js';
import { createSpeechClock } from '../src/director/speechClock.js';
import { createDirector, planBeat } from '../src/director/director.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'mesh_manifest.json'), 'utf8'));
const index = createMeshIndex(manifest);

// ---------------------------------------------------------------- manifest
test('manifest covers every GLB mesh with unique ids', () => {
  assert.equal(manifest.total, 3710);
  assert.equal(new Set(manifest.meshes.map((m) => m.id)).size, manifest.total);
  for (const layer of ['body', 'skeleton', 'cardio', 'heart', 'nervous', 'visceral', 'muscular', 'muscularInsertions']) {
    assert.ok(manifest.layers[layer].meshes > 0, layer);
  }
});

test('spatial data is sane: +X is the patient left, heart is in the thorax', () => {
  const lv = index.get('Left ventricle');
  const ra = index.get('Right atrium');
  assert.ok(lv.lateral > ra.lateral, 'left ventricle should be to the patient left of the right atrium');
  assert.equal(heightBand(lv.height), 'thorax');
  assert.equal(index.get('Liver').lateral < index.get('Stomach').lateral, true);
});

// ---------------------------------------------------------------- resolve
test('resolve: exact id, phrase, side word, plural', () => {
  assert.deepEqual(index.resolve('Left ventricle').ids, ['Left ventricle']);
  assert.equal(index.resolve('left ventricle').how, 'id');
  assert.equal(index.resolve('ventricle').how, 'phrase');
  assert.ok(index.resolve('mitral valve').ids.length >= 1);
  const both = index.resolve('ventricle').ids;
  assert.ok(both.includes('Left ventricle') && both.includes('Right ventricle'));
  const onlyLeft = index.resolve('left ventricle').ids;
  assert.ok(!onlyLeft.includes('Right ventricle'));
  assert.ok(index.resolve('ventricles').ids.length >= 2);
});

test('resolve: unknown names return nothing instead of guessing', () => {
  assert.equal(index.resolve('flux capacitor').ids.length, 0);
  assert.equal(index.resolve('').ids.length, 0);
});

// ---------------------------------------------------------------- mentions
test('findMentions finds structures with correct character offsets', () => {
  const text = 'Blood leaves the left ventricle through the aortic valve.';
  const ms = index.findMentions(text);
  const phrases = ms.map((m) => text.slice(m.start, m.end).toLowerCase());
  assert.ok(phrases.some((p) => p.includes('left ventricle')), JSON.stringify(phrases));
  assert.ok(phrases.some((p) => p.includes('aortic valve')), JSON.stringify(phrases));
  for (const m of ms) assert.ok(m.start >= 0 && m.end > m.start && m.ids.length > 0);
  // ordered and non-overlapping
  for (let i = 1; i < ms.length; i++) assert.ok(ms[i].start >= ms[i - 1].end);
});

test('findMentions respects spoken side words', () => {
  const ms = index.findMentions('The left ventricle pumps hard.');
  const m = ms.find((x) => x.phrase.includes('ventricle'));
  assert.deepEqual(m.ids, ['Left ventricle']);
});

test('findMentions ignores generic words that are not structures', () => {
  const ms = index.findMentions('The body has a system of parts on the left and right.');
  assert.equal(ms.length, 0, JSON.stringify(ms));
});

test('candidates returns real ids relevant to the question', () => {
  const c = index.candidates('What does the mitral valve do?', { limit: 20 });
  assert.ok(c.length > 0 && c.length <= 20);
  assert.ok(c.every((x) => index.has(x.id)));
  assert.ok(c.some((x) => /left atrioventricular valve/i.test(x.id)), JSON.stringify(c.slice(0, 5)));
});

test('outline is compact', () => {
  const o = index.outline();
  assert.ok(o.includes('heart') && o.includes('skeleton'));
  assert.ok(o.length < 6000, `outline too long: ${o.length}`);
});

// ---------------------------------------------------------------- script
test('cleanSpeech strips markdown, tags and command blocks', () => {
  const t = cleanSpeech('### Heart\n**The heart** pumps [Highlight: Heart] blood.\n[COMMANDS][{"a":1}][/COMMANDS]');
  assert.equal(t, 'Heart The heart pumps blood.');
});

test('splitSentences keeps abbreviations together', () => {
  const s = splitSentences('It sits left, e.g. behind the sternum. It beats 70 times a minute.');
  assert.equal(s.length, 2);
});

test('extractJson handles fences, prose around JSON and truncation', () => {
  assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(extractJson('Sure! {"a":2} hope that helps'), { a: 2 });
  const trunc = extractJson('{"beats":[{"say":"First line."},{"say":"Second line."},{"say":"Third li');
  assert.equal(trunc.beats.length, 2);
  assert.equal(extractJson('no json here'), null);
});

test('normalizeScript resolves names, clamps values and reports problems', () => {
  const { script, warnings } = normalizeScript(
    {
      title: 'Heart',
      beats: [
        {
          say: 'The left ventricle ejects blood into the aorta.',
          focus: ['Left ventricle', 'Totally made up organ'],
          layers: { skin: 5, Heart: true, bogus: 1 },
          view: 'ANTERIOR',
          slice: { axis: 'y', height: 9 },
          cues: [{ phrase: 'aorta', focus: ['Aorta'] }, { phrase: 'not in text', focus: ['Aorta'] }],
        },
        { say: '' },
        { say: 'Second beat.', view: 'sideways' },
      ],
    },
    index,
  );
  assert.equal(script.beats.length, 2);
  const b = script.beats[0];
  assert.deepEqual(b.focusIds.filter((x) => x === 'Left ventricle'), ['Left ventricle']);
  assert.deepEqual(b.unresolved, ['Totally made up organ']);
  assert.equal(b.layers.body, 1);
  assert.equal(b.layers.heart, 1);
  assert.equal(b.layers.bogus, undefined);
  assert.equal(b.view, 'anterior');
  assert.deepEqual(b.slice, { axis: 'Y', height: 1 });
  assert.ok(warnings.some((w) => w.includes('not in the narration')));
  assert.equal(script.beats[1].view, null);
});

test('normalizeScript never throws on garbage', () => {
  for (const bad of [null, undefined, '', 'hello', 42, [], {}, { beats: 'x' }, { beats: [null, 1, 'a'] }]) {
    const r = normalizeScript(bad, index);
    assert.ok(Array.isArray(r.script.beats));
  }
});

test('scriptFromText turns a plain answer into beats with automatic focus', () => {
  const text = '### Heart\nThe **left ventricle** pumps oxygenated blood into the aorta. Blood returns to the right atrium. ' +
    'The mitral valve separates the left atrium from the left ventricle.';
  const s = scriptFromText(text, index, { maxChars: 120 });
  assert.ok(s.beats.length >= 2);
  assert.equal(s.source, 'auto');
  assert.ok(s.beats.every((b) => b.say.length <= 400));
  assert.ok(s.beats.some((b) => b.focusIds.includes('Left ventricle')));
  assert.ok(s.beats.every((b) => !b.say.includes('*') && !b.say.includes('#')));
});

// ---------------------------------------------------------------- planBeat
test('planBeat: explicit cues override overlapping auto cues; frame falls back to mentions', () => {
  const beat = {
    say: 'The mitral valve opens into the left ventricle.',
    focusIds: [],
    cues: [{ at: 4, phrase: 'mitral valve', ids: ['Left ventricle'] }],
  };
  const p = planBeat(beat, index);
  const at4 = p.cues.filter((c) => c.at >= 2 && c.at < 16);
  assert.equal(at4.length, 1);
  assert.equal(at4[0].source, 'ai');
  assert.ok(p.frameIds.length > 0);
  for (let i = 1; i < p.cues.length; i++) assert.ok(p.cues[i].at >= p.cues[i - 1].at);
});

// ---------------------------------------------------------------- speech clock
function fakeTimers() {
  let t = 0;
  const intervals = new Map();
  let nextId = 1;
  return {
    now: () => t,
    setIntervalFn: (fn, ms) => { const id = nextId++; intervals.set(id, { fn, ms, next: t + ms }); return id; },
    clearIntervalFn: (id) => intervals.delete(id),
    advance(ms) {
      const end = t + ms;
      while (true) {
        let soonest = null;
        for (const [id, iv] of intervals) if (iv.next <= end && (!soonest || iv.next < soonest[1].next)) soonest = [id, iv];
        if (!soonest) break;
        t = soonest[1].next;
        soonest[1].next += soonest[1].ms;
        soonest[1].fn();
      }
      t = end;
    },
  };
}

test('speechClock (muted): reads at a steady pace and ends', () => {
  const tm = fakeTimers();
  const clock = createSpeechClock({ ...tm, synth: null, Utterance: null });
  const chars = [];
  let ended = false;
  clock.speak('x'.repeat(150), { muted: true, onChar: (c) => chars.push(c), onEnd: () => { ended = true; } });
  tm.advance(5000);
  assert.equal(ended, false);
  assert.ok(chars[chars.length - 1] > 50 && chars[chars.length - 1] < 100, String(chars[chars.length - 1]));
  tm.advance(6000);
  assert.equal(ended, true);
  assert.equal(chars[chars.length - 1], 150);
  for (let i = 1; i < chars.length; i++) assert.ok(chars[i] >= chars[i - 1], 'monotonic');
});

test('speechClock (muted): pause freezes progress, resume continues', () => {
  const tm = fakeTimers();
  const clock = createSpeechClock({ ...tm, synth: null, Utterance: null });
  let last = 0;
  clock.speak('x'.repeat(300), { muted: true, onChar: (c) => { last = c; } });
  tm.advance(2000);
  const atPause = last;
  clock.pause();
  tm.advance(10000);
  assert.equal(last, atPause);
  clock.resume();
  tm.advance(2000);
  assert.ok(last > atPause);
});

function fakeSynth({ fireBoundaries }) {
  const synth = {
    spoken: null, cancelled: 0, paused: 0, resumed: 0,
    speak(u) { synth.spoken = u; },
    cancel() { synth.cancelled++; },
    pause() { synth.paused++; },
    resume() { synth.resumed++; },
  };
  class Utterance { constructor(text) { this.text = text; } }
  return { synth, Utterance, fireBoundaries };
}

test('speechClock (TTS): follows boundary events and ends on utterance end', () => {
  const tm = fakeTimers();
  const { synth, Utterance } = fakeSynth({ fireBoundaries: true });
  const clock = createSpeechClock({ ...tm, synth, Utterance });
  const chars = [];
  let ended = 0;
  clock.speak('hello brave new world', { onChar: (c) => chars.push(c), onEnd: () => { ended++; } });
  synth.spoken.onstart();
  tm.advance(300);
  synth.spoken.onboundary({ name: 'word', charIndex: 6 });
  synth.spoken.onboundary({ name: 'word', charIndex: 12 });
  tm.advance(3000); // boundary seen -> timer must not run ahead
  assert.equal(chars[chars.length - 1], 12);
  synth.spoken.onend();
  assert.equal(ended, 1);
  assert.equal(chars[chars.length - 1], 21);
});

test('speechClock (TTS): falls back to the timer when the voice sends no boundaries', () => {
  const tm = fakeTimers();
  const { synth, Utterance } = fakeSynth({ fireBoundaries: false });
  const clock = createSpeechClock({ ...tm, synth, Utterance });
  const chars = [];
  clock.speak('x'.repeat(200), { onChar: (c) => chars.push(c) });
  synth.spoken.onstart();
  tm.advance(4000);
  assert.ok(chars[chars.length - 1] > 20, `timer fallback did not advance: ${chars[chars.length - 1]}`);
});

test('speechClock: cancel does not fire onEnd, and cancelled utterances are ignored', () => {
  const tm = fakeTimers();
  const { synth, Utterance } = fakeSynth({ fireBoundaries: true });
  const clock = createSpeechClock({ ...tm, synth, Utterance });
  let ended = 0;
  clock.speak('first sentence', { onEnd: () => { ended++; } });
  const first = synth.spoken;
  clock.cancel();
  first.onerror({ error: 'canceled' });
  first.onend();
  assert.equal(ended, 0);
});

// ---------------------------------------------------------------- director
function makeHarness(script, { voice = false } = {}) {
  const tm = fakeTimers();
  const timeouts = [];
  const clock = createSpeechClock({ ...tm, synth: null, Utterance: null });
  const actions = [];
  const events = [];
  const director = createDirector({
    index,
    speech: clock,
    apply: (a) => actions.push(a),
    emit: (e) => events.push(e),
    setTimeoutFn: (fn, ms) => { const id = timeouts.length; timeouts.push({ fn, at: tm.now() + ms, done: false }); return id; },
    clearTimeoutFn: (id) => { if (timeouts[id]) timeouts[id].done = true; },
  });
  // step in small increments so timers created while advancing still get run
  const advance = (ms) => {
    const end = tm.now() + ms;
    while (tm.now() < end) {
      tm.advance(Math.min(50, end - tm.now()));
      for (;;) {
        const due = timeouts.filter((t) => !t.done && t.at <= tm.now())[0];
        if (!due) break;
        due.done = true;
        due.fn();
      }
    }
  };
  director.play(script, { voice });
  return { director, actions, events, advance };
}

const demoScript = () => scriptFromText(
  'Blood enters the right atrium. It passes the tricuspid valve into the right ventricle. ' +
  'Then the left ventricle pumps it through the aortic valve.',
  index,
  { maxChars: 60 },
);

test('director: frames the first beat immediately and fires cues in spoken order', () => {
  const script = demoScript();
  assert.ok(script.beats.length >= 2, `expected several beats, got ${script.beats.length}`);
  const h = makeHarness(script);
  const beatIdx = h.actions.findIndex((a) => a.type === 'beat');
  const frameIdx = h.actions.findIndex((a) => a.type === 'frame');
  assert.ok(beatIdx >= 0 && frameIdx > beatIdx, 'beat must be applied before framing');
  assert.ok(h.actions[frameIdx].ids.length > 0, 'camera should be told what to frame right away');
  h.advance(30000);
  const cues = h.events.filter((e) => e.type === 'cue').map((e) => e.cue.phrase);
  assert.ok(cues.length >= 3, JSON.stringify(cues));
  assert.ok(cues.indexOf('right atrium') < cues.indexOf('left ventricle') || cues.some((c) => /atrium/.test(c)));
  assert.ok(h.events.some((e) => e.type === 'end'));
  assert.equal(h.director.status, 'idle');
});

test('director: cursor is set while a structure is spoken and cleared afterwards', () => {
  const h = makeHarness(demoScript());
  h.advance(30000);
  const cursorSets = h.actions.filter((a) => a.type === 'cursor' && a.ids.length > 0);
  assert.ok(cursorSets.length >= 3);
  assert.deepEqual(h.actions.filter((a) => a.type === 'cursor').pop().ids, []);
});

test('director: pause and resume continue from the same beat', () => {
  const h = makeHarness(demoScript());
  h.advance(1500);
  const before = h.director.beatIndex;
  h.director.pause();
  assert.equal(h.director.status, 'paused');
  h.advance(60000);
  assert.equal(h.director.beatIndex, before, 'must not advance while paused');
  h.director.resume();
  h.advance(60000);
  assert.equal(h.director.status, 'idle');
});

test('director: next / prev jump between beats; stop restores the scene', () => {
  const h = makeHarness(demoScript());
  h.director.next();
  assert.equal(h.director.beatIndex, 1);
  h.director.prev();
  assert.equal(h.director.beatIndex, 0);
  h.director.stop();
  assert.equal(h.actions.filter((a) => a.type === 'restore').length, 1);
  assert.equal(h.director.status, 'idle');
  const n = h.actions.length;
  h.advance(60000);
  assert.equal(h.actions.length, n, 'nothing may fire after stop');
});

test('director: starting a new script replaces the old one without restoring in between', () => {
  const h = makeHarness(demoScript());
  h.advance(500);
  h.director.play(demoScript(), { voice: false });
  assert.equal(h.actions.filter((a) => a.type === 'restore').length, 0);
  assert.equal(h.director.beatIndex, 0);
});

test('director: rejects empty scripts', () => {
  const h = makeHarness(demoScript());
  assert.equal(h.director.play({ beats: [] }), false);
  assert.equal(h.director.play(null), false);
});


// ---------------------------------------------------------------- aliases & honesty about the atlas
import { NOT_MODELLED_PROBES, ALIASES } from '../src/director/aliases.js';

test('every alias target still exists in the atlas (re-export safety net)', () => {
  assert.deepEqual(index.aliasMisses, [], `aliases pointing at missing meshes: ${index.aliasMisses.join(', ')}`);
});

test('everyday names resolve to the official atlas meshes', () => {
  const expect = {
    'mitral valve': 'Posterior leaflet of left atrioventricular valve',
    'aortic valve': 'Non-coronary leaflet',
    windpipe: 'Trachea',
    gullet: 'Oesophagus',
    collarbone: 'Head.Clavicle.l',
    'thigh bone': 'Leg.Femur.r',
    kneecap: 'Leg.Patella.l',
    'vagus nerve': 'Vagus nerve (X).l',
    pituitary: 'Adenohypophysis',
    'pelvic bones': 'Leg.Hip bone',
  };
  for (const [q, id] of Object.entries(expect)) {
    const r = index.resolve(q);
    assert.ok(r.ids.some((x) => x === id || x.startsWith(id)), `${q} -> ${JSON.stringify(r.ids.slice(0, 4))}`);
  }
});

test('group aliases expand to many real meshes', () => {
  assert.ok(index.resolve('spine').ids.length >= 20, 'spine');
  assert.ok(index.resolve('skull').ids.length >= 6, 'skull');
  assert.ok(index.resolve('teeth').ids.length >= 8, 'teeth');
  assert.ok(index.resolve('lungs').ids.length >= 5, 'lungs');
  assert.ok(index.resolve('heart valves').ids.length >= 6, 'heart valves');
});

test('muscular aliases resolve across the muscular layer', () => {
  const groups = {
    quadriceps: 4,
    hamstrings: 3,
    'rotator cuff': 4,
    calves: 4,
    glutes: 3,
    abs: 5,
    lats: 2,
    delts: 3,
  };
  for (const [q, min] of Object.entries(groups)) {
    const r = index.resolve(q);
    assert.ok(r.ids.length >= min, `${q} -> ${r.ids.length} ids`);
    // Origin/insertion meshes reuse muscle names, so allow both muscular
    // layers — but a hit in the skeleton/body layers would be a bad alias.
    for (const id of r.ids) {
      const layer = index.layerOf(id);
      assert.ok(layer === 'muscular' || layer === 'muscularInsertions', `${q} matched ${layer} mesh ${id}`);
    }
  }
});

test('fuzzy matching never guesses across unrelated structures', () => {
  assert.equal(index.resolve('thigh humerus bone').ids.length, 0);
  assert.equal(index.resolve('purple dragon').ids.length, 0);
  for (const id of index.resolve('thigh bone').ids) assert.match(id, /Femur/);
});

test('mentions understand everyday names inside narration', () => {
  const text = 'Food passes down the gullet to the stomach, while air travels through the windpipe.';
  const found = index.findMentions(text).map((m) => text.slice(m.start, m.end).toLowerCase());
  assert.ok(found.includes('gullet') && found.includes('stomach') && found.includes('windpipe'), JSON.stringify(found));
});

test('partial coverage is reported honestly', () => {
  assert.match(index.noteFor('mitral valve'), /posterior leaflet/i);
  assert.equal(index.noteFor('stomach'), null);
});

test('things the atlas does NOT contain really are absent (keep NOT_MODELLED honest)', () => {
  for (const term of NOT_MODELLED_PROBES) {
    const r = index.resolve(term);
    // sub-parts may exist ("Tonsil of cerebellum"); the whole structure must not
    assert.ok(r.ids.length === 0 || r.how === 'fuzzy', `"${term}" now exists in the atlas (${r.ids[0]}). Remove it from NOT_MODELLED in aliases.js.`);
  }
});

test('alias keys are unique after normalisation', () => {
  const seen = new Set();
  for (const k of Object.keys(ALIASES)) {
    const n = k.toLowerCase();
    assert.ok(!seen.has(n), `duplicate alias ${k}`);
    seen.add(n);
  }
});

// ---------------------------------------------------------------- scene adapter (layers, camera, restore)
import { createSceneAdapter, sliceToWorld } from '../src/director/sceneAdapter.js';

function fakeScene(overrides = {}) {
  const st = {
    showBody: false, showSkeleton: true, showCardio: false, showHeart: false, showNervous: false, showVisceral: false, showMuscular: false, showMuscularInsertions: false,
    layerOpacities: { body: 0.15, skeleton: 1, cardio: 1, heart: 1, nervous: 1, visceral: 1, muscular: 1, muscularInsertions: 1 },
    nervousSubsystems: { brain: false, cranialNerves: false, spinalCord: false, peripheralNerves: false, autonomic: false, specialSenses: false },
    visceralSubsystems: { digestive: false, respiratory: false, urinary: false, endocrine: false, reproductive: false },
    clipX: 0, clipY: 0, clipZ: 0, clipEnabledX: false, clipEnabledY: false, clipEnabledZ: false,
    heartbeatActive: false, activeOrgan: 'Mandible', highlightedOrgans: ['Liver'],
    cursor: [], cameraView: null, jaw: false,
    ...overrides,
  };
  const S = {
    get showBody() { return st.showBody; }, get showSkeleton() { return st.showSkeleton; }, get showCardio() { return st.showCardio; },
    get showHeart() { return st.showHeart; }, get showNervous() { return st.showNervous; }, get showVisceral() { return st.showVisceral; },
    get showMuscular() { return st.showMuscular; }, get showMuscularInsertions() { return st.showMuscularInsertions; },
    get layerOpacities() { return st.layerOpacities; }, get nervousSubsystems() { return st.nervousSubsystems; }, get visceralSubsystems() { return st.visceralSubsystems; },
    get clipX() { return st.clipX; }, get clipY() { return st.clipY; }, get clipZ() { return st.clipZ; },
    get clipEnabledX() { return st.clipEnabledX; }, get clipEnabledY() { return st.clipEnabledY; }, get clipEnabledZ() { return st.clipEnabledZ; },
    get heartbeatActive() { return st.heartbeatActive; }, get activeOrgan() { return st.activeOrgan; }, get highlightedOrgans() { return st.highlightedOrgans; },
    setShowBody: (v) => { st.showBody = v; }, setShowSkeleton: (v) => { st.showSkeleton = v; }, setShowCardio: (v) => { st.showCardio = v; },
    setShowHeart: (v) => { st.showHeart = v; }, setShowNervous: (v) => { st.showNervous = v; }, setShowVisceral: (v) => { st.showVisceral = v; },
    setShowMuscular: (v) => { st.showMuscular = v; }, setShowMuscularInsertions: (v) => { st.showMuscularInsertions = v; },
    setLayerOpacities: (f) => { st.layerOpacities = typeof f === 'function' ? f(st.layerOpacities) : f; },
    setNervousSubsystems: (v) => { st.nervousSubsystems = v; }, setVisceralSubsystems: (v) => { st.visceralSubsystems = v; },
    setClipX: (v) => { st.clipX = v; }, setClipY: (v) => { st.clipY = v; }, setClipZ: (v) => { st.clipZ = v; },
    setClipEnabledX: (v) => { st.clipEnabledX = v; }, setClipEnabledY: (v) => { st.clipEnabledY = v; }, setClipEnabledZ: (v) => { st.clipEnabledZ = v; },
    setHeartbeatActive: (v) => { st.heartbeatActive = v; }, setActiveOrgan: (v) => { st.activeOrgan = v; }, setHighlightedOrgans: (v) => { st.highlightedOrgans = v; },
    setCursorOrgans: (v) => { st.cursor = v; }, setCameraView: (v) => { st.cameraView = v; }, setJawSpeechActive: (v) => { st.jaw = v; }, setJawSpeechPhoneme: () => {},
  };
  return { S, st };
}
const beatOf = (over = {}) => ({ say: 'x', focusIds: [], layers: null, isolate: null, view: null, slice: null, heartbeat: false, cues: [], ...over });

test('adapter: framing heart structures turns the heart layer on, fades the others, and restore puts everything back', () => {
  const { S, st } = fakeScene();
  const events = [];
  const ad = createSceneAdapter({ index, getScene: () => S, onSnapshotChange: (v) => events.push(v) });
  const before = JSON.stringify({ ...st });

  ad.apply({ type: 'beat', beat: beatOf() });
  ad.apply({ type: 'frame', ids: ['Left ventricle', 'Right atrium'] });
  assert.equal(st.showHeart, true);
  assert.ok(st.layerOpacities.heart >= 0.9);
  assert.equal(st.layerOpacities.skeleton, 0.18, 'unrelated visible layer becomes faint context');
  assert.equal(st.showCardio, false, 'layers that were off and not needed stay off');
  assert.deepEqual(st.highlightedOrgans, ['Left ventricle', 'Right atrium']);
  assert.equal(st.activeOrgan, null);
  assert.equal(ad.hasSnapshot(), true);

  ad.apply({ type: 'restore' });
  assert.equal(JSON.stringify({ ...st }), before, 'scene must be exactly as before narration');
  assert.equal(ad.hasSnapshot(), false);
  assert.deepEqual(events, [true, false]);
});

test('adapter: nervous / visceral layers also switch on all their subsystems (otherwise nothing would render)', () => {
  const { S, st } = fakeScene();
  const ad = createSceneAdapter({ index, getScene: () => S });
  ad.apply({ type: 'beat', beat: beatOf() });
  ad.apply({ type: 'frame', ids: ['Liver', 'Pons.r'] });
  assert.equal(st.showVisceral, true);
  assert.equal(st.showNervous, true);
  assert.ok(Object.values(st.visceralSubsystems).every(Boolean));
  assert.ok(Object.values(st.nervousSubsystems).every(Boolean));
});

test('adapter: explicit layers/isolate/view/heartbeat/slice from the AI are honoured and block auto-dimming', () => {
  const { S, st } = fakeScene({ showCardio: true });
  const ad = createSceneAdapter({ index, getScene: () => S });
  ad.apply({ type: 'beat', beat: beatOf({ layers: { heart: 1, skeleton: 0 }, view: 'posterior', heartbeat: true, slice: { axis: 'Y', height: 0 } }) });
  ad.apply({ type: 'frame', ids: ['Left ventricle'] });
  assert.equal(st.showHeart, true);
  assert.equal(st.showSkeleton, false, 'opacity 0 hides the layer');
  assert.equal(st.layerOpacities.cardio, 1, 'AI controls layers, so no automatic dimming');
  assert.equal(st.cameraView, 'posterior');
  assert.equal(st.heartbeatActive, true);
  assert.equal(st.clipEnabledY, true);
  assert.ok(Math.abs(st.clipY - 0.02) < 1e-9, `clipY ${st.clipY}`);
  ad.apply({ type: 'restore' });
  assert.equal(st.clipEnabledY, false);
  assert.equal(st.cameraView, null);
  assert.equal(st.heartbeatActive, false);
});

test('adapter: isolate shows exactly one system', () => {
  const { S, st } = fakeScene({ showBody: true, showSkeleton: true });
  const ad = createSceneAdapter({ index, getScene: () => S });
  ad.apply({ type: 'beat', beat: beatOf({ isolate: 'nervous' }) });
  assert.deepEqual([st.showBody, st.showSkeleton, st.showCardio, st.showHeart, st.showNervous, st.showVisceral], [false, false, false, false, true, false]);
});

test('adapter: cursor and speech actions reach the scene', () => {
  const { S, st } = fakeScene();
  const ad = createSceneAdapter({ index, getScene: () => S });
  ad.apply({ type: 'cursor', ids: ['Liver'] });
  assert.deepEqual(st.cursor, ['Liver']);
  ad.apply({ type: 'speech', speaking: true });
  assert.equal(st.jaw, true);
  ad.apply({ type: 'speech', speaking: false });
  assert.equal(st.jaw, false);
});

test('adapter: a second narration keeps the ORIGINAL snapshot, so restore returns to the user\'s own view', () => {
  const { S, st } = fakeScene();
  const ad = createSceneAdapter({ index, getScene: () => S });
  const original = JSON.stringify({ ...st });
  ad.apply({ type: 'beat', beat: beatOf() });
  ad.apply({ type: 'frame', ids: ['Liver'] });
  ad.apply({ type: 'beat', beat: beatOf() }); // next script starts while the scene is still modified
  ad.apply({ type: 'frame', ids: ['Pons.r'] });
  ad.apply({ type: 'restore' });
  assert.equal(JSON.stringify({ ...st }), original);
});

test('sliceToWorld maps -1..1 into the clip slider range', () => {
  for (const axis of ['X', 'Y', 'Z']) for (const h of [-1, 0, 1]) {
    const w = sliceToWorld(axis, h);
    assert.ok(w >= -1.5 && w <= 1.5, `${axis} ${h} -> ${w}`);
  }
});
