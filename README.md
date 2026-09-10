# SOMA

### *The Real-Time AI-Driven Anatomical Digital Twin*

<div align="center">

![SOMA Logo](https://img.shields.io/badge/SOMA-v2.0-0ea5e9?style=for-the-badge&logo=three.js&logoColor=white)
![React](https://img.shields.io/badge/React_18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Three.js](https://img.shields.io/badge/Three.js-black?style=for-the-badge&logo=three.js&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![WebGL](https://img.shields.io/badge/WebGL-990000?style=for-the-badge&logo=webgl&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)

> **"Bridging Medical Precision with Artificial Intelligence & Real-Time Biomechanical Simulation."**

[Explore Live Demo](https://manjunath-27-idea.github.io/SOMA/) • [GitHub Repository](https://github.com/manjunath-27-idea/SOMA) • [Core Features](#-core-features) • [Technical Architecture](#-technical-architecture)

</div>

---

## 📖 What is SOMA?

SOMA (Greek for *"Body"*) is an interactive, web-based medical education platform and real-time anatomical digital twin that bridges the gap between complex anatomical data and natural language learning. It features a high-fidelity, 256-mesh 3D human model integrated with a "Spatial AI" brain.

Unlike static 3D models or text-based medical bots, SOMA synchronizes human-like conversation with real-time 3D manipulation. When the AI explains a biological process, the model reacts—zooming into specific organs, peeling back layers of tissue, and highlighting structures precisely at the moment they are mentioned.

---

## 🚀 What We Have Built & Where We Are Now

SOMA has evolved from an initial concept into a full-scale medical intelligence workstation featuring:

```
                      ┌───────────────────────────────────────────────┐
                      │              SOMA DIGITAL TWIN                │
                      └──────────────────────┬────────────────────────┘
                                             │
      ┌──────────────────┬───────────────────┼───────────────────┬──────────────────┐
      ▼                  ▼                   ▼                   ▼                  ▼
┌───────────┐      ┌───────────┐       ┌───────────┐       ┌───────────┐      ┌───────────┐
│ 3D Spatial│      │ Biomechan.│       │ Speech &  │       │ GPU Shader│      │ Spatial AI│
│   Atlas   │      │Kinematics │       │  Phonics  │       │Physiology │      │ Assistant │
│(256 Meshes│      │  Engine   │       │  Studio   │       │(Heart/Flow│      │(Gemini/   │
│ Complete) │      │(TMJ/Jaw)  │       │(TTS/Audio)│       │ Breathing)│      │  Puter)   │
└───────────┘      └───────────┘       └───────────┘       └───────────┘      └───────────┘
```

---

## 🌟 Core Features

* **AI-Spatial Synchronization:** Integrated with the Google Gemini API (with OpenAI/GPT-4o and Puter.js fallbacks). SOMA parses the AI's natural language responses in real-time, extracting anatomical coordinates to trigger smooth camera zooms, focus targets, and highlighted glows.
* **Multi-System Biological Atlas:** Structured 3D hierarchies representing:
  * **Skeletal System & Joints** (`SkeletonJoints.glb`)
  * **Body Skin Surface Atlas (256 Meshes Complete)** (`human_model.glb`)
  * **Muscular & Cardiovascular System** (`Cardiovascular_system.glb`)
  * **High-Definition Heart & Valves** (`Heart.glb`)
  * **Nervous System & Sense Organs** (`Nervous_system.glb`)
  * **Visceral Systems (Digestive, Respiratory, Urinary, Endocrine)** (`Visceral_systems.glb`)
* **🦴 Skeleton Kinematics & TMJ Training Studio (`src/SkeletonTraining.jsx`):**
  * **Temporomandibular Joint (TMJ) Kinematics:** Full 3-axis biomechanical control over mandibular depression/elevation ($0^\circ \text{--} 28^\circ$), anterior protrusion ($0\text{--}6\text{mm}$), retrusion, and lateral grinding excursion.
  * **Interactive Speech Simulator:** Real-time jaw cadence engine generating rhythmic speech articulation curves and syllable stress cycles.
  * **Letter & Phonics Studio:** Complete phonemic catalog (vowels, bilabials, labiodentals, dentals, velars, glottals) with phonetic descriptions, viseme shape preview, and audible Web Speech API pronunciation.
  * **Continuous Anatomical Sentence Pronunciation:** Automated speech synthesis that continuously articulates full sentences with synchronized mandibular and lip movement.
  * **Motion Recording & Trajectory Playback:** Record multi-parameter kinematic trajectories, loop playback in real time, and inspect bone angle vectors.
* **👤 100% Complete Z-Anatomy Body Skin & Biomechanical Elasticity:**
  * **256 Verified Regional Skin Meshes:** Authentic anatomical surface mesh with zero geometry cut-outs, missing triangles, or holes.
  * **Procedural Facial Elasticity:** Lower facial tissues (mental chin, oral lips, mentolabial sulcus, buccal cheeks, submandibular triangle) deform elastically in sync with bone motion.
  * **Volume-Preserving Cushioning:** Outward $+Y/+Z$ tissue compensation prevents moving teeth or mandibular bone from piercing or clipping through the skin.
  * **Pulmonary Breathing Dynamics:** Pectoral and thoracic skin smoothly expands anteriorly and laterally synchronized with respiratory ventilation.
* **🖱️ Universal Unified Raycasting & Deep Sky Blue Glow (`#0ea5e9`):**
  * **Single-Pass Root Raycasting:** Unified pointer handling across all loaded anatomical systems without conflict or cancellation.
  * **Vibrant Deep Sky Blue Glow:** Immediate visual feedback highlighting hovered bones, organs, vessels, and skin regions.
  * **Smooth Spherical Camera Zoom (Cubic Easing):** Clicking any anatomical structure computes its exact 3D bounding volume and smoothly frames the camera directly onto that organ.
* **🔊 Per-Message Audio Synthesis & Listen Controls:**
  * **Individual Message Read-Aloud:** Every chat bubble (including the initial welcome guide) features dedicated **🔊 Listen / ⏹️ Stop** toggle buttons.
  * **Visual Speech State Feedback:** Real-time speaker pulse animations indicate which message is actively being pronounced.
* **Dynamic X-Ray & Peel-Back Vision:** Dynamic material manipulation allows the rendering engine to hide or make muscle/bone layers transparent, exposing deep internal organs when referenced by the AI.
* **GPU-Accelerated Heartbeat Animation:** Conceptual cardiac cycles (atrial contraction, ventricular contraction, and valve closure rebounds) are animated in real-time directly on the GPU using custom vertex shaders.
* **Selection-to-Input Sync:** Clicking any organ in the 3D viewport or browsing the anatomical hierarchy sidebar automatically focuses the region, highlights it, and populates the chat box with its corresponding slash command.
* **Contextual Command Palette:** Support for slash commands (e.g., `/head`, `/abdomen`, `/Epigastric Region`) to trigger automated zooming, side-matching, and orbital rotations.
* **🫁 Multi-Planar Volumetric Sectioning (MPR):** Interactive sagittal ($X$), coronal ($Z$), and axial ($Y$) clipping planes allow peeling through solid anatomy to inspect internal pathology.
* **🧠 Stratified Layer Explosion & Mobile Carousel:** 3D exploded layout for desktop and touch carousel mode for mobile.

---

## 🛠️ Technical Architecture

SOMA is built on a modular, decoupled architecture consisting of the following key pillars:

### 1. 3D Graphics & Render Pipeline
* **React Three Fiber (R3F) & Drei:** A React wrapper for Three.js. It handles the WebGL scene graph, camera setups, lights, and rendering cycles.
* **On-Demand Lazy Loading:** Model components (e.g. Visceral, Nervous, Cardio) are lazy-loaded dynamically using R3F's `<Suspense>` boundary only when enabled in the Explorer Sidebar. This minimizes initial payload size and paint latency.
* **Preloading:** The base anatomy skeleton model (`SkeletonJoints.glb`) is pre-loaded via `useGLTF.preload` to render the initial frame instantly.

### 2. GPU-Accelerated Heartbeat Shaders
* **Vertex Shader Deformations:** Instead of animating mesh shapes on the CPU, SOMA injects GLSL code directly into standard Three.js materials via `onBeforeCompile`.
* **uniform Time Synced:** An atrial/ventricular contraction curve deforms the heart vertices along their normals in real-time, synchronized with the heartbeat frequency (BPM) parameter.

### 3. Layout and Resizing System
* **Dynamic Sidebar Resizing:** Custom React hooks listen to drag events on left and right resize borders. Sidebars support adjustable limits (`MIN_WIDTH`, `MAX_WIDTH`) and transition overrides to prevent lag during dragging.
* **Desktop vs. Mobile Viewports:** 
  * **Desktop:** Displays sidebars side-by-side with resizable bounds and syncs Top Navigation headers.
  * **Mobile:** Collapses the right sidebar by default. The chat box floats at `bottom: 70px` (avoiding mobile browser address bars) and overlays a center-aligned minimal region information HUD.

### 4. 3D Exploded View & Carousel
* **Desktop exploded layout:** Translates active systems horizontally along the X-axis. Spacing factor calculates dynamically based on R3F's `viewport.width` to fit all components cleanly on screen without clipping.
* **Mobile exploded layout:** Arranges layers into a virtual horizontal sliding carousel. Uses vertically-centered, frameless edge arrow button overlays (`ChevronLeft`, `ChevronRight`) allowing users to cycle through systems one-by-one, with active layer info rendered inside the top-left HUD.

### 5. Generative AI Cognitive Layer
* **Puter.js & Gemini API Integration:** Integrates Puter's keyless AI backend and direct Gemini endpoints to query advanced medical LLMs on the cloud.
* **Contextual Parsing:** Translates natural language responses, matching them against coordinate indices and slash commands to trigger animations and camera zooms in lockstep.
* **Credentials Manager:** Offers a dual-fallback setup allowing users to use either their linked Puter Profile or input their custom Gemini API key.

---

## 🌐 CDN Asset Delivery

To optimize loading times (especially on mobile devices) and reduce bandwidth consumption on the hosting server, SOMA loads its large 3D models (`SkeletonJoints.glb`, `human_model.glb`, `Cardiovascular_system.glb`, `Nervous_system.glb`, `Visceral_systems.glb`, `Heart.glb`) via a Content Delivery Network (CDN).

* **CDN Provider:** [jsDelivr](https://www.jsdelivr.com/) (cached globally at edge servers with low-latency delivery).
* **Base CDN URL:** `https://cdn.jsdelivr.net/gh/manjunath-27-idea/SOMA@main/public`
* **Local Fallback:** Development assets are kept in the `/public` folder and can be loaded locally by editing the `GLB_CDN_URL` prefix inside [src/Model.jsx](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/Model.jsx).

---

## 📦 Installation & Setup

1. **Install Dependencies:**
   ```bash
   npm install
   ```
2. **Run in Development Mode:**
   ```bash
   npm run dev
   ```
3. **Build for Production:**
   ```bash
   npm run build
   ```
4. **Preview Production Build:**
   ```bash
   npm run preview
   ```

---

## 🔍 Slash Command Examples

* `/Head` — Automatically focuses and frames the cranial region.
* `/Neck` — Zooms into the cervical vertebrae and neck musculature.
* `/Epigastric Region` — Focuses and highlights abdominal regions.
* `/Mandible` — Lower jaw, temporomandibular joint, and chin.
* `/Heart` — High-definition cardiac chambers, aorta, and coronary vessels.
* `/Brain` — Cerebral hemispheres, cerebellum, and brainstem.
* `/Lungs` — Right and left pulmonary lobes, trachea, and bronchi.
* `/Left Epigastric Region, Left Umbilical Region` — Highlights multiple specific structures simultaneously.

---

## 🎯 Mission Statement

The goal of Project SOMA is to democratize medical knowledge. By turning a complex 3D human atlas into a conversational partner, we make the study of human biology intuitive, accessible, and interactive for students, medical professionals, and curious minds alike.

---

## 🗺️ Roadmap: What We Are Building Next

- [x] Complete 256-mesh Z-Anatomy body skin verification
- [x] Biomechanical mandibular kinematics & phonics voice studio
- [x] Universal single-pass raycasting & deep sky blue hover highlights
- [x] Dedicated per-message listen/read-aloud buttons
- [ ] **Multimodal Voice-to-Voice AI:** Real-time conversational microphone input with lip-sync visemes.
- [ ] **Clinical Pathology Simulator:** 3D visualization of fractures, ischemic strokes, atherosclerosis, and tumors.
- [ ] **Surgical Pathway Guide:** Step-by-step procedural simulation with interactive instrument placement.
- [ ] **VR / AR Spatial Computing:** WebXR integration for Apple Vision Pro, Meta Quest, and spatial medical headsets.

---

## 📄 License & Attribution

* **License:** MIT License. Free for educational, research, and non-commercial medical exploration.
* **Anatomical Data:** Built with anatomical references adapted from the open-source **Z-Anatomy** project.

<div align="center">

**Developed with ❤️ by [manjunath-27-idea](https://github.com/manjunath-27-idea)**

</div>
