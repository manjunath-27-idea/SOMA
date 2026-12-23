# Refactoring workflow (keep working features working)

SOMA's 3D/anatomy behaviour is hard to unit test end-to-end, so refactors are
done as small, reversible extractions. No feature or visual change rides along
with a cleanup commit.

## The loop

1. **Measure first.** `npm run dupes` (or `npm run dupes -- --file=App`).
   Pick one duplication cluster; write down the pair of locations.
2. **Lock in behaviour for pure logic.** If extracting a predicate/helper
   (name matching, layer lookup, heart predication, ...), add a small
   characterisation test under `tests/lib.test.mjs` describing what the old
   code did *including its quirks*. Pure helpers live in `src/lib/` so Node
   tests can import them without React/three.
3. **Extract, don't rewrite.** Move the exact markup/style/logic into a shared
   component or `src/lib/` function and replace the duplicate call sites.
   For UI: keep the same elements, inline styles, copy and handlers. Prefer
   props over a new abstraction layer. Keep the old path as fallback when a
   data source is optional (manifest may not be loaded yet, etc.).
4. **Verify the same gate as features:**
   ```bash
   npm test        # node --test (director, architecture, content, lib)
   npm run lint
   npm run build   # ~2 min on this machine
   ```
5. **Commit just that extraction.** Prefix `refactor(scope): ...` and say what
   moved and what behaviour stayed identical. If a file must keep exporting an
   old name for callers, re-export it instead of touching every importer in the
   same commit.
6. **Re-run `npm run dupes`** and confirm the cluster count for that file pair
   went down. Update this doc's backlog only if priorities change.

## Rules

- One logical extraction per commit; never combine a refactor with a redesign,
  copy change, dependency bump, or generated-data rebuild.
- Do not edit generated data by hand (`public/mesh_manifest.json`,
  `public/atlas/*.json`); change the build tool in `tools/` and regenerate.
- Do not delete a working fallback until the new path has tests + a manual
  smoke check (`npm run dev`).
- Keep existing exports when moving code between modules (re-export shims) so
  parallel work does not break.
- Do not use formatting-only sweeps; they hide real diffs.
- Leave untracked local files (`.agent/`, `HANDOFF.md`) out of commits.

## Where the current duplication is

Run `npm run dupes` for the live list. High-value clusters found so far:

| Area | Duplication | Status |
|---|---|---|
| Heart predicate | `isHeartName` in `App.jsx` vs `isHeartMesh` in `CameraControls.jsx` | extracted to `src/lib/anatomyRegions.js` |
| Name comparison | `shareParentRegion` (`Model.jsx`) vs `shareParent` (`CameraControls.jsx`) | extracted to `src/lib/meshName.js` (`meshNamesMatch` / `regionNamesMatch`) |
| Sidebar chrome | repeated icon-button `style` + manual hover handlers in `App.jsx` | pending; extract to `src/components/IconButton.jsx` |
| Layer toggles | 7 near-identical checkbox + opacity slider blocks in `App.jsx` | pending; extract to `src/components/LayerToggle.jsx` |
| Sub-system checklists | nervous & visceral lists repeat the same header/All\|None/rows markup | pending; extract to `src/components/SubsystemChecklist.jsx` |
| Material assignment / hover | string-match material functions + full-scene traverse in `Model.jsx` | pending (roast item 5: tissue→material field in manifest + cached per-mesh material state) |
| Model per-layer setup | material clone/texture copy, shader injection, eye transforms, scale helpers in `Model.jsx` | pending; extract after material assignment is data-driven |
| Anatomy lookup | `App.jsx` "is heart / which layer" logic | pending once manifest carries `layer`/`tissue` |

## Why this is safe

- Logic extracted to `src/lib/` gets Node tests (`tests/lib.test.mjs`).
- UI extracted to `src/components/` keeps the original DOM styles and handlers,
  so the rendered result is unchanged; verify with `npm run dev` before commit.
- Every step is independently revertible (`git revert <commit>`).
- `public/` data and build tools are untouched by UI extractions.
