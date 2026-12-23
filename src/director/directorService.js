/**
 * directorService.js — asks the AI model for a directed script.
 *
 * Puter.js is the only AI provider. The old direct Claude / OpenAI / Gemini
 * API-key routes were removed; keys no longer live in localStorage.
 *
 * Whatever comes back is validated by normalizeScript(); unknown structures are
 * dropped with a warning, and a truncated reply is salvaged. If nothing usable
 * remains this throws, and the caller falls back to the normal tutor + auto-narration.
 */
import { retrieveAnatomicalContext } from '../aiService';
import { buildStablePrompt, buildDynamicPrompt } from './prompt';
import { normalizeScript, scriptToText } from './script';

const HISTORY_TURNS = 6;

function toHistory(messages) {
  const out = [];
  for (const m of messages) {
    if (m.role === 'user') out.push({ role: 'user', content: m.text });
    else if (m.role === 'ai' && out.length) out.push({ role: 'assistant', content: m.text });
  }
  return out.slice(-HISTORY_TURNS);
}

async function callPuter({ model, stable, dynamic, history }) {
  if (typeof window === 'undefined' || !window.puter) {
    throw new Error('Puter.js is not available. Reload the page or connect a Puter account in Settings.');
  }
  if (!(await window.puter.auth.isSignedIn())) {
    await window.puter.auth.signIn();
    if (!(await window.puter.auth.isSignedIn())) throw new Error('Connect a Puter account in Settings to use 3D narration.');
  }
  const msgs = history.map((m) => ({ ...m }));
  const last = msgs[msgs.length - 1];
  last.content = `[SYSTEM INSTRUCTION & CONTEXT]\n${stable}\n\n${dynamic}\n\n[USER QUERY]\n${last.content}\n\nReturn only the JSON object.`;
  const res = await window.puter.ai.chat(msgs, { model: model || 'google/gemini-2.5-flash' });
  return res?.message?.content || res?.toString() || '';
}

/**
 * @returns {{ script, text, warnings, provider }}
 */
export async function askSceneDirector({
  messages, index, selectedModel, selectedOrganId = null,
}) {
  const history = toHistory(messages);
  const question = [...messages].reverse().find((m) => m.role === 'user')?.text || '';
  if (!history.length || history[history.length - 1].role !== 'user') throw new Error('Nothing to ask.');

  let reference = '';
  try { reference = await retrieveAnatomicalContext(question, selectedOrganId); } catch { /* optional */ }

  const stable = buildStablePrompt(index);
  const dynamic = buildDynamicPrompt({ index, question, selectedIds: selectedOrganId ? [selectedOrganId] : [], reference });
  const raw = await callPuter({ model: selectedModel, stable, dynamic, history });

  const { script, warnings } = normalizeScript(raw, index);
  if (!script.beats.length) throw new Error('The AI did not return a usable scene script.');
  return { script, text: scriptToText(script), warnings, provider: 'puter' };
}
