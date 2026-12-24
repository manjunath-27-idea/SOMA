import { Layers, Lock, Unlock, X, Play, Pause, ChevronLeft, ChevronRight } from 'lucide-react';
import { RegionReadout } from './RegionReadout';

export function MobileCanvasControls({
  isMobile,
  activeOrgan,
  showLayerExplosion,
  onToggleLayerExplosion,
  onResetCamera,
  isStateLocked,
  onToggleLockState,
  onClearLockState,
  bloodFlowEnabled = false,
  onToggleBloodFlow,
}) {
  if (!isMobile) return null;

  const controlButtonStyle = (active) => ({
    padding: '8px 12px',
    background: active ? '#eff6ff' : '#ffffff',
    border: active ? '1px solid #3b82f6' : '1px solid #cbd5e1',
    color: active ? '#1d4ed8' : '#475569',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: '600',
    cursor: 'pointer',
    boxShadow: active ? '0 0 0 1px #3b82f6' : '0 1px 3px rgba(0, 0, 0, 0.05)',
    whiteSpace: 'nowrap',
    display: 'flex',
    alignItems: 'center',
    gap: '4px'
  });

  return (
    <>
      {/* Floating Tooltip/Hover Banner - Only on Mobile view */}
      <RegionReadout activeOrgan={activeOrgan} variant="mobile" />

      {/* Canvas Controls - Only on Mobile view */}
      <div style={{
        position: 'absolute',
        top: '16px',
        left: 'auto',
        right: '16px',
        zIndex: 10,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        gap: '6px'
      }}>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            onClick={onToggleLayerExplosion}
            style={controlButtonStyle(showLayerExplosion)}
          >
            <Layers size={14} color={showLayerExplosion ? '#2563eb' : '#475569'} />
            <span>Layers</span>
          </button>
          <button
            onClick={onResetCamera}
            style={controlButtonStyle(false)}
          >
            Reset View
          </button>
          <label
            title="Show red blood cells flowing through the heart and blood vessels"
            style={{ ...controlButtonStyle(bloodFlowEnabled), cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={!!bloodFlowEnabled}
              onChange={(e) => onToggleBloodFlow?.(e.target.checked)}
              style={{ width: '13px', height: '13px', accentColor: '#dc2626', cursor: 'pointer', margin: 0 }}
            />
            <span>Blood flow</span>
          </label>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            onClick={onToggleLockState}
            title={isStateLocked ? "3D Model State & Camera Position Locked! Click to update lock." : "Lock current 3D models state & camera view (remembers on refresh)"}
            aria-label={isStateLocked ? "State locked — update lock" : "Lock state"}
            style={controlButtonStyle(isStateLocked)}
          >
            {isStateLocked ? <Lock size={14} color="#2563eb" /> : <Unlock size={14} />}
            <span>{isStateLocked ? 'Locked' : 'Lock'}</span>
          </button>
          {isStateLocked && (
            <button
              onClick={onClearLockState}
              title="Unlock and clear saved position"
              aria-label="Unlock and clear saved position"
              style={{ ...controlButtonStyle(false), padding: '8px', color: '#64748b' }}
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>
    </>
  );
}

export function LockToast({ lockToast }) {
  if (!lockToast) return null;

  return (
    <div style={{
      position: 'absolute',
      top: '20px',
      left: '50%',
      transform: 'translateX(-50%)',
      background: lockToast.type === 'locked' ? 'rgba(30, 58, 138, 0.94)' : 'rgba(15, 23, 42, 0.90)',
      backdropFilter: 'blur(10px)',
      border: lockToast.type === 'locked' ? '1px solid rgba(96, 165, 250, 0.4)' : '1px solid rgba(255, 255, 255, 0.15)',
      color: '#ffffff',
      padding: '10px 18px',
      borderRadius: '8px',
      fontSize: '13px',
      fontWeight: '600',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.3)',
      zIndex: 1000,
      pointerEvents: 'none'
    }}>
      {lockToast.type === 'locked' ? <Lock size={16} color="#60a5fa" /> : <Unlock size={16} color="#cbd5e1" />}
      <span>{lockToast.message}</span>
    </div>
  );
}

export function PathwayHud({ pathwayPlaying, pathwaySteps, pathwayStep }) {
  if (!pathwayPlaying || !pathwaySteps[pathwayStep]) return null;

  return (
    <div style={{
      position: 'absolute',
      bottom: '24px',
      left: '50%',
      transform: 'translateX(-50%)',
      width: '90%',
      maxWidth: '480px',
      background: 'rgba(15, 23, 42, 0.85)',
      backdropFilter: 'blur(12px)',
      border: '1px solid rgba(255, 255, 255, 0.1)',
      borderRadius: '12px',
      padding: '16px 20px',
      color: '#ffffff',
      zIndex: 100,
      boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3)',
      display: 'flex',
      flexDirection: 'column',
      gap: '10px'
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '10px', fontWeight: '800', textTransform: 'uppercase', color: '#38bdf8', letterSpacing: '0.05em' }}>
          Anatomical Pathway Timeline
        </span>
        <span style={{ fontSize: '11px', fontWeight: '700', color: '#94a3b8' }}>
          Step {pathwayStep + 1} of {pathwaySteps.length}
        </span>
      </div>

      <p style={{ margin: 0, fontSize: '13px', lineHeight: '1.5', fontWeight: '500', color: '#f8fafc' }}>
        {pathwaySteps[pathwayStep].text}
      </p>

      {/* Progress Bar */}
      <div style={{ width: '100%', height: '4px', background: 'rgba(255, 255, 255, 0.2)', borderRadius: '2px', overflow: 'hidden', marginTop: '4px' }}>
        <div style={{
          width: `${((pathwayStep + 1) / pathwaySteps.length) * 100}%`,
          height: '100%',
          background: '#38bdf8',
          transition: 'width 0.4s ease-out'
        }} />
      </div>
    </div>
  );
}

export function TourControls({
  tourActive,
  tourRegions,
  tourIndex,
  isMobile,
  tourPlaying,
  setTourPlaying,
  setManualFocus,
  setTourIndex,
  setTourActive,
}) {
  if (!tourActive || tourRegions.length === 0 || !tourRegions[tourIndex]) return null;

  return (
    <div style={{
      position: 'absolute',
      bottom: isMobile ? 'auto' : '24px',
      top: isMobile ? '80px' : 'auto',
      left: isMobile ? '16px' : '50%',
      transform: isMobile ? 'none' : 'translateX(-50%)',
      zIndex: 50,
      transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
      background: 'rgba(255, 255, 255, 0.85)',
      backdropFilter: 'blur(8px)',
      WebkitBackdropFilter: 'blur(8px)',
      border: '1px solid rgba(255, 255, 255, 0.4)',
      boxShadow: '0 8px 32px 0 rgba(31, 38, 135, 0.15)',
      borderRadius: '12px',
      padding: isMobile ? '8px 10px' : '16px 20px',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: isMobile ? '6px' : '12px',
      width: isMobile ? '110px' : 'auto',
      minWidth: isMobile ? '110px' : '300px',
      maxWidth: '90%',
      boxSizing: 'border-box'
    }}>
      {/* Tour Progress Info */}
      <div style={{ textAlign: 'center', width: '100%' }}>
        <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {isMobile ? `${tourIndex + 1}/${tourRegions.length}` : `Step ${tourIndex + 1} of ${tourRegions.length}`}
        </div>
      </div>

      {/* Action Buttons */}
      <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? '6px' : '14px' }}>
        {/* Prev Button */}
        <button
          onClick={() => {
            setTourPlaying(false);
            setManualFocus(false);
            setTourIndex((prev) => (prev > 0 ? prev - 1 : tourRegions.length - 1));
          }}
          title="Previous Step"
          style={{
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            cursor: 'pointer',
            padding: isMobile ? '4px' : '8px',
            borderRadius: '50%',
            color: '#475569',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'all 0.2s',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
          }}
          onMouseOver={(e) => e.currentTarget.style.background = '#f1f5f9'}
          onMouseOut={(e) => e.currentTarget.style.background = '#ffffff'}
        >
          <ChevronLeft size={isMobile ? 12 : 16} />
        </button>

        {/* Play/Pause Button */}
        <button
          onClick={() => {
            setTourPlaying(!tourPlaying);
            setManualFocus(false);
          }}
          title={tourPlaying ? "Pause Autoplay" : "Play Autoplay"}
          style={{
            border: 'none',
            background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
            cursor: 'pointer',
            padding: isMobile ? '6px' : '12px',
            borderRadius: '50%',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'all 0.2s',
            boxShadow: '0 4px 6px rgba(37, 99, 235, 0.2)'
          }}
          onMouseOver={(e) => e.currentTarget.style.transform = 'scale(1.05)'}
          onMouseOut={(e) => e.currentTarget.style.transform = 'scale(1)'}
        >
          {tourPlaying ? <Pause size={isMobile ? 12 : 18} fill="#ffffff" /> : <Play size={isMobile ? 12 : 18} fill="#ffffff" />}
        </button>

        {/* Next Button */}
        <button
          onClick={() => {
            setTourPlaying(false);
            setManualFocus(false);
            setTourIndex((prev) => (prev < tourRegions.length - 1 ? prev + 1 : 0));
          }}
          title="Next Step"
          style={{
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            cursor: 'pointer',
            padding: isMobile ? '4px' : '8px',
            borderRadius: '50%',
            color: '#475569',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'all 0.2s',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
          }}
          onMouseOver={(e) => e.currentTarget.style.background = '#f1f5f9'}
          onMouseOut={(e) => e.currentTarget.style.background = '#ffffff'}
        >
          <ChevronRight size={isMobile ? 12 : 16} />
        </button>
      </div>

      {/* Exit Tour Button */}
      <button
        onClick={() => {
          setTourActive(false);
          setTourPlaying(false);
          setManualFocus(false);
        }}
        style={{
          border: 'none',
          background: 'transparent',
          color: '#ef4444',
          fontSize: isMobile ? '10px' : '11px',
          fontWeight: '700',
          cursor: 'pointer',
          padding: '4px 8px',
          borderRadius: '4px',
          transition: 'background 0.2s'
        }}
        onMouseOver={(e) => e.currentTarget.style.background = '#fee2e2'}
        onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}
      >
        {isMobile ? 'Exit' : 'Exit Tour'}
      </button>
    </div>
  );
}
