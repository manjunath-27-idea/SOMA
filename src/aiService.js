/**
 * AI tutor service. All model calls go through the Puter.js SDK (keyless);
 * SOMA no longer talks to Gemini/OpenAI/Anthropic APIs directly.
 */
import { create, insertMultiple, search } from '@orama/orama';

const BASE_URL = import.meta.env.BASE_URL || '/';
const NON_ANATOMY_INDEX_KEYS = new Set([
  'translations',
  'obj_list',
  'sheet_input',
  'sheet_output',
  'text_list'
]);

// Helper to sanitize and extract highlight & animation command tags from the AI text response
export function parseAiResponse(text) {
  if (!text) return { text: '', highlight: null, animation: null, commands: [] };

  const highlightRegex = /\[highlight:\s*([^\]]+)\]/gi;
  const animateRegex = /\[animate:\s*([^\]]+)\]/gi;

  let match;
  let activeHighlight = null;
  let activeAnimation = null;
  const commands = [];

  while ((match = highlightRegex.exec(text)) !== null) {
    activeHighlight = match[1].trim();
    commands.push({ type: 'highlight', value: activeHighlight });
  }

  while ((match = animateRegex.exec(text)) !== null) {
    activeAnimation = match[1].trim();
    commands.push({ type: 'animate', value: activeAnimation });
  }

  const cleanedText = text
    .replace(/\[highlight:\s*([^\]]+)\]/gi, '**$1**')
    .replace(/\[animate:\s*([^\]]+)\]/gi, '')
    .trim();

  return {
    text: cleanedText,
    highlight: activeHighlight,
    animation: activeAnimation,
    commands
  };
}

let fileIndexCache = null;
let oramaDb = null;
let oramaInitPromise = null;
let anatomicalKeywords = null;

function compileKeywords(index) {
  const keywords = new Set();
  const blacklist = new Set([
    'left', 'right', 'head', 'arm', 'leg', 'back', 'neck', 'hand', 'foot', 'body', 'chest', 
    'skin', 'bone', 'muscle', 'joint', 'ligament', 'vessel', 'artery', 'vein', 'nerve', 
    'cartilage', 'disc', 'atrium', 'ventricle', 'arch', 'sinus', 'tract', 'lobe', 'organ', 
    'tissue', 'tendon', 'system', 'part', 'region', 'area', 'upper', 'lower', 'medial', 
    'lateral', 'anterior', 'posterior', 'superior', 'inferior', 'internal', 'external',
    'deep', 'superficial', 'proximal', 'distal', 'middle'
  ]);

  Object.keys(index).forEach(key => {
    let clean = key.toLowerCase().trim();
    clean = clean.replace(/^(head|arm|leg|neck|back|chest|abdomen|pelvis|cardio|nervous|visceral|skeleton|heart|muscular)[._\s]?/i, '');
    clean = clean.replace(/[._\s][lr](\b|[._\s]|$)/i, '');
    clean = clean.replace(/\b(bone|region|muscle|joint|ligament|vessel|artery|vein|nerve|cartilage|disc|atrium|ventricle|arch|sinus|tract|lobe|organ|tissue|tendon|canine|incisor|molar|premolar|tooth|teeth|concha|process)[lr]$/i, '$1');
    clean = clean.replace(/[._\s]?\d+[._\s\d]*$/, '');

    const parts = clean.split(/[._\s()]+/);
    parts.forEach(part => {
      if (part.length > 2 && !blacklist.has(part)) {
        keywords.add(part);
      }
    });
  });
  return keywords;
}

async function loadFileIndex() {
  if (fileIndexCache) return fileIndexCache;
  try {
    const response = await fetch(`${BASE_URL}extracted_texts/file_index.json`);
    if (response.ok) {
      const rawIndex = await response.json();
      const filtered = {};
      for (const [key, path] of Object.entries(rawIndex)) {
        if (!NON_ANATOMY_INDEX_KEYS.has(key.toLowerCase())) {
          filtered[key] = path;
        }
      }
      fileIndexCache = filtered;
      return fileIndexCache;
    }
  } catch (err) {
    console.error('Failed to load anatomical file index:', err);
  }
  return null;
}

async function initOrama(index) {
  if (oramaDb) return oramaDb;
  // Share one initialisation between concurrent callers. The old loop waited
  // for `oramaDb` forever, so a single failure (offline, bad file index)
  // wedged every later RAG request instead of degrading to no context.
  if (oramaInitPromise) return oramaInitPromise;

  oramaInitPromise = (async () => {
    try {
      const db = await create({
        schema: {
          key: 'string',
          path: 'string',
          displayName: 'string'
        }
      });

      const entries = Object.entries(index).map(([key, path]) => ({
        key,
        path,
        displayName: key.replace(/_/g, ' ')
      }));

      await insertMultiple(db, entries);

      oramaDb = db;
      console.log(`SOMA: Orama search engine initialized with ${entries.length} terms.`);
      return oramaDb;
    } catch (err) {
      console.error("SOMA: Failed to initialize Orama database:", err);
      return null;
    } finally {
      oramaInitPromise = null;
    }
  })();

  return oramaInitPromise;
}

// Simple TF-IDF / keyword density score for context paragraph sharding
function scoreParagraph(pText, query) {
  if (!query) return 0;
  // Clean query and tokenize into search terms
  const terms = query.toLowerCase()
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 2); // Only match terms with length > 2

  let score = 0;
  const pLower = pText.toLowerCase();
  for (const term of terms) {
    if (pLower.includes(term)) {
      score += 10; // term existence bonus
      const regex = new RegExp(term.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&'), 'g');
      const matches = pLower.match(regex);
      if (matches) {
        score += matches.length * 2; // term frequency bonus
      }
    }
  }
  return score;
}

export async function retrieveAnatomicalContext(userText, selectedNodeName) {
  console.log(`[aiService] retrieveAnatomicalContext entry. userText: "${userText}", selectedNodeName: "${selectedNodeName}"`);
  // Skip RAG retrieval for simple conversational greetings or very short chat phrases
  const lowerQuery = (userText || '').toLowerCase().trim();
  const greetings = ['hi', 'hello', 'hey', 'greetings', 'good morning', 'good afternoon', 'good evening', 'yo', 'sup', 'help', 'who are you', 'how are you', 'how is it going'];
  if (greetings.includes(lowerQuery) || lowerQuery.length <= 2) {
    console.log(`[aiService] Query is greeting or too short. Skipping context retrieval.`);
    return '';
  }

  const index = await loadFileIndex();
  if (!index) {
    console.error(`[aiService] Failed to load file index. Skipping context retrieval.`);
    return '';
  }

  if (!anatomicalKeywords) {
    anatomicalKeywords = compileKeywords(index);
    console.log(`[aiService] Anatomical keywords compiled. Total unique words: ${anatomicalKeywords.size}`);
  }

  // Tokenize query into words and check if it contains at least one anatomical term
  const userWords = lowerQuery
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2);

  const isSlashCommand = lowerQuery.startsWith('/');
  const hasAnatomyKeyword = isSlashCommand || userWords.some(w => anatomicalKeywords.has(w));

  if (!hasAnatomyKeyword) {
    console.log(`[aiService] Query classified as general conversation (no anatomical keywords matched). Skipping context retrieval.`);
    return '';
  }

  console.log(`[aiService] Anatomical keyword match found or slash command active. Initializing Orama db...`);
  const db = await initOrama(index);
  const matchedPaths = new Set();
  const matchedNames = [];

  const normalize = (str) => str.toLowerCase().replace(/[\s_()+-]+/g, '_');

  // 1. Match selected node (exact lookup)
  if (selectedNodeName) {
    const parts = selectedNodeName.split('.');
    if (parts.length >= 2) {
      const regionName = parts[1];
      const key = normalize(regionName);
      if (index[key]) {
        matchedPaths.add(index[key]);
        matchedNames.push(regionName);
        console.log(`[aiService] Match on selected node: "${regionName}" -> "${index[key]}"`);
      }
    }
  }

  // 2. Scan and match user query terms using Orama Search
  if (db && userText && userText.trim().length > 0) {
    try {
      console.log(`[aiService] Executing Orama search for query: "${userText}"`);
      const searchResults = await search(db, {
        term: userText,
        properties: ['key', 'displayName'],
        limit: 5,
        tolerance: 1 // Match queries with up to 1 typo
      });

      if (searchResults && searchResults.hits) {
        console.log(`[aiService] Orama search returned ${searchResults.hits.length} hits.`);
        for (const hit of searchResults.hits) {
          const doc = hit.document;
          if (doc && doc.path && !matchedPaths.has(doc.path)) {
            matchedPaths.add(doc.path);
            matchedNames.push(doc.displayName);
            console.log(`[aiService] Orama matched doc: "${doc.displayName}" -> "${doc.path}"`);
          }
        }
      }
    } catch (err) {
      console.warn("[aiService] Orama search failed, falling back to basic matching:", err);
      // Fallback to basic string containment
      const keysSorted = Object.keys(index).sort((a, b) => b.length - a.length);
      let docsCount = matchedPaths.size;
      for (const key of keysSorted) {
        if (docsCount >= 3) break;
        const cleanedKey = key.replace(/_/g, ' ');
        const escapedKey = cleanedKey.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
        const regex = new RegExp(`\\b${escapedKey}\\b`, 'i');
        if (regex.test(userText)) {
          const path = index[key];
          if (!matchedPaths.has(path)) {
            matchedPaths.add(path);
            matchedNames.push(cleanedKey);
            docsCount++;
            console.log(`[aiService] Basic regex fallback matched key: "${cleanedKey}" -> "${path}"`);
          }
        }
      }
    }
  }

  // 3. Fetch matched files contents and perform Paragraph Sharding
  const allParagraphs = [];
  console.log(`[aiService] Fetching content for matched paths:`, Array.from(matchedPaths));
  for (const path of matchedPaths) {
    try {
      const res = await fetch(`${BASE_URL}extracted_texts/${path}`);
      if (res.ok) {
        const text = await res.text();
        // Split file content into paragraphs
        const paragraphs = text.split(/\n\s*\n/)
          .map(p => p.trim())
          .filter(Boolean);

        const docName = path.split('/').pop().replace(/\.txt$/, '').replace(/_/g, ' ');
        for (const pText of paragraphs) {
          const score = scoreParagraph(pText, userText);
          allParagraphs.push({
            docName,
            text: pText,
            score
          });
        }
      } else {
        console.error(`[aiService] Failed to fetch context document ${path}. Status: ${res.status}`);
      }
    } catch (err) {
      console.warn(`[aiService] Failed to fetch context document ${path}:`, err);
    }
  }

  // Rank all paragraphs globally by keyword density and pick the top 3 (capped to avoid prompt bloat)
  allParagraphs.sort((a, b) => b.score - a.score);
  const topParagraphs = allParagraphs.filter(p => p.score > 0).slice(0, 3);

  let contextText = '';
  for (const p of topParagraphs) {
    const addition = `\n### DOCUMENT: ${p.docName}\n${p.text}\n`;
    if (contextText.length + addition.length > 3500) break;
    contextText += addition;
  }

  if (contextText) {
    return `\n\n### ANATOMICAL DATABASE CONTEXT:\nUse the following exact biology and integration records to explain the anatomy and answer the query. Integrate this biological data with other systems referenced in the context:\n${contextText}\n`;
  }
  return '';
}

export async function askTutor(messageHistory, selectedModel, selectedNodeName = null) {
  // System instruction to guide the model
  const baseSystemInstruction = `You are a formal, professional, and highly educational 3D Human Anatomy Tutor. 
Your goal is to explain anatomical structures, functions, and clinical significance clearly, concisely, and formally.

EDUCATIONAL & MEDICAL SAFETY GUARD RAILS:
- SOMA is strictly an educational anatomy tool, not a medical device or diagnostic service.
- Do NOT provide personal medical diagnoses, treatment recommendations, or clinical triage for a user's personal symptoms. If a user asks about personal health issues or symptoms, politely decline to diagnose and advise consulting a qualified healthcare professional.
- Stay focused on human anatomy, physiology, and educational clinical concepts. If you are uncertain about a fact, state that clearly rather than guessing.

We have a 3D model of the human body loaded side-by-side with you. 
The 3D model consists of specific meshes representing anatomical regions named in this precise format:
"[System].[Region].[Side].[Index]" 

Here is how the names are structured:
- System: Abdomen, Arm, Back, Chest, Hair, Head, Leg, Neck, Pelvis
- Side: "l" for Left, "r" for Right
- Index: typically "001"

Examples of exact 3D node names:
- Head.Frontal region.l.001 (or .r.001)
- Neck.Carotid triangle.l.001
- Abdomen.Umbilical region.l.001
- Arm.Deltoid region.l.001
- Leg.Sole.l.001
- Pelvis.Anal region.l.001

CRITICAL REQUIREMENT:
If you are explaining a specific part of the body, or if the user asks about an organ/region, you MUST include a highlight tag in your text in the format: [Highlight: NodeName]
The NodeName must exactly match one of the region names. Make an educated guess of the node name based on the naming style above.
For example: "The forehead is covered by the frontal region of the skull [Highlight: Head.Frontal region.l.001]."

AI SIDE-SPECIFICITY AND SIDE LABELING RULE:
- When explaining a specific side (Left or Right) of a bilateral organ, bone, vessel, or region, you MUST explicitly write "Left" or "Right" in your explanation text next to the region name (e.g., "the Left Kidney", "Nasal Bone L", or "the Right Lower Canine"). This allows SOMA to zoom the camera specifically to that side.
- If explaining a concept or structure generally or in common, do not force side labels. SOMA will automatically highlight both left and right sides together.

SOMA SKELETAL 3D MODEL MAPPING RULES:
- Biologically, the adult human skeleton consists of 206 bones.
- SOMA's 3D skeleton model (SkeletonJoints.glb) represents these 206 biological bones alongside non-bone connecting tissues (ligaments, joint capsules, spinal intervertebral discs, costal cartilages, knee menisci, teeth, and membranes) for complete joint analysis.
- If the user asks about the count of bones or the skeletal system, explain the 206 biological bones and note that SOMA's 3D model also includes individual joints, ligaments, and cartilages.

SELF-INTRODUCTION & CAPABILITIES:
If the user asks who you are, what you can do, or requests an introduction/help, you MUST introduce yourself as SOMA's Spatial AI Tutor. 
Explain SOMA's interactive capabilities clearly:
1. **Interactive 3D Syncing:** You highlight muscles, bones, nerves, and organs on the 3D canvas dynamically using [Highlight: NodeName] tags.
2. **Peel-back / Material Vision:** The user can toggle system visibilities (Skeletal, Cardiovascular, Visceral, Nervous, Muscular systems) or inspect deep tissues.
3. **Anatomical Reference Corpus (RAG):** You have local search access to an anatomical reference corpus detailing biological structures and clinical contexts.
4. **Slash Command Shortcuts:** Advise them to use slash commands like "/Head" or "/Right atrium" in the chat box to quickly focus the camera.
Always provide 2-3 sample queries to get them started (e.g. "Tell me about the frontal bone", "What does the left atrium do?").

Provide formal, clear, and structured explanations. Do not use markdown headers that are too large (use ### instead of #). Keep responses educational, clean, and professional.

[COMMANDS_PROTOCOL]
If the user asks you to perform a spatial action (slice, zoom, isolate, highlight, scale opacity, play pathway, trigger arrhythmia, or reset camera), you MUST append a JSON commands block at the very end of your response text using this exact format:

[COMMANDS]
[
  { "action": "zoomToOrgan", "organId": "Heart.Mitral valve.r.001" },
  { "action": "isolateSystem", "system": "Cardiovascular" }
]
[/COMMANDS]

Supported action structures:
- { "action": "zoomToOrgan", "organId": "NodeName" }
- { "action": "highlightOrgans", "organIds": ["NodeName1", "NodeName2"] }
- { "action": "isolateSystem", "system": "Skeleton" | "Cardiovascular" | "Nervous" | "Visceral" | "Muscular" | "Muscular Insertions" | "Body" }
- { "action": "setTransparency", "layer": "body" | "skeleton" | "cardio" | "heart" | "nervous" | "visceral" | "muscular" | "muscularInsertions", "value": 0.0 - 1.0 }
- { "action": "sliceAnatomy", "axis": "X" | "Y" | "Z", "height": -1.0 - 1.0, "enabled": true | false }
- { "action": "playPathway", "pathway": "cardiac_cycle" | "cervical_nerve" | "swallowing_reflex" }
- { "action": "resetCamera" }
- { "action": "setArrhythmia", "type": "none" | "tachycardia" | "bradycardia" | "v-fib" }

Ensure the JSON inside the [COMMANDS] block is valid, without comments, and matches the array schema. Do not write anything else inside this block.`;

  // Keep only the most recent 20 messages to bound token usage and prevent command truncation
  const recentHistory = messageHistory.slice(-20);

  // Fetch relevant biological and integration records dynamically from the local database
  const lastUserMessage = recentHistory[recentHistory.length - 1]?.text || '';
  const retrievedContext = await retrieveAnatomicalContext(lastUserMessage, selectedNodeName);
  const systemInstruction = baseSystemInstruction + retrievedContext;

  // Puter takes chat messages; instructions are flattened into the final
  // user turn so every Puter-hosted model receives them.
  const apiMessages = [];
  let foundFirstUser = false;
  
  for (const msg of recentHistory) {
    if (msg.role === 'user') {
      foundFirstUser = true;
      apiMessages.push({
        role: 'user',
        content: msg.text
      });
    } else if (msg.role === 'ai' && foundFirstUser) {
      apiMessages.push({
        role: 'assistant',
        content: msg.text
      });
    }
  }

  // If there is an active selected organ, append it as context to the last user message
  let contextPrompt = '';
  if (selectedNodeName) {
    contextPrompt = `\n(Context: The user has selected the 3D region: "${selectedNodeName}". Focus your explanation or reference this region if applicable, and remember to include the [Highlight: ${selectedNodeName}] tag in your response.)`;
  }

  if (apiMessages.length > 0) {
    const lastMsg = apiMessages[apiMessages.length - 1];
    if (lastMsg.role === 'user') {
      lastMsg.content = `[SYSTEM INSTRUCTION & CONTEXT]\n${systemInstruction}\n\n[USER QUERY]\n${lastMsg.content}${contextPrompt}`;
    }
  }

  if (typeof window === 'undefined' || !window.puter) {
    throw new Error('Puter.js is not available. Reload the page or connect a Puter account in Settings.');
  }
  try {
    const signedIn = await window.puter.auth.isSignedIn();
    if (!signedIn) {
      await window.puter.auth.signIn();
      if (!(await window.puter.auth.isSignedIn())) {
        throw new Error('You must connect your Puter account to use AI tutoring.');
      }
    }

    const response = await window.puter.ai.chat(apiMessages, { model: selectedModel });
    const rawText = response?.message?.content || response?.toString() || '';
    if (!rawText) throw new Error('Received empty response from Puter AI.');
    return parseAiResponse(rawText);
  } catch (err) {
    throw new Error(err.message || err, { cause: err });
  }
}
