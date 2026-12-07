import { useState, useEffect, useRef, useCallback } from 'react';
import { Play, RotateCcw, AlertTriangle, CheckCircle, HelpCircle } from 'lucide-react';
import { playClickIndicator } from './AudioService';

// Definition of fictional educational clinical simulator cases
const simulatorCases = [
  {
    id: 'case-1',
    title: 'Case 1: Cardiopulmonary Valve Failure',
    patient: 'David Vance, 52-year-old Male',
    complaint: 'Exertional dyspnea (shortness of breath) and palpitations over the last 3 months, worsening when lying flat (orthopnea).',
    history: 'History of rheumatic fever during childhood. Denies smoking or chest pain.',
    exam: 'Auscultation reveals a prominent low-pitched diastolic rumbling murmur heard best at the cardiac apex. Bibasilar pulmonary crackles present.',
    labs: 'Echocardiogram indicates left atrial enlargement, pulmonary venous congestion, and restricted opening of the valve separating the left atrium and left ventricle.',
    targetKeywords: ['mitral valve', 'left atrium', 'atrium', 'valve'],
    targetNode: 'Heart.Mitral valve.r.001',
    correctExplanation: 'Correct! The patient presents with classic signs of Mitral Valve Stenosis (thickened, fused cusps of the mitral valve due to childhood rheumatic fever), leading to restricted blood flow from the left atrium to the left ventricle, backup of pressure into the lungs, pulmonary edema, and exertional dyspnea.',
    starterQuestions: [
      "What is the pathophysiology of Mitral Valve Stenosis?",
      "Why does childhood rheumatic fever damage the heart valves?",
      "Explain the correlation between mitral stenosis and orthopnea."
    ]
  },
  {
    id: 'case-2',
    title: 'Case 2: Acute Lower Back Radiculopathy',
    patient: 'Samuel Miller, 34-year-old Male',
    complaint: 'Sudden onset of severe lower back pain radiating down the posterior aspect of his left thigh and leg after lifting heavy boxes.',
    history: 'Sedentary desk job. Mild chronic lower back stiffness, but no prior radiating leg pain.',
    exam: 'Positive straight leg raise test on the left side at 30 degrees. Decreased sensation over the dorsum of the left foot and weakness in left big toe extension (dorsiflexion).',
    labs: 'Physical exam points to a compressed spinal nerve root. MRI of the lumbar spine shows a focal posterior bulge of the disc between L4 and L5 vertebrae, compressing the transiting L5 nerve root.',
    targetKeywords: ['intervertebral disc l4-l5', 'nucleus pulposus l4-l5', 'disc l4-l5', 'l4-l5'],
    targetNode: 'Back.Intervertebral disc L4-L5',
    correctExplanation: 'Correct! Samuel has a Herniated Intervertebral Disc at L4-L5. The nucleus pulposus has herniated through the annulus fibrosus, compressing the transiting L5 nerve root, causing sciatic radiculopathy (sharp pain radiating down the back of the leg) and dermatomal sensory deficits.',
    starterQuestions: [
      "Explain L4-L5 herniation anatomy and compressed nerve roots.",
      "What is the difference between direct and referred pain in spinal compression?",
      "Describe the straight leg raise test diagnostic physiology."
    ]
  },
  {
    id: 'case-3',
    title: 'Case 3: Right Groin Sharp Colic',
    patient: 'James Chen, 41-year-old Male',
    complaint: 'Severe, excruciating, cramping pain in the right flank and groin that comes in waves (colicky pain). The patient is pacing the room, unable to find a comfortable position.',
    history: 'Low daily water intake, high-sodium diet. No history of abdominal surgeries.',
    exam: 'Severe right costovertebral angle tenderness (Murphy\'s punch sign). Abdomen is soft, non-distended, with normal bowel sounds and no peritoneal signs.',
    labs: 'Urinalysis reveals micro-hematuria (blood in urine) and crystals. Ultrasound reveals mild dilation of the right renal pelvis (hydronephrosis) and a 6mm shadowing hyperechoic focus in the right ureter.',
    targetKeywords: ['kidney', 'renal pelvis', 'ureter', 'kidney stone'],
    targetNode: 'Abdomen.Kidney.r.001',
    correctExplanation: 'Correct! The patient is experiencing Nephrolithiasis (Kidney Stone obstruction) in the right ureter. The stone causes acute blockage of urinary flow, leading to backpressure, distension of the renal capsule (hydronephrosis), and severe visceral colicky pain radiating to the groin.',
    starterQuestions: [
      "Explain renal colic physiology and ureteral constriction.",
      "What are the major composition types of kidney stones?",
      "Why does hydronephrosis occur during ureteral obstruction?"
    ]
  }
];

export function ClinicalSimulator({ activeOrgan, setMessages, messages }) {
  const [activeCaseIndex, setActiveCaseIndex] = useState(0);
  const [gameState, setGameState] = useState('briefing'); // 'briefing', 'inspecting', 'solved', 'failed'
  const [attempts, setAttempts] = useState(0);
  const [score, setScore] = useState(100); // starts at 100, drops by 25 per wrong attempt
  const [feedback, setFeedback] = useState('');
  const lastProcessedOrganRef = useRef(null);

  const currentCase = simulatorCases[activeCaseIndex];

  const startInspection = () => {
    lastProcessedOrganRef.current = activeOrgan;
    setGameState('inspecting');
    setAttempts(0);
    setScore(100);
    setFeedback('Clinical inspection active. Rotate the 3D model, locate the suspect anatomical structure, and click it to submit your diagnosis.');
  };

  const handleOrganClick = useCallback((organId) => {
    if (gameState !== 'inspecting') return;
    
    // Normalize and clean names
    const clickedClean = organId.replace(/\.\d+$/, '').replace(/[._][gjt](\b|[._]|$)/i, '').trim().toLowerCase();
    const isCorrect = currentCase.targetKeywords.some(keyword => clickedClean.includes(keyword)) || organId.toLowerCase() === currentCase.targetNode.toLowerCase();

    if (isCorrect) {
      setGameState('solved');
      setFeedback(currentCase.correctExplanation);
      
      // Sync case solver to AI chat context
      const newMessages = [
        ...messages,
        { role: 'user', text: `[SIMULATOR] Successfully diagnosed: ${currentCase.title}. Inspected: ${organId}` },
        { 
          role: 'ai', 
          text: `### 🩺 Case Solved: ${currentCase.title}\n\n**Diagnosis confirmed!** ${currentCase.correctExplanation}\n\n**Patient Dossier:**\n* **Patient:** ${currentCase.patient}\n* **Case score:** ${score}/100\n* **Attempts:** ${attempts + 1}\n\nYou can click any of the starter questions in the bottom tray to learn more about the pathophysiology.`
        }
      ];
      setMessages(newMessages);
    } else {
      playClickIndicator();
      const nextAttempts = attempts + 1;
      const nextScore = Math.max(20, score - 25);
      setAttempts(nextAttempts);
      setScore(nextScore);

      if (nextAttempts >= 3) {
        setGameState('failed');
        setFeedback(`Diagnostic Limit Reached. The correct target structure was the **${currentCase.targetNode.split('.')[1]}**.\n\nExplanation: ${currentCase.correctExplanation}`);
        setMessages([
          ...messages,
          { role: 'user', text: `[SIMULATOR] Diagnostic failed: ${currentCase.title}` },
          {
            role: 'ai',
            text: `### ❌ Diagnostic Limit Reached: ${currentCase.title}\n\n**Correct Target:** ${currentCase.targetNode}\n\n**Briefing:** ${currentCase.correctExplanation}\n\nLet's study the anatomy together. Ask me any questions about the patient's symptoms.`
          }
        ]);
      } else {
        setFeedback(`Incorrect structure. Inspected: "${organId.split('.')[1] || organId}". This structure does not account for the patient's focal lab findings. (Remaining attempts: ${3 - nextAttempts})`);
      }
    }
  }, [gameState, currentCase, messages, setMessages, score, attempts]);

  // Trigger diagnosis check when a new organ is selected during inspection
  useEffect(() => {
    if (gameState === 'inspecting' && activeOrgan && activeOrgan !== lastProcessedOrganRef.current) {
      lastProcessedOrganRef.current = activeOrgan;
      queueMicrotask(() => handleOrganClick(activeOrgan));
    }
  }, [activeOrgan, gameState, handleOrganClick]);

  const nextCase = () => {
    setActiveCaseIndex((prev) => (prev + 1) % simulatorCases.length);
    setGameState('briefing');
    setFeedback('');
  };

  const handlePillClick = (question) => {
    setMessages(prev => [
      ...prev,
      { role: 'user', text: question }
    ]);
    // Set text input placeholder or trigger chat
    const event = new CustomEvent('soma-trigger-query', { detail: question });
    window.dispatchEvent(event);
  };

  return (
    <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '14px', background: '#f8fafc', height: '100%', overflowY: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: '#0f172a' }}>Clinical Simulator Mode</h4>
        <span style={{ fontSize: '11px', fontWeight: '700', padding: '3px 8px', borderRadius: '12px', background: gameState === 'solved' ? '#dcfce7' : gameState === 'failed' ? '#fee2e2' : '#f1f5f9', color: gameState === 'solved' ? '#166534' : gameState === 'failed' ? '#991b1b' : '#475569' }}>
          {gameState.toUpperCase()}
        </span>
      </div>

      {/* Case Selector */}
      <div style={{ display: 'flex', gap: '8px' }}>
        <select 
          value={activeCaseIndex}
          onChange={(e) => {
            setActiveCaseIndex(Number(e.target.value));
            setGameState('briefing');
            setFeedback('');
          }}
          style={{ flex: 1, padding: '8px', fontSize: '12px', border: '1px solid #cbd5e1', borderRadius: '6px', outline: 'none', background: '#ffffff' }}
        >
          {simulatorCases.map((c, idx) => (
            <option key={c.id} value={idx}>{c.title}</option>
          ))}
        </select>
        <button 
          onClick={nextCase}
          style={{ padding: '8px 12px', fontSize: '12px', fontWeight: '600', color: '#475569', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: 'pointer' }}
        >
          Next Case
        </button>
      </div>

      {/* Case File Board */}
      <div style={{ background: '#ffffff', borderRadius: '8px', padding: '14px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '10px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '6px' }}>
          <span style={{ fontSize: '11px', fontWeight: '700', color: '#94a3b8' }}>PATIENT DOSSIER</span>
          <span style={{ fontSize: '11px', fontWeight: '700', color: '#3b82f6' }}>{currentCase.patient}</span>
        </div>
        
        <div>
          <h5 style={{ margin: '0 0 4px 0', fontSize: '11px', fontWeight: '700', color: '#475569' }}>Chief Complaint:</h5>
          <p style={{ margin: 0, fontSize: '12px', color: '#0f172a', lineHeight: '1.4' }}>{currentCase.complaint}</p>
        </div>

        <div>
          <h5 style={{ margin: '0 0 4px 0', fontSize: '11px', fontWeight: '700', color: '#475569' }}>Medical History:</h5>
          <p style={{ margin: 0, fontSize: '12px', color: '#334155', lineHeight: '1.4' }}>{currentCase.history}</p>
        </div>

        <div>
          <h5 style={{ margin: '0 0 4px 0', fontSize: '11px', fontWeight: '700', color: '#475569' }}>Physical Examination:</h5>
          <p style={{ margin: 0, fontSize: '12px', color: '#334155', lineHeight: '1.4' }}>{currentCase.exam}</p>
        </div>

        <div>
          <h5 style={{ margin: '0 0 4px 0', fontSize: '11px', fontWeight: '700', color: '#475569' }}>Laboratory & Imaging Findings:</h5>
          <p style={{ margin: 0, fontSize: '12px', color: '#334155', lineHeight: '1.4' }}>{currentCase.labs}</p>
        </div>
      </div>

      {/* Action panel */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {gameState === 'briefing' ? (
          <button
            onClick={startInspection}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '10px', background: '#3b82f6', color: '#ffffff', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', transition: 'background 0.2s' }}
            onMouseEnter={(e) => e.target.style.background = '#2563eb'}
            onMouseLeave={(e) => e.target.style.background = '#3b82f6'}
          >
            <Play size={14} /> Start Clinical Inspection
          </button>
        ) : (
          <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: '600', color: '#475569' }}>
              <span>Diagnostic Accuracy: {score}/100</span>
              <span>Attempts: {attempts}/3</span>
            </div>
            <button
              onClick={() => setGameState('briefing')}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '6px', background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '11px', fontWeight: '600', cursor: 'pointer' }}
            >
              <RotateCcw size={12} /> Reset Case Investigation
            </button>
          </div>
        )}
      </div>

      {/* Feedback Panel */}
      {feedback && (
        <div style={{ display: 'flex', gap: '10px', background: gameState === 'solved' ? '#f0fdf4' : gameState === 'failed' ? '#fef2f2' : '#eff6ff', border: '1px solid', borderColor: gameState === 'solved' ? '#bbf7d0' : gameState === 'failed' ? '#fecaca' : '#bfdbfe', padding: '12px', borderRadius: '8px' }}>
          <div style={{ marginTop: '2px' }}>
            {gameState === 'solved' ? (
              <CheckCircle size={16} color="#166534" />
            ) : gameState === 'failed' ? (
              <AlertTriangle size={16} color="#991b1b" />
            ) : (
              <HelpCircle size={16} color="#1d4ed8" />
            )}
          </div>
          <p style={{ margin: 0, fontSize: '12px', color: gameState === 'solved' ? '#166534' : gameState === 'failed' ? '#991b1b' : '#1e40af', lineHeight: '1.4', fontWeight: '500' }}>
            {feedback}
          </p>
        </div>
      )}

      {/* Floating Action Starter Questions (Pills Drawer) */}
      {(gameState === 'solved' || gameState === 'failed') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
          <span style={{ fontSize: '10px', fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase' }}>Clinical Inquiries</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {currentCase.starterQuestions.map((q, idx) => (
              <button
                key={idx}
                onClick={() => handlePillClick(q)}
                style={{ padding: '8px 12px', fontSize: '11px', textAlign: 'left', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '6px', color: '#1e293b', cursor: 'pointer', hover: { background: '#f8fafc' }, transition: 'all 0.15s' }}
                onMouseEnter={(e) => { e.target.style.background = '#f8fafc'; e.target.style.borderColor = '#3b82f6'; }}
                onMouseLeave={(e) => { e.target.style.background = '#ffffff'; e.target.style.borderColor = '#cbd5e1'; }}
              >
                💡 {q}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
