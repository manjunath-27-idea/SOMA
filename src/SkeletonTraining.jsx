import React, { useState, useEffect } from 'react';
import { 
  Play, Pause, RotateCcw, Activity, Volume2, 
  HelpCircle, CheckCircle, AlertTriangle, Sparkles, 
  Layers, ChevronRight, Zap, Info, ShieldAlert
} from 'lucide-react';
import { playClickIndicator } from './AudioService';

// Speech Phonics profiles
export const PHONEME_PROFILES = [
  { key: 'A', label: 'A /æ/ (Apple)', angle: 16.0, translation: 0.0035, protrusion: 0.001, category: 'Open Vowel' },
  { key: 'E', label: 'E /e/ (Egg)', angle: 10.0, translation: 0.0015, protrusion: 0.0005, category: 'Front Vowel' },
  { key: 'I', label: 'I /ɪ/ (Igloo)', angle: 5.5, translation: 0.0005, protrusion: 0.0002, category: 'Close Vowel' },
  { key: 'O', label: 'O /ɒ/ (Orange)', angle: 14.0, translation: 0.0028, protrusion: 0.0015, category: 'Rounded Vowel' },
  { key: 'U', label: 'U /ʌ/ (Umbrella)', angle: 11.5, translation: 0.0020, protrusion: 0.0012, category: 'Mid Vowel' },
  { key: 'M', label: 'M /m/ (Bilabial)', angle: 0.5, translation: 0.0, protrusion: 0.0, category: 'Bilabial Nasal' },
  { key: 'S', label: 'S /s/ (Sibilant)', angle: 3.0, translation: 0.0002, protrusion: 0.0004, category: 'Alveolar Sibilant' },
  { key: 'TH', label: 'TH /θ/ (Dental)', angle: 4.5, translation: 0.0008, protrusion: 0.0010, category: 'Dental Fricative' },
  { key: 'K', label: 'K /k/ (Velar)', angle: 7.0, translation: 0.0010, protrusion: 0.0, category: 'Velar Stop' },
  { key: 'CH', label: 'CH /tʃ/ (Affricate)', angle: 6.5, translation: 0.0010, protrusion: 0.0008, category: 'Affricate' },
  { key: 'SENTENCE', label: 'Continuous Speech (Flow)', angle: 0.0, translation: 0.0, protrusion: 0.0, category: 'Dynamic Syllables' }
];

// Clinical TMJ Cases / Pathologies
export const TMJ_CLINICAL_CASES = [
  {
    id: 'normal',
    title: 'Normal Ginglymoarthrodial Kinematics',
    subtitle: 'Healthy Bicondylar Function',
    description: 'Unimpeded two-phase motion: Lower infradiscal hinge rotation (0-20mm) followed by supradiscal condyle-disc translation along the articular eminence (20-50mm).',
    badge: 'Physiological',
    badgeColor: '#10b981',
    maxOpening: 50,
    hasClick: false,
    clickThreshold: 0,
    deviationOnOpen: 0
  },
  {
    id: 'disc-reduction',
    title: 'Anterior Disc Displacement with Reduction',
    subtitle: 'Classic TMJ "Reciprocal Click"',
    description: 'The articular disc is displaced anteriorly at rest. During mouth opening, the condyle pushes over the posterior band of the disc, producing an audible "click" as normal disc-condyle alignment is temporarily restored ("reduction").',
    badge: 'Disorder (Clicking)',
    badgeColor: '#f59e0b',
    maxOpening: 45,
    hasClick: true,
    clickThreshold: 22,
    deviationOnOpen: 3.5
  },
  {
    id: 'closed-lock',
    title: 'Anterior Disc Displacement without Reduction',
    subtitle: 'Acute "Closed Lock" / Severe Limitation',
    description: 'The articular disc is permanently displaced anterior to the condyle and acts as a mechanical obstruction. Translation is blocked; only pure hinge rotation is possible. Incisal opening is restricted to < 25 mm with marked ipsilateral deflection.',
    badge: 'Closed Lock',
    badgeColor: '#ef4444',
    maxOpening: 22,
    hasClick: false,
    clickThreshold: 0,
    deviationOnOpen: 6.0
  },
  {
    id: 'hypermobility',
    title: 'TMJ Hypermobility & Subluxation',
    subtitle: 'Translation Past Articular Crest',
    description: 'The condyle translates completely beyond the crest of the articular eminence during wide opening, causing a noticeable preauricular depression, transient joint laxity, and terminal snapping.',
    badge: 'Hypermobility',
    badgeColor: '#8b5cf6',
    maxOpening: 58,
    hasClick: true,
    clickThreshold: 48,
    deviationOnOpen: 1.0
  }
];

export function SkeletonTraining({ 
  trainingState, 
  setTrainingState, 
  onFocusRegion, 
  setMessages, 
  messages 
}) {
  const [activeTab, setActiveTab] = useState('kinematics'); // 'kinematics', 'chewing', 'speech', 'clinical'
  const [isChewing, setIsChewing] = useState(false);
  const [chewSpeed, setChewSpeed] = useState(1.0);
  const [chewPattern, setChewPattern] = useState('right'); // 'right', 'left', 'bilateral'
  const [activePhoneme, setActivePhoneme] = useState('A');
  const [selectedCaseId, setSelectedCaseId] = useState('normal');
  const [tmdClicked, setTmdClicked] = useState(false);

  // Active training state properties
  const {
    openingMm = 0,             // 0 to 50 mm
    protrusionMm = 0,          // -2 to +8 mm
    lateralMm = 0,             // -10 to +10 mm (negative = left, positive = right)
    mode = 'manual',           // 'manual', 'chewing', 'speech', 'clinical'
    activeClinicalCase = 'normal'
  } = trainingState || {};

  const currentCase = TMJ_CLINICAL_CASES.find(c => c.id === selectedCaseId) || TMJ_CLINICAL_CASES[0];

  // Auto focus cranial/mandibular region on mount
  useEffect(() => {
    if (onFocusRegion) {
      onFocusRegion('Head.Mandible');
    }
  }, []);

  // Update master training state
  const updateState = (partial) => {
    setTrainingState(prev => ({
      ...prev,
      ...partial
    }));
  };

  // Convert opening in mm to anatomical degrees and translation
  const rotationDeg = Math.min(32, (openingMm / 50) * 32);
  const isPhase2 = openingMm > 20; // > 20mm activates supradiscal articular eminence translation
  const translationMm = isPhase2 ? ((openingMm - 20) / 30) * 12 : 0; // up to 12mm translation

  // Calculate simulated muscle activations (0 to 100%)
  const lateralPterygoid = Math.min(100, Math.round((openingMm / 50) * 60 + Math.max(0, protrusionMm) * 8 + Math.abs(lateralMm) * 3));
  const masseter = Math.max(5, Math.round((1 - openingMm / 50) * 85 + (isChewing ? 35 : 0)));
  const temporalis = Math.max(5, Math.round((1 - openingMm / 50) * 75 - Math.max(0, protrusionMm) * 5));
  const medialPterygoid = Math.max(5, Math.round((1 - openingMm / 50) * 60 + (isChewing ? 30 : 0)));

  // Sound trigger on TMD click threshold
  useEffect(() => {
    if (currentCase.hasClick && openingMm >= currentCase.clickThreshold && !tmdClicked) {
      playClickIndicator();
      setTmdClicked(true);
    } else if (openingMm < currentCase.clickThreshold - 5 && tmdClicked) {
      setTmdClicked(false);
    }
  }, [openingMm, currentCase, tmdClicked]);

  const handleCaseChange = (cId) => {
    setSelectedCaseId(cId);
    setTmdClicked(false);
    const chosen = TMJ_CLINICAL_CASES.find(c => c.id === cId);
    if (chosen) {
      updateState({
        mode: 'clinical',
        activeClinicalCase: cId,
        openingMm: Math.min(openingMm, chosen.maxOpening)
      });
    }
  };

  const handleReset = () => {
    setIsChewing(false);
    updateState({
      openingMm: 0,
      protrusionMm: 0,
      lateralMm: 0,
      mode: 'manual',
      activeClinicalCase: 'normal'
    });
    setSelectedCaseId('normal');
  };

  const handleAskTutor = (topic) => {
    const query = `Explain the biomechanics and clinical significance of: ${topic}`;
    if (setMessages) {
      setMessages(prev => [
        ...prev,
        { role: 'user', text: query }
      ]);
    }
    const event = new CustomEvent('soma-trigger-query', { detail: query });
    window.dispatchEvent(event);
  };

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      background: '#f8fafc',
      fontFamily: 'Inter, system-ui, sans-serif',
      color: '#0f172a',
      overflowY: 'auto'
    }}>
      {/* Module Header */}
      <div style={{
        padding: '16px 20px',
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
        color: '#ffffff',
        borderBottom: '1px solid #334155'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{
              width: '28px',
              height: '28px',
              borderRadius: '6px',
              background: 'rgba(59, 130, 246, 0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid rgba(59, 130, 246, 0.4)'
            }}>
              <Activity size={16} color="#60a5fa" />
            </div>
            <h2 style={{ fontSize: '15px', fontWeight: 600, margin: 0, letterSpacing: '-0.01em' }}>
              TMJ & Mandible Kinematics
            </h2>
          </div>
          <span style={{
            fontSize: '10px',
            textTransform: 'uppercase',
            fontWeight: 700,
            letterSpacing: '0.05em',
            padding: '2px 8px',
            borderRadius: '999px',
            background: 'rgba(56, 189, 248, 0.15)',
            color: '#38bdf8',
            border: '1px solid rgba(56, 189, 248, 0.3)'
          }}>
            Bicondylar Ginglymoarthrodial
          </span>
        </div>
        <p style={{ fontSize: '12px', color: '#94a3b8', margin: 0, lineHeight: 1.4 }}>
          Two-phase joint mechanics: Infradiscal pure hinge rotation &amp; Supradiscal articular eminence translation.
        </p>
      </div>

      {/* Navigation Sub-Tabs */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        background: '#ffffff',
        borderBottom: '1px solid #e2e8f0',
        padding: '4px 8px',
        gap: '4px'
      }}>
        {[
          { id: 'kinematics', label: '1. Kinematics' },
          { id: 'chewing', label: '2. Mastication' },
          { id: 'speech', label: '3. Phonics' },
          { id: 'clinical', label: '4. TMD Clinic' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id);
              if (tab.id === 'chewing') {
                updateState({ mode: 'chewing' });
              } else if (tab.id === 'speech') {
                updateState({ mode: 'speech', phoneme: activePhoneme });
              } else if (tab.id === 'clinical') {
                updateState({ mode: 'clinical', activeClinicalCase: selectedCaseId });
              } else {
                updateState({ mode: 'manual' });
              }
            }}
            style={{
              padding: '8px 4px',
              fontSize: '11px',
              fontWeight: 600,
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              background: activeTab === tab.id ? '#eff6ff' : 'transparent',
              color: activeTab === tab.id ? '#2563eb' : '#64748b',
              transition: 'all 0.15s ease',
              textAlign: 'center'
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Tab Content */}
      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>

        {/* TAB 1: KINEMATICS EXPLORER */}
        {activeTab === 'kinematics' && (
          <>
            {/* Real-Time Joint Compartment Visualizer */}
            <div style={{
              background: '#ffffff',
              borderRadius: '10px',
              padding: '14px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.05em' }}>
                  Active TMJ Compartment State
                </span>
                <span style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color: isPhase2 ? '#0284c7' : '#059669',
                  background: isPhase2 ? '#e0f2fe' : '#d1fae5',
                  padding: '2px 8px',
                  borderRadius: '6px'
                }}>
                  {isPhase2 ? 'Phase 2: Eminence Translation' : 'Phase 1: Infradiscal Hinge'}
                </span>
              </div>

              {/* Graphical Motion Breakdown */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                <div style={{
                  padding: '10px',
                  borderRadius: '8px',
                  background: !isPhase2 ? '#f0fdf4' : '#f8fafc',
                  border: `1px solid ${!isPhase2 ? '#86efac' : '#e2e8f0'}`
                }}>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#166534' }}>Hinge Rotation</div>
                  <div style={{ fontSize: '18px', fontWeight: 700, color: '#15803d' }}>
                    {rotationDeg.toFixed(1)}°
                  </div>
                  <div style={{ fontSize: '10px', color: '#64748b', marginTop: '2px' }}>
                    Lower compartment (0-20mm)
                  </div>
                </div>

                <div style={{
                  padding: '10px',
                  borderRadius: '8px',
                  background: isPhase2 ? '#f0f9ff' : '#f8fafc',
                  border: `1px solid ${isPhase2 ? '#7dd3fc' : '#e2e8f0'}`
                }}>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#0369a1' }}>Condylar Translation</div>
                  <div style={{ fontSize: '18px', fontWeight: 700, color: '#0284c7' }}>
                    {translationMm.toFixed(1)} mm
                  </div>
                  <div style={{ fontSize: '10px', color: '#64748b', marginTop: '2px' }}>
                    Supradiscal eminence glide (35°)
                  </div>
                </div>
              </div>

              {/* Progress track */}
              <div style={{ height: '6px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden', position: 'relative' }}>
                <div style={{
                  position: 'absolute',
                  left: '40%',
                  top: 0,
                  bottom: 0,
                  width: '2px',
                  background: '#94a3b8',
                  zIndex: 2
                }} title="20mm Hinge Threshold" />
                <div style={{
                  height: '100%',
                  width: `${(openingMm / 50) * 100}%`,
                  background: isPhase2 ? 'linear-gradient(90deg, #10b981 0%, #0284c7 100%)' : '#10b981',
                  transition: 'width 0.05s ease'
                }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: '#94a3b8', marginTop: '4px' }}>
                <span>0 mm (Occlusion)</span>
                <span>20 mm (Hinge limit)</span>
                <span>50 mm (Max Opening)</span>
              </div>
            </div>

            {/* Manual Motion Sliders */}
            <div style={{
              background: '#ffffff',
              borderRadius: '10px',
              padding: '14px',
              border: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px'
            }}>
              {/* Incisal Opening Slider */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600 }}>Incisal Opening (Depression)</label>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#2563eb' }}>{openingMm} mm</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="50"
                  step="0.5"
                  value={openingMm}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    updateState({ openingMm: val, mode: 'manual' });
                  }}
                  style={{ width: '100%', accentColor: '#2563eb', cursor: 'pointer' }}
                />
              </div>

              {/* Protrusion / Retrusion Slider */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600 }}>Anteroposterior Glide (Protrusion)</label>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#0891b2' }}>
                    {protrusionMm > 0 ? `+${protrusionMm} mm (Protrusion)` : protrusionMm < 0 ? `${protrusionMm} mm (Retrusion)` : '0.0 mm (Neutral)'}
                  </span>
                </div>
                <input
                  type="range"
                  min="-2"
                  max="8"
                  step="0.2"
                  value={protrusionMm}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    updateState({ protrusionMm: val, mode: 'manual' });
                  }}
                  style={{ width: '100%', accentColor: '#0891b2', cursor: 'pointer' }}
                />
              </div>

              {/* Lateral Excursion Slider */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600 }}>Lateral Deviation (Bennett Shift)</label>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#7c3aed' }}>
                    {lateralMm < 0 ? `Left ${Math.abs(lateralMm)} mm` : lateralMm > 0 ? `Right ${lateralMm} mm` : '0.0 mm (Centric)'}
                  </span>
                </div>
                <input
                  type="range"
                  min="-10"
                  max="10"
                  step="0.2"
                  value={lateralMm}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    updateState({ lateralMm: val, mode: 'manual' });
                  }}
                  style={{ width: '100%', accentColor: '#7c3aed', cursor: 'pointer' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '8px', paddingTop: '4px' }}>
                <button
                  onClick={handleReset}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '8px 12px',
                    fontSize: '11px',
                    fontWeight: 600,
                    background: '#f1f5f9',
                    color: '#475569',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    cursor: 'pointer'
                  }}
                >
                  <RotateCcw size={13} /> Reset to Occlusion
                </button>
              </div>
            </div>
          </>
        )}

        {/* TAB 2: CHEWING & MASTICATION */}
        {activeTab === 'chewing' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{
              background: '#ffffff',
              borderRadius: '10px',
              padding: '14px',
              border: '1px solid #e2e8f0'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div>
                  <h3 style={{ fontSize: '13px', fontWeight: 600, margin: 0 }}>Chewing Masticatory Loop</h3>
                  <p style={{ fontSize: '11px', color: '#64748b', margin: '2px 0 0 0' }}>
                    Simulates Posselt's Envelope of Motion with Bennett angle excursion
                  </p>
                </div>
                <button
                  onClick={() => {
                    const next = !isChewing;
                    setIsChewing(next);
                    updateState({ mode: next ? 'chewing' : 'manual', chewSpeed, chewPattern });
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: 'none',
                    background: isChewing ? '#ef4444' : '#10b981',
                    color: '#ffffff',
                    fontWeight: 600,
                    fontSize: '12px',
                    cursor: 'pointer'
                  }}
                >
                  {isChewing ? <><Pause size={14} /> Stop Cycle</> : <><Play size={14} /> Start Chewing</>}
                </button>
              </div>

              {/* Chewing Patterns */}
              <div style={{ marginBottom: '12px' }}>
                <label style={{ fontSize: '11px', fontWeight: 600, color: '#475569', display: 'block', marginBottom: '6px' }}>
                  Working Side (Bolus Location)
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                  {[
                    { id: 'right', label: 'Right Side' },
                    { id: 'left', label: 'Left Side' },
                    { id: 'bilateral', label: 'Alternating' }
                  ].map(p => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setChewPattern(p.id);
                        updateState({ chewPattern: p.id });
                      }}
                      style={{
                        padding: '6px 8px',
                        fontSize: '11px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        border: chewPattern === p.id ? '1px solid #3b82f6' : '1px solid #e2e8f0',
                        background: chewPattern === p.id ? '#eff6ff' : '#f8fafc',
                        color: chewPattern === p.id ? '#1d4ed8' : '#64748b',
                        cursor: 'pointer'
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Speed Slider */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: '#475569' }}>Mastication Frequency</label>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#2563eb' }}>{(chewSpeed * 1.2).toFixed(1)} Hz (Bites/sec)</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="2.5"
                  step="0.1"
                  value={chewSpeed}
                  onChange={(e) => {
                    const spd = parseFloat(e.target.value);
                    setChewSpeed(spd);
                    updateState({ chewSpeed: spd });
                  }}
                  style={{ width: '100%', accentColor: '#2563eb', cursor: 'pointer' }}
                />
              </div>
            </div>

            {/* Posselt Teardrop Envelope Explainer */}
            <div style={{
              background: '#f8fafc',
              border: '1px dashed #cbd5e1',
              borderRadius: '8px',
              padding: '12px',
              fontSize: '11px',
              color: '#475569',
              lineHeight: 1.5
            }}>
              <strong style={{ color: '#0f172a' }}>Anatomical Chewing Path:</strong> During mastication, the mandible drops downward, shifts outward toward the working side (lateral excursion), and closes back along a medially-directed power stroke to crush food between molar cusps.
            </div>
          </div>
        )}

        {/* TAB 3: SPEECH & PHONICS */}
        {activeTab === 'speech' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{
              background: '#ffffff',
              borderRadius: '10px',
              padding: '14px',
              border: '1px solid #e2e8f0'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                <Volume2 size={16} color="#2563eb" />
                <h3 style={{ fontSize: '13px', fontWeight: 600, margin: 0 }}>Phonetic Speech Articulation</h3>
              </div>
              <p style={{ fontSize: '11px', color: '#64748b', margin: '0 0 12px 0' }}>
                Select a speech phoneme to position the mandible in its precise anatomical acoustic aperture:
              </p>

              {/* Phoneme Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '6px', marginBottom: '12px' }}>
                {PHONEME_PROFILES.map(item => (
                  <button
                    key={item.key}
                    onClick={() => {
                      setActivePhoneme(item.key);
                      updateState({
                        mode: 'speech',
                        phoneme: item.key,
                        openingMm: (item.angle / 32) * 50,
                        protrusionMm: item.protrusion * 1000
                      });

                      // Speak and pronounce the letter/phoneme sound through the speaker
                      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                        window.speechSynthesis.cancel();
                        let spoken = item.key;
                        if (item.key === 'A') spoken = 'Apple. æ.';
                        else if (item.key === 'E') spoken = 'Egg. e.';
                        else if (item.key === 'I') spoken = 'Igloo. ɪ.';
                        else if (item.key === 'O') spoken = 'Orange. ɒ.';
                        else if (item.key === 'U') spoken = 'Umbrella. ʌ.';
                        else if (item.key === 'M') spoken = 'Mmm';
                        else if (item.key === 'S') spoken = 'Ssss';
                        else if (item.key === 'TH') spoken = 'The. Th.';
                        else if (item.key === 'K') spoken = 'Ka';
                        else if (item.key === 'CH') spoken = 'Chair. Ch.';
                        else if (item.key === 'SENTENCE') spoken = 'The temporomandibular joint articulates speech and mastication.';

                        const utterance = new SpeechSynthesisUtterance(spoken);
                        utterance.rate = 0.95;
                        utterance.pitch = 1.0;
                        window.speechSynthesis.speak(utterance);
                      }
                    }}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      padding: '8px 10px',
                      borderRadius: '6px',
                      border: activePhoneme === item.key ? '1px solid #2563eb' : '1px solid #e2e8f0',
                      background: activePhoneme === item.key ? '#eff6ff' : '#f8fafc',
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: activePhoneme === item.key ? '#1d4ed8' : '#1e293b' }}>
                        {item.label}
                      </span>
                      <Volume2 size={12} color={activePhoneme === item.key ? '#2563eb' : '#94a3b8'} />
                    </div>
                    <span style={{ fontSize: '10px', color: '#64748b', marginTop: '2px' }}>
                      {item.category}
                    </span>
                  </button>
                ))}
              </div>

              {/* Pronounce Continuous Sentence Button */}
              <button
                onClick={() => {
                  setActivePhoneme('SENTENCE');
                  updateState({
                    mode: 'speech',
                    phoneme: 'SENTENCE'
                  });
                  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                    const utterance = new SpeechSynthesisUtterance("Human speech requires precise mandibular depression, elevation, and acoustic resonance modulation.");
                    utterance.rate = 1.0;
                    window.speechSynthesis.speak(utterance);
                  }
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '10px',
                  background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <Volume2 size={15} />
                <span>Pronounce Full Anatomical Sentence</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 4: CLINICAL TMD DISORDERS */}
        {activeTab === 'clinical' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{
              background: '#ffffff',
              borderRadius: '10px',
              padding: '14px',
              border: '1px solid #e2e8f0'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <ShieldAlert size={16} color="#d97706" />
                <h3 style={{ fontSize: '13px', fontWeight: 600, margin: 0 }}>Clinical TMJ Disorder Simulator</h3>
              </div>

              {/* Case Picker */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
                {TMJ_CLINICAL_CASES.map(c => (
                  <div
                    key={c.id}
                    onClick={() => handleCaseChange(c.id)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: selectedCaseId === c.id ? '2px solid #2563eb' : '1px solid #e2e8f0',
                      background: selectedCaseId === c.id ? '#eff6ff' : '#ffffff',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>{c.title}</span>
                      <span style={{
                        fontSize: '9px',
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: '4px',
                        background: `${c.badgeColor}20`,
                        color: c.badgeColor
                      }}>
                        {c.badge}
                      </span>
                    </div>
                    <p style={{ fontSize: '11px', color: '#475569', margin: 0, lineHeight: 1.4 }}>
                      {c.description}
                    </p>
                  </div>
                ))}
              </div>

              {/* Interactive Examination Slider */}
              <div style={{
                background: '#f8fafc',
                padding: '12px',
                borderRadius: '8px',
                border: '1px solid #e2e8f0'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '11px', fontWeight: 600 }}>Clinical Range of Motion Test</label>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#0f172a' }}>
                    {openingMm} / {currentCase.maxOpening} mm max
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max={currentCase.maxOpening}
                  step="0.5"
                  value={openingMm}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    const dev = (val / currentCase.maxOpening) * currentCase.deviationOnOpen;
                    updateState({
                      openingMm: val,
                      lateralMm: dev,
                      mode: 'clinical',
                      activeClinicalCase: selectedCaseId
                    });
                  }}
                  style={{ width: '100%', accentColor: currentCase.badgeColor, cursor: 'pointer' }}
                />

                {/* Audible click alert */}
                {currentCase.hasClick && (
                  <div style={{
                    marginTop: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '11px',
                    color: tmdClicked ? '#d97706' : '#94a3b8',
                    fontWeight: 600
                  }}>
                    <Volume2 size={14} />
                    <span>{tmdClicked ? '🔔 AUDIBLE TMJ CLICK DETECTED (Reduction Occurred)' : `Opens smoothly until ~${currentCase.clickThreshold}mm click`}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* MUSCLE RECRUITMENT GAUGES */}
        <div style={{
          background: '#ffffff',
          borderRadius: '10px',
          padding: '14px',
          border: '1px solid #e2e8f0'
        }}>
          <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.05em', display: 'block', marginBottom: '10px' }}>
            Active Muscle Recruitment Gauges
          </span>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {[
              { name: 'Lateral Pterygoid (Jaw Opening / Protrusion)', value: lateralPterygoid, color: '#3b82f6' },
              { name: 'Masseter (Power Elevation / Biting)', value: masseter, color: '#ef4444' },
              { name: 'Temporalis (Elevation / Retrusion)', value: temporalis, color: '#f59e0b' },
              { name: 'Medial Pterygoid (Elevation / Lateral Excursion)', value: medialPterygoid, color: '#8b5cf6' }
            ].map(m => (
              <div key={m.name}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', fontWeight: 600, color: '#475569', marginBottom: '2px' }}>
                  <span>{m.name}</span>
                  <span>{m.value}%</span>
                </div>
                <div style={{ height: '5px', background: '#f1f5f9', borderRadius: '999px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${m.value}%`, background: m.color, transition: 'width 0.1s ease' }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* AI Tutor Rapid Starter Prompts */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748b' }}>
            Study with AI Tutor:
          </span>
          {[
            "Why does the TMJ use both a hinge and gliding mechanism?",
            "What causes an anterior disc displacement with reduction?",
            "Explain the difference between working and balancing condyles."
          ].map((q, idx) => (
            <button
              key={idx}
              onClick={() => handleAskTutor(q)}
              style={{
                textAlign: 'left',
                padding: '8px 10px',
                fontSize: '11px',
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '6px',
                color: '#2563eb',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <span>{q}</span>
              <ChevronRight size={12} color="#94a3b8" />
            </button>
          ))}
        </div>

      </div>
    </div>
  );
}
