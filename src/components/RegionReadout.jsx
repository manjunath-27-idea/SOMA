import { useAtlasStore } from '../store/atlasStore';
import { useAtlasDataStore } from '../store/atlasDataStore';
import { organDisplayName } from '../lib/anatomyLookup';
import './RegionReadout.css';

/**
 * Shows the hovered structure's name, falling back to the selected one.
 * Subscribes to the hover slice itself so App does not re-render on hover.
 */
export function RegionReadout({ activeOrgan, variant = 'desktop' }) {
  const hoveredOrgan = useAtlasStore((s) => s.hoveredOrgan);
  // Re-render when a lazily-fetched content layer arrives so names resolve.
  useAtlasDataStore((s) => s.revision);
  const target = hoveredOrgan || activeOrgan;

  if (variant === 'desktop') {
    if (!target) return null;
    return (
      <div className="region-readout region-readout--desktop">
        <span className="region-readout__eyebrow">Anatomical Region</span>
        <span className="region-readout__name">{organDisplayName(target)}</span>
      </div>
    );
  }

  return (
    <div className="region-readout region-readout--mobile">
      <span className="region-readout__eyebrow">
        {hoveredOrgan ? 'Hovered Region' : (activeOrgan ? 'Selected Region' : 'Region Info')}
      </span>
      <span className="region-readout__name">{target ? organDisplayName(target) : 'None'}</span>
    </div>
  );
}
