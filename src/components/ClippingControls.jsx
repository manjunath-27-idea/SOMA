import { Scissors } from 'lucide-react';

function ClipPlaneControl({ label, color, min, max, value, enabled, onToggle, onChange }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '600', color: '#475569', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => onToggle(e.target.checked)}
            style={{ width: '13px', height: '13px', accentColor: color }}
          />
          <span>{label}</span>
        </label>
        <span style={{ fontSize: '10px', color, fontWeight: '600' }}>{value.toFixed(2)}</span>
      </div>
      {enabled && (
        <input
          type="range"
          min={min}
          max={max}
          step="0.02"
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          style={{ width: '100%', height: '3px', accentColor: color }}
        />
      )}
    </div>
  );
}

export function ClippingControls({
  clipX,
  setClipX,
  clipEnabledX,
  setClipEnabledX,
  clipY,
  setClipY,
  clipEnabledY,
  setClipEnabledY,
  clipZ,
  setClipZ,
  clipEnabledZ,
  setClipEnabledZ,
}) {
  return (
    <div style={{ padding: '12px 20px', borderBottom: '1px solid #e2e8f0', background: '#ffffff', display: 'flex', flexDirection: 'column', gap: '8px', flexShrink: 0 }}>
      <div style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', color: '#6e7176ff', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: '6px' }}>
        <Scissors size={12} /> Multi-Planar Slicing
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <ClipPlaneControl
          label="Sagittal (X-Cut)"
          color="#ef4444"
          min="-1.0"
          max="1.0"
          value={clipX}
          enabled={clipEnabledX}
          onToggle={setClipEnabledX}
          onChange={setClipX}
        />
        <ClipPlaneControl
          label="Transverse (Y-Cut)"
          color="#22c55e"
          min="-1.5"
          max="1.5"
          value={clipY}
          enabled={clipEnabledY}
          onToggle={setClipEnabledY}
          onChange={setClipY}
        />
        <ClipPlaneControl
          label="Coronal (Z-Cut)"
          color="#3b82f6"
          min="-1.0"
          max="1.0"
          value={clipZ}
          enabled={clipEnabledZ}
          onToggle={setClipEnabledZ}
          onChange={setClipZ}
        />
      </div>
    </div>
  );
}
