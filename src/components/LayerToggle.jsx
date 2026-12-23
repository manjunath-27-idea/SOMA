export function LayerToggle({
  label,
  checked,
  onChange,
  opacity,
  onOpacityChange,
  disabled = false,
  indent = false,
  dimmed = false,
  labelColor = '#475569',
  gap = '2px',
  sliderMargin,
  children,
}) {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      gap,
      ...(indent ? { paddingLeft: '14px' } : {}),
      ...(dimmed ? { opacity: 0.4 } : {}),
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <label style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '13px',
          fontWeight: '600',
          color: labelColor,
          cursor: disabled ? 'default' : 'pointer',
          userSelect: 'none'
        }}>
          <input
            type="checkbox"
            checked={checked}
            disabled={disabled}
            onChange={(e) => onChange(e.target.checked)}
            style={{ width: '14px', height: '14px', accentColor: '#3b82f6', cursor: disabled ? 'default' : 'pointer' }}
          />
          <span>{label}</span>
        </label>
        <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '600' }}>{Math.round(opacity * 100)}%</span>
      </div>
      {checked && !disabled && (
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={opacity}
          onChange={(e) => onOpacityChange(parseFloat(e.target.value))}
          style={{
            width: '100%',
            height: '3px',
            accentColor: '#3b82f6',
            background: '#cbd5e1',
            cursor: 'pointer',
            ...(sliderMargin ? { margin: sliderMargin } : {}),
          }}
        />
      )}
      {checked && children}
    </div>
  );
}
