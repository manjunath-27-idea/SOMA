/**
 * directorService.js — asks an AI model for a directed script.
 *
 * Providers (first match wins):
 *   1. Claude    claudeApiKey   forced tool call => schema-valid JSON, prompt caching
 *   2. OpenAI    openaiApiKey   JSON mode
 *   3. Gemini    apiKey         JSON mime type, key sent in a header (not in the URL)
 *   4. Puter     (no keys)      keyless route, JSON requested in the prompt
 *
 * Whatever comes back is validated by normalizeScript(); unknown structures are
 * dropped with a warning, and a truncated reply is salvaged. If nothing usable
 * remains this throws, and the caller falls back to the normal tutor + auto-narration.
 */
import { retrieveAnatomicalContext } from '../GeminiService';
import { buildStablePrompt, buildDynamicPrompt } from './prompt';
import { SCRIPT_SCHEMA, normalizeScript, scriptToText } from './script';

const HISTORY_TURNS = 6;
const MAX_TOKENS = 3200;

function toHistory(messages) {
  const out = [];
  for (const m of messages) {
    if (m.role === 'user') out.push({ role: 'user', content: m.text });
    else if (m.role === 'ai' && out.length) out.push({ role: 'assistant', content: m.text });
  }
  return out.slice(-HISTORY_TURNS);
}

const openAiModel = (sel) =>
  sel?.startsWith('gpt-') ? sel : sel?.startsWith('openai/') ? sel.slice(7) : 'gpt-4o-mini';
const geminiModel = (sel) => (sel?.startsWith('google/') ? sel.slice(7) : sel?.startsWith('gemini-') ? sel : 'gemini-2.5-flash');
const claudeModel = (sel) => (sel?.startsWith('anthropic/') ? sel.slice(10) : sel?.startsWith('claude-') ? sel : 'claude-sonnet-5-5');

async function httpJson(url, init, label) {
  const res = await fetch(url, init);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || err.message || `${label}: HTTP ${res.status}`);
  }
  return res.json();
}

async function callClaude({ key, model, stable, dynamic, history }) {
  const data = await httpJson(
    'https://api.anthropic.com/v1/messages',
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        // Browser-direct use. For a public site, move this call behind your own proxy.
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: claudeModel(model),
        max_tokens: MAX_TOKENS,
        // Stable prefix is cached; only the small per-question block is re-billed in full.
        system: [
          { type: 'text', text: stable, cache_control: { type: 'ephemeral' } },
          { type: 'text', text: dynamic },
        ],
        tools: [{
          name: 'direct_scene',
          description: 'Perform the explanation: narration beats with the 3D scene actions for each beat.',
          input_schema: SCRIPT_SCHEMA,
        }],
        tool_choice: { type: 'tool', name: 'direct_scene' },
        messages: history,
      }),
    },
    'Claude',
  );
  const block = (data.content || []).find((b) => b.type === 'tool_use');
  if (!block) throw new Error('Claude returned no scene script.');
  return block.input;
}

async function callOpenAi({ key, model, stable, dynamic, history }) {
  const data = await httpJson(
    'https://api.openai.com/v1/chat/completions',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: openAiModel(model),
        temperature: 0.3,
        max_tokens: MAX_TOKENS,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: `${stable}\n\n${dynamic}` }, ...history],
      }),
    },
    'OpenAI',
  );
  return data.choices?.[0]?.message?.content;
}

async function callGemini({ key, model, stable, dynamic, history }) {
  const contents = history.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  const data = await httpJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents,
        systemInstruction: { parts: [{ text: `${stable}\n\n${dynamic}` }] },
        generationConfig: { temperature: 0.3, maxOutputTokens: MAX_TOKENS, responseMimeType: 'application/json' },
      }),
    },
    'Gemini',
  );
  return data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
}

async function callPuter({ model, stable, dynamic, history }) {
  if (typeof window === 'undefined' || !window.puter) throw new Error('No AI provider is configured.');
  if (!(await window.puter.auth.isSignedIn())) {
    await window.puter.auth.signIn();
    if (!(await window.puter.auth.isSignedIn())) throw new Error('Connect a Puter account or add an API key in Settings.');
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
  messages, index, apiKey, openaiApiKey, claudeApiKey, selectedModel, selectedOrganId = null,
}) {
  const history = toHistory(messages);
  const question = [...messages].reverse().find((m) => m.role === 'user')?.text || '';
  if (!history.length || history[history.length - 1].role !== 'user') throw new Error('Nothing to ask.');

  let reference = '';
  try { reference = await retrieveAnatomicalContext(question, selectedOrganId); } catch { /* optional */ }

  const stable = buildStablePrompt(index);
  const dynamic = buildDynamicPrompt({ index, question, selectedIds: selectedOrganId ? [selectedOrganId] : [], reference });
  const args = { model: selectedModel, stable, dynamic, history };

  let raw; let provider;
  if (claudeApiKey) { provider = 'claude'; raw = await callClaude({ ...args, key: claudeApiKey }); }
  else if (openaiApiKey) { provider = 'openai'; raw = await callOpenAi({ ...args, key: openaiApiKey }); }
  else if (apiKey) { provider = 'gemini'; raw = await callGemini({ ...args, key: apiKey }); }
  else { provider = 'puter'; raw = await callPuter(args); }

  const { script, warnings } = normalizeScript(raw, index);
  if (!script.beats.length) throw new Error('The AI did not return a usable scene script.');
  return { script, text: scriptToText(script), warnings, provider };
}
