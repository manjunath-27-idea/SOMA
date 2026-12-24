export function LoadingOverlay({ show, fadeOut, progress }) {
  if (!show) return null;

  return (
    <div style={{
      position: 'absolute',
      top: 0,
      left: 0,
      width: '100%',
      height: '100%',
      background: '#ffffff',
      zIndex: 9999,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      opacity: fadeOut ? 0 : 1,
      transition: 'opacity 0.8s cubic-bezier(0.4, 0, 0.2, 1)',
      pointerEvents: fadeOut ? 'none' : 'auto',
    }}>
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '24px',
        transform: fadeOut ? 'scale(0.95)' : 'scale(1)',
        transition: 'transform 0.8s cubic-bezier(0.4, 0, 0.2, 1)',
      }}>
        <div aria-hidden="true" style={{
          fontSize: '48px',
          fontWeight: '800',
          letterSpacing: '-0.05em',
          background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          margin: 0,
          fontFamily: 'system-ui, -apple-system, sans-serif'
        }}>
          SOMA
        </div>
        <div
          role="progressbar"
          aria-label="Loading anatomy model"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          style={{
            width: '240px',
            height: '6px',
            background: '#f1f5f9',
            borderRadius: '999px',
            overflow: 'hidden',
            boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.05)'
          }}
        >
          <div style={{
            height: '100%',
            width: `${progress}%`,
            background: 'linear-gradient(90deg, #3b82f6, #2563eb)',
            borderRadius: '999px',
            transition: 'width 0.3s ease-out'
          }} />
        </div>
        <span style={{
          fontSize: '14px',
          fontWeight: '500',
          color: '#64748b',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          minWidth: '60px',
          textAlign: 'center'
        }}>
          Loading Anatomy Model ({Math.round(progress)}%)
        </span>
      </div>
    </div>
  );
}
