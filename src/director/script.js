/**
 * script.js — the "screenplay" format and everything that produces one.
 *
 * A script is what the Scene Director plays:
 *
 *   {
 *     title: string,
 *     beats: [{
 *       say:      "plain narration, 1-2 sentences",
 *       focus:    ["Left ventricle", "Mitral valve"],   // names or exact mesh ids
 *       layers:   { body: 0.1, heart: 1 },              // opacity 0..1 (>0 also shows the layer)
 *       isolate:  "heart",                              // show only this system
 *       view:     "anterior" | "posterior" | "left" | "right",
 *       slice:    { axis: "Y", height: 0.2 },
 *       heartbeat: true,
 *       cues:     [{ phrase: "mitral valve", focus: ["Mitral valve"] }],
 *       pause_ms: 350
 *     }],
 *     followups: ["..."]
 *   }
 *
 * Producers:  normalizeScript()  (AI JSON, validated)  and  scriptFromText()
 * (any plain answer -> beats with automatic cues).  Pure JS, no browser APIs.
 */

export const VIEWS = ['anterior', 'posterior', 'left', 'right'];
export const LAYER_KEYS = ['body', 'skeleton', 'cardio', 'heart', 'nervous', 'visceral', 'muscular', 'muscularInsertions'];
export const MAX_BEATS = 14;
export const MAX_SAY = 420;

/** JSON Schema used for Claude tool-calling and as documentation for other models. */
export const SCRIPT_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Short title of the explanation.' },
    beats: {
      type: 'array',
      minItems: 1,
      maxItems: MAX_BEATS,
      items: {
        type: 'object',
        properties: {
          say: { type: 'string', description: 'Spoken narration: 1-2 plain sentences, no markdown.' },
          focus: { type: 'array', items: { type: 'string' }, description: 'Atlas names or mesh ids to frame during this beat.' },
          layers: {
            type: 'object',
            description: 'Layer opacity 0..1. Keys: body, skeleton, cardio, heart, nervous, visceral, muscular, muscularInsertions.',
            additionalProperties: { type: 'number' },
          },
          isolate: { type: 'string', description: 'Show only this system: body, skeleton, cardio, heart, nervous, visceral, muscular, muscularInsertions.' },
          view: { type: 'string', enum: VIEWS },
          slice: {
            type: 'object',
            properties: {
              axis: { type: 'string', enum: ['X', 'Y', 'Z'] },
              height: { type: 'number', minimum: -1, maximum: 1 },
            },
          },
          heartbeat: { type: 'boolean' },
          cues: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                phrase: { type: 'string', description: 'Words inside "say" at which to switch emphasis.' },
                focus: { type: 'array', items: { type: 'string' } },
              },
              required: ['phrase', 'focus'],
            },
          },
          pause_ms: { type: 'integer', minimum: 0, maximum: 3000 },
        },
        required: ['say'],
      },
    },
    followups: { type: 'array', items: { type: 'string' }, maxItems: 4 },
  },
  required: ['beats'],
};

// ---------- text cleaning ----------
export function cleanSpeech(text) {
  return String(text || '')
    .replace(/\[COMMANDS\][\s\S]*?\[\/COMMANDS\]/g, ' ')
    .replace(/\[Highlight:[^\]]*\]/gi, ' ')
    .replace(/\[animate:[^\]]*\]/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/\*\*|__|[*_`>]/g, '')
    .replace(/\[(.*?)\]\((.*?)\)/g, '$1')
    .replace(/\s*\n+\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function splitSentences(text) {
  const t = cleanSpeech(text);
  if (!t) return [];
  // split on . ! ? followed by space + capital/digit; keep common abbreviations together
  const parts = t.split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/);
  const out = [];
  for (const p of parts) {
    const s = p.trim();
    if (!s) continue;
    if (out.length && /\b(e\.g|i\.e|vs|approx|fig|dr|no)\.$/i.test(out[out.length - 1])) {
      out[out.length - 1] += ` ${s}`;
    } else out.push(s);
  }
  return out;
}

// ---------- JSON extraction (models wrap / truncate JSON) ----------
export function extractJson(text) {
  if (text && typeof text === 'object') return text;
  const raw = String(text || '');
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced ? fenced[1] : raw).trim();
  const first = body.indexOf('{');
  const last = body.lastIndexOf('}');
  if (first === -1) return null;
  const slice = body.slice(first, last > first ? last + 1 : undefined);
  try { return JSON.parse(slice); } catch { /* fall through */ }
  try { return JSON.parse(body.slice(first)); } catch { /* fall through */ }
  return salvage(body);
}

/** Truncated JSON: recover the narration lines we can still read. */
function salvage(body) {
  const beats = [];
  const re = /"say"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  let m;
  while ((m = re.exec(body))) {
    try { beats.push({ say: JSON.parse(`"${m[1]}"`) }); } catch { beats.push({ say: m[1] }); }
  }
  return beats.length ? { beats, _salvaged: true } : null;
}

const asArray = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// Canonical layer names. The atlas has eight layers; the AI may use everyday
// synonyms ("skin", "muscles", "vessels") and the app must never silently drop
// an action because the wording differed. Keep this in sync with LAYER_KEYS.
const LAYER_ALIASES = {
  body: 'body', skin: 'body',
  skeleton: 'skeleton', skeletal: 'skeleton', bone: 'skeleton', bones: 'skeleton',
  cardio: 'cardio', cardiovascular: 'cardio', vascular: 'cardio', vessel: 'cardio', vessels: 'cardio',
  heart: 'heart', cardiac: 'heart',
  nervous: 'nervous', nerves: 'nervous', neural: 'nervous', nerve: 'nervous',
  visceral: 'visceral', organs: 'visceral', viscera: 'visceral', organ: 'visceral',
  muscular: 'muscular', muscle: 'muscular', muscles: 'muscular', muscularsystem: 'muscular',
  muscularinsertions: 'muscularInsertions', muscularinsertion: 'muscularInsertions',
  insertions: 'muscularInsertions', insertion: 'muscularInsertions',
  muscleinsertions: 'muscularInsertions', muscleinsertion: 'muscularInsertions',
};

function canonicalLayer(k) {
  const raw = String(k || '').toLowerCase().trim();
  const compact = raw.replace(/[\s_-]+/g, '');
  return LAYER_ALIASES[raw] || LAYER_ALIASES[compact] || null;
}

function resolveList(list, index, warnings, where) {
  const ids = [];
  const unresolved = [];
  for (const item of asArray(list)) {
    const name = typeof item === 'string' ? item : item?.id || item?.name;
    if (!name) continue;
    const r = index.resolve(name);
    if (r.ids.length) ids.push(...r.ids);
    else { unresolved.push(name); warnings.push(`${where}: could not find "${name}" in the atlas`); }
  }
  return { ids: [...new Set(ids)].slice(0, 60), unresolved };
}

function normalizeBeat(b, index, warnings, i) {
  const say = cleanSpeech(b.say ?? b.text ?? b.narration ?? '').slice(0, MAX_SAY);
  if (!say) return null;
  const where = `beat ${i + 1}`;
  const focus = resolveList(b.focus ?? b.show ?? b.highlight ?? b.structures, index, warnings, where);

  let layers = null;
  if (b.layers && typeof b.layers === 'object') {
    layers = {};
    for (const [k, v] of Object.entries(b.layers)) {
      const key = canonicalLayer(k);
      if (!key) continue;
      if (typeof v === 'boolean') layers[key] = v ? 1 : 0;
      else if (typeof v === 'number' && Number.isFinite(v)) layers[key] = clamp(v, 0, 1);
    }
  }
  const isolate = canonicalLayer(b.isolate) || null;

  const viewRaw = String((b.camera && b.camera.view) || b.view || '').toLowerCase();
  const view = VIEWS.includes(viewRaw) ? viewRaw : null;

  let slice = null;
  if (b.slice && typeof b.slice === 'object') {
    const axis = String(b.slice.axis || '').toUpperCase();
    const height = Number(b.slice.height);
    if (['X', 'Y', 'Z'].includes(axis) && Number.isFinite(height)) slice = { axis, height: clamp(height, -1, 1) };
  }

  const cues = [];
  for (const c of asArray(b.cues)) {
    const phrase = String(c?.phrase || c?.when || '').trim();
    if (!phrase) continue;
    const at = say.toLowerCase().indexOf(phrase.toLowerCase());
    if (at === -1) { warnings.push(`${where}: cue phrase "${phrase}" is not in the narration`); continue; }
    const r = resolveList(c.focus ?? c.show, index, warnings, `${where} cue`);
    if (r.ids.length) cues.push({ at, phrase, ids: r.ids });
  }

  const pauseRaw = Number(b.pause_ms ?? b.pauseMs);
  return {
    say,
    focusIds: focus.ids,
    unresolved: focus.unresolved,
    layers,
    isolate,
    view,
    slice,
    heartbeat: b.heartbeat === true || b.pulse === true,
    cues,
    pauseMs: Number.isFinite(pauseRaw) ? clamp(pauseRaw, 0, 3000) : 350,
  };
}

/** Validate / clean an AI script. Never throws; returns { script, warnings }. */
export function normalizeScript(raw, index) {
  const warnings = [];
  const obj = extractJson(raw);
  if (!obj) return { script: { title: '', beats: [], followups: [], source: 'ai' }, warnings: ['no JSON found'] };
  if (obj._salvaged) warnings.push('script was truncated; recovered narration only');
  const list = Array.isArray(obj) ? obj : obj.beats;
  const beats = [];
  asArray(list).slice(0, MAX_BEATS).forEach((b, i) => {
    const nb = normalizeBeat(b || {}, index, warnings, i);
    if (nb) beats.push(nb);
  });
  return {
    script: {
      title: String(obj.title || '').slice(0, 120),
      beats,
      followups: asArray(obj.followups).map(String).slice(0, 4),
      source: 'ai',
    },
    warnings,
  };
}

/**
 * Any plain answer -> script. Structures named in each sentence are found
 * automatically, so the Director highlights them at the moment they are spoken.
 */
export function scriptFromText(text, index, { maxChars = 240, title = '' } = {}) {
  const sentences = splitSentences(text);
  const beats = [];
  let cur = '';
  const flush = () => {
    if (!cur) return;
    const mentions = index ? index.findMentions(cur) : [];
    const ids = [...new Set(mentions.flatMap((m) => m.ids))].slice(0, 60);
    beats.push({
      say: cur,
      focusIds: ids,
      unresolved: [],
      layers: null,
      isolate: null,
      view: null,
      slice: null,
      heartbeat: /\b(heartbeat|cardiac cycle|systole|diastole)\b/i.test(cur),
      cues: [],
      pauseMs: 300,
    });
    cur = '';
  };
  for (const s of sentences) {
    if (cur && (cur.length + s.length + 1 > maxChars)) flush();
    cur = cur ? `${cur} ${s}` : s;
    if (cur.length >= maxChars) flush();
  }
  flush();
  return { title, beats: beats.slice(0, 40), followups: [], source: 'auto' };
}

export const scriptToText = (script) => script.beats.map((b) => b.say).join('\n\n');
