# SOMA: The Real-Time AI-Driven Anatomical Digital Twin 🧬 👤 🧠

<div align="center">

![SOMA Logo](https://img.shields.io/badge/SOMA-v2.0-0ea5e9?style=for-the-badge&logo=three.js&logoColor=white)
![React](https://img.shields.io/badge/React_18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Three.js](https://img.shields.io/badge/Three.js-black?style=for-the-badge&logo=three.js&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![WebGL](https://img.shields.io/badge/WebGL-990000?style=for-the-badge&logo=webgl&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)

**"Bridging Medical Precision with Real-Time Spatial AI & Biomechanical Simulation."**

[Explore Live Demo](http://localhost:5173/) • [GitHub Repository](https://github.com/manjunath-27-idea/SOMA) • [Documentation](#-core-features)

</div>

---

## 📖 What is SOMA?

**SOMA** (Greek for *"Body"*) is an interactive, web-based anatomical digital twin and medical education platform. It unites complete 3D human anatomy with real-time **Spatial AI**, **Biomechanical Kinematics**, **GPU Shader Physiology**, and **Conversational Voice Intelligence**.

Unlike static 3D models or disconnected text chatbots, SOMA creates a closed-loop interactive human twin: when the AI explains a medical concept, the 3D body reacts dynamically—zooming into micro-structures, articulating bones and mandibular joints, pulsating cardiovascular blood flow, deforming facial tissue elastically, and peeling back anatomical layers in real time.

---

## 🚀 What We Have Built & Where We Are Now

SOMA has evolved into a comprehensive medical intelligence workstation featuring:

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

## 🌟 Core Features & Capabilities

### 1. 🦴 Skeleton Kinematics & TMJ Training Studio (`src/SkeletonTraining.jsx`)
* **Temporomandibular Joint (TMJ) Kinematics:** Full 3-axis biomechanical control over mandibular depression/elevation ($0^\circ \text{--} 28^\circ$), anterior protrusion ($0\text{--}6\text{mm}$), retrusion, and lateral grinding excursion.
* **Interactive Speech Simulator:** Real-time jaw cadence engine generating rhythmic speech articulation curves and syllable stress cycles.
* **Letter & Phonics Studio:** Complete phonemic catalog (vowels, bilabials, labiodentals, dentals, velars, glottals) with phonetic descriptions, viseme shape preview, and audible Web Speech API pronunciation.
* **Continuous Anatomical Sentence Pronunciation:** Automated speech synthesis that continuously articulates full sentences with synchronized mandibular and lip movement.
* **Motion Recording & Trajectory Playback:** Record multi-parameter kinematic trajectories, loop playback in real time, and inspect bone angle vectors.

### 2. 👤 100% Complete Z-Anatomy Body Skin & Biomechanical Elasticity
* **256 Complete Anatomical Skin Regions:** Restored and verified authentic Z-Anatomy surface mesh with zero geometry cut-outs, missing triangles, or holes.
* **Procedural Facial Elasticity:** Lower facial tissues (mental chin, oral lips, mentolabial sulcus, buccal cheeks, submandibular triangle) deform elastically in sync with bone motion.
* **Volume-Preserving Cushioning:** Outward $+Y/+Z$ tissue compensation prevents moving teeth or mandibular bone from piercing or clipping through the skin.
* **Pulmonary Breathing Dynamics:** Pectoral and thoracic skin smoothly expands anteriorly and laterally synchronized with respiratory ventilation.

### 3. 🖱️ Universal Unified Raycasting & Deep Sky Blue Hover
* **Single-Pass Root Raycasting:** Unified pointer handling across all loaded anatomical systems (`human_model`, `SkeletonJoints`, `Cardiovascular`, `Heart`, `Nervous`, `Visceral`).
* **Vibrant Deep Sky Blue Glow (`#0ea5e9`):** Immediate visual feedback highlighting hovered bones, organs, vessels, and skin regions.
* **Smooth Spherical Camera Zoom (Cubic Easing):** Clicking any anatomical structure computes its exact 3D bounding volume and smoothly frames the camera directly onto that organ.

### 4. 🔊 Per-Message Audio Synthesis & Listen Controls
* **Individual Message Read-Aloud:** Every chat bubble (including the initial welcome guide) features dedicated **🔊 Listen / ⏹️ Stop** toggle buttons.
* **Visual Speech State Feedback:** Real-time speaker pulse animations indicate which message is actively being pronounced.

### 5. 🫀 GPU-Accelerated Cardiac Physiology & Arrhythmia
* **Vertex Shader Deformations:** Atrial and ventricular contractions run entirely on the GPU via custom GLSL shaders injected through Three.js `onBeforeCompile`.
* **Acoustic Lub-Dub Heart Sounds:** Procedural Web Audio API sound synthesis plays synchronized $S_1$ and $S_2$ cardiac heart tones.
* **Arrhythmia Simulation:** Interactive pathology presets including Tachycardia (120+ BPM), Bradycardia (45 BPM), Atrial Fibrillation, and Premature Ventricular Contractions (PVCs).

### 6. 🫁 Multi-Planar Volumetric Sectioning (MPR)
* **Real-Time Cross-Section Clipping:** Interactive sagittal ($X$), coronal ($Z$), and axial ($Y$) clipping planes allow peeling through solid anatomy to inspect internal pathology.

### 7. 🧠 Stratified Layer Explosion & Mobile Carousel
* **3D Exploded View:** Horizontally offsets active systems across the screen for comparative multi-system study.
* **Mobile Touch Carousel:** Responsive touch navigation allows mobile users to slide seamlessly between anatomical systems.

---

## 🏛️ System Architecture

```
SOMA Architecture
├── 3D Viewport Layer (WebGL / Three.js / React Three Fiber)
│   ├── Model.jsx                 # Unified anatomical scene graph & deformation engine
│   ├── CameraControls.jsx        # Spherical SLERP camera transitions & auto-framing
│   ├── SkeletonTraining.jsx      # Kinematics studio, viseme matrix & phonics engine
│   └── StudioLighting.jsx        # Medical-grade 3-point studio lighting
├── Biological Asset Models (/public)
│   ├── SkeletonJoints.glb        # Complete articulated skeletal system & joints
│   ├── human_model.glb           # 256-mesh Z-Anatomy body surface atlas
│   ├── Cardiovascular_system.glb # Systemic vascular network (arteries & veins)
│   ├── Heart.glb                 # High-definition cardiac chambers & valves
│   ├── Nervous_system.glb        # Brain, cranial nerves, spinal cord & plexuses
│   └── Visceral_systems.glb      # Digestive, respiratory, urinary & reproductive
└── AI & Cognitive Engine
    ├── Puter.js / Gemini API     # Contextual spatial medical intelligence
    └── Natural Language Parser   # Real-time extraction of anatomical tokens & commands
```

---

## 📦 Installation & Quick Start

### Prerequisites
* **Node.js**: v18.0 or higher
* **npm**: v9.0 or higher

### Setup Steps
```bash
# 1. Clone the repository
git clone https://github.com/manjunath-27-idea/SOMA.git
cd SOMA

# 2. Install dependencies
npm install

# 3. Start local development server
npm run dev

# 4. Open in browser
# Navigate to http://localhost:5173/
```

### Production Build
```bash
npm run build
npm run preview
```

---

## 🔍 Interactive Slash Commands

Type slash commands directly in chat to immediately focus and highlight specific anatomical regions:

| Slash Command | Target Anatomical Structure |
| :--- | :--- |
| `/Head` | Cranial vault, facial bones, and head skin |
| `/Mandible` | Lower jaw, temporomandibular joint, and chin |
| `/Heart` | High-definition cardiac chambers, aorta, and coronary vessels |
| `/Brain` | Cerebral hemispheres, cerebellum, and brainstem |
| `/Lungs` | Right and left pulmonary lobes, trachea, and bronchi |
| `/Pectoral` | Thoracic anterior wall and pectoral musculature |
| `/Liver` | Hepatic lobes, gallbladder, and portal vasculature |
| `/Skeleton` | Full skeletal framework |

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
