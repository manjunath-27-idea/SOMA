import * as THREE from 'three';

// Re-exported from lib/meshName.js so every layer uses ONE implementation.
export { canonicalMeshKey } from './lib/meshName.js';

// Known generic template strings repeated across datasets (used to avoid presenting boilerplate as unique clinical data)
const GENERIC_TEMPLATE_FRAGMENTS = [
  'carries blood to facilitate gas, nutrient, and waste exchange',
  'evaluated for vascular pathology, stenosis, thrombosis, or aneurysm',
  'transmits neural signals, sensory input, or autonomic regulation',
  'evaluated for neural compression, neuropathy, or sensory/motor deficits',
  'provides structural support, leverage, or joint articulation',
  'evaluated for fracture, osteoarthritis, degeneration, or trauma',
  'supports anatomical structure and physiological function',
  'evaluated for physical health, trauma, or clinical deficits'
];

export function isGenericTemplateText(text = '') {
  if (!text) return true;
  const lower = text.toLowerCase();
  return GENERIC_TEMPLATE_FRAGMENTS.some((frag) => lower.includes(frag));
}

// Comprehensive Phonics A-Z & Speech Sound Biomechanical Viseme Profiles
export const PHONICS_A_TO_Z = {
  A: { name: 'A /æ/ (Apple)', angle: 6.8, protrusion: 0.0005, category: 'Open Vowel' },
  B: { name: 'B /b/ (Bat)', angle: 0.2, protrusion: 0.0, category: 'Bilabial Stop' },
  C: { name: 'C /k/ (Cat)', angle: 2.4, protrusion: 0.0, category: 'Velar Plosive' },
  D: { name: 'D /d/ (Dog)', angle: 1.8, protrusion: 0.0002, category: 'Alveolar Stop' },
  E: { name: 'E /e/ (Egg)', angle: 4.2, protrusion: 0.0003, category: 'Front Vowel' },
  F: { name: 'F /f/ (Fish)', angle: 1.2, protrusion: -0.0008, category: 'Labiodental' },
  G: { name: 'G /g/ (Goat)', angle: 2.6, protrusion: 0.0, category: 'Velar Stop' },
  H: { name: 'H /h/ (Hat)', angle: 3.5, protrusion: 0.0, category: 'Glottal Fricative' },
  I: { name: 'I /ɪ/ (Igloo)', angle: 2.2, protrusion: 0.0002, category: 'Close Vowel' },
  J: { name: 'J /dʒ/ (Jug)', angle: 2.8, protrusion: 0.0006, category: 'Postalveolar Affricate' },
  K: { name: 'K /k/ (Kite)', angle: 2.4, protrusion: 0.0, category: 'Velar Stop' },
  L: { name: 'L /l/ (Lion)', angle: 2.6, protrusion: 0.0002, category: 'Alveolar Lateral' },
  M: { name: 'M /m/ (Monkey)', angle: 0.1, protrusion: 0.0, category: 'Bilabial Nasal' },
  N: { name: 'N /n/ (Nest)', angle: 1.6, protrusion: 0.0002, category: 'Alveolar Nasal' },
  O: { name: 'O /ɒ/ (Orange)', angle: 5.4, protrusion: 0.0008, category: 'Rounded Open Vowel' },
  P: { name: 'P /p/ (Pig)', angle: 0.2, protrusion: 0.0, category: 'Bilabial Plosive' },
  Q: { name: 'Q /kw/ (Queen)', angle: 3.8, protrusion: 0.0006, category: 'Labialized Velar' },
  R: { name: 'R /r/ (Rabbit)', angle: 3.2, protrusion: 0.0004, category: 'Alveolar Approximant' },
  S: { name: 'S /s/ (Sun)', angle: 1.2, protrusion: 0.0002, category: 'Alveolar Sibilant' },
  T: { name: 'T /t/ (Tiger)', angle: 1.6, protrusion: 0.0002, category: 'Alveolar Plosive' },
  U: { name: 'U /ʌ/ (Umbrella)', angle: 4.6, protrusion: 0.0004, category: 'Mid Vowel' },
  V: { name: 'V /v/ (Van)', angle: 1.2, protrusion: -0.0008, category: 'Labiodental' },
  W: { name: 'W /w/ (Watch)', angle: 3.0, protrusion: 0.0008, category: 'Labio-velar' },
  X: { name: 'X /ks/ (Box)', angle: 2.2, protrusion: 0.0002, category: 'Compound Fricative' },
  Y: { name: 'Y /j/ (Yellow)', angle: 2.8, protrusion: 0.0004, category: 'Palatal Approximant' },
  Z: { name: 'Z /z/ (Zebra)', angle: 1.2, protrusion: 0.0002, category: 'Voiced Sibilant' },
  TH: { name: 'TH /θ/ (Thumb)', angle: 1.5, protrusion: 0.0005, category: 'Dental Fricative' },
  CH: { name: 'CH /tʃ/ (Chair)', angle: 2.6, protrusion: 0.0006, category: 'Affricate' },
  SH: { name: 'SH /ʃ/ (Ship)', angle: 2.2, protrusion: 0.0006, category: 'Postalveolar' }
};

export function getNervousMeshSubsystem(meshName) {
  const n = (meshName || '').toLowerCase();

  if (
    n.includes('cornea') || n.includes('iris') || n.includes('pupil') || n.includes('lens') ||
    n.includes('retina') || n.includes('sclera') || n.includes('vitreous') || n.includes('zonular') ||
    n.includes('eyeball') || n.includes('cochlea') || n.includes('vestibular') || n.includes('tympan') ||
    n.includes('semicircular') || n.includes('labyrinth') || n.includes('lacrimal') || n.includes('canaliculus') ||
    n.includes('vestibule') || n.includes('auditory tube')
  ) {
    return 'specialSenses';
  }

  if (
    n.includes('sympathetic') || n.includes('splanchnic') || n.includes('ganglia of sympathetic') ||
    n.includes('sympathetic trunk') || n.includes('parasympathetic')
  ) {
    return 'autonomic';
  }

  if (
    n.includes('cranial') || n.includes('olfactory nerve') || n.includes('olfactory bulb') || n.includes('olfactory tract') || n.includes('optic') ||
    n.includes('oculomotor') || n.includes('trochlear') || n.includes('trigeminal') || n.includes('abducens') ||
    n.includes('facial nerve') || n.includes('vestibulocochlear') || n.includes('glossopharyngeal') ||
    n.includes('vagus') || n.includes('accessory nerve') || n.includes('hypoglossal') ||
    n.includes('mandibular nerve') || n.includes('maxillary nerve') || n.includes('ophthalmic nerve') ||
    n.includes('buccal nerve') || n.includes('mental nerve') || n.includes('mylohyoid') ||
    n.includes('inferior alveolar nerve') || n.includes('lingual nerve') ||
    n.includes('nucleus of') || n.includes('nuclei') || n.includes('chorda tympani') ||
    n.includes('salivatory nucleus') || n.includes('nucleus ambiguus')
  ) {
    return 'cranialNerves';
  }

  if (
    n.includes('spinal cord') || n.includes('conus medullaris') || n.includes('cauda equina') ||
    n.includes('filum terminale') || n.includes('ventricle') || n.includes('aqueduct') ||
    n.includes('choroid plexus') || n.includes('central canal') || n.includes('spinal dura') ||
    n.includes('tract') || n.includes('fasciculus') || n.includes('spinal ganglion') ||
    n.includes('root of spinal nerve') || n.includes('intermediolateral nucleus') ||
    n.includes('intermediomedial nucleus') || n.includes('lateral intermediate substance') ||
    n.includes('nucleus proprius') || n.includes('spinal reticular process')
  ) {
    return 'spinalCord';
  }

  if (
    n.includes('plexus') || n.includes('cervical nerve') || n.includes('thoracic nerve') ||
    n.includes('lumbar nerve') || n.includes('sacral nerve') || n.includes('coccygeal') ||
    n.includes('sciatic') || n.includes('femoral') || n.includes('radial') || n.includes('ulnar') ||
    n.includes('median') || n.includes('phrenic') || n.includes('tibial') || n.includes('fibular') ||
    n.includes('peroneal') || n.includes('intercostal') || n.includes('obturator') ||
    n.includes('ilio') || n.includes('genitofemoral') || n.includes('saphenous') ||
    n.includes('cutaneous') || n.includes('muscular branch') || n.includes('palmar') ||
    n.includes('digital branch') || n.includes('plantar') || n.includes('sural') ||
    n.includes('gluteal') || n.includes('pudendal') || n.includes('axillary') || n.includes('suprascapular') ||
    n.includes('pectoral nerve') || n.includes('subscapular nerve') || n.includes('thoracodorsal') ||
    n.includes('interosseous nerve') || n.includes('dorsal scapular') || n.includes('subclavian nerve') ||
    n.includes('piriformis') || n.includes('quadratus femoris') || n.includes('nerve')
  ) {
    return 'peripheralNerves';
  }

  return 'brain';
}

export function getMuscularGroup(meshName = '') {
  const n = (meshName || '').toLowerCase().replace(/[_.]/g, ' ');
  if (
    n.includes('rectus muscle') || n.includes('oblique muscle') || n.includes('tarsus') ||
    n.includes('orbicularis') || n.includes('frontalis') || n.includes('occipitalis') ||
    n.includes('temporalis') || n.includes('temporoparietalis') || n.includes('masseter') ||
    n.includes('pterygoid') || n.includes('nasalis') || n.includes('zygomaticus') ||
    n.includes('buccinator') || n.includes('mentalis') || n.includes('auricularis') ||
    n.includes('levator palpebrae') || n.includes('depressor') || n.includes('platysma') ||
    n.includes('sternocleidomastoid') || n.includes('digastric') || n.includes('mylohyoid') ||
    n.includes('geniohyoid') || n.includes('stylohyoid') || n.includes('sternohyoid') ||
    n.includes('thyrohyoid') || n.includes('cricothyroid') || n.includes('pharyngeus') ||
    n.includes('palatopharyngeus') || n.includes('tongue') || n.includes('genioglossus') ||
    n.includes('hyoglossus') || n.includes('styloglossus') || n.includes('scalene') ||
    n.includes('splenius capitis') || n.includes('splenius cervicis') || n.includes('longus colli') ||
    n.includes('longus capitis') || n.includes('epicranial') || n.includes('trochlea') ||
    n.includes('tendinous ring')
  ) {
    return 'Head & Neck';
  }

  if (
    n.includes('pectoralis') || n.includes('subclavius') || n.includes('serratus') ||
    n.includes('intercostal') || n.includes('diaphragm') || n.includes('transversus thoracis') ||
    n.includes('levatores costarum') || n.includes('abdominis') || n.includes('transversus abdominis') ||
    n.includes('pyramidalis') || n.includes('quadratus lumborum') || n.includes('trapezius') ||
    n.includes('latissimus dorsi') || n.includes('rhomboid') || n.includes('levator scapulae') ||
    n.includes('erector spinae') || n.includes('iliocostalis') || n.includes('longissimus') ||
    n.includes('spinalis') || n.includes('multifidus') || n.includes('rotatores') ||
    n.includes('interspinales') || n.includes('intertransversarii') || n.includes('coccygeus') ||
    n.includes('levator ani') || n.includes('perineal') || n.includes('sphincter') ||
    n.includes('psoas') || n.includes('iliacus')
  ) {
    return 'Chest, Abdomen & Spine';
  }

  if (
    n.includes('deltoid') || n.includes('supraspinatus') || n.includes('infraspinatus') ||
    n.includes('teres') || n.includes('subscapularis') || n.includes('coracobrachialis') ||
    n.includes('biceps brachii') || n.includes('brachialis') || n.includes('triceps brachii') ||
    n.includes('anconeus') || n.includes('pronator') || n.includes('supinator') ||
    n.includes('brachioradialis') || n.includes('flexor carpi') || n.includes('extensor carpi') ||
    n.includes('palmaris') || n.includes('flexor digitorum') || n.includes('extensor digitorum') ||
    n.includes('flexor pollicis') || n.includes('extensor pollicis') || n.includes('abductor pollicis') ||
    n.includes('adductor pollicis') || n.includes('lumbrical') || n.includes('interossei') ||
    n.includes('thenar') || n.includes('hypothenar') || n.includes('palmar') ||
    n.includes('abductor digiti minimi') || n.includes('flexor digiti minimi') || n.includes('opponens')
  ) {
    return 'Upper Extremity (Shoulder, Arm, Hand)';
  }

  return 'Lower Extremity (Hip, Thigh, Leg, Foot)';
}

export function getVisceralMeshSubsystem(meshName, object = null) {
  let combinedNames = [meshName || ''];
  if (object) {
    let p = object.parent;
    while (p && p.name && p.name !== 'Scene' && p.name !== 'Scene001') {
      combinedNames.push(p.name);
      p = p.parent;
    }
  }
  const n = combinedNames.join(' ').toLowerCase().replace(/[_.]/g, ' ');

  if (
    n.includes('lung') || n.includes('bronch') || n.includes('trachea') || n.includes('larynx') ||
    n.includes('epiglott') || n.includes('cricoid') || n.includes('thyroid cartilage') ||
    n.includes('arytenoid') || n.includes('vocal') || n.includes('pleura') || n.includes('carina') ||
    n.includes('respiratory') || n.includes('alveol') || n.includes('nasal cavity') ||
    n.includes('nasopharynx')
  ) {
    return 'respiratory';
  }

  if (
    n.includes('thyroid gland') || n.includes('parathyroid') || n.includes('thymus') ||
    n.includes('suprarenal') || n.includes('adrenal') || n.includes('hypophysis') ||
    n.includes('pineal') || n.includes('islet')
  ) {
    return 'endocrine';
  }

  if (
    n.includes('kidney') || (n.includes('renal') && !n.includes('suprarenal')) || n.includes('ureter') ||
    (n.includes('bladder') && !n.includes('gall')) || n.includes('urethra') || n.includes('calyx') ||
    n.includes('nephron') || n.includes('urinary')
  ) {
    return 'urinary';
  }

  if (
    n.includes('testis') || n.includes('testes') || n.includes('epididym') || n.includes('prostate') ||
    n.includes('seminal') || n.includes('ductus') || n.includes('deferens') || n.includes('vas deferens') ||
    n.includes('ejaculatory') || n.includes('penis') || n.includes('scrotum') || n.includes('ovary') ||
    n.includes('ovaries') || n.includes('uterine') || n.includes('uterus') || n.includes('fallopian') ||
    n.includes('vagina') || n.includes('vulva') || n.includes('bulbourethral') || n.includes('spermatic') ||
    n.includes('genital')
  ) {
    return 'reproductive';
  }

  return 'digestive';
}

export function getLayerExplosionOffset(meshName, object = null) {
  if (!meshName) return null;
  const n = meshName.toLowerCase().replace(/[_.]/g, ' ');

  if (n.includes('cornea')) return new THREE.Vector3(0, 0, 0.35);
  if (n.includes('anterior chamber') || n.includes('anterior segment')) return new THREE.Vector3(0, 0, 0.30);
  if (n.includes('iris') || n.includes('pupil')) return new THREE.Vector3(0, 0, 0.25);
  if (n.includes('lens')) return new THREE.Vector3(0, 0, 0.20);
  if (n.includes('zonular') || n.includes('ciliary')) return new THREE.Vector3(0, 0, 0.15);
  if (n.includes('vitreous')) return new THREE.Vector3(0, 0, 0.10);
  if (n.includes('retina')) return new THREE.Vector3(0, 0, 0.06);
  if (n.includes('posterior segment') || n.includes('choroid')) return new THREE.Vector3(0, 0, 0.03);
  if (n.includes('sclera') || n.includes('eyeball')) return new THREE.Vector3(0, 0, 0.01);
  if (n.includes('suspend') || n.includes('lacrimal') || n.includes('canaliculus')) return new THREE.Vector3(0, 0.01, 0.01);

  const isBrainRegion =
    n.includes('cerebr') || n.includes('cortex') || n.includes('lobe') || n.includes('gyrus') ||
    n.includes('sulcus') || n.includes('ventricle') || n.includes('thalam') || n.includes('hypothalam') ||
    n.includes('epithalam') || n.includes('caudate') || n.includes('putamen') || n.includes('pallidus') ||
    n.includes('striatum') || n.includes('capsule') || n.includes('claustrum') || n.includes('substantia') ||
    n.includes('hippocamp') || n.includes('amygdal') || n.includes('fornix') || n.includes('callosum') ||
    n.includes('cingulat') || n.includes('commissur') || n.includes('cerebell') || n.includes('vermis') ||
    n.includes('floccul') || n.includes('tonsil of cerebell') || n.includes('culmen') || n.includes('declive') ||
    n.includes('folium') || n.includes('tuber') || n.includes('pyramis') || n.includes('uvula') ||
    n.includes('nodule') || n.includes('semilunar') || n.includes('quadrangular') || n.includes('biventral') ||
    n.includes('gracile lobule') || n.includes('central lobule') || n.includes('pons') || n.includes('medulla') ||
    n.includes('midbrain') || n.includes('olive') || n.includes('colliculus') || n.includes('peduncle') ||
    n.includes('falx') || n.includes('dura') || n.includes('tentorium') || n.includes('lat fis') ||
    n.includes('habenula') || n.includes('mamillary') || n.includes('septal');

  if (isBrainRegion) {
    let posX = 0;
    if (object && object.position) {
      posX = object.position.x;
    }
    const isLeft = n.endsWith('l') || n.includes(' l ') || n.includes('left') || n.endsWith(' 1') || posX > 0.005;
    const isRight = n.endsWith('r') || n.includes(' r ') || n.includes('right') || (!n.endsWith(' 1') && posX < -0.005);
    const sideSign = isLeft ? 1.0 : (isRight ? -1.0 : 0.0);

    if (n.includes('falx') || n.includes('dura') || n.includes('tentorium')) {
      return new THREE.Vector3(0, 0.22, 0.02);
    }
    if (
      n.includes('cerebell') || n.includes('vermis') || n.includes('floccul') ||
      n.includes('culmen') || n.includes('declive') || n.includes('folium') ||
      n.includes('tuber') || n.includes('pyramis') || n.includes('uvula') ||
      n.includes('nodule') || n.includes('semilunar') || n.includes('quadrangular') ||
      n.includes('biventral') || n.includes('gracile lobule') || n.includes('central lobule')
    ) {
      return new THREE.Vector3(sideSign * 0.08, -0.08, -0.16);
    }
    if (n.includes('ventricle') || n.includes('choroid plexus') || n.includes('aqueduct')) {
      return new THREE.Vector3(sideSign * 0.04, 0.06, 0.10);
    }
    if (n.includes('corpus callosum') || n.includes('fornix') || n.includes('cingulat') || n.includes('septum pellucidum') || n.includes('commissur')) {
      return new THREE.Vector3(sideSign * 0.05, 0.12, 0.02);
    }
    if (
      n.includes('thalam') || n.includes('hypothalam') || n.includes('epithalam') ||
      n.includes('caudate') || n.includes('putamen') || n.includes('pallidus') ||
      n.includes('lentiform') || n.includes('claustrum') || n.includes('internal capsule') ||
      n.includes('external capsule') || n.includes('stria terminalis') || n.includes('hippocamp') ||
      n.includes('amygdal') || n.includes('dentate gyrus') || n.includes('parahippocampal') ||
      n.includes('mamillary') || n.includes('habenula') || n.includes('subthalam')
    ) {
      return new THREE.Vector3(sideSign * 0.07, 0.03, 0.02);
    }
    if (
      n.includes('pons') || n.includes('medulla') || n.includes('midbrain') ||
      n.includes('olive') || n.includes('pyramid') || n.includes('colliculus') ||
      n.includes('peduncle') || n.includes('interpeduncular') || n.includes('crus cerebri') ||
      n.includes('nerve') || n.includes('nucleus') || n.includes('tract') ||
      n.includes('chiasm') || n.includes('ganglion')
    ) {
      return new THREE.Vector3(sideSign * 0.03, -0.04, -0.02);
    }
    if (sideSign !== 0) {
      return new THREE.Vector3(sideSign * 0.22, 0.05, 0.04);
    }
    return new THREE.Vector3(0, 0.15, 0.05);
  }

  return null;
}
