/**
 * aliases.js — everyday and clinical names -> the atlas's official names.
 *
 * The 3D atlas uses Terminologia Anatomica names ("Left atrioventricular valve",
 * "Oesophagus", "Clavicle"). People and AI models say "mitral valve", "gullet",
 * "collarbone". Without this table those words resolve to nothing.
 *
 * Target forms:
 *   "Exact atlas name"        looked up by name
 *   "/regex/flags"            tested against every mesh name (system prefix removed)
 *
 * `note` records when the atlas only partly covers the structure; the Director
 * prompt tells the AI, so the narration stays honest.
 *
 * tests/director.test.mjs checks that every target here resolves to at least one
 * real mesh, so a re-exported GLB that renames something fails the test instead
 * of silently breaking narration.
 */
export const ALIASES = {
  // ---------------------------------------------------------------- heart & great vessels
  'mitral valve': { to: ['Posterior leaflet of left atrioventricular valve'], note: 'Only the posterior leaflet is modelled.' },
  'bicuspid valve': { to: ['Posterior leaflet of left atrioventricular valve'], note: 'Only the posterior leaflet is modelled.' },
  'left atrioventricular valve': { to: ['Posterior leaflet of left atrioventricular valve'], note: 'Only the posterior leaflet is modelled.' },
  'tricuspid valve': { to: ['Inferior leaflet of right atrioventricular valve', 'Septal leaflet of right atrioventricular valve'], note: 'Anterior leaflet is not modelled.' },
  'right atrioventricular valve': { to: ['Inferior leaflet of right atrioventricular valve', 'Septal leaflet of right atrioventricular valve'] },
  'aortic valve': { to: ['Left coronary leaflet', 'Right coronary leaflet', 'Non-coronary leaflet'] },
  'pulmonary valve': { to: ['Anterior semilunar leaflet of pulmonary valve', 'Left semilunar leaflet of pulmonary valve', 'Right semilunar leaflet of pulmonary valve'] },
  'pulmonic valve': { to: ['Anterior semilunar leaflet of pulmonary valve', 'Left semilunar leaflet of pulmonary valve', 'Right semilunar leaflet of pulmonary valve'] },
  'heart valves': { to: ['/leaflet/i'] },
  'cardiac valves': { to: ['/leaflet/i'] },
  'valves of the heart': { to: ['/leaflet/i'] },
  'left anterior descending artery': { to: ['Anterior interventricular artery'] },
  'left anterior descending': { to: ['Anterior interventricular artery'] },
  'lad artery': { to: ['Anterior interventricular artery'] },
  'circumflex artery': { to: ['Circumflex artery of heart'] },
  'left circumflex artery': { to: ['Circumflex artery of heart'] },
  'coronary arteries': { to: ['Left coronary artery', 'Right coronary artery'] },
  'coronary artery': { to: ['Left coronary artery', 'Right coronary artery'] },
  'cardiac veins': { to: ['Great cardiac vein', 'Middle cardiac vein', 'Coronary sinus'] },
  'papillary muscles': { to: ['/papillary muscle/i'] },
  'papillary muscle': { to: ['/papillary muscle/i'] },
  'chambers of the heart': { to: ['Left atrium', 'Right atrium', 'Left ventricle', 'Right ventricle'] },
  'heart chambers': { to: ['Left atrium', 'Right atrium', 'Left ventricle', 'Right ventricle'] },
  'cardiac chambers': { to: ['Left atrium', 'Right atrium', 'Left ventricle', 'Right ventricle'] },
  atria: { to: ['Left atrium', 'Right atrium'] },
  atrium: { to: ['Left atrium', 'Right atrium'] },
  'great vessels': { to: ['Pulmonary trunk', 'Ascending aorta', 'Aortic arch', 'Superior vena cava', '/^Inferior vena cava/i'] },
  'vena cava': { to: ['Superior vena cava', '/^Inferior vena cava/i'] },
  'venae cavae': { to: ['Superior vena cava', '/^Inferior vena cava/i'] },
  aorta: { to: ['Ascending aorta', 'Aortic arch', 'Thoracic aorta', 'Abdominal aorta'] },
  'carotid artery': { to: ['Left common carotid artery', 'Right common carotid artery', 'External carotid artery', 'Internal carotid artery'] },
  'carotid arteries': { to: ['Left common carotid artery', 'Right common carotid artery', 'External carotid artery', 'Internal carotid artery'] },
  carotids: { to: ['Left common carotid artery', 'Right common carotid artery', 'External carotid artery', 'Internal carotid artery'] },
  'common carotid artery': { to: ['Left common carotid artery', 'Right common carotid artery'] },
  'jugular vein': { to: ['Anterior jugular vein', 'External jugular vein', 'Internal jugular vein'] },
  'jugular veins': { to: ['Anterior jugular vein', 'External jugular vein', 'Internal jugular vein'] },
  'pulmonary arteries': { to: ['Left pulmonary artery', 'Right pulmonary artery'] },

  // ---------------------------------------------------------------- respiratory
  windpipe: { to: ['Trachea'] },
  lungs: { to: ['/lobe of (left|right) lung$/i'] },
  lung: { to: ['/lobe of (left|right) lung$/i'], note: 'The atlas models lungs as lobes.' },
  'left lung': { to: ['Superior lobe of left lung', 'Inferior lobe of left lung'] },
  'right lung': { to: ['Superior lobe of right lung', 'Middle lobe of right lung', 'Inferior lobe of right lung'] },
  bronchi: { to: ['Left main bronchus', 'Right main bronchus'] },
  bronchus: { to: ['Left main bronchus', 'Right main bronchus'] },
  'main bronchi': { to: ['Left main bronchus', 'Right main bronchus'] },
  'bronchial tree': { to: ['/bronch/i'] },
  'voice box': { to: ['Thyroid cartilage', 'Cricoid cartilage', 'Epiglottis'], note: 'Only laryngeal cartilages and the epiglottis are modelled.' },
  larynx: { to: ['Thyroid cartilage', 'Cricoid cartilage', 'Epiglottis'], note: 'Only laryngeal cartilages and the epiglottis are modelled.' },
  throat: { to: ['Nasopharynx', 'Oropharynx', 'Laryngopharynx'] },
  pharynx: { to: ['Nasopharynx', 'Oropharynx', 'Laryngopharynx'] },

  // ---------------------------------------------------------------- digestive
  esophagus: { to: ['Oesophagus'] },
  gullet: { to: ['Oesophagus'] },
  'food pipe': { to: ['Oesophagus'] },
  'large intestine': { to: ['Ascending colon', 'Transverse colon', 'Descending colon', 'Sigmoid colon'], note: 'Caecum and rectum are not modelled.' },
  colon: { to: ['Ascending colon', 'Transverse colon', 'Descending colon', 'Sigmoid colon'] },
  'large bowel': { to: ['Ascending colon', 'Transverse colon', 'Descending colon', 'Sigmoid colon'] },
  'small intestine': { to: ['Duodenum', 'Jejunum'], note: 'Ileum is not modelled.' },
  'small bowel': { to: ['Duodenum', 'Jejunum'], note: 'Ileum is not modelled.' },
  appendix: { to: ['Vermiform appendix'] },
  'gall bladder': { to: ['Gallbladder'] },
  'bile ducts': { to: ['Bile duct'] },
  'salivary glands': { to: ['Parotid gland', 'Submandibular gland', 'Sublingual gland'] },
  'liver segments': { to: ['/segment of liver/i'] },

  // ---------------------------------------------------------------- urinary & endocrine
  bladder: { to: ['Urinary bladder'] },
  kidneys: { to: ['Kidney'] },
  'adrenal gland': { to: ['Suprarenal gland'] },
  'adrenal glands': { to: ['Suprarenal gland'] },
  'pituitary gland': { to: ['Adenohypophysis', 'Neurohypophysis'] },
  pituitary: { to: ['Adenohypophysis', 'Neurohypophysis'] },
  hypophysis: { to: ['Adenohypophysis', 'Neurohypophysis'] },
  parathyroid: { to: ['Superior parathyroid gland', 'Inferior parathyroid gland'] },
  'parathyroid glands': { to: ['Superior parathyroid gland', 'Inferior parathyroid gland'] },

  // ---------------------------------------------------------------- nervous system & senses
  brainstem: { to: ['Midbrain', 'Pons', 'Medulla oblongata'] },
  'brain stem': { to: ['Midbrain', 'Pons', 'Medulla oblongata'] },
  vagus: { to: ['Vagus nerve (X)'] },
  'vagus nerve': { to: ['Vagus nerve (X)'] },
  'cranial nerve x': { to: ['Vagus nerve (X)'] },
  'optic nerve': { to: ['Optic nerve (II)'] },
  'facial nerve': { to: ['Facial nerve (VII)'] },
  eye: { to: ['Cornea', 'Lens', 'Retina', 'Anterior segment of eyeball', 'Posterior segment of eyeball'] },
  eyeball: { to: ['Cornea', 'Lens', 'Retina', 'Anterior segment of eyeball', 'Posterior segment of eyeball'] },
  amygdala: { to: ['Amygdaloid body'] },
  'basal ganglia': { to: ['Caudate nucleus', 'Putamen'], note: 'Only caudate and putamen are modelled.' },

  // ---------------------------------------------------------------- skeleton
  collarbone: { to: ['Clavicle'] },
  'shoulder blade': { to: ['Scapula'] },
  'upper arm bone': { to: ['Humerus'] },
  'forearm bones': { to: ['Radius', 'Ulna'] },
  'thigh bone': { to: ['Femur'] },
  'shin bone': { to: ['Tibia'] },
  shinbone: { to: ['Tibia'] },
  'calf bone': { to: ['Fibula'] },
  kneecap: { to: ['Patella'] },
  'heel bone': { to: ['Calcaneus'] },
  'ankle bone': { to: ['Talus'] },
  jawbone: { to: ['Mandible'] },
  'jaw bone': { to: ['Mandible'] },
  'lower jaw': { to: ['Mandible'] },
  'upper jaw': { to: ['Maxilla'] },
  cheekbone: { to: ['Zygomatic bone'] },
  tailbone: { to: ['Coccyx'] },
  breastbone: { to: ['/(manubrium|body|xiphoid process) of sternum$|^Sternum$/i'] },
  sternum: { to: ['/(manubrium|body|xiphoid process) of sternum$|^Sternum$/i'] },
  'hip bone': { to: ['Hip bone'] },
  'pelvic bones': { to: ['Hip bone', 'Sacrum', 'Coccyx'] },
  pelvis: { to: ['Hip bone', 'Sacrum', 'Coccyx'] },
  spine: { to: ['/^(Atlas \\(C1\\)|Axis \\(C2\\)|Vertebra [CTL]\\d+|Sacrum|Coccyx)$/i'] },
  'spinal column': { to: ['/^(Atlas \\(C1\\)|Axis \\(C2\\)|Vertebra [CTL]\\d+|Sacrum|Coccyx)$/i'] },
  'vertebral column': { to: ['/^(Atlas \\(C1\\)|Axis \\(C2\\)|Vertebra [CTL]\\d+|Sacrum|Coccyx)$/i'] },
  backbone: { to: ['/^(Atlas \\(C1\\)|Axis \\(C2\\)|Vertebra [CTL]\\d+|Sacrum|Coccyx)$/i'] },
  vertebrae: { to: ['/^(Atlas \\(C1\\)|Axis \\(C2\\)|Vertebra [CTL]\\d+)$/i'] },
  vertebra: { to: ['/^(Atlas \\(C1\\)|Axis \\(C2\\)|Vertebra [CTL]\\d+)$/i'] },
  'cervical vertebrae': { to: ['/^(Atlas \\(C1\\)|Axis \\(C2\\)|Vertebra C\\d+)$/i'] },
  'thoracic vertebrae': { to: ['/^Vertebra T\\d+$/i'] },
  'lumbar vertebrae': { to: ['/^Vertebra L\\d+$/i'] },
  skull: { to: ['/^(Frontal|Parietal|Occipital|Nasal|Temporal|Sphenoid|Ethmoid|Zygomatic|Lacrimal|Palatine) bone$|^Maxilla$|^Mandible$|^Vomer$/i'] },
  cranium: { to: ['/^(Frontal|Parietal|Occipital|Temporal|Sphenoid|Ethmoid) bone$/i'] },
  'finger bones': { to: ['/phalanx of .* finger of hand/i'] },
  'toe bones': { to: ['/phalanx of .* finger of foot/i'] },
  teeth: { to: ['/(tooth|premolar|molar|incisor|canine)/i'] },
  tooth: { to: ['/(tooth|premolar|molar|incisor|canine)/i'] },
  menisci: { to: ['/meniscus/i'] },
  'intervertebral discs': { to: ['/^Intervertebral disc/i'] },
  'spinal discs': { to: ['/^Intervertebral disc/i'] },

  // ---------------------------------------------------------------- muscular (everyday gym/clinical names)
  quadriceps: { to: ['/^Rectus femoris muscle$/i', '/^Vastus (lateralis|medialis|intermedius) muscle$/i'] },
  quads: { to: ['/^Rectus femoris muscle$/i', '/^Vastus (lateralis|medialis|intermedius) muscle$/i'] },
  hamstrings: { to: ['/^Semitendinosus muscle$/i', '/^Semimembranosus muscle$/i', '/biceps femoris/i'] },
  hamstring: { to: ['/^Semitendinosus muscle$/i', '/^Semimembranosus muscle$/i', '/biceps femoris/i'] },
  'rotator cuff': { to: ['/^Supraspinatus muscle$/i', '/^Infraspinatus muscle$/i', '/^Teres minor muscle$/i', '/^Subscapularis muscle$/i'] },
  'calf muscles': { to: ['/gastrocnemius$/i', '/^Soleus muscle$/i'] },
  calves: { to: ['/gastrocnemius$/i', '/^Soleus muscle$/i'] },
  'calf muscle': { to: ['/gastrocnemius$/i', '/^Soleus muscle$/i'] },
  'achilles tendon': { to: ['/^Calcaneal tendon$/i'] },
  'heel tendon': { to: ['/^Calcaneal tendon$/i'] },
  glutes: { to: ['/^Gluteus (maximus|medius|minimus) muscle$/i'] },
  'gluteal muscles': { to: ['/^Gluteus (maximus|medius|minimus) muscle$/i'] },
  'butt muscles': { to: ['/^Gluteus (maximus|medius|minimus) muscle$/i'] },
  pecs: { to: ['/^Pectoralis (major|minor) muscle$/i', '/pectoralis major muscle$/i'] },
  'chest muscles': { to: ['/^Pectoralis (major|minor) muscle$/i', '/pectoralis major muscle$/i'] },
  lats: { to: ['/^Latissimus dorsi muscle$/i'] },
  'latissimus dorsi': { to: ['/^Latissimus dorsi muscle$/i'] },
  delts: { to: ['/deltoid muscle$/i'] },
  traps: { to: ['/trapezius muscle$/i'] },
  abdominals: { to: ['/^Rectus abdominis muscle$/i', '/abdominal oblique muscle$/i', '/^Transversus abdominis muscle$/i'] },
  abs: { to: ['/^Rectus abdominis muscle$/i', '/abdominal oblique muscle$/i', '/^Transversus abdominis muscle$/i'] },
  'six pack': { to: ['/^Rectus abdominis muscle$/i'] },
  'core muscles': { to: ['/^Rectus abdominis muscle$/i', '/abdominal oblique muscle$/i', '/^Transversus abdominis muscle$/i', '/^Diaphragm$/i'] },
  iliopsoas: { to: ['/^Psoas major$/i', '/^Iliacus muscle$/i'] },
  'jaw muscles': { to: ['/part of masseter$/i', '/^Temporalis muscle$/i', '/pterygoid muscle$/i'] },
};

/**
 * Structures people will ask about that the atlas does NOT contain. The AI is
 * told this so it narrates them honestly instead of inventing a focus target.
 * tests/director.test.mjs verifies each term still resolves to nothing; when you
 * add the mesh later, the test tells you to delete the line here.
 */
export const NOT_MODELLED = [
  'the whole cerebellum and named cerebral lobes (the brain is modelled as individual gyri, nuclei and a few cerebellar parts such as the tonsil and lingula)',
  'spleen, thymus, rectum, ileum, caecum',
  'female reproductive organs (uterus, ovaries)',
  'lymph nodes and lymphatic vessels',
  'cardiac conduction system (SA node, AV node)',
  'anterior leaflets of the mitral and tricuspid valves',
];

/** Plain terms to probe in tests / debugging (keys of NOT_MODELLED above). */
export const NOT_MODELLED_PROBES = [
  'spleen', 'thymus', 'rectum', 'ileum', 'caecum', 'uterus', 'ovary',
  'cerebellum', 'sinoatrial node', 'lymph node',
];
