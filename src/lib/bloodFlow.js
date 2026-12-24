/**
 * Blood-flow classification and lane sampling shared by the 3D renderer and
 * the offline lane generator (`tools/build-blood-flow.mjs`).
 *
 * Pure JavaScript (no React / three) so it can be unit-tested in Node.
 */

export const BLOOD_FLOW_KINDS = Object.freeze({
  OXYGENATED: 'oxygenated',
  DEOXYGENATED: 'deoxygenated',
  WHITE: 'white',
});

export const BLOOD_FLOW_COLORS = Object.freeze({
  oxygenated: Object.freeze({
    color: '#ff2a47',       // bright crimson: oxygenated arterial blood
    emissive: '#9a0017',
    emissiveIntensity: 0.72,
    roughness: 0.28,
  }),
  deoxygenated: Object.freeze({
    color: '#7d1220',       // dark maroon: deoxygenated venous blood
    emissive: '#30030b',
    emissiveIntensity: 0.34,
    roughness: 0.42,
  }),
  white: Object.freeze({
    color: '#f8fafc',       // pale leukocyte white
    emissive: '#8fa3c8',
    emissiveIntensity: 0.25,
    roughness: 0.35,
  }),
});

/** White blood cells are slightly larger than red blood cells. */
export const BLOOD_FLOW_WBC_SIZE_FACTOR = 1.35;

/** Fraction of an open lane at each end where cells fade in/out (no end leaks). */
export const BLOOD_FLOW_END_FADE = 0.04;

/** Wall opacity used while the flow layer is on, so cells stay visible inside. */
export const BLOOD_FLOW_GHOST_OPACITY = 0.34;

/** Base red-blood-cell radius in layer-local model units (before root scale). */
export const BLOOD_FLOW_CELL_RADIUS = 0.0009;

/** Maximum lateral offset as a fraction of a vessel/chamber lane radius. */
export const BLOOD_FLOW_MAX_LATERAL = 0.22;

/** Tighter lateral scatter inside heart chambers (radii are orbit radii). */
export const BLOOD_FLOW_MAX_LATERAL_CHAMBER = 0.14;

/** Maximum cell radius as a fraction of a narrow vessel's lane radius. */
export const BLOOD_FLOW_MAX_CELL_FIT = 0.46;

const TAU = Math.PI * 2;

const HEART_CHAMBER_RE = /^(right|left)\s+(atrium|ventricle)(?:\.\d+)?$/i;
const HEART_NON_FLOW_RE = /(valve|leaflet|papillary|chordae|tendon|trabec)/i;
const HEART_VEIN_RE = /(pulmonary trunk|bifurcation of pulmonary trunk|coronary sinus|cardiac vein|inferior vein|great cardiac vein|middle cardiac vein|vein)/i;
// Every intrapulmonary artery is a branch of the pulmonary arterial tree
// (deoxygenated), and every intrapulmonary vein is a pulmonary vein
// (oxygenated). Their GLB material is "Vein_Color" for both, so names must win
// over materials.
const CARDIO_PULMONARY_ARTERY_RE = /pulmonary\s+(artery|arteries|trunk)|arter(?:y|ies)\b.*\blung\b/i;
const CARDIO_PULMONARY_VEIN_RE = /pulmonary\s+vein|\bvein\b.*\blung\b|lingular\s+vein/i;
/** True for pulmonary arterial branches (main, lobar, segmental, lingular). */
export function isPulmonaryArteryName(name) {
  return CARDIO_PULMONARY_ARTERY_RE.test(String(name || ''));
}

/** True for pulmonary venous branches (pulmonary, lobar, segmental, lingular). */
export function isPulmonaryVeinName(name) {
  return CARDIO_PULMONARY_VEIN_RE.test(String(name || ''));
}

const CARDIO_VEIN_RE = /(vein|venae|vena\b|cava|sinus|jugular|saphen|venule)/i;
const CARDIO_ARTERY_RE = /(artery|arteries|arteriole|aorta|aortic|trunk|arch|carotid|subclavian|axillary|brachial|radial|ulnar|iliac|femoral|popliteal|tibial|fibular|peroneal|coeliac|celiac|mesenteric|hepatic|gastric|splenic|renal|suprarenal|gonadal|testicular|ovarian|uterine|vesical|rectal|coronary|bronchial|esophageal|thyroid|lingual|facial|occipital|maxillary|temporal|meningeal|vertebral|basilar|cerebral|cerebellar|communicating|ophthalmic|retinal|labial|palatine|nasal|phrenic|intercostal|lumbar|sacral|gluteal|pudendal|epigastric|pericardiac|mediastinal|thymic|mammary|scapular|circumflex|profunda|nutrient|plantar|palmar|digital|arcuate)/i;

/**
 * Returns oxygenated/deoxygenated kind for a heart chamber, or null.
 * Right heart = deoxygenated (systemic venous return / pulmonary outflow);
 * left heart = oxygenated (pulmonary venous return / systemic outflow).
 */
export function getHeartChamberKind(name) {
  const m = HEART_CHAMBER_RE.exec(String(name || '').trim());
  if (!m) return null;
  return m[1].toLowerCase() === 'right'
    ? BLOOD_FLOW_KINDS.DEOXYGENATED
    : BLOOD_FLOW_KINDS.OXYGENATED;
}

export function isHeartChamberName(name) {
  return getHeartChamberKind(name) !== null;
}

const cache = new Map();

function classifyUncached(layer, name, materialName) {
  const rawName = String(name || '').trim();
  const lower = rawName.toLowerCase();

  if (layer === 'heart') {
    const chamberKind = getHeartChamberKind(rawName);
    if (chamberKind) return { kind: chamberKind, chamber: true };
    if (!rawName || HEART_NON_FLOW_RE.test(rawName)) return null;
    if (HEART_VEIN_RE.test(lower)) return { kind: BLOOD_FLOW_KINDS.DEOXYGENATED, chamber: false };
    if (/(artery|arteries|coronary)/i.test(lower)) return { kind: BLOOD_FLOW_KINDS.OXYGENATED, chamber: false };
    return null;
  }

  if (layer === 'cardio') {
    const mat = String(materialName || '').toLowerCase();
    // Pulmonary arteries carry deoxygenated blood away from the right heart;
    // pulmonary veins return oxygenated blood to the left heart.
    if (isPulmonaryArteryName(lower)) return { kind: BLOOD_FLOW_KINDS.DEOXYGENATED, chamber: false };
    if (isPulmonaryVeinName(lower)) return { kind: BLOOD_FLOW_KINDS.OXYGENATED, chamber: false };
    if (CARDIO_VEIN_RE.test(lower) || mat.includes('vein')) return { kind: BLOOD_FLOW_KINDS.DEOXYGENATED, chamber: false };
    if (CARDIO_ARTERY_RE.test(lower) || mat.includes('arter')) return { kind: BLOOD_FLOW_KINDS.OXYGENATED, chamber: false };
    return null;
  }

  // Every other layer (skin/body, skeleton, nervous, visceral, muscular, ...)
  // is explicitly not a blood-flow host.
  return null;
}

/**
 * Classify a mesh as a blood-flow host.
 * @returns {{ kind: 'oxygenated'|'deoxygenated', chamber: boolean } | null}
 */
export function classifyBloodFlow(layer, name, materialName = '') {
  const key = `${layer}\u0000${name || ''}\u0000${materialName || ''}`;
  if (cache.has(key)) return cache.get(key);
  const result = classifyUncached(layer, name, materialName);
  cache.set(key, result);
  return result;
}

export function getBloodFlowKind(layer, name, materialName = '') {
  return classifyBloodFlow(layer, name, materialName)?.kind || null;
}

export function isBloodFlowHost(layer, name, materialName = '') {
  return classifyBloodFlow(layer, name, materialName) !== null;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const isFiniteArray = (v) => Array.isArray(v) || ArrayBuffer.isView(v);

/**
 * Turn lane geometry from `public/blood_flow.json` into prepared lanes plus
 * deterministic actor lists for oxygenated and deoxygenated instanced cells.
 *
 * Document shape:
 *   { version, cellRadius, layers: { heart: { lanes: [...] }, cardio: { lanes: [...] } } }
 * Each lane:
 *   { kind, closed, points: [x,y,z, ...], radii: [r, ...], cells, chamber? }
 * Chamber lanes are open streams through the cavity; `closed` loops remain
 * supported for any closed lane data.
 *
 * A single `{ lanes: [...] }` layer without `.layers` is also accepted (its
 * actors are tagged with `layer: 'cardio'` only when passed `defaultLayer`).
 */
export function prepareBloodFlowLayer(flowData, cellRadius = BLOOD_FLOW_CELL_RADIUS, defaultLayer = 'heart') {
  const lanes = [];
  const oxygenated = [];
  const deoxygenated = [];
  const white = [];

  let layerEntries;
  if (flowData && flowData.layers && typeof flowData.layers === 'object') {
    layerEntries = Object.entries(flowData.layers).map(([layer, data]) => [layer, Array.isArray(data?.lanes) ? data.lanes : []]);
  } else {
    layerEntries = [[defaultLayer, Array.isArray(flowData?.lanes) ? flowData.lanes : []]];
  }

  const totalRawLanes = layerEntries.reduce((sum, [, list]) => sum + list.length, 0);
  const rand = mulberry32(0x51a7c0de ^ totalRawLanes);

  for (const [layer, rawLanes] of layerEntries) {
    for (const raw of rawLanes) {
      if (!raw || !isFiniteArray(raw.points) || raw.points.length < 6) continue;
      const count = Math.floor(raw.points.length / 3);
      if (count < 2) continue;
      const points = new Float32Array(count * 3);
      for (let i = 0; i < count * 3; i++) {
        const n = Number(raw.points[i]);
        points[i] = Number.isFinite(n) ? n : 0;
      }
      const radii = new Float32Array(count);
      const rawRadii = isFiniteArray(raw.radii) ? raw.radii : [];
      for (let i = 0; i < count; i++) {
        const r = Number(rawRadii[i]);
        radii[i] = Number.isFinite(r) && r > 0 ? r : 0.001;
      }

      const closed = !!raw.closed;
      const segCount = closed ? count : count - 1;
      const cum = new Float32Array(segCount + 1);
      let total = 0;
      let yRun = 0;
      for (let s = 0; s < segCount; s++) {
        const i0 = s * 3;
        const i1 = ((s + 1) % count) * 3;
        const dy = points[i1 + 1] - points[i0 + 1];
        cum[s] = total;
        yRun += Math.abs(dy);
        total += Math.hypot(
          points[i1] - points[i0],
          dy,
          points[i1 + 2] - points[i0 + 2],
        );
      }
      cum[segCount] = total;
      if (!(total > 1e-8)) continue;
      for (let s = 0; s <= segCount; s++) cum[s] /= total;

      // Constant reference per lane so the perpendicular frame never flips
      // mid-lane as a curved vessel's tangent changes direction. Precompute the
      // unit tangent (T) and perpendicular axes (N = T x ref, B = T x N) once
      // per segment; sampling tens of thousands of cells then only interpolates.
      const verticalShare = yRun / total;
      const ref = verticalShare > 0.78 ? [1, 0, 0] : [0, 1, 0];
      const frames = new Float32Array(segCount * 9);
      for (let s = 0; s < segCount; s++) {
        const i0 = s * 3;
        const i1 = ((s + 1) % count) * 3;
        const dx = points[i1] - points[i0];
        const dy = points[i1 + 1] - points[i0 + 1];
        const dz = points[i1 + 2] - points[i0 + 2];
        const segLen = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        const tx = dx / segLen;
        const ty = dy / segLen;
        const tz = dz / segLen;
        let rx = ref[0];
        let ry = ref[1];
        let rz = ref[2];
        let nx = ty * rz - tz * ry;
        let ny = tz * rx - tx * rz;
        let nz = tx * ry - ty * rx;
        let nLen = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (nLen < 1e-5) {
          rx = ref[1] !== 0 ? 1 : 0;
          ry = 0;
          rz = ref[1] !== 0 ? 0 : 1;
          nx = ty * rz - tz * ry;
          ny = tz * rx - tx * rz;
          nz = tx * ry - ty * rx;
          nLen = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        }
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;
        const fb = s * 9;
        frames[fb] = tx;
        frames[fb + 1] = ty;
        frames[fb + 2] = tz;
        frames[fb + 3] = nx;
        frames[fb + 4] = ny;
        frames[fb + 5] = nz;
        frames[fb + 6] = ty * nz - tz * ny;
        frames[fb + 7] = tz * nx - tx * nz;
        frames[fb + 8] = tx * ny - ty * nx;
      }

      const kind = raw.kind === BLOOD_FLOW_KINDS.DEOXYGENATED
        ? BLOOD_FLOW_KINDS.DEOXYGENATED
        : BLOOD_FLOW_KINDS.OXYGENATED;
      const cellCount = Math.max(1, Math.min(64, Math.floor(Number(raw.cells)) || 1));
      const rawConvertStart = Number(raw.convertStart);
      const rawConvertEnd = Number(raw.convertEnd);
      const hasConversion = Number.isFinite(rawConvertStart)
        && Number.isFinite(rawConvertEnd)
        && rawConvertEnd > rawConvertStart;
      const convertStart = hasConversion ? Math.max(0, Math.min(1, rawConvertStart)) : 0;
      const convertEnd = hasConversion ? Math.max(0, Math.min(1, rawConvertEnd)) : 0;
      const laneIndex = lanes.length;
      lanes.push({
        layer,
        points,
        radii,
        count,
        closed,
        segCount,
        cum,
        ref,
        frames,
        totalLength: total,
        kind,
        cells: cellCount,
        chamber: !!raw.chamber,
        convertStart,
        convertEnd,
      });

      const target = kind === BLOOD_FLOW_KINDS.OXYGENATED ? oxygenated : deoxygenated;
      for (let i = 0; i < cellCount; i++) {
        const r1 = rand();
        const r2 = rand();
        const r3 = rand();
        const r4 = rand();
        const r5 = rand();
        const r6 = rand();
        const r7 = rand();
        // flowTime advances in heartbeats (BPM / 60 * delta). Closed loops are
        // traversed per beat; open vessels and chamber streams carry cells from
        // inlet to outlet at a steady fraction of their length per beat.
        const speed = closed
          ? 0.22 + r1 * 0.18
          : ((raw.chamber ? 0.45 : 0.50) + r1 * (raw.chamber ? 0.30 : 0.40)) / total;
        const minLateral = raw.chamber ? 0.03 : 0.04;
        const maxLateral = raw.chamber ? BLOOD_FLOW_MAX_LATERAL_CHAMBER : BLOOD_FLOW_MAX_LATERAL;
        const angle = r4 * TAU;
        target.push({
          layer,
          lane: laneIndex,
          start: (i + 0.15 + r2 * 0.7) / cellCount,
          speed,
          lateral: minLateral + (maxLateral - minLateral) * r3,
          angle,
          cosAngle: Math.cos(angle),
          sinAngle: Math.sin(angle),
          tilt: r5 * TAU,
          // Chamber streams stay streamlined (low tumble) so they read as
          // directional flow instead of spinning in place.
          tumble: (r6 * 2 - 1) * (closed ? 1.0 : raw.chamber ? 0.55 : 2.4),
          size: cellRadius * (0.82 + r7 * 0.34),
          // Pulmonary loop lanes convert deoxygenated cells to oxygenated
          // cells between convertStart and convertEnd (inside the lungs).
          convert: hasConversion,
        });
      }

      // Sparse white blood cells (leukocytes) share the same lanes. Expected
      // density is ~1 WBC per 45 RBCs, deterministic across reloads.
      if (rand() < Math.min(1, cellCount / 45)) {
        const r1 = rand();
        const r2 = rand();
        const r3 = rand();
        const r4 = rand();
        const r5 = rand();
        const r6 = rand();
        const r7 = rand();
        const wbcSpeed = closed
          ? 0.20 + r1 * 0.16
          : ((raw.chamber ? 0.40 : 0.42) + r1 * (raw.chamber ? 0.28 : 0.36)) / total;
        const wbcMinLateral = raw.chamber ? 0.03 : 0.04;
        const wbcMaxLateral = raw.chamber ? BLOOD_FLOW_MAX_LATERAL_CHAMBER : BLOOD_FLOW_MAX_LATERAL;
        const wbcAngle = r4 * TAU;
        white.push({
          layer,
          lane: laneIndex,
          start: (r2 * 0.92 + 0.04),
          speed: wbcSpeed,
          lateral: wbcMinLateral + (wbcMaxLateral - wbcMinLateral) * r3,
          angle: wbcAngle,
          cosAngle: Math.cos(wbcAngle),
          sinAngle: Math.sin(wbcAngle),
          tilt: r5 * TAU,
          tumble: (r6 * 2 - 1) * (closed ? 0.8 : raw.chamber ? 0.45 : 1.8),
          size: cellRadius * BLOOD_FLOW_WBC_SIZE_FACTOR * (0.9 + r7 * 0.24),
        });
      }
    }
  }

  return { lanes, oxygenated, deoxygenated, white, cellRadius };
}

/**
 * Sample an actor's position, orientation frame and scale at `flowTime`
 * (heartbeats; frozen when the heartbeat is paused).
 *
 * Writes into `out` to avoid per-cell allocations in the frame loop. Along with
 * position/tangent it exposes the lane's perpendicular `n`/`b` axes so callers
 * can derive the disc normal without recomputing a tangent frame.
 */
export function sampleBloodFlowActor(actor, lanes, flowTime, out) {
  const lane = lanes[actor.lane];
  if (!lane) return out;
  let u = (actor.start + flowTime * actor.speed) % 1;
  if (u < 0) u += 1;

  // Open lanes wrap around from outlet back to inlet. Fade cells out before
  // either cut rim so they never appear to spill through a vessel opening or
  // a gap between meshes.
  let fade = 1;
  if (!lane.closed) {
    const edge = Math.min(1, Math.min(u, 1 - u) / BLOOD_FLOW_END_FADE);
    fade = edge <= 0 ? 0 : edge >= 1 ? 1 : edge * edge * (3 - 2 * edge);
  }

  const { cum, segCount, count, points, radii, frames } = lane;
  let lo = 0;
  let hi = segCount;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= u) lo = mid;
    else hi = mid;
  }
  const seg = Math.min(lo, segCount - 1);
  const span = cum[seg + 1] - cum[seg];
  const t = span > 1e-9 ? Math.min(1, Math.max(0, (u - cum[seg]) / span)) : 0;

  const i0 = seg;
  const i1 = (seg + 1) % count;
  const a = i0 * 3;
  const b = i1 * 3;
  const x0 = points[a];
  const y0 = points[a + 1];
  const z0 = points[a + 2];
  const dx = points[b] - x0;
  const dy = points[b + 1] - y0;
  const dz = points[b + 2] - z0;

  // Per-segment frame precomputed in prepareBloodFlowLayer.
  const fb = seg * 9;
  const tx = frames[fb];
  const ty = frames[fb + 1];
  const tz = frames[fb + 2];
  const nx = frames[fb + 3];
  const ny = frames[fb + 4];
  const nz = frames[fb + 5];
  const bx = frames[fb + 6];
  const by = frames[fb + 7];
  const bz = frames[fb + 8];

  const radius = radii[i0] + (radii[i1] - radii[i0]) * t;
  const lateral = radius * actor.lateral;
  const cosA = actor.cosAngle;
  const sinA = actor.sinAngle;

  out.x = x0 + dx * t + (nx * cosA + bx * sinA) * lateral;
  out.y = y0 + dy * t + (ny * cosA + by * sinA) * lateral;
  out.z = z0 + dz * t + (nz * cosA + bz * sinA) * lateral;
  out.tx = tx;
  out.ty = ty;
  out.tz = tz;
  out.nx = nx;
  out.ny = ny;
  out.nz = nz;
  out.bx = bx;
  out.by = by;
  out.bz = bz;
  out.scale = Math.min(actor.size, radius * BLOOD_FLOW_MAX_CELL_FIT);
  out.fade = fade;
  out.tilt = actor.tilt + flowTime * actor.tumble;
  out.u = u;
  // Oxygenation fraction along the lane: pulmonary loops hand deoxygenated
  // cells to the lung capillary bed and return them fully oxygenated.
  let oxygenation = lane.kind === BLOOD_FLOW_KINDS.OXYGENATED ? 1 : 0;
  if (lane.convertEnd > lane.convertStart) {
    const k = Math.min(1, Math.max(0, (u - lane.convertStart) / (lane.convertEnd - lane.convertStart)));
    oxygenation = k * k * (3 - 2 * k);
  }
  out.oxygenation = oxygenation;
  return out;
}
