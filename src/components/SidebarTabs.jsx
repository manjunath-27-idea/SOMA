export function SidebarTabs({
  sidebarOpen,
  activeTab,
  setActiveTab,
  setShowSkeleton,
  setHighlightedOrgans,
}) {
  if (!sidebarOpen) return null;

  const tabStyle = (isActive, activeColor) => ({
    flex: 1,
    padding: '6px 8px',
    fontSize: '11px',
    fontWeight: '700',
    borderRadius: '6px',
    border: 'none',
    background: isActive ? '#ffffff' : 'transparent',
    color: isActive ? activeColor : '#64748b',
    boxShadow: isActive ? '0 1px 2px rgba(0,0,0,0.05)' : 'none',
    cursor: 'pointer',
    transition: 'all 0.15s',
    whiteSpace: 'nowrap',
  });

  return (
    <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', background: '#f1f5f9', padding: '4px 6px', gap: '4px', flexShrink: 0 }}>
      <button
        onClick={() => setActiveTab('explorer')}
        style={tabStyle(activeTab === 'explorer', '#0f172a')}
      >
        📐 Explorer
      </button>
      <button
        onClick={() => {
          setActiveTab('training');
          setShowSkeleton(true);
          setHighlightedOrgans(['Head.Mandible', 'Head.Temporal_bone', 'Head.Maxilla']);
        }}
        style={{ ...tabStyle(activeTab === 'training', '#2563eb'), flex: 1.2 }}
      >
        🦴 Skeleton Trainer
      </button>
      <button
        onClick={() => setActiveTab('clinical')}
        style={tabStyle(activeTab === 'clinical', '#0f172a')}
      >
        🩺 Clinical
      </button>
    </div>
  );
}
