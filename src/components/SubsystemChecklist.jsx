export function SubsystemChecklist({ title, items, values, onToggle, onSelectAll, variant = 'nervous' }) {
  const containerStyle = variant === 'visceral'
    ? {
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        background: '#f8fafc',
        padding: '8px 10px',
        borderRadius: '6px',
        border: '1px solid #e2e8f0',
        marginTop: '4px'
      }
    : {
        marginLeft: '8px',
        paddingLeft: '10px',
        borderLeft: '2px solid #e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        gap: '5px',
        marginTop: '2px',
        marginBottom: '6px'
      };

  return (
    <div style={containerStyle}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
        <span style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          {title}
        </span>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            type="button"
            onClick={() => onSelectAll(true)}
            style={{ background: 'none', border: 'none', padding: 0, fontSize: '10px', color: '#2563eb', cursor: 'pointer', fontWeight: '700' }}
          >
            All
          </button>
          <span style={{ color: '#cbd5e1', fontSize: '10px' }}>|</span>
          <button
            type="button"
            onClick={() => onSelectAll(false)}
            style={{ background: 'none', border: 'none', padding: 0, fontSize: '10px', color: '#64748b', cursor: 'pointer', fontWeight: '600' }}
          >
            None
          </button>
        </div>
      </div>

      {items.map(sub => (
        <label
          key={sub.id}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '11px',
            color: values[sub.id] ? '#1e293b' : '#94a3b8',
            fontWeight: values[sub.id] ? '600' : '400',
            cursor: 'pointer',
            userSelect: 'none',
            padding: '2px 4px',
            borderRadius: '4px',
            transition: 'background 0.15s'
          }}
          onMouseOver={(e) => e.currentTarget.style.background = '#f1f5f9'}
          onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <input
              type="checkbox"
              checked={!!values[sub.id]}
              onChange={() => onToggle(sub.id)}
              style={{ width: '12px', height: '12px', accentColor: '#2563eb', cursor: 'pointer' }}
            />
            <span>{sub.label}</span>
          </div>
          <span style={{ fontSize: '9px', color: '#64748b', background: '#f1f5f9', padding: '1px 5px', borderRadius: '10px', fontWeight: '600' }}>
            {sub.count}
          </span>
        </label>
      ))}
    </div>
  );
}
