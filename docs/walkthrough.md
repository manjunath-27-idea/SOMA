# Walkthrough: Blender Helper Mesh Viewport Cleanup & SOMA Enhancements

> Historical development log. Paths, packages, and features mentioned below
> describe earlier snapshots of the project and may no longer exist. See
> [architecture.md](architecture.md) for the current implementation.

We successfully connected to the running Blender session, queried the active project file, identified helper meshes and relation objects, hid them, disabled relationship lines overlays, reverted the liver visibility, cleaned up temporary groups/modifiers, restored the clean liver meshes from `Skeleton.blend`, renamed them to match SOMA's requirements, completed a final hide pass on `.g`, `.j`, `.t` and relation lines, connected the stomach and esophagus openings, formatted the materials and scene structure, exported the final optimized asset to SOMA, saved the project, integrated Puter.js keyless AI tutoring, updated the CSS breakpoints, migrated Puter to npm packaging, shimmed the global CommonJS environment, created a Puter Profile settings interface, implemented an automatic Puter authentication popup handler, optimized the mobile chat box layout, optimized the mobile page viewport, refined scroll overlays, finalized mobile layout audit fixes, integrated a global Top Navigation Bar, unified the Explorer header panel, synchronized the Explorer header width, made the top navigation transparent, shifted padding-top offsets to sidebar elements, removed top navigation borders, enlarged the SOMA brand logo, aligned the logo wrapper width with the Left Sidebar, designed a stacked active region overlay, simplified active region typography, bypassed camera reset on exit tour, matched SOMA Explorer header styles, implemented Left/Right resizable sidebars, unified the Explorer menu background to a solid ash gray, designed a collapsible System Animations tray, resolved missing lucide-react chevron icon imports, designed an exploded 3D model layers view with unison rotations, implemented adaptive viewport-aware spacing calculations, configured a permanently visible SOMA logo next to its chat toggle, designed a spacious dashboard-style settings modal, and added a Workspace Settings section in SOMA's General options page to toggle sidebar auto-collapsing. 

Additionally, we updated SOMA's mobile layout behaviors:
- **Default Sidebar State:** On mobile devices (viewport < 768px), SOMA Explorer now starts as collapsed (`sidebarOpen = false`) by default, rather than expanded, to maximize screen space for the 3D viewport.
- **Top-Right Mobile Toolbar:** Placed the `<Layers />` toggle button directly beside the Reset View button on the top-right in mobile view when multiple model layers are active.
- **Frameless Side Arrow Navigation:** Removed circular card borders, shadows, and background fills from the mobile left/right arrow buttons, leaving clean, floating frameless icons with larger chevron shapes for a premium look.
- **Unified Layer Info Overlay:** Integrated the active carousel layer information ("Layer X of Y" label and the model layer name) directly into SOMA's top-left floating info panel when the exploded layers mode is active.

We also updated SOMA's Cognitive layer and API routing to resolve the Puter AI integration:
- **Correct Puter Response Parsing:** Updated the Puter AI chat client callback inside [src/GeminiService.js](file:///c:/Users/91849/AntiGravityProjects\SOMA\src\GeminiService.js) to correctly retrieve the AI response from the resolved promise's `.message.content` field, rather than treating the response object itself as a raw string.
- **Upgraded Keyless Model:** Configured SOMA to load `openai/gpt-4o-mini` as SOMA's default model in Puter's keyless fallback mode. It is exceptionally fast, highly accurate, and bypasses regional API key boundaries.
- **Added Direct OpenAI API Route:** Designed and implemented a dedicated **OpenAI API Key** input field in the settings modal. When configured, SOMA bypasses Puter/Gemini routing and communicates directly with OpenAI's `gpt-4o-mini` API endpoint.
- **Dynamic Configuration Sync:** Updated save callbacks to sync both API keys across the local browser storage context dynamically.

Finally, we integrated SOMA's anatomical database:
- **Extracted Texts Integration:** Copied over **6,013 detailed anatomical text description files** containing biological operations, systemic integrations, and clinical records for human systems from the Blender project directory into SOMA's `public/extracted_texts/` folder.
- **Anatomical Database Indexer:** Created a Node.js scanner script (`scratch/build_text_index.js`) that indexed all **3,826 unique anatomy description files** to build a lightweight, fast-lookup search index JSON (`public/extracted_texts/file_index.json`).
- **Client-Side RAG Engine:** Built a client-side Retrieval-Augmented Generation (RAG) search engine. When a user asks a query or checkmarks/selects a 3D mesh, SOMA normalized the region name or query terms, references the index, fetches the matched text files asynchronously, and appends the biological records as context dynamically inside the LLM prompt.

## Verification Details

1. **Active File Detection**: 
   - Connected to Blender on port `9876`.
   - Identified active file: `C:\Users\91849\BlenderProjects\Visceral_systems.blend`.

2. **Mesh Hiding & Saving**:
   - Iterated over all meshes in the project.
   - Identified and hid **362 helper/relation objects** matching:
     - Suffixes: `.g`, `.j`, `.t` (and variants like `_g`, `_j`, `_t`).
     - Names containing `"relation"` or `"line"`.
   - Hiding configurations set on each target object:
     - `obj.hide_viewport = True`
     - `obj.hide_render = True`
     - `obj.hide_set(True)`

3. **Relationship Lines Disabled**:
   - Iterated over all screens and areas in the Blender project.
   - Set `space.overlay.show_relationship_lines = False` across **10 viewport spaces**.

4. **Reverted Liver and `.g` Groups Visibility**:
   - Re-hid the `Liver` and all related segments.
   - Re-hid all `.g` group objects.

5. **Cleaned Up Test Modifiers & Groups**:
   - Removed the temporary `"OverlapStomach"` vertex group and `"CutStomach"` modifier from the `Liver` object.

6. **Restored Original Liver Geometry**:
   - Deleted all liver objects in `Visceral_systems.blend`.
   - Appended the original, clean liver objects from `Skeleton.blend`.
   - Cleaned up and renamed **72 appended liver objects** to remove any `.001` suffixes.

7. **Esophagus-Stomach Connection**:
   - Evaluated the `Oesophagus` curve in world coordinates to extract the **23 circular bottom cap vertices** (centered at `[0.008, -0.015, 1.194]`).
   - Identified the **13 boundary vertices** forming the cardia hole at the top of the `Stomach` mesh.
   - Snapped all **13 stomach cardia boundary vertices** to the nearest coordinates of the esophagus bottom cap in world space.

8. **Asset Compilation & GLB Export**:
   - Standardized viewport display colors to solid grey `[0.8, 0.8, 0.8, 1.0]` across all materials while preserving color shader node trees.
   - Unparented all objects to bake world transforms directly into their local mesh space.
   - Deleted all technical helper joints, lines, and groups (ending in `.g`, `.j`, `.t`).
   - Exported the optimized mesh to: `c:\Users\91849\AntiGravityProjects\SOMA\public\Visceral_systems.glb` (File size: **5.49 MB**).
   - Reloaded the editor workspace to keep parent-child groups and helper meshes intact for editing.

9. **Puter AI Integration**:
   - Installed `@heyputer/puter.js` as a local dependency.
   - Updated [src/main.jsx](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/main.jsx) to import `puter` from the npm package and bind it directly to the global `window.puter` namespace.
   - Added a global `window.module` object shim in [index.html](file:///index.html) to prevent runtime crashes caused by the Puter dependency's dual module configuration.
   - Updated [src/GeminiService.js](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/GeminiService.js) to leverage `window.puter.ai.chat` using the `google/gemini-3.5-flash` model when no custom Gemini API key is configured in settings.
   - Ran `npm run build` to verify SOMA cleanly compiles.

10. **Responsive Breakpoints Update**:
    - Changed all `@media (max-width: 1024px)` media queries to `@media (max-width: 768px)` in [src/App.css](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/App.css) to target mobile device sizes more accurately.
    - Verified the layout compiles cleanly under Vite.

11. **Puter Profile settings integration**:
    - Created React hooks to trace Puter user state (`puterUser`, `puterSignedIn`, `loadingPuterAuth`) inside [src/App.jsx](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/App.jsx).
    - Designed and rendered a **Puter Account Profile section** inside the Gemini settings modal.
    - Added user interaction buttons: **🔑 Connect Puter Profile** (triggering standard Puter OAuth popups) and **Disconnect Profile** (calling `puter.auth.signOut()`).
    - Verified build runs cleanly without any ESM/CommonJS polyfill conflicts.

12. **Automatic Authentication popup handler**:
    - Modified [src/GeminiService.js](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/GeminiService.js) to query `puter.auth.isSignedIn()` before invoking the chat service.
    - If the user is unauthenticated, SOMA now automatically triggers `puter.auth.signIn()` to pop up the login window, then proceeds with the user's question immediately after successful authentication.

13. **Mobile Chat Layout Optimization**:
    - Adjusted [src/App.jsx](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/App.jsx)'s absolute styling parameters to position the chat panel at `bottom: '70px'` on mobile view, preventing layout overlap/cutoff by mobile browser URL toolbars.
    - Centers the chat panel horizontally on screen (`left: '50%'`, `transform: 'translateX(-50%)'`), uses responsive margins (`width: 'calc(100% - 32px)'`), and enforces a maximum layout bounds cap (`maxWidth: '480px'`) for neat scaling on mobile tablets.
    - Reset the `chatExpanded` default state back to `false` (collapsed on initial load, showing "SOMA [Tap to chat]").

14. **Mobile Viewport & Global Scrolling Optimization**:
    - Updated the viewport `<meta>` tag in [index.html](file:///index.html) to: `<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />`.
    - Modified body styles in [src/index.css](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/index.css) to switch body overflow rules from `overflow: hidden` to `overflow-x: hidden` and `overflow-y: auto`, and declared environment variables `safe-area-inset-top` and `safe-area-inset-bottom` for notches.

15. **Mobile Layout Audit Adjustments**:
    - Updated parent containers in [src/App.jsx](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/App.jsx) to switch `100vh` and `100vw` properties to responsive `100dvh` (Dynamic Viewport Height) and `100%` width to prevent layout shifting on mobile browsers.
    - Optimized the mobile right sidebar layout to set `width: '100%'` with a `maxWidth: '320px'` cap, allowing it to adapt to very narrow devices (like iPhone SE) and act as a clean full-screen overlay, while retaining standard margins on larger mobile devices/tablets.

16. **Global Top Navigation Bar Layout**:
    - Designed and prepended a global **Top Header Navigation Bar** inside [src/App.jsx](file:///c:/Users/91849/AntiGravityProjects/SOMA) for desktop/laptop viewports.
    - Positions the header absolutely spanning the top page boundary (`top: 0, left: 0, right: 0`) with a height of `57px`.
    - Integrates SOMA brand branding, inline select/hover region details, Reset View button triggers, and the Right Sidebar Collapse/Expand Toggle button inside the Top Navigation Bar.
    - Excludes SOMA's Left Panel Header from rendering on desktop viewports, confining it only to mobile views (`isMobile`).

17. **Unified Explorer Header Integration**:
    - Programmed the Top Navigation Bar on desktop to render the **SOMA Explorer title** and **Settings Gear button** on the right side dynamically when the sidebar is open (`sidebarOpen === true`), separated by a clean left-side border divider.
    - Programmed the right sidebar Explorer container to exclude rendering its inner header bar on desktop viewports, preventing layout duplication and keeping the sidebar content aligned cleanly.

18. **Explorer Width Synchronization**:
    - Wrapped SOMA Explorer elements in the Top Navigation Bar inside a sub-container with transition dynamics: `transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)'`.
    - Set the sub-container width to sync exactly SOMA Explorer's width: `width: sidebarOpen ? '280px' : '57px'`.
    - Removed right padding from SOMA's Top Navigation Bar (`padding: '0 0 0 20px'`) so the synced sub-container sits perfectly flush against the right edge of the viewport.
    - This aligns SOMA Explorer's left border (`borderLeft: '1px solid #cbd5e1'`) exactly in a continuous vertical divider column with SOMA Explorer's border below it.
    - When the sidebar is collapsed, the sub-container transitions smoothly from `280px` to `57px` (showing only a centered Expand Sidebar button), matching the sidebar's sliding motion.

19. **Transparent Navigation Background**:
    - Modified the container styling of SOMA's global Top Navigation Bar to set `background: 'transparent'`.
    - This overlays the branding and control bar as a transparent HUD panel directly on top of SOMA's 3D canvas viewport for maximum visual integration.

20. **Shifted Sidebar Top Padding (Overlay Canvas):**
    - Removed `paddingTop: '57px'` from SOMA's root page container.
    - Applied `paddingTop: '57px'` and `boxSizing: 'border-box'` directly to the Left Panel (chat box) and Right Explorer Sidebar.
    - Left the Center Viewport Canvas container at `top: 0` without top padding so that the 3D Canvas element expands to cover the entire page height, rendering behind the transparent top header bar.

21. **Borderless Header & Enlarged Logo Styling:**
    - Removed the bottom border (`borderBottom: 'none'`) from the Top Navigation Bar and the left border (`borderLeft: 'none'`) from the synchronized Explorer sub-header to achieve a borderless design.
    - Enlarged the "SOMA" title text font size to `38px` (`fontSize: '38px', fontWeight: '800'`) for bold branding.
    - Configured the title flex container to align elements to the bottom baseline (`alignItems: 'flex-end'`) with baseline offsets for the inline region info text to match the large typography cleanly.

22. **SOMA Logo Column Width Lock:**
    - Modified SOMA's logo and inline region info flex-wrapper inside the Top Navigation Bar to declare `width: '420px'` and `minWidth: '420px'`.
    - This locks the logo container width to match the Left Panel's layout column width exactly.

23. **Minimal Active Region Overlay:**
    - Moved the hovered/selected region text outside of SOMA's `420px` logo container wrapper to float dynamically above the canvas.
    - Removed the Status label column and vertical divider line completely, keeping only a single, stacked column:
      - **Label (Top):** Uppercase, light-gray text indicator saying `ANATOMICAL REGION`.
      - **Name (Bottom):** Large, bold dark text displaying the active organ's name, centered vertically and configured with automatic truncation for long name strings.

24. **No camera reset on Exit Tour:**
    - Modified the Exit Tour button's click event list in [src/App.jsx](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/App.jsx) to exclude calling the global camera reset function (`handleResetCamera`), leaving the viewport exactly at the user's current camera zoom/pan coordinates.

25. **Matched Explorer Header Background & Borders:**
    - Updated SOMA Explorer's Top Navigation sub-container styling to use a matched background of `#f8fafc` and left border of `1px solid #e2e8f0` when open (`sidebarOpen === true`).
    - Both styling properties transition smoothly to `transparent` and `none` respectively when collapsed (`sidebarOpen === false`), creating a seamless, vertical column alignment with the Explorer sidebar container below it.

26. **Left and Right Resizable Sidebars:**
    - Integrated draggable mouse resizing handlers on both the Left Sidebar (chat panel) and Right Sidebar (SOMA Explorer).
    - Left Sidebar Width adjusts between `MIN_LEFT_WIDTH = 320px` and `MAX_LEFT_WIDTH = 640px`, and is synchronized with the Top Header's logo wrapper width.
    - Right Sidebar Width adjusts between `MIN_WIDTH = 220px` and `MAX_WIDTH = 480px`, and is synchronized with the Top Header's Explorer section width.
    - Configured window resize listeners: if the browser viewport width falls below 75% of the physical screen monitor resolution, SOMA Explorer closes automatically and SOMA's Left Sidebar shrinks to `320px`.
    - If SOMA Explorer is expanded while the window remains under this 75% threshold, its width is constrained to its minimum size (`220px`).
    - Added high-fidelity, interactive hover border highlights (`rgba(59, 130, 246, 0.2)`) and drag states (`rgba(59, 130, 246, 0.5)`) on sidebar borders.
    - Dynamically bypasses CSS transitions during resize drag operations to provide instant width updating.

27. **Unified Ash Explorer Background:**
    - Modified the background of SOMA Explorer's sidebar layout, Top Navigation sub-header, layers checkboxes card, tabs bar, and animation panel to use a single, consistent light-ash gray color (`#f1f5f9`).
    - Styled unselected category buttons to be transparent so they blend into the `#f1f5f9` background, while the active tab selector button and organ list buttons remain styled in `#ffffff` (white) to pop out cleanly.
    - Set sub-header categories to use a slightly darker ash divider background (`#e2e8f0`) to structure sections.

28. **Collapsible System Animations Tray:**
    - Restructured the System Animations tray under the SOMA Explorer menu to support manual expand/collapse toggles.
    - Added a clickable header bar in SOMA Explorer's bottom section containing a responsive `^`/`v` chevron icon (using `<ChevronUp />` and `<ChevronDown />`).
    - Clicking the header toggles the `animationsExpanded` state.
    - When collapsed, the animation controls slide down and the bottom tray collapses to the footer edge (`height: '37px'`), allowing the scrollable anatomical regions list above it to expand and fill the remaining height of the sidebar, maximizing region list visibility.
    - When expanded, it shares the layout height using a `flex: 1` structure.

29. **Error-Free Verification:**
    - Resolved a runtime `ReferenceError` concerning missing imports for `<ChevronDown />` and `<ChevronUp />` inside [src/App.jsx](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/App.jsx) by adding them to the destructuring import list from `lucide-react`.
    - Verified that Vite compiles successfully and hot-reloads HMR error-free.

30. **Exploded 3D Model Layers View:**
    - Implemented a 3D exploded view feature enabled via a new `<Layers />` icon button in the Top Navigation Bar.
    - Spreads out active model layers (Body, Skeleton, Cardiovascular, Heart, Nervous, Visceral) horizontally along the X-axis.
    - The distance between models adjusts in real-time based on the 3D viewport's width (`state.viewport.width`), packings them tighter together when sidebars expand or window shrinks.
    - Synchronized model rotations to spin in perfect unison at a rate of `state.clock.getElapsedTime() * 0.3`.
    - Formulated wrapping checks modulo `2 * Math.PI` to smoothly return rotations to 0 on collapse.
    - Automatically collapses both Left and Right sidebars completely when 4 or more model layers are exploded, conditionalized on a new toggle in Workspace General settings.

31. **Permanently Visible Logo & Chat Toggle:**
    - Configured SOMA branding logo in the top-left corner to remain permanently visible in a HUD layer even when SOMA's chat panel collapses.
    - Rendered a small `<MessageSquare />` toggle button directly next to the logo. Clicking it collapses the chat panel underneath while retaining logo visibility.

32. **Dashboard-Style Settings Page Modal:**
    - Redesigned SOMA's settings dialog as a large, spacious `800px` split-layout modal with a Left Sidebar menu (`General` and `Profile & APIs`) and a Right Content Panel.
    - General Options panel offers settings to toggle auto-collapsing sidebars.

33. **Mobile Layer Switcher Carousel:**
    - Designed Left and Right overlay navigation buttons placed centered vertically at the screen borders (`left: '12px'` and `right: '12px'`).
    - Focuses on a single active model layer at a time in mobile view.
    - Integrates a top indicator badge showing: `LAYER X OF Y: [Layer Name]` for clean, clear navigation.
    - Applies smooth horizontal sliding transitions to translate non-focused models out of the camera view.

34. **Fixed Rules of Hooks Violations:**
    - Resolved conditional React Hooks usage in 3D subcomponents (`SkeletonModel`, `BodyModel`, `CardioModel`, `NervousModel`, and `VisceralModel`) inside [src/Model.jsx](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/Model.jsx) by relocating early rendering returns (e.g., `if (!showSkeleton) return null;`) to the end of the component functions, ensuring that all hooks are called unconditionally in the same order during every render.
    - Optimized frame updates by adding early exits within `useFrame` callbacks in `CardioModel` and `NervousModel` when the respective system is not visible.
    - Deferred state updates inside asynchronous effects using `setTimeout(..., 0)` to resolve `react-hooks/set-state-in-effect` warnings.

35. **Heart Custom Depth Material Uniform Bug Fix:**
    - Corrected a copy-paste bug in [src/Model.jsx](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/Model.jsx) where heart deformation properties in `depthMat.userData` were assigned to themselves (e.g., `depthMat.userData.uYMin = depthMat.userData.uYMin;`) instead of copying from `clonedMat.userData`. This resolves a major shadow mapping rendering issue, allowing correct heart deformation uniforms to be passed to the custom depth material shader.

36. **Settings Toggle for System Flowlines:**
    - Added an **Enable flowline animations** toggle checkbox inside the General Settings tab of the settings modal in [src/App.jsx](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/App.jsx).
    - Initialized the `enableFlowlines` state directly from `localStorage` using key `soma_enable_flowlines` (defaulting to `true` if not set), which persists state across page reloads.

37. **Cleaned Up Unused Imports and Assignments:**
    - Removed the unused `allSystems` variable declaration, unused Lucide icon imports (`Info`, `AlertCircle`, `HelpCircle`, `PanelRightClose`, `PanelRightOpen`), and unused `handleSaveApiKeys` callback in [src/App.jsx](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/App.jsx).
    - Removed the unused second parameter `dbName` from the `getRegionForMesh` helper method and cleaned up all call sites to avoid passing unused arguments.
    - Removed unused `React` import in [src/AuroraBackground.jsx](file:///c:/Users/91849/AntiGravityProjects/SOMA/src/AuroraBackground.jsx) to satisfy React 17+ JSX patterns.

38. **React Compiler Optimization Fix for Regex Memoization:**
    - Moved the `regionNameToIdMap` and `regionNamesRegex` initialization logic outside of the `App` component as static constants. This eliminates useless `useMemo` hooks, guarantees that they execute exactly once on initial load, and prevents React Compiler warnings about unpreserved manual memoization.
    - Memoized the `messages` variable using `useMemo` to keep its reference stable and avoid triggering unnecessary chat viewport scroll `useEffect` runs.
    - Fixed a `no-useless-assignment` warning for `responseText` inside `App.jsx` by removing its empty initial assignment, and another for `currentLevel` inside `Model.jsx` by deleting the redundant final increment.

39. **ESLint Global Ignore List Expansion:**
    - Updated [eslint.config.js](file:///c:/Users/91849/AntiGravityProjects/eslint.config.js) to ignore the `scratch` directory completely, ensuring that development/testing utility scripts do not pollute production code quality audits.
