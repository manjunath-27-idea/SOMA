# SOMA architecture

SOMA is a single-page React application rendered entirely in the browser. It has
no backend: 3D models, anatomy records, and the reference corpus are static files
under `public/`, served from GitHub Pages.

## Runtime overview

```mermaid
flowchart TD
    UI[App.jsx<br/>state, chat, sidebar, dispatcher] --> Canvas[R3F Canvas]
    Canvas --> Model[Model.jsx<br/>layers, materials, shaders, picking]
    Canvas --> Camera[CameraControls.jsx<br/>framing + slerp]
    UI --> Skel[SkeletonTraining.jsx]
    UI --> Clin[ClinicalSimulator.jsx]
    UI --> Audio[AudioService.js]
    UI --> AI[aiService.js<br/>Puter tutoring + RAG]
    UI --> Director[director/<br/>narrated 3D scripts]
    AI --> Index[(extracted_texts + file_index)]
    Director --> AI
    Director --> Model
    Model -- hover / click --> UI
    AI -- highlight + commands --> UI
    UI -- dispatch(action) --> Model
```

### State owner and dispatcher

`src/App.jsx` owns the main application state: selected organ, highlights,
layer visibility and opacity, clipping planes, heartbeat/breathing, TMJ
parameters, chat messages, settings, and camera lock. Buttons, sliders, slash
commands, tours, and AI commands all go through the same handlers. AI replies
can return `[Highlight: ...]` tags and a `[COMMANDS]` JSON block, which are
translated into dispatcher actions.

### 3D scene (`src/Model.jsx`)

- Eight glTF layers are loaded on demand through `<GlbLayer>` and `useGLTF`.
  Only the enabled layer's GLB is fetched; it then stays cached.
- Models in `public/*.glb` are Meshopt-compressed with `gltf-transform`; drei's
  `useGLTF` supplies the Meshopt decoder automatically.
- The body uses a Fresnel glass shader. Heartbeat/arrhythmia shaders, lung
  breathing, procedural eye tracking, and blood-flow cell rendering are driven
  in `Model.jsx`, `src/components/BloodFlowCells.jsx`, and `src/lib/bloodFlow.js`.
- Hover/click picking runs on the model root group; selected, hovered, and
  highlighted meshes are updated through a per-frame material pass.

### Anatomy data

- `public/mesh_manifest.json` maps GLB mesh names to canonical IDs and layers.
  Rebuild with `npm run manifest` (`tools/build-mesh-manifest.mjs`).
- `content/atlas/*.json` holds raw records and `content/reviewed/*.json` holds
  editorial overrides. `npm run atlas:content` compiles them into
  `public/atlas/*.json`; the app fetches one layer file on demand via
  `src/store/atlasDataStore.js`.
- `public/extracted_texts/file_index.json` indexes the RAG corpus.
  `src/aiService.js` retrieves relevant paragraphs with Orama and injects them
  into the tutor prompt.

### AI tutor and Director

- `src/aiService.js` builds the safety-guarded tutor prompt, retrieves local
  anatomy context, calls Puter.js (`window.puter.ai.chat`), and parses
  highlights, animations, and scene commands.
- `src/director/` turns a reply into a timed 3D script (beats, frames, cues,
  speech clock) and plays it through `useSceneDirector.js`.
- Puter.js is loaded lazily on first use (`src/lib/puterLoader.js`); there is
  no direct API-key route and no key is stored in the app.
- Offline fallback performs local dictionary/atlas lookup when AI is not
  available or the user declines sign-in.

### Other workspaces

- `src/SkeletonTraining.jsx`: TMJ kinematics, mastication, speech/phonics, and
  TMD teaching cases.
- `src/ClinicalSimulator.jsx`: three fictional educational cases scored by
  clicking the correct structure.
- `src/AudioService.js`: Web Audio S1/S2 heartbeat sounds and click cues.

### Styling and accessibility

- `src/index.css` holds the reset, canvas styling, and reduced-motion rule.
- Component styles are mostly inline plus a few component CSS files.
- `TopHeader` renders the permanent `<h1>` on desktop; `ChatPanel` renders it
  on mobile. The loading overlay is not a heading.
- `index.html` contains canonical, Open Graph/Twitter metadata, JSON-LD, and a
  static fallback that is removed as soon as the app boots.

## Build and asset pipeline

```bash
npm run manifest      # public/mesh_manifest.json
npm run atlas:content # public/atlas/*.json from content/
npm run atlas:clean   # same, also cleaning raw source records
npm run blood:flow    # public/blood_flow.json from vessel geometry
npm run dupes         # duplicate-block report
npm run build         # dist/ with base /SOMA/ (override with VITE_BASE / VITE_SITE_URL)
```

All generated files under `public/` are tracked so the deployed Pages build is
self-contained. Change the matching tool in `tools/` instead of hand-editing
generated JSON. Files containing `__SITE_URL__` are substituted at build/dev
time from `VITE_SITE_URL` (default `https://manjunath-27-idea.github.io/SOMA/`).

## Extension points

1. **New 3D layer**: add its GLB to `public/`, register it in
   `tools/build-mesh-manifest.mjs` and `src/Model.jsx`, compile its atlas layer,
   and wire visibility/opacity/picking through `App.jsx` and `modelUtils.js`.
2. **New RAG document**: add a `.txt` file under `public/extracted_texts/` and
   register it in `file_index.json`.
3. **New AI command**: document it in `src/aiService.js`, handle it in
   `executeAICommands()` and `dispatch()` in `App.jsx`.
4. **New clinical case**: append to `simulatorCases` in `src/clinicalCases.js`;
   `tests/architecture.test.mjs` checks that the target exists in the manifest.

## Known technical debt

- `App.jsx` and `Model.jsx` remain large components; see
  [`refactoring.md`](refactoring.md) for the safe extraction workflow.
- Some raw atlas records still contain templated prose; the build tool strips
  known templates and `content/reviewed/` overrides key entries.
- Browser unit tests cover pure logic and data contracts, but there is no
  browser E2E suite for camera, clipping, or speech timing yet.
