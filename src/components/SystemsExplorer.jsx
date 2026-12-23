import { systems } from '../lib/systems';
import { StructureList } from './StructureList';

const SYSTEM_GROUPS = [
  {
    label: 'Body regions',
    items: systems,
  },
  {
    label: 'Organ systems',
    items: ['Skeleton', 'Muscular', 'Muscular Insertions', 'Cardiovascular', 'Heart', 'Nervous', 'Visceral'],
  },
];

export function SystemsExplorer({
  selectedSystem,
  handleSelectSystem,
  isMobile,
  systemMeshes,
  activeOrgan,
  handleSelectOrgan,
  setSidebarOpen,
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', borderBottom: '1px solid #e2e8f0', flexShrink: 0 }}>
      {/* System Category Tabs */}
      <div style={{ padding: '10px 14px', borderBottom: isMobile ? '1px solid rgba(226, 232, 240, 0.3)' : '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '8px', background: 'rgb(248, 250, 252)' }}>
        {SYSTEM_GROUPS.map(({ label, items }) => (
          <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#64748b' }}>
              {label}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {items.map((sys) => (
                <button
                  key={sys}
                  type="button"
                  aria-pressed={selectedSystem === sys}
                  onClick={() => handleSelectSystem(sys)}
                  style={{
                    padding: '4px 8px',
                    fontSize: '11px',
                    fontWeight: '600',
                    borderRadius: '4px',
                    border: '1px solid',
                    borderColor: selectedSystem === sys ? '#3b82f6' : '#cbd5e1',
                    background: selectedSystem === sys ? '#eff6ff' : '#ffffff',
                    color: selectedSystem === sys ? '#1d4ed8' : '#475569',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                >
                  {sys}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Scrollable list of regions in the selected system */}
      <StructureList
        selectedSystem={selectedSystem}
        meshes={systemMeshes}
        activeOrgan={activeOrgan}
        onSelect={(id) => {
          handleSelectOrgan(id);
          if (isMobile) setSidebarOpen(false);
        }}
      />
    </div>
  );
}
