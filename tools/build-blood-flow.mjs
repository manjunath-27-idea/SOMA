/**
 * Build public/blood_flow.json from the real Heart.glb and
 * Cardiovascular_system.glb geometry.
 *
 * Lanes are centerline/bore paths that lie strictly inside the vessel or heart
 * chamber meshes:
 *   - vessel tubes: ring-layer centroids recovered from the tube's quad-strip
 *     topology (BFS distance from a boundary loop), validated with ray parity;
 *     closed/non-tube components fall back to the PCA + k-means centerline;
 *   - heart chambers: open axial streams through the chamber cavity, validated
 *     against the chamber mesh (inlet -> outlet, with a gentle helical swirl).
 *
 * Run with: npm run blood:flow
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BLOOD_FLOW_CELL_RADIUS,
  BLOOD_FLOW_KINDS,
  BLOOD_FLOW_MAX_LATERAL_CHAMBER,
  BLOOD_FLOW_WBC_SIZE_FACTOR,
  getHeartChamberKind,
  classifyBloodFlow,
  isPulmonaryArteryName,
  isPulmonaryVeinName,
} from '../src/lib/bloodFlow.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = path.join(ROOT, 'public/blood_flow.json');

const SOURCES = [
  { layer: 'heart', file: 'public/Heart.glb' },
  { layer: 'cardio', file: 'public/Cardiovascular_system.glb' },
];

const RAYS = [
  [1, 0.000123, 0.0000456],
  [0.000091, 1, 0.000073],
  [0.000057, 0.000031, 1],
];

const TUBE_MIN_ASPECT = 1.15;
const TUBE_MIN_RADIUS_RATIO = 0.3;
const MAX_SAMPLES = 360;

// ------------------------------------------------------------------ GLB I/O

function parseGlb(file) {
  const buf = fs.readFileSync(file);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  const bin = buf.slice(20 + jsonLen + 8);
  return { json, bin };
}

function readAccessor(g, idx) {
  const { json, bin } = g;
  const a = json.accessors[idx];
  const bv = json.bufferViews[a.bufferView];
  const nc = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const ct = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const bytes = ct.BYTES_PER_ELEMENT;
  const stride = bv.byteStride || nc * bytes;
  const out = new ct(a.count * nc);
  for (let i = 0; i < a.count; i++) {
    for (let k = 0; k < nc; k++) {
      const o = off + i * stride + k * bytes;
      out[i * nc + k] = ct === Float32Array
        ? bin.readFloatLE(o)
        : ct === Uint8Array
          ? bin.readUInt8(o)
          : ct === Uint16Array
            ? bin.readUInt16LE(o)
            : bin.readUInt32LE(o);
    }
  }
  return out;
}

// ------------------------------------------------------------------ matrices

function trsMatrix(n) {
  const t = n.translation || [0, 0, 0];
  const s = n.scale || [1, 1, 1];
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1];
  const x2 = x + x;
  const y2 = y + y;
  const z2 = z + z;
  const xx = x * x2;
  const xy = x * y2;
  const xz = x * z2;
  const yy = y * y2;
  const yz = y * z2;
  const zz = z * z2;
  const wx = w * x2;
  const wy = w * y2;
  const wz = w * z2;
  return [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}

function multiplyMatrices(a, b) {
  const out = new Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let v = 0;
      for (let k = 0; k < 4; k++) v += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = v;
    }
  }
  return out;
}

const transformPoint = (m, x, y, z) => [
  m[0] * x + m[4] * y + m[8] * z + m[12],
  m[1] * x + m[5] * y + m[9] * z + m[13],
  m[2] * x + m[6] * y + m[10] * z + m[14],
];

// ------------------------------------------------------------ small geometry

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const getCenters = (v, c, axis) => (v[0] - c[0]) * axis[0] + (v[1] - c[1]) * axis[1] + (v[2] - c[2]) * axis[2];
const round5 = (n) => Math.round(n * 1e5) / 1e5;

function jacobiEigen(cov) {
  const a = [
    [cov[0][0], cov[0][1], cov[0][2]],
    [cov[1][0], cov[1][1], cov[1][2]],
    [cov[2][0], cov[2][1], cov[2][2]],
  ];
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let iter = 0; iter < 16; iter++) {
    let p = 0;
    let q = 1;
    let max = Math.abs(a[0][1]);
    if (Math.abs(a[0][2]) > max) { p = 0; q = 2; max = Math.abs(a[0][2]); }
    if (Math.abs(a[1][2]) > max) { p = 1; q = 2; max = Math.abs(a[1][2]); }
    if (max < 1e-14) break;
    const phi = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]);
    const c = Math.cos(phi);
    const s = Math.sin(phi);
    const app = a[p][p];
    const aqq = a[q][q];
    const apq = a[p][q];
    a[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
    a[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
    a[p][q] = a[q][p] = 0;
    for (let r = 0; r < 3; r++) {
      if (r !== p && r !== q) {
        const arp = a[r][p];
        const arq = a[r][q];
        a[r][p] = a[p][r] = c * arp - s * arq;
        a[r][q] = a[q][r] = s * arp + c * arq;
      }
      const vrp = v[r][p];
      const vrq = v[r][q];
      v[r][p] = c * vrp - s * vrq;
      v[r][q] = s * vrp + c * vrq;
    }
  }
  return [0, 1, 2]
    .map((i) => ({ val: a[i][i], vec: [v[0][i], v[1][i], v[2][i]] }))
    .sort((x, y) => y.val - x.val);
}

function principalFrame(verts) {
  const n = verts.length;
  const c = [0, 0, 0];
  for (const p of verts) {
    c[0] += p[0];
    c[1] += p[1];
    c[2] += p[2];
  }
  c[0] /= n; c[1] /= n; c[2] /= n;
  const cov = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of verts) {
    const d = sub(p, c);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cov[i][j] += d[i] * d[j];
  }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cov[i][j] /= n;
  return { c, eig: jacobiEigen(cov) };
}

function quantile(values, q) {
  if (!values.length) return 0;
  const sorted = Array.from(values).sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))))];
}

// --------------------------------------------------------- mesh connectivity

/**
 * Weld equal raw positions and union triangles into connected components.
 * Triangles are converted to local indices per component once per mesh.
 */
function analyzePrimitive(rawPositions, rawIndices) {
  const n = rawPositions.length / 3;
  const weldMap = new Map();
  const weld = new Int32Array(n);
  const weldRaw = [];
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(rawPositions[i * 3] * 1e5)},${Math.round(rawPositions[i * 3 + 1] * 1e5)},${Math.round(rawPositions[i * 3 + 2] * 1e5)}`;
    let id = weldMap.get(k);
    if (id === undefined) {
      id = weldRaw.length;
      weldMap.set(k, id);
      weldRaw.push(i);
    }
    weld[i] = id;
  }
  const parent = new Int32Array(weldRaw.length);
  for (let i = 0; i < parent.length; i++) parent[i] = i;
  const find = (x) => {
    while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
    return x;
  };
  for (let t = 0; t < rawIndices.length; t += 3) {
    let a = find(weld[rawIndices[t]]);
    let b = find(weld[rawIndices[t + 1]]);
    if (a !== b) parent[a] = b;
    a = find(weld[rawIndices[t]]);
    b = find(weld[rawIndices[t + 2]]);
    if (a !== b) parent[a] = b;
  }
  const rootToComp = new Map();
  const compOfWeld = new Int32Array(weldRaw.length);
  const localOfWeld = new Int32Array(weldRaw.length);
  const comps = [];
  for (let wid = 0; wid < weldRaw.length; wid++) {
    const r = find(wid);
    let cid = rootToComp.get(r);
    if (cid === undefined) {
      cid = comps.length;
      rootToComp.set(r, cid);
      comps.push({ rawIndices: [], tris: [] });
    }
    compOfWeld[wid] = cid;
    localOfWeld[wid] = comps[cid].rawIndices.length;
    comps[cid].rawIndices.push(weldRaw[wid]);
  }
  for (let t = 0; t < rawIndices.length; t += 3) {
    const a = weld[rawIndices[t]];
    const cid = compOfWeld[a];
    const comp = comps[cid];
    comp.tris.push(localOfWeld[a], localOfWeld[weld[rawIndices[t + 1]]], localOfWeld[weld[rawIndices[t + 2]]]);
  }
  return comps;
}

// ------------------------------------------------------------- ray interior

function rayHitsTriangle(verts, tris, pt, dir) {
  const ox = pt[0]; const oy = pt[1]; const oz = pt[2];
  const dx = dir[0]; const dy = dir[1]; const dz = dir[2];
  let hits = 0;
  for (let t = 0; t < tris.length; t += 3) {
    const a = verts[tris[t]];
    const b = verts[tris[t + 1]];
    const c = verts[tris[t + 2]];
    const e1x = b[0] - a[0]; const e1y = b[1] - a[1]; const e1z = b[2] - a[2];
    const e2x = c[0] - a[0]; const e2y = c[1] - a[1]; const e2z = c[2] - a[2];
    const hx = dy * e2z - dz * e2y;
    const hy = dz * e2x - dx * e2z;
    const hz = dx * e2y - dy * e2x;
    const det = e1x * hx + e1y * hy + e1z * hz;
    if (Math.abs(det) < 1e-14) continue;
    const inv = 1 / det;
    const sx = ox - a[0]; const sy = oy - a[1]; const sz = oz - a[2];
    const u = (sx * hx + sy * hy + sz * hz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y;
    const qy = sz * e1x - sx * e1z;
    const qz = sx * e1y - sy * e1x;
    const v = (dx * qx + dy * qy + dz * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (tt > 1e-9) hits++;
  }
  return hits % 2 === 1;
}

function insideMesh(verts, tris, pt) {
  let votes = 0;
  for (const dir of RAYS) if (rayHitsTriangle(verts, tris, pt, dir)) votes++;
  return votes >= 2;
}

function insideAlong(verts, tris, pt, dir) {
  // Perturb the ray slightly away from the displacement axis to avoid vertices.
  const px = [0, 0, 1];
  if (Math.abs(dir[2]) > 0.9) { px[0] = 1; px[2] = 0; }
  const tx = dir[1] * px[2] - dir[2] * px[1];
  const ty = dir[2] * px[0] - dir[0] * px[2];
  const tz = dir[0] * px[1] - dir[1] * px[0];
  const tl = Math.hypot(tx, ty, tz) || 1;
  const wobble = 0.0007;
  const ray = [
    dir[0] + (tx / tl) * wobble,
    dir[1] + (ty / tl) * wobble,
    dir[2] + (tz / tl) * wobble,
  ];
  return rayHitsTriangle(verts, tris, pt, ray);
}

// ------------------------------------------------------------ tube extraction

/**
 * Recover a vessel's ring layers straight from its quad-strip topology: a
 * typical vessel component is a tube grid with two ring-shaped boundary loops.
 * BFS distance from one loop yields cross-section rings in order, so their
 * centroids trace the true centerline (even for strongly curved/branched
 * vessels where a PCA axis or k-means splits rings apart). This returns []
 * when the component is not a clean two-ended tube.
 */
function buildLayeredTubeLanes(compVerts, compTris) {
  const n = compVerts.length;
  if (n < 12 || compTris.length < 12) return [];

  const adj = Array.from({ length: n }, () => []);
  const edgeCounts = new Map();
  const edgeKey = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
  for (let t = 0; t < compTris.length; t += 3) {
    const a = compTris[t];
    const b = compTris[t + 1];
    const c = compTris[t + 2];
    adj[a].push(b, c);
    adj[b].push(a, c);
    adj[c].push(a, b);
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const k = edgeKey(u, v);
      edgeCounts.set(k, (edgeCounts.get(k) || 0) + 1);
    }
  }

  const boundaryAdj = new Map();
  let boundaryEdges = 0;
  for (const [k, count] of edgeCounts) {
    if (count !== 1) continue;
    boundaryEdges++;
    const [a, b] = k.split(',').map(Number);
    if (!boundaryAdj.has(a)) boundaryAdj.set(a, []);
    if (!boundaryAdj.has(b)) boundaryAdj.set(b, []);
    boundaryAdj.get(a).push(b);
    boundaryAdj.get(b).push(a);
  }
  if (boundaryEdges === 0 || boundaryEdges % 2 !== 0) return [];

  const seen = new Set();
  const loops = [];
  for (const start of boundaryAdj.keys()) {
    if (seen.has(start)) continue;
    const stack = [start];
    seen.add(start);
    const loop = [];
    while (stack.length) {
      const v = stack.pop();
      loop.push(v);
      for (const w of boundaryAdj.get(v)) {
        if (!seen.has(w)) {
          seen.add(w);
          stack.push(w);
        }
      }
    }
    loops.push(loop);
  }
  if (loops.length !== 2) return [];

  const dist = new Int32Array(n).fill(-1);
  const queue = [];
  for (const v of loops[0]) {
    if (dist[v] < 0) {
      dist[v] = 0;
      queue.push(v);
    }
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const v = queue[qi];
    for (const w of adj[v]) {
      if (dist[w] < 0) {
        dist[w] = dist[v] + 1;
        queue.push(w);
      }
    }
  }
  if (queue.length !== n) return [];
  let maxD = 0;
  for (let i = 0; i < n; i++) {
    if (dist[i] < 0) return [];
    if (dist[i] > maxD) maxD = dist[i];
  }
  const layers = Array.from({ length: maxD + 1 }, () => []);
  for (let i = 0; i < n; i++) layers[dist[i]].push(i);
  const layerCounts = layers.map((l) => l.length);
  if (Math.min(...layerCounts) < 3 || Math.max(...layerCounts) > 128) return [];

  // Trim open-end rings so cells never sit on the cut rim.
  const usable = layers.length > 4 ? layers.slice(1, layers.length - 1) : layers;
  if (usable.length < 2) return [];

  const centers = usable.map((verts) => {
    const c = [0, 0, 0];
    for (const vi of verts) {
      c[0] += compVerts[vi][0];
      c[1] += compVerts[vi][1];
      c[2] += compVerts[vi][2];
    }
    return [c[0] / verts.length, c[1] / verts.length, c[2] / verts.length];
  });
  const cum = [0];
  for (let i = 1; i < centers.length; i++) {
    const a = centers[i - 1];
    const b = centers[i];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const totalLen = cum[cum.length - 1];
  if (!(totalLen > 0.0008)) return [];

  const k = Math.max(6, Math.min(24, Math.round(6 + totalLen * 70)));
  const pick = Math.min(k, centers.length);
  const sampleIdx = [];
  for (let i = 0; i < pick; i++) {
    sampleIdx.push(Math.round((i * (centers.length - 1)) / (pick - 1)));
  }
  const uniq = [];
  for (const idx of sampleIdx) {
    if (!uniq.length || uniq[uniq.length - 1] !== idx) uniq.push(idx);
  }

  const points = [];
  const radii = [];
  for (const li of uniq) {
    const p = centers[li];
    const prev = centers[Math.max(0, li - 1)];
    const next = centers[Math.min(centers.length - 1, li + 1)];
    let tx = next[0] - prev[0];
    let ty = next[1] - prev[1];
    let tz = next[2] - prev[2];
    const tl = Math.hypot(tx, ty, tz);
    if (!(tl > 1e-9)) continue;
    tx /= tl; ty /= tl; tz /= tl;
    let sumSq = 0;
    const radialDists = [];
    for (const vi of usable[li]) {
      const v = compVerts[vi];
      const dx = v[0] - p[0];
      const dy = v[1] - p[1];
      const dz = v[2] - p[2];
      const along = dx * tx + dy * ty + dz * tz;
      const rx = dx - tx * along;
      const ry = dy - ty * along;
      const rz = dz - tz * along;
      const r2 = rx * rx + ry * ry + rz * rz;
      sumSq += r2;
      radialDists.push(Math.sqrt(r2));
    }
    const rms = Math.sqrt(sumSq / usable[li].length);
    // RMS is an overestimate on oval/flattened vessels (a flattened vein can
    // be much narrower along one axis). Cells scatter up to 0.22r laterally
    // and are up to 0.46r in radius, so size the lane from the narrow axis
    // with margin to keep the whole cell volume inside the wall.
    radialDists.sort((a, b) => a - b);
    const narrowWall = radialDists[Math.min(radialDists.length - 1, Math.floor(radialDists.length * 0.15))];
    const r = Math.min(rms * 0.86, narrowWall * 0.8);
    if (!(r > 0.00003)) continue;
    if (!insideMesh(compVerts, compTris, p)) continue;
    points.push(p);
    radii.push(r);
  }
  if (points.length < 2) return [];

  // Keep contiguous interior runs; split if a segment midpoint exits a bend.
  const runs = [];
  let cur = [[points[0], radii[0]]];
  let runLen = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (segLen < 1e-6 || !insideMesh(compVerts, compTris, mid)) {
      runs.push({ pts: cur, len: runLen });
      cur = [[points[i], radii[i]]];
      runLen = 0;
    } else {
      cur.push([points[i], radii[i]]);
      runLen += segLen;
    }
  }
  runs.push({ pts: cur, len: runLen });

  const lanes = [];
  for (const run of runs) {
    if (run.pts.length < 2 || run.len < 0.0006) continue;
    const outPoints = [];
    const outRadii = [];
    for (const [p, r] of run.pts) {
      outPoints.push(round5(p[0]), round5(p[1]), round5(p[2]));
      outRadii.push(round5(Math.max(r, 0.00005)));
    }
    const cells = Math.max(9, Math.min(44, Math.round(9 + run.len * 155)));
    lanes.push({ points: outPoints, radii: outRadii, cells, closed: false, length: run.len });
  }
  return lanes;
}

function extractTube(sample) {
  const n = sample.length;
  if (n < 6) return null;
  const { c, eig } = principalFrame(sample);
  const axis = eig[0].vec;
  let sMin = Infinity;
  let sMax = -Infinity;
  for (const p of sample) {
    const s = getCenters(p, c, axis);
    if (s < sMin) sMin = s;
    if (s > sMax) sMax = s;
  }
  const length = sMax - sMin;
  if (length < 1e-5) return null;
  const roughR = Math.sqrt(2 * (eig[1].val + eig[2].val));
  const aspect = length / Math.max(roughR * 2, 1e-9);
  const k = Math.max(3, Math.min(10, Math.round(3 + length * 90)));
  let centers = [];
  for (let i = 0; i < k; i++) {
    const s = sMin + ((i + 0.5) / k) * length;
    centers.push([c[0] + axis[0] * s, c[1] + axis[1] * s, c[2] + axis[2] * s]);
  }
  const assign = new Int32Array(n);
  for (let iter = 0; iter < 6; iter++) {
    for (let i = 0; i < n; i++) {
      let best = 0;
      let bd = Infinity;
      const p = sample[i];
      for (let j = 0; j < centers.length; j++) {
        const q = centers[j];
        const d2 = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
        if (d2 < bd) { bd = d2; best = j; }
      }
      assign[i] = best;
    }
    const sums = centers.map(() => [0, 0, 0]);
    const counts = centers.map(() => 0);
    for (let i = 0; i < n; i++) {
      const j = assign[i];
      const p = sample[i];
      sums[j][0] += p[0]; sums[j][1] += p[1]; sums[j][2] += p[2];
      counts[j]++;
    }
    for (let j = 0; j < centers.length; j++) {
      if (counts[j]) centers[j] = [sums[j][0] / counts[j], sums[j][1] / counts[j], sums[j][2] / counts[j]];
    }
  }
  centers = centers
    .map((p) => ({ p, s: getCenters(p, c, axis) }))
    .sort((a, b) => a.s - b.s)
    .map((o) => o.p);

  // Radial RMS around each local tangent (not 3D distance to center, which
  // would include the slice's longitudinal thickness).
  const radii = centers.map(() => 0);
  const counts = centers.map(() => 0);
  for (let i = 0; i < n; i++) {
    let best = 0;
    let bd = Infinity;
    const p = sample[i];
    for (let j = 0; j < centers.length; j++) {
      const q = centers[j];
      const d2 = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
      if (d2 < bd) { bd = d2; best = j; }
    }
    const j = best;
    const a = centers[Math.max(0, j - 1)];
    const b = centers[Math.min(centers.length - 1, j + 1)];
    let tx = b[0] - a[0]; let ty = b[1] - a[1]; let tz = b[2] - a[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;
    const dx = p[0] - centers[j][0];
    const dy = p[1] - centers[j][1];
    const dz = p[2] - centers[j][2];
    const along = dx * tx + dy * ty + dz * tz;
    const rx = dx - tx * along; const ry = dy - ty * along; const rz = dz - tz * along;
    radii[j] += rx * rx + ry * ry + rz * rz;
    counts[j]++;
  }
  for (let j = 0; j < radii.length; j++) radii[j] = counts[j] ? Math.sqrt(radii[j] / counts[j]) : 0;
  const positive = radii.filter((r) => r > 0);
  if (!positive.length) return null;
  const maxR = Math.max(...positive);
  const minR = Math.min(...positive);
  return { centers, radii, length, aspect, maxR, minR };
}

function tangentAt(centers, i) {
  const a = centers[Math.max(0, i - 1)];
  const b = centers[Math.min(centers.length - 1, i + 1)];
  let tx = b[0] - a[0]; let ty = b[1] - a[1]; let tz = b[2] - a[2];
  const tl = Math.hypot(tx, ty, tz) || 1;
  return [tx / tl, ty / tl, tz / tl];
}

function frameFor(tangent, ref) {
  const [tx, ty, tz] = tangent;
  const [rx, ry, rz] = ref;
  let nx = ty * rz - tz * ry;
  let ny = tz * rx - tx * rz;
  let nz = tx * ry - ty * rx;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  const bx = ty * nz - tz * ny;
  const by = tz * nx - tx * nz;
  const bz = tx * ny - ty * nx;
  return { n: [nx, ny, nz], b: [bx, by, bz] };
}

function reverseLane(lane) {
  const pts = lane.points;
  for (let i = 0, j = pts.length - 3; i < j; i += 3, j -= 3) {
    for (let k = 0; k < 3; k++) {
      const tmp = pts[i + k];
      pts[i + k] = pts[j + k];
      pts[j + k] = tmp;
    }
  }
  if (Array.isArray(lane.radii)) lane.radii.reverse();
}

function chooseRef(centers) {
  let yRun = 0;
  let total = 0;
  for (let i = 0; i + 1 < centers.length; i++) {
    const a = centers[i];
    const b = centers[i + 1];
    yRun += Math.abs(b[1] - a[1]);
    total += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
  return total > 0 && yRun / total > 0.78 ? [1, 0, 0] : [0, 1, 0];
}

// --------------------------------------------- pulmonary conversion loops

// Conservative rest-pose lung bounds per side (derived from Visceral_systems
// lobe meshes) used to keep synthetic lung-capillary connectors inside the lungs.
const LUNG_BOUNDS = {
  right: { minX: -0.129, maxX: -0.004, minY: 1.172, maxY: 1.425, minZ: -0.079, maxZ: 0.096 },
  left: { minX: 0.005, maxX: 0.129, minY: 1.172, maxY: 1.425, minZ: -0.079, maxZ: 0.096 },
};

function pulmonaryLaneSide(lane) {
  const pts = lane.points;
  let sx = 0;
  let n = 0;
  for (let i = 0; i < pts.length; i += 3) { sx += pts[i]; n++; }
  return sx / Math.max(1, n) >= 0 ? 'left' : 'right';
}

function laneEndDistance(a, aIndex, b, bIndex) {
  const ai = aIndex * 3;
  const bi = bIndex * 3;
  return Math.hypot(
    a[ai] - b[bi],
    a[ai + 1] - b[bi + 1],
    a[ai + 2] - b[bi + 2],
  );
}

function buildPulmonaryLoop(art, vein, side) {
  const ap = art.points;
  const ar = art.radii;
  const vp = vein.points;
  const vr = vein.radii;
  const na = ap.length / 3;
  const nv = vp.length / 3;
  const P = [ap[(na - 1) * 3], ap[(na - 1) * 3 + 1], ap[(na - 1) * 3 + 2]];
  const Q = [vp[0], vp[1], vp[2]];
  const rA = ar[ar.length - 1];
  const rV = vr[0];

  const prev = [ap[(na - 2) * 3], ap[(na - 2) * 3 + 1], ap[(na - 2) * 3 + 2]];
  const next = nv > 1 ? [vp[3], vp[4], vp[5]] : Q;
  const dir = (b, a) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    const l = Math.hypot(dx, dy, dz) || 1;
    return [dx / l, dy / l, dz / l];
  };
  const ta = dir(P, prev); // travel direction entering the lung end of the artery
  const tv = dir(next, Q);  // travel direction leaving the lung start of the vein
  const d = Math.hypot(Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]) || 1e-4;
  const c1 = [P[0] + ta[0] * d * 0.35, P[1] + ta[1] * d * 0.35, P[2] + ta[2] * d * 0.35];
  const c2 = [Q[0] - tv[0] * d * 0.35, Q[1] - tv[1] * d * 0.35, Q[2] - tv[2] * d * 0.35];

  const bounds = LUNG_BOUNDS[side];
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const rCap = Math.max(0.0010, Math.min(0.0020, Math.min(rA, rV) * 0.8));
  const radiusAt = (t) => {
    if (t < 0.35) return rA + (rCap - rA) * (t / 0.35);
    if (t > 0.65) return rCap + (rV - rCap) * ((t - 0.65) / 0.35);
    return rCap;
  };

  const points = ap.slice();
  const radii = ar.slice();
  const steps = 6;
  for (let k = 1; k <= steps; k++) {
    const t = k / (steps + 1);
    const u = 1 - t;
    const b0 = u * u * u;
    const b1 = 3 * u * u * t;
    const b2 = 3 * u * t * t;
    const b3 = t * t * t;
    const x = clamp(b0 * P[0] + b1 * c1[0] + b2 * c2[0] + b3 * Q[0], bounds.minX, bounds.maxX);
    const y = clamp(b0 * P[1] + b1 * c1[1] + b2 * c2[1] + b3 * Q[1], bounds.minY, bounds.maxY);
    const z = clamp(b0 * P[2] + b1 * c1[2] + b2 * c2[2] + b3 * Q[2], bounds.minZ, bounds.maxZ);
    points.push(round5(x), round5(y), round5(z));
    radii.push(round5(Math.max(0.0004, radiusAt(t))));
  }
  points.push(...vp);
  radii.push(...vr);

  const count = points.length / 3;
  const segLen = (i) => Math.hypot(
    points[(i + 1) * 3] - points[i * 3],
    points[(i + 1) * 3 + 1] - points[i * 3 + 1],
    points[(i + 1) * 3 + 2] - points[i * 3 + 2],
  );
  let total = 0;
  let artLen = 0;
  let veinLen = 0;
  const veinStart = na + steps;
  for (let i = 0; i < count - 1; i++) {
    const len = segLen(i);
    total += len;
    if (i < na - 1) artLen += len;
    if (i >= veinStart) veinLen += len;
  }
  const connLen = Math.max(0, total - artLen - veinLen);
  const shoulder = Math.min(0.018, artLen * 0.35, veinLen * 0.35);
  const convertStart = Math.max(0.02, (artLen - shoulder) / Math.max(total, 1e-6));
  const convertEnd = Math.min(0.985, (artLen + connLen + shoulder) / Math.max(total, 1e-6));

  return {
    kind: art.kind,
    closed: false,
    points,
    radii,
    cells: Math.max(2, Math.min(64, Math.round((art.cells || 1) + (vein.cells || 1)))),
    convertStart,
    convertEnd,
    length: total,
    nodeName: `Pulmonary loop: ${art.nodeName} -> ${vein.nodeName}`,
  };
}

/**
 * Pair each pulmonary arterial branch with its neighbouring pulmonary venous
 * branch on the same side and splice them through a short lung-capillary
 * connector. Blood cells then travel from the heart through the pulmonary
 * artery into the lung, turn from deoxygenated to oxygenated along the
 * capillary segment, and return to the heart through the pulmonary vein.
 */
function buildPulmonaryLoops(lanes) {
  const arteries = [];
  const veins = [];
  for (const lane of lanes) {
    if (lane.chamber || !Array.isArray(lane.points) || lane.points.length < 9) continue;
    const name = String(lane.nodeName || '');
    if (lane.kind === BLOOD_FLOW_KINDS.DEOXYGENATED && isPulmonaryArteryName(name) && !isPulmonaryVeinName(name)) {
      arteries.push(lane);
    } else if (lane.kind === BLOOD_FLOW_KINDS.OXYGENATED && isPulmonaryVeinName(name)) {
      veins.push(lane);
    }
  }
  if (!arteries.length || !veins.length) return lanes;

  const loops = [];
  const consumed = new Set();
  for (const side of ['right', 'left']) {
    const sideArteries = arteries.filter((lane) => pulmonaryLaneSide(lane) === side);
    const sideVeins = veins.filter((lane) => pulmonaryLaneSide(lane) === side);
    // Pair every branch of the smaller tree with its nearest unused branch of
    // the larger tree, giving one-to-one lung capillary loops with short
    // connectors that run alongside the existing vessels.
    const usedArteries = new Set();
    const usedVeins = new Set();
    const pairByArtery = sideArteries.length <= sideVeins.length;
    const primary = pairByArtery ? sideArteries : sideVeins;
    const secondary = pairByArtery ? sideVeins : sideArteries;
    for (let pi = 0; pi < primary.length; pi++) {
      let best = -1;
      let bestDist = Infinity;
      for (let si = 0; si < secondary.length; si++) {
        if (pairByArtery ? usedVeins.has(si) : usedArteries.has(si)) continue;
        const art = pairByArtery ? primary[pi] : secondary[si];
        const vein = pairByArtery ? secondary[si] : primary[pi];
        const ap = art.points;
        const dist = laneEndDistance(ap, ap.length / 3 - 1, vein.points, 0);
        if (dist < bestDist) { bestDist = dist; best = si; }
      }
      if (best < 0 || bestDist > 0.15) continue;
      if (pairByArtery) {
        usedArteries.add(pi);
        usedVeins.add(best);
      } else {
        usedArteries.add(best);
        usedVeins.add(pi);
      }
      const art = pairByArtery ? primary[pi] : secondary[best];
      const vein = pairByArtery ? secondary[best] : primary[pi];
      consumed.add(art);
      consumed.add(vein);
      loops.push(buildPulmonaryLoop(art, vein, side));
    }
  }
  if (!loops.length) return lanes;

  const merged = lanes.filter((lane) => !consumed.has(lane));
  merged.push(...loops);
  lanes.length = 0;
  lanes.push(...merged);
  return lanes;
}

/**
 * Build validated lanes from a connected component. Returns [] if the
 * component is not tube-like or too few interior centers survive.
 */
function buildTubeLane(nodeName, compVerts, compTris) {
  const n = compVerts.length;
  if (n < 12 || compTris.length < 12) return [];
  const stride = Math.max(1, Math.floor(n / MAX_SAMPLES));
  const sample = [];
  for (let i = 0; i < n; i += stride) sample.push(compVerts[i]);
  const tube = extractTube(sample);
  if (!tube) return [];
  if (!(tube.aspect > TUBE_MIN_ASPECT && tube.minR / tube.maxR > TUBE_MIN_RADIUS_RATIO)) return [];

  const ref = chooseRef(tube.centers);
  const kept = [];
  for (let i = 0; i < tube.centers.length; i++) {
    const p = tube.centers[i];
    const r = tube.radii[i];
    if (!(r > 0.00012)) continue;
    if (!insideMesh(compVerts, compTris, p)) continue;
    const { n: N, b: B } = frameFor(tangentAt(tube.centers, i), ref);
    const at = (frac) => {
      for (const [ax, sign] of [[N, 1], [N, -1], [B, 1], [B, -1]]) {
        const pt = [
          p[0] + ax[0] * r * frac * sign,
          p[1] + ax[1] * r * frac * sign,
          p[2] + ax[2] * r * frac * sign,
        ];
        const dir = [ax[0] * sign, ax[1] * sign, ax[2] * sign];
        if (!insideAlong(compVerts, compTris, pt, dir)) return false;
      }
      return true;
    };
    let safeFrac = 0;
    for (const frac of [0.7, 0.45, 0.25]) {
      if (at(frac)) { safeFrac = frac; break; }
    }
    if (!safeFrac) continue;
    kept.push({ p, r: r * safeFrac });
  }
  if (kept.length < 2) return [];

  // Split the centerline wherever the open segment midpoint leaves the mesh
  // (e.g. a bent/branched fallback component) instead of letting cells cut
  // across the outside wall at the gap.
  const runs = [];
  let currentRun = [kept[0]];
  for (let i = 1; i < kept.length; i++) {
    const a = kept[i - 1].p;
    const b = kept[i].p;
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    if (!insideMesh(compVerts, compTris, mid)) {
      runs.push(currentRun);
      currentRun = [kept[i]];
    } else {
      currentRun.push(kept[i]);
    }
  }
  runs.push(currentRun);

  const lanes = [];
  for (const run of runs) {
    if (run.length < 2) continue;
    let runLength = 0;
    for (let i = 0; i + 1 < run.length; i++) {
      const a = run[i].p;
      const b = run[i + 1].p;
      runLength += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    }
    if (runLength < 0.0015) continue;
    const points = [];
    const radii = [];
    for (const k of run) {
      points.push(round5(k.p[0]), round5(k.p[1]), round5(k.p[2]));
      radii.push(round5(Math.max(k.r, 0.0001)));
    }
    const cells = Math.max(6, Math.min(30, Math.round(6 + runLength * 72)));
    lanes.push({ points, radii, cells, closed: false, length: runLength, nodeName });
  }
  return lanes;
}

// ------------------------------------------ surface clearance (chambers)

function pointTriangleDistSq(px, py, pz, a, b, c) {
  const abx = b[0] - a[0]; const aby = b[1] - a[1]; const abz = b[2] - a[2];
  const acx = c[0] - a[0]; const acy = c[1] - a[1]; const acz = c[2] - a[2];
  const apx = px - a[0]; const apy = py - a[1]; const apz = pz - a[2];
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz;
  const bpx = px - b[0]; const bpy = py - b[1]; const bpz = pz - b[2];
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    const dx = apx - v * abx; const dy = apy - v * aby; const dz = apz - v * abz;
    return dx * dx + dy * dy + dz * dz;
  }
  const cpx = px - c[0]; const cpy = py - c[1]; const cpz = pz - c[2];
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    const dx = apx - w * acx; const dy = apy - w * acy; const dz = apz - w * acz;
    return dx * dx + dy * dy + dz * dz;
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    const dx = bpx - w * (cpx - bpx); const dy = bpy - w * (cpy - bpy); const dz = bpz - w * (cpz - bpz);
    return dx * dx + dy * dy + dz * dz;
  }
  const den = 1 / (va + vb + vc);
  const v = vb * den;
  const w = vc * den;
  const dx = apx - abx * v - acx * w;
  const dy = apy - aby * v - acy * w;
  const dz = apz - abz * v - acz * w;
  return dx * dx + dy * dy + dz * dz;
}

function minSurfaceDistSq(verts, tris, p) {
  let best = Infinity;
  const px = p[0]; const py = p[1]; const pz = p[2];
  for (let t = 0; t < tris.length; t += 3) {
    const d = pointTriangleDistSq(px, py, pz, verts[tris[t]], verts[tris[t + 1]], verts[tris[t + 2]]);
    if (d < best) best = d;
  }
  return best;
}

// --------------------------------------------------- chamber flow streams

const CHAMBER_LANE_OFFSETS = [
  [0, 0, 0],
  [0.46, 0, 0], [0.46, Math.PI / 2, 0], [0.46, Math.PI, 0], [0.46, Math.PI * 1.5, 0],
  [0.8, 0.3, 1], [0.8, 0.3 + Math.PI * 0.4, 1], [0.8, 0.3 + Math.PI * 0.8, 1],
  [0.8, 0.3 + Math.PI * 1.2, 1], [0.8, 0.3 + Math.PI * 1.6, 1],
];

function buildChamberLanes(nodeName, verts, tris) {
  const kind = getHeartChamberKind(nodeName);
  if (!kind || verts.length < 24 || tris.length < 12) return [];
  const { c, eig } = principalFrame(verts);
  const axes = eig.map((e) => e.vec);
  const u0 = verts.map((v) => getCenters(v, c, axes[0]));
  const sMin = quantile(u0, 0.02);
  const sMax = quantile(u0, 0.98);
  const span = sMax - sMin;
  if (!(span > 1e-5)) return [];

  // Sample cross-sections along the chamber's long axis. Each slice gives the
  // cavity center and its two principal radial half-extents.
  const slices = [];
  for (let si = 0; si < 9; si++) {
    const f = 0.12 + (si / 8) * 0.76;
    const s = sMin + f * span;
    let window = Math.max(span * 0.12, 0.004);
    let sel = [];
    for (let tries = 0; tries < 4; tries++) {
      sel = [];
      for (let i = 0; i < verts.length; i++) {
        if (Math.abs(u0[i] - s) <= window) sel.push(verts[i]);
      }
      if (sel.length >= 16) break;
      window *= 1.6;
    }
    if (sel.length < 8) continue;
    const sc = [0, 0, 0];
    for (const p of sel) { sc[0] += p[0]; sc[1] += p[1]; sc[2] += p[2]; }
    sc[0] /= sel.length; sc[1] /= sel.length; sc[2] /= sel.length;
    const d1 = sel.map((p) => dot(sub(p, sc), axes[1]));
    const d2 = sel.map((p) => dot(sub(p, sc), axes[2]));
    const q1lo = quantile(d1, 0.06);
    const q1hi = quantile(d1, 0.94);
    const q2lo = quantile(d2, 0.06);
    const q2hi = quantile(d2, 0.94);
    const o1 = (q1lo + q1hi) / 2;
    const o2 = (q2lo + q2hi) / 2;
    const r1 = (q1hi - q1lo) / 2;
    const r2 = (q2hi - q2lo) / 2;
    if (r1 < 0.001 || r2 < 0.001) continue;
    let center = [
      sc[0] + axes[1][0] * o1 + axes[2][0] * o2,
      sc[1] + axes[1][1] * o1 + axes[2][1] * o2,
      sc[2] + axes[1][2] * o1 + axes[2][2] * o2,
    ];
    // Recenter the section inside the cavity. Appendages and valve openings
    // can pull the raw vertex centroid onto a wall; a small local search for
    // maximum wall clearance keeps the stream axis in the lumen.
    let bestDist = minSurfaceDistSq(verts, tris, center);
    for (let pass = 0; pass < 2; pass++) {
      const step = pass === 0 ? 0.2 : 0.05;
      let bestU = 0;
      let bestV = 0;
      for (let gu = -2; gu <= 2; gu++) {
        for (let gv = -2; gv <= 2; gv++) {
          const u = center[0] + (axes[1][0] * gu * step * r1 + axes[2][0] * gv * step * r2);
          const v = center[1] + (axes[1][1] * gu * step * r1 + axes[2][1] * gv * step * r2);
          const w = center[2] + (axes[1][2] * gu * step * r1 + axes[2][2] * gv * step * r2);
          const d = minSurfaceDistSq(verts, tris, [u, v, w]);
          if (d > bestDist) {
            bestDist = d;
            bestU = gu * step * r1;
            bestV = gv * step * r2;
          }
        }
      }
      if (bestU !== 0 || bestV !== 0) {
        center = [
          center[0] + axes[1][0] * bestU + axes[2][0] * bestV,
          center[1] + axes[1][1] * bestU + axes[2][1] * bestV,
          center[2] + axes[1][2] * bestU + axes[2][2] * bestV,
        ];
      }
    }
    slices.push({ center, r1, r2 });
  }
  if (slices.length < 4) return [];

  // Stream direction along the long axis: atria drain toward the ventricles
  // (downward), ventricles eject upward toward their outflow tract. Slices are
  // kept in geometric order while sampling (the far end of a chamber can be
  // narrow) and reversed afterwards if needed.
  const isVentricle = /ventricle/i.test(nodeName);
  const dy = slices[slices.length - 1].center[1] - slices[0].center[1];
  const reverseFlow = (isVentricle && dy < 0) || (!isVentricle && dy > 0);

  const lanes = [];
  const lastSliceIndex = slices.length - 1;
  for (const [rho, theta0, swirl] of CHAMBER_LANE_OFFSETS) {
    let chosen = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      const factor = Math.pow(0.84, attempt);
      const pts = [];
      const radii = [];
      let safe = true;
      let prev = null;
      for (let i = 0; i < slices.length && safe; i++) {
        const sl = slices[i];
        const t = i / lastSliceIndex;
        const theta = theta0 + (swirl ? 0.85 * (t - 0.5) : 0);
        const x = sl.r1 * factor * rho * Math.cos(theta);
        const y = sl.r2 * factor * rho * Math.sin(theta);
        const p = [
          sl.center[0] + axes[1][0] * x + axes[2][0] * y,
          sl.center[1] + axes[1][1] * x + axes[2][1] * y,
          sl.center[2] + axes[1][2] * x + axes[2][2] * y,
        ];
        const laneRadius = Math.max(0.0011, Math.min(sl.r1, sl.r2) * factor * 0.34);
        // Must leave room for lateral scatter plus a full cell inside the wall.
        // Clearance is checked at the point and at the segment midpoint, which
        // is more reliable than ray parity on chambers with valve openings.
        const required = laneRadius * BLOOD_FLOW_MAX_LATERAL_CHAMBER
          + BLOOD_FLOW_CELL_RADIUS * BLOOD_FLOW_WBC_SIZE_FACTOR * 1.05 + 0.0003;
        if (minSurfaceDistSq(verts, tris, p) < required * required) { safe = false; break; }
        if (prev) {
          const mid = [(prev[0] + p[0]) / 2, (prev[1] + p[1]) / 2, (prev[2] + p[2]) / 2];
          const midReq = required * 0.7;
          if (minSurfaceDistSq(verts, tris, mid) < midReq * midReq) { safe = false; break; }
        }
        pts.push(p);
        radii.push(laneRadius);
        prev = p;
      }
      if (safe) { chosen = { pts, radii }; break; }
    }
    if (!chosen || chosen.pts.length < 3) continue;

    if (reverseFlow) {
      chosen.pts.reverse();
      chosen.radii.reverse();
    }

    let length = 0;
    for (let i = 1; i < chosen.pts.length; i++) {
      const a = chosen.pts[i - 1];
      const b = chosen.pts[i];
      length += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    }
    if (length < 0.008) continue;

    const points = [];
    const radii = [];
    for (let i = 0; i < chosen.pts.length; i++) {
      const p = chosen.pts[i];
      points.push(round5(p[0]), round5(p[1]), round5(p[2]));
      radii.push(round5(chosen.radii[i]));
    }
    const cells = Math.max(16, Math.min(44, Math.round(length / 0.0024)));
    lanes.push({ kind, closed: false, chamber: true, points, radii, cells });
  }
  return lanes;
}

// ------------------------------------------------------------------- driver

function buildLayer(layer, file, heartCenterHint) {
  const started = performance.now();
  const g = parseGlb(file);
  const j = g.json;
  const parent = new Int32Array(j.nodes.length).fill(-1);
  j.nodes.forEach((node, idx) => {
    for (const child of node.children || []) parent[child] = idx;
  });
  const worldCache = new Array(j.nodes.length);
  const worldOf = (idx) => {
    if (worldCache[idx]) return worldCache[idx];
    const node = j.nodes[idx];
    const local = node.matrix ? node.matrix.slice() : trsMatrix(node);
    const p = parent[idx];
    worldCache[idx] = p >= 0 ? multiplyMatrices(worldOf(p), local) : local;
    return worldCache[idx];
  };

  const meshCache = new Map();
  const lanes = [];
  const stats = { nodes: 0, components: 0, tested: 0, accepted: 0, rejected: 0, layered: 0, fallback: 0, chambers: 0, droppedCenters: 0, totalCenters: 0 };

  for (let ni = 0; ni < j.nodes.length; ni++) {
    const node = j.nodes[ni];
    if (node.mesh === undefined) continue;
    const mesh = j.meshes[node.mesh];
    const materialName = (p) => j.materials[p.material]?.name || '';
    const chamberKind = layer === 'heart' ? getHeartChamberKind(node.name) : null;

    if (chamberKind) {
      const verts = [];
      const tris = [];
      for (let pi = 0; pi < mesh.primitives.length; pi++) {
        const primitive = mesh.primitives[pi];
        const pos = readAccessor(g, primitive.attributes.POSITION);
        const idx = primitive.indices !== undefined
          ? readAccessor(g, primitive.indices)
          : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i);
        const m = worldOf(ni);
        const offset = verts.length;
        for (let i = 0; i < pos.length / 3; i++) {
          verts.push(transformPoint(m, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]));
        }
        for (let t = 0; t < idx.length; t++) tris.push(idx[t] + offset);
      }
      const chamberLanes = buildChamberLanes(node.name, verts, tris);
      lanes.push(...chamberLanes);
      stats.chambers++;
      stats.nodes++;
      continue;
    }

    for (let pi = 0; pi < mesh.primitives.length; pi++) {
      const primitive = mesh.primitives[pi];
      const rawPos = readAccessor(g, primitive.attributes.POSITION);
      const rawIdx = primitive.indices !== undefined
        ? readAccessor(g, primitive.indices)
        : Uint32Array.from({ length: rawPos.length / 3 }, (_, i) => i);
      const cacheKey = `${node.mesh}:${pi}`;
      let comps = meshCache.get(cacheKey);
      if (!comps) {
        comps = analyzePrimitive(rawPos, rawIdx);
        meshCache.set(cacheKey, comps);
      }
      const m = worldOf(ni);
      const n = rawPos.length / 3;
      const wpos = new Array(n * 3);
      for (let i = 0; i < n; i++) {
        const p = transformPoint(m, rawPos[i * 3], rawPos[i * 3 + 1], rawPos[i * 3 + 2]);
        wpos[i * 3] = p[0]; wpos[i * 3 + 1] = p[1]; wpos[i * 3 + 2] = p[2];
      }
      const kind = classifyBloodFlow(layer, node.name, materialName(primitive))?.kind || null;
      for (const comp of comps) {
        stats.components++;
        if (comp.rawIndices.length < 6 || comp.tris.length < 12) continue;
        if (!kind) continue;
        stats.tested++;
        const compVerts = comp.rawIndices.map((gi) => [wpos[gi * 3], wpos[gi * 3 + 1], wpos[gi * 3 + 2]]);
        let compLanes = buildLayeredTubeLanes(compVerts, comp.tris);
        if (compLanes.length) {
          stats.layered++;
        } else {
          // Closed cavities / non-tube components fall back to the PCA+k-means
          // centerline with ray-parity validation.
          const fallbackLanes = buildTubeLane(node.name, compVerts, comp.tris);
          if (fallbackLanes.length) {
            compLanes = fallbackLanes;
            stats.fallback++;
          }
        }
        if (compLanes.length) {
          for (const lane of compLanes) lanes.push({ kind, nodeName: node.name, ...lane });
          stats.accepted++;
        } else {
          stats.rejected++;
        }
      }
    }
    stats.nodes++;
  }

  // Orient vessels relative to the heart centre so blood visibly leaves the
  // heart through arteries and returns through veins. Tube extraction has no
  // inherent direction, so without this arteries and veins can both stream
  // outward (the reported "cells shooting outward" glitch in the heart).
  let heartCenter = heartCenterHint || null;
  if (layer === 'heart') {
    const centerLanes = lanes.filter((l) => l.chamber && l.points.length >= 6);
    const pool = centerLanes.length ? centerLanes : lanes;
    let sx = 0; let sy = 0; let sz = 0; let count = 0;
    for (const lane of pool) {
      for (let i = 0; i < lane.points.length; i += 3) {
        sx += lane.points[i]; sy += lane.points[i + 1]; sz += lane.points[i + 2];
        count++;
      }
    }
    if (count) heartCenter = [sx / count, sy / count, sz / count];
  }
  if (heartCenter && (layer === 'heart' || layer === 'cardio')) {
    for (const lane of lanes) {
      if (lane.chamber || lane.points.length < 6) continue;
      const n = lane.points.length / 3;
      const x0 = lane.points[0]; const y0 = lane.points[1]; const z0 = lane.points[2];
      const x1 = lane.points[(n - 1) * 3];
      const y1 = lane.points[(n - 1) * 3 + 1];
      const z1 = lane.points[(n - 1) * 3 + 2];
      // Use endpoint distance from the heart centre: comparing the two ends is
      // stable even for vessels that curve around the heart surface.
      const d0 = (x0 - heartCenter[0]) ** 2 + (y0 - heartCenter[1]) ** 2 + (z0 - heartCenter[2]) ** 2;
      const d1 = (x1 - heartCenter[0]) ** 2 + (y1 - heartCenter[1]) ** 2 + (z1 - heartCenter[2]) ** 2;
      const name = String(lane.nodeName || '');
      const pulmonaryArtery = /pulmonary\s+(artery|arteries|trunk)/i.test(name)
        || isPulmonaryArteryName(name);
      const pulmonaryVein = isPulmonaryVeinName(name);
      const wantOutward = pulmonaryArtery
        || (!pulmonaryVein && lane.kind === BLOOD_FLOW_KINDS.OXYGENATED);
      const isOutward = d1 >= d0;
      if (isOutward !== wantOutward) reverseLane(lane);
    }
  }

  // Pulmonary arteries and veins become continuous heart -> lung -> heart
  // loops whose cells oxygenate while crossing the lung capillary connector.
  if (layer === 'cardio') buildPulmonaryLoops(lanes);

  const cleaned = [];
  for (const lane of lanes) {
    if (!lane.kind) continue;
    const out = {
      kind: lane.kind,
      closed: lane.closed,
      points: lane.points,
      radii: lane.radii,
      cells: lane.cells,
    };
    if (lane.chamber) out.chamber = true;
    if (lane.convertEnd > lane.convertStart) {
      out.convertStart = round5(lane.convertStart);
      out.convertEnd = round5(lane.convertEnd);
    }
    cleaned.push(out);
  }
  const cells = cleaned.reduce((sum, l) => sum + l.cells, 0);
  return { lanes: cleaned, cells, stats, ms: Math.round(performance.now() - started), center: layer === 'heart' ? heartCenter : null };
}

function main() {
  const started = performance.now();
  const layers = {};
  const report = {};
  let heartCenter = null;
  for (const { layer, file } of SOURCES) {
    const abs = path.join(ROOT, file);
    if (!fs.existsSync(abs)) throw new Error(`Missing GLB: ${file}`);
    const built = buildLayer(layer, file, heartCenter);
    const { lanes, cells, stats, ms } = built;
    if (!lanes.length) throw new Error(`No blood-flow lanes generated for ${layer}`);
    if (layer === 'heart' && built.center) heartCenter = built.center;
    layers[layer] = { lanes };
    report[layer] = { lanes: lanes.length, cells, ms, ...stats };
  }
  const doc = {
    version: 1,
    cellRadius: BLOOD_FLOW_CELL_RADIUS,
    generatedFrom: SOURCES.map((s) => s.file),
    layers,
  };
  fs.writeFileSync(OUT_FILE, JSON.stringify(doc));
  const bytes = fs.statSync(OUT_FILE).size;
  console.log(JSON.stringify({
    out: path.relative(ROOT, OUT_FILE),
    bytes,
    totalMs: Math.round(performance.now() - started),
    layers: report,
  }, null, 2));
}

main();
