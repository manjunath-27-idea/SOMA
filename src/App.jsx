import { useState, useEffect, useRef, useMemo } from 'react';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { OrbitControls, useProgress } from '@react-three/drei';
import { Model } from './Model';
import { CameraControls } from './CameraControls';
import { ErrorBoundary } from './ErrorBoundary';
import { anatomyData, systems } from './AnatomyData';
import { skeletonAnatomyData } from './SkeletonAnatomyData';
import { cardioAnatomyData } from './CardioAnatomyData';
import { heartAnatomyData } from './HeartAnatomyData';
import { nervousAnatomyData } from './NervousAnatomyData';
import { visceralAnatomyData } from './VisceralAnatomyData';

const allSystems = [...systems, "Cardiovascular", "Heart", "Nervous", "Visceral"];

// Dynamic directional light that follows the camera position to keep the focused side illuminated
function CameraLight() {
  const { camera } = useThree();
  const topLightRef = useRef();
  const midLightRef = useRef();
  const botLightRef = useRef();

  useFrame(() => {
    if (topLightRef.current && midLightRef.current && botLightRef.current) {
      const { x, y, z } = camera.position;
      // Top light: offset upwards
      topLightRef.current.position.set(x, y + 2.0, z);
      // Middle light: camera position
      midLightRef.current.position.set(x, y, z);
      // Bottom light: offset downwards
      botLightRef.current.position.set(x, y - 2.0, z);
    }
  });

  return (
    <>
      {/* Top light for head/neck/upper chest */}
      <directionalLight
        ref={topLightRef}
        intensity={0.8}
      />
      {/* Middle light for chest/heart/abdomen */}
      <directionalLight
        ref={midLightRef}
        intensity={1.0}
      />
      {/* Bottom light for limbs/legs */}
      <directionalLight
        ref={botLightRef}
        intensity={0.6}
      />
    </>
  );
}
import { askGeminiTutor } from './GeminiService';
import { Send, Settings, RefreshCw, Layers, MessageSquare, Info, AlertCircle, HelpCircle, PanelRight, PanelRightClose, PanelRightOpen, X, Play, Pause, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, User } from 'lucide-react';

function App() {
  const [input, setInput] = useState('');
  const regionNameToIdMap = useMemo(() => {
    const map = {};
    const blacklist = new Set(['left', 'right', 'head', 'arm', 'leg', 'back', 'neck', 'hand', 'foot', 'body', 'chest', 'skin', 'bone']);
    const processData = (dataObj) => {
      if (!dataObj) return;
      Object.entries(dataObj).forEach(([key, val]) => {
        if (!val || !val.name) return;
        const fullName = val.name.toLowerCase().trim();
        if (fullName && !blacklist.has(fullName)) {
          map[fullName] = key;
        }
        // Also map cleaned name without Left/Right/Central prefix
        const cleanName = val.name.replace(/(Left|Right|Central)\s*/i, '').toLowerCase().trim();
        if (cleanName && cleanName.length > 3 && !blacklist.has(cleanName)) {
          map[cleanName] = key;
        }
      });
    };
    processData(anatomyData);
    processData(skeletonAnatomyData);
    processData(cardioAnatomyData);
    processData(heartAnatomyData);
    processData(nervousAnatomyData);
    processData(visceralAnatomyData);
    return map;
  }, []);

  const regionNamesRegex = useMemo(() => {
    const names = Object.keys(regionNameToIdMap);
    if (names.length === 0) return null;
    // Sort by length descending to match longer multi-word names first
    names.sort((a, b) => b.length - a.length);
    // Escape regex characters
    const escaped = names.map(name => name.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&'));
    // Join with OR (|) and wrap in word boundaries \b
    return new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi');
  }, [regionNameToIdMap]);

  const [activeOrgan, setActiveOrgan] = useState(null);
  const [hoveredOrgan, setHoveredOrgan] = useState(null);
  const [highlightedOrgans, setHighlightedOrgans] = useState([]);
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('soma_gemini_api_key') || '');
  const [openaiApiKey, setOpenaiApiKey] = useState(() => localStorage.getItem('soma_openai_api_key') || '');
  const [showSettings, setShowSettings] = useState(false);
  const [settingsKeyInput, setSettingsKeyInput] = useState(() => localStorage.getItem('soma_gemini_api_key') || '');
  const [settingsOpenaiKeyInput, setSettingsOpenaiKeyInput] = useState(() => localStorage.getItem('soma_openai_api_key') || '');
  const [selectedModel, setSelectedModel] = useState(() => localStorage.getItem('soma_selected_model') || 'openai/gpt-4o-mini');
  const [chatSessions, setChatSessions] = useState(() => {
    const saved = localStorage.getItem('soma_chat_sessions');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map(s => ({
            ...s,
            messages: Array.isArray(s.messages) ? s.messages : []
          }));
        }
      } catch (err) {
        console.error("Failed to parse chat sessions:", err);
      }
    }
    return [
      {
        id: 'default',
        title: 'Welcome Session',
        timestamp: new Date().toLocaleDateString(),
        messages: [
          {
            role: 'ai',
            text: "### Welcome to SOMA\nI am your biological anatomy tutor. \n\n* **Select a region** directly on the 3D model in the center to examine it.\n* **Browse systems** using the explorer on the right (toggle with the sidebar arrow icon in the top header).\n* **Ask a question** about any anatomical area in the input below.\n\n*Note: To enable full conversational AI, click the gear icon in SOMA Explorer to set your Gemini API Key.*"
          }
        ]
      }
    ];
  });
  const [currentSessionId, setCurrentSessionId] = useState('default');
  
  const [chatFontSize, setChatFontSize] = useState(() => {
    const saved = localStorage.getItem('soma_chat_font_size');
    return saved ? parseInt(saved, 10) : 13; // Default is 13px (was 13px in styles)
  });

  useEffect(() => {
    localStorage.setItem('soma_chat_font_size', chatFontSize);
  }, [chatFontSize]);
  
  const currentSession = chatSessions.find(s => s.id === currentSessionId) || chatSessions[0];
  const messages = (currentSession && Array.isArray(currentSession.messages)) ? currentSession.messages : [];
  
  const updateMessages = (newMsgs) => {
    setChatSessions(prev => {
      let updated;
      if (currentSessionId === 'default' && newMsgs.length > 1) {
        const newId = Date.now().toString();
        setCurrentSessionId(newId);
        const firstUserMsg = newMsgs.find(m => m.role === 'user');
        const titleText = firstUserMsg ? (firstUserMsg.text.length > 25 ? firstUserMsg.text.slice(0, 25) + '...' : firstUserMsg.text) : 'Anatomy Discussion';
        
        const newSession = {
          id: newId,
          title: titleText,
          timestamp: new Date().toLocaleDateString(),
          messages: newMsgs
        };
        updated = [newSession, ...prev.filter(s => s.id !== 'default')];
      } else {
        updated = prev.map(s => {
          if (s.id === currentSessionId) {
            return { ...s, messages: newMsgs };
          }
          return s;
        });
      }
      localStorage.setItem('soma_chat_sessions', JSON.stringify(updated));
      return updated;
    });
  };

  const handleNewChat = () => {
    const hasDefault = chatSessions.some(s => s.id === 'default');
    if (!hasDefault) {
      const defaultSession = {
        id: 'default',
        title: 'Welcome Session',
        timestamp: new Date().toLocaleDateString(),
        messages: [
          {
            role: 'ai',
            text: "### Welcome to SOMA\nI am your biological anatomy tutor. \n\n* **Select a region** directly on the 3D model in the center to examine it.\n* **Browse systems** using the explorer on the right (toggle with the sidebar arrow icon in the top header).\n* **Ask a question** about any anatomical area in the input below.\n\n*Note: To enable full conversational AI, click the gear icon in SOMA Explorer to set your Gemini API Key.*"
          }
        ]
      };
      setChatSessions(prev => {
        const updated = [defaultSession, ...prev];
        localStorage.setItem('soma_chat_sessions', JSON.stringify(updated));
        return updated;
      });
    }
    setCurrentSessionId('default');
  };

  const handleDeleteSession = (sessionId, e) => {
    e.stopPropagation();
    setChatSessions(prev => {
      let updated = prev.filter(s => s.id !== sessionId);
      if (updated.length === 0) {
        const defaultSession = {
          id: 'default',
          title: 'Welcome Session',
          timestamp: new Date().toLocaleDateString(),
          messages: [
            {
              role: 'ai',
              text: "### Welcome to SOMA\nI am your biological anatomy tutor. \n\n* **Select a region** directly on the 3D model in the center to examine it.\n* **Browse systems** using the explorer on the right (toggle with the sidebar arrow icon in the top header).\n* **Ask a question** about any anatomical area in the input below.\n\n*Note: To enable full conversational AI, click the gear icon in SOMA Explorer to set your Gemini API Key.*"
            }
          ]
        };
        updated = [defaultSession];
        setCurrentSessionId('default');
      } else if (currentSessionId === sessionId) {
        setCurrentSessionId(updated[0].id);
      }
      localStorage.setItem('soma_chat_sessions', JSON.stringify(updated));
      return updated;
    });
  };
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
    if (showSettings) {
      checkPuterAuth();
    }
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
  const [selectedSystem, setSelectedSystem] = useState('Head'); // Default to Head
  const [isPending, setIsPending] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 768 : true);
  const [sidebarWidth, setSidebarWidth] = useState(280);
  const [isResizing, setIsResizing] = useState(false);
  const [animationsExpanded, setAnimationsExpanded] = useState(true);
  const MIN_WIDTH = 220;
  const MAX_WIDTH = 480;

  // Window size threshold observer (less than 75% of screen width)
  useEffect(() => {
    const handleResize = () => {
      const isSmallWindow = window.innerWidth < window.screen.width * 0.75;
      if (isSmallWindow && sidebarOpen) {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [sidebarOpen]);

  // Adjust sidebar width when opened
  useEffect(() => {
    if (sidebarOpen) {
      const isSmallWindow = window.innerWidth < window.screen.width * 0.75;
      if (isSmallWindow) {
        setSidebarWidth(MIN_WIDTH); // Only expands to min width!
      } else {
        setSidebarWidth(280);
      }
    }
  }, [sidebarOpen]);
  // Handle Explorer (Right Sidebar) drag resizing
  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e) => {
      const newWidth = window.innerWidth - e.clientX;
      if (newWidth >= MIN_WIDTH && newWidth <= MAX_WIDTH) {
        setSidebarWidth(newWidth);
      } else if (newWidth < MIN_WIDTH) {
        setSidebarWidth(MIN_WIDTH);
      } else if (newWidth > MAX_WIDTH) {
        setSidebarWidth(MAX_WIDTH);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  const [leftWidth, setLeftWidth] = useState(420);
  const [isResizingLeft, setIsResizingLeft] = useState(false);
  const MIN_LEFT_WIDTH = 320;
  const MAX_LEFT_WIDTH = 640;

  // Window size observer for Left Sidebar (less than 75% of screen width)
  useEffect(() => {
    const handleResize = () => {
      const isSmallWindow = window.innerWidth < window.screen.width * 0.75;
      if (isSmallWindow) {
        setLeftWidth(MIN_LEFT_WIDTH);
      } else {
        setLeftWidth(420);
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Handle Left Sidebar drag resizing
  useEffect(() => {
    if (!isResizingLeft) return;

    const handleMouseMove = (e) => {
      const newWidth = e.clientX;
      if (newWidth >= MIN_LEFT_WIDTH && newWidth <= MAX_LEFT_WIDTH) {
        setLeftWidth(newWidth);
      } else if (newWidth < MIN_LEFT_WIDTH) {
        setLeftWidth(MIN_LEFT_WIDTH);
      } else if (newWidth > MAX_LEFT_WIDTH) {
        setLeftWidth(MAX_LEFT_WIDTH);
      }
    };

    const handleMouseUp = () => {
      setIsResizingLeft(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizingLeft]);

  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const [isExploded, setIsExploded] = useState(false);

  const [settingsTab, setSettingsTab] = useState('general');
  const [autoCollapseSidebars, setAutoCollapseSidebars] = useState(true);
  const [activeExplodedLayerIndex, setActiveExplodedLayerIndex] = useState(0);
  const [enableFlowlines, setEnableFlowlines] = useState(true);

  const touchStartX = useRef(null);
  const touchStartY = useRef(null);

  const handleTouchStart = (e) => {
    if (!isMobile || !isExploded) return;
    const touch = e.touches[0];
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
  };

  const handleTouchEnd = (e) => {
    if (!isMobile || !isExploded || touchStartX.current === null || touchStartY.current === null) return;
    
    const touch = e.changedTouches[0];
    const diffX = touch.clientX - touchStartX.current;
    const diffY = touch.clientY - touchStartY.current;
    
    const threshold = 60;
    if (Math.abs(diffX) > Math.abs(diffY) * 1.5 && Math.abs(diffX) > threshold) {
      if (diffX > 0) {
        // Swipe Right -> Previous layer
        setActiveExplodedLayerIndex((prev) => 
          prev > 0 ? prev - 1 : activeExplodedLayers.length - 1
        );
      } else {
        // Swipe Left -> Next layer
        setActiveExplodedLayerIndex((prev) => 
          prev < activeExplodedLayers.length - 1 ? prev + 1 : 0
        );
      }
    }
    
    touchStartX.current = null;
    touchStartY.current = null;
  };

  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  const [chatExpanded, setChatExpanded] = useState(false);
  const [showBody, setShowBody] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [showCardio, setShowCardio] = useState(false);
  const [showHeart, setShowHeart] = useState(false);
  const [showNervous, setShowNervous] = useState(false);
  const [showVisceral, setShowVisceral] = useState(false);
  const [heartbeatActive, setHeartbeatActive] = useState(false);
  const [heartbeatBpm, setHeartbeatBpm] = useState(72);

  const activeExplodedLayers = [
    showBody && { id: 'body', name: 'Body Mesh' },
    showSkeleton && { id: 'skeleton', name: 'Skeleton' },
    showCardio && showHeart ? { id: 'cardio_heart', name: 'Cardiovascular System & Heart' } : null,
    showCardio && !showHeart ? { id: 'cardio', name: 'Cardiovascular System' } : null,
    !showCardio && showHeart ? { id: 'heart', name: 'Heart' } : null,
    showNervous && { id: 'nervous', name: 'Nervous System' },
    showVisceral && { id: 'visceral', name: 'Visceral System' }
  ].filter(Boolean);

  const activeLayersCount = activeExplodedLayers.length;
  const isMultipleModelsActive = activeLayersCount >= 2;

  // Collapse side menus automatically if 4 or more model layers are exploded
  useEffect(() => {
    if (isExploded && activeLayersCount >= 4 && autoCollapseSidebars) {
      setSidebarOpen(false);
      setLeftSidebarOpen(false);
    }
  }, [isExploded, activeLayersCount, autoCollapseSidebars]);

  // Turn off exploded view if active layers fall below 2
  useEffect(() => {
    if (isExploded && activeLayersCount < 2) {
      setIsExploded(false);
    }
  }, [isExploded, activeLayersCount]);

  // Clamp activeExplodedLayerIndex to be in-bounds if active layers change
  useEffect(() => {
    const N = activeExplodedLayers.length;
    if (activeExplodedLayerIndex >= N) {
      setActiveExplodedLayerIndex(Math.max(0, N - 1));
    }
  }, [showBody, showSkeleton, showCardio, showHeart, showNervous, showVisceral, activeExplodedLayerIndex]);

  const { active, progress } = useProgress();
  const [showLoader, setShowLoader] = useState(true);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    if (!active && progress === 100) {
      setFadeOut(true);
      const timer = setTimeout(() => {
        setShowLoader(false);
      }, 800);
      return () => clearTimeout(timer);
    } else {
      setShowLoader(true);
      setFadeOut(false);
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
      // Select the first mesh in this step to load descriptions/metadata
      setActiveOrgan(currentStep.keys[0]);
      // Highlight all matching keys in this step (e.g. left and right sides)
      setHighlightedOrgans(currentStep.keys);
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
      key => nervousAnatomyData && nervousAnatomyData[key].system.toLowerCase() === sys.toLowerCase()
    );
    const visceralOrganIds = Object.keys(visceralAnatomyData).filter(
      key => visceralAnatomyData && visceralAnatomyData[key].system.toLowerCase() === sys.toLowerCase()
    );
    const organIds = sys === "Cardiovascular" ? cardioOrganIds :
      (sys === "Heart" ? heartOrganIds :
        (sys === "Nervous" ? nervousOrganIds :
          (sys === "Visceral" ? visceralOrganIds : [...bodyOrganIds, ...skeletonOrganIds])));

    if (sys === "Cardiovascular") {
      setShowCardio(true);
      setShowHeart(true);
    } else if (sys === "Heart") {
      setShowHeart(true);
      setShowCardio(true);
      setShowBody(false);
      setShowSkeleton(false);
    } else if (sys === "Nervous") {
      setShowNervous(true);
      setShowHeart(false);
      setShowCardio(false);
      setShowBody(false);
      setShowSkeleton(false);
      setShowVisceral(false);
    } else if (sys === "Visceral") {
      setShowVisceral(true);
      setShowNervous(false);
      setShowHeart(false);
      setShowCardio(false);
      setShowBody(false);
      setShowSkeleton(false);
    }

    setActiveOrgan(null);
    setHighlightedOrgans(organIds);
    setInput(`/${sys}`);
  };

  useEffect(() => {
    if (showSettings) {
      setSettingsKeyInput(apiKey);
      setSettingsOpenaiKeyInput(openaiApiKey);
    }
  }, [showSettings, apiKey, openaiApiKey]);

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

  const setMessages = updateMessages;

  const messagesEndRef = useRef(null);

  // Scroll chat to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isPending]);

  // Save API Keys to localStorage
  const handleSaveApiKeys = (geminiKey, openaiKey) => {
    setApiKey(geminiKey);
    localStorage.setItem('soma_gemini_api_key', geminiKey);
    setOpenaiApiKey(openaiKey);
    localStorage.setItem('soma_openai_api_key', openaiKey);
    setShowSettings(false);
  };

  // Helper to normalize organ IDs by stripping glTF/Blender technical suffixes
  const getDatabaseKey = (name) => {
    if (!name) return '';
    return name.replace(/\.\d+$/, '').replace(/[\._][gjt](\b|[\._]|$)/i, '').trim();
  };

  // Selects an organ and updates active states
  const handleSelectOrgan = (organId) => {
    const cleanId = getDatabaseKey(organId);
    setActiveOrgan(cleanId);
    setHighlightedOrgans([]); // Clear any bulk highlights when focusing a single organ
    if (tourActive) {
      setTourPlaying(false);
      setManualFocus(true);
    }

    // Enable corresponding system layer visibility layers automatically if inactive
    if (skeletonAnatomyData[cleanId]) {
      setShowSkeleton(true);
      const system = skeletonAnatomyData[cleanId].system;
      if (system) setSelectedSystem(system);
    } else if (cardioAnatomyData[cleanId]) {
      setShowCardio(true);
      setSelectedSystem("Cardiovascular");
    } else if (heartAnatomyData[cleanId]) {
      setShowHeart(true);
      setSelectedSystem("Heart");
    } else if (nervousAnatomyData && nervousAnatomyData[cleanId]) {
      setShowNervous(true);
      setSelectedSystem("Nervous");
    } else if (visceralAnatomyData && visceralAnatomyData[cleanId]) {
      setShowVisceral(true);
      setSelectedSystem("Visceral");
    } else if (anatomyData[cleanId]) {
      setShowBody(true);
      const system = anatomyData[cleanId].system;
      if (system) setSelectedSystem(system);
    }

    // If the organ exists in our database, add a clean informational note in the chat
    const data = anatomyData[cleanId] || skeletonAnatomyData[cleanId] || cardioAnatomyData[cleanId] || heartAnatomyData[cleanId] || nervousAnatomyData[cleanId] || visceralAnatomyData[cleanId];
    if (data) {
      setInput(`/${data.name}`);
      setMessages([
        ...messages,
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

    if (apiKey || openaiApiKey || (typeof window !== 'undefined' && window.puter)) {
      // ONLINE MODE: Call Gemini or OpenAI
      try {
        const response = await askGeminiTutor(newMessages, apiKey, openaiApiKey, selectedModel, activeOrgan);

        setMessages([
          ...newMessages,
          { role: 'ai', text: response.text }
        ]);

        if (response.highlight) {
          // Verify it's a valid node name (body, skeleton, or cardio)
          const matchedNode = Object.keys(anatomyData).find(
            key => key.toLowerCase() === response.highlight.toLowerCase() ||
              key.toLowerCase().includes(response.highlight.toLowerCase())
          ) || Object.keys(skeletonAnatomyData).find(
            key => key.toLowerCase() === response.highlight.toLowerCase() ||
              key.toLowerCase().includes(response.highlight.toLowerCase())
          ) || Object.keys(cardioAnatomyData).find(
            key => key.toLowerCase() === response.highlight.toLowerCase() ||
              key.toLowerCase().includes(response.highlight.toLowerCase())
          ) || Object.keys(heartAnatomyData).find(
            key => key.toLowerCase() === response.highlight.toLowerCase() ||
              key.toLowerCase().includes(response.highlight.toLowerCase())
          ) || Object.keys(nervousAnatomyData).find(
            key => key.toLowerCase() === response.highlight.toLowerCase() ||
              key.toLowerCase().includes(response.highlight.toLowerCase())
          ) || Object.keys(visceralAnatomyData).find(
            key => key.toLowerCase() === response.highlight.toLowerCase() ||
              key.toLowerCase().includes(response.highlight.toLowerCase())
          );
          if (matchedNode) {
            handleSelectOrgan(matchedNode);
          }
        }
      } catch (error) {
        setMessages([
          ...newMessages,
          { role: 'ai', text: `**Error calling Gemini API:** ${error.message}\n\n*Falling back to offline dictionary search.*` }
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
    let matchScore = 0;
    let matchType = 'body'; // 'body', 'skeleton', or 'cardio'

    // Look for exact/partial name matches in our body keys
    Object.keys(anatomyData).forEach(key => {
      const data = anatomyData[key];
      const name = data.name.toLowerCase();

      let score = 0;
      if (lowerQuery.includes(name)) score += 10;
      if (lowerQuery.includes(data.id.toLowerCase())) score += 8;

      const cleanRegionName = data.name.replace(/(Left|Right|Central)/, '').trim().toLowerCase();
      if (lowerQuery.includes(cleanRegionName)) score += 5;

      if (score > matchScore) {
        matchScore = score;
        bestMatchKey = key;
        matchType = 'body';
      }
    });

    // Look for exact/partial name matches in our skeleton keys
    Object.keys(skeletonAnatomyData).forEach(key => {
      const data = skeletonAnatomyData[key];
      const name = data.name.toLowerCase();

      let score = 0;
      if (lowerQuery.includes(name)) score += 10;
      if (lowerQuery.includes(data.id.toLowerCase())) score += 8;

      const cleanRegionName = data.name.replace(/(Left|Right|Central)/, '').trim().toLowerCase();
      if (lowerQuery.includes(cleanRegionName)) score += 5;

      if (score > matchScore) {
        matchScore = score;
        bestMatchKey = key;
        matchType = 'skeleton';
      }
    });

    // Look for exact/partial name matches in our cardio keys
    Object.keys(cardioAnatomyData).forEach(key => {
      const data = cardioAnatomyData[key];
      const name = data.name.toLowerCase();

      let score = 0;
      if (lowerQuery.includes(name)) score += 10;
      if (lowerQuery.includes(data.id.toLowerCase())) score += 8;

      const cleanRegionName = data.name.replace(/(Left|Right|Central)/, '').trim().toLowerCase();
      if (lowerQuery.includes(cleanRegionName)) score += 5;

      if (score > matchScore) {
        matchScore = score;
        bestMatchKey = key;
        matchType = 'cardio';
      }
    });

    // Look for exact/partial name matches in our heart keys
    Object.keys(heartAnatomyData).forEach(key => {
      const data = heartAnatomyData[key];
      const name = data.name.toLowerCase();

      let score = 0;
      if (lowerQuery.includes(name)) score += 10;
      if (lowerQuery.includes(data.id.toLowerCase())) score += 8;

      const cleanRegionName = data.name.replace(/(Left|Right|Central)/, '').trim().toLowerCase();
      if (lowerQuery.includes(cleanRegionName)) score += 5;

      if (score > matchScore) {
        matchScore = score;
        bestMatchKey = key;
        matchType = 'heart';
      }
    });

    // Look for exact/partial name matches in our nervous keys
    Object.keys(nervousAnatomyData).forEach(key => {
      const data = nervousAnatomyData[key];
      const name = data.name.toLowerCase();

      let score = 0;
      if (lowerQuery.includes(name)) score += 10;
      if (lowerQuery.includes(data.id.toLowerCase())) score += 8;

      const cleanRegionName = data.name.replace(/(Left|Right|Central)/, '').trim().toLowerCase();
      if (lowerQuery.includes(cleanRegionName)) score += 5;

      if (score > matchScore) {
        matchScore = score;
        bestMatchKey = key;
        matchType = 'nervous';
      }
    });

    // Look for exact/partial name matches in our visceral keys
    Object.keys(visceralAnatomyData).forEach(key => {
      const data = visceralAnatomyData[key];
      const name = data.name.toLowerCase();

      let score = 0;
      if (lowerQuery.includes(name)) score += 10;
      if (lowerQuery.includes(data.id.toLowerCase())) score += 8;

      const cleanRegionName = data.name.replace(/(Left|Right|Central)/, '').trim().toLowerCase();
      if (lowerQuery.includes(cleanRegionName)) score += 5;

      if (score > matchScore) {
        matchScore = score;
        bestMatchKey = key;
        matchType = 'visceral';
      }
    });

    if (bestMatchKey && matchScore > 0) {
      const data = matchType === 'skeleton' ? skeletonAnatomyData[bestMatchKey] :
        (matchType === 'cardio' ? cardioAnatomyData[bestMatchKey] :
          (matchType === 'heart' ? heartAnatomyData[bestMatchKey] :
            (matchType === 'nervous' ? nervousAnatomyData[bestMatchKey] :
              (matchType === 'visceral' ? visceralAnatomyData[bestMatchKey] : anatomyData[bestMatchKey]))));
      setActiveOrgan(bestMatchKey);
      setHighlightedOrgans([bestMatchKey]); // Highlight the organ



      let responseText = '';
      if (isClinical) {
        responseText = `### 🏥 Clinical Notes: ${data.name}
**Primary Clinical Significance:**
> ${data.clinical}

---
**Overview:**
${data.description}

**Functional Role:**
${data.function}
`;
      } else if (isFunction) {
        responseText = `### ⚙️ Functional Role: ${data.name}
**Primary Function:**
> ${data.function}

---
**Overview:**
${data.description}

**Clinical Significance:**
${data.clinical}
`;
      } else {
        responseText = `### 📘 ${data.name} (${data.system} System)
**Description:**
${data.description}

**Function:**
${data.function}

**Clinical Significance:**
${data.clinical}
`;
      }



      responseText += `\n\n*Note: Running in offline lookup mode. Configure a Gemini API key in settings for interactive tutoring.*`;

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

        Object.keys(anatomyData).forEach(key => checkSuggest(key, anatomyData[key]));
        Object.keys(skeletonAnatomyData).forEach(key => checkSuggest(key, skeletonAnatomyData[key]));
        Object.keys(cardioAnatomyData).forEach(key => checkSuggest(key, cardioAnatomyData[key]));
        Object.keys(heartAnatomyData).forEach(key => checkSuggest(key, heartAnatomyData[key]));
        Object.keys(nervousAnatomyData).forEach(key => checkSuggest(key, nervousAnatomyData[key]));
        Object.keys(visceralAnatomyData).forEach(key => checkSuggest(key, visceralAnatomyData[key]));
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

  // Helper to get meshes belonging to the selected system from active layers
  const bodyMeshes = showBody ? Object.values(anatomyData).filter(
    item => item.system === selectedSystem
  ) : [];

  const skeletonMeshes = showSkeleton ? Object.values(skeletonAnatomyData).filter(
    item => item.system === selectedSystem
  ) : [];

  const cardioMeshes = showCardio ? Object.values(cardioAnatomyData).filter(
    item => item.system === selectedSystem
  ) : [];

  const heartMeshes = showHeart ? Object.values(heartAnatomyData).filter(
    item => item.system === selectedSystem
  ) : [];

  const nervousMeshes = showNervous ? Object.values(nervousAnatomyData).filter(
    item => item.system === selectedSystem
  ) : [];

  const visceralMeshes = showVisceral ? Object.values(visceralAnatomyData).filter(
    item => item.system === selectedSystem
  ) : [];

  const systemMeshes =
    selectedSystem === "Cardiovascular" ? cardioMeshes :
      (selectedSystem === "Heart" ? heartMeshes :
        (selectedSystem === "Nervous" ? nervousMeshes :
          (selectedSystem === "Visceral" ? visceralMeshes : [...bodyMeshes, ...skeletonMeshes])));

  // Reset anatomical model camera focus
  const handleResetCamera = () => {
    setActiveOrgan(null);
    setHighlightedOrgans([]); // Clear bulk highlights on reset
  };

  const cleanDisplayName = (name) => {
    if (!name) return '';
    let clean = name;
    
    // Strip trailing .g, .j, .t helper suffixes
    clean = clean.replace(/[._][gjt](?=\b|[._]|$)/i, '');
    
    // 1. Strip system prefix at the start (e.g. "Head.Temporal bone" -> "Temporal bone", "headtemporal bone" -> "temporal bone")
    clean = clean.replace(/^(head|arm|leg|neck|back|chest|abdomen|pelvis|cardio|nervous|visceral|skeleton|heart)[._\s]?/i, '');
    
    // 2. Strip side suffixes like l/r separated by dot, space, underscore, or attached directly to common anatomical terms
    clean = clean.replace(/[._\s][lr](?=\b|[._\s]|$)/i, '');
    clean = clean.replace(/\b(bone|region|muscle|joint|ligament|vessel|artery|vein|nerve|cartilage|disc|atrium|ventricle|arch|sinus|tract|lobe|organ|tissue|tendon)[lr]$/i, '$1');
    
    // 3. Strip trailing numerical suffixes like .001, _2, 001_2, .001_2
    clean = clean.replace(/[._\s]?\d+[._\s\d]*$/, '');
    clean = clean.replace(/(\D)\d+$/, '$1');

    const parts = clean.split('.');
    if (parts.length >= 2) {
      let regionName = parts[1];
      // Replace underscores with spaces and trim
      regionName = regionName.replace(/_/g, ' ').trim();
      if (regionName) {
        regionName = regionName.charAt(0).toUpperCase() + regionName.slice(1);
      }
      return regionName;
    }

    clean = clean.replace(/_/g, ' ').trim();
    if (clean) {
      clean = clean.charAt(0).toUpperCase() + clean.slice(1);
    }
    return clean;
  };

  const activeOrganData = activeOrgan ? (
    anatomyData[activeOrgan] ||
    skeletonAnatomyData[activeOrgan] ||
    cardioAnatomyData[activeOrgan] ||
    heartAnatomyData[activeOrgan] ||
    nervousAnatomyData[activeOrgan] ||
    visceralAnatomyData[activeOrgan] ||
    {
      id: activeOrgan,
      name: cleanDisplayName(activeOrgan),
      system: showHeart ? "Heart" : (showNervous ? "Nervous" : (showVisceral ? "Visceral" : "Cardiovascular")),
      description: `Part of the ${showHeart ? "heart" : (showNervous ? "nervous" : (showVisceral ? "visceral" : "cardiovascular"))} system.`,
      function: "Supports anatomical structure and physiological function.",
      clinical: "Evaluated for physical health, trauma, or clinical deficits."
    }
  ) : null;



  const renderLineWithClickableSlashCommands = (line, idx, isListItem = false) => {
    const regex = /(\/[a-zA-Z0-9.()_-]+(?:\s[a-zA-Z0-9.()_-]+)*|\[HighlightNode:[a-zA-Z0-9.\s()_-]+\])/g;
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
              fontSize: `${Math.max(10, chatFontSize - 2)}px`,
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
      } else if (part.startsWith('[HighlightNode:') && part.endsWith(']')) {
        const organId = part.substring(15, part.length - 1);
        const displayName = cleanDisplayName(organId);
        return (
          <span
            key={pIdx}
            onClick={() => handleSelectOrgan(organId)}
            style={{
              fontWeight: '700',
              fontStyle: 'italic',
              color: '#000000',
              cursor: 'pointer',
              textDecoration: 'underline',
              margin: '0 2px',
              display: 'inline-block',
              transition: 'opacity 0.2s'
            }}
            onMouseOver={(e) => e.currentTarget.style.opacity = '0.7'}
            onMouseOut={(e) => e.currentTarget.style.opacity = '1'}
          >
            {displayName}
          </span>
        );
      }

      // Automatically match and hyperlink anatomical region names in raw text
      if (regionNamesRegex && part.trim()) {
        const textParts = part.split(regionNamesRegex);
        return (
          <span key={pIdx}>
            {textParts.map((tPart, tIdx) => {
              const lower = tPart.toLowerCase().trim();
              const matchedId = regionNameToIdMap[lower];
              if (matchedId) {
                return (
                  <span
                    key={`${pIdx}-${tIdx}`}
                    onClick={() => handleSelectOrgan(matchedId)}
                    style={{
                      fontWeight: '700',
                      fontStyle: 'italic',
                      color: '#000000',
                      cursor: 'pointer',
                      textDecoration: 'underline',
                      margin: '0 2px',
                      display: 'inline-block',
                      transition: 'opacity 0.2s'
                    }}
                    onMouseOver={(e) => e.currentTarget.style.opacity = '0.7'}
                    onMouseOut={(e) => e.currentTarget.style.opacity = '1'}
                  >
                    {tPart}
                  </span>
                );
              }
              return tPart;
            })}
          </span>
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
            width: `${leftWidth}px`,
            minWidth: `${leftWidth}px`,
            transition: isResizingLeft ? 'none' : 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
            boxSizing: 'border-box',
            height: '100%',
            paddingBottom: '8px',
            overflow: 'hidden',
            position: 'relative',
            gap: '12px'
          }}>
            {/* Resize Handle - right edge of Top Navigation logo wrapper */}
            {!isMobile && leftSidebarOpen && (
              <div
                onMouseDown={(e) => {
                  e.preventDefault();
                  setIsResizingLeft(true);
                }}
                style={{
                  position: 'absolute',
                  top: 0,
                  right: 0,
                  width: '6px',
                  height: '100%',
                  cursor: 'ew-resize',
                  zIndex: 1001,
                  background: isResizingLeft ? 'rgba(59, 130, 246, 0.5)' : 'transparent',
                  transition: 'background 0.2s'
                }}
                onMouseOver={(e) => {
                  if (!isResizingLeft) e.currentTarget.style.background = 'rgba(59, 130, 246, 0.2)';
                }}
                onMouseOut={(e) => {
                  if (!isResizingLeft) e.currentTarget.style.background = 'transparent';
                }}
              />
            )}
            <h2 style={{ margin: 0, fontSize: '38px', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.03em', lineHeight: '1', whiteSpace: 'nowrap' }}>SOMA</h2>
            
            {/* Toggle Button next to logo */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <button
                onClick={() => setLeftSidebarOpen(!leftSidebarOpen)}
                title={leftSidebarOpen ? "Collapse Chat" : "Expand Chat"}
                style={{
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  padding: '4px',
                  borderRadius: '6px',
                  color: leftSidebarOpen ? '#3b82f6' : '#64748b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.2s',
                  marginBottom: '2px',
                  height: '24px',
                  width: '24px'
                }}
                onMouseOver={(e) => e.currentTarget.style.background = '#f1f5f9'}
                onMouseOut={(e) => e.currentTarget.style.background = 'none'}
              >
                <MessageSquare size={16} />
              </button>
              
              <button
                onClick={handleNewChat}
                title="Start New Chat Session"
                style={{
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  padding: '4px',
                  borderRadius: '6px',
                  color: '#64748b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.2s',
                  marginBottom: '2px',
                  height: '24px',
                  width: '24px'
                }}
                onMouseOver={(e) => e.currentTarget.style.background = '#f1f5f9'}
                onMouseOut={(e) => e.currentTarget.style.background = 'none'}
              >
                <span style={{ fontSize: '18px', fontWeight: 'bold', lineHeight: 1 }}>＋</span>
              </button>
            </div>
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
                  (anatomyData[hoveredOrgan]?.name || skeletonAnatomyData[hoveredOrgan]?.name || cardioAnatomyData[hoveredOrgan]?.name || heartAnatomyData[hoveredOrgan]?.name || nervousAnatomyData[hoveredOrgan]?.name || cleanDisplayName(hoveredOrgan)) : 
                  (activeOrgan ? (anatomyData[activeOrgan]?.name || skeletonAnatomyData[activeOrgan]?.name || cardioAnatomyData[activeOrgan]?.name || heartAnatomyData[activeOrgan]?.name || nervousAnatomyData[activeOrgan]?.name || cleanDisplayName(activeOrgan)) : '')}
              </span>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', height: '100%', paddingRight: '12px' }}>

            {/* Layers Exploded View Button */}
            <button
              onClick={() => setIsExploded(!isExploded)}
              disabled={!isMultipleModelsActive}
              title={isMultipleModelsActive ? "Explode Layers" : "Activate 2+ layers to explode"}
              style={{
                border: 'none',
                background: isExploded ? '#3b82f6' : 'none',
                cursor: isMultipleModelsActive ? 'pointer' : 'not-allowed',
                padding: '6px',
                borderRadius: '6px',
                color: isExploded ? '#ffffff' : (isMultipleModelsActive ? '#475569' : '#cbd5e1'),
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.2s',
                height: '32px',
                width: '32px',
                opacity: isMultipleModelsActive ? 1.0 : 0.5
              }}
              onMouseOver={(e) => {
                if (isMultipleModelsActive && !isExploded) e.currentTarget.style.background = '#f1f5f9';
              }}
              onMouseOut={(e) => {
                if (isMultipleModelsActive && !isExploded) e.currentTarget.style.background = 'none';
              }}
            >
              <Layers size={18} />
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
                whiteSpace: 'nowrap',
                height: '32px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
              onMouseOver={(e) => e.currentTarget.style.background = '#e2e8f0'}
              onMouseOut={(e) => e.currentTarget.style.background = '#f1f5f9'}
            >
              Reset View
            </button>
          </div>

          {/* SOMA Explorer Title & Settings Gear section - width matches SOMA Explorer width exactly! */}
          <div style={{
              width: sidebarOpen ? `${sidebarWidth}px` : '57px',
              minWidth: sidebarOpen ? `${sidebarWidth}px` : '57px',
              transition: isResizing ? 'none' : 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1), background 0.25s cubic-bezier(0.4, 0, 0.2, 1), border-left 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: sidebarOpen ? 'space-between' : 'center',
              borderLeft: sidebarOpen ? '1px solid #e2e8f0' : 'none',
              paddingLeft: sidebarOpen ? '20px' : '0px',
              paddingRight: sidebarOpen ? '20px' : '0px',
              height: '100%',
              boxSizing: 'border-box',
              overflow: 'hidden',
              background: sidebarOpen ? '#f1f5f9' : 'transparent',
              position: 'relative'
            }}>
              {/* Resize Handle - left edge of Top Navigation sub-container */}
              {!isMobile && sidebarOpen && (
                <div
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setIsResizing(true);
                  }}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '6px',
                    height: '100%',
                    cursor: 'ew-resize',
                    zIndex: 1001,
                    background: isResizing ? '#93c5fd' : 'transparent',
                    transition: 'background 0.2s'
                  }}
                  onMouseOver={(e) => {
                    if (!isResizing) e.currentTarget.style.background = '#bfdbfe';
                  }}
                  onMouseOut={(e) => {
                    if (!isResizing) e.currentTarget.style.background = 'transparent';
                  }}
                />
              )}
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
          <div style={{ 
            position: 'absolute', 
            top: '16px', 
            left: '16px', 
            zIndex: 10, 
            background: 'rgba(255, 255, 255, 0.95)', 
            border: '1px solid #e2e8f0', 
            padding: '8px 14px', 
            borderRadius: '8px', 
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)', 
            display: 'flex', 
            flexDirection: 'column', 
            gap: '2px', 
            pointerEvents: 'none',
            maxWidth: '180px'
          }}>
            <span style={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: '700', color: '#94a3b8' }}>
              {isExploded ? `Layer ${activeExplodedLayerIndex + 1} of ${activeExplodedLayers.length}` : (hoveredOrgan ? 'Hovered Region' : (activeOrgan ? 'Selected Region' : 'Region Info'))}
            </span>
            <span style={{ fontSize: '14px', fontWeight: '700', color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {isExploded ? 
                (activeExplodedLayers[activeExplodedLayerIndex]?.name || '') :
                (hoveredOrgan ? 
                  (anatomyData[hoveredOrgan]?.name || skeletonAnatomyData[hoveredOrgan]?.name || cardioAnatomyData[hoveredOrgan]?.name || heartAnatomyData[hoveredOrgan]?.name || nervousAnatomyData[hoveredOrgan]?.name || cleanDisplayName(hoveredOrgan)) : 
                  (activeOrgan ? (anatomyData[activeOrgan]?.name || skeletonAnatomyData[activeOrgan]?.name || cardioAnatomyData[activeOrgan]?.name || heartAnatomyData[activeOrgan]?.name || nervousAnatomyData[activeOrgan]?.name || cleanDisplayName(activeOrgan)) : 'None'))}
            </span>
          </div>
        )}

        {/* Reset & Layers Buttons - Only on Mobile view */}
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
            {isMultipleModelsActive && (
              <button
                onClick={() => setIsExploded(!isExploded)}
                style={{
                  padding: '8px',
                  background: isExploded ? '#3b82f6' : '#ffffff',
                  border: '1px solid #cbd5e1',
                  color: isExploded ? '#ffffff' : '#475569',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '32px',
                  width: '32px'
                }}
              >
                <Layers size={16} />
              </button>
            )}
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
                whiteSpace: 'nowrap',
                height: '32px'
              }}
            >
              Reset View
            </button>
          </div>
        )}

        {/* 3D Canvas */}
        <div 
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          style={{ flex: 1, width: '100%', height: '100%', position: 'relative', overflow: 'hidden' }}
        >
          {/* Mobile Exploded View Layer Carousel Navigation Buttons */}
          {isMobile && isExploded && activeExplodedLayers.length > 0 && (
            <>
              {/* Left Button */}
              <button
                onClick={() => {
                  setActiveExplodedLayerIndex((prev) => 
                    prev > 0 ? prev - 1 : activeExplodedLayers.length - 1
                  );
                }}
                style={{
                  position: 'absolute',
                  left: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  zIndex: 120,
                  width: '44px',
                  height: '44px',
                  background: 'none',
                  border: 'none',
                  color: '#0f172a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  outline: 'none',
                  WebkitTapHighlightColor: 'transparent'
                }}
              >
                <ChevronLeft size={36} style={{ opacity: 0.8 }} />
              </button>

              {/* Right Button */}
              <button
                onClick={() => {
                  setActiveExplodedLayerIndex((prev) => 
                    prev < activeExplodedLayers.length - 1 ? prev + 1 : 0
                  );
                }}
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  zIndex: 120,
                  width: '44px',
                  height: '44px',
                  background: 'none',
                  border: 'none',
                  color: '#0f172a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  outline: 'none',
                  WebkitTapHighlightColor: 'transparent'
                }}
              >
                <ChevronRight size={36} style={{ opacity: 0.8 }} />
              </button>
            </>
          )}

          <ErrorBoundary>
            <Canvas
              camera={{ position: [0, 0, isMobile ? 5.5 : 4.5], fov: 45, near: 0.1, far: 20 }}
              style={{ background: '#ffffff' }}
            >
              <color attach="background" args={['#ffffff']} />

              {/* Elegant Studio Lighting */}
              <ambientLight intensity={1.2} color="#ffffff" />
              <CameraLight />
              <directionalLight position={[-5, 5, -5]} intensity={0.4} color="#e2e8f0" />
              <pointLight position={[0, -3, 2]} intensity={0.6} color="#ffffff" />

              <Model
                activeOrgan={activeOrgan}
                hoveredOrgan={hoveredOrgan}
                onSelectOrgan={handleSelectOrgan}
                onHoverOrgan={setHoveredOrgan}
                highlightedOrgans={highlightedOrgans}
                showBody={showBody}
                showSkeleton={showSkeleton}
                showCardio={showCardio}
                showHeart={showHeart}
                showNervous={showNervous}
                showVisceral={showVisceral}
                heartbeatActive={heartbeatActive}
                heartbeatBpm={heartbeatBpm}
                isExploded={isExploded}
                isMobile={isMobile}
                activeExplodedLayerIndex={activeExplodedLayerIndex}
                isAppLoaded={!showLoader}
                enableFlowlines={enableFlowlines}
              />

              <CameraControls
                activeOrgan={activeOrgan}
                highlightedOrgans={highlightedOrgans}
                zoomToWholeTour={tourActive && !manualFocus}
                tourRegions={tourRegions}
                showHeart={showHeart}
                showCardio={showCardio}
                showNervous={showNervous}
                showSkeleton={showSkeleton}
                showVisceral={showVisceral}
                showBody={showBody}
                isExploded={isExploded}
              />
              <OrbitControls makeDefault enableDamping dampingFactor={0.05} />
            </Canvas>
          </ErrorBoundary>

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
                  {isMobile ? `${tourIndex + 1}/${tourRegions.length}` : `Step ${tourIndex + 1} of ${tourRegions.length}`}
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
        width: leftSidebarOpen ? `${leftWidth}px` : '0px',
        minWidth: '0px',
        maxWidth: leftSidebarOpen ? `${leftWidth}px` : '0px',
        flexShrink: 0,
        flexGrow: 0,
        borderRight: leftSidebarOpen ? '1px solid #e2e8f0' : 'none',
        display: 'flex',
        flexDirection: 'column',
        background: '#ffffff',
        order: 1,
        paddingTop: '57px',
        boxSizing: 'border-box',
        position: 'relative',
        transition: isResizingLeft ? 'none' : 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1), border-right 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        overflow: 'hidden'
      }}>
        {/* Resize Handle - right edge of Left Sidebar */}
        {!isMobile && leftSidebarOpen && (
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              setIsResizingLeft(true);
            }}
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              width: '6px',
              height: '100%',
              cursor: 'ew-resize',
              zIndex: 100,
              background: isResizingLeft ? 'rgba(59, 130, 246, 0.5)' : 'transparent',
              transition: 'background 0.2s'
            }}
            onMouseOver={(e) => {
              if (!isResizingLeft) e.currentTarget.style.background = 'rgba(59, 130, 246, 0.2)';
            }}
            onMouseOut={(e) => {
              if (!isResizingLeft) e.currentTarget.style.background = 'transparent';
            }}
          />
        )}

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
                  handleNewChat();
                }}
                title="Start New Chat Session"
                style={{ border: 'none', background: '#f1f5f9', cursor: 'pointer', padding: '6px 10px', borderRadius: '6px', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: '700', gap: '4px' }}
              >
                <span>＋</span> New Chat
              </button>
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
                  fontSize: `${chatFontSize}px`,
                  lineHeight: '1.5'
                }}
              >
                {!isAi && (
                  <div style={{ fontSize: `${Math.max(9, chatFontSize - 3)}px`, fontWeight: '700', textTransform: 'uppercase', marginBottom: '4px', opacity: 0.7, color: '#dbeafe' }}>
                    You
                  </div>
                )}
                {/* Basic rendering of simple markdown bullets and headers */}
                <div style={{ whiteSpace: 'pre-line' }}>
                  {m.text.split('\n').map((line, idx) => {
                    if (line.startsWith('### ')) {
                      return <h4 key={idx} style={{ margin: '8px 0 4px 0', fontSize: `${chatFontSize + 1}px`, fontWeight: '700' }}>{line.replace('### ', '')}</h4>;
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
              <span>SOMA is thinking...</span>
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
        width: sidebarOpen ? `${sidebarWidth}px` : '0px',
        minWidth: '0px',
        flexShrink: 0,
        flexGrow: 0,
        pointerEvents: sidebarOpen ? 'auto' : 'none',
        borderLeft: sidebarOpen ? '1px solid #e2e8f0' : 'none',
        display: 'flex',
        flexDirection: 'column',
        background: '#f1f5f9',
        transition: isResizing ? 'none' : 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1), border-left 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        overflow: 'hidden',
        position: 'relative',
        order: 3,
        paddingTop: '57px',
        boxSizing: 'border-box'
      }}>
        {/* Resize Handle - left edge of sidebar */}
        {!isMobile && sidebarOpen && (
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              setIsResizing(true);
            }}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '6px',
              height: '100%',
              cursor: 'ew-resize',
              zIndex: 100,
              background: isResizing ? 'rgba(59, 130, 246, 0.5)' : 'transparent',
              transition: 'background 0.2s'
            }}
            onMouseOver={(e) => {
              if (!isResizing) e.currentTarget.style.background = 'rgba(59, 130, 246, 0.2)';
            }}
            onMouseOut={(e) => {
              if (!isResizing) e.currentTarget.style.background = 'transparent';
            }}
          />
        )}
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

        {/* Layer Visibility Controls */}
        <div style={{ padding: '12px 20px', borderBottom: isMobile ? '1px solid rgba(226, 232, 240, 0.3)' : '1px solid #e2e8f0', background: isMobile ? 'transparent' : '#f1f5f9', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', color: '#94a3b8', letterSpacing: '0.05em' }}>
            Model Layers
          </div>
          <div style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', color: '#475569', cursor: 'pointer', userSelect: 'none' }}>
              <input
                type="checkbox"
                checked={showBody}
                onChange={(e) => setShowBody(e.target.checked)}
                style={{ width: '15px', height: '15px', accentColor: '#3b82f6', cursor: 'pointer' }}
              />
              <span>Body Mesh</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', color: '#475569', cursor: 'pointer', userSelect: 'none' }}>
              <input
                type="checkbox"
                checked={showSkeleton}
                onChange={(e) => setShowSkeleton(e.target.checked)}
                style={{ width: '15px', height: '15px', accentColor: '#3b82f6', cursor: 'pointer' }}
              />
              <span>Skeleton</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', color: '#475569', cursor: 'pointer', userSelect: 'none' }}>
              <input
                type="checkbox"
                checked={showCardio}
                onChange={(e) => {
                  setShowCardio(e.target.checked);
                  if (e.target.checked) {
                    setShowHeart(true);
                  }
                }}
                style={{ width: '15px', height: '15px', accentColor: '#3b82f6', cursor: 'pointer' }}
              />
              <span>Cardiovascular</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', color: '#475569', cursor: 'pointer', userSelect: 'none', marginLeft: '20px' }}>
              <input
                type="checkbox"
                checked={showHeart}
                onChange={(e) => setShowHeart(e.target.checked)}
                style={{ width: '15px', height: '15px', accentColor: '#3b82f6', cursor: 'pointer' }}
              />
              <span>Heart</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', color: '#475569', cursor: 'pointer', userSelect: 'none' }}>
              <input
                type="checkbox"
                checked={showNervous}
                onChange={(e) => setShowNervous(e.target.checked)}
                style={{ width: '15px', height: '15px', accentColor: '#3b82f6', cursor: 'pointer' }}
              />
              <span>Nervous System</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', color: '#475569', cursor: 'pointer', userSelect: 'none' }}>
              <input
                type="checkbox"
                checked={showVisceral}
                onChange={(e) => setShowVisceral(e.target.checked)}
                style={{ width: '15px', height: '15px', accentColor: '#3b82f6', cursor: 'pointer' }}
              />
              <span>Visceral System</span>
            </label>
          </div>
        </div>

        {/* Top Half: Systems and Regions Explorer */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', borderBottom: '1px solid #e2e8f0' }}>
          {/* System Category Tabs */}
          <div style={{ padding: '10px 14px', borderBottom: isMobile ? '1px solid rgba(226, 232, 240, 0.3)' : '1px solid #e2e8f0', display: 'flex', flexWrap: 'wrap', gap: '6px', background: '#f1f5f9' }}>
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
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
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
                        background: '#e2e8f0',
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

        {/* Bottom Half: System Animations Controls */}
        <div style={{ 
          flex: animationsExpanded ? 1 : '0 0 auto', 
          display: 'flex', 
          flexDirection: 'column', 
          overflow: 'hidden', 
          background: '#f1f5f9',
          borderTop: '1px solid #cbd5e1'
        }}>
          <div 
            onClick={() => setAnimationsExpanded(!animationsExpanded)}
            style={{
              padding: '10px 20px',
              borderBottom: animationsExpanded ? '1px solid #e2e8f0' : 'none',
              background: '#e2e8f0',
              fontSize: '10px',
              fontWeight: '700',
              textTransform: 'uppercase',
              color: '#94a3b8',
              letterSpacing: '0.05em',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              userSelect: 'none'
            }}
          >
            <span>System Animations</span>
            {animationsExpanded ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </div>

          {animationsExpanded && (
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
              {(showHeart || selectedSystem === "Heart") ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>
                    Heart Beat Animation
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b', lineHeight: '1.4' }}>
                    Simulates a biologically accurate, elastic cardiac cycle (atrial systole followed by ventricular contraction with elastic recoil jiggles) on the isolated heart model.
                  </div>

                  {/* Play/Pause Button */}
                  <button
                    onClick={() => setHeartbeatActive(!heartbeatActive)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      padding: '10px 16px',
                      fontSize: '13px',
                      fontWeight: '700',
                      borderRadius: '8px',
                      border: 'none',
                      background: heartbeatActive ? '#ef4444' : '#3b82f6',
                      color: '#ffffff',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      boxShadow: heartbeatActive ? '0 4px 6px rgba(239, 68, 68, 0.2)' : '0 4px 6px rgba(59, 130, 246, 0.2)'
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.transform = 'translateY(-1px)';
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.transform = 'none';
                    }}
                  >
                    {heartbeatActive ? <Pause size={14} fill="#ffffff" /> : <Play size={14} fill="#ffffff" />}
                    <span>{heartbeatActive ? 'Stop Animation' : 'Start Animation'}</span>
                  </button>

                  {/* Heart Rate controls */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', opacity: heartbeatActive ? 1.0 : 0.5 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#475569', fontWeight: '600' }}>
                      <span>Heart Rate (BPM)</span>
                      <span>{heartbeatBpm} BPM</span>
                    </div>
                    <input
                      type="range"
                      min="40"
                      max="180"
                      value={heartbeatBpm}
                      disabled={!heartbeatActive}
                      onChange={(e) => setHeartbeatBpm(parseInt(e.target.value))}
                      style={{ width: '100%', accentColor: '#3b82f6', cursor: heartbeatActive ? 'pointer' : 'default' }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: '#94a3b8', fontWeight: '700' }}>
                      <span>40 BPM (Slow)</span>
                      <span>180 BPM (Fast)</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '100%',
                  textAlign: 'center',
                  color: '#94a3b8',
                  padding: '20px',
                  gap: '8px'
                }}>
                  <span style={{ fontSize: '28px' }}>🎬</span>
                  <span style={{ fontSize: '13px', fontWeight: '600', color: '#64748b' }}>No Active Animations</span>
                  <span style={{ fontSize: '11px', color: '#94a3b8', maxWidth: '200px', lineHeight: '1.4' }}>
                    Select the 'Heart' system or enable 'Heart Only' layer to show heartbeat controls.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* SETTINGS DRAWER MODAL */}
      {showSettings && (
        <div style={{ 
          position: 'fixed', 
          top: 0, 
          left: 0, 
          width: '100vw', 
          height: '100vh', 
          background: 'rgba(15, 23, 42, 0.4)', 
          zIndex: 2000, 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)'
        }}>
          <div style={{ 
            background: '#ffffff', 
            width: isMobile ? '95%' : '90%', 
            maxWidth: '800px', 
            height: isMobile ? '90dvh' : '80dvh', 
            maxHeight: isMobile ? 'none' : '550px',
            borderRadius: '16px', 
            border: '1px solid #e2e8f0', 
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            display: 'flex',
            overflow: 'hidden',
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
          }}>
            {/* Modal Left Sidebar */}
            <div style={{
              width: isMobile ? '64px' : '220px',
              minWidth: isMobile ? '64px' : '220px',
              background: '#f8fafc',
              borderRight: '1px solid #e2e8f0',
              padding: isMobile ? '24px 8px' : '24px 16px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: isMobile ? 'center' : 'stretch',
              gap: '6px',
              boxSizing: 'border-box',
              transition: 'all 0.2s ease-in-out'
            }}>
              {!isMobile && (
                <div style={{ 
                  fontSize: '10px', 
                  fontWeight: '700', 
                  textTransform: 'uppercase', 
                  color: '#94a3b8', 
                  letterSpacing: '0.05em',
                  paddingLeft: '12px',
                  marginBottom: '12px'
                }}>
                  Settings
                </div>
              )}
 
              {/* General Settings Tab button */}
              <button
                onClick={() => setSettingsTab('general')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: isMobile ? 'center' : 'flex-start',
                  gap: '10px',
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  background: settingsTab === 'general' ? '#eff6ff' : 'transparent',
                  color: settingsTab === 'general' ? '#3b82f6' : '#475569',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  textAlign: isMobile ? 'center' : 'left',
                  transition: 'all 0.2s'
                }}
              >
                <Settings size={16} style={{ flexShrink: 0 }} />
                {!isMobile && <span>General</span>}
              </button>

              {/* Models Settings Tab button */}
              <button
                onClick={() => setSettingsTab('models')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: isMobile ? 'center' : 'flex-start',
                  gap: '10px',
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  background: settingsTab === 'models' ? '#eff6ff' : 'transparent',
                  color: settingsTab === 'models' ? '#3b82f6' : '#475569',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  textAlign: isMobile ? 'center' : 'left',
                  transition: 'all 0.2s'
                }}
              >
                <Layers size={16} style={{ flexShrink: 0 }} />
                {!isMobile && <span>Models</span>}
              </button>
 
              {/* Profile Settings Tab button */}
              <button
                onClick={() => setSettingsTab('profile')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: isMobile ? 'center' : 'flex-start',
                  gap: '10px',
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  background: settingsTab === 'profile' ? '#eff6ff' : 'transparent',
                  color: settingsTab === 'profile' ? '#3b82f6' : '#475569',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  textAlign: isMobile ? 'center' : 'left',
                  transition: 'all 0.2s'
                }}
              >
                <User size={16} style={{ flexShrink: 0 }} />
                {!isMobile && <span>Profile & APIs</span>}
              </button>

              {/* Chats Settings Tab button */}
              <button
                onClick={() => setSettingsTab('chats')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: isMobile ? 'center' : 'flex-start',
                  gap: '10px',
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  background: settingsTab === 'chats' ? '#eff6ff' : 'transparent',
                  color: settingsTab === 'chats' ? '#3b82f6' : '#475569',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  textAlign: isMobile ? 'center' : 'left',
                  transition: 'all 0.2s'
                }}
              >
                <MessageSquare size={16} style={{ flexShrink: 0 }} />
                {!isMobile && <span>Chats</span>}
              </button>
            </div>
 
            {/* Modal Right Content Panel */}
            <div style={{
              flex: 1,
              padding: '32px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              boxSizing: 'border-box',
              background: '#ffffff',
              position: 'relative'
            }}>
              {/* Floating Close Button */}
              <button
                onClick={() => setShowSettings(false)}
                title="Close"
                style={{
                  position: 'absolute',
                  top: '16px',
                  right: '16px',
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
                <X size={18} />
              </button>

              {/* Tab Contents */}
              <div style={{ flex: 1, overflowY: 'auto' }}>
                {settingsTab === 'general' && (
                  <div>
                    <h3 style={{ margin: '0 0 8px 0', fontSize: '20px', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.02em' }}>
                      General Settings
                    </h3>
                    <p style={{ margin: '0 0 24px 0', fontSize: '13px', color: '#64748b', lineHeight: '1.4' }}>
                      Configure SOMA's appearance and workspace options.
                    </p>
 
                    {/* Workspace Auto-Collapse Settings */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <label style={{ fontSize: '12px', fontWeight: '700', color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                        Workspace Settings
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', color: '#475569', cursor: 'pointer', userSelect: 'none' }}>
                        <input
                          type="checkbox"
                          checked={autoCollapseSidebars}
                          onChange={(e) => {
                            setAutoCollapseSidebars(e.target.checked);
                            localStorage.setItem('soma_auto_collapse_sidebars', e.target.checked ? 'true' : 'false');
                          }}
                          style={{ width: '16px', height: '16px', accentColor: '#3b82f6', cursor: 'pointer' }}
                        />
                        <span style={{ fontWeight: '600', color: '#0f172a' }}>Auto-collapse sidebars in exploded view</span>
                      </label>
                      <p style={{ margin: 0, fontSize: '12px', color: '#64748b', lineHeight: '1.4', paddingLeft: '26px' }}>
                        Automatically collapses the left chat panel and right SOMA Explorer when 4 or more model layers are exploded.
                      </p>
                    </div>
                  </div>
                )}
 
                {settingsTab === 'models' && (
                  <div>
                    <h3 style={{ margin: '0 0 8px 0', fontSize: '20px', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.02em' }}>
                      AI Models
                    </h3>
                    <p style={{ margin: '0 0 24px 0', fontSize: '13px', color: '#64748b', lineHeight: '1.4' }}>
                      Select SOMA's default active AI model. If direct keys are configured for that model provider, direct API calls will be used; otherwise, keyless Puter AI routing is active.
                    </p>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <label style={{ fontSize: '12px', fontWeight: '700', color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                        Active AI Model
                      </label>
                      <select
                        value={selectedModel}
                        onChange={(e) => {
                          setSelectedModel(e.target.value);
                          localStorage.setItem('soma_selected_model', e.target.value);
                        }}
                        style={{
                          padding: '10px 12px',
                          fontSize: '13px',
                          border: '1px solid #cbd5e1',
                          borderRadius: '8px',
                          background: '#ffffff',
                          color: '#0f172a',
                          outline: 'none',
                          cursor: 'pointer',
                          width: '100%',
                          boxSizing: 'border-box'
                        }}
                      >
                        <option value="openai/gpt-4o-mini">OpenAI GPT-4o Mini (Default Active)</option>
                        <option value="openai/gpt-4o">OpenAI GPT-4o (Premium)</option>
                        <option value="google/gemini-2.5-flash">Google Gemini 2.5 Flash</option>
                        <option value="google/gemini-1.5-pro">Google Gemini 1.5 Pro</option>
                        <option value="anthropic/claude-3-5-sonnet">Anthropic Claude 3.5 Sonnet</option>
                        <option value="meta/llama-3-70b-instruct">Meta Llama 3 70B</option>
                      </select>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '12px', background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <span style={{ fontSize: '16px' }}>⚡</span>
                        <span style={{ fontSize: '12px', color: '#64748b', lineHeight: '1.4' }}>
                          Currently Active: <strong>{selectedModel}</strong>. Swapping models requires no retraining; SOMA's biological RAG context is injected dynamically at prompt time.
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {settingsTab === 'profile' && (
                  <div>
                    <h3 style={{ margin: '0 0 8px 0', fontSize: '20px', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.02em' }}>
                      Profile & API Keys
                    </h3>
                    <p style={{ margin: '0 0 24px 0', fontSize: '13px', color: '#64748b', lineHeight: '1.4' }}>
                      Manage your API keys and profile integrations for Gemini Reasoning Tutor.
                    </p>
 
                    {/* Gemini Key Input */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '24px' }}>
                      <label style={{ fontSize: '12px', fontWeight: '700', color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                        Gemini API Key
                      </label>
                      <input
                        type="password"
                        value={settingsKeyInput}
                        onChange={(e) => {
                          setSettingsKeyInput(e.target.value);
                          setApiKey(e.target.value);
                          localStorage.setItem('soma_gemini_api_key', e.target.value);
                        }}
                        placeholder="AIzaSy..."
                        style={{ 
                          padding: '10px 12px', 
                          fontSize: '13px', 
                          border: '1px solid #cbd5e1', 
                          borderRadius: '8px', 
                          width: '100%', 
                          boxSizing: 'border-box', 
                          outline: 'none',
                          background: '#ffffff',
                          color: '#0f172a',
                          transition: 'border-color 0.2s'
                        }}
                        onFocus={(e) => e.target.style.borderColor = '#3b82f6'}
                        onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
                      />
                      <span style={{ fontSize: '11px', color: '#64748b', lineHeight: '1.3' }}>
                        Stored locally in your browser. If empty, SOMA defaults to keyless Puter AI routing.
                      </span>
                    </div>
 
                    {/* OpenAI Key Input */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '24px' }}>
                      <label style={{ fontSize: '12px', fontWeight: '700', color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                        OpenAI API Key
                      </label>
                      <input
                        type="password"
                        value={settingsOpenaiKeyInput}
                        onChange={(e) => {
                          setSettingsOpenaiKeyInput(e.target.value);
                          setOpenaiApiKey(e.target.value);
                          localStorage.setItem('soma_openai_api_key', e.target.value);
                        }}
                        placeholder="sk-proj-..."
                        style={{ 
                          padding: '10px 12px', 
                          fontSize: '13px', 
                          border: '1px solid #cbd5e1', 
                          borderRadius: '8px', 
                          width: '100%', 
                          boxSizing: 'border-box', 
                          outline: 'none',
                          background: '#ffffff',
                          color: '#0f172a',
                          transition: 'border-color 0.2s'
                        }}
                        onFocus={(e) => e.target.style.borderColor = '#3b82f6'}
                        onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
                      />
                      <span style={{ fontSize: '11px', color: '#64748b', lineHeight: '1.3' }}>
                        Stored locally in your browser. Takes precedence over Puter AI keyless fallback.
                      </span>
                    </div>
 
                    {/* Puter profile */}
                    <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '20px' }}>
                      <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: '700', color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                        Puter Account Profile
                      </h4>
                      {loadingPuterAuth ? (
                        <p style={{ fontSize: '12px', color: '#64748b' }}>Checking authentication...</p>
                      ) : puterSignedIn ? (
                        <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: '#3b82f6', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800', fontSize: '14px' }}>
                              {puterUser?.username?.charAt(0).toUpperCase() || 'U'}
                            </div>
                            <div>
                              <p style={{ margin: 0, fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>@{puterUser?.username || 'User'}</p>
                              <p style={{ margin: 0, fontSize: '11px', color: '#64748b' }}>Connected via Puter.js</p>
                            </div>
                          </div>
                          <button
                            onClick={handlePuterSignOut}
                            style={{ 
                              padding: '8px 12px', 
                              fontSize: '12px', 
                              fontWeight: '600', 
                              color: '#dc2626', 
                              background: '#fef2f2', 
                              border: '1px solid rgba(220, 38, 38, 0.2)', 
                              borderRadius: '8px', 
                              cursor: 'pointer', 
                              width: '100%',
                              transition: 'all 0.2s'
                            }}
                            onMouseOver={(e) => e.currentTarget.style.background = '#fee2e2'}
                            onMouseOut={(e) => e.currentTarget.style.background = '#fef2f2'}
                          >
                            Disconnect Profile
                          </button>
                        </div>
                      ) : (
                        <div>
                          <p style={{ margin: '0 0 12px 0', fontSize: '12px', color: '#64748b', lineHeight: '1.4' }}>
                            Authenticate with your Puter profile to get keyless, serverless AI tutoring instantly.
                          </p>
                          <button
                            onClick={handlePuterSignIn}
                            style={{ 
                              padding: '10px 16px', 
                              border: 'none', 
                              background: '#3b82f6', 
                              color: '#ffffff', 
                              borderRadius: '8px', 
                              fontSize: '13px', 
                              fontWeight: '700', 
                              cursor: 'pointer', 
                              width: '100%', 
                              display: 'flex', 
                              alignItems: 'center', 
                              justifyContent: 'center', 
                              gap: '8px',
                              transition: 'background 0.2s'
                            }}
                            onMouseOver={(e) => e.currentTarget.style.background = '#2563eb'}
                            onMouseOut={(e) => e.currentTarget.style.background = '#3b82f6'}
                          >
                            <span>🔑</span> Connect Puter Profile
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {settingsTab === 'chats' && (() => {
                  const todayStr = new Date().toLocaleDateString();
                  const yesterday = new Date();
                  yesterday.setDate(yesterday.getDate() - 1);
                  const yesterdayStr = yesterday.toLocaleDateString();
                  
                  const groups = {
                    "Today": [],
                    "Yesterday": [],
                    "Earlier": []
                  };
                  
                  chatSessions.forEach(session => {
                    if (session.timestamp === todayStr) {
                      groups["Today"].push(session);
                    } else if (session.timestamp === yesterdayStr) {
                      groups["Yesterday"].push(session);
                    } else {
                      groups["Earlier"].push(session);
                    }
                  });
                  
                  return (
                    <div>
                      {/* Chat Appearance Settings */}
                      <div style={{ 
                        background: '#f8fafc', 
                        padding: '16px', 
                        borderRadius: '12px', 
                        border: '1px solid #e2e8f0', 
                        marginBottom: '24px' 
                      }}>
                        <h4 style={{ margin: '0 0 4px 0', fontSize: '14px', fontWeight: '700', color: '#1e293b' }}>
                          Chat Appearance
                        </h4>
                        <p style={{ margin: '0 0 16px 0', fontSize: '12px', color: '#64748b', lineHeight: '1.4' }}>
                          Adjust the text size of messages in SOMA's chat boxes.
                        </p>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                          <span style={{ fontSize: '11px', fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            Text Font Size
                          </span>
                          <input
                            type="range"
                            min="12"
                            max="20"
                            value={chatFontSize}
                            onChange={(e) => setChatFontSize(parseInt(e.target.value, 10))}
                            style={{ 
                              flex: 1,
                              cursor: 'pointer',
                              accentColor: '#3b82f6'
                            }}
                          />
                          <span style={{ 
                            fontSize: '13px', 
                            fontWeight: '700', 
                            color: '#1d4ed8', 
                            background: '#eff6ff', 
                            padding: '4px 8px', 
                            borderRadius: '6px',
                            minWidth: '42px',
                            textAlign: 'center'
                          }}>
                            {chatFontSize}px
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <h3 style={{ margin: 0, fontSize: '20px', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.02em' }}>
                          Chat History
                        </h3>
                        <button
                          onClick={() => {
                            handleNewChat();
                            setShowSettings(false);
                          }}
                          style={{
                            padding: '6px 12px',
                            fontSize: '12px',
                            fontWeight: '700',
                            background: '#eff6ff',
                            color: '#3b82f6',
                            border: 'none',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            transition: 'background 0.2s'
                          }}
                          onMouseOver={(e) => e.currentTarget.style.background = '#dbeafe'}
                          onMouseOut={(e) => e.currentTarget.style.background = '#eff6ff'}
                        >
                          ＋ New Chat
                        </button>
                      </div>
                      <p style={{ margin: '0 0 20px 0', fontSize: '13px', color: '#64748b', lineHeight: '1.4' }}>
                        Restore or delete your previous conversational tutoring sessions.
                      </p>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        {Object.entries(groups).map(([dayLabel, sessions]) => {
                          if (sessions.length === 0) return null;
                          return (
                            <div key={dayLabel} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                              <span style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', color: '#94a3b8', letterSpacing: '0.05em', paddingLeft: '8px' }}>
                                {dayLabel}
                              </span>
                              {sessions.map(session => {
                                const isCurrent = session.id === currentSessionId;
                                return (
                                  <div
                                    key={session.id}
                                    onClick={() => {
                                      setCurrentSessionId(session.id);
                                      setShowSettings(false);
                                    }}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      padding: '10px 14px',
                                      background: isCurrent ? '#eff6ff' : '#f8fafc',
                                      border: '1px solid',
                                      borderColor: isCurrent ? '#3b82f6' : '#e2e8f0',
                                      borderRadius: '8px',
                                      cursor: 'pointer',
                                      transition: 'all 0.2s',
                                      userSelect: 'none'
                                    }}
                                    onMouseOver={(e) => {
                                      if (!isCurrent) e.currentTarget.style.background = '#f1f5f9';
                                    }}
                                    onMouseOut={(e) => {
                                      if (!isCurrent) e.currentTarget.style.background = '#f8fafc';
                                    }}
                                  >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden', flex: 1 }}>
                                      <MessageSquare size={14} style={{ color: isCurrent ? '#3b82f6' : '#64748b', flexShrink: 0 }} />
                                      <span style={{ fontSize: '13px', fontWeight: '600', color: isCurrent ? '#1d4ed8' : '#334155', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {session.title}
                                      </span>
                                    </div>
                                    <button
                                      onClick={(e) => handleDeleteSession(session.id, e)}
                                      style={{
                                        border: 'none',
                                        background: 'none',
                                        cursor: 'pointer',
                                        padding: '4px',
                                        borderRadius: '4px',
                                        color: '#94a3b8',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        transition: 'all 0.2s',
                                        flexShrink: 0
                                      }}
                                      onMouseOver={(e) => {
                                        e.currentTarget.style.background = '#fee2e2';
                                        e.currentTarget.style.color = '#dc2626';
                                      }}
                                      onMouseOut={(e) => {
                                        e.currentTarget.style.background = 'none';
                                        e.currentTarget.style.color = '#94a3b8';
                                      }}
                                    >
                                      <X size={14} />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Desktop Sidebar Toggle Button removed - Integrated into SOMA Left Header */}
    </div>
  );
}

export default App;
