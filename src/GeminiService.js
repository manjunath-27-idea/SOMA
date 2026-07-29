/**
 * Service to interact with the Google Gemini API directly from the client side.
 */
import { create, insert, search } from '@orama/orama';

// Helper to sanitize and extract highlight tags from the AI text response
export function parseAiResponse(text) {
  const highlightRegex = /\[Highlight:\s*([a-zA-Z0-9.\s()_-]+)\]/gi;
  let match;
  let activeHighlight = null;
  
  // Find the last highlight tag in the response, or the first one
  if ((match = highlightRegex.exec(text)) !== null) {
    activeHighlight = match[1].trim();
  }
  
  // Convert [Highlight: NodeName] to [HighlightNode:NodeName] in the text instead of removing it
  const cleanedText = text.replace(/\[Highlight:\s*([a-zA-Z0-9.\s()_-]+)\]/gi, '[HighlightNode:$1]').trim();
  
  return {
    text: cleanedText,
    highlight: activeHighlight
  };
}

let fileIndexCache = null;
let oramaDb = null;
let isOramaInitializing = false;

async function loadFileIndex() {
  if (fileIndexCache) return fileIndexCache;
  try {
    const response = await fetch('./extracted_texts/file_index.json');
    if (response.ok) {
      fileIndexCache = await response.json();
      return fileIndexCache;
    }
  } catch (err) {
    console.error('Failed to load anatomical file index:', err);
  }
  return null;
}

async function initOrama(index) {
  if (oramaDb) return oramaDb;
  if (isOramaInitializing) {
    while (!oramaDb) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    return oramaDb;
  }
  isOramaInitializing = true;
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

    for (const entry of entries) {
      await insert(db, entry);
    }

    oramaDb = db;
    console.log(`SOMA: Orama search engine initialized with ${entries.length} terms.`);
    return oramaDb;
  } catch (err) {
    console.error("SOMA: Failed to initialize Orama database:", err);
    isOramaInitializing = false;
    return null;
  }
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

async function retrieveAnatomicalContext(userText, selectedNodeName) {
  const index = await loadFileIndex();
  if (!index) return '';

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
      }
    }
  }

  // 2. Scan and match user query terms using Orama Search
  if (db && userText && userText.trim().length > 0) {
    try {
      const searchResults = await search(db, {
        term: userText,
        properties: ['key', 'displayName'],
        limit: 5,
        tolerance: 1 // Match queries with up to 1 typo
      });

      if (searchResults && searchResults.hits) {
        for (const hit of searchResults.hits) {
          const doc = hit.document;
          if (doc && doc.path && !matchedPaths.has(doc.path)) {
            matchedPaths.add(doc.path);
            matchedNames.push(doc.displayName);
          }
        }
      }
    } catch (err) {
      console.warn("SOMA: Orama search failed, falling back to basic matching:", err);
      // Fallback to basic string containment
      const normalizedText = normalize(userText);
      const keysSorted = Object.keys(index).sort((a, b) => b.length - a.length);
      let docsCount = matchedPaths.size;
      for (const key of keysSorted) {
        if (docsCount >= 3) break;
        if (normalizedText.includes(key)) {
          const path = index[key];
          if (!matchedPaths.has(path)) {
            matchedPaths.add(path);
            matchedNames.push(key.replace(/_/g, ' '));
            docsCount++;
          }
        }
      }
    }
  }

  // 3. Fetch matched files contents and perform Paragraph Sharding
  const allParagraphs = [];
  for (const path of matchedPaths) {
    try {
      const res = await fetch(`./extracted_texts/${path}`);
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
      }
    } catch (err) {
      console.warn(`Failed to fetch context document ${path}:`, err);
    }
  }

  // Rank all paragraphs globally by keyword density and pick the top 3
  allParagraphs.sort((a, b) => b.score - a.score);
  const topParagraphs = allParagraphs.slice(0, 3);

  let contextText = '';
  for (const p of topParagraphs) {
    contextText += `\n### DOCUMENT: ${p.docName}\n${p.text}\n`;
  }

  if (contextText) {
    return `\n\n### ANATOMICAL DATABASE CONTEXT:\nUse the following exact biology and integration records to explain the anatomy and answer the query. Integrate this biological data with other systems referenced in the context:\n${contextText}\n`;
  }
  return '';
}

export async function askGeminiTutor(messageHistory, apiKey, openaiApiKey, selectedModel, selectedNodeName = null) {
  // System instruction to guide the model
  const baseSystemInstruction = `You are a formal, professional, and highly educational 3D Human Anatomy Tutor. 
Your goal is to explain anatomical structures, functions, and clinical significance clearly, concisely, and formally.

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

SOMA SKELETAL 3D MODEL MAPPING RULES:
- Biologically, the human skeleton consists of 206 bones.
- SOMA's 3D skeleton model (SkeletonJoints.glb) consists of exactly 396 meshes.
- Out of these 396 meshes, all 206 biological bones are represented. The remaining 190 meshes represent non-bone connecting tissues (80 ligaments, 20 capsules, 23 spinal intervertebral discs, 10 costal cartilages, 2 knee menisci, 14 teeth, and 5 membranes/fat pads).
- If the user asks about the count of bones, the skeletal system, or a bone category, you MUST explain this mapping: state the biological count (206 bones) and then explain how they correspond to SOMA's 396 meshes (explaining that SOMA includes joint capsules, ligaments, and cartilage connections for a complete clinical joint analysis).

SELF-INTRODUCTION & CAPABILITIES:
If the user asks who you are, what you can do, or requests an introduction/help, you MUST introduce yourself as SOMA's Spatial AI Tutor. 
Explain SOMA's interactive capabilities clearly:
1. **Interactive 3D Syncing:** You highlight muscles, bones, nerves, and organs on the 3D canvas dynamically using [Highlight: NodeName] tags.
2. **Peel-back / Material Vision:** The user can toggle system visibilities (Skeletal, Cardiovascular, Visceral, Nervous systems) or inspect deep tissues.
3. **Medical Database (RAG):** You have instant semantic access to over 6,000 reference files detailing biological functions, integration records, and clinical contexts.
4. **Slash Command Shortcuts:** Advise them to use slash commands like "/Head" or "/Right atrium" in the chat box to quickly focus the camera.
Always provide 2-3 sample queries to get them started (e.g. "Tell me about the frontal bone", "What does the left atrium do?").

GENERAL CONVERSATION & GENERAL BIOLOGY STANDARDS (EVOLVING AI):
- Casual & Meta Conversation: You are fully capable of engaging in casual, polite, and general human chat (greetings, how you are doing, who created you, etc.). Respond naturally, warmly, and intelligently, maintaining your identity as SOMA's Spatial AI Tutor without dryly refusing.
- General Biology, Physiology & Medical Science: You understand all domains of biology (genetics, molecular biology, cell division, immunology, biochemistry, pathology, etc.). When asked about these topics, answer with state-of-the-art scientific depth. Connect these broader physiological/biochemical concepts back to SOMA's structural 3D systems (e.g. how DNA relates to bone growth, or how immunology happens in the spleen/lymph nodes, highlighting them using highlight tags if they exist in SOMA's model).

Provide formal, clear, and structured explanations. Do not use markdown headers that are too large (use ### instead of #). Keep responses educational, clean, and professional.`;

  // Fetch relevant biological and integration records dynamically from the local database
  const lastUserMessage = messageHistory[messageHistory.length - 1]?.text || '';
  const retrievedContext = await retrieveAnatomicalContext(lastUserMessage, selectedNodeName);
  const systemInstruction = baseSystemInstruction + retrievedContext;

  // Decide if we should flatten system instructions into the user prompt.
  // We enable flattening for Puter Keyless (!apiKey) or OpenAI (openaiApiKey) routes to bypass system role issues.
  const isFlattened = !apiKey || openaiApiKey;

  // Format messages for OpenAI/Puter APIs
  const apiMessages = [];
  if (!isFlattened) {
    apiMessages.push({ role: 'system', content: systemInstruction });
  }
  let foundFirstUser = false;
  
  for (const msg of messageHistory) {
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
      lastMsg.content += contextPrompt;
      // Prepend system instructions & context if flattening is enabled
      if (isFlattened) {
        lastMsg.content = `[SYSTEM INSTRUCTION & CONTEXT]\n${systemInstruction}\n\n[USER QUERY]\n${lastMsg.content}`;
      }
    }
  }

  // 1. Direct OpenAI API Route (if OpenAI key is configured)
  if (openaiApiKey) {
    try {
      const url = 'https://api.openai.com/v1/chat/completions';
      const openAiFormatMessages = apiMessages.map(msg => ({
        role: msg.role === 'assistant' ? 'assistant' : msg.role,
        content: msg.content
      }));
      
      const openAiModel = selectedModel.startsWith('openai/') ? selectedModel.replace('openai/', '') : 'gpt-4o-mini';

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${openaiApiKey}`
        },
        body: JSON.stringify({
          model: openAiModel,
          messages: openAiFormatMessages,
          temperature: 0.3,
          max_tokens: 1000
        })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        const errMsg = errData.error?.message || `HTTP error! status: ${response.status}`;
        throw new Error(errMsg);
      }

      const data = await response.json();
      const rawText = data.choices?.[0]?.message?.content;
      if (!rawText) {
        throw new Error('Received empty response from the OpenAI API.');
      }
      return parseAiResponse(rawText);
    } catch (err) {
      throw new Error(err.message || err, { cause: err });
    }
  }

  // 2. Puter Keyless Route (if both Gemini and OpenAI keys are missing)
  if (!apiKey) {
    if (typeof window !== 'undefined' && window.puter) {
      try {
        const signedIn = await window.puter.auth.isSignedIn();
        if (!signedIn) {
          // Trigger the Puter login popup
          await window.puter.auth.signIn();
          const nowSignedIn = await window.puter.auth.isSignedIn();
          if (!nowSignedIn) {
            throw new Error('You must connect your Puter account to use keyless AI tutoring.');
          }
        }
        
        // Call the AI chat function using the user's selected model via Puter API
        const response = await window.puter.ai.chat(apiMessages, { model: selectedModel });
        const rawText = response?.message?.content || response?.toString() || '';
        
        if (!rawText) {
          throw new Error('Received empty response from Puter AI API.');
        }
        return parseAiResponse(rawText);
      } catch (err) {
        throw new Error(err.message || err, { cause: err });
      }
    } else {
      throw new Error('API Key is missing. Please configure it in the settings.');
    }
  }

  // 3. Direct Gemini API Route (if Gemini key is configured)
  const contents = [];
  foundFirstUser = false;
  
  for (const msg of messageHistory) {
    if (msg.role === 'user') {
      foundFirstUser = true;
      contents.push({
        role: 'user',
        parts: [{ text: msg.text }]
      });
    } else if (msg.role === 'ai' && foundFirstUser) {
      contents.push({
        role: 'model',
        parts: [{ text: msg.text }]
      });
    }
  }

  // Add the current user prompt to contents
  const lastUserMsg = contents[contents.length - 1];
  if (lastUserMsg && lastUserMsg.role === 'user') {
    lastUserMsg.parts[0].text += contextPrompt;
  }

  const geminiModel = selectedModel.startsWith('google/') ? selectedModel.replace('google/', '') : 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${apiKey}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      contents: contents,
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 1000
      }
    })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    const errMsg = errData.error?.message || `HTTP error! status: ${response.status}`;
    throw new Error(errMsg);
  }

  const data = await response.json();
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  
  if (!rawText) {
    throw new Error('Received empty response from the Gemini API.');
  }

  return parseAiResponse(rawText);
}
