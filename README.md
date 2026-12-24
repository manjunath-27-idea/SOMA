# SOMA — Spatial AI Anatomy Atlas

**An interactive 3D human anatomy atlas in the browser, with an educational AI tutor that highlights structures, moves the camera, and drives the model while it explains.**

[Live demo](https://manjunath-27-idea.github.io/SOMA/) · [Repository](https://github.com/manjunath-27-idea/SOMA)

> **Educational use only.** SOMA is not a medical device or diagnostic service. AI responses may contain inaccuracies and are not medical advice.

## What SOMA does

SOMA (Greek *sóma*, "body") is an open-source, browser-based anatomy explorer built with React and Three.js. It loads eight anatomical 3D layers, maps meshes to local anatomy records, and lets a Puter-hosted language model control the scene while it teaches.

- **Eight 3D layers:** body skin, skeleton and joints, cardiovascular, detailed heart, nervous system, visceral organs, muscular system, and muscle origins/insertions.
- **AI tutor + Director:** replies highlight structures, frame the camera, isolate systems, slice the body, and play narrated 3D scripts. Puter sign-in is optional; a local offline lookup works without it.
- **Physiology:** GPU heartbeat, arrhythmias, lung breathing, blood-flow cells that oxygenate across the pulmonary loop, and synthesized S1/S2 sounds.
- **Workspaces:** Explorer, a TMJ Skeleton Training studio, and a scored Clinical Simulator.
- **RAG answers:** a browser-side Orama index retrieves relevant paragraphs from an anatomy corpus and adds them to the tutor prompt.
- **Accessible, responsive UI:** desktop and mobile layouts, voice input/output, state locking, clipping planes, and layer explosion.

## Quick start

Requires Node.js 20+ and a WebGL 2 browser.

```bash
git clone https://github.com/manjunath-27-idea/SOMA.git
cd SOMA
npm ci
npm run dev        # http://localhost:5173
npm test           # unit and data-contract tests
npm run lint
npm run build      # production build in dist/ (base path /SOMA/)
npm run preview
```

Pushes to `main` run tests, lint, build, and deploy to GitHub Pages through `.github/workflows/`. Override the production base path with `VITE_BASE` and the canonical site URL used by metadata, sitemap, robots.txt, and llms.txt with `VITE_SITE_URL`.

## Tech stack

React 19, Vite 8, Three.js, React Three Fiber, drei, Zustand, Orama, Lucide, and Puter.js. There is no backend: application code, compressed GLB models, atlas data, and reference texts are static files served by GitHub Pages.

## Project layout

```text
src/          React app, 3D model, AI/Director, stores, pure helpers
public/       GLBs, compiled atlas, RAG corpus, manifest, icons, sitemap
content/      Raw and reviewed anatomy source records
tools/        Deterministic asset/data generators and duplicate report
tests/        Node tests for Director, mesh names, state, atlas contracts
docs/         Architecture, shader/asset notes, history, refactoring guide
```

## Where to go next

- [Architecture](docs/architecture.md) — runtime flow, data pipeline, and extension points.
- [Heart shader notes](docs/heart.md) and [nervous-system GLB notes](docs/glb.md).
- [Refactoring guide](docs/refactoring.md) and [documentation index](docs/README.md).
- [Contributing](CONTRIBUTING.md), [security policy](SECURITY.md), and [code of conduct](CODE_OF_CONDUCT.md).

## Privacy and safety

AI is provided through Puter.js, loaded lazily when you open settings or use the tutor. SOMA does not ship or store provider API keys; prompts are sent directly from your browser to Puter after you sign in. The system prompt refuses personal diagnosis and directs health questions to qualified professionals.

## Licensing

- **Source code:** [MIT License](LICENSE).
- **3D models and text corpus:** derived from [Z-Anatomy](https://www.z-anatomy.com/) and BodyParts3D, licensed under CC BY-SA 2.1 JP. See [LICENSE-DATA.md](LICENSE-DATA.md) and [`public/extracted_texts/1.Licence`](public/extracted_texts/1.Licence).

Built by [manjunath-27-idea](https://github.com/manjunath-27-idea).
