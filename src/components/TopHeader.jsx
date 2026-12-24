import { Layers, Lock, Unlock, X, Settings, PanelRight } from 'lucide-react';
import { RegionReadout } from './RegionReadout';

export function TopHeader({
  isMobile,
  activeOrgan,
  showLayerExplosion,
  onToggleLayerExplosion,
  onResetCamera,
  isStateLocked,
  onToggleLockState,
  onClearLockState,
  sidebarOpen,
  onSidebarOpenChange,
  onToggleSettings,
}) {
  if (isMobile) return null;

  return (
    <div style={{
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: '57px',
      background: 'transparent',
      borderBottom: 'none',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 0 0 20px',
      zIndex: 1000,
      boxSizing: 'border-box',
      userSelect: 'none'
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'flex-end',
        width: '420px',
        minWidth: '420px',
        boxSizing: 'border-box',
        height: '100%',
        paddingBottom: '8px'
      }}>
        <h1 style={{ margin: 0, fontSize: '38px', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.03em', lineHeight: '1' }}>
          SOMA<span className="sr-only"> — Interactive 3D Human Anatomy Atlas &amp; AI Tutor</span>
        </h1>
      </div>

      {/* Desktop: Inline Region Info - rendered outside SOMA logo column! */}
      <RegionReadout activeOrgan={activeOrgan} variant="desktop" />

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', height: '100%' }}>
        <button
          onClick={onToggleLayerExplosion}
          title={showLayerExplosion ? "Collapse stratified layers back to assembled anatomy" : "Stratify congested structures layer-by-layer and auto-focus side view"}
          style={{
            padding: '6px 12px',
            background: showLayerExplosion ? '#eff6ff' : '#f1f5f9',
            border: showLayerExplosion ? '1px solid #3b82f6' : '1px solid #e2e8f0',
            color: showLayerExplosion ? '#1d4ed8' : '#475569',
            borderRadius: '6px',
            fontSize: '12px',
            fontWeight: '600',
            cursor: 'pointer',
            transition: 'all 0.2s',
            whiteSpace: 'nowrap',
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            boxShadow: showLayerExplosion ? '0 0 0 1px #3b82f6' : 'none'
          }}
          onMouseOver={(e) => e.currentTarget.style.background = showLayerExplosion ? '#dbeafe' : '#e2e8f0'}
          onMouseOut={(e) => e.currentTarget.style.background = showLayerExplosion ? '#eff6ff' : '#f1f5f9'}
        >
          <Layers size={14} color={showLayerExplosion ? '#2563eb' : '#475569'} />
          <span>{showLayerExplosion ? 'Layers (Active)' : 'Layers'}</span>
        </button>
        <button
          onClick={onResetCamera}
          title="Reset 3D camera"
          style={{
            padding: '6px 12px',
            background: '#f1f5f9',
            border: '1px solid #e2e8f0',
            color: '#475569',
            borderRadius: '6px',
            fontSize: '12px',
            fontWeight: '600',
            cursor: 'pointer',
            transition: 'all 0.2s',
            whiteSpace: 'nowrap'
          }}
          onMouseOver={(e) => e.currentTarget.style.background = '#e2e8f0'}
          onMouseOut={(e) => e.currentTarget.style.background = '#f1f5f9'}
        >
          Reset View
        </button>
        <button
          onClick={onToggleLockState}
          title={isStateLocked ? "3D Model State & Camera Position Locked! Click to update lock." : "Lock current 3D models state & camera view (remembers on refresh)"}
          style={{
            padding: '6px 12px',
            background: isStateLocked ? '#eff6ff' : '#f1f5f9',
            border: isStateLocked ? '1px solid #3b82f6' : '1px solid #e2e8f0',
            color: isStateLocked ? '#1d4ed8' : '#475569',
            borderRadius: '6px',
            fontSize: '12px',
            fontWeight: '600',
            cursor: 'pointer',
            transition: 'all 0.2s',
            whiteSpace: 'nowrap',
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            boxShadow: isStateLocked ? '0 0 0 1px #3b82f6' : 'none'
          }}
          onMouseOver={(e) => e.currentTarget.style.background = isStateLocked ? '#dbeafe' : '#e2e8f0'}
          onMouseOut={(e) => e.currentTarget.style.background = isStateLocked ? '#eff6ff' : '#f1f5f9'}
        >
          {isStateLocked ? <Lock size={14} color="#2563eb" /> : <Unlock size={14} />}
          <span>{isStateLocked ? 'State Locked' : 'Lock State'}</span>
        </button>
        {isStateLocked && (
          <button
            onClick={onClearLockState}
            title="Unlock and clear saved position"
            style={{
              padding: '6px 8px',
              background: '#f1f5f9',
              border: '1px solid #e2e8f0',
              color: '#64748b',
              borderRadius: '6px',
              fontSize: '11px',
              fontWeight: '600',
              cursor: 'pointer',
              transition: 'all 0.2s',
              whiteSpace: 'nowrap',
              display: 'flex',
              alignItems: 'center',
              gap: '3px'
            }}
            onMouseOver={(e) => e.currentTarget.style.background = '#fee2e2'}
            onMouseOut={(e) => e.currentTarget.style.background = '#f1f5f9'}
          >
            <X size={12} /> Clear Lock
          </button>
        )}

        {/* SOMA Explorer Title & Settings Gear section - width matches SOMA Explorer width exactly! */}
        <div style={{
          width: sidebarOpen ? '280px' : '57px',
          minWidth: sidebarOpen ? '280px' : '57px',
          transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1), background 0.25s cubic-bezier(0.4, 0, 0.2, 1), border-left 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: sidebarOpen ? 'space-between' : 'center',
          borderLeft: sidebarOpen ? '1px solid #e2e8f0' : 'none',
          paddingLeft: sidebarOpen ? '20px' : '0px',
          paddingRight: sidebarOpen ? '20px' : '0px',
          height: '100%',
          boxSizing: 'border-box',
          overflow: 'hidden',
          background: sidebarOpen ? '#f8fafc' : 'transparent'
        }}>
          {sidebarOpen ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '700', color: '#0f172a', letterSpacing: '-0.025em', whiteSpace: 'nowrap' }}>
                  SOMA Explorer
                </h2>
                <button
                  onClick={onToggleSettings}
                  title="Settings"
                  style={{
                    border: 'none',
                    background: 'none',
                    cursor: 'pointer',
                    padding: '6px',
                    borderRadius: '6px',
                    color: '#64748b',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.2s'
                  }}
                  onMouseOver={(e) => e.currentTarget.style.background = '#f1f5f9'}
                  onMouseOut={(e) => e.currentTarget.style.background = 'none'}
                >
                  <Settings size={18} />
                </button>
              </div>

              <button
                onClick={() => onSidebarOpenChange(false)}
                title="Collapse Explorer"
                style={{
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  padding: '6px',
                  borderRadius: '6px',
                  color: '#3b82f6',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.2s'
                }}
                onMouseOver={(e) => e.currentTarget.style.background = '#f1f5f9'}
                onMouseOut={(e) => e.currentTarget.style.background = 'none'}
              >
                <PanelRight size={16} />
              </button>
            </>
          ) : (
            <button
              onClick={() => onSidebarOpenChange(true)}
              title="Expand Explorer"
              style={{
                border: 'none',
                background: 'none',
                cursor: 'pointer',
                padding: '6px',
                borderRadius: '6px',
                color: '#64748b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.2s'
              }}
              onMouseOver={(e) => e.currentTarget.style.background = '#f1f5f9'}
              onMouseOut={(e) => e.currentTarget.style.background = 'none'}
            >
              <PanelRight size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
