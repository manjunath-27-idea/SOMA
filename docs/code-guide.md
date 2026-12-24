# SOMA Codebase Guide & Parameter Variation Analysis

> Historical snapshot: line numbers and some implementation details below refer
> to earlier versions of these files. See [architecture.md](architecture.md) for
> the current data flow and module responsibilities.

This guide provides an architectural breakdown, line-by-line explanation of core logic, and parameter sensitivity analysis (what happens if numeric values are modified) for the primary files in the SOMA project:
1. [src/App.jsx](../src/App.jsx)
2. [src/Model.jsx](../src/Model.jsx)
3. [src/CameraControls.jsx](../src/CameraControls.jsx)
4. [src/ErrorBoundary.jsx](../src/ErrorBoundary.jsx)

---

## 1. src/App.jsx
`App.jsx` is SOMA's main orchestrator. It manages user chat sessions, active anatomical selections, tour player loops, Explorer UI states, and wraps the Three.js 3D viewport canvas.

### Core Architecture & State Hooks
* **`chatSessions`**: Stores dialogue history. Sanitized on startup via `JSON.parse` fallback checks to filter out malformed functions or undefined structures.
* **`activeOrgan` / `hoveredOrgan`**: Tracks which anatomical mesh is currently selected or under the pointer.
* **`isExploded` / `activeExplodedLayerIndex`**: Manages the multi-layered exploded organ views.
* **`showLoader` / `fadeOut`**: Controls the initial full-screen splash logo loader.

### Critical Logic & Code Blocks
* **Local Storage Sanitizer (Lines 68–90):**
  Loads the previous chat sessions from `localStorage`. If corrupted or malformed, it automatically maps the session items, ensuring `messages` is always parsed as a valid array.
  * *If missing:* Defaults back to the Welcome Session text.
* **`getDatabaseKey` (Lines 555–562):**
  ```javascript
  const getDatabaseKey = (name) => {
    if (!name) return '';
    return name.replace(/\.\d+$/, '').replace(/[\._][gjt](\b|[\._]|$)/i, '').trim();
  };
  ```
  Strips numerical Blender suffixes (like `.001` or `.002`) and helper suffixes (like `.g` or `.j`) from mesh names, matching them exactly to the JSON database keys.
* **`handleSelectOrgan` (Lines 563–585):**
  Called when an organ is clicked or selected from the sidebar. Sets the active organ state, resets bulk highlights, updates the chat message with the selection info, and formats the input box with a slash command prefix (`/Right atrium`).

### Parameter Sensitivity & Variations

#### A. Preloading & Splash Fading Timeout (Lines 376–391)
* **Code:**
  ```javascript
  const timer = setTimeout(() => {
    setShowLoader(false);
  }, 800);
  ```
* **Variation Analysis:**
  * **Increase (`800` $\rightarrow$ `3000`ms):** Extends the display duration of the landing logo. Use this if you want users to enjoy the splash screen animations longer.
  * **Decrease (`800` $\rightarrow$ `0`ms):** Instantly closes the splash screen as soon as WebGL finishes loading. May cause a slight visual pop as the 3D Canvas jumps into view before HMR settles.

#### B. Camera Canvas Setup (Lines 1748–1750)
* **Code:**
  ```javascript
  camera={{ position: [0, 0, isMobile ? 5.5 : 4.5], fov: 45, near: 0.1, far: 20 }}
  ```
* **Variation Analysis:**
  * **FOV (`45` $\rightarrow$ `30` or `75`):** 
    * `30` narrows the viewing cone (telephoto effect), making the model appear larger but flatter.
    * `75` creates a wide-angle/fish-eye perspective, exaggerating angles.
  * **Clipping Limits (`near: 0.1, far: 20`):**
    * If `near` increases to `1.5`, meshes close to the camera will get clipped/sliced.
    * If `far` decreases to `5.0`, the back portions of the scene will disappear when rotating.

---

## 2. src/Model.jsx
`Model.jsx` traverses and renders the loaded glTF models. It handles hover outlines, overrides materials for active states (transparency, color blending), manages heartbeat loops, and handles progressive lazy loading.

### Core Sub-components
1. **`SkeletonModel`**: Loads the background skeleton guide.
2. **`BodyModel`**: Loads the transparent human outer skin mesh.
3. **`CardioModel`**: Renders the veins and arteries.
4. **`HeartPrimitive`**: Renders the high-definition animated heart.
5. **`NervousModel`**: Loads the nervous system pathways.
6. **`VisceralModel`**: Loads core internal organs.

### Critical Logic & Code Blocks
* **`normalizeMeshName` (Lines 30–35):**
  ```javascript
  const normalizeMeshName = (name) => {
    if (!name) return '';
    return name.replace(/\.\d+$/, '').replace(/[\._][gjt](\b|[\._]|$)/i, '').trim().toLowerCase();
  };
  ```
  Enables suffix-insensitive comparisons so that `'Right atrium.001'` matches `'Right atrium'` during selections and outlines.
* **`Suspense` wrappers (Lines 1147–1235):**
  Wraps each model layer with `<Suspense fallback={<ModelSpinner isAppLoaded={isAppLoaded} />}>`. During lazy caching of larger assets, only that specific layer displays the loading animation, leaving the rest of SOMA interactive.

### Parameter Sensitivity & Variations

#### A. Background Preload Delay (Lines 1048–1059)
* **Code:**
  ```javascript
  const timer = setTimeout(() => {
    useGLTF.preload(getGlbUrl('./Cardiovascular_system.glb'));
    ...
  }, 2000);
  ```
* **Variation Analysis:**
  * **Decrease (`2000` $\rightarrow$ `0`ms):** Triggers preloading immediately on mount. This blocks network bandwidth on startup, delaying the loading of the main skeleton model.
  * **Increase (`2000` $\rightarrow$ `10000`ms):** Defers loading until the page has been idle for 10 seconds. Highly recommended if users have slow mobile connections.

#### B. Heartbeat Speed & Scale Multipliers (Lines 952–971)
* **Code:**
  ```javascript
  const elapsed = state.clock.getElapsedTime();
  const pulse = Math.sin(elapsed * Math.PI * (heartbeatBpm / 60)) * 0.5 + 0.5;
  const targetScale = 1.0 + (heartbeatActive ? pulse * 0.08 : 0);
  groupRef.current.scale.set(targetScale, targetScale, targetScale);
  ```
* **Variation Analysis:**
  * **BPM (`72` $\rightarrow$ `120` or `40`):** Calculates cycles per second. `120` speeds up the contraction cycle (e.g., simulating exercise), while `40` simulates bradycardia.
  * **Amplitude (`0.08` $\rightarrow$ `0.3`):** Increases the physical expansion of the heart during beats. A value of `0.3` makes the contraction highly exaggerated and cartoony.

#### C. Eye Transparency & Opacities (Lines 380–395)
* **Code:**
  ```javascript
  } else if (nameLower.includes('cornea')) {
    clonedMat.transparent = true;
    clonedMat.opacity = 0.3;
  }
  ```
* **Variation Analysis:**
  * **Opacity (`0.3` $\rightarrow$ `0.0` or `1.0`):**
    * `0.0` hides the cornea entirely, making the eye appear empty.
    * `1.0` makes the cornea solid white/opaque, blocking the visibility of the inner lens and pupil.

---

## 3. src/CameraControls.jsx
This component automatically centers, pans, and frames the viewport when layers are toggled or specific organs are clicked. It dynamically generates target vectors based on the combined bounding box of selected meshes.

### Critical Logic & Code Blocks
* **Scene Traversal & Bounding Boxes (Lines 85–106):**
  Uses `scene.traverse()` to locate all visible target meshes matching `activeOrgan` or `highlightedOrgans`. Builds a combined `THREE.Box3` bounding box and calculates its center point and bounding sphere radius.
* **Camera Position Offset (Lines 118–140):**
  Moves the camera backward along the Z-axis based on the bounding sphere's radius and camera FOV to ensure the selected mesh is centered and fits in the viewport.

### Parameter Sensitivity & Variations

#### A. Camera Lerp Speed (Lines 159–165)
* **Code:**
  ```javascript
  camera.position.lerp(targetPos.current, 0.08);
  controls.target.lerp(targetLookAt.current, 0.08);
  ```
* **Variation Analysis:**
  * **Decrease (`0.08` $\rightarrow$ `0.01`):** Creates extremely slow, cinematic transitions. Camera takes 10+ seconds to glide to focus on the selected organ.
  * **Increase (`0.08` $\rightarrow$ `1.0`):** Snaps the camera instantly to the target object without any smooth transition.

#### B. Target Offset Multipliers (Lines 140–150)
* **Code:**
  ```javascript
  const distance = size.length() * 1.5;
  targetPos.current.set(center.x, center.y, center.z + distance);
  ```
* **Variation Analysis:**
  * **Zoom Offset (`1.5` $\rightarrow$ `0.8` or `3.5`):**
    * `0.8` zooms closer, focusing tightly on small vessels (useful for micro-anatomy but can clip boundary shapes).
    * `3.5` keeps the camera pulled back further, showing more surrounding context.

---

## 4. src/ErrorBoundary.jsx
`ErrorBoundary.jsx` is a React Class Component that captures JavaScript errors thrown anywhere inside its child tree, preventing WebGL context losses or component faults from crashing the browser tab.

### Critical Logic & Code Blocks
* **`getDerivedStateFromError` (Lines 10–12):**
  Updates component state when a crash occurs, rendering the fallback UI instead of the broken children.
* **`componentDidCatch` (Lines 14–16):**
  Logs the detailed stack trace and component structure to the console for easier developer debugging.

### Fallback UI Layout
Renders a glassmorphic red warning card with alert icons, a descriptive error message, and a primary button that triggers `window.location.reload()` to re-instantiate the WebGL context.
