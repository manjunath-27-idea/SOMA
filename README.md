# SOMA

### *The Real-Time AI-Driven Anatomical Digital Twin*

> **"Bridging Medical Precision with Artificial Intelligence."**

SOMA (Greek for "Body") is an interactive, web-based medical education platform that bridges the gap between complex anatomical data and natural language learning. It features a high-fidelity, 228-mesh 3D human model integrated with a "Spatial AI" brain.

Unlike static 3D models or text-based medical bots, SOMA synchronizes human-like conversation with real-time 3D manipulation. When the AI explains a biological process, the model reacts—zooming into specific organs, peeling back layers of tissue, and highlighting structures precisely at the moment they are mentioned.

---

## 🌟 Core Features

* **AI-Spatial Synchronization:** Integrated with the Google Gemini API (with OpenAI/GPT-4o fallback). SOMA parses the AI's natural language responses in real-time, extracting anatomical coordinates to trigger smooth camera zooms, focus targets, and highlighted glows.
* **Multi-System Biological Atlas:** Structured 3D hierarchies representing:
  * **Skeletal System** (`Skeleton.glb`)
  * **Muscular/Cardiovascular System** (`Cardio.glb`)
  * **High-Definition Heart** (`Heart.glb`)
  * **Nervous System & Sense Organs** (`Nervous_system.glb`)
* **Dynamic X-Ray & Peel-Back Vision:** Dynamic material manipulation allows the rendering engine to hide or make muscle/bone layers transparent, exposing deep internal organs when referenced by the AI.
* **GPU-Accelerated Heartbeat Animation:** Conceptual cardiac cycles (atrial contraction, ventricular contraction, and valve closure rebounds) are animated in real-time directly on the GPU using custom vertex shaders.
* **Selection-to-Input Sync:** Clicking any organ in the 3D viewport or browsing the anatomical hierarchy sidebar automatically focuses the region, highlights it, and populates the chat box with its corresponding slash command.
* **Contextual Command Palette:** Support for slash commands (e.g., `/head`, `/abdomen`, `/Epigastric Region`) to trigger automated zooming, side-matching, and orbital rotations.

---

## 🛠️ Technical Architecture

* **3D Render Engine:** Built on **React Three Fiber (R3F)** and **Three.js** for hardware-accelerated 3D graphics directly in the browser.
* **AI Cognitive Layer:** Contextual medical prompting using custom system prompts and real-time streaming parser.
* **Custom GLSL Shader Pipeline:** To achieve smooth, lag-free deformations like the heartbeat, SOMA overrides default Three.js materials via `onBeforeCompile`, deforming vertices in local heart-space with custom uniform parameters.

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

---

## 🔍 Slash Command Examples

* `/Head` — Automatically focuses and frames the cranial region.
* `/Neck` — Zooms into the cervical vertebrae and neck musculature.
* `/Epigastric Region` — Focuses and highlights abdominal regions.
* `/Left Epigastric Region, Left Umbilical Region` — Highlights multiple specific structures simultaneously.

---

## 🎯 Mission Statement

The goal of Project SOMA is to democratize medical knowledge. By turning a complex 3D human atlas into a conversational partner, we make the study of human biology intuitive, accessible, and interactive for students, medical professionals, and curious minds alike.

---

## 🌐 CDN Asset Delivery

To optimize loading times (especially on mobile devices) and reduce bandwidth consumption on the hosting server, SOMA loads its large 3D models (`SkeletonJoints.glb`, `human_model.glb`, `Cardiovascular_system.glb`, `Nervous_system.glb`, `Visceral_systems.glb`, `Heart.glb`) via a Content Delivery Network (CDN).

* **CDN Provider:** [jsDelivr](https://www.jsdelivr.com/) (cached globally at edge servers with low-latency delivery).
* **Base CDN URL:** `https://cdn.jsdelivr.net/gh/manjunath-27-idea/SOMA@main/public`
* **Local Fallback:** Development assets are kept in the `/public` folder and can be loaded locally by editing the `GLB_CDN_URL` prefix inside [src/Model.jsx](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/Model.jsx).

---

## 🏗️ Technical Architecture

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
* **Puter.js Integration:** Integrates Puter's keyless AI backend to query Gemini models on the cloud.
* **Contextual Parsing:** Translates natural language responses, matching them against coordinate indices and slash commands to trigger animations and camera zooms in lockstep.
* **Credentials Manager:** Offers a dual-fallback setup allowing users to use either their linked Puter Profile or input their custom Gemini API key.
