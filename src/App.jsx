import { useState, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { OrbitControls, useProgress } from '@react-three/drei';
import { Model } from './Model';
import { getNervousMeshSubsystem, getVisceralMeshSubsystem, getMuscularGroup, PHONICS_A_TO_Z, isGenericTemplateText } from './modelUtils';
import { CameraControls } from './CameraControls';
import { anatomyData, systems } from './AnatomyData';
import { skeletonAnatomyData } from './SkeletonAnatomyData';
import { cardioAnatomyData } from './CardioAnatomyData';
import { heartAnatomyData } from './HeartAnatomyData';
import { nervousAnatomyData } from './NervousAnatomyData';
import { visceralAnatomyData } from './VisceralAnatomyData';
import { muscularAnatomyData } from './MuscularAnatomyData';
import { muscularInsertionsData } from './MuscularInsertionsData';
import { getOrganNode } from './AnatomicalOntology';
import { migrateLockedState, createLockedStateSnapshot, LOCKED_STATE_KEY, DEFAULT_LAYER_OPACITIES } from './lib/lockedState';
import { cleanDisplayName, findOrganRecord } from './lib/anatomyLookup';

const allSystems = [...systems, "Skeleton", "Cardiovascular", "Heart", "Nervous", "Visceral", "Muscular", "Muscular Insertions"];

// Every atlas dataset, in the order the offline search should prefer them.
// Keeping this list in one place is why muscular + insertions are searchable
// (they used to be missing from the offline dictionary entirely).
const ANATOMY_SOURCES = [
  ['body', anatomyData],
  ['skeleton', skeletonAnatomyData],
  ['cardio', cardioAnatomyData],
  ['heart', heartAnatomyData],
  ['nervous', nervousAnatomyData],
  ['visceral', visceralAnatomyData],
  ['muscular', muscularAnatomyData],
  ['muscularInsertions', muscularInsertionsData],
];

// Dynamic directional light that follows the camera position to keep the focused side illuminated
function CameraLight() {
  const { camera } = useThree();
  const topLightRef = useRef();
  const midLightRef = useRef();
  const botLightRef = useRef();

  useFrame(() => {
    if (topLightRef.current && midLightRef.current && botLightRef.current) {
      const { x, y, z } = camera.position;
      topLightRef.current.position.set(x, y + 2.0, z);
      midLightRef.current.position.set(x, y, z);
      botLightRef.current.position.set(x, y - 2.0, z);
    }
  });

  return (
    <>
      <directionalLight ref={topLightRef} intensity={0.2} color="#ffffff" />
      <directionalLight ref={midLightRef} intensity={0.25} color="#ffffff" />
      <directionalLight ref={botLightRef} intensity={0.15} color="#ffffff" />
    </>
  );
}

// Biological Studio Lighting Rig - Preserves authentic tissue colors & textures without shadow casting
function StudioLighting() {
  return (
    <>
      {/* Soft Ambient Fill for authentic biological color rendering */}
      <ambientLight intensity={0.45} color="#fffdfa" />

      {/* Anatomical Hemisphere Light: Sky neutral, ground subtle warm gray */}
      <hemisphereLight args={['#ffffff', '#cbd5e1', 0.4]} />

      {/* Key Directional Light: Natural 5500K medical studio light */}
      <directionalLight position={[5, 8, 5]} intensity={0.7} color="#ffffff" />

      {/* Fill Directional Light */}
      <directionalLight position={[-5, 3, 5]} intensity={0.45} color="#f8fafc" />

      {/* Subdued Rim Light for anatomical edge definition */}
      <directionalLight position={[0, 5, -8]} intensity={0.35} color="#ffffff" />

      {/* Soft Camera Follow Light */}
      <CameraLight />
    </>
  );
}
import { askGeminiTutor } from './GeminiService';
import { loadMeshIndex } from './director/meshIndex';
import { scriptFromText } from './director/script';
import { askSceneDirector } from './director/directorService';
import { useSceneDirector } from './director/useSceneDirector';
import DirectorBar from './director/DirectorBar';
import { playS1, playS2, playClickIndicator, setAudioVolume } from './AudioService';
// Workspaces are only needed when their tab is opened — keep them out of the
// initial bundle. (They are heavy: TMJ UI + clinical case engine.)
const SkeletonTraining = lazy(() => import('./SkeletonTraining').then((m) => ({ default: m.SkeletonTraining })));
const ClinicalSimulator = lazy(() => import('./ClinicalSimulator').then((m) => ({ default: m.ClinicalSimulator })));
import WebGLBoundary from './components/WebGLBoundary';
import { Send, Settings, RefreshCw, Layers, PanelRight, X, Play, Pause, ChevronLeft, ChevronRight, Mic, Volume2, Scissors, User, Lock, Unlock, Clapperboard } from 'lucide-react';

// Read remembered 3D models state & camera view from localStorage
const getSavedLockedState = () => {
  try {
    const raw = localStorage.getItem(LOCKED_STATE_KEY);
    if (raw) return migrateLockedState(JSON.parse(raw));
  } catch (e) {
    console.error('Failed to parse soma_locked_state:', e);
  }
  return null;
};
const initialLockedState = getSavedLockedState();

// Bridge component inside Canvas to track and restore exact camera & controls coordinates
function CameraStateBridge({ cameraRef, lockedState }) {
  const { camera, controls } = useThree();
  const hasRestored = useRef(false);

  useFrame(() => {
    if (!hasRestored.current && lockedState && lockedState.camera) {
      const { position, target, zoom } = lockedState.camera;
      if (Array.isArray(position) && position.length === 3) {
        camera.position.set(position[0], position[1], position[2]);
      }
      if (controls && Array.isArray(target) && target.length === 3) {
        controls.target.set(target[0], target[1], target[2]);
        controls.update();
      }
      if (typeof zoom === 'number' && zoom > 0) {
        Object.assign(camera, { zoom });
        camera.updateProjectionMatrix();
      }
      hasRestored.current = true;
    }

    if (cameraRef) {
      cameraRef.current = {
        position: [camera.position.x, camera.position.y, camera.position.z],
        target: controls ? [controls.target.x, controls.target.y, controls.target.z] : [0, -0.2, 0],
        zoom: camera.zoom
      };
    }
  });

  return null;
}

// Lightweight placeholder while a lazily-loaded workspace chunk arrives.
function WorkspaceLoading({ label = 'workspace' }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: 160, gap: 10, color: '#64748b', fontSize: 13 }}>
      <RefreshCw size={15} className="soma-spin" />
      Loading {label}…
    </div>
  );
}

function App() {
  const [input, setInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const speechRecognitionRef = useRef(null);
  const [activeOrgan, setActiveOrgan] = useState(() => initialLockedState?.organ?.activeOrgan || null);
  const [hoveredOrgan, setHoveredOrgan] = useState(null);
  const [highlightedOrgans, setHighlightedOrgans] = useState(() => initialLockedState?.organ?.highlightedOrgans || []);
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('soma_gemini_api_key') || '');
  const [openaiApiKey, setOpenaiApiKey] = useState(() => localStorage.getItem('soma_openai_api_key') || '');
  const [claudeApiKey, setClaudeApiKey] = useState(() => localStorage.getItem('soma_claude_api_key') || '');
  const [settingsClaudeKeyInput, setSettingsClaudeKeyInput] = useState(() => localStorage.getItem('soma_claude_api_key') || '');
  const [selectedModel, setSelectedModel] = useState(() => localStorage.getItem('soma_selected_model') || 'google/gemini-2.5-flash');
  
  // Dual-State Spatial States
  const [layerOpacities, setLayerOpacities] = useState(() => initialLockedState?.materials?.layerOpacities || {
    ...DEFAULT_LAYER_OPACITIES
  });

  // Multi-Planar Clipping Planes
  const [clipX, setClipX] = useState(() => initialLockedState?.clipping?.clipX ?? 0.0);
  const [clipY, setClipY] = useState(() => initialLockedState?.clipping?.clipY ?? 0.0);
  const [clipZ, setClipZ] = useState(() => initialLockedState?.clipping?.clipZ ?? 0.0);
  const [clipEnabledX, setClipEnabledX] = useState(() => initialLockedState?.clipping?.clipEnabledX ?? false);
  const [clipEnabledY, setClipEnabledY] = useState(() => initialLockedState?.clipping?.clipEnabledY ?? false);
  const [clipEnabledZ, setClipEnabledZ] = useState(() => initialLockedState?.clipping?.clipEnabledZ ?? false);

  // Audio and Speech Integration
  const [enableArrhythmia, setEnableArrhythmia] = useState(() => initialLockedState?.heart?.enableArrhythmia || 'none');
  const [enableTTS, setEnableTTS] = useState(false);
  const [volume, setVolume] = useState(0.5);

  // Explorer vs Skeleton Training vs Clinical Mode Tab selection
  const [activeTab, setActiveTab] = useState('explorer');

  // Dedicated Skeleton & TMJ Kinematics Training State
  const [skeletonTrainingState, setSkeletonTrainingState] = useState({
    openingMm: 0,
    protrusionMm: 0,
    lateralMm: 0,
    mode: 'manual',
    activeClinicalCase: 'normal'
  });

  // Pathway timeline sequence runner states
  const [pathwayPlaying, setPathwayPlaying] = useState(false);
  const [pathwayStep, setPathwayStep] = useState(0);
  const [pathwaySteps, setPathwaySteps] = useState([]);

  const [showSettings, setShowSettings] = useState(false);
  const [settingsKeyInput, setSettingsKeyInput] = useState('');
  const [settingsOpenaiKeyInput, setSettingsOpenaiKeyInput] = useState(() => localStorage.getItem('soma_openai_api_key') || '');
  const [settingsModelInput, setSettingsModelInput] = useState(() => localStorage.getItem('soma_selected_model') || 'google/gemini-2.5-flash');

  const [isStateLocked, setIsStateLocked] = useState(() => !!initialLockedState);
  const [lockToast, setLockToast] = useState(null);
  const latestCameraRef = useRef(null);

  const [puterUser, setPuterUser] = useState(null);
  const [puterSignedIn, setPuterSignedIn] = useState(false);
  const [loadingPuterAuth, setLoadingPuterAuth] = useState(false);

  const checkPuterAuth = async () => {
    if (typeof window !== 'undefined' && window.puter) {
      setLoadingPuterAuth(true);
      try {
        const signedIn = await window.puter.auth.isSignedIn();
        setPuterSignedIn(signedIn);
        if (signedIn) {
          const user = await window.puter.auth.getUser();
          setPuterUser(user);
        } else {
          setPuterUser(null);
        }
      } catch (err) {
        console.error("Failed to fetch Puter session details:", err);
      } finally {
        setLoadingPuterAuth(false);
      }
    }
  };

  useEffect(() => {
    if (!showSettings) return;
    let cancelled = false;
    const syncAuth = async () => {
      if (typeof window !== 'undefined' && window.puter) {
        setLoadingPuterAuth(true);
        try {
          const signedIn = await window.puter.auth.isSignedIn();
          if (cancelled) return;
          setPuterSignedIn(signedIn);
          if (signedIn) {
            const user = await window.puter.auth.getUser();
            if (!cancelled) setPuterUser(user);
          } else {
            setPuterUser(null);
          }
        } catch (err) {
          console.error("Failed to fetch Puter session details:", err);
        } finally {
          if (!cancelled) setLoadingPuterAuth(false);
        }
      }
    };
    syncAuth();
    return () => {
      cancelled = true;
    };
  }, [showSettings]);

  const handlePuterSignIn = async () => {
    if (typeof window !== 'undefined' && window.puter) {
      try {
        await window.puter.auth.signIn();
        await checkPuterAuth();
      } catch (err) {
        console.error("Sign in failed:", err);
      }
    }
  };

  const handlePuterSignOut = async () => {
    if (typeof window !== 'undefined' && window.puter) {
      try {
        await window.puter.auth.signOut();
        setPuterSignedIn(false);
        setPuterUser(null);
      } catch (err) {
        console.error("Sign out failed:", err);
      }
    }
  };
  const [selectedSystem, setSelectedSystem] = useState(() => initialLockedState?.layers?.selectedSystem || 'Head');
  const [isPending, setIsPending] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  const [chatExpanded, setChatExpanded] = useState(false);
  const [showBody, setShowBody] = useState(() => initialLockedState?.layers?.showBody ?? false);
  const [showSkeleton, setShowSkeleton] = useState(() => initialLockedState?.layers?.showSkeleton ?? true);
  const [showCardio, setShowCardio] = useState(() => initialLockedState?.layers?.showCardio ?? false);
  const [showHeart, setShowHeart] = useState(() => initialLockedState?.layers?.showHeart ?? false);
  const [showNervous, setShowNervous] = useState(() => initialLockedState?.layers?.showNervous ?? false);
  const [nervousSubsystems, setNervousSubsystems] = useState(() => initialLockedState?.nervousSubsystems || {
    brain: true,
    cranialNerves: true,
    spinalCord: true,
    peripheralNerves: true,
    autonomic: true,
    specialSenses: true
  });
  const [showVisceral, setShowVisceral] = useState(() => initialLockedState?.layers?.showVisceral ?? false);
  const [showMuscular, setShowMuscular] = useState(() => initialLockedState?.layers?.showMuscular ?? false);
  const [showMuscularInsertions, setShowMuscularInsertions] = useState(() => initialLockedState?.layers?.showMuscularInsertions ?? false);
  const [visceralSubsystems, setVisceralSubsystems] = useState(() => initialLockedState?.visceralSubsystems || {
    digestive: true,
    respiratory: true,
    urinary: true,
    endocrine: true,
    reproductive: true
  });
  const [showLayerExplosion, setShowLayerExplosion] = useState(() => initialLockedState?.showLayerExplosion ?? false);
  const [heartbeatActive, setHeartbeatActive] = useState(() => initialLockedState?.heart?.heartbeatActive ?? false);
  const [heartbeatBpm, setHeartbeatBpm] = useState(() => initialLockedState?.heart?.heartbeatBpm ?? 72);
  const [breathingActive, setBreathingActive] = useState(() => initialLockedState?.visceral?.breathingActive ?? false);
  const [breathingRate, setBreathingRate] = useState(() => initialLockedState?.visceral?.breathingRate ?? 14);
  const [jawSpeechActive, setJawSpeechActive] = useState(false);
  const [jawSpeechPhoneme, setJawSpeechPhoneme] = useState('sentence');

  // ---- Scene Director: the AI narrates and the 3D body follows ----
  const [meshIndex, setMeshIndex] = useState(null);
  const [cursorOrgans, setCursorOrgans] = useState([]);   // structure being spoken right now
  const [cameraView, setCameraView] = useState(null);     // anterior | posterior | left | right
  const [narrationMode, setNarrationMode] = useState(() => localStorage.getItem('soma_narration_mode') !== 'off');
  useEffect(() => {
    let alive = true;
    loadMeshIndex(import.meta.env.BASE_URL).then((idx) => { if (alive) setMeshIndex(idx); })
      .catch((e) => console.warn('[Director] mesh manifest unavailable; narration disabled:', e.message));
    return () => { alive = false; };
  }, []);
  const narrator = useSceneDirector({
    index: meshIndex,
    scene: {
      showBody, showSkeleton, showCardio, showHeart, showNervous, showVisceral, showMuscular, showMuscularInsertions,
      setShowBody, setShowSkeleton, setShowCardio, setShowHeart, setShowNervous, setShowVisceral, setShowMuscular, setShowMuscularInsertions,
      layerOpacities, setLayerOpacities,
      nervousSubsystems, setNervousSubsystems, visceralSubsystems, setVisceralSubsystems,
      clipX, clipY, clipZ, clipEnabledX, clipEnabledY, clipEnabledZ,
      setClipX, setClipY, setClipZ, setClipEnabledX, setClipEnabledY, setClipEnabledZ,
      heartbeatActive, setHeartbeatActive,
      activeOrgan, setActiveOrgan, highlightedOrgans, setHighlightedOrgans,
      setCursorOrgans, setCameraView, setJawSpeechActive, setJawSpeechPhoneme,
    },
  });
  const [jawSpeechAngle, setJawSpeechAngle] = useState(0);
  const [customPhonicsText, setCustomPhonicsText] = useState('SOMA Anatomy');
  const [isAlphabetTourActive, setIsAlphabetTourActive] = useState(false);
  const tourIntervalRef = useRef(null);

  const playPhonemeWithAudio = (key) => {
    if (tourIntervalRef.current) {
      clearInterval(tourIntervalRef.current);
      tourIntervalRef.current = null;
      setIsAlphabetTourActive(false);
    }
    setShowSkeleton(true);
    setJawSpeechActive(true);
    setJawSpeechPhoneme(key);
    setJawSpeechAngle(0);

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const profile = PHONICS_A_TO_Z[key];
      const spokenText = profile ? profile.name.split('/')[1] || key : key;
      const utter = new SpeechSynthesisUtterance(spokenText);
      utter.rate = 0.9;
      window.speechSynthesis.speak(utter);
    }
  };

  const playCustomTextSequence = (text) => {
    if (!text || !text.trim()) return;
    if (tourIntervalRef.current) {
      clearInterval(tourIntervalRef.current);
      tourIntervalRef.current = null;
      setIsAlphabetTourActive(false);
    }
    setShowSkeleton(true);
    setJawSpeechActive(true);
    setJawSpeechPhoneme('sentence');
    setJawSpeechAngle(0);

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.0;
      utter.pitch = 1.0;
      utter.onend = () => {
        setJawSpeechActive(false);
      };
      window.speechSynthesis.speak(utter);
    }
  };

  const runAlphabetTour = () => {
    if (isAlphabetTourActive) {
      if (tourIntervalRef.current) clearInterval(tourIntervalRef.current);
      tourIntervalRef.current = null;
      setIsAlphabetTourActive(false);
      setJawSpeechActive(false);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      return;
    }

    const letters = Object.keys(PHONICS_A_TO_Z);
    let idx = 0;
    setShowSkeleton(true);
    setJawSpeechActive(true);
    setJawSpeechAngle(0);
    setIsAlphabetTourActive(true);

    const step = () => {
      if (idx >= letters.length) {
        if (tourIntervalRef.current) clearInterval(tourIntervalRef.current);
        tourIntervalRef.current = null;
        setIsAlphabetTourActive(false);
        setJawSpeechActive(false);
        return;
      }
      const key = letters[idx];
      setJawSpeechPhoneme(key);
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(key);
        utter.rate = 1.1;
        window.speechSynthesis.speak(utter);
      }
      idx++;
    };

    step();
    tourIntervalRef.current = setInterval(step, 850);
  };

  const handleToggleLayerExplosion = () => {
    setShowLayerExplosion(prev => !prev);
  };

  const handleToggleNervous = (checked) => {
    setShowNervous(checked);
    if (checked) {
      const allOff = Object.values(nervousSubsystems).every(v => !v);
      if (allOff) {
        setNervousSubsystems({
          brain: true,
          cranialNerves: true,
          spinalCord: true,
          peripheralNerves: true,
          autonomic: true,
          specialSenses: true
        });
      }
    }
  };

  const handleToggleNervousSubsystem = (key) => {
    setNervousSubsystems(prev => {
      const next = { ...prev, [key]: !prev[key] };
      const anyOn = Object.values(next).some(v => v);
      if (anyOn && !showNervous) {
        setShowNervous(true);
      }
      return next;
    });
  };

  const handleSelectAllNervous = (enabled) => {
    setNervousSubsystems({
      brain: enabled,
      cranialNerves: enabled,
      spinalCord: enabled,
      peripheralNerves: enabled,
      autonomic: enabled,
      specialSenses: enabled
    });
    if (enabled && !showNervous) {
      setShowNervous(true);
    }
  };

  const handleToggleVisceral = (checked) => {
    setShowVisceral(checked);
    if (checked) {
      setLayerOpacities(prev => ({
        ...prev,
        visceral: prev.visceral < 0.5 ? 1.0 : prev.visceral
      }));
      const allOff = Object.values(visceralSubsystems).every(v => !v);
      if (allOff) {
        setVisceralSubsystems({
          digestive: true,
          respiratory: true,
          urinary: true,
          endocrine: true,
          reproductive: true
        });
      }
    }
  };

  const handleToggleVisceralSubsystem = (key) => {
    setLayerOpacities(prev => ({
      ...prev,
      visceral: prev.visceral < 0.5 ? 1.0 : prev.visceral
    }));
    setVisceralSubsystems(prev => {
      const next = { ...prev, [key]: !prev[key] };
      const anyOn = Object.values(next).some(v => v);
      if (anyOn && !showVisceral) {
        setShowVisceral(true);
      }
      return next;
    });
  };

  const handleSelectAllVisceral = (enabled) => {
    if (enabled) {
      setLayerOpacities(prev => ({
        ...prev,
        visceral: prev.visceral < 0.5 ? 1.0 : prev.visceral
      }));
    }
    setVisceralSubsystems({
      digestive: enabled,
      respiratory: enabled,
      urinary: enabled,
      endocrine: enabled,
      reproductive: enabled
    });
    if (enabled && !showVisceral) {
      setShowVisceral(true);
    }
  };

  const handleSelectOrganRef = useRef(null);

  // Central State Dispatcher (Synchronizing viewport controls, UI sliders, and AI)
  const dispatch = (action) => {
    console.log('[Dispatcher] Dispatched Action:', action);
    switch (action.type) {
      case 'SELECT_ORGAN':
        handleSelectOrganRef.current?.(action.organId);
        break;
      case 'HIGHLIGHT_ORGANS':
        setHighlightedOrgans(action.organIds || []);
        break;
      case 'ISOLATE_SYSTEM': {
        const sys = action.system.toLowerCase();
        setShowBody(sys === 'body');
        setShowSkeleton(sys === 'skeleton' || sys === 'skeletal');
        setShowCardio(sys === 'cardiovascular' || sys === 'cardio' || sys === 'heart');
        setShowHeart(sys === 'heart');
        setShowNervous(sys === 'nervous');
        setShowVisceral(sys === 'visceral');
        setShowMuscular(sys === 'muscular');
        setShowMuscularInsertions(sys === 'muscular insertions' || sys === 'muscular_insertions');
        break;
      }
      case 'SET_TRANSPARENCY':
        setLayerOpacities(prev => ({
          ...prev,
          [action.layer]: action.value
        }));
        break;
      case 'RESET_CAMERA':
        handleResetCamera();
        break;
      case 'SLICE_ANATOMY':
        if (action.axis === 'X') {
          setClipX(action.height);
          setClipEnabledX(action.enabled);
        } else if (action.axis === 'Y') {
          setClipY(action.height);
          setClipEnabledY(action.enabled);
        } else if (action.axis === 'Z') {
          setClipZ(action.height);
          setClipEnabledZ(action.enabled);
        }
        break;
      case 'SET_ARRHYTHMIA':
        setEnableArrhythmia(action.arrhythmia || 'none');
        if (action.arrhythmia && action.arrhythmia !== 'none') {
          setHeartbeatActive(true);
          setShowHeart(true);
        }
        break;
      case 'PLAY_PATHWAY':
        startPathway(action.pathway);
        break;
      default:
        console.warn('[Dispatcher] Unrecognized Action Type:', action.type);
    }
  };

  const [playingMessageIndex, setPlayingMessageIndex] = useState(null);

  // Text-To-Speech (TTS) voice announcer connected to Skeleton Jaw & Lower Teeth Speech Kinematics
  const speakAnatomy = (text, forceSpeak = false, msgIndex = null) => {
    if (!enableTTS && !forceSpeak) return;
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    if (msgIndex !== null && playingMessageIndex === msgIndex) {
      window.speechSynthesis.cancel();
      setJawSpeechActive(false);
      setPlayingMessageIndex(null);
      return;
    }
    
    // Clean markdown symbols, highlight tags and commands from narration output
    const cleanText = text
      .replace(/\[Highlight:.*?\]/g, '')
      .replace(/\[COMMANDS\][\s\S]*?\[\/COMMANDS\]/g, '')
      .replace(/[#*_`]/g, '')
      .trim();

    if (!cleanText) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;

    // Activate synchronous jaw & lower teeth speech articulation
    setJawSpeechActive(true);
    setJawSpeechPhoneme('sentence');
    setJawSpeechAngle(0);
    setPlayingMessageIndex(msgIndex);

    utterance.onend = () => {
      setJawSpeechActive(false);
      setPlayingMessageIndex(null);
    };
    utterance.onerror = () => {
      setJawSpeechActive(false);
      setPlayingMessageIndex(null);
    };

    window.speechSynthesis.speak(utterance);
  };

  // Speech-To-Text (STT) mic listener with live interim transcription
  const toggleSpeechRecognition = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMessages(prev => [
        ...prev,
        { role: 'ai', text: 'Speech recognition is not supported in this browser. Please use Chrome, Edge, or Safari.' }
      ]);
      return;
    }

    if (isListening && speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch (err) {
        console.warn('[STT] Stop error:', err);
      }
      setIsListening(false);
      return;
    }

    try {
      const rec = new SpeechRec();
      speechRecognitionRef.current = rec;
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.continuous = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        setIsListening(true);
        console.log('[STT] Voice dictation listening...');
      };

      rec.onresult = (e) => {
        let fullTranscript = '';
        for (let i = 0; i < e.results.length; i++) {
          fullTranscript += e.results[i][0].transcript;
        }
        setInput(fullTranscript);
      };

      rec.onerror = (e) => {
        console.error('[STT] Recognition error:', e.error);
        setIsListening(false);
      };

      rec.onend = () => {
        setIsListening(false);
      };

      rec.start();
    } catch (err) {
      console.error('[STT] Failed to start speech recognition:', err);
      setIsListening(false);
    }
  };

  // Timeline runner pathways
  const startPathway = (pathwayId) => {
    let steps = [];
    if (pathwayId === 'cardiac_cycle') {
      steps = [
        { organId: 'Heart.Right atrium.l.001', text: "Atrial Systole: Atria contract, pushing blood through tricuspid and mitral valves into ventricles.", duration: 4000 },
        { organId: 'Heart.Left ventricle.l.001', text: "Ventricular Systole: Ventricles contract, ejecting blood into pulmonary artery and aorta under high pressure.", duration: 5000 },
        { organId: 'Heart.Mitral valve.r.001', text: "Diastole & Recoil: Ventricles relax, and semilunar valves snap shut (creating S2 'dub' heartbeat sound cue).", duration: 4500 }
      ];
    } else if (pathwayId === 'cervical_nerve') {
      steps = [
        { organId: 'Neck.Cervical plexus.l.001', text: "Cervical plexus (roots C1-C4) coordinates autonomic/sensory innervation for the neck and upper thorax.", duration: 4500 },
        { organId: 'Chest.Phrenic nerve.l.001', text: "Phrenic nerve path: Passes down from cervical segments, running between heart and lungs to reach diaphragm.", duration: 4500 },
        { organId: 'Chest.Diaphragm.l.001', text: "Respiration endpoint: Diaphragmatic contraction pulls down chest cavity volume, driving inhalation.", duration: 5000 }
      ];
    } else if (pathwayId === 'swallowing_reflex') {
      steps = [
        { organId: 'Head.Tongue.l.001', text: "Oral Phase: Tongue elevates and rolls back the food bolus towards the posterior oropharynx wall.", duration: 4500 },
        { organId: 'Neck.Epiglottis.l.001', text: "Pharyngeal Phase: Laryngeal elevation closes the epiglottis flap, blocking the trachea airway path.", duration: 5000 },
        { organId: 'Abdomen.Oesophagus.l.001', text: "Esophageal Phase: Upper sphincter relaxes, and wave-like peristalsis pushes bolus down to stomach entryway.", duration: 4500 }
      ];
    }
    
    if (steps.length > 0) {
      setPathwaySteps(steps);
      setPathwayStep(0);
      setPathwayPlaying(true);
      handleSelectOrgan(steps[0].organId);
    }
  };

  useEffect(() => {
    if (!pathwayPlaying || pathwaySteps.length === 0) return;
    
    const currentStep = pathwaySteps[pathwayStep];
    const timer = setTimeout(() => {
      if (pathwayStep < pathwaySteps.length - 1) {
        const nextIdx = pathwayStep + 1;
        setPathwayStep(nextIdx);
        handleSelectOrganRef.current?.(pathwaySteps[nextIdx].organId);
      } else {
        setPathwayPlaying(false);
        setPathwaySteps([]);
        setPathwayStep(0);
      }
    }, currentStep.duration);
    
    return () => clearTimeout(timer);
  }, [pathwayPlaying, pathwayStep, pathwaySteps]);

  // AI JSON commands parser
  const executeAICommands = (responseText) => {
    try {
      const match = responseText.match(/\[COMMANDS\]([\s\S]*?)\[\/COMMANDS\]/);
      if (match && match[1]) {
        const cleanJson = match[1].trim();
        const commands = JSON.parse(cleanJson);
        if (Array.isArray(commands)) {
          commands.forEach((cmd) => {
            let type = '';
            if (cmd.action === 'zoomToOrgan') type = 'SELECT_ORGAN';
            else if (cmd.action === 'highlightOrgans') type = 'HIGHLIGHT_ORGANS';
            else if (cmd.action === 'isolateSystem') type = 'ISOLATE_SYSTEM';
            else if (cmd.action === 'setTransparency') type = 'SET_TRANSPARENCY';
            else if (cmd.action === 'sliceAnatomy') type = 'SLICE_ANATOMY';
            else if (cmd.action === 'playPathway') type = 'PLAY_PATHWAY';
            else if (cmd.action === 'resetCamera') type = 'RESET_CAMERA';
            else if (cmd.action === 'setArrhythmia') type = 'SET_ARRHYTHMIA';

            if (type) {
              dispatch({
                type,
                organId: cmd.organId,
                organIds: cmd.organIds,
                system: cmd.system,
                layer: cmd.layer,
                value: cmd.value,
                axis: cmd.axis,
                height: cmd.height,
                enabled: cmd.enabled,
                pathway: cmd.pathway,
                arrhythmia: cmd.type || cmd.arrhythmia
              });
            }
          });
        }
      }
    } catch (err) {
      console.error('[AI Commands] Failed to parse:', err);
    }
  };

  const { active, progress } = useProgress();
  const [showLoader, setShowLoader] = useState(true);
  const [fadeOut, setFadeOut] = useState(false);
  // The splash is for the initial view only. Layers now load on demand, so
  // re-opening the full-screen loader every time a layer is switched on would
  // make the app feel stuck for the duration of a 50 MB download.
  const initialLoadDoneRef = useRef(false);

  useEffect(() => {
    if (initialLoadDoneRef.current) return;
    if (!active && progress === 100) {
      initialLoadDoneRef.current = true;
      queueMicrotask(() => setFadeOut(true));
      const timer = setTimeout(() => {
        setShowLoader(false);
      }, 800);
      return () => clearTimeout(timer);
    } else {
      queueMicrotask(() => {
        setShowLoader(true);
        setFadeOut(false);
      });
    }
  }, [active, progress]);

  const [tourActive, setTourActive] = useState(false);
  const [tourRegions, setTourRegions] = useState([]);
  const [tourIndex, setTourIndex] = useState(0);
  const [tourPlaying, setTourPlaying] = useState(false);
  const [manualFocus, setManualFocus] = useState(false);

  // Auto-play timer for the tour
  useEffect(() => {
    let timer;
    if (tourActive && tourPlaying) {
      timer = setInterval(() => {
        setTourIndex((prev) => {
          if (prev >= tourRegions.length - 1) {
            setTourPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, 4000); // 4 seconds per step
    }
    return () => clearInterval(timer);
  }, [tourActive, tourPlaying, tourRegions.length]);

  // Handle camera & selection updates when step index changes
  useEffect(() => {
    if (tourActive && tourRegions.length > 0 && tourRegions[tourIndex]) {
      const currentStep = tourRegions[tourIndex];
      queueMicrotask(() => {
        setActiveOrgan(currentStep.keys[0]);
        setHighlightedOrgans(currentStep.keys);
      });
    }
  }, [tourIndex, tourActive, tourRegions]);

  const handleTriggerHighlight = (organIds, label) => {
    setActiveOrgan(null);
    setHighlightedOrgans(organIds);
    setInput(`/${label}`);
  };

  const handleSelectSystem = (sys) => {
    setSelectedSystem(sys);

    // Highlight all organs in this system (body, skeleton, cardio, or heart)
    const bodyOrganIds = Object.keys(anatomyData).filter(
      key => anatomyData[key].system.toLowerCase() === sys.toLowerCase()
    );
    const skeletonOrganIds = Object.keys(skeletonAnatomyData).filter(
      key => skeletonAnatomyData[key].system.toLowerCase() === sys.toLowerCase()
    );
    const cardioOrganIds = Object.keys(cardioAnatomyData).filter(
      key => cardioAnatomyData[key].system.toLowerCase() === sys.toLowerCase()
    );
    const heartOrganIds = Object.keys(heartAnatomyData).filter(
      key => heartAnatomyData[key].system.toLowerCase() === sys.toLowerCase()
    );
    const nervousOrganIds = Object.keys(nervousAnatomyData).filter(
      key => nervousAnatomyData[key].system.toLowerCase() === sys.toLowerCase()
    );
    const visceralOrganIds = Object.keys(visceralAnatomyData).filter(
      key => visceralAnatomyData[key].system.toLowerCase() === sys.toLowerCase()
    );
    const muscularOrganIds = Object.keys(muscularAnatomyData);
    const muscularInsOrganIds = Object.keys(muscularInsertionsData);

    const organIds = sys === "Cardiovascular" ? cardioOrganIds :
      (sys === "Heart" ? heartOrganIds :
        (sys === "Nervous" ? nervousOrganIds :
          (sys === "Visceral" ? visceralOrganIds :
            (sys === "Skeleton" ? skeletonOrganIds :
              (sys === "Muscular" ? muscularOrganIds :
                (sys === "Muscular Insertions" ? muscularInsOrganIds : bodyOrganIds))))));

    if (sys === "Cardiovascular") {
      setShowCardio(true);
      setShowHeart(true);
      setShowBody(false);
      setShowSkeleton(false);
      setShowNervous(false);
      setShowVisceral(false);
      setShowMuscular(false);
      setShowMuscularInsertions(false);
    } else if (sys === "Heart") {
      setShowHeart(true);
      setShowCardio(true);
      setShowBody(false);
      setShowSkeleton(false);
      setShowNervous(false);
      setShowVisceral(false);
      setShowMuscular(false);
      setShowMuscularInsertions(false);
    } else if (sys === "Nervous") {
      setShowNervous(true);
      setShowHeart(false);
      setShowCardio(false);
      setShowBody(false);
      setShowSkeleton(false);
      setShowVisceral(false);
      setShowMuscular(false);
      setShowMuscularInsertions(false);
    } else if (sys === "Visceral") {
      setShowVisceral(true);
      setShowNervous(false);
      setShowHeart(false);
      setShowCardio(false);
      setShowBody(false);
      setShowSkeleton(false);
      setShowMuscular(false);
      setShowMuscularInsertions(false);
    } else if (sys === "Muscular") {
      setShowMuscular(true);
      setShowMuscularInsertions(false);
      setShowBody(false);
      setShowSkeleton(false);
      setShowCardio(false);
      setShowHeart(false);
      setShowNervous(false);
      setShowVisceral(false);
    } else if (sys === "Muscular Insertions") {
      setShowMuscularInsertions(true);
      setShowMuscular(false);
      setShowSkeleton(true);
      setShowBody(false);
      setShowCardio(false);
      setShowHeart(false);
      setShowNervous(false);
      setShowVisceral(false);
    } else if (sys === "Skeleton") {
      setShowSkeleton(true);
      setShowBody(false);
      setShowCardio(false);
      setShowHeart(false);
      setShowNervous(false);
      setShowVisceral(false);
      setShowMuscular(false);
      setShowMuscularInsertions(false);
    } else {
      setShowBody(true);
      setShowSkeleton(false);
      setShowCardio(false);
      setShowHeart(false);
      setShowNervous(false);
      setShowVisceral(false);
      setShowMuscular(false);
      setShowMuscularInsertions(false);
    }

    setActiveOrgan(null);
    if (sys === "Muscular" || sys === "Muscular Insertions" || (organIds && organIds.length > 50)) {
      setHighlightedOrgans([]);
    } else {
      setHighlightedOrgans(organIds);
    }
    setInput(`/${sys}`);
  };

  useEffect(() => {
    if (showSettings) {
      queueMicrotask(() => setSettingsKeyInput(apiKey));
    }
  }, [showSettings, apiKey]);

  const wasMobile = useRef(isMobile);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile !== wasMobile.current) {
        if (mobile) {
          setSidebarOpen(false);
        } else {
          setSidebarOpen(true);
        }
        wasMobile.current = mobile;
      }
    };
    window.addEventListener('resize', handleResize);
    wasMobile.current = window.innerWidth < 768;
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [messages, setMessages] = useState([
    {
      role: 'ai',
      text: "### Welcome to SOMA\nI am your educational 3D anatomy tutor.\n\n* **Select a region** directly on the 3D model in the center to examine it.\n* **Browse systems** using the explorer on the right (toggle with the sidebar arrow icon in the top header).\n* **Ask a question** about any anatomical area in the input below.\n\n*AI Tutor: Connect a Puter profile (keyless) or add a Gemini / OpenAI API key via the gear icon in SOMA Explorer.*\n\n> *Educational use only — not medical advice. AI responses may contain inaccuracies.*"
    }
  ]);

  const messagesEndRef = useRef(null);

  // Scroll chat to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isPending]);

  // Save API Keys and Model selection to localStorage
  const handleSaveApiKey = (key, openaiKey, model) => {
    setApiKey(key);
    localStorage.setItem('soma_gemini_api_key', key);
    
    setOpenaiApiKey(openaiKey);
    localStorage.setItem('soma_openai_api_key', openaiKey || '');

    setClaudeApiKey(settingsClaudeKeyInput);
    localStorage.setItem('soma_claude_api_key', settingsClaudeKeyInput || '');
    
    setSelectedModel(model);
    localStorage.setItem('soma_selected_model', model || 'google/gemini-2.5-flash');
    
    setShowSettings(false);
  };

  // Selects an organ and updates active states
  const handleSelectOrgan = (organId) => {
    setActiveOrgan(organId);
    setHighlightedOrgans([]); // Clear any bulk highlights when focusing a single organ
    if (tourActive) {
      setTourPlaying(false);
      setManualFocus(true);
    }

    // Auto-enable visibility for the corresponding system layer
    if (organId) {
      const isHeartName = (name) => {
        const lower = name.toLowerCase();
        return (
          lower.includes('heart') ||
          lower.includes('atrium') ||
          lower.includes('ventricle') ||
          lower.includes('coronary') ||
          lower.includes('valve') ||
          lower.includes('leaflet') ||
          lower.includes('cusp') ||
          lower.includes('papillary') ||
          lower.includes('septum') ||
          lower.includes('circumflex') ||
          lower.includes('interventricular') ||
          lower.includes('myocardium') ||
          lower.includes('cardiac') ||
          lower.includes('auricle') ||
          lower.includes('mitral') ||
          lower.includes('tricuspid') ||
          lower.includes('chordae') ||
          lower.includes('atrioventricular') ||
          lower.includes('trabeculae') ||
          lower.includes('marginal')
        );
      };

      if (heartAnatomyData[organId] || isHeartName(organId)) {
        setShowHeart(true);
      } else if (cardioAnatomyData[organId]) {
        setShowCardio(true);
      } else if (nervousAnatomyData[organId]) {
        setShowNervous(true);
      } else if (visceralAnatomyData[organId]) {
        setShowVisceral(true);
      } else if (skeletonAnatomyData[organId]) {
        setShowSkeleton(true);
      } else if (muscularAnatomyData[organId]) {
        setShowMuscular(true);
      } else if (muscularInsertionsData[organId]) {
        setShowMuscularInsertions(true);
      }
    }

    // If the organ exists in our database, add a clean informational note in the chat
    const data = anatomyData[organId] || skeletonAnatomyData[organId] || cardioAnatomyData[organId] || heartAnatomyData[organId] || nervousAnatomyData[organId] || visceralAnatomyData[organId];
    if (data) {
      setInput(`/${data.name}`);
      setMessages((prev) => [
        ...prev,
        {
          role: 'system',
          text: `Selected: **${data.name}** (${data.system} System)`
        }
      ]);
    }
  };

  // Perform search / AI query
  const findMatchingRegions = (queryText) => {
    const cleanQuery = queryText.startsWith('/') ? queryText.substring(1).trim().toLowerCase() : queryText.trim().toLowerCase();
    if (!cleanQuery) return [];

    const matchedKeys = new Set();

    const checkMatch = (key, data) => {
      const systemName = data.system.toLowerCase();
      const regionName = data.name.toLowerCase();
      const cleanRegion = data.name.replace(/(Left|Right|Central)\s*/i, '').trim().toLowerCase();
      const idLower = key.toLowerCase();
      const idParts = key.split('.');
      const baseId = idParts.slice(0, 2).join('.').toLowerCase(); // ignore side and index

      // Check system name match, region name match, clean region name match, ID match, base ID match
      if (systemName === cleanQuery ||
        regionName === cleanQuery ||
        cleanRegion === cleanQuery ||
        idLower === cleanQuery ||
        baseId === cleanQuery ||
        systemName.includes(cleanQuery) ||
        regionName.includes(cleanQuery) ||
        cleanRegion.includes(cleanQuery) ||
        idLower.includes(cleanQuery) ||
        baseId.includes(cleanQuery)) {
        matchedKeys.add(key);
      }
    };

    Object.keys(anatomyData).forEach(key => checkMatch(key, anatomyData[key]));
    Object.keys(skeletonAnatomyData).forEach(key => checkMatch(key, skeletonAnatomyData[key]));
    Object.keys(cardioAnatomyData).forEach(key => checkMatch(key, cardioAnatomyData[key]));
    Object.keys(heartAnatomyData).forEach(key => checkMatch(key, heartAnatomyData[key]));
    Object.keys(nervousAnatomyData).forEach(key => checkMatch(key, nervousAnatomyData[key]));
    Object.keys(visceralAnatomyData).forEach(key => checkMatch(key, visceralAnatomyData[key]));

    // Group the keys by their base region (System.RegionName)
    // e.g. group "Head.Frontal region.l.001" and "Head.Frontal region.r.001" together
    const grouped = {};
    matchedKeys.forEach(key => {
      const parts = key.split('.');
      const baseName = parts.slice(0, 2).join('.'); // "Head.Frontal region"
      if (!grouped[baseName]) {
        const data = anatomyData[key] || skeletonAnatomyData[key] || cardioAnatomyData[key] || heartAnatomyData[key] || nervousAnatomyData[key] || visceralAnatomyData[key];
        const cleanLabel = data.name.replace(/(Left|Right|Central)\s*/i, '');
        grouped[baseName] = {
          name: cleanLabel,
          system: data.system,
          keys: []
        };
      }
      grouped[baseName].keys.push(key);
    });

    return Object.values(grouped); // returns list of { name, system, keys: [] }
  };

  useEffect(() => {
    handleSelectOrganRef.current = handleSelectOrgan;
  });

  // Performs command processing and AI/Offline tutoring queries
  const triggerSlashCommand = async (userText, currentMessages = messages) => {
    if (isPending) return;

    // Check if query matches any regions/systems in SOMA
    const matchedRegions = findMatchingRegions(userText);

    if (matchedRegions.length > 0) {
      const allKeys = matchedRegions.flatMap(r => r.keys);
      const newMessages = [...currentMessages, { role: 'user', text: userText }];
      setMessages(newMessages);

      // If exactly one region matched (e.g. Left/Right Frontal Region)
      if (matchedRegions.length === 1) {
        handleSelectOrgan(matchedRegions[0].keys[0]);
        // Also highlight all keys of this region (both sides)
        setHighlightedOrgans(matchedRegions[0].keys);
        return;
      }

      // Highlight all matched keys
      setActiveOrgan(null);
      setHighlightedOrgans(allKeys);

      // Build chat response with list of regions and descriptions
      let responseText = `### 🔍 Matches found for "${userText}":\n`;
      matchedRegions.forEach((r) => {
        const data = anatomyData[r.keys[0]] || skeletonAnatomyData[r.keys[0]] || cardioAnatomyData[r.keys[0]] || heartAnatomyData[r.keys[0]] || nervousAnatomyData[r.keys[0]] || visceralAnatomyData[r.keys[0]];
        responseText += `* **${r.name}** (${r.system} System): ${data.description}\n`;
      });

      responseText += `\n*Note: Found ${matchedRegions.length} matching regions. Click the button below to take an interactive tour.*`;

      setMessages([
        ...newMessages,
        {
          role: 'ai',
          text: responseText,
          tourRegions: matchedRegions
        }
      ]);
      return;
    }

    setIsPending(true);
    const newMessages = [...currentMessages, { role: 'user', text: userText }];
    setMessages(newMessages);

    if (apiKey || openaiApiKey || claudeApiKey || (typeof window !== 'undefined' && window.puter)) {
      // ONLINE MODE: Call Gemini
      try {
        // 3D narration: the AI returns a directed script (what to say + what to show),
        // and the Director performs it on the 3D body.
        if (narrationMode && meshIndex) {
          try {
            const directed = await askSceneDirector({
              messages: newMessages, index: meshIndex, apiKey, openaiApiKey, claudeApiKey,
              selectedModel, selectedOrganId: activeOrgan,
            });
            if (directed.warnings.length) console.warn('[Director] script warnings:', directed.warnings);
            setMessages([...newMessages, { role: 'ai', text: directed.text, narrated: true, followups: directed.script.followups }]);
            narrator.play(directed.script);
            return;
          } catch (directorError) {
            console.warn('[Director] falling back to the normal tutor:', directorError.message);
          }
        }
        const response = await askGeminiTutor(newMessages, apiKey, openaiApiKey, selectedModel, activeOrgan);

        // Parse and execute commands
        executeAICommands(response.text);

        // Clean up commands block for clean presentation
        const cleanText = response.text.replace(/\[COMMANDS\][\s\S]*?\[\/COMMANDS\]/g, '').trim();

        setMessages([
          ...newMessages,
          { role: 'ai', text: cleanText }
        ]);

        // Narration on: act the answer out on the 3D body (structures are highlighted as they are spoken).
        // Otherwise: speak it if TTS is enabled, as before.
        if (narrationMode && meshIndex) {
          narrator.play(scriptFromText(cleanText, meshIndex));
        } else {
          speakAnatomy(cleanText);
        }

        if (response.highlight) {
          const ontologyNode = getOrganNode(response.highlight);
          const targetHighlight = response.highlight.toLowerCase();
          const matchedNode = ontologyNode ? ontologyNode.id : (
            Object.keys(anatomyData).find(
              key => key.toLowerCase() === targetHighlight ||
                key.toLowerCase().includes(targetHighlight)
            ) || Object.keys(skeletonAnatomyData).find(
              key => key.toLowerCase() === targetHighlight ||
                key.toLowerCase().includes(targetHighlight)
            ) || Object.keys(cardioAnatomyData).find(
              key => key.toLowerCase() === targetHighlight ||
                key.toLowerCase().includes(targetHighlight)
            ) || Object.keys(heartAnatomyData).find(
              key => key.toLowerCase() === targetHighlight ||
                key.toLowerCase().includes(targetHighlight)
            ) || Object.keys(nervousAnatomyData).find(
              key => key.toLowerCase() === targetHighlight ||
                key.toLowerCase().includes(targetHighlight)
            ) || Object.keys(visceralAnatomyData).find(
              key => key.toLowerCase() === targetHighlight ||
                key.toLowerCase().includes(targetHighlight)
            )
          );
          if (matchedNode) {
            if (targetHighlight.includes('heart') || matchedNode.toLowerCase().includes('heart')) {
              setShowHeart(true);
            }
            handleSelectOrgan(matchedNode);
          }
        }

        if (response.animation) {
          const anim = response.animation.toLowerCase();
          if (anim.includes('blood') || anim.includes('heart') || anim.includes('pulse') || anim.includes('flow')) {
            setShowHeart(true);
            setHeartbeatActive(true);
          }
        }
      } catch (error) {
        const providerName = openaiApiKey ? 'OpenAI API' : apiKey ? 'Gemini API' : 'Puter AI';
        setMessages([
          ...newMessages,
          { role: 'ai', text: `**Error calling ${providerName}:** ${error.message}\n\n*Falling back to offline dictionary search.*` }
        ]);
        triggerOfflineSearch(userText, newMessages);
      } finally {
        setIsPending(false);
      }
    } else {
      // OFFLINE MODE: Local dictionary lookup
      setTimeout(() => {
        triggerOfflineSearch(userText, newMessages);
        setIsPending(false);
      }, 500);
    }
  };

  // Perform search / AI query from Form submission
  const handleSendQuery = async (e) => {
    e?.preventDefault();
    if (!input.trim() || isPending) return;

    const userText = input.trim();
    setInput('');
    triggerSlashCommand(userText);
  };

  // Search local knowledge base for matches
  const triggerOfflineSearch = (query, currentMessages) => {
    const lowerQuery = query.toLowerCase();

    // 1. Detect query intent
    const isClinical = ['pain', 'hurt', 'clinical', 'disease', 'symptom', 'sign', 'effect', 'problem', 'doctor', 'medical', 'condition', 'significance', 'pathology', 'fracture'].some(word => lowerQuery.includes(word));
    const isFunction = ['function', 'do', 'role', 'work', 'action', 'use', 'purpose', 'job', 'mechanism', 'physiology'].some(word => lowerQuery.includes(word));

    let bestMatchKey = null;
    let bestMatchData = null;
    let matchScore = 0;

    // Score every dataset the same way. Ties keep the first (body → … → insertions).
    for (const [, dataset] of ANATOMY_SOURCES) {
      for (const key of Object.keys(dataset)) {
        const item = dataset[key];
        if (!item?.name) continue;
        const name = item.name.toLowerCase();

        let score = 0;
        if (lowerQuery.includes(name)) score += 10;
        if (lowerQuery.includes(String(item.id || key).toLowerCase())) score += 8;

        const cleanRegionName = item.name.replace(/(Left|Right|Central)/, '').trim().toLowerCase();
        if (lowerQuery.includes(cleanRegionName)) score += 5;

        if (score > matchScore) {
          matchScore = score;
          bestMatchKey = key;
          bestMatchData = item;
        }
      }
    }

    if (bestMatchKey && bestMatchData && matchScore > 0) {
      const data = bestMatchData;
      setActiveOrgan(bestMatchKey);
      setHighlightedOrgans([bestMatchKey]); // Highlight the organ

      const fnText = isGenericTemplateText(data.function)
        ? 'No detailed functional summary available yet for this structure.'
        : data.function;
      const clinText = isGenericTemplateText(data.clinical)
        ? 'No specific clinical notes available yet for this structure.'
        : data.clinical;

      let responseText;
      if (isClinical) {
        responseText = `### 🏥 Clinical Notes: ${data.name}
**Primary Clinical Significance:**
> ${clinText}

---
**Overview:**
${data.description}

**Functional Role:**
${fnText}
`;
      } else if (isFunction) {
        responseText = `### ⚙️ Functional Role: ${data.name}
**Primary Function:**
> ${fnText}

---
**Overview:**
${data.description}

**Clinical Significance:**
${clinText}
`;
      } else {
        responseText = `### 📘 ${data.name} (${data.system} System)
**Description:**
${data.description}

**Function:**
${fnText}

**Clinical Significance:**
${clinText}
`;
      }

      responseText += `\n\n*Note: Running in offline lookup mode. Connect a Puter profile or configure an API key in Settings for interactive tutoring.*`;

      setMessages([
        ...currentMessages,
        {
          role: 'ai',
          text: responseText
        }
      ]);
    } else {
      // Find suggestions (fuzzy search for related regions)
      const suggestions = [];
      const queryWords = lowerQuery.split(/\s+/).filter(w => w.length > 2);

      if (queryWords.length > 0) {
        const checkSuggest = (key, data) => {
          const name = data.name.toLowerCase();
          const matches = queryWords.filter(word => name.includes(word) || key.toLowerCase().includes(word));
          if (matches.length > 0 && !suggestions.some(s => s.key === key)) {
            suggestions.push({ key, name: data.name, score: matches.length });
          }
        };

        for (const [, dataset] of ANATOMY_SOURCES) {
          Object.keys(dataset).forEach(key => checkSuggest(key, dataset[key]));
        }
        suggestions.sort((a, b) => b.score - a.score);
      }

      let responseText = `I couldn't find a specific anatomical region matching **"${query}"** in the offline dictionary.\n\n`;

      if (suggestions.length > 0) {
        responseText += `Here are some related regions you can explore:`;
        suggestions.slice(0, 5).forEach(s => {
          responseText += `\n* Click /${s.name} to view details and highlight the region.`;
        });
      } else {
        responseText += `Try checking out these popular anatomical systems and regions:
* Click /head to show all regions in the Head.
* Click /abdomen to show all regions in the Abdomen.
* Click /Femur to inspect the thigh bone.
* Click /Frontal bone to inspect the skull forehead.`;
      }

      responseText += `\n\n💡 **Tip:** Set your **Gemini API Key** in settings (gear icon) to enable full conversational tutoring and get answers to any medical question!`;

      setMessages([
        ...currentMessages,
        {
          role: 'ai',
          text: responseText
        }
      ]);
    }
  };

  // Helper to get meshes belonging to the selected system from active layers.
  // Memoised: Object.values over the full anatomy datasets is expensive and used
  // to run on every hover-driven render.
  const bodyMeshes = useMemo(() => (showBody ? Object.values(anatomyData).filter(
    item => item.system === selectedSystem
  ) : []), [showBody, selectedSystem]);

  const skeletonMeshes = useMemo(() => (showSkeleton ? Object.values(skeletonAnatomyData).filter(
    item => item.system === selectedSystem
  ) : []), [showSkeleton, selectedSystem]);

  const cardioMeshes = useMemo(() => (showCardio ? Object.values(cardioAnatomyData).filter(
    item => item.system === selectedSystem
  ) : []), [showCardio, selectedSystem]);

  const heartMeshes = useMemo(() => (showHeart ? Object.values(heartAnatomyData).filter(
    item => item.system === selectedSystem
  ) : []), [showHeart, selectedSystem]);

  const nervousMeshes = useMemo(() => (showNervous ? Object.values(nervousAnatomyData).filter(
    item => {
      if (item.system !== selectedSystem) return false;
      const sub = getNervousMeshSubsystem(item.id || item.name);
      return !nervousSubsystems || nervousSubsystems[sub] !== false;
    }
  ) : []), [showNervous, selectedSystem, nervousSubsystems]);

  const visceralMeshes = useMemo(() => (showVisceral ? Object.values(visceralAnatomyData).filter(
    item => {
      if (item.system !== selectedSystem) return false;
      const sub = getVisceralMeshSubsystem(item.id || item.name);
      return !visceralSubsystems || visceralSubsystems[sub] !== false;
    }
  ) : []), [showVisceral, selectedSystem, visceralSubsystems]);

  const muscularMeshes = useMemo(() => (showMuscular ? Object.values(muscularAnatomyData) : []), [showMuscular]);
  const muscularInsertionsMeshes = useMemo(() => (showMuscularInsertions ? Object.values(muscularInsertionsData) : []), [showMuscularInsertions]);

  const systemMeshes = useMemo(() => (
    selectedSystem === "Cardiovascular" ? cardioMeshes :
      (selectedSystem === "Heart" ? heartMeshes :
        (selectedSystem === "Nervous" ? nervousMeshes :
          (selectedSystem === "Visceral" ? visceralMeshes :
            (selectedSystem === "Muscular" ? (muscularMeshes.length > 0 ? muscularMeshes : Object.values(muscularAnatomyData)) :
              (selectedSystem === "Muscular Insertions" ? (muscularInsertionsMeshes.length > 0 ? muscularInsertionsMeshes : Object.values(muscularInsertionsData)) :
                (selectedSystem === "Skeleton" ? (skeletonMeshes.length > 0 ? skeletonMeshes : Object.values(skeletonAnatomyData)) : bodyMeshes))))))
  ), [selectedSystem, cardioMeshes, heartMeshes, nervousMeshes, visceralMeshes, muscularMeshes, muscularInsertionsMeshes, skeletonMeshes, bodyMeshes]);

  // Locks and remembers the current state and 3D camera position of all activated GLB models
  const handleToggleLockState = () => {
    try {
      const cam = latestCameraRef.current || (initialLockedState?.camera) || {
        position: [0, 0, isMobile ? 5.5 : 4.5],
        target: [0, -0.2, 0],
        zoom: 1.0
      };

      const stateSnapshot = createLockedStateSnapshot({
        layers: {
          showBody,
          showSkeleton,
          showCardio,
          showHeart,
          showNervous,
          showVisceral,
          showMuscular,
          showMuscularInsertions,
          selectedSystem
        },
        nervousSubsystems,
        visceralSubsystems,
        showLayerExplosion,
        organ: {
          activeOrgan,
          highlightedOrgans
        },
        materials: {
          layerOpacities
        },
        clipping: {
          clipX,
          clipY,
          clipZ,
          clipEnabledX,
          clipEnabledY,
          clipEnabledZ
        },
        heart: {
          heartbeatActive,
          heartbeatBpm,
          enableArrhythmia
        },
        camera: cam
      });

      localStorage.setItem(LOCKED_STATE_KEY, JSON.stringify(stateSnapshot));
      setIsStateLocked(true);
      setLockToast({
        type: 'locked',
        message: '3D model state & position locked! Refreshes will restore this exact view.'
      });
      setTimeout(() => setLockToast(null), 3500);
    } catch (err) {
      console.error('Failed to lock state:', err);
    }
  };

  // Clears the locked state and reverts to default initial state
  const handleClearLockState = (e) => {
    if (e) e.stopPropagation();
    try {
      localStorage.removeItem(LOCKED_STATE_KEY);
      setIsStateLocked(false);
      setLockToast({
        type: 'unlocked',
        message: 'Lock cleared. Default view will load on next refresh.'
      });
      setTimeout(() => setLockToast(null), 3000);
    } catch (err) {
      console.error('Failed to clear locked state:', err);
    }
  };

  // Reset anatomical model camera focus
  const handleResetCamera = () => {
    setActiveOrgan(null);
    setHighlightedOrgans([]); // Clear bulk highlights on reset
    setShowLayerExplosion(false); // Reset layer explosion on camera reset
  };

  const activeOrganData = activeOrgan ? (findOrganRecord(activeOrgan) || {
    id: activeOrgan,
    name: cleanDisplayName(activeOrgan),
    system: showHeart ? "Heart" : (showNervous ? "Nervous" : (showVisceral ? "Visceral" : "Cardiovascular")),
    description: `Part of the ${showHeart ? "heart" : (showNervous ? "nervous" : (showVisceral ? "visceral" : "cardiovascular"))} system.`,
    function: "Supports anatomical structure and physiological function.",
    clinical: "Evaluated for physical health, trauma, or clinical deficits."
  }) : null;

  const renderLineWithClickableSlashCommands = (line, idx, isListItem = false) => {
    const regex = /(\/[a-zA-Z0-9.()_-]+(?:\s[a-zA-Z0-9.()_-]+)*)/g;
    const parts = line.split(regex);

    const content = parts.map((part, pIdx) => {
      if (part.startsWith('/')) {
        return (
          <button
            key={pIdx}
            onClick={() => {
              triggerSlashCommand(part);
            }}
            style={{
              background: '#eff6ff',
              border: '1px solid #3b82f6',
              color: '#2563eb',
              borderRadius: '4px',
              padding: '2px 6px',
              fontSize: '11px',
              fontWeight: '600',
              cursor: 'pointer',
              margin: '0 2px',
              display: 'inline-block',
              lineHeight: '1.2'
            }}
            onMouseOver={(e) => e.currentTarget.style.background = '#dbeafe'}
            onMouseOut={(e) => e.currentTarget.style.background = '#eff6ff'}
          >
            {part}
          </button>
        );
      }
      return part;
    });

    if (isListItem) {
      return <li key={idx} style={{ marginLeft: '12px', marginBottom: '2px' }}>{content}</li>;
    }
    return <span key={idx}>{content}<br /></span>;
  };

  return (
    <div style={isMobile ? {
      position: 'relative',
      width: '100%',
      height: '100dvh',
      minHeight: '100dvh',
      background: '#ffffff',
      color: '#1e293b',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      overflow: 'hidden'
    } : {
      display: 'flex',
      position: 'relative',
      width: '100%',
      height: '100dvh',
      background: '#ffffff',
      color: '#1e293b',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
    }}>

      {/* Smooth Model Loading Overlay */}
      {showLoader && (
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          background: '#ffffff',
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: fadeOut ? 0 : 1,
          transition: 'opacity 0.8s cubic-bezier(0.4, 0, 0.2, 1)',
          pointerEvents: fadeOut ? 'none' : 'auto',
        }}>
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '24px',
            transform: fadeOut ? 'scale(0.95)' : 'scale(1)',
            transition: 'transform 0.8s cubic-bezier(0.4, 0, 0.2, 1)',
          }}>
            <h1 style={{
              fontSize: '48px',
              fontWeight: '800',
              letterSpacing: '-0.05em',
              background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              margin: 0,
              fontFamily: 'system-ui, -apple-system, sans-serif'
            }}>
              SOMA
            </h1>
            <div style={{
              width: '240px',
              height: '6px',
              background: '#f1f5f9',
              borderRadius: '999px',
              overflow: 'hidden',
              boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.05)'
            }}>
              <div style={{
                height: '100%',
                width: `${progress}%`,
                background: 'linear-gradient(90deg, #3b82f6, #2563eb)',
                borderRadius: '999px',
                transition: 'width 0.3s ease-out'
              }} />
            </div>
            <span style={{
              fontSize: '14px',
              fontWeight: '500',
              color: '#64748b',
              fontFamily: 'system-ui, -apple-system, sans-serif',
              minWidth: '60px',
              textAlign: 'center'
            }}>
              Loading Anatomy Model ({Math.round(progress)}%)
            </span>
          </div>
        </div>
      )}

      {/* GLOBAL TOP HEADER BAR */}
      {!isMobile && (
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '57px',
          background: 'transparent',
          borderBottom: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 0 0 20px',
          zIndex: 1000,
          boxSizing: 'border-box',
          userSelect: 'none'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'flex-end',
            width: '420px',
            minWidth: '420px',
            boxSizing: 'border-box',
            height: '100%',
            paddingBottom: '8px'
          }}>
            <h2 style={{ margin: 0, fontSize: '38px', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.03em', lineHeight: '1' }}>SOMA</h2>
          </div>

          {/* Desktop: Inline Region Info - rendered outside SOMA logo column! */}
          {(hoveredOrgan || activeOrgan) && (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              paddingBottom: '8px',
              flex: 1,
              paddingLeft: '24px',
              paddingRight: '20px',
              overflow: 'hidden'
            }}>
              <span style={{ fontSize: '9px', fontWeight: '700', textTransform: 'uppercase', color: '#94a3b8', letterSpacing: '0.05em', lineHeight: '1.2' }}>
                Anatomical Region
              </span>
              <span style={{ fontSize: '14px', fontWeight: '700', color: '#0f172a', lineHeight: '1.2', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {hoveredOrgan ?
                  (findOrganRecord(hoveredOrgan)?.name || cleanDisplayName(hoveredOrgan)) :
                  (activeOrgan ? (findOrganRecord(activeOrgan)?.name || cleanDisplayName(activeOrgan)) : '')}
              </span>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', height: '100%' }}>
            <button
              onClick={handleToggleLayerExplosion}
              title={showLayerExplosion ? "Collapse stratified layers back to assembled anatomy" : "Stratify congested structures layer-by-layer and auto-focus side view"}
              style={{
                padding: '6px 12px',
                background: showLayerExplosion ? '#eff6ff' : '#f1f5f9',
                border: showLayerExplosion ? '1px solid #3b82f6' : '1px solid #e2e8f0',
                color: showLayerExplosion ? '#1d4ed8' : '#475569',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer',
                transition: 'all 0.2s',
                whiteSpace: 'nowrap',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                boxShadow: showLayerExplosion ? '0 0 0 1px #3b82f6' : 'none'
              }}
              onMouseOver={(e) => e.currentTarget.style.background = showLayerExplosion ? '#dbeafe' : '#e2e8f0'}
              onMouseOut={(e) => e.currentTarget.style.background = showLayerExplosion ? '#eff6ff' : '#f1f5f9'}
            >
              <Layers size={14} color={showLayerExplosion ? '#2563eb' : '#475569'} />
              <span>{showLayerExplosion ? 'Layers (Active)' : 'Layers'}</span>
            </button>
            <button
              onClick={handleResetCamera}
              title="Reset 3D camera"
              style={{
                padding: '6px 12px',
                background: '#f1f5f9',
                border: '1px solid #e2e8f0',
                color: '#475569',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer',
                transition: 'all 0.2s',
                whiteSpace: 'nowrap'
              }}
              onMouseOver={(e) => e.currentTarget.style.background = '#e2e8f0'}
              onMouseOut={(e) => e.currentTarget.style.background = '#f1f5f9'}
            >
              Reset View
            </button>
            <button
              onClick={handleToggleLockState}
              title={isStateLocked ? "3D Model State & Camera Position Locked! Click to update lock." : "Lock current 3D models state & camera view (remembers on refresh)"}
              style={{
                padding: '6px 12px',
                background: isStateLocked ? '#eff6ff' : '#f1f5f9',
                border: isStateLocked ? '1px solid #3b82f6' : '1px solid #e2e8f0',
                color: isStateLocked ? '#1d4ed8' : '#475569',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer',
                transition: 'all 0.2s',
                whiteSpace: 'nowrap',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                boxShadow: isStateLocked ? '0 0 0 1px #3b82f6' : 'none'
              }}
              onMouseOver={(e) => e.currentTarget.style.background = isStateLocked ? '#dbeafe' : '#e2e8f0'}
              onMouseOut={(e) => e.currentTarget.style.background = isStateLocked ? '#eff6ff' : '#f1f5f9'}
            >
              {isStateLocked ? <Lock size={14} color="#2563eb" /> : <Unlock size={14} />}
              <span>{isStateLocked ? 'State Locked' : 'Lock State'}</span>
            </button>
            {isStateLocked && (
              <button
                onClick={handleClearLockState}
                title="Unlock and clear saved position"
                style={{
                  padding: '6px 8px',
                  background: '#f1f5f9',
                  border: '1px solid #e2e8f0',
                  color: '#64748b',
                  borderRadius: '6px',
                  fontSize: '11px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  whiteSpace: 'nowrap',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px'
                }}
                onMouseOver={(e) => e.currentTarget.style.background = '#fee2e2'}
                onMouseOut={(e) => e.currentTarget.style.background = '#f1f5f9'}
              >
                <X size={12} /> Clear Lock
              </button>
            )}

            {/* SOMA Explorer Title & Settings Gear section - width matches SOMA Explorer width exactly! */}
            <div style={{
              width: sidebarOpen ? '280px' : '57px',
              minWidth: sidebarOpen ? '280px' : '57px',
              transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1), background 0.25s cubic-bezier(0.4, 0, 0.2, 1), border-left 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: sidebarOpen ? 'space-between' : 'center',
              borderLeft: sidebarOpen ? '1px solid #e2e8f0' : 'none',
              paddingLeft: sidebarOpen ? '20px' : '0px',
              paddingRight: sidebarOpen ? '20px' : '0px',
              height: '100%',
              boxSizing: 'border-box',
              overflow: 'hidden',
              background: sidebarOpen ? '#f8fafc' : 'transparent'
            }}>
              {sidebarOpen ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '700', color: '#0f172a', letterSpacing: '-0.025em', whiteSpace: 'nowrap' }}>
                      SOMA Explorer
                    </h2>
                    <button
                      onClick={() => setShowSettings(!showSettings)}
                      title="Settings"
                      style={{
                        border: 'none',
                        background: 'none',
                        cursor: 'pointer',
                        padding: '6px',
                        borderRadius: '6px',
                        color: '#64748b',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        transition: 'all 0.2s'
                      }}
                      onMouseOver={(e) => e.currentTarget.style.background = '#f1f5f9'}
                      onMouseOut={(e) => e.currentTarget.style.background = 'none'}
                    >
                      <Settings size={18} />
                    </button>
                  </div>

                  <button
                    onClick={() => setSidebarOpen(false)}
                    title="Collapse Explorer"
                    style={{
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                      padding: '6px',
                      borderRadius: '6px',
                      color: '#3b82f6',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all 0.2s'
                    }}
                    onMouseOver={(e) => e.currentTarget.style.background = '#f1f5f9'}
                    onMouseOut={(e) => e.currentTarget.style.background = 'none'}
                  >
                    <PanelRight size={16} />
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setSidebarOpen(true)}
                  title="Expand Explorer"
                  style={{
                    border: 'none',
                    background: 'none',
                    cursor: 'pointer',
                    padding: '6px',
                    borderRadius: '6px',
                    color: '#64748b',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.2s'
                  }}
                  onMouseOver={(e) => e.currentTarget.style.background = '#f1f5f9'}
                  onMouseOut={(e) => e.currentTarget.style.background = 'none'}
                >
                  <PanelRight size={16} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Sidebar Overlay Backdrop */}
      {isMobile && sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            background: 'rgba(15, 23, 42, 0.15)',
            zIndex: 140
          }}
        />
      )}

      {/* CENTER: 3D HUMAN CANVAS VIEW */}
      <div style={isMobile ? {
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        background: '#ffffff',
        zIndex: 1,
        display: 'flex',
        flexDirection: 'column'
      } : {
        flex: 1,
        minWidth: '0px',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        background: '#ffffff',
        order: 2
      }}>

        {/* Floating Tooltip/Hover Banner - Only on Mobile view */}
        {isMobile && (
          <div style={{ position: 'absolute', top: '16px', left: '16px', zIndex: 10, background: 'rgba(255, 255, 255, 0.95)', border: '1px solid #e2e8f0', padding: '8px 14px', borderRadius: '8px', boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)', display: 'flex', flexDirection: 'column', gap: '2px', pointerEvents: 'none' }}>
            <span style={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: '700', color: '#94a3b8' }}>
              {hoveredOrgan ? 'Hovered Region' : (activeOrgan ? 'Selected Region' : 'Region Info')}
            </span>
            <span style={{ fontSize: '14px', fontWeight: '700', color: '#0f172a' }}>
              {hoveredOrgan ?
                (findOrganRecord(hoveredOrgan)?.name || cleanDisplayName(hoveredOrgan)) :
                (activeOrgan ? (findOrganRecord(activeOrgan)?.name || cleanDisplayName(activeOrgan)) : 'None')}
            </span>
          </div>
        )}

        {/* Reset View Button - Only on Mobile view */}
        {isMobile && (
          <div style={{
            position: 'absolute',
            top: '16px',
            left: 'auto',
            right: '16px',
            zIndex: 10,
            display: 'flex',
            gap: '8px',
            alignItems: 'center'
          }}>
            <button
              onClick={handleToggleLayerExplosion}
              style={{
                padding: '8px 12px',
                background: showLayerExplosion ? '#eff6ff' : '#ffffff',
                border: showLayerExplosion ? '1px solid #3b82f6' : '1px solid #cbd5e1',
                color: showLayerExplosion ? '#1d4ed8' : '#475569',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
                whiteSpace: 'nowrap',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <Layers size={14} color={showLayerExplosion ? '#2563eb' : '#475569'} />
              <span>Layers</span>
            </button>
            <button
              onClick={handleResetCamera}
              style={{
                padding: '8px 12px',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                color: '#475569',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
                whiteSpace: 'nowrap'
              }}
            >
              Reset View
            </button>
          </div>
        )}

        {/* 3D Canvas */}
        <div style={{ flex: 1, width: '100%', height: '100%', minHeight: 0, minWidth: 0, position: 'relative', overflow: 'hidden' }}>
          <WebGLBoundary>
          <Canvas
            dpr={[1, 1.5]}
            camera={{ position: [0, 0, isMobile ? 5.5 : 4.5], fov: 45, near: 0.1, far: 20 }}
            style={{ background: '#ffffff', width: '100%', height: '100%' }}
            gl={{ antialias: true, powerPreference: 'high-performance', localClippingEnabled: true }}
          >
            <color attach="background" args={['#ffffff']} />

            {/* Medical Studio 3-Point Lighting Rig */}
            <StudioLighting />

            <Model
              activeOrgan={activeOrgan}
              hoveredOrgan={hoveredOrgan}
              onSelectOrgan={handleSelectOrgan}
              onHoverOrgan={setHoveredOrgan}
              highlightedOrgans={highlightedOrgans}
              cursorOrgans={cursorOrgans}
              showBody={showBody}
              showSkeleton={showSkeleton}
              showCardio={showCardio}
              showHeart={showHeart}
              showNervous={showNervous}
              nervousSubsystems={nervousSubsystems}
              showVisceral={showVisceral}
              visceralSubsystems={visceralSubsystems}
              showMuscular={showMuscular}
              showMuscularInsertions={showMuscularInsertions}
              showLayerExplosion={showLayerExplosion}
              heartbeatActive={heartbeatActive}
              heartbeatBpm={heartbeatBpm}
              breathingActive={breathingActive}
              breathingRate={breathingRate}
              jawSpeechActive={jawSpeechActive}
              jawSpeechPhoneme={jawSpeechPhoneme}
              jawSpeechAngle={jawSpeechAngle}
              layerOpacities={layerOpacities}
              clipX={clipX}
              clipY={clipY}
              clipZ={clipZ}
              clipEnabledX={clipEnabledX}
              clipEnabledY={clipEnabledY}
              clipEnabledZ={clipEnabledZ}
              enableArrhythmia={enableArrhythmia}
              skeletonTrainingState={activeTab === 'training' ? skeletonTrainingState : null}
              onPlayHeartSound={(type) => {
                if (type === 'S1') playS1();
                else if (type === 'S2') playS2();
                else playClickIndicator();
              }}
            />

            <CameraStateBridge cameraRef={latestCameraRef} lockedState={initialLockedState} />

            <CameraControls
              activeOrgan={activeOrgan}
              highlightedOrgans={highlightedOrgans}
              viewHint={cameraView}
              zoomToWholeTour={tourActive && !manualFocus}
              tourRegions={tourRegions}
              showHeart={showHeart}
              showCardio={showCardio}
              showNervous={showNervous}
              nervousSubsystems={nervousSubsystems}
              showVisceral={showVisceral}
              visceralSubsystems={visceralSubsystems}
              showMuscular={showMuscular}
              showMuscularInsertions={showMuscularInsertions}
              showLayerExplosion={showLayerExplosion}
              hasLockedCamera={!!initialLockedState?.camera}
            />

            <OrbitControls
              makeDefault
              enableDamping
              dampingFactor={0.05}
              minPolarAngle={Math.PI * 0.05}
              maxPolarAngle={Math.PI * 0.88}
              minDistance={0.35}
              maxDistance={12.0}
            />
          </Canvas>
          </WebGLBoundary>

          {narrator.ready && <DirectorBar director={narrator} isMobile={isMobile} />}

          {/* Lock State notification toast */}
          {lockToast && (
            <div style={{
              position: 'absolute',
              top: '20px',
              left: '50%',
              transform: 'translateX(-50%)',
              background: lockToast.type === 'locked' ? 'rgba(30, 58, 138, 0.94)' : 'rgba(15, 23, 42, 0.90)',
              backdropFilter: 'blur(10px)',
              border: lockToast.type === 'locked' ? '1px solid rgba(96, 165, 250, 0.4)' : '1px solid rgba(255, 255, 255, 0.15)',
              color: '#ffffff',
              padding: '10px 18px',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: '600',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.3)',
              zIndex: 1000,
              pointerEvents: 'none'
            }}>
              {lockToast.type === 'locked' ? <Lock size={16} color="#60a5fa" /> : <Unlock size={16} color="#cbd5e1" />}
              <span>{lockToast.message}</span>
            </div>
          )}

          {/* Pathway Timeline progress HUD */}
          {pathwayPlaying && pathwaySteps[pathwayStep] && (
            <div style={{
              position: 'absolute',
              bottom: '24px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '90%',
              maxWidth: '480px',
              background: 'rgba(15, 23, 42, 0.85)',
              backdropFilter: 'blur(12px)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '12px',
              padding: '16px 20px',
              color: '#ffffff',
              zIndex: 100,
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '10px', fontWeight: '800', textTransform: 'uppercase', color: '#38bdf8', letterSpacing: '0.05em' }}>
                  Anatomical Pathway Timeline
                </span>
                <span style={{ fontSize: '11px', fontWeight: '700', color: '#94a3b8' }}>
                  Step {pathwayStep + 1} of {pathwaySteps.length}
                </span>
              </div>
              
              <p style={{ margin: 0, fontSize: '13px', lineHeight: '1.5', fontWeight: '500', color: '#f8fafc' }}>
                {pathwaySteps[pathwayStep].text}
              </p>

              {/* Progress Bar */}
              <div style={{ width: '100%', height: '4px', background: 'rgba(255, 255, 255, 0.2)', borderRadius: '2px', overflow: 'hidden', marginTop: '4px' }}>
                <div style={{
                  width: `${((pathwayStep + 1) / pathwaySteps.length) * 100}%`,
                  height: '100%',
                  background: '#38bdf8',
                  transition: 'width 0.4s ease-out'
                }} />
              </div>
            </div>
          )}

          {/* Glassmorphic Tour Controls Overlay */}
          {tourActive && tourRegions.length > 0 && tourRegions[tourIndex] && (
            <div style={{
              position: 'absolute',
              bottom: isMobile ? 'auto' : '24px',
              top: isMobile ? '80px' : 'auto',
              left: isMobile ? '16px' : '50%',
              transform: isMobile ? 'none' : 'translateX(-50%)',
              zIndex: 50,
              transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
              background: 'rgba(255, 255, 255, 0.85)',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
              border: '1px solid rgba(255, 255, 255, 0.4)',
              boxShadow: '0 8px 32px 0 rgba(31, 38, 135, 0.15)',
              borderRadius: '12px',
              padding: isMobile ? '8px 10px' : '16px 20px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: isMobile ? '6px' : '12px',
              width: isMobile ? '110px' : 'auto',
              minWidth: isMobile ? '110px' : '300px',
              maxWidth: '90%',
              boxSizing: 'border-box'
            }}>
              {/* Tour Progress Info */}
              <div style={{ textAlign: 'center', width: '100%' }}>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {isMobile ? `${tourIndex + 1}/${tourRegions.length}` : `Step {tourIndex + 1} of {tourRegions.length}`}
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? '6px' : '14px' }}>
                {/* Prev Button */}
                <button
                  onClick={() => {
                    setTourPlaying(false);
                    setManualFocus(false);
                    setTourIndex((prev) => (prev > 0 ? prev - 1 : tourRegions.length - 1));
                  }}
                  title="Previous Step"
                  style={{
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    cursor: 'pointer',
                    padding: isMobile ? '4px' : '8px',
                    borderRadius: '50%',
                    color: '#475569',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.2s',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
                  }}
                  onMouseOver={(e) => e.currentTarget.style.background = '#f1f5f9'}
                  onMouseOut={(e) => e.currentTarget.style.background = '#ffffff'}
                >
                  <ChevronLeft size={isMobile ? 12 : 16} />
                </button>

                {/* Play/Pause Button */}
                <button
                  onClick={() => {
                    setTourPlaying(!tourPlaying);
                    setManualFocus(false);
                  }}
                  title={tourPlaying ? "Pause Autoplay" : "Play Autoplay"}
                  style={{
                    border: 'none',
                    background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                    cursor: 'pointer',
                    padding: isMobile ? '6px' : '12px',
                    borderRadius: '50%',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.2s',
                    boxShadow: '0 4px 6px rgba(37, 99, 235, 0.2)'
                  }}
                  onMouseOver={(e) => e.currentTarget.style.transform = 'scale(1.05)'}
                  onMouseOut={(e) => e.currentTarget.style.transform = 'scale(1)'}
                >
                  {tourPlaying ? <Pause size={isMobile ? 12 : 18} fill="#ffffff" /> : <Play size={isMobile ? 12 : 18} fill="#ffffff" />}
                </button>

                {/* Next Button */}
                <button
                  onClick={() => {
                    setTourPlaying(false);
                    setManualFocus(false);
                    setTourIndex((prev) => (prev < tourRegions.length - 1 ? prev + 1 : 0));
                  }}
                  title="Next Step"
                  style={{
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    cursor: 'pointer',
                    padding: isMobile ? '4px' : '8px',
                    borderRadius: '50%',
                    color: '#475569',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.2s',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
                  }}
                  onMouseOver={(e) => e.currentTarget.style.background = '#f1f5f9'}
                  onMouseOut={(e) => e.currentTarget.style.background = '#ffffff'}
                >
                  <ChevronRight size={isMobile ? 12 : 16} />
                </button>
              </div>

              {/* Exit Tour Button */}
              <button
                onClick={() => {
                  setTourActive(false);
                  setTourPlaying(false);
                  setManualFocus(false);
                }}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: '#ef4444',
                  fontSize: isMobile ? '10px' : '11px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  padding: '4px 8px',
                  borderRadius: '4px',
                  transition: 'background 0.2s'
                }}
                onMouseOver={(e) => e.currentTarget.style.background = '#fee2e2'}
                onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}
              >
                {isMobile ? 'Exit' : 'Exit Tour'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* LEFT: CHAT AND ANATOMY PANEL */}
      <div style={isMobile ? {
        position: 'absolute',
        bottom: '16px',
        left: '50%',
        transform: 'translateX(-50%)',
        width: 'calc(100% - 32px)',
        maxWidth: '480px',
        zIndex: 100,
        background: 'rgba(255, 255, 255, 0.5)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        border: '1px solid rgba(255, 255, 255, 0.3)',
        borderRadius: '12px',
        boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
        display: 'flex',
        flexDirection: 'column',
        height: chatExpanded ? '330px' : '57px',
        maxHeight: '65vh',
        transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        overflow: 'hidden'
      } : {
        width: '420px',
        minWidth: '420px',
        maxWidth: '420px',
        flexShrink: 0,
        flexGrow: 0,
        borderRight: '1px solid #e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        background: '#ffffff',
        order: 1,
        paddingTop: '57px',
        boxSizing: 'border-box'
      }}>

        {isMobile && (
          <div
            onClick={() => setChatExpanded(!chatExpanded)}
            style={{
              padding: '16px 20px',
              borderBottom: '1px solid rgba(226, 232, 240, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'transparent',
              height: '57px',
              minHeight: '57px',
              flexShrink: 0,
              boxSizing: 'border-box',
              cursor: 'pointer',
              userSelect: 'none'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.03em' }}>SOMA</h2>
              <span style={{ fontSize: '10px', color: '#94a3b8', background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px', fontWeight: '600' }}>
                {chatExpanded ? 'Tap to hide' : 'Tap to chat'}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setSidebarOpen(true);
                }}
                title="Expand Sidebar"
                style={{ border: 'none', background: '#f1f5f9', cursor: 'pointer', padding: '6px', borderRadius: '6px', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <PanelRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* Chat History Panel */}
        <div style={{
          display: (isMobile && !chatExpanded) ? 'none' : 'flex',
          flex: 1,
          minHeight: '0px',
          overflowY: 'auto',
          padding: '20px',
          flexDirection: 'column',
          gap: '16px'
        }}>
          {messages.map((m, i) => {
            if (m.role === 'command_result') {
              return (
                <div
                  key={i}
                  onClick={() => handleTriggerHighlight(m.organIds, m.label)}
                  style={{
                    alignSelf: 'center',
                    background: '#eff6ff',
                    color: '#1e40af',
                    border: '1px solid #bfdbfe',
                    borderRadius: '12px',
                    padding: '10px 14px',
                    fontSize: '13px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '4px',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
                    transition: 'all 0.2s',
                    userSelect: 'none',
                    textAlign: 'center',
                    width: '90%',
                    maxWidth: '320px'
                  }}
                  onMouseOver={(e) => {
                    e.currentTarget.style.background = '#dbeafe';
                  }}
                  onMouseOut={(e) => {
                    e.currentTarget.style.background = '#eff6ff';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700' }}>
                    <Layers size={14} />
                    <span>Command Triggered: {m.label}</span>
                  </div>
                  <span style={{ fontSize: '11px', opacity: 0.8 }}>
                    Highlighted {m.organIds.length} regions. Click to rotate & re-highlight.
                  </span>
                </div>
              );
            }
            if (m.role === 'system') {
              return (
                <div key={i} style={{ alignSelf: 'center', background: '#f1f5f9', color: '#475569', fontSize: '11px', padding: '4px 10px', borderRadius: '12px', fontWeight: '500' }}>
                  {m.text.replace(/\*\*/g, '')}
                </div>
              );
            }
            const isAi = m.role === 'ai';
            return (
              <div
                key={i}
                style={{
                  alignSelf: isAi ? 'flex-start' : 'flex-end',
                  maxWidth: '85%',
                  background: isAi ? '#f8fafc' : '#3b82f6',
                  color: isAi ? '#1e293b' : '#ffffff',
                  padding: '12px 16px',
                  borderRadius: '12px',
                  border: isAi ? '1px solid #e2e8f0' : 'none',
                  fontSize: '13px',
                  lineHeight: '1.5'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', opacity: 0.8, color: isAi ? '#64748b' : '#dbeafe' }}>
                    {isAi ? 'Anatomy Tutor' : 'You'}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                  {isAi && narrator.ready && (
                    <button
                      onClick={() => {
                        if (narrator.ui.status !== 'idle') narrator.stop();
                        else narrator.play(scriptFromText(m.text, meshIndex));
                      }}
                      title="Act this answer out on the 3D body"
                      style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '2px 8px', color: '#0ea5e9', display: 'flex', alignItems: 'center', gap: '4px', borderRadius: '6px', userSelect: 'none' }}
                    >
                      <Clapperboard size={13} />
                      <span style={{ fontSize: '10px', fontWeight: 700 }}>{narrator.ui.status !== 'idle' ? 'Stop 3D' : 'Show in 3D'}</span>
                    </button>
                  )}
                  <button
                    onClick={() => speakAnatomy(m.text, true, i)}
                    title={playingMessageIndex === i ? "Stop voice articulation" : "Speak this specific chat info with skeleton jaw articulation"}
                    style={{
                      background: playingMessageIndex === i ? (isAi ? '#dbeafe' : 'rgba(255, 255, 255, 0.3)') : 'transparent',
                      border: isAi ? (playingMessageIndex === i ? '1px solid #bfdbfe' : 'none') : 'none',
                      cursor: 'pointer',
                      padding: '2px 8px',
                      color: isAi ? (playingMessageIndex === i ? '#1d4ed8' : '#64748b') : '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      borderRadius: '6px',
                      transition: 'all 0.15s ease',
                      userSelect: 'none'
                    }}
                    onMouseOver={(e) => { e.currentTarget.style.background = isAi ? '#e2e8f0' : 'rgba(255, 255, 255, 0.2)'; }}
                    onMouseOut={(e) => { e.currentTarget.style.background = playingMessageIndex === i ? (isAi ? '#dbeafe' : 'rgba(255, 255, 255, 0.3)') : 'transparent'; }}
                  >
                    <Volume2 size={13} color={isAi ? (playingMessageIndex === i ? '#1d4ed8' : '#64748b') : '#ffffff'} />
                    <span style={{ fontSize: '10px', fontWeight: 700 }}>
                      {playingMessageIndex === i ? 'Stop' : 'Listen'}
                    </span>
                  </button>
                  </div>
                </div>
                {/* Basic rendering of simple markdown bullets and headers */}
                <div style={{ whiteSpace: 'pre-line' }}>
                  {m.text.split('\n').map((line, idx) => {
                    if (line.startsWith('### ')) {
                      return <h4 key={idx} style={{ margin: '8px 0 4px 0', fontSize: '14px', fontWeight: '700' }}>{line.replace('### ', '')}</h4>;
                    }
                    if (line.startsWith('* ')) {
                      return renderLineWithClickableSlashCommands(line.replace('* ', ''), idx, true);
                    }
                    return renderLineWithClickableSlashCommands(line, idx, false);
                  })}
                </div>
                {isAi && m.tourRegions && m.tourRegions.length > 1 && (
                  <button
                    onClick={() => {
                      setTourRegions(m.tourRegions);
                      setTourIndex(0);
                      setTourActive(true);
                      setTourPlaying(true);
                      setManualFocus(false);
                    }}
                    style={{
                      marginTop: '12px',
                      width: '100%',
                      padding: '8px 12px',
                      background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                      border: 'none',
                      color: '#ffffff',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      boxShadow: '0 2px 4px rgba(37, 99, 235, 0.2)',
                      transition: 'all 0.2s'
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.transform = 'translateY(-1px)';
                      e.currentTarget.style.boxShadow = '0 4px 6px rgba(37, 99, 235, 0.3)';
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.transform = 'none';
                      e.currentTarget.style.boxShadow = '0 2px 4px rgba(37, 99, 235, 0.2)';
                    }}
                  >
                    <Play size={14} fill="#ffffff" />
                    <span>Take Interactive Tour ({m.tourRegions.length} regions)</span>
                  </button>
                )}
              </div>
            );
          })}

          {isPending && (
            <div style={{ alignSelf: 'flex-start', background: '#f8fafc', border: '1px solid #e2e8f0', color: '#64748b', padding: '12px 16px', borderRadius: '12px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <RefreshCw size={14} className="animate-spin" style={{ animation: 'spin 1s linear infinite' }} />
              <span>Tutor is thinking...</span>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input box */}
        <form
          onSubmit={handleSendQuery}
          style={{
            display: (isMobile && !chatExpanded) ? 'none' : 'flex',
            padding: '16px',
            borderTop: isMobile ? '1px solid rgba(226, 232, 240, 0.3)' : '1px solid #e2e8f0',
            gap: '8px',
            background: isMobile ? 'transparent' : '#ffffff',
            flexShrink: 0
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={activeOrganData ? `Ask about ${activeOrganData.name}...` : "Ask about an organ..."}
            style={{
              flex: 1,
              padding: '10px 14px',
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              fontSize: '13px',
              color: '#1e293b',
              outline: 'none',
              transition: 'border-color 0.2s'
            }}
            onFocus={(e) => e.target.style.borderColor = '#3b82f6'}
            onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
          />
          <button
            type="button"
            onClick={() => {
              const next = !narrationMode;
              setNarrationMode(next);
              localStorage.setItem('soma_narration_mode', next ? 'on' : 'off');
              if (!next) narrator.stop();
            }}
            title={narrationMode ? '3D narration is ON: the body follows the explanation' : '3D narration is OFF'}
            aria-pressed={narrationMode}
            aria-label="Toggle 3D narration"
            style={{
              padding: '10px',
              background: narrationMode ? '#e0f2fe' : '#f1f5f9',
              border: '1px solid',
              borderColor: narrationMode ? '#0ea5e9' : '#cbd5e1',
              borderRadius: '8px',
              color: narrationMode ? '#0369a1' : '#475569',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Clapperboard size={16} />
          </button>
          <button
            type="button"
            onClick={toggleSpeechRecognition}
            title={isListening ? "Listening... (Click to stop voice recording)" : "Voice Input (Speech-to-Text)"}
            style={{
              padding: '10px',
              background: isListening ? '#fee2e2' : '#f1f5f9',
              border: '1px solid',
              borderColor: isListening ? '#ef4444' : '#cbd5e1',
              borderRadius: '8px',
              color: isListening ? '#dc2626' : '#475569',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.2s',
              boxShadow: isListening ? '0 0 10px rgba(239, 68, 68, 0.4)' : 'none'
            }}
            onMouseOver={(e) => { if (!isListening) e.currentTarget.style.background = '#e2e8f0'; }}
            onMouseOut={(e) => { if (!isListening) e.currentTarget.style.background = '#f1f5f9'; }}
          >
            <Mic size={16} color={isListening ? '#dc2626' : '#475569'} />
          </button>
          <button
            type="button"
            onClick={() => {
              const nextVal = !enableTTS;
              setEnableTTS(nextVal);
              if (!nextVal) {
                window.speechSynthesis.cancel();
              }
            }}
            title={enableTTS ? "Disable Voice Narration" : "Enable Voice Narration (Text-to-Speech)"}
            style={{
              padding: '10px',
              background: enableTTS ? '#eff6ff' : '#f1f5f9',
              border: '1px solid',
              borderColor: enableTTS ? '#3b82f6' : '#cbd5e1',
              borderRadius: '8px',
              color: enableTTS ? '#3b82f6' : '#475569',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background 0.2s'
            }}
          >
            <Volume2 size={16} />
          </button>
          <button
            type="submit"
            disabled={isPending || !input.trim()}
            style={{
              padding: '10px 14px',
              background: input.trim() && !isPending ? '#3b82f6' : '#e2e8f0',
              color: input.trim() && !isPending ? '#ffffff' : '#94a3b8',
              border: 'none',
              borderRadius: '8px',
              cursor: input.trim() && !isPending ? 'pointer' : 'default',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background 0.2s'
            }}
          >
            <Send size={16} />
          </button>
        </form>
      </div>

      {/* RIGHT: SIDEBAR: SYSTEM & REGIONS SELECTOR */}
      <div style={isMobile ? {
        position: 'absolute',
        top: 0,
        right: 0,
        height: '100%',
        width: '100%',
        maxWidth: '320px',
        zIndex: 150,
        background: 'rgba(248, 250, 252, 0.5)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        borderLeft: '1px solid rgba(226, 232, 240, 0.3)',
        transform: sidebarOpen ? 'translateX(0)' : 'translateX(100%)',
        transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        display: 'flex',
        flexDirection: 'column',
        pointerEvents: sidebarOpen ? 'auto' : 'none'
      } : {
        width: sidebarOpen ? '280px' : '0px',
        minWidth: '0px',
        flexShrink: 0,
        flexGrow: 0,
        pointerEvents: sidebarOpen ? 'auto' : 'none',
        borderLeft: sidebarOpen ? '1px solid #e2e8f0' : 'none',
        display: 'flex',
        flexDirection: 'column',
        background: '#f8fafc',
        transition: 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1), border-left 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        overflow: 'hidden',
        position: 'relative',
        order: 3,
        paddingTop: '57px',
        boxSizing: 'border-box'
      }}>
        {/* Explorer Header - Rendered only on mobile view (on desktop it is integrated in the top navigation bar) */}
        {isMobile && (
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: '57px', minHeight: '57px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                onClick={() => setSidebarOpen(false)}
                title="Close Sidebar"
                style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '6px', borderRadius: '6px', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }}
                onMouseOver={(e) => e.currentTarget.style.background = '#e2e8f0'}
                onMouseOut={(e) => e.currentTarget.style.background = 'none'}
              >
                <X size={18} />
              </button>
              <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '700', color: '#0f172a', letterSpacing: '-0.025em', whiteSpace: 'nowrap' }}>SOMA Explorer</h2>
            </div>
            <button
              onClick={() => setShowSettings(!showSettings)}
              title="Settings"
              style={{
                border: 'none',
                background: 'none',
                cursor: 'pointer',
                padding: '6px',
                borderRadius: '6px',
                color: '#64748b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.2s'
              }}
              onMouseOver={(e) => e.currentTarget.style.background = '#e2e8f0'}
              onMouseOut={(e) => e.currentTarget.style.background = 'none'}
            >
              <Settings size={18} />
            </button>
          </div>
        )}

        {/* RIGHT SIDEBAR TABS: Explorer vs Skeleton Training vs Clinical Case Simulator */}
        {sidebarOpen && (
          <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', background: '#f1f5f9', padding: '4px 6px', gap: '4px', flexShrink: 0 }}>
            <button
              onClick={() => setActiveTab('explorer')}
              style={{
                flex: 1,
                padding: '6px 8px',
                fontSize: '11px',
                fontWeight: '700',
                borderRadius: '6px',
                border: 'none',
                background: activeTab === 'explorer' ? '#ffffff' : 'transparent',
                color: activeTab === 'explorer' ? '#0f172a' : '#64748b',
                boxShadow: activeTab === 'explorer' ? '0 1px 2px rgba(0,0,0,0.05)' : 'none',
                cursor: 'pointer',
                transition: 'all 0.15s',
                whiteSpace: 'nowrap'
              }}
            >
              📐 Explorer
            </button>
            <button
              onClick={() => {
                setActiveTab('training');
                setShowSkeleton(true);
                setHighlightedOrgans(['Head.Mandible', 'Head.Temporal_bone', 'Head.Maxilla']);
              }}
              style={{
                flex: 1.2,
                padding: '6px 8px',
                fontSize: '11px',
                fontWeight: '700',
                borderRadius: '6px',
                border: 'none',
                background: activeTab === 'training' ? '#ffffff' : 'transparent',
                color: activeTab === 'training' ? '#2563eb' : '#64748b',
                boxShadow: activeTab === 'training' ? '0 1px 2px rgba(0,0,0,0.05)' : 'none',
                cursor: 'pointer',
                transition: 'all 0.15s',
                whiteSpace: 'nowrap'
              }}
            >
              🦴 Skeleton Trainer
            </button>
            <button
              onClick={() => setActiveTab('clinical')}
              style={{
                flex: 1,
                padding: '6px 8px',
                fontSize: '11px',
                fontWeight: '700',
                borderRadius: '6px',
                border: 'none',
                background: activeTab === 'clinical' ? '#ffffff' : 'transparent',
                color: activeTab === 'clinical' ? '#0f172a' : '#64748b',
                boxShadow: activeTab === 'clinical' ? '0 1px 2px rgba(0,0,0,0.05)' : 'none',
                cursor: 'pointer',
                transition: 'all 0.15s',
                whiteSpace: 'nowrap'
              }}
            >
              🩺 Clinical
            </button>
          </div>
        )}

        {activeTab === 'training' ? (
          <div style={{ flex: 1, overflowY: 'auto' }}>
            <Suspense fallback={<WorkspaceLoading label="Skeleton Training" />}>
              <SkeletonTraining
                trainingState={skeletonTrainingState}
                setTrainingState={setSkeletonTrainingState}
                onFocusRegion={(region) => {
                  handleSelectOrgan(region);
                  setShowSkeleton(true);
                }}
                setMessages={setMessages}
                messages={messages}
              />
            </Suspense>
          </div>
        ) : activeTab === 'clinical' ? (
          <div style={{ flex: 1, overflowY: 'auto' }}>
            <Suspense fallback={<WorkspaceLoading label="Clinical Simulator" />}>
              <ClinicalSimulator
                activeOrgan={activeOrgan}
                onSelectOrgan={handleSelectOrgan}
                setMessages={setMessages}
                messages={messages}
              />
            </Suspense>
          </div>
        ) : (
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            {/* Layer Visibility & Opacity Controls */}
            <div style={{ padding: '12px 20px', borderBottom: isMobile ? '1px solid rgba(226, 232, 240, 0.3)' : '1px solid #e2e8f0', background: isMobile ? 'transparent' : '#f8fafc', display: 'flex', flexDirection: 'column', gap: '10px', flexShrink: 0 }}>
              <div style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', color: '#6e7176ff', letterSpacing: '0.05em' }}>
                Model Layers & Opacity
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {/* Body Mesh */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', color: '#475569', cursor: 'pointer', userSelect: 'none' }}>
                      <input
                        type="checkbox"
                        checked={showBody}
                        onChange={(e) => setShowBody(e.target.checked)}
                        style={{ width: '14px', height: '14px', accentColor: '#3b82f6', cursor: 'pointer' }}
                      />
                      <span>Body Skin</span>
                    </label>
                    <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '600' }}>{Math.round(layerOpacities.body * 100)}%</span>
                  </div>
                  {showBody && (
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={layerOpacities.body}
                      onChange={(e) => setLayerOpacities(prev => ({ ...prev, body: parseFloat(e.target.value) }))}
                      style={{ width: '100%', height: '3px', accentColor: '#3b82f6', background: '#cbd5e1', cursor: 'pointer' }}
                    />
                  )}
                </div>

                {/* Skeleton */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', color: '#475569', cursor: 'pointer', userSelect: 'none' }}>
                      <input
                        type="checkbox"
                        checked={showSkeleton}
                        onChange={(e) => setShowSkeleton(e.target.checked)}
                        style={{ width: '14px', height: '14px', accentColor: '#3b82f6', cursor: 'pointer' }}
                      />
                      <span>Skeleton</span>
                    </label>
                    <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '600' }}>{Math.round(layerOpacities.skeleton * 100)}%</span>
                  </div>
                  {showSkeleton && (
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={layerOpacities.skeleton}
                      onChange={(e) => setLayerOpacities(prev => ({ ...prev, skeleton: parseFloat(e.target.value) }))}
                      style={{ width: '100%', height: '3px', accentColor: '#3b82f6', background: '#cbd5e1', cursor: 'pointer' }}
                    />
                  )}
                </div>

                {/* Cardiovascular */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', color: '#475569', cursor: 'pointer', userSelect: 'none' }}>
                      <input
                        type="checkbox"
                        checked={showCardio}
                        onChange={(e) => {
                          setShowCardio(e.target.checked);
                          if (!e.target.checked) setShowHeart(false);
                        }}
                        style={{ width: '14px', height: '14px', accentColor: '#3b82f6', cursor: 'pointer' }}
                      />
                      <span>Cardiovascular</span>
                    </label>
                    <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '600' }}>{Math.round(layerOpacities.cardio * 100)}%</span>
                  </div>
                  {showCardio && (
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={layerOpacities.cardio}
                      onChange={(e) => setLayerOpacities(prev => ({ ...prev, cardio: parseFloat(e.target.value) }))}
                      style={{ width: '100%', height: '3px', accentColor: '#3b82f6', background: '#cbd5e1', cursor: 'pointer' }}
                    />
                  )}
                </div>

                {/* Heart */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', paddingLeft: '14px', opacity: showCardio ? 1.0 : 0.4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', color: '#475569', cursor: showCardio ? 'pointer' : 'default', userSelect: 'none' }}>
                      <input
                        type="checkbox"
                        checked={showHeart}
                        disabled={!showCardio}
                        onChange={(e) => setShowHeart(e.target.checked)}
                        style={{ width: '14px', height: '14px', accentColor: '#3b82f6', cursor: showCardio ? 'pointer' : 'default' }}
                      />
                      <span>Detailed Heart</span>
                    </label>
                    <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '600' }}>{Math.round(layerOpacities.heart * 100)}%</span>
                  </div>
                  {showHeart && showCardio && (
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={layerOpacities.heart}
                      onChange={(e) => setLayerOpacities(prev => ({ ...prev, heart: parseFloat(e.target.value) }))}
                      style={{ width: '100%', height: '3px', accentColor: '#3b82f6', background: '#cbd5e1', cursor: 'pointer' }}
                    />
                  )}
                </div>

                {/* Nervous System & Sub-systems */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', color: '#475569', cursor: 'pointer', userSelect: 'none' }}>
                      <input
                        type="checkbox"
                        checked={showNervous}
                        onChange={(e) => handleToggleNervous(e.target.checked)}
                        style={{ width: '14px', height: '14px', accentColor: '#3b82f6', cursor: 'pointer' }}
                      />
                      <span>Nervous System</span>
                    </label>
                    <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '600' }}>{Math.round(layerOpacities.nervous * 100)}%</span>
                  </div>

                  {showNervous && (
                    <>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={layerOpacities.nervous}
                        onChange={(e) => setLayerOpacities(prev => ({ ...prev, nervous: parseFloat(e.target.value) }))}
                        style={{ width: '100%', height: '3px', accentColor: '#3b82f6', background: '#cbd5e1', cursor: 'pointer', margin: '2px 0 6px 0' }}
                      />

                      {/* Nervous Sub-systems Division Checklist */}
                      <div style={{
                        marginLeft: '8px',
                        paddingLeft: '10px',
                        borderLeft: '2px solid #e2e8f0',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '5px',
                        marginTop: '2px',
                        marginBottom: '6px'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                          <span style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            Sub-Systems
                          </span>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => handleSelectAllNervous(true)}
                              style={{ background: 'none', border: 'none', padding: 0, fontSize: '10px', color: '#2563eb', cursor: 'pointer', fontWeight: '700' }}
                            >
                              All
                            </button>
                            <span style={{ color: '#cbd5e1', fontSize: '10px' }}>|</span>
                            <button
                              type="button"
                              onClick={() => handleSelectAllNervous(false)}
                              style={{ background: 'none', border: 'none', padding: 0, fontSize: '10px', color: '#64748b', cursor: 'pointer', fontWeight: '600' }}
                            >
                              None
                            </button>
                          </div>
                        </div>

                        {[
                          { id: 'brain', label: 'Brain & Encephalon', count: 215 },
                          { id: 'cranialNerves', label: 'Cranial Nerves (I–XII)', count: 75 },
                          { id: 'spinalCord', label: 'Spinal Cord & CSF', count: 44 },
                          { id: 'peripheralNerves', label: 'Peripheral Nerves (PNS)', count: 188 },
                          { id: 'autonomic', label: 'Autonomic System (ANS)', count: 6 },
                          { id: 'specialSenses', label: 'Sensory Organs (Eyes/Ear)', count: 54 }
                        ].map(sub => (
                          <label
                            key={sub.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              fontSize: '11px',
                              color: nervousSubsystems[sub.id] ? '#1e293b' : '#94a3b8',
                              fontWeight: nervousSubsystems[sub.id] ? '600' : '400',
                              cursor: 'pointer',
                              userSelect: 'none',
                              padding: '2px 4px',
                              borderRadius: '4px',
                              transition: 'background 0.15s'
                            }}
                            onMouseOver={(e) => e.currentTarget.style.background = '#f1f5f9'}
                            onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <input
                                type="checkbox"
                                checked={!!nervousSubsystems[sub.id]}
                                onChange={() => handleToggleNervousSubsystem(sub.id)}
                                style={{ width: '12px', height: '12px', accentColor: '#2563eb', cursor: 'pointer' }}
                              />
                              <span>{sub.label}</span>
                            </div>
                            <span style={{ fontSize: '9px', color: '#64748b', background: '#f1f5f9', padding: '1px 5px', borderRadius: '10px', fontWeight: '600' }}>
                              {sub.count}
                            </span>
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Muscular System Layer */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', color: '#1e293b', cursor: 'pointer', userSelect: 'none' }}>
                      <input
                        type="checkbox"
                        checked={showMuscular}
                        onChange={(e) => setShowMuscular(e.target.checked)}
                        style={{ width: '14px', height: '14px', accentColor: '#3b82f6', cursor: 'pointer' }}
                      />
                      <span>Muscular System</span>
                    </label>
                    <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '600' }}>{Math.round(layerOpacities.muscular * 100)}%</span>
                  </div>
                  {showMuscular && (
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={layerOpacities.muscular}
                      onChange={(e) => setLayerOpacities(prev => ({ ...prev, muscular: parseFloat(e.target.value) }))}
                      style={{ width: '100%', height: '3px', accentColor: '#3b82f6', background: '#cbd5e1', cursor: 'pointer' }}
                    />
                  )}
                </div>

                {/* Muscular Insertions & Origins Footprints */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', paddingLeft: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', color: '#475569', cursor: 'pointer', userSelect: 'none' }}>
                      <input
                        type="checkbox"
                        checked={showMuscularInsertions}
                        onChange={(e) => setShowMuscularInsertions(e.target.checked)}
                        style={{ width: '14px', height: '14px', accentColor: '#3b82f6', cursor: 'pointer' }}
                      />
                      <span>Tendon Attachments (Insertions)</span>
                    </label>
                    <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '600' }}>{Math.round(layerOpacities.muscularInsertions * 100)}%</span>
                  </div>
                  {showMuscularInsertions && (
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={layerOpacities.muscularInsertions}
                      onChange={(e) => setLayerOpacities(prev => ({ ...prev, muscularInsertions: parseFloat(e.target.value) }))}
                      style={{ width: '100%', height: '3px', accentColor: '#3b82f6', background: '#cbd5e1', cursor: 'pointer' }}
                    />
                  )}
                </div>

                {/* Visceral */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', color: '#475569', cursor: 'pointer', userSelect: 'none' }}>
                      <input
                        type="checkbox"
                        checked={showVisceral}
                        onChange={(e) => handleToggleVisceral(e.target.checked)}
                        style={{ width: '14px', height: '14px', accentColor: '#3b82f6', cursor: 'pointer' }}
                      />
                      <span>Visceral System</span>
                    </label>
                    <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '600' }}>{Math.round(layerOpacities.visceral * 100)}%</span>
                  </div>
                  {showVisceral && (
                    <>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={layerOpacities.visceral}
                        onChange={(e) => setLayerOpacities(prev => ({ ...prev, visceral: parseFloat(e.target.value) }))}
                        style={{ width: '100%', height: '3px', accentColor: '#3b82f6', background: '#cbd5e1', cursor: 'pointer' }}
                      />

                      {/* Visceral Subsystems Selector Panel */}
                      <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                        background: '#f8fafc',
                        padding: '8px 10px',
                        borderRadius: '6px',
                        border: '1px solid #e2e8f0',
                        marginTop: '4px'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                          <span style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            Visceral Organs
                          </span>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => handleSelectAllVisceral(true)}
                              style={{ background: 'none', border: 'none', padding: 0, fontSize: '10px', color: '#2563eb', cursor: 'pointer', fontWeight: '700' }}
                            >
                              All
                            </button>
                            <span style={{ color: '#cbd5e1', fontSize: '10px' }}>|</span>
                            <button
                              type="button"
                              onClick={() => handleSelectAllVisceral(false)}
                              style={{ background: 'none', border: 'none', padding: 0, fontSize: '10px', color: '#64748b', cursor: 'pointer', fontWeight: '600' }}
                            >
                              None
                            </button>
                          </div>
                        </div>

                        {[
                          { id: 'digestive', label: 'Digestive (G.I. & Liver)', count: 50 },
                          { id: 'respiratory', label: 'Respiratory (Lungs & Airway)', count: 38 },
                          { id: 'urinary', label: 'Urinary (Kidneys & Bladder)', count: 8 },
                          { id: 'endocrine', label: 'Endocrine (Glands & Hypophysis)', count: 10 },
                          { id: 'reproductive', label: 'Reproductive (Genital Organs)', count: 14 }
                        ].map(sub => (
                          <label
                            key={sub.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              fontSize: '11px',
                              color: visceralSubsystems[sub.id] ? '#1e293b' : '#94a3b8',
                              fontWeight: visceralSubsystems[sub.id] ? '600' : '400',
                              cursor: 'pointer',
                              userSelect: 'none',
                              padding: '2px 4px',
                              borderRadius: '4px',
                              transition: 'background 0.15s'
                            }}
                            onMouseOver={(e) => e.currentTarget.style.background = '#f1f5f9'}
                            onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <input
                                type="checkbox"
                                checked={!!visceralSubsystems[sub.id]}
                                onChange={() => handleToggleVisceralSubsystem(sub.id)}
                                style={{ width: '12px', height: '12px', accentColor: '#2563eb', cursor: 'pointer' }}
                              />
                              <span>{sub.label}</span>
                            </div>
                            <span style={{ fontSize: '9px', color: '#64748b', background: '#f1f5f9', padding: '1px 5px', borderRadius: '10px', fontWeight: '600' }}>
                              {sub.count}
                            </span>
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Multi-Planar Clipping Planes Section */}
            <div style={{ padding: '12px 20px', borderBottom: '1px solid #e2e8f0', background: '#ffffff', display: 'flex', flexDirection: 'column', gap: '8px', flexShrink: 0 }}>
              <div style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', color: '#6e7176ff', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Scissors size={12} /> Multi-Planar Slicing
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {/* X Plane */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '600', color: '#475569', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={clipEnabledX}
                        onChange={(e) => setClipEnabledX(e.target.checked)}
                        style={{ width: '13px', height: '13px', accentColor: '#ef4444' }}
                      />
                      <span>Sagittal (X-Cut)</span>
                    </label>
                    <span style={{ fontSize: '10px', color: '#ef4444', fontWeight: '600' }}>{clipX.toFixed(2)}</span>
                  </div>
                  {clipEnabledX && (
                    <input
                      type="range"
                      min="-1.0"
                      max="1.0"
                      step="0.02"
                      value={clipX}
                      onChange={(e) => setClipX(parseFloat(e.target.value))}
                      style={{ width: '100%', height: '3px', accentColor: '#ef4444' }}
                    />
                  )}
                </div>

                {/* Y Plane */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '600', color: '#475569', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={clipEnabledY}
                        onChange={(e) => setClipEnabledY(e.target.checked)}
                        style={{ width: '13px', height: '13px', accentColor: '#22c55e' }}
                      />
                      <span>Transverse (Y-Cut)</span>
                    </label>
                    <span style={{ fontSize: '10px', color: '#22c55e', fontWeight: '600' }}>{clipY.toFixed(2)}</span>
                  </div>
                  {clipEnabledY && (
                    <input
                      type="range"
                      min="-1.5"
                      max="1.5"
                      step="0.02"
                      value={clipY}
                      onChange={(e) => setClipY(parseFloat(e.target.value))}
                      style={{ width: '100%', height: '3px', accentColor: '#22c55e' }}
                    />
                  )}
                </div>

                {/* Z Plane */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '600', color: '#475569', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={clipEnabledZ}
                        onChange={(e) => setClipEnabledZ(e.target.checked)}
                        style={{ width: '13px', height: '13px', accentColor: '#3b82f6' }}
                      />
                      <span>Coronal (Z-Cut)</span>
                    </label>
                    <span style={{ fontSize: '10px', color: '#3b82f6', fontWeight: '600' }}>{clipZ.toFixed(2)}</span>
                  </div>
                  {clipEnabledZ && (
                    <input
                      type="range"
                      min="-1.0"
                      max="1.0"
                      step="0.02"
                      value={clipZ}
                      onChange={(e) => setClipZ(parseFloat(e.target.value))}
                      style={{ width: '100%', height: '3px', accentColor: '#3b82f6' }}
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Model Physiology Controls */}
            <div style={{ padding: '12px 20px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '8px', flexShrink: 0 }}>
              <div style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', color: '#6e7176ff', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <User size={12} /> Model Physiology
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {/* Arrhythmia Switch */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: '#475569' }}>Heart rhythm</span>
                  <select
                    value={enableArrhythmia}
                    onChange={(e) => {
                      setEnableArrhythmia(e.target.value);
                      if (e.target.value !== 'none') {
                        setHeartbeatActive(true);
                      }
                    }}
                    style={{ padding: '4px 6px', fontSize: '11px', border: '1px solid #cbd5e1', borderRadius: '4px', background: '#ffffff', outline: 'none', color: '#475569', fontWeight: '600' }}
                  >
                    <option value="none">Sinus (Normal)</option>
                    <option value="tachycardia">Tachycardia (Fast)</option>
                    <option value="bradycardia">Bradycardia (Slow)</option>
                    <option value="v-fib">V-Fib (Chaotic)</option>
                  </select>
                </div>
              </div>
            </div>

        {/* Systems and Regions Explorer */}
        <div style={{ display: 'flex', flexDirection: 'column', borderBottom: '1px solid #e2e8f0', flexShrink: 0 }}>
          {/* System Category Tabs */}
          <div style={{ padding: '10px 14px', borderBottom: isMobile ? '1px solid rgba(226, 232, 240, 0.3)' : '1px solid #e2e8f0', display: 'flex', flexWrap: 'wrap', gap: '6px', background: 'rgb(248, 250, 252)' }}>
            {allSystems.map((sys) => (
              <button
                key={sys}
                onClick={() => handleSelectSystem(sys)}
                style={{
                  padding: '4px 8px',
                  fontSize: '11px',
                  fontWeight: '600',
                  borderRadius: '4px',
                  border: '1px solid',
                  borderColor: selectedSystem === sys ? '#3b82f6' : '#cbd5e1',
                  background: selectedSystem === sys ? '#eff6ff' : '#ffffff',
                  color: selectedSystem === sys ? '#1d4ed8' : '#475569',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                {sys}
              </button>
            ))}
          </div>

          {/* Scrollable list of regions in the selected system */}
          <div style={{ maxHeight: '340px', overflowY: 'auto', padding: '12px' }}>
            <div style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', color: '#94a3b8', marginBottom: '8px', paddingLeft: '8px' }}>
              {selectedSystem} Regions ({systemMeshes.length})
            </div>
            {selectedSystem === "Cardiovascular" ? (
              // Grouped cardiovascular list
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {['Heart', 'Head & Brain', 'Lungs', 'Kidneys', 'Upper Limbs (Arms/Hands)', 'Lower Limbs (Legs/Feet)', 'Body (Abdomen & Pelvis)', 'Other Vessels'].map((group) => {
                  const groupMeshes = systemMeshes.filter(mesh => mesh.group === group);
                  if (groupMeshes.length === 0) return null;
                  return (
                    <div key={group} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <div style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        color: '#475569',
                        marginTop: '8px',
                        marginBottom: '4px',
                        paddingLeft: '8px',
                        borderLeft: '2px solid #3b82f6',
                        background: '#f1f5f9',
                        padding: '4px 8px',
                        borderRadius: '4px'
                      }}>
                        {group} ({groupMeshes.length})
                      </div>
                      {groupMeshes.map((mesh) => {
                        const isSelected = activeOrgan === mesh.id;
                        const isHovered = hoveredOrgan === mesh.id;
                        return (
                          <button
                            key={mesh.id}
                            onClick={() => {
                              handleSelectOrgan(mesh.id);
                              if (isMobile) setSidebarOpen(false); // Auto-close drawer on select
                            }}
                            onMouseEnter={() => setHoveredOrgan(mesh.id)}
                            onMouseLeave={() => setHoveredOrgan(null)}
                            style={{
                              textAlign: 'left',
                              padding: '6px 12px',
                              fontSize: '12px',
                              borderRadius: '6px',
                              border: 'none',
                              background: isSelected ? '#3b82f6' : (isHovered ? '#e2e8f0' : 'transparent'),
                              color: isSelected ? '#ffffff' : '#334155',
                              cursor: 'pointer',
                              transition: 'all 0.1s',
                              fontWeight: isSelected ? '600' : 'normal',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {mesh.name.replace(/(Left|Right|Central)\s*/, '')}
                            <span style={{ fontSize: '10px', float: 'right', opacity: 0.6 }}>
                              {mesh.side !== 'Central' ? mesh.side[0] : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            ) : selectedSystem === "Muscular" ? (
              // Grouped muscular system list by region
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {['Head & Neck', 'Chest, Abdomen & Spine', 'Upper Extremity (Shoulder, Arm, Hand)', 'Lower Extremity (Hip, Thigh, Leg, Foot)'].map((group) => {
                  const groupMeshes = systemMeshes.filter(mesh => getMuscularGroup(mesh.id || mesh.name) === group);
                  if (groupMeshes.length === 0) return null;
                  return (
                    <div key={group} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <div style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        color: '#475569',
                        marginTop: '8px',
                        marginBottom: '4px',
                        paddingLeft: '8px',
                        borderLeft: '2px solid #ef4444',
                        background: '#fef2f2',
                        padding: '4px 8px',
                        borderRadius: '4px'
                      }}>
                        {group} ({groupMeshes.length})
                      </div>
                      {groupMeshes.map((mesh) => {
                        const isSelected = activeOrgan === mesh.id;
                        const isHovered = hoveredOrgan === mesh.id;
                        return (
                          <button
                            key={mesh.id}
                            onClick={() => {
                              handleSelectOrgan(mesh.id);
                              if (isMobile) setSidebarOpen(false);
                            }}
                            onMouseEnter={() => setHoveredOrgan(mesh.id)}
                            onMouseLeave={() => setHoveredOrgan(null)}
                            style={{
                              textAlign: 'left',
                              padding: '6px 12px',
                              fontSize: '12px',
                              borderRadius: '6px',
                              border: 'none',
                              background: isSelected ? '#ef4444' : (isHovered ? '#fee2e2' : 'transparent'),
                              color: isSelected ? '#ffffff' : '#334155',
                              cursor: 'pointer',
                              transition: 'all 0.1s',
                              fontWeight: isSelected ? '600' : 'normal',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {mesh.name.replace(/(Left|Right|Central)\s*/, '')}
                            <span style={{ fontSize: '10px', float: 'right', opacity: 0.6 }}>
                              {mesh.side !== 'Central' ? mesh.side[0] : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            ) : selectedSystem === "Muscular Insertions" ? (
              // Grouped muscular attachments into Origins and Insertions
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {[
                  { key: 'origin', title: 'Muscle Origins (Bony Anchors)', border: '#dc2626', bg: '#fef2f2', btnHover: '#fee2e2', btnActive: '#dc2626' },
                  { key: 'insertion', title: 'Muscle Insertions (Distal Tendons)', border: '#2563eb', bg: '#eff6ff', btnHover: '#dbeafe', btnActive: '#2563eb' }
                ].map((category) => {
                  const groupMeshes = systemMeshes.filter(mesh => {
                    const isOrigin = (mesh.id && /\.o(\d*[lr]|$)/i.test(mesh.id)) || (mesh.name && mesh.name.includes('(Origin)'));
                    return category.key === 'origin' ? isOrigin : !isOrigin;
                  });
                  if (groupMeshes.length === 0) return null;
                  return (
                    <div key={category.key} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <div style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        color: '#475569',
                        marginTop: '8px',
                        marginBottom: '4px',
                        paddingLeft: '8px',
                        borderLeft: `2px solid ${category.border}`,
                        background: category.bg,
                        padding: '4px 8px',
                        borderRadius: '4px'
                      }}>
                        {category.title} ({groupMeshes.length})
                      </div>
                      {groupMeshes.map((mesh) => {
                        const isSelected = activeOrgan === mesh.id;
                        const isHovered = hoveredOrgan === mesh.id;
                        return (
                          <button
                            key={mesh.id}
                            onClick={() => {
                              handleSelectOrgan(mesh.id);
                              if (isMobile) setSidebarOpen(false);
                            }}
                            onMouseEnter={() => setHoveredOrgan(mesh.id)}
                            onMouseLeave={() => setHoveredOrgan(null)}
                            style={{
                              textAlign: 'left',
                              padding: '6px 12px',
                              fontSize: '12px',
                              borderRadius: '6px',
                              border: 'none',
                              background: isSelected ? category.btnActive : (isHovered ? category.btnHover : 'transparent'),
                              color: isSelected ? '#ffffff' : '#334155',
                              cursor: 'pointer',
                              transition: 'all 0.1s',
                              fontWeight: isSelected ? '600' : 'normal',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {mesh.name.replace(/(Left|Right|Central)\s*/, '')}
                            <span style={{ fontSize: '10px', float: 'right', opacity: 0.6 }}>
                              {mesh.side !== 'Central' ? mesh.side[0] : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            ) : (
              // Standard flat list
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {systemMeshes.map((mesh) => {
                  const isSelected = activeOrgan === mesh.id;
                  const isHovered = hoveredOrgan === mesh.id;
                  return (
                    <button
                      key={mesh.id}
                      onClick={() => {
                        handleSelectOrgan(mesh.id);
                        if (isMobile) setSidebarOpen(false); // Auto-close drawer on select
                      }}
                      onMouseEnter={() => setHoveredOrgan(mesh.id)}
                      onMouseLeave={() => setHoveredOrgan(null)}
                      style={{
                        textAlign: 'left',
                        padding: '8px 12px',
                        fontSize: '13px',
                        borderRadius: '6px',
                        border: 'none',
                        background: isSelected ? '#3b82f6' : (isHovered ? '#e2e8f0' : 'transparent'),
                        color: isSelected ? '#ffffff' : '#334155',
                        cursor: 'pointer',
                        transition: 'all 0.1s',
                        fontWeight: isSelected ? '600' : 'normal',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {mesh.name.replace(/(Left|Right|Central)\s*/, '')}
                      <span style={{ fontSize: '10px', float: 'right', opacity: 0.6 }}>
                        {mesh.side !== 'Central' ? mesh.side[0] : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* System Animations Controls */}
        <div style={{ display: 'flex', flexDirection: 'column', background: '#f8fafc', flexShrink: 0 }}>
          <div style={{
            padding: '12px 20px',
            borderBottom: '1px solid #e2e8f0',
            background: '#f1f5f9',
            fontSize: '10px',
            fontWeight: '700',
            textTransform: 'uppercase',
            color: '#94a3b8',
            letterSpacing: '0.05em'
          }}>
            System Animations
          </div>

          <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* LUNGS BREATHING ANIMATION */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>🫁</span> Lungs Breathing (Respiration)
                </div>
                {breathingActive && (
                  <span style={{ fontSize: '10px', fontWeight: '600', color: '#059669', background: '#d1fae5', padding: '2px 8px', borderRadius: '9999px' }}>
                    Active
                  </span>
                )}
              </div>
              <div style={{ fontSize: '11px', color: '#64748b', lineHeight: '1.4' }}>
                Simulates physiological tri-axial lung expansion (bucket-handle & pump-handle mechanics, diaphragmatic base descent, and passive elastic recoil).
              </div>

              {/* Play/Pause Button */}
              <button
                onClick={() => {
                  const nextActive = !breathingActive;
                  setBreathingActive(nextActive);
                  if (nextActive) {
                    setShowVisceral(true);
                    setVisceralSubsystems(prev => ({ ...prev, respiratory: true }));
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '10px 16px',
                  fontSize: '12px',
                  fontWeight: '600',
                  borderRadius: '6px',
                  border: 'none',
                  background: breathingActive ? '#ef4444' : '#0ea5e9',
                  color: '#ffffff',
                  cursor: 'pointer',
                  transition: 'background 0.2s',
                  boxShadow: '0 2px 4px rgba(0, 0, 0, 0.05)'
                }}
              >
                {breathingActive ? <Pause size={14} /> : <Play size={14} />}
                {breathingActive ? 'Pause Breathing' : 'Start Breathing'}
              </button>

              {/* Respiration Rate Slider */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '2px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: '600', color: '#475569' }}>
                  <span>Respiration Rate</span>
                  <span style={{ color: '#0ea5e9' }}>{breathingRate} Breaths/min</span>
                </div>
                <input
                  type="range"
                  min="6"
                  max="30"
                  value={breathingRate}
                  onChange={(e) => setBreathingRate(parseInt(e.target.value))}
                  style={{ width: '100%', accentColor: '#0ea5e9', cursor: 'pointer' }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: '#94a3b8' }}>
                  <span>6 (Bradypnea)</span>
                  <span>14 (Normal)</span>
                  <span>30 (Tachypnea)</span>
                </div>
              </div>
            </div>

            {/* HEART BEAT ANIMATION */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>❤️</span> Heart Beat Animation
                </div>
                {heartbeatActive && (
                  <span style={{ fontSize: '10px', fontWeight: '600', color: '#dc2626', background: '#fee2e2', padding: '2px 8px', borderRadius: '9999px' }}>
                    Active
                  </span>
                )}
              </div>
              <div style={{ fontSize: '11px', color: '#64748b', lineHeight: '1.4' }}>
                Simulates a biologically accurate, elastic cardiac cycle (atrial systole followed by ventricular contraction with elastic recoil jiggles).
              </div>

              {/* Play/Pause Button */}
              <button
                onClick={() => {
                  const nextActive = !heartbeatActive;
                  setHeartbeatActive(nextActive);
                  if (nextActive) {
                    setShowHeart(true);
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '10px 16px',
                  fontSize: '12px',
                  fontWeight: '600',
                  borderRadius: '6px',
                  border: 'none',
                  background: heartbeatActive ? '#ef4444' : '#3b82f6',
                  color: '#ffffff',
                  cursor: 'pointer',
                  transition: 'background 0.2s',
                  boxShadow: '0 2px 4px rgba(0, 0, 0, 0.05)'
                }}
              >
                {heartbeatActive ? <Pause size={14} /> : <Play size={14} />}
                {heartbeatActive ? 'Pause Heartbeat' : 'Start Heartbeat'}
              </button>

              {/* BPM Slider */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '2px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: '600', color: '#475569' }}>
                  <span>Heart Rate</span>
                  <span style={{ color: '#3b82f6' }}>{heartbeatBpm} BPM</span>
                </div>
                <input
                  type="range"
                  min="40"
                  max="180"
                  value={heartbeatBpm}
                  onChange={(e) => setHeartbeatBpm(parseInt(e.target.value))}
                  style={{ width: '100%', accentColor: '#3b82f6', cursor: 'pointer' }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: '#94a3b8' }}>
                  <span>40 (Bradycardia)</span>
                  <span>72 (Normal)</span>
                  <span>180 (Tachycardia)</span>
                </div>
              </div>
            </div>

            {/* SKELETON JAW & SPEECH PRONUNCIATION TEST */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>💀</span> Skeleton Jaw & Sound Pronunciation
                </div>
                {(jawSpeechActive || jawSpeechAngle > 0) && (
                  <span style={{ fontSize: '10px', fontWeight: '600', color: '#6366f1', background: '#e0e7ff', padding: '2px 8px', borderRadius: '9999px' }}>
                    Active
                  </span>
                )}
              </div>
              <div style={{ fontSize: '11px', color: '#64748b', lineHeight: '1.4' }}>
                Tests anatomical TMJ hinge kinematics during phonetic speech vowels, consonants, and continuous sentence cadence.
              </div>

              {/* Continuous Sentence Simulation Button */}
              <button
                onClick={() => {
                  const nextActive = !jawSpeechActive;
                  setJawSpeechActive(nextActive);
                  if (nextActive) {
                    setShowSkeleton(true);
                    setJawSpeechPhoneme('sentence');
                    setJawSpeechAngle(0);
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '10px 16px',
                  fontSize: '12px',
                  fontWeight: '600',
                  borderRadius: '6px',
                  border: 'none',
                  background: jawSpeechActive && jawSpeechPhoneme === 'sentence' ? '#ef4444' : '#6366f1',
                  color: '#ffffff',
                  cursor: 'pointer',
                  transition: 'background 0.2s',
                  boxShadow: '0 2px 4px rgba(0, 0, 0, 0.05)'
                }}
              >
                {jawSpeechActive && jawSpeechPhoneme === 'sentence' ? <Pause size={14} /> : <Play size={14} />}
                {jawSpeechActive && jawSpeechPhoneme === 'sentence' ? 'Pause Speech Cadence' : 'Simulate Speech Sentence'}
              </button>

              {/* A-Z Alphabet Autoplay & Continuous Cadence Controls */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  onClick={runAlphabetTour}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '9px 12px',
                    fontSize: '11px',
                    fontWeight: '600',
                    borderRadius: '6px',
                    border: 'none',
                    background: isAlphabetTourActive ? '#ef4444' : '#6366f1',
                    color: '#ffffff',
                    cursor: 'pointer',
                    transition: 'background 0.2s',
                    boxShadow: '0 2px 4px rgba(0, 0, 0, 0.05)'
                  }}
                >
                  {isAlphabetTourActive ? <Pause size={13} /> : <Play size={13} />}
                  {isAlphabetTourActive ? 'Stop A-Z Tour' : 'Autoplay A-Z Phonics'}
                </button>

                <button
                  onClick={() => {
                    const nextActive = !jawSpeechActive;
                    setJawSpeechActive(nextActive);
                    if (nextActive) {
                      setShowSkeleton(true);
                      setJawSpeechPhoneme('sentence');
                      setJawSpeechAngle(0);
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '9px 12px',
                    fontSize: '11px',
                    fontWeight: '600',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    background: jawSpeechActive && jawSpeechPhoneme === 'sentence' ? '#e0e7ff' : '#ffffff',
                    color: jawSpeechActive && jawSpeechPhoneme === 'sentence' ? '#4338ca' : '#475569',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  <span>🗣️</span>
                  <span>{jawSpeechActive && jawSpeechPhoneme === 'sentence' ? 'Pause Cadence' : 'Speech Cadence'}</span>
                </button>
              </div>

              {/* Custom Text Pronunciation Box */}
              <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
                <input
                  type="text"
                  value={customPhonicsText}
                  onChange={(e) => setCustomPhonicsText(e.target.value)}
                  placeholder="Type any word or sentence..."
                  style={{
                    flex: 1,
                    padding: '6px 10px',
                    fontSize: '12px',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    outline: 'none'
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') playCustomTextSequence(customPhonicsText);
                  }}
                />
                <button
                  onClick={() => playCustomTextSequence(customPhonicsText)}
                  style={{
                    padding: '6px 12px',
                    fontSize: '11px',
                    fontWeight: '600',
                    borderRadius: '6px',
                    border: 'none',
                    background: '#3b82f6',
                    color: '#ffffff',
                    cursor: 'pointer'
                  }}
                >
                  Speak
                </button>
              </div>

              {/* Active Sound Indicator Info */}
              {jawSpeechActive && jawSpeechPhoneme && PHONICS_A_TO_Z[jawSpeechPhoneme] && (
                <div style={{ background: '#ede9fe', padding: '8px 12px', borderRadius: '6px', border: '1px solid #c7d2fe', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: '12px', fontWeight: '700', color: '#4338ca' }}>
                    {PHONICS_A_TO_Z[jawSpeechPhoneme].name}
                  </div>
                  <div style={{ fontSize: '10px', fontWeight: '600', color: '#6366f1', background: '#ffffff', padding: '2px 8px', borderRadius: '9999px' }}>
                    {PHONICS_A_TO_Z[jawSpeechPhoneme].category} • {PHONICS_A_TO_Z[jawSpeechPhoneme].angle}°
                  </div>
                </div>
              )}

              {/* Full A-Z Phonics Soundboard */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', fontWeight: '600', color: '#475569' }}>
                    Phonics A-Z Mouth Shapes & Soundboard:
                  </span>
                  <span style={{ fontSize: '10px', color: '#94a3b8' }}>Click letter to articulate & speak</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '4px', maxHeight: '150px', overflowY: 'auto', padding: '2px' }}>
                  {Object.entries(PHONICS_A_TO_Z).map(([key, data]) => {
                    const isSelected = jawSpeechActive && jawSpeechPhoneme === key;
                    return (
                      <button
                        key={key}
                        onClick={() => playPhonemeWithAudio(key)}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          padding: '5px 2px',
                          borderRadius: '6px',
                          border: isSelected ? '1.5px solid #6366f1' : '1px solid #cbd5e1',
                          background: isSelected ? '#ede9fe' : '#ffffff',
                          color: isSelected ? '#4f46e5' : '#334155',
                          fontSize: '11px',
                          fontWeight: '700',
                          cursor: 'pointer',
                          transition: 'all 0.15s',
                          boxShadow: isSelected ? '0 0 0 2px rgba(99, 102, 241, 0.2)' : 'none'
                        }}
                      >
                        <span>{key}</span>
                        <span style={{ fontSize: '8px', fontWeight: '500', color: isSelected ? '#6366f1' : '#94a3b8' }}>{data.angle}°</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Manual Jaw Opening Angle Slider */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '2px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: '600', color: '#475569' }}>
                  <span>Manual TMJ Hinge Opening</span>
                  <span style={{ color: '#6366f1' }}>{jawSpeechAngle > 0 ? `${jawSpeechAngle.toFixed(1)}°` : 'Dynamic'}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="7.5"
                  step="0.1"
                  value={jawSpeechAngle}
                  onChange={(e) => {
                    setShowSkeleton(true);
                    setJawSpeechActive(false);
                    setJawSpeechAngle(parseFloat(e.target.value));
                  }}
                  style={{ width: '100%', accentColor: '#6366f1', cursor: 'pointer' }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: '#94a3b8' }}>
                  <span>0° (Closed /M/)</span>
                  <span>3.8° (Mid /E/)</span>
                  <span>6.8° (Open /A/)</span>
                </div>
              </div>
            </div>
          </div>
        </div>
          </div>
    )}
  </div>

      {/* SETTINGS DRAWER MODAL */}
      {showSettings && (
        <div role="dialog" aria-modal="true" aria-label="AI Tutor Settings" style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(15, 23, 42, 0.3)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: '#ffffff', width: '90%', maxWidth: '420px', padding: '24px', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)' }}>
            <h3 style={{ margin: '0 0 10px 0', fontSize: '18px', fontWeight: '700', color: '#0f172a' }}>Gemini Tutor Settings</h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#64748b', lineHeight: '1.4' }}>
              Enter your Gemini API Key to enable general reasoning and anatomical queries. The key is stored locally in your browser.
            </p>

             <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
              <label style={{ fontSize: '12px', fontWeight: '600', color: '#475569' }}>Gemini API Key</label>
              <input
                type="password"
                value={settingsKeyInput}
                onChange={(e) => setSettingsKeyInput(e.target.value)}
                placeholder="AIzaSy..."
                style={{ padding: '10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px', width: '100%', boxSizing: 'border-box', outline: 'none' }}
                onFocus={(e) => e.target.style.borderColor = '#3b82f6'}
                onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
              <label style={{ fontSize: '12px', fontWeight: '600', color: '#475569' }}>Claude API Key (Optional, best for 3D narration)</label>
              <input
                type="password"
                value={settingsClaudeKeyInput}
                onChange={(e) => setSettingsClaudeKeyInput(e.target.value)}
                placeholder="sk-ant-..."
                style={{ padding: '10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px', width: '100%', boxSizing: 'border-box', outline: 'none' }}
                onFocus={(e) => e.target.style.borderColor = '#3b82f6'}
                onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
              <label style={{ fontSize: '12px', fontWeight: '600', color: '#475569' }}>OpenAI API Key (Optional)</label>
              <input
                type="password"
                value={settingsOpenaiKeyInput}
                onChange={(e) => setSettingsOpenaiKeyInput(e.target.value)}
                placeholder="sk-proj-..."
                style={{ padding: '10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px', width: '100%', boxSizing: 'border-box', outline: 'none' }}
                onFocus={(e) => e.target.style.borderColor = '#3b82f6'}
                onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '16px' }}>
              <label style={{ fontSize: '12px', fontWeight: '600', color: '#475569' }}>Preferred AI Tutor Model</label>
              <select
                value={settingsModelInput}
                onChange={(e) => setSettingsModelInput(e.target.value)}
                style={{ padding: '10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px', width: '100%', outline: 'none', background: '#ffffff', color: '#475569' }}
              >
                <optgroup label="Google Gemini (Key or Puter Profile)">
                  <option value="google/gemini-2.5-flash">Gemini 2.5 Flash (Default)</option>
                  <option value="google/gemini-2.5-pro">Gemini 2.5 Pro (Clinical Analysis)</option>
                  <option value="google/gemini-1.5-flash">Gemini 1.5 Flash</option>
                </optgroup>
                <optgroup label="OpenAI GPT (OpenAI Key Required)">
                  <option value="gpt-4o">GPT-4o (Clinical)</option>
                  <option value="gpt-4o-mini">GPT-4o mini (Fast)</option>
                </optgroup>
              </select>
            </div>

            {/* Puter Account Integration */}
            <div style={{ borderTop: '1px solid #e2e8f0', marginTop: '12px', paddingTop: '12px', marginBottom: '16px' }}>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>Puter Account Profile</h4>
              {loadingPuterAuth ? (
                <p style={{ fontSize: '12px', color: '#64748b' }}>Checking authentication...</p>
              ) : puterSignedIn ? (
                <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#3b82f6', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '700', fontSize: '12px' }}>
                      {puterUser?.username?.charAt(0).toUpperCase() || 'U'}
                    </div>
                    <div>
                      <p style={{ margin: 0, fontSize: '12px', fontWeight: '600', color: '#1e293b' }}>@{puterUser?.username || 'User'}</p>
                      <p style={{ margin: 0, fontSize: '10px', color: '#64748b' }}>Connected via Puter.js</p>
                    </div>
                  </div>
                  <button
                    onClick={handlePuterSignOut}
                    style={{ marginTop: '8px', padding: '5px 10px', fontSize: '11px', fontWeight: '600', color: '#dc2626', background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: '6px', cursor: 'pointer', width: '100%' }}
                  >
                    Disconnect Profile
                  </button>
                </div>
              ) : (
                <div>
                  <p style={{ margin: '0 0 8px 0', fontSize: '11px', color: '#64748b', lineHeight: '1.4' }}>
                    Authenticate with your Puter profile to get keyless, serverless AI tutoring instantly.
                  </p>
                  <button
                    onClick={handlePuterSignIn}
                    style={{ padding: '8px 12px', border: 'none', background: '#3b82f6', color: '#ffffff', borderRadius: '6px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  >
                    <span>🔑</span> Connect Puter Profile
                  </button>
                </div>
              )}
            </div>

            {/* Heartbeat volume controls */}
            <div style={{ borderTop: '1px solid #e2e8f0', marginTop: '12px', paddingTop: '12px', marginBottom: '16px' }}>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>Audio Synthesizer Controls</h4>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12px', color: '#475569', fontWeight: '600' }}>Heartbeat Vol ({Math.round(volume * 100)}%)</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={volume}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    setVolume(v);
                    setAudioVolume(v);
                  }}
                  style={{ width: '150px', height: '4px', accentColor: '#3b82f6', cursor: 'pointer' }}
                />
              </div>
            </div>



            {/* Educational Disclaimer & Data Attribution */}
            <div style={{ borderTop: '1px solid #e2e8f0', marginTop: '12px', paddingTop: '12px', marginBottom: '16px', fontSize: '11px', color: '#64748b', lineHeight: '1.45' }}>
              <p style={{ margin: '0 0 6px 0', color: '#475569' }}>
                <strong>Educational Use Only:</strong> SOMA is an educational anatomy tool, not a medical device or diagnostic service. AI responses may contain inaccuracies.
              </p>
              <p style={{ margin: 0 }}>
                <strong>3D Models &amp; Data Attribution:</strong> Derived from <a href="https://www.z-anatomy.com/" target="_blank" rel="noreferrer" style={{ color: '#2563eb' }}>Z-Anatomy</a> and <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html" target="_blank" rel="noreferrer" style={{ color: '#2563eb' }}>BodyParts3D</a> (© DBCLS, CC Attribution-Share Alike 2.1 Japan). API keys are stored only in your browser&apos;s localStorage.
              </p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '12px' }}>
              <button
                onClick={() => setShowSettings(false)}
                style={{ padding: '8px 14px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', borderRadius: '6px', fontSize: '13px', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  handleSaveApiKey(settingsKeyInput, settingsOpenaiKeyInput, settingsModelInput);
                }}
                style={{ padding: '8px 14px', border: 'none', background: '#3b82f6', color: '#ffffff', borderRadius: '6px', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}
              >
                Save Settings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Sidebar Toggle Button removed - Integrated into SOMA Left Header */}
    </div>
  );
}

export default App;
