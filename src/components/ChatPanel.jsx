import { PanelRight, Layers, Clapperboard, Volume2, Play, RefreshCw, Mic, Send } from 'lucide-react';
import { scriptFromText } from '../director/script';

export function ChatPanel({
  isMobile,
  chatExpanded,
  setChatExpanded,
  setSidebarOpen,
  messages,
  handleTriggerHighlight,
  narrator,
  meshIndex,
  speakAnatomy,
  playingMessageIndex,
  renderLineWithClickableSlashCommands,
  setTourRegions,
  setTourIndex,
  setTourActive,
  setTourPlaying,
  setManualFocus,
  isPending,
  messagesEndRef,
  handleSendQuery,
  input,
  setInput,
  activeOrganData,
  narrationMode,
  setNarrationMode,
  toggleSpeechRecognition,
  isListening,
  enableTTS,
  setEnableTTS,
}) {
  const BrandTag = isMobile ? 'h1' : 'h2';

  return (
        <div style={isMobile ? {
          position: 'absolute',
          bottom: '16px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: 'calc(100% - 32px)',
          maxWidth: '480px',
          zIndex: 100,
          background: 'rgba(255, 255, 255, 0.5)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border: '1px solid rgba(255, 255, 255, 0.3)',
          borderRadius: '12px',
          boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
          display: 'flex',
          flexDirection: 'column',
          height: chatExpanded ? '330px' : '57px',
          maxHeight: '65vh',
          transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
          overflow: 'hidden'
        } : {
          width: '420px',
          minWidth: '420px',
          maxWidth: '420px',
          flexShrink: 0,
          flexGrow: 0,
          borderRight: '1px solid #e2e8f0',
          display: 'flex',
          flexDirection: 'column',
          background: '#ffffff',
          order: 1,
          paddingTop: '57px',
          boxSizing: 'border-box'
        }}>

          {isMobile && (
            <div
              onClick={() => setChatExpanded(!chatExpanded)}
              style={{
                padding: '16px 20px',
                borderBottom: '1px solid rgba(226, 232, 240, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'transparent',
                height: '57px',
                minHeight: '57px',
                flexShrink: 0,
                boxSizing: 'border-box',
                cursor: 'pointer',
                userSelect: 'none'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <BrandTag style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.03em' }}>
                  SOMA<span className="sr-only"> — Interactive 3D Human Anatomy Atlas &amp; AI Tutor</span>
                </BrandTag>
                <span style={{ fontSize: '10px', color: '#94a3b8', background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px', fontWeight: '600' }}>
                  {chatExpanded ? 'Tap to hide' : 'Tap to chat'}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setSidebarOpen(true);
                  }}
                  title="Expand Sidebar"
                  style={{ border: 'none', background: '#f1f5f9', cursor: 'pointer', padding: '6px', borderRadius: '6px', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <PanelRight size={16} />
                </button>
              </div>
            </div>
          )}

          {/* Chat History Panel */}
          <div style={{
            display: (isMobile && !chatExpanded) ? 'none' : 'flex',
            flex: 1,
            minHeight: '0px',
            overflowY: 'auto',
            padding: '20px',
            flexDirection: 'column',
            gap: '16px'
          }}>
            {messages.map((m, i) => {
              if (m.role === 'command_result') {
                return (
                  <div
                    key={i}
                    onClick={() => handleTriggerHighlight(m.organIds, m.label)}
                    style={{
                      alignSelf: 'center',
                      background: '#eff6ff',
                      color: '#1e40af',
                      border: '1px solid #bfdbfe',
                      borderRadius: '12px',
                      padding: '10px 14px',
                      fontSize: '13px',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '4px',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
                      transition: 'all 0.2s',
                      userSelect: 'none',
                      textAlign: 'center',
                      width: '90%',
                      maxWidth: '320px'
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.background = '#dbeafe';
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.background = '#eff6ff';
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700' }}>
                      <Layers size={14} />
                      <span>Command Triggered: {m.label}</span>
                    </div>
                    <span style={{ fontSize: '11px', opacity: 0.8 }}>
                      Highlighted {m.organIds.length} regions. Click to rotate & re-highlight.
                    </span>
                  </div>
                );
              }
              if (m.role === 'system') {
                return (
                  <div key={i} style={{ alignSelf: 'center', background: '#f1f5f9', color: '#475569', fontSize: '11px', padding: '4px 10px', borderRadius: '12px', fontWeight: '500' }}>
                    {m.text.replace(/\*\*/g, '')}
                  </div>
                );
              }
              const isAi = m.role === 'ai';
              return (
                <div
                  key={i}
                  style={{
                    alignSelf: isAi ? 'flex-start' : 'flex-end',
                    maxWidth: '85%',
                    background: isAi ? '#f8fafc' : '#3b82f6',
                    color: isAi ? '#1e293b' : '#ffffff',
                    padding: '12px 16px',
                    borderRadius: '12px',
                    border: isAi ? '1px solid #e2e8f0' : 'none',
                    fontSize: '13px',
                    lineHeight: '1.5'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px' }}>
                    <div style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', opacity: 0.8, color: isAi ? '#64748b' : '#dbeafe' }}>
                      {isAi ? 'Anatomy Tutor' : 'You'}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                    {isAi && narrator.ready && (
                      <button
                        onClick={() => {
                          if (narrator.ui.status !== 'idle') narrator.stop();
                          else narrator.play(scriptFromText(m.text, meshIndex));
                        }}
                        title="Act this answer out on the 3D body"
                        style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '2px 8px', color: '#0ea5e9', display: 'flex', alignItems: 'center', gap: '4px', borderRadius: '6px', userSelect: 'none' }}
                      >
                        <Clapperboard size={13} />
                        <span style={{ fontSize: '10px', fontWeight: 700 }}>{narrator.ui.status !== 'idle' ? 'Stop 3D' : 'Show in 3D'}</span>
                      </button>
                    )}
                    <button
                      onClick={() => speakAnatomy(m.text, true, i)}
                      title={playingMessageIndex === i ? "Stop voice articulation" : "Speak this specific chat info with skeleton jaw articulation"}
                      style={{
                        background: playingMessageIndex === i ? (isAi ? '#dbeafe' : 'rgba(255, 255, 255, 0.3)') : 'transparent',
                        border: isAi ? (playingMessageIndex === i ? '1px solid #bfdbfe' : 'none') : 'none',
                        cursor: 'pointer',
                        padding: '2px 8px',
                        color: isAi ? (playingMessageIndex === i ? '#1d4ed8' : '#64748b') : '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        borderRadius: '6px',
                        transition: 'all 0.15s ease',
                        userSelect: 'none'
                      }}
                      onMouseOver={(e) => { e.currentTarget.style.background = isAi ? '#e2e8f0' : 'rgba(255, 255, 255, 0.2)'; }}
                      onMouseOut={(e) => { e.currentTarget.style.background = playingMessageIndex === i ? (isAi ? '#dbeafe' : 'rgba(255, 255, 255, 0.3)') : 'transparent'; }}
                    >
                      <Volume2 size={13} color={isAi ? (playingMessageIndex === i ? '#1d4ed8' : '#64748b') : '#ffffff'} />
                      <span style={{ fontSize: '10px', fontWeight: 700 }}>
                        {playingMessageIndex === i ? 'Stop' : 'Listen'}
                      </span>
                    </button>
                    </div>
                  </div>
                  {/* Basic rendering of simple markdown bullets and headers */}
                  <div style={{ whiteSpace: 'pre-line' }}>
                    {m.text.split('\n').map((line, idx) => {
                      if (line.startsWith('### ')) {
                        return <h4 key={idx} style={{ margin: '8px 0 4px 0', fontSize: '14px', fontWeight: '700' }}>{line.replace('### ', '')}</h4>;
                      }
                      if (line.startsWith('* ')) {
                        return renderLineWithClickableSlashCommands(line.replace('* ', ''), idx, true);
                      }
                      return renderLineWithClickableSlashCommands(line, idx, false);
                    })}
                  </div>
                  {isAi && m.tourRegions && m.tourRegions.length > 1 && (
                    <button
                      onClick={() => {
                        setTourRegions(m.tourRegions);
                        setTourIndex(0);
                        setTourActive(true);
                        setTourPlaying(true);
                        setManualFocus(false);
                      }}
                      style={{
                        marginTop: '12px',
                        width: '100%',
                        padding: '8px 12px',
                        background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                        border: 'none',
                        color: '#ffffff',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: '600',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        boxShadow: '0 2px 4px rgba(37, 99, 235, 0.2)',
                        transition: 'all 0.2s'
                      }}
                      onMouseOver={(e) => {
                        e.currentTarget.style.transform = 'translateY(-1px)';
                        e.currentTarget.style.boxShadow = '0 4px 6px rgba(37, 99, 235, 0.3)';
                      }}
                      onMouseOut={(e) => {
                        e.currentTarget.style.transform = 'none';
                        e.currentTarget.style.boxShadow = '0 2px 4px rgba(37, 99, 235, 0.2)';
                      }}
                    >
                      <Play size={14} fill="#ffffff" />
                      <span>Take Interactive Tour ({m.tourRegions.length} regions)</span>
                    </button>
                  )}
                </div>
              );
            })}

            {isPending && (
              <div style={{ alignSelf: 'flex-start', background: '#f8fafc', border: '1px solid #e2e8f0', color: '#64748b', padding: '12px 16px', borderRadius: '12px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <RefreshCw size={14} className="animate-spin" style={{ animation: 'spin 1s linear infinite' }} />
                <span>Tutor is thinking...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input box */}
          <form
            onSubmit={handleSendQuery}
            style={{
              display: (isMobile && !chatExpanded) ? 'none' : 'flex',
              padding: '16px',
              borderTop: isMobile ? '1px solid rgba(226, 232, 240, 0.3)' : '1px solid #e2e8f0',
              gap: '8px',
              background: isMobile ? 'transparent' : '#ffffff',
              flexShrink: 0
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={activeOrganData ? `Ask about ${activeOrganData.name}...` : "Ask about an organ..."}
              style={{
                flex: 1,
                padding: '10px 14px',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '13px',
                color: '#1e293b',
                outline: 'none',
                transition: 'border-color 0.2s'
              }}
              onFocus={(e) => e.target.style.borderColor = '#3b82f6'}
              onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
            />
            <button
              type="button"
              onClick={() => {
                const next = !narrationMode;
                setNarrationMode(next);
                localStorage.setItem('soma_narration_mode', next ? 'on' : 'off');
                if (!next) narrator.stop();
              }}
              title={narrationMode ? '3D narration is ON: the body follows the explanation' : '3D narration is OFF'}
              aria-pressed={narrationMode}
              aria-label="Toggle 3D narration"
              style={{
                padding: '10px',
                background: narrationMode ? '#e0f2fe' : '#f1f5f9',
                border: '1px solid',
                borderColor: narrationMode ? '#0ea5e9' : '#cbd5e1',
                borderRadius: '8px',
                color: narrationMode ? '#0369a1' : '#475569',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Clapperboard size={16} />
            </button>
            <button
              type="button"
              onClick={toggleSpeechRecognition}
              title={isListening ? "Listening... (Click to stop voice recording)" : "Voice Input (Speech-to-Text)"}
              style={{
                padding: '10px',
                background: isListening ? '#fee2e2' : '#f1f5f9',
                border: '1px solid',
                borderColor: isListening ? '#ef4444' : '#cbd5e1',
                borderRadius: '8px',
                color: isListening ? '#dc2626' : '#475569',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.2s',
                boxShadow: isListening ? '0 0 10px rgba(239, 68, 68, 0.4)' : 'none'
              }}
              onMouseOver={(e) => { if (!isListening) e.currentTarget.style.background = '#e2e8f0'; }}
              onMouseOut={(e) => { if (!isListening) e.currentTarget.style.background = '#f1f5f9'; }}
            >
              <Mic size={16} color={isListening ? '#dc2626' : '#475569'} />
            </button>
            <button
              type="button"
              onClick={() => {
                const nextVal = !enableTTS;
                setEnableTTS(nextVal);
                if (!nextVal) {
                  window.speechSynthesis.cancel();
                }
              }}
              title={enableTTS ? "Disable Voice Narration" : "Enable Voice Narration (Text-to-Speech)"}
              style={{
                padding: '10px',
                background: enableTTS ? '#eff6ff' : '#f1f5f9',
                border: '1px solid',
                borderColor: enableTTS ? '#3b82f6' : '#cbd5e1',
                borderRadius: '8px',
                color: enableTTS ? '#3b82f6' : '#475569',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'background 0.2s'
              }}
            >
              <Volume2 size={16} />
            </button>
            <button
              type="submit"
              disabled={isPending || !input.trim()}
              style={{
                padding: '10px 14px',
                background: input.trim() && !isPending ? '#3b82f6' : '#e2e8f0',
                color: input.trim() && !isPending ? '#ffffff' : '#94a3b8',
                border: 'none',
                borderRadius: '8px',
                cursor: input.trim() && !isPending ? 'pointer' : 'default',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'background 0.2s'
              }}
            >
              <Send size={16} />
            </button>
          </form>
        </div>
  );
}
