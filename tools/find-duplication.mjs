/**
 * find-duplication.mjs — report copy-pasted code before/after a refactor.
 *
 * Usage:
 *   node tools/find-duplication.mjs [--min-lines=4] [--top=25] [--file=Model]
 *
 * It reports two things:
 *   1. identical contiguous blocks of non-trivial lines repeated in >= 2 places
 *   2. functions / arrow functions with an identical normalized body
 *
 * This is a *report*, not a hard gate: some repetition is intentional (two
 * similar UI layouts, generated lookup tables). Use it to pick the next safe
 * extraction and check the pair count went down after a commit.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v = 'true'] = a.replace(/^--/, '').split('=');
    return [k, v];
  }),
);
const MIN_LINES = Math.max(2, Number(args['min-lines']) || 4);
const TOP = Math.max(1, Number(args.top) || 25);
const FILE_FILTER = args.file || '';
const ROOTS = ['src', 'tools', 'tests'];
const EXT_RE = /\.(js|jsx|mjs|css)$/;

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (EXT_RE.test(entry.name)) out.push(full);
  }
  return out;
}

const rel = (p) => p.split(path.sep).join('/');
const files = ROOTS.flatMap((r) => walk(r)).filter((f) => !FILE_FILTER || rel(f).includes(FILE_FILTER));

// ---- 1. repeated line blocks ------------------------------------------------
const tokens = [];
for (const file of files) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((raw, index) => {
    const text = raw.trim();
    if (text.length < 5 || /^[{}()[\],;]+$/.test(text)) return;
    tokens.push({ file: rel(file), line: index + 1, text });
  });
}

const windows = new Map();
for (let i = 0; i + MIN_LINES <= tokens.length; i++) {
  const slice = tokens.slice(i, i + MIN_LINES);
  if (slice[0].file !== slice[slice.length - 1].file) continue;
  const key = slice.map((t) => t.text).join('\n');
  if (!windows.has(key)) windows.set(key, []);
  windows.get(key).push({ file: slice[0].file, line: slice[0].line });
}

const used = new Set();
const blockClusters = [];
for (const [key, locs] of [...windows.entries()].sort((a, b) => b[0].length - a[0].length)) {
  if (locs.length < 2) continue;
  const fresh = locs.filter((l) => !used.has(`${l.file}:${l.line}`));
  if (fresh.length < 2) continue;
  // Skip clusters that are just a subset of an already accepted longer block.
  if (fresh.length !== locs.length) continue;
  blockClusters.push({ key, locs });
  for (const l of locs) for (let k = 0; k < MIN_LINES; k++) used.add(`${l.file}:${l.line + k}`);
}

// ---- 2. duplicate function bodies ------------------------------------------
function normalizeBody(body) {
  return body
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g, "'S'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractFunctions(file) {
  const src = fs.readFileSync(file, 'utf8');
  const found = [];
  const patterns = [
    /(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\([^)]*\)\s*\{/g,
    /(?:export\s+)?const\s+([A-Za-z0-9_$]+)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>\s*\{/g,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(src))) {
      let i = re.lastIndex;
      let depth = 1;
      while (i < src.length && depth > 0) {
        if (src[i] === '{') depth++;
        else if (src[i] === '}') depth--;
        i++;
      }
      const body = normalizeBody(src.slice(re.lastIndex, i - 1));
      if (body.length < 80) continue;
      found.push({
        file: rel(file),
        line: src.slice(0, m.index).split('\n').length,
        name: m[1],
        body,
      });
    }
  }
  return found;
}

const fnGroups = new Map();
for (const file of files) {
  for (const fn of extractFunctions(file)) {
    if (!fnGroups.has(fn.body)) fnGroups.set(fn.body, []);
    fnGroups.get(fn.body).push(fn);
  }
}
const duplicateFunctions = [...fnGroups.values()].filter((g) => g.length > 1);

// ---- report -----------------------------------------------------------------
console.log(`Scanned ${files.length} files (min block = ${MIN_LINES} lines)`);
console.log(`Repeated blocks:  ${blockClusters.length}`);
console.log(`Duplicate funcs:  ${duplicateFunctions.length}`);

const byFile = new Map();
for (const cluster of blockClusters) {
  const key = [...new Set(cluster.locs.map((l) => path.dirname(l.file) + '/' + path.basename(l.file)))].sort().join(' + ');
  byFile.set(key, (byFile.get(key) || 0) + 1);
}
console.log('\nBlocks by file group:');
for (const [key, count] of [...byFile.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)) {
  console.log(`  ${String(count).padStart(3)}  ${key}`);
}

if (duplicateFunctions.length) {
  console.log('\nDuplicate function bodies:');
  for (const group of duplicateFunctions.slice(0, TOP)) {
    console.log(`  x${group.length} ${group.map((g) => `${g.file}:${g.line} ${g.name}`).join('  ')}`);
  }
}

console.log(`\nTop duplicated blocks (x = occurrences):`);
for (const cluster of blockClusters.slice(0, TOP)) {
  console.log(`\n--- x${cluster.locs.length} ${cluster.locs.map((l) => `${l.file}:${l.line}`).join('  ')}`);
  console.log(cluster.key.split('\n').map((l) => `    ${l.slice(0, 110)}`).join('\n'));
}
