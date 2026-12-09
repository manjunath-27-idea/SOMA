import { Pause, Play, SkipBack, SkipForward, Square, Volume2, VolumeX, RotateCcw } from 'lucide-react';

const RATES = [0.85, 1, 1.25];

const btn = (active) => ({
  width: 34, height: 34, borderRadius: 10, border: '1px solid rgba(148,163,184,0.35)',
  background: active ? '#0ea5e9' : 'rgba(255,255,255,0.9)', color: active ? '#fff' : '#334155',
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0,
});

/** Karaoke caption: spoken text, the word being read now, and what is still to come. */
function Caption({ text, charIndex }) {
  const c = Math.min(Math.max(charIndex, 0), text.length);
  // current word = from c to the next space
  const rest = text.slice(c);
  const wordLen = rest.search(/\s/);
  const end = wordLen === -1 ? text.length : c + wordLen;
  return (
    <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: '#475569' }} aria-live="polite">
      <span style={{ color: '#0f172a' }}>{text.slice(0, c)}</span>
      <span style={{ background: '#bae6fd', color: '#0c4a6e', borderRadius: 4, padding: '0 2px', fontWeight: 600 }}>
        {text.slice(c, end)}
      </span>
      <span>{text.slice(end)}</span>
    </p>
  );
}

export default function DirectorBar({ director, isMobile }) {
  const { ui, voice, rate } = director;
  const active = ui.status !== 'idle';
  if (!active && !ui.canRestore) return null;

  const paused = ui.status === 'paused';
  const pct = ui.total ? Math.round(((Math.max(ui.beatIndex, 0) + (ui.text ? ui.charIndex / Math.max(ui.text.length, 1) : 0)) / ui.total) * 100) : 0;

  return (
    <div
      role="region"
      aria-label="3D narration"
      style={{
        position: 'absolute', left: '50%', transform: 'translateX(-50%)',
        bottom: isMobile ? 84 : 18, width: isMobile ? 'calc(100% - 20px)' : 'min(720px, 62%)',
        background: 'rgba(255,255,255,0.94)', backdropFilter: 'blur(10px)',
        border: '1px solid rgba(148,163,184,0.35)', borderRadius: 16, padding: '12px 14px',
        boxShadow: '0 10px 30px rgba(15,23,42,0.18)', zIndex: 40,
      }}
    >
      {active && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.6, color: '#0ea5e9', textTransform: 'uppercase' }}>
              3D narration {ui.title ? `· ${ui.title}` : ''}
            </span>
            <span style={{ fontSize: 11, color: '#64748b' }}>
              {Math.max(ui.beatIndex, 0) + 1} / {ui.total}{ui.cue ? ` · ${ui.cue}` : ''}
            </span>
          </div>
          <Caption text={ui.text} charIndex={ui.charIndex} />
          <div style={{ height: 3, background: '#e2e8f0', borderRadius: 2, margin: '10px 0' }}>
            <div style={{ height: 3, width: `${pct}%`, background: '#0ea5e9', borderRadius: 2, transition: 'width 0.2s linear' }} />
          </div>
        </>
      )}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        {active && (
          <>
            <button type="button" style={btn(false)} onClick={director.prev} aria-label="Previous step" title="Previous step"><SkipBack size={16} /></button>
            <button type="button" style={btn(true)} onClick={paused ? director.resume : director.pause} aria-label={paused ? 'Resume' : 'Pause'} title={paused ? 'Resume' : 'Pause'}>
              {paused ? <Play size={16} /> : <Pause size={16} />}
            </button>
            <button type="button" style={btn(false)} onClick={director.next} aria-label="Next step" title="Next step"><SkipForward size={16} /></button>
            <button type="button" style={btn(false)} onClick={director.stop} aria-label="Stop and restore the view" title="Stop and restore the view"><Square size={15} /></button>
            <button type="button" style={btn(voice)} onClick={() => director.setVoice(!voice)} aria-label={voice ? 'Mute narrator' : 'Unmute narrator'} title={voice ? 'Voice on' : 'Voice off (read along)'}>
              {voice ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
            <button
              type="button"
              onClick={() => director.setRate(RATES[(RATES.indexOf(rate) + 1) % RATES.length])}
              style={{ ...btn(false), width: 'auto', padding: '0 10px', fontSize: 12, fontWeight: 600 }}
              aria-label="Narration speed" title="Narration speed"
            >
              {rate}x
            </button>
          </>
        )}
        {!active && ui.canRestore && (
          <button type="button" onClick={director.restore} style={{ ...btn(false), width: 'auto', padding: '0 12px', gap: 6, fontSize: 13, fontWeight: 600 }}>
            <RotateCcw size={15} /> Restore previous view
          </button>
        )}
      </div>
    </div>
  );
}
