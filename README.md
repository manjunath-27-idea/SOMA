# SOMA — Spatial AI Anatomy Atlas

**An interactive 3D human anatomy atlas in the browser, with an educational AI tutor that moves the camera, highlights structures, and drives the model while it explains.**

[Live demo](https://manjunath-27-idea.github.io/SOMA/) · [Repository](https://github.com/manjunath-27-idea/SOMA)

> **Educational Use Only:** SOMA is an educational anatomy exploration tool, not a medical device or diagnostic service. AI responses may contain inaccuracies and do not constitute medical advice.
>
> SOMA (Greek *sóma*, "body") loads eight anatomical 3D models from `public/`, maps meshes to local anatomy data modules, and lets a language model control the 3D scene through tags and JSON commands embedded in its replies.

---

## Table of contents

1. [What SOMA does](#1-what-soma-does)
2. [Tech stack](#2-tech-stack)
3. [Architecture](#3-architecture)
4. [Project structure](#4-project-structure)
5. [How it is built (implementation guide)](#5-how-it-is-built-implementation-guide)
6. [Asset pipeline (Blender → GLB)](#6-asset-pipeline-blender--glb)
7. [Getting started](#7-getting-started)
8. [Configuration](#8-configuration)
9. [Using SOMA](#9-using-soma)
10. [Extending SOMA](#10-extending-soma)
11. [Known issues & technical debt](#11-known-issues--technical-debt)
12. [Roadmap](#12-roadmap)
13. [Credits & licensing](#13-credits--licensing)

---

## 1. What SOMA does

SOMA is a single-page React application with three workspaces (tabs in the right-hand sidebar) and a chat panel on the left.

| Workspace | What it is |
|---|---|
| **Explorer** | Browse and toggle eight 3D layers, pick regions/organs, slice with clipping planes, explode layers apart, run heart/breathing animations, and take guided tours. |
| **Skeleton Training** | A temporomandibular-joint (TMJ) kinematics studio with four sub-tabs: Kinematics Explorer, Chewing & Mastication, Speech & Phonics, and Clinical TMD Disorders. |
| **Clinical Simulator** | Three fictional teaching cases. Read the patient dossier, then click the matching structure on the 3D model (3 attempts, score drops per miss). |

### Feature summary

- **Eight 3D layers**: body skin (Fresnel glass shell), skeleton & joints, cardiovascular system, detailed heart, nervous system & sense organs, visceral systems, muscular system, and muscular origins/insertions.
- **AI tutor** with three provider routes (OpenAI API key, Puter keyless, Google Gemini API key) and an **offline fallback** dictionary search when no AI is reachable.
- **Retrieval-augmented answers**: indexed anatomy text files under `public/extracted_texts/` are searched in the browser (Orama, fuzzy) and injected into the prompt.
- **AI ↔ 3D sync**: replies may contain `[Highlight: …]` tags and a `[COMMANDS]` JSON block that the app executes (zoom, isolate a system, change opacity, slice, play a pathway, set an arrhythmia, reset camera).
- **Interaction**: hover glow (`#0ea5e9`), click-to-select with smooth camera framing, slash commands, and region tours.
- **Physiology**: GPU-shader heartbeat with adjustable BPM and arrhythmia modes (`tachycardia`, `bradycardia`, `v-fib`), synthesized S1/S2 heart sounds, breathing animation, and procedural eye tracking.
- **Voice**: text-to-speech per chat message, speech-to-text dictation, and jaw movement synchronised to speech.
- **Persistence**: "Lock" the current model state and camera; it is restored after a refresh (API keys and model choice are also remembered in `localStorage`; chat history is not persisted).
- **Responsive**: desktop (resizable sidebars) and mobile (collapsed explorer, floating chat, layer carousel).

---

## 2. Tech stack

| Concern | Technology (from `package.json`) |
|---|---|
| UI framework | React 19 (`react`, `react-dom` ^19.2) |
| Build tool | Vite 8 with `@vitejs/plugin-react` |
| 3D rendering | Three.js ^0.182, `@react-three/fiber` ^9, `@react-three/drei` ^10 |
| Icons | `lucide-react` |
| In-browser search | `@orama/orama` ^3 |
| AI | Google Gemini REST API (`x-goog-api-key` header), OpenAI REST API, Puter.js (`https://js.puter.com/v2/`, deferred) |
| Audio / voice | Web Audio API, Web Speech API (`speechSynthesis`, `SpeechRecognition`) |
| Lint | ESLint 10 + `react-hooks` + `react-refresh` |
| Hosting | GitHub Pages via GitHub Actions |

There is **no backend**. Everything runs in the browser; API keys are stored in `localStorage`.

---

## 3. Architecture

```mermaid
flowchart TD
    subgraph Browser
        UI[App.jsx<br/>state, chat, sidebar, dispatcher]
        Canvas[R3F Canvas]
        Model[Model.jsx<br/>GLB layers, materials, shaders, picking]
        Utils[modelUtils.js<br/>classifiers, phonics, template guard]
        Cam[CameraControls.jsx<br/>focus + slerp]
        Skel[SkeletonTraining.jsx]
        Clin[ClinicalSimulator.jsx]
        Audio[AudioService.js]
        AI[GeminiService.js<br/>RAG + provider routing + parser]
        Data[(Anatomy data modules)]
        Index[(file_index.json + .txt files)]
    end

    User((User)) --> UI
    UI --> Canvas --> Model
    Model --> Utils
    Cam --> Utils
    Canvas --> Cam
    UI --> Skel
    UI --> Clin
    UI --> Audio
    UI --> AI
    AI --> Index
    UI --> Data
    Model -- hover / click --> UI
    AI -- text, highlight, commands --> UI
    UI -- dispatch(action) --> Model
    AI --> OpenAI[(OpenAI API)]
    AI --> Gemini[(Gemini API)]
    AI --> Puter[(Puter.js AI)]
```

### The central idea: one state owner, one dispatcher

`App.jsx` owns the primary application state (active organ, highlighted organs, layer visibility and opacity, clipping planes, heartbeat/breathing, TMJ parameters, chat sessions, settings). Child components are controlled by props.

Everything that changes the scene—whether from a button, slider, slash command, tour step, or the AI—goes through the same handlers. AI commands are translated to actions and sent through `dispatch(action)`:

| Action type | Effect |
|---|---|
| `SELECT_ORGAN` | Select a mesh, auto-enable its layer, add a chat note, fill the input with `/Name`. |
| `HIGHLIGHT_ORGANS` | Highlight a list of meshes. |
| `ISOLATE_SYSTEM` | Show only one layer (`body`, `skeleton`, `cardiovascular`/`heart`, `nervous`, `visceral`, `muscular`, `muscular insertions`). |
| `SET_TRANSPARENCY` | Set a layer's opacity (0–1). |
| `SLICE_ANATOMY` | Enable/position the X, Y or Z clipping plane. |
| `SET_ARRHYTHMIA` | Set `none`, `tachycardia`, `bradycardia` or `v-fib`, show the heart and start the heartbeat. |
| `PLAY_PATHWAY` | Run a timed step sequence (`cardiac_cycle`, `cervical_nerve`, `swallowing_reflex`). |
| `RESET_CAMERA` | Clear selection/highlights/explosion. |

---

## 4. Project structure

```text
SOMA/
├── index.html                        # Vite entry; defers Puter.js; viewport allows zoom
├── vite.config.js                    # base via VITE_BASE or '/SOMA/' in prod, '/' in dev
├── eslint.config.js
├── package.json
├── LICENSE-DATA.md                   # Upstream BodyParts3D / Z-Anatomy CC BY-SA 2.1 JP terms
├── .github/workflows/
│   ├── ci.yml                        # lint + build on PR and push to main
│   └── deploy.yml                    # build + deploy to GitHub Pages on push to main
├── public/
│   ├── human_model.glb               #  3.8 MiB  body skin
│   ├── SkeletonJoints.glb            # 16.7 MiB  skeleton, joints, ligaments, teeth
│   ├── Cardiovascular_system.glb     # 49.7 MiB  arteries, veins, lymphatics
│   ├── Heart.glb                     #  5.7 MiB  detailed heart + valves (on-demand)
│   ├── Nervous_system.glb            # 31.7 MiB  brain, nerves, cord, sense organs
│   ├── Visceral_systems.glb          # 14.2 MiB  digestive, respiratory, urinary, endocrine, reproductive
│   ├── Muscular_system.glb           # 25.3 MiB  skeletal muscles, tendons, aponeuroses, bursae
│   ├── Muscular_insertions.glb       # 15.9 MiB  muscle origins & insertions
│   ├── favicon.svg
│   └── extracted_texts/              # RAG corpus (.txt) + file_index.json
│       └── 1.Licence                 # upstream data licence text
└── src/
    ├── main.jsx                      # mounts <App/> inside an inline error boundary
    ├── App.jsx                       # state owner, UI, chat, sidebar, settings, dispatcher
    ├── Model.jsx                     # loads GLBs, materials, shaders, hover/click, animations
    ├── modelUtils.js                 # shared classifiers, phonics, explosion offsets, template guard
    ├── CameraControls.jsx            # frames selected meshes, spherical slerp camera moves
    ├── GeminiService.js              # RAG retrieval, system prompt, provider routing, reply parsing
    ├── SkeletonTraining.jsx          # TMJ kinematics / mastication / phonics / TMD cases
    ├── ClinicalSimulator.jsx         # 3 fictional educational cases
    ├── AudioService.js               # synthesized S1/S2 heart sounds, click cue, master volume
    ├── AnatomicalOntology.js         # System → Region → Organ tree + Latin names (getOrganNode)
    ├── *AnatomyData.js (6)           # body, skeleton, cardio, heart, nervous, visceral records
    ├── MuscularAnatomyData.js        # muscular system records
    ├── MuscularInsertionsData.js     # muscular origins & insertions records
    ├── index.css, App.css            # global + breakpoint styles (mobile < 768px)
    ├── lib/                          # pure shared helpers
    │   ├── meshName.js               # ONE mesh-name normaliser (all layers)
    │   └── lockedState.js            # versioned soma_locked_state schema
    └── components/WebGLBoundary.jsx  # keeps GPU/WebGL failures inside the viewport
```

Design docs kept in the repo root: `heart.md` (heartbeat math), `glb.md` (nervous-system asset), `walkthrough.md` (historical development log), `SOMA_Code_Guide.md` (older code guide, partly outdated). Large export metadata (`SkeletonJoints_metadata.json`, etc.) and duplicate/unindexed text corpus files are not tracked in git; local copies live under the gitignored `_local/` folder.

---

## 5. How it is built (implementation guide)

### 5.1 Boot and loading

1. `index.html` defers Puter.js (`<script defer>`) and mounts `src/main.jsx`.
2. `main.jsx` wraps `<App/>` in `StrictMode` and an inline class `ErrorBoundary`. Its "Reset State & Reload" button removes `soma_locked_state` from `localStorage`, recovering from a corrupted saved view.
3. Layers are loaded on demand: `<GlbLayer>` mounts a `useGLTF` call only when its layer is enabled (or the Director asks for it). The body is a small eager load; the other seven GLBs (~160 MiB) no longer download on first paint.
4. `App.jsx` reads `useProgress()` from drei. A full-screen splash stays until the currently requested layers finish loading, then fades out (800 ms).

GLB URLs are built with `import.meta.env.BASE_URL`, so the same code works at `/` in dev and `/SOMA/` on GitHub Pages.

### 5.2 The 3D scene

- `<Canvas dpr={[1, 1.5]} gl={{ antialias: true, powerPreference: 'high-performance', localClippingEnabled: true }}>` with camera `fov 45`, starting at `z = 4.5` (desktop) or `5.5` (mobile), plus drei `OrbitControls`.
- **Lighting**: an ambient + hemisphere + three directional rig, and a `CameraLight` that keeps three lights following the camera. No shadows are cast.
- **`Model`** renders one `<group scale={1.4} position={[0,-1.2,0]}>` containing the anatomical scenes, each shown or hidden by its `show*` flag. Each layer's GLB is fetched only when that layer is first shown; once loaded it stays cached and can be toggled instantly.
- **Turntable**: the group rotates slowly (`0.15 rad/s`) until an organ is selected or layers are exploded.
- **Body skin** uses a custom Fresnel `ShaderMaterial` (rim-lit glass, opacity = body layer opacity, default `0.15`).
- **Per-frame / effect material pass**: updates colour, opacity, transparency, depth-write, and clipping per mesh depending on selection, hover, highlight, or disabled subsystem.

### 5.3 Mesh names → data

Every mesh in the GLBs carries an anatomical name. Regions in the body skin follow `System.Region.side.index`, for example `Head.Frontal region.l.001`. Other layers use plain TA-style names, for example `Left ventricle`. Numeric suffixes (`.001`), helper suffixes (`.g`, `.j`, `.t`), system prefixes, and left/right markers are stripped when matching meshes to database records.

### 5.4 Picking: hover and click

Pointer events are handled **once on the root group** of `Model` (and separately on `HeartPrimitive`):

- `onPointerMove` / `onClick` read `e.object`, skip hidden meshes or disabled nervous/visceral subsystems, call `e.stopPropagation()`, and report the mesh name upward.
- Non-interactive helper meshes and hidden layers have `raycast` disabled.
- The hovered mesh highlights in **sky blue `#0ea5e9`**.

### 5.5 Camera framing

`CameraControls.jsx` reacts to `activeOrgan` / `highlightedOrgans`:

1. Finds matching meshes in the scene (retrying up to ~300 frames while models load).
2. Computes a combined `Box3` (accounting for layer-explosion offsets) → centre and distance from FOV.
3. Animates over **1.0 s** with **cubic ease-in-out** using spherical quaternion **slerp**, then applies exponential smoothing (`1 − e^(−10·dt)`).

### 5.6 Chat and the AI pipeline

```text
user text
   │
   ▼
findMatchingRegions()  ── match in local data? ──► yes: select/highlight + (list + tour button) — no AI call
   │ no
   ▼
isPending = true
   │
   ├─ OpenAI key set  ─► direct OpenAI chat completions (gpt-4o / gpt-4o-mini)
   ├─ no Gemini key   ─► Puter.js  (keyless; prompts for Puter sign-in)
   └─ Gemini key set  ─► direct Gemini generateContent (x-goog-api-key header)
   │
   ▼  (each route: guarded system prompt + RAG context + last 20 messages + selected-organ context)
parseAiResponse()  →  { text, highlight, animation, commands }
   │
   ├─ executeAICommands()  parse [COMMANDS]…[/COMMANDS] JSON → dispatch()
   ├─ optional TTS read-aloud
   ├─ [Highlight: Name] → resolve → handleSelectOrgan()
   └─ [animate: blood|heart|pulse|flow] → show heart + start heartbeat
   │
   ▼ on any error: show provider-specific error and run triggerOfflineSearch()
```

**Provider routing** (`askGeminiTutor` in `GeminiService.js`):

| Priority | Condition | Route | Model |
|---|---|---|---|
| 1 | OpenAI key saved | `https://api.openai.com/v1/chat/completions` | Selected `gpt-*` / `openai/*` model (default `gpt-4o-mini`) |
| 2 | no Gemini key | `window.puter.ai.chat(...)` after `puter.auth` sign-in | Selected model (default `google/gemini-2.5-flash`) |
| 3 | Gemini key saved | `generativelanguage.googleapis.com … :generateContent` (via `x-goog-api-key` header) | Selected `google/*` model (default `gemini-2.5-flash`) |

**Safety guard rails**: the system prompt instructs the tutor that SOMA is strictly educational, refuses personal diagnosis or treatment advice, and advises consulting a qualified healthcare professional.

### 5.7 Retrieval-augmented generation (RAG)

In `retrieveAnatomicalContext()`:

1. Skips greetings and very short queries.
2. Loads `${BASE_URL}extracted_texts/file_index.json` once, filtering out non-anatomy index keys (`translations`, `obj_list`, `sheet_input`, `sheet_output`, `text_list`).
3. Compiles anatomical keywords; skips retrieval if the query has none and is not a slash command.
4. Indexes entries with Orama (`insertMultiple`) and searches `key` + `displayName` (`limit: 5`, `tolerance: 1`), with a regex fallback.
5. Fetches matched `.txt` files, scores paragraphs, keeps the top positive-scoring paragraphs capped at 3,500 characters, and injects them under `### ANATOMICAL DATABASE CONTEXT`.

### 5.8 Layers, opacity, clipping and explosion

- **Layer opacity** (`layerOpacities`): per-layer sliders for all 8 layers.
- **Multi-planar clipping**: X (sagittal), Y (axial) and Z (coronal) `THREE.Plane`s, with `localClippingEnabled: true` on the WebGL renderer.
- **Subsystem filters**: nervous (6 subsystems) and visceral (5 subsystems) have checkboxes; muscular structures are grouped by region.
- **Layer explosion**: nervous-system meshes lerp to per-subsystem offsets (`getLayerExplosionOffset`); whole layers spread along X (or become a carousel on mobile).

### 5.9 Heartbeat (GPU) & Arrhythmia

`HeartPrimitive` injects GLSL into `MeshStandardMaterial.onBeforeCompile` (`#include <begin_vertex>`). The phase `φ` drives atrial systole, ventricular systole, diastole, and valve rebound oscillations. `enableArrhythmia` modulates the animation:
- `tachycardia`: elevated rate (≥130 BPM)
- `bradycardia`: slowed rate (≤45 BPM)
- `v-fib`: irregular high-frequency quiver across atria and ventricles

Heart sounds (S1/S2) are synthesized in `AudioService.js` via Web Audio API.

### 5.10 Skeleton Training (TMJ studio) & Clinical Simulator

- **Skeleton Training** (`SkeletonTraining.jsx`) drives `skeletonTrainingState` (`openingMm`, `protrusionMm`, `lateralMm`) across 4 tabs (Kinematics Explorer, Chewing & Mastication, Speech & Phonics, Clinical TMD Disorders).
- **Clinical Simulator** (`ClinicalSimulator.jsx`) presents 3 fictional educational cases; wrong clicks deduct 25 points (floor 20) and 3 misses reveal the target structure.

### 5.11 Voice & Persistence

- **Voice**: per-message Listen/Stop buttons strip markdown/tags and use `speechSynthesis` with synchronised jaw animation; dictation uses `SpeechRecognition` (with an inline notice if unsupported).
- **Persistence** (`localStorage`): `soma_gemini_api_key`, `soma_openai_api_key`, `soma_selected_model`, and `soma_locked_state`. Chat history is kept in React state and resets on refresh.

---

## 6. Asset pipeline (Blender → GLB)

The models derive from the open Z-Anatomy / BodyParts3D datasets and are prepared in Blender, then exported to GLB into `public/`.

1. **Clean up**: hide or delete helper objects ending in `.g`, `.j`, `.t` and relationship lines.
2. **Bake transforms**: unparent objects while keeping world transforms.
3. **Rename**: remove `.001`-style suffixes; follow `System.Region.side.index` for body regions.
4. **Materials**: use a direct **Principled BSDF** with biological colours (see [`glb.md`](glb.md)).
5. **Export** to GLB with glTF materials into `public/`.

---

## 7. Getting started

### Prerequisites

- Node.js 20 or newer (CI uses Node 20)
- npm
- A modern browser with WebGL 2

### Install and run

```bash
git clone https://github.com/manjunath-27-idea/SOMA.git
cd SOMA
npm ci
npm run dev        # http://localhost:5173
```

### Other scripts

```bash
npm run build      # production build into dist/ (base path /SOMA/)
npm run preview    # serve the production build locally
npm run lint       # ESLint
```

### Deploy

- Pull requests and pushes to `main` run `.github/workflows/ci.yml` (`npm ci`, `npm run lint`, `npm run build`).
- Pushes to `main` also run `.github/workflows/deploy.yml` to publish `dist/` to GitHub Pages.
- Override the base path via `VITE_BASE` if deploying elsewhere.

---

## 8. Configuration

| Setting | Where | Notes |
|---|---|---|
| Gemini API key | Settings (gear icon) | Stored in `localStorage`; sent via `x-goog-api-key` header. |
| OpenAI API key | Settings (gear icon) | Stored in `localStorage`; when set, the OpenAI route is used first. |
| Preferred model | Settings | Gemini 2.5 Flash (default), 2.5 Pro, 1.5 Flash; GPT-4o, GPT-4o mini. |
| Puter profile | Settings | Connect/Disconnect; used when no Gemini or OpenAI key is set. |
| Production base path | `vite.config.js` | `VITE_BASE` env var or `/SOMA/` in production. |
| Layer loading | `Model.jsx` | `<GlbLayer>` (one per layer, mounted on demand). |

---

## 9. Using SOMA

- **Slash commands**: `/Head`, `/Epigastric Region`, `/Mandible`, `/Heart`, or plain questions like *"What does the left atrium do?"*.
- **Spatial commands**: *"Isolate the nervous system and make the skin transparent."*, *"Slice the body along the coronal plane."*, *"Play the swallowing reflex."*, *"Highlight both kidneys."*
- **Controls**: drag to orbit, scroll/pinch to zoom, click to select, **Reset** to clear selection, **Layers** to explode, **Lock** to save the current view, **Scissors** for clipping, mic for dictation, speaker icon to hear a message.

---

## 10. Extending SOMA

1. **Add a 3D layer**: place the GLB in `public/`, add a `<GlbLayer>` entry in `Model.jsx`, add its `*AnatomyData.js`, and wire visibility/opacity/selection into `App.jsx` and `modelUtils.js` (plus `LAYERS` in `tools/build-mesh-manifest.mjs`, then run `npm run manifest`).
2. **Add RAG knowledge**: add `.txt` files under `public/extracted_texts/` and register them in `file_index.json` (the corpus is flat at the folder root; only indexed files are served to the browser).
3. **Add an AI command**: document it in `[COMMANDS_PROTOCOL]` (`GeminiService.js`), map it in `executeAICommands()`, and handle it in `dispatch()` (`App.jsx`).
4. **Add a clinical case**: append to `simulatorCases` in `src/clinicalCases.js`. `tests/architecture.test.mjs` checks that its `targetNode` exists in `mesh_manifest.json`.

---

## 11. Known issues & technical debt

- **Asset payload**: the eight GLBs in `public/` total ~163 MiB uncompressed (no Draco/Meshopt). Layers now load on demand, but compressing them with `gltfpack`/`gltf-transform` would still substantially improve first-use time and mobile memory.
- **Templated dataset text**: several `*AnatomyData.js` modules repeat generic `function` and `clinical` strings across many entries. Offline lookup (`isGenericTemplateText` in `src/modelUtils.js`) now hides those boilerplate strings instead of presenting them as unique clinical notes, but the underlying data files have not yet been regenerated per structure.
- **Large components**: `App.jsx` (~4,200 lines) and `Model.jsx` (~3,350 lines) should be further split into feature components, hooks, and per-layer modules.
- **Browser-side keys**: API keys live in `localStorage` for personal use; a small proxy server is recommended for any public deployment with shared keys.
- **No browser E2E tests**: unit tests (`npm test`) cover Director timing/validation, mesh-name normalisation, `soma_locked_state` migration, and manifest/clinical-target contracts, but camera framing, clipping sliders, and TTS timing still need Playwright smoke tests.

---

## 12. Roadmap

- [x] 8-layer 3D anatomical atlas (including muscular system & insertions)
- [x] TMJ kinematics, phonics, and clinical TMD cases
- [x] Single-pass raycasting with unified hover highlight (`#0ea5e9`)
- [x] Per-message read-aloud and speech-to-text dictation
- [x] Local RAG over anatomy documents + AI safety guard rails
- [x] CI workflow (`npm test` + `lint` + `build` on PRs and pushes to `main`)
- [x] Lazy-load anatomical layers on demand
- [ ] Compress GLBs (Meshopt/Draco)
- [ ] Replace templated `*AnatomyData.js` entries with per-structure descriptions
- [ ] Split `App.jsx` and `Model.jsx` into smaller modules and add Playwright tests
- [ ] Backend proxy for API keys

---

## 13. Credits & licensing

- **Anatomical models and text corpus**: derived from [Z-Anatomy](https://www.z-anatomy.com/), which builds on **BodyParts3D** (© The Database Center for Life Science, licensed under **CC Attribution-Share Alike 2.1 Japan**). See [`LICENSE-DATA.md`](LICENSE-DATA.md) and [`public/extracted_texts/1.Licence`](public/extracted_texts/1.Licence).
- **Source code**: this repository does **not** grant an MIT license. All original application source code remains copyright of the repository author(s) unless an explicit code license is added.
- **Libraries**: React, Three.js, React Three Fiber, drei, Vite, Orama, Lucide, Puter.js.

Built by [manjunath-27-idea](https://github.com/manjunath-27-idea).
