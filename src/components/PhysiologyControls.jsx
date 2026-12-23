import { User } from 'lucide-react';

export function PhysiologyControls({ enableArrhythmia, setEnableArrhythmia, setHeartbeatActive }) {
  return (
    <div style={{ padding: '12px 20px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '8px', flexShrink: 0 }}>
      <div style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', color: '#6e7176ff', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: '6px' }}>
        <User size={12} /> Model Physiology
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {/* Arrhythmia Switch */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: '12px', fontWeight: '600', color: '#475569' }}>Heart rhythm</span>
          <select
            value={enableArrhythmia}
            onChange={(e) => {
              setEnableArrhythmia(e.target.value);
              if (e.target.value !== 'none') {
                setHeartbeatActive(true);
              }
            }}
            style={{ padding: '4px 6px', fontSize: '11px', border: '1px solid #cbd5e1', borderRadius: '4px', background: '#ffffff', outline: 'none', color: '#475569', fontWeight: '600' }}
          >
            <option value="none">Sinus (Normal)</option>
            <option value="tachycardia">Tachycardia (Fast)</option>
            <option value="bradycardia">Bradycardia (Slow)</option>
            <option value="v-fib">V-Fib (Chaotic)</option>
          </select>
        </div>
      </div>
    </div>
  );
}
