// Fictional educational cases for the Clinical Simulator.
// Kept in a pure .js module so tests can validate target ids in Node.

export const simulatorCases = [
  {
    id: 'case-1',
    title: 'Case 1: Cardiopulmonary Valve Failure',
    patient: 'David Vance, 52-year-old Male',
    complaint: 'Exertional dyspnea (shortness of breath) and palpitations over the last 3 months, worsening when lying flat (orthopnea).',
    history: 'History of rheumatic fever during childhood. Denies smoking or chest pain.',
    exam: 'Auscultation reveals a prominent low-pitched diastolic rumbling murmur heard best at the cardiac apex. Bibasilar pulmonary crackles present.',
    labs: 'Echocardiogram indicates left atrial enlargement, pulmonary venous congestion, and restricted opening of the valve separating the left atrium and left ventricle.',
    targetKeywords: ['mitral valve', 'left atrium', 'atrium', 'leaflet'],
    // Must be a real mesh_manifest id; tests/architecture.test.mjs enforces this.
    targetNode: 'Posterior leaflet of left atrioventricular valve',
    targetLabel: 'Posterior leaflet of the mitral (left atrioventricular) valve',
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
    targetLabel: 'Intervertebral disc L4–L5',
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
    targetNode: 'Kidney.r',
    targetLabel: 'Right kidney (renal pelvis / ureter)',
    correctExplanation: 'Correct! The patient is experiencing Nephrolithiasis (Kidney Stone obstruction) in the right ureter. The stone causes acute blockage of urinary flow, leading to backpressure, distension of the renal capsule (hydronephrosis), and severe visceral colicky pain radiating to the groin.',
    starterQuestions: [
      "Explain renal colic physiology and ureteral constriction.",
      "What are the major composition types of kidney stones?",
      "Why does hydronephrosis occur during ureteral obstruction?"
    ]
  }
];
