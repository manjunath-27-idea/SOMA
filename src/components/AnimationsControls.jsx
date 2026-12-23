import { Play, Pause } from 'lucide-react';
import { PHONICS_A_TO_Z } from '../modelUtils';

export function AnimationsControls({
  breathingActive,
  setBreathingActive,
  breathingRate,
  setBreathingRate,
  setShowVisceral,
  setVisceralSubsystems,
  heartbeatActive,
  setHeartbeatActive,
  heartbeatBpm,
  setHeartbeatBpm,
  setShowHeart,
  jawSpeechActive,
  setJawSpeechActive,
  jawSpeechPhoneme,
  setJawSpeechPhoneme,
  jawSpeechAngle,
  setJawSpeechAngle,
  setShowSkeleton,
  isAlphabetTourActive,
  runAlphabetTour,
  customPhonicsText,
  setCustomPhonicsText,
  playCustomTextSequence,
  playPhonemeWithAudio,
}) {
  return (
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

  );
}
