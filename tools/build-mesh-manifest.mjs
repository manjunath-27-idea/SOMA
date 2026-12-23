#!/usr/bin/env node
/**
 * build-mesh-manifest.mjs
 *
 * Reads every GLB in /public and writes public/mesh_manifest.json:
 * one record per named mesh with its layer, group path, side, world-space
 * bounding box, centre, triangle count and body-relative position.
 *
 * Why: the Scene Director needs to "know" every mesh (where it is, what it is
 * part of, which layer it lives in) without loading the 3D models in Node or
 * sending 2,300 names to the AI on every question.
 *
 * Usage:  node tools/build-mesh-manifest.mjs
 * Run it again whenever a GLB is re-exported.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMeshIdentifier } from '../src/lib/meshName.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, '..', 'public');

// GLB file -> SOMA layer key (same keys App.jsx uses for opacities / visibility)
const LAYERS = [
  { file: 'human_model.glb', layer: 'body', label: 'Body regions (skin)' },
  { file: 'SkeletonJoints.glb', layer: 'skeleton', label: 'Skeleton, joints, ligaments' },
  { file: 'Cardiovascular_system.glb', layer: 'cardio', label: 'Cardiovascular vessels' },
  { file: 'Heart.glb', layer: 'heart', label: 'Heart' },
  { file: 'Nervous_system.glb', layer: 'nervous', label: 'Nervous system and senses' },
  { file: 'Visceral_systems.glb', layer: 'visceral', label: 'Visceral organs' },
  { file: 'Muscular_system.glb', layer: 'muscular', label: 'Muscular system' },
  { file: 'Muscular_insertions.glb', layer: 'muscularInsertions', label: 'Muscle origins and insertions' },
];

// ---------- tiny column-major mat4 helpers (glTF convention) ----------
const I = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function fromTRS(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) {
  const [x, y, z, w] = q;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}
const apply = (m, p) => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
];

function readGlbJson(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file} is not a GLB`);
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
}

// ---------- naming helpers ----------
// Canonical identity (side, origin/insertion part, cleaned label, canonical key)
// comes from src/lib/meshName.js — the same module runtime code uses as a
// fallback, so build output and runtime agree by construction.
export function cleanName(name) {
  return parseMeshIdentifier(name).label;
}
function groupLabel(n) {
  return cleanName(n || '').replace(/^(Arm|Back|Chest|Head|Neck|Leg|Pelvis|Abdomen|Hair)\./, '');
}

const r3 = (v) => Math.round(v * 1000) / 1000;

function processGlb({ file, layer }) {
  const gltf = readGlbJson(path.join(PUBLIC, file));
  const nodes = gltf.nodes || [];
  const parent = new Map();
  nodes.forEach((n, i) => (n.children || []).forEach((c) => parent.set(c, i)));

  const worldCache = new Map();
  const world = (i) => {
    if (worldCache.has(i)) return worldCache.get(i);
    const n = nodes[i];
    const local = n.matrix ? n.matrix : fromTRS(n.translation, n.rotation, n.scale);
    const m = parent.has(i) ? mul(world(parent.get(i)), local) : local;
    worldCache.set(i, m);
    return m;
  };
  const pathOf = (i) => {
    const out = [];
    let p = parent.get(i);
    while (p !== undefined) {
      out.unshift(nodes[p].name || '');
      p = parent.get(p);
    }
    return out;
  };

  const records = [];
  nodes.forEach((n, i) => {
    if (n.mesh === undefined || !n.name) return;
    const mesh = gltf.meshes[n.mesh];
    const m = world(i);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    let tris = 0;
    let hasBox = false;
    for (const prim of mesh.primitives || []) {
      const acc = gltf.accessors[prim.attributes?.POSITION];
      if (acc?.min && acc?.max) {
        hasBox = true;
        for (let c = 0; c < 8; c++) {
          const p = apply(m, [c & 1 ? acc.max[0] : acc.min[0], c & 2 ? acc.max[1] : acc.min[1], c & 4 ? acc.max[2] : acc.min[2]]);
          for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); }
        }
      }
      if (prim.indices !== undefined) tris += Math.floor(gltf.accessors[prim.indices].count / 3);
      else if (acc) tris += Math.floor(acc.count / 3);
    }
    if (!hasBox) return;
    const groups = pathOf(i).filter((g) => g && !/^Regions of human body\.g$/i.test(g)).map(groupLabel).filter(Boolean);
    const parsed = parseMeshIdentifier(n.name, layer);
    records.push({
      id: n.name,
      layer,
      name: parsed.label,
      side: parsed.side,
      part: parsed.part,
      groups,
      min: min.map(r3),
      max: max.map(r3),
      c: [0, 1, 2].map((k) => r3((min[k] + max[k]) / 2)),
      tris,
    });
  });
  return records;
}

function main() {
  const all = [];
  const layerInfo = {};
  for (const L of LAYERS) {
    const recs = processGlb(L);
    layerInfo[L.layer] = { file: L.file, label: L.label, meshes: recs.length };
    all.push(...recs);
    console.log(`${L.file.padEnd(28)} ${String(recs.length).padStart(4)} meshes`);
  }

  // Canonical keys. The parser handles Blender artifacts; the only collisions
  // left are genuinely distinct meshes whose names differ by punctuation
  // ("Central canal" vs "Central canal'"), so disambiguate deterministically.
  for (const layer of Object.keys(layerInfo)) {
    const used = new Map();
    const recs = all.filter((r) => r.layer === layer).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    for (const r of recs) {
      const base = parseMeshIdentifier(r.id, layer).canonical;
      const n = (used.get(base) || 0) + 1;
      used.set(base, n);
      r.canonical = n === 1 ? base : `${base}-${n}`;
    }
  }

  // Body-relative coordinates: use the skin as the reference frame.
  const body = all.filter((r) => r.layer === 'body');
  const ref = body.length ? body : all;
  const bmin = [Infinity, Infinity, Infinity];
  const bmax = [-Infinity, -Infinity, -Infinity];
  for (const r of ref) for (let k = 0; k < 3; k++) { bmin[k] = Math.min(bmin[k], r.min[k]); bmax[k] = Math.max(bmax[k], r.max[k]); }
  const span = bmax.map((v, k) => v - bmin[k]);
  const midX = (bmin[0] + bmax[0]) / 2;

  const meshes = all.map((r) => {
    const h = (r.c[1] - bmin[1]) / span[1];          // 0 feet .. 1 head
    const depth = (r.c[2] - bmin[2]) / span[2];      // 0 back .. 1 front (checked below)
    const mesh = {
      id: r.id,
      canonical: r.canonical,
      layer: r.layer,
      name: r.name,
      side: r.side,
      ...(r.part ? { part: r.part } : {}),
      groups: r.groups,
      c: r.c,
      size: [0, 1, 2].map((k) => r3(r.max[k] - r.min[k])),
      tris: r.tris,
      height: r3(h),
      depth: r3(depth),
      lateral: r3((r.c[0] - midX) / (span[0] / 2)),   // -1..1 across the body
    };
    // Blender exported left-side muscle attachments at negative X, stacked on
    // top of the right-side ones. Flag them here so the renderer can mirror
    // them from data instead of regex-matching names at runtime.
    if (r.layer === 'muscularInsertions' && r.side === 'left' && r.part && r.c[0] < -0.002) {
      mesh.mirrorX = true;
    }
    return mesh;
  });

  const manifest = {
    version: 1,
    generatedFrom: 'public/*.glb',
    // Model.jsx renders every layer inside <group scale={1.4} position={[0,-1.2,0]}>
    modelTransform: { scale: 1.4, position: [0, -1.2, 0] },
    bodyBounds: { min: bmin.map(r3), max: bmax.map(r3) },
    layers: layerInfo,
    total: meshes.length,
    meshes,
  };
  const out = path.join(PUBLIC, 'mesh_manifest.json');
  fs.writeFileSync(out, JSON.stringify(manifest));
  console.log(`\nWrote ${path.relative(process.cwd(), out)}  (${meshes.length} meshes, ${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
