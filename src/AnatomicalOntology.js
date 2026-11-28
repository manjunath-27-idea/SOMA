import * as THREE from 'three';
import { anatomyData } from './AnatomyData';
import { skeletonAnatomyData } from './SkeletonAnatomyData';
import { cardioAnatomyData } from './CardioAnatomyData';
import { heartAnatomyData } from './HeartAnatomyData';
import { nervousAnatomyData } from './NervousAnatomyData';
import { visceralAnatomyData } from './VisceralAnatomyData';
import { muscularAnatomyData } from './MuscularAnatomyData';
import { muscularInsertionsData } from './MuscularInsertionsData';

/**
 * Multi-tier Nested System Tree & Scene Graph Metadata Ontology
 * Structure: System -> Region -> Organ -> Sub-structure
 * AI Role: Data Architect & Medical Ontologist
 */

export class AnatomicalNode {
  constructor({ id, name, system, region, organ, latinName = '', parentOrganId = null }) {
    this.id = id;
    this.name = name || id;
    this.system = system || 'General';
    this.region = region || 'General';
    this.organ = organ || name || id;
    this.latinName = latinName;
    this.parentOrganId = parentOrganId;
    this.children = [];
  }

  addChild(childNode) {
    childNode.parentOrganId = this.id;
    this.children.push(childNode);
  }
}

// Global Fast-Lookup Indexed Dictionary Map<OrganId, ObjectNode> for O(1) querying
export const anatomicalOntologyMap = new Map();

// Root System Nodes
export const systemTree = {
  Cardiovascular: new AnatomicalNode({ id: 'Cardiovascular', name: 'Cardiovascular System', system: 'Cardiovascular', latinName: 'Systema cardiovasculare' }),
  Skeletal: new AnatomicalNode({ id: 'Skeletal', name: 'Skeletal System', system: 'Skeletal', latinName: 'Systema skeletale' }),
  Nervous: new AnatomicalNode({ id: 'Nervous', name: 'Nervous System', system: 'Nervous', latinName: 'Systema nervosum' }),
  Visceral: new AnatomicalNode({ id: 'Visceral', name: 'Visceral System', system: 'Visceral', latinName: 'Systema viscerale' }),
  Muscular: new AnatomicalNode({ id: 'Muscular', name: 'Muscular System', system: 'Muscular', latinName: 'Systema musculare' }),
  General: new AnatomicalNode({ id: 'General', name: 'General Anatomy', system: 'General', latinName: 'Anatomia generalis' })
};

// Common Latin name dictionary mapping
const LATIN_NAME_DICTIONARY = {
  heart: 'Cor',
  brain: 'Encephalon',
  femur: 'Os femoris',
  skull: 'Cranium',
  spine: 'Columna vertebralis',
  liver: 'Hepar',
  lung: 'Pulmo',
  kidney: 'Ren',
  stomach: 'Gaster',
  aorta: 'Aorta',
  atrium: 'Atrium cordis',
  ventricle: 'Ventriculus cordis',
  myocardium: 'Myocardium',
  clavicle: 'Clavicula',
  scapula: 'Scapula',
  humerus: 'Humerus',
  radius: 'Radius',
  ulna: 'Ulna',
  tibia: 'Tibia',
  fibula: 'Fibula',
  patella: 'Patella',
  mandible: 'Mandibula',
  maxilla: 'Maxilla',
  temporal: 'Os temporale',
  frontal: 'Os frontale',
  parietal: 'Os parietale',
  occipital: 'Os occipitale'
};

function inferLatinName(name) {
  if (!name) return 'Anatomia';
  const lower = name.toLowerCase();
  for (const [key, latin] of Object.entries(LATIN_NAME_DICTIONARY)) {
    if (lower.includes(key)) return latin;
  }
  return 'Anatomia humana';
}

/**
 * Builds the O(1) indexed ontology dictionary map from anatomy datasets.
 */
export function buildAnatomicalOntologyIndex() {
  if (anatomicalOntologyMap.size > 0) return anatomicalOntologyMap;

  // Add system roots
  Object.values(systemTree).forEach(sysNode => {
    anatomicalOntologyMap.set(sysNode.id, sysNode);
  });

  const datasets = [
    { data: anatomyData, defaultSys: 'General' },
    { data: skeletonAnatomyData, defaultSys: 'Skeletal' },
    { data: cardioAnatomyData, defaultSys: 'Cardiovascular' },
    { data: heartAnatomyData, defaultSys: 'Cardiovascular' },
    { data: nervousAnatomyData, defaultSys: 'Nervous' },
    { data: visceralAnatomyData, defaultSys: 'Visceral' },
    { data: muscularAnatomyData, defaultSys: 'Muscular' },
    { data: muscularInsertionsData, defaultSys: 'Muscular' }
  ];

  datasets.forEach(({ data, defaultSys }) => {
    Object.entries(data).forEach(([key, record]) => {
      if (anatomicalOntologyMap.has(key)) return;

      const parts = key.split('.');
      const regionName = parts[0] || 'General';
      const organName = parts[1] || record.name || key;

      const sysName = record.system || defaultSys;
      const sysRoot = systemTree[sysName] || systemTree.General;

      const node = new AnatomicalNode({
        id: key,
        name: record.name || organName,
        system: sysName,
        region: regionName,
        organ: organName,
        latinName: inferLatinName(record.name || key),
        parentOrganId: sysRoot.id
      });

      sysRoot.addChild(node);
      anatomicalOntologyMap.set(key, node);
      
      // Also index by normalized key for fast case-insensitive O(1) query lookup
      const cleanKey = key.toLowerCase().trim();
      if (!anatomicalOntologyMap.has(cleanKey)) {
        anatomicalOntologyMap.set(cleanKey, node);
      }
    });
  });

  console.log(`[DataArchitect] O(1) Anatomical Ontology Index initialized with ${anatomicalOntologyMap.size} nodes.`);
  return anatomicalOntologyMap;
}

// Build index immediately on module import
buildAnatomicalOntologyIndex();

/**
 * O(1) Fast-Lookup query function for organ node metadata.
 * @param {string} organId 
 * @returns {AnatomicalNode | null}
 */
export function getOrganNode(organId) {
  if (!organId) return null;
  const exact = anatomicalOntologyMap.get(organId);
  if (exact) return exact;
  const lower = organId.toLowerCase().trim();
  return anatomicalOntologyMap.get(lower) || null;
}

/**
 * Recursive traversal utility to execute callbacks on any branch of the hierarchy.
 * @param {AnatomicalNode} node 
 * @param {Function} callback 
 */
export function traverseOntologyBranch(node, callback) {
  if (!node) return;
  callback(node);
  if (node.children && node.children.length > 0) {
    node.children.forEach(child => traverseOntologyBranch(child, callback));
  }
}

/**
 * Toggles visibility for a specific branch in the Three.js scene graph.
 * @param {THREE.Object3D} sceneGraphRoot 
 * @param {string} branchId 
 * @param {boolean} visible 
 */
export function toggleBranchVisibility(sceneGraphRoot, branchId, visible) {
  if (!sceneGraphRoot || !branchId) return;

  const targetNode = getOrganNode(branchId);
  const targetIds = new Set();

  if (targetNode) {
    traverseOntologyBranch(targetNode, n => targetIds.add(n.id));
  } else {
    targetIds.add(branchId);
  }

  sceneGraphRoot.traverse(child => {
    if (child.isMesh && child.name && (targetIds.has(child.name) || targetIds.has(child.name.toLowerCase()))) {
      child.visible = visible;
    }
  });
}

/**
 * Computes center-of-gravity centroid for any branch of the 3D hierarchy without mutating local origin offsets.
 * @param {THREE.Object3D} sceneGraphRoot 
 * @param {Array<string>} meshNames 
 * @returns {THREE.Vector3} Centroid vector
 */
export function computeBranchCentroid(sceneGraphRoot, meshNames = []) {
  const centroid = new THREE.Vector3(0, 0, 0);
  if (!sceneGraphRoot) return centroid;

  const box = new THREE.Box3();
  let count = 0;

  const nameSet = new Set(meshNames.map(n => n.toLowerCase().trim()));

  sceneGraphRoot.traverse(child => {
    if (child.isMesh && child.name) {
      const match = meshNames.length === 0 || nameSet.has(child.name.toLowerCase().trim());
      if (match) {
        const meshBox = new THREE.Box3().setFromObject(child);
        if (count === 0) {
          box.copy(meshBox);
        } else {
          box.union(meshBox);
        }
        count++;
      }
    }
  });

  if (count > 0) {
    box.getCenter(centroid);
  }

  return centroid;
}
