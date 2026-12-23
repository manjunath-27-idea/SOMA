import { useAtlasStore } from '../store/atlasStore';
import { getMuscularGroup } from '../modelUtils';
import './StructureList.css';

const CARDIO_GROUPS = [
  'Heart',
  'Head & Brain',
  'Lungs',
  'Kidneys',
  'Upper Limbs (Arms/Hands)',
  'Lower Limbs (Legs/Feet)',
  'Body (Abdomen & Pelvis)',
  'Other Vessels',
];

const MUSCULAR_GROUPS = [
  'Head & Neck',
  'Chest, Abdomen & Spine',
  'Upper Extremity (Shoulder, Arm, Hand)',
  'Lower Extremity (Hip, Thigh, Leg, Foot)',
];

const INSERTION_CATEGORIES = [
  { key: 'origin', title: 'Muscle Origins (Bony Anchors)', accent: '#dc2626', tint: '#fef2f2', hover: '#fee2e2' },
  { key: 'insertion', title: 'Muscle Insertions (Distal Tendons)', accent: '#2563eb', tint: '#eff6ff', hover: '#dbeafe' },
];

function StructureRow({ mesh, accent, hoverTint, isSelected, compact, onSelect }) {
  // Each row subscribes to a boolean, so only the two rows whose hover state
  // actually changes re-render while the pointer moves.
  const isHovered = useAtlasStore((s) => s.hoveredOrgan === mesh.id);

  return (
    <button
      type="button"
      className={[
        'structure-row',
        compact ? 'structure-row--compact' : '',
        isSelected ? 'structure-row--selected' : '',
        !isSelected && isHovered ? 'structure-row--hovered' : '',
      ].filter(Boolean).join(' ')}
      style={{ '--row-accent': accent, '--row-hover': hoverTint }}
      onClick={() => onSelect(mesh.id)}
      onMouseEnter={() => useAtlasStore.getState().setHoveredOrgan(mesh.id)}
      onMouseLeave={() => useAtlasStore.getState().clearHoveredOrgan()}
    >
      {mesh.name.replace(/(Left|Right|Central)\s*/, '')}
      <span className="structure-row__side">{mesh.side !== 'Central' ? mesh.side[0] : ''}</span>
    </button>
  );
}

function Group({ title, accent, tint, meshes, renderRow }) {
  if (meshes.length === 0) return null;
  return (
    <div className="structure-group">
      <div className="structure-group__header" style={{ '--group-accent': accent, '--group-tint': tint }}>
        {title} ({meshes.length})
      </div>
      {meshes.map(renderRow)}
    </div>
  );
}

/**
 * Sidebar structure list for the selected system. Extracted from App.jsx,
 * which used to repeat the same row markup four times and re-render every
 * row on every hover.
 */
export function StructureList({ selectedSystem, meshes, activeOrgan, onSelect }) {
  const renderRow = (mesh, accent, hoverTint, compact = true) => (
    <StructureRow
      key={mesh.id}
      mesh={mesh}
      accent={accent}
      hoverTint={hoverTint}
      isSelected={activeOrgan === mesh.id}
      compact={compact}
      onSelect={onSelect}
    />
  );

  if (selectedSystem === 'Cardiovascular') {
    return (
      <div className="structure-list">
        {CARDIO_GROUPS.map((group) => (
          <Group
            key={group}
            title={group}
            accent="#3b82f6"
            tint="#f1f5f9"
            meshes={meshes.filter((m) => m.group === group)}
            renderRow={(m) => renderRow(m, '#3b82f6', '#e2e8f0')}
          />
        ))}
      </div>
    );
  }

  if (selectedSystem === 'Muscular') {
    return (
      <div className="structure-list">
        {MUSCULAR_GROUPS.map((group) => (
          <Group
            key={group}
            title={group}
            accent="#ef4444"
            tint="#fef2f2"
            meshes={meshes.filter((m) => getMuscularGroup(m.id || m.name) === group)}
            renderRow={(m) => renderRow(m, '#ef4444', '#fee2e2')}
          />
        ))}
      </div>
    );
  }

  if (selectedSystem === 'Muscular Insertions') {
    return (
      <div className="structure-list">
        {INSERTION_CATEGORIES.map((category) => {
          const groupMeshes = meshes.filter((mesh) => {
            const isOrigin = (mesh.id && /\.o(\d*[lr]|$)/i.test(mesh.id)) || (mesh.name && mesh.name.includes('(Origin)'));
            return category.key === 'origin' ? isOrigin : !isOrigin;
          });
          return (
            <Group
              key={category.key}
              title={category.title}
              accent={category.accent}
              tint={category.tint}
              meshes={groupMeshes}
              renderRow={(m) => renderRow(m, category.accent, category.hover)}
            />
          );
        })}
      </div>
    );
  }

  return (
    <div className="structure-list structure-list--flat">
      {meshes.map((m) => renderRow(m, '#3b82f6', '#e2e8f0', false))}
    </div>
  );
}
