/**
 * build-atlas-content.mjs — compiles raw atlas records + editorial overlay
 * into the JSON the app fetches per layer.
 *
 * Why this exists:
 *  - Raw records (content/atlas) contain a lot of duplicated, template-written
 *    prose ("Contracts to generate mechanical tension…"). The build strips any
 *    sentence that repeats as a template across 5+ records in its layer, so
 *    placeholder text never reaches the UI.
 *  - Reviewed entries (content/reviewed) override those fields and are tracked
 *    with a provenance marker (curated / editorial draft).
 *  - Blender mesh-name artifacts (.001, .r, .er, .o5r …) are cleaned for
 *    display here instead of in component code, and every record carries the
 *    canonical mesh key compiled into mesh_manifest.json.
 *  - Raw records with no mesh in the GLBs (cutting-plane helpers, a stray
 *    export) are dropped here, so the runtime never needs a non-mesh allowlist.
 *  - Output is deterministic and split per layer, so the app can load one
 *    layer's content on demand instead of bundling ~3.4 MB of JS.
 *
 * Run: npm run atlas:content
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ATLAS_LAYERS = [
  'body',
  'skeleton',
  'cardio',
  'heart',
  'nervous',
  'visceral',
  'muscular',
  'muscularInsertions',
];
export const TEXT_FIELDS = ['description', 'function', 'clinical'];
export const TEMPLATE_THRESHOLD = 5;

/** Known boilerplate frames that repeat too rarely to trip the frequency check. */
export const KNOWN_TEMPLATE_PATTERNS = [
  /^skeletal muscle structure of the (muscular|skeletal) system\b/i,
  /^anatomical bony attachment landmark\b/i,
];

function splitSentences(text) {
  return String(text || '')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function cleanNameForTemplate(name) {
  return String(name || '')
    .replace(/^(Left|Right|Central)\s+/i, '')
    .replace(/\s*\((Insertion|Origin)\)\s*$/i, '')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Normalised sentence, with the record's name replaced by {name}. */
export function templateKey(sentence, name) {
  const variants = [name, cleanNameForTemplate(name)].filter(Boolean);
  let out = sentence.toLowerCase();
  for (const variant of variants) {
    const escaped = variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped, 'ig'), '{name}');
  }
  return out
    .replace(/\{name\}\.[a-z0-9]+\b/g, '{name}')
    .replace(/\{name\}\s*\((insertion|origin)\)/g, '{name}')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Strips Blender/export artifacts from display names. */
export function cleanDisplayName(name) {
  return String(name || '')
    .replace(/\s*\((Insertion|Origin)\)\s*$/i, '') // handled by the group header
    .replace(/\.[eo]\d*[lr]?\b/gi, '') // .er .or .o5r .e1r
    .replace(/\.(l|r)\b/gi, '')
    .replace(/\.\d+\b/g, '')
    .replace(/\s*-\s*profile$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function main() {
  const rawDir = path.join(ROOT, 'content', 'atlas');
  const reviewedDir = path.join(ROOT, 'content', 'reviewed');
  const outDir = path.join(ROOT, 'public', 'atlas');
  fs.mkdirSync(outDir, { recursive: true });

  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'mesh_manifest.json'), 'utf8'));
  const canonicalById = new Map(manifest.meshes.map((m) => [m.id, m.canonical]));
  const manifestIds = new Set(canonicalById.keys());

  const index = { version: 1, layers: {}, total: 0, coverage: { curated: 0, partial: 0, pending: 0 } };
  const report = [];

  for (const layer of ATLAS_LAYERS) {
    const raw = JSON.parse(fs.readFileSync(path.join(rawDir, layer + '.json'), 'utf8'));
    const skipped = [];
    for (const id of Object.keys(raw)) {
      if (!manifestIds.has(id)) {
        skipped.push(id);
        delete raw[id];
      }
    }
    const reviewedPath = path.join(reviewedDir, layer + '.json');
    const reviewed = fs.existsSync(reviewedPath) ? JSON.parse(fs.readFileSync(reviewedPath, 'utf8')) : {};

    // 1. Count normalised template sentences across the layer.
    const counts = new Map();
    for (const record of Object.values(raw)) {
      for (const field of TEXT_FIELDS) {
        for (const sentence of splitSentences(record[field])) {
          const key = field + '|' + templateKey(sentence, record.name);
          counts.set(key, (counts.get(key) || 0) + 1);
        }
      }
    }

    // 2. Reviewed ids must exist in the raw layer (catches overlay drift).
    for (const id of Object.keys(reviewed)) {
      if (!raw[id]) throw new Error(`content/reviewed/${layer}.json: unknown id "${id}"`);
    }

    const records = {};
    let strippedSentences = 0;
    const unmatched = [];

    for (const [id, source] of Object.entries(raw)) {
      const overlay = reviewed[id];
      const record = {
        id,
        canonical: canonicalById.get(id),
        name: cleanDisplayName(source.name || id),
        system: source.system,
        side: source.side,
      };
      if (source.group) record.group = source.group;

      let keptAny = false;
      for (const field of TEXT_FIELDS) {
        if (overlay && typeof overlay[field] === 'string') continue; // applied below
        const sentences = splitSentences(source[field]);
        const kept = sentences.filter((sentence) => {
          if (KNOWN_TEMPLATE_PATTERNS.some((re) => re.test(sentence))) {
            strippedSentences++;
            return false;
          }
          const count = counts.get(field + '|' + templateKey(sentence, source.name)) || 0;
          if (count >= TEMPLATE_THRESHOLD) {
            strippedSentences++;
            return false;
          }
          return true;
        });
        if (kept.length) {
          record[field] = kept.join(' ');
          keptAny = true;
        }
      }

      if (overlay) {
        for (const field of TEXT_FIELDS) {
          if (typeof overlay[field] === 'string') record[field] = overlay[field];
        }
        record.contentStatus = 'curated';
        record.review = overlay.reviewed ? 'reviewed' : 'editorial-draft';
        if (Array.isArray(overlay.sources)) record.sources = overlay.sources;
        index.coverage.curated++;
      } else {
        record.contentStatus = keptAny ? 'partial' : 'pending';
        index.coverage[record.contentStatus]++;
      }

      if (!manifestIds.has(id)) unmatched.push(id);
      records[id] = record;
    }

    if (unmatched.length) {
      throw new Error(`atlas/${layer}: ${unmatched.length} records do not match a mesh id (e.g. ${unmatched[0]})`);
    }
    if (skipped.length) {
      console.log(`atlas/${layer}: dropped ${skipped.length} record(s) with no mesh: ${skipped.join(', ')}`);
    }

    const payload = JSON.stringify({ layer, version: 1, records }) + '\n';
    fs.writeFileSync(path.join(outDir, layer + '.json'), payload, 'utf8');
    const hash = crypto.createHash('sha256').update(payload).digest('hex').slice(0, 12);
    index.layers[layer] = {
      count: Object.keys(records).length,
      bytes: Buffer.byteLength(payload),
      hash,
    };
    index.total += Object.keys(records).length;
    report.push({ layer, records: Object.keys(records).length, strippedSentences, curated: Object.keys(reviewed).length, hash });
  }

  fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index, null, 2) + '\n', 'utf8');
  for (const row of report) {
    console.log(
      `${row.layer.padEnd(20)} ${String(row.records).padStart(4)} records  ` +
      `${String(row.curated).padStart(3)} curated  ${String(row.strippedSentences).padStart(5)} boilerplate sentences stripped  ${row.hash}`
    );
  }
  console.log(`coverage: ${JSON.stringify(index.coverage)}  total: ${index.total}`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
