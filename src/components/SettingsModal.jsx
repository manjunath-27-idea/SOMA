/**
 * SettingsModal — BYOK API keys (Gemini, Claude, OpenAI), model selection,
 * Puter account link, audio volume, and educational/data attribution.
 */
export function SettingsModal({
  show,
  onClose,
  onSave,
  settingsKeyInput,
  setSettingsKeyInput,
  settingsClaudeKeyInput,
  setSettingsClaudeKeyInput,
  settingsOpenaiKeyInput,
  setSettingsOpenaiKeyInput,
  settingsModelInput,
  setSettingsModelInput,
  loadingPuterAuth,
  puterSignedIn,
  puterUser,
  onPuterSignIn,
  onPuterSignOut,
  volume,
  onVolumeChange,
}) {
  if (!show) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="AI Tutor Settings" style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(15, 23, 42, 0.3)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ background: '#ffffff', width: '90%', maxWidth: '420px', padding: '24px', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)' }}>
        <h3 style={{ margin: '0 0 10px 0', fontSize: '18px', fontWeight: '700', color: '#0f172a' }}>Gemini Tutor Settings</h3>
        <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#64748b', lineHeight: '1.4' }}>
          Enter your Gemini API Key to enable general reasoning and anatomical queries. The key is stored locally in your browser.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
          <label style={{ fontSize: '12px', fontWeight: '600', color: '#475569' }}>Gemini API Key</label>
          <input
            type="password"
            value={settingsKeyInput}
            onChange={(e) => setSettingsKeyInput(e.target.value)}
            placeholder="AIzaSy..."
            style={{ padding: '10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px', width: '100%', boxSizing: 'border-box', outline: 'none' }}
            onFocus={(e) => { e.target.style.borderColor = '#3b82f6'; }}
            onBlur={(e) => { e.target.style.borderColor = '#cbd5e1'; }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
          <label style={{ fontSize: '12px', fontWeight: '600', color: '#475569' }}>Claude API Key (Optional, best for 3D narration)</label>
          <input
            type="password"
            value={settingsClaudeKeyInput}
            onChange={(e) => setSettingsClaudeKeyInput(e.target.value)}
            placeholder="sk-ant-..."
            style={{ padding: '10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px', width: '100%', boxSizing: 'border-box', outline: 'none' }}
            onFocus={(e) => { e.target.style.borderColor = '#3b82f6'; }}
            onBlur={(e) => { e.target.style.borderColor = '#cbd5e1'; }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
          <label style={{ fontSize: '12px', fontWeight: '600', color: '#475569' }}>OpenAI API Key (Optional)</label>
          <input
            type="password"
            value={settingsOpenaiKeyInput}
            onChange={(e) => setSettingsOpenaiKeyInput(e.target.value)}
            placeholder="sk-proj-..."
            style={{ padding: '10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px', width: '100%', boxSizing: 'border-box', outline: 'none' }}
            onFocus={(e) => { e.target.style.borderColor = '#3b82f6'; }}
            onBlur={(e) => { e.target.style.borderColor = '#cbd5e1'; }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '16px' }}>
          <label style={{ fontSize: '12px', fontWeight: '600', color: '#475569' }}>Preferred AI Tutor Model</label>
          <select
            value={settingsModelInput}
            onChange={(e) => setSettingsModelInput(e.target.value)}
            style={{ padding: '10px', fontSize: '13px', border: '1px solid #cbd5e1', borderRadius: '6px', width: '100%', outline: 'none', background: '#ffffff', color: '#475569' }}
          >
            <optgroup label="Google Gemini (Key or Puter Profile)">
              <option value="google/gemini-2.5-flash">Gemini 2.5 Flash (Default)</option>
              <option value="google/gemini-2.5-pro">Gemini 2.5 Pro (Clinical Analysis)</option>
              <option value="google/gemini-1.5-flash">Gemini 1.5 Flash</option>
            </optgroup>
            <optgroup label="OpenAI GPT (OpenAI Key Required)">
              <option value="gpt-4o">GPT-4o (Clinical)</option>
              <option value="gpt-4o-mini">GPT-4o mini (Fast)</option>
            </optgroup>
          </select>
        </div>

        <div style={{ borderTop: '1px solid #e2e8f0', marginTop: '12px', paddingTop: '12px', marginBottom: '16px' }}>
          <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>Puter Account Profile</h4>
          {loadingPuterAuth ? (
            <p style={{ fontSize: '12px', color: '#64748b' }}>Checking authentication...</p>
          ) : puterSignedIn ? (
            <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#3b82f6', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '700', fontSize: '12px' }}>
                  {puterUser?.username?.charAt(0).toUpperCase() || 'U'}
                </div>
                <div>
                  <p style={{ margin: 0, fontSize: '12px', fontWeight: '600', color: '#1e293b' }}>@{puterUser?.username || 'User'}</p>
                  <p style={{ margin: 0, fontSize: '10px', color: '#64748b' }}>Connected via Puter.js</p>
                </div>
              </div>
              <button
                onClick={onPuterSignOut}
                style={{ marginTop: '8px', padding: '5px 10px', fontSize: '11px', fontWeight: '600', color: '#dc2626', background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: '6px', cursor: 'pointer', width: '100%' }}
              >
                Disconnect Profile
              </button>
            </div>
          ) : (
            <div>
              <p style={{ margin: '0 0 8px 0', fontSize: '11px', color: '#64748b', lineHeight: '1.4' }}>
                Authenticate with your Puter profile to get keyless, serverless AI tutoring instantly.
              </p>
              <button
                onClick={onPuterSignIn}
                style={{ padding: '8px 12px', border: 'none', background: '#3b82f6', color: '#ffffff', borderRadius: '6px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                <span>🔑</span> Connect Puter Profile
              </button>
            </div>
          )}
        </div>

        <div style={{ borderTop: '1px solid #e2e8f0', marginTop: '12px', paddingTop: '12px', marginBottom: '16px' }}>
          <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>Audio Synthesizer Controls</h4>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12px', color: '#475569', fontWeight: '600' }}>Heartbeat Vol ({Math.round(volume * 100)}%)</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
              style={{ width: '150px', height: '4px', accentColor: '#3b82f6', cursor: 'pointer' }}
            />
          </div>
        </div>

        <div style={{ borderTop: '1px solid #e2e8f0', marginTop: '12px', paddingTop: '12px', marginBottom: '16px', fontSize: '11px', color: '#64748b', lineHeight: '1.45' }}>
          <p style={{ margin: '0 0 6px 0', color: '#475569' }}>
            <strong>Educational Use Only:</strong> SOMA is an educational anatomy tool, not a medical device or diagnostic service. AI responses may contain inaccuracies.
          </p>
          <p style={{ margin: 0 }}>
            <strong>3D Models &amp; Data Attribution:</strong> Derived from <a href="https://www.z-anatomy.com/" target="_blank" rel="noreferrer" style={{ color: '#2563eb' }}>Z-Anatomy</a> and <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html" target="_blank" rel="noreferrer" style={{ color: '#2563eb' }}>BodyParts3D</a> (© DBCLS, CC Attribution-Share Alike 2.1 Japan). API keys are stored only in your browser&apos;s localStorage.
          </p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '12px' }}>
          <button
            onClick={onClose}
            style={{ padding: '8px 14px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', borderRadius: '6px', fontSize: '13px', cursor: 'pointer' }}
          >
            Cancel
          </button>
          <button
            onClick={onSave}
            style={{ padding: '8px 14px', border: 'none', background: '#3b82f6', color: '#ffffff', borderRadius: '6px', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}
