import { LayerToggle } from './LayerToggle';
import { SubsystemChecklist } from './SubsystemChecklist';

const NERVOUS_SUBSYSTEMS = [
  { id: 'brain', label: 'Brain & Encephalon', count: 215 },
  { id: 'cranialNerves', label: 'Cranial Nerves (I–XII)', count: 75 },
  { id: 'spinalCord', label: 'Spinal Cord & CSF', count: 44 },
  { id: 'peripheralNerves', label: 'Peripheral Nerves (PNS)', count: 188 },
  { id: 'autonomic', label: 'Autonomic System (ANS)', count: 6 },
  { id: 'specialSenses', label: 'Sensory Organs (Eyes/Ear)', count: 54 }
];

const VISCERAL_SUBSYSTEMS = [
  { id: 'digestive', label: 'Digestive (G.I. & Liver)', count: 50 },
  { id: 'respiratory', label: 'Respiratory (Lungs & Airway)', count: 38 },
  { id: 'urinary', label: 'Urinary (Kidneys & Bladder)', count: 8 },
  { id: 'endocrine', label: 'Endocrine (Glands & Hypophysis)', count: 10 },
  { id: 'reproductive', label: 'Reproductive (Genital Organs)', count: 14 }
];

export function LayerControls({
  isMobile,
  showBody,
  setShowBody,
  showSkeleton,
  setShowSkeleton,
  showCardio,
  setShowCardio,
  showHeart,
  setShowHeart,
  showNervous,
  handleToggleNervous,
  showVisceral,
  handleToggleVisceral,
  showMuscular,
  setShowMuscular,
  showMuscularInsertions,
  setShowMuscularInsertions,
  layerOpacities,
  setLayerOpacities,
  nervousSubsystems,
  handleToggleNervousSubsystem,
  handleSelectAllNervous,
  visceralSubsystems,
  handleToggleVisceralSubsystem,
  handleSelectAllVisceral,
}) {
  const setOpacity = (key) => (value) => {
    setLayerOpacities(prev => ({ ...prev, [key]: value }));
  };

  return (
    <div style={{ padding: '12px 20px', borderBottom: isMobile ? '1px solid rgba(226, 232, 240, 0.3)' : '1px solid #e2e8f0', background: isMobile ? 'transparent' : '#f8fafc', display: 'flex', flexDirection: 'column', gap: '10px', flexShrink: 0 }}>
      <div style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', color: '#6e7176ff', letterSpacing: '0.05em' }}>
        Model Layers & Opacity
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {/* Body Mesh */}
        <LayerToggle
          label="Body Skin"
          checked={showBody}
          onChange={setShowBody}
          opacity={layerOpacities.body}
          onOpacityChange={setOpacity('body')}
        />

        {/* Skeleton */}
        <LayerToggle
          label="Skeleton"
          checked={showSkeleton}
          onChange={setShowSkeleton}
          opacity={layerOpacities.skeleton}
          onOpacityChange={setOpacity('skeleton')}
        />

        {/* Cardiovascular */}
        <LayerToggle
          label="Cardiovascular"
          checked={showCardio}
          onChange={(checked) => {
            setShowCardio(checked);
            if (!checked) setShowHeart(false);
          }}
          opacity={layerOpacities.cardio}
          onOpacityChange={setOpacity('cardio')}
        />

        {/* Heart */}
        <LayerToggle
          label="Detailed Heart"
          checked={showHeart}
          onChange={setShowHeart}
          opacity={layerOpacities.heart}
          onOpacityChange={setOpacity('heart')}
          disabled={!showCardio}
          dimmed={!showCardio}
          indent
        />

        {/* Nervous System & Sub-systems */}
        <LayerToggle
          label="Nervous System"
          checked={showNervous}
          onChange={handleToggleNervous}
          opacity={layerOpacities.nervous}
          onOpacityChange={setOpacity('nervous')}
          gap="4px"
          sliderMargin="2px 0 6px 0"
        >
          <SubsystemChecklist
            title="Sub-Systems"
            items={NERVOUS_SUBSYSTEMS}
            values={nervousSubsystems}
            onToggle={handleToggleNervousSubsystem}
            onSelectAll={handleSelectAllNervous}
            variant="nervous"
          />
        </LayerToggle>

        {/* Muscular System Layer */}
        <LayerToggle
          label="Muscular System"
          checked={showMuscular}
          onChange={setShowMuscular}
          opacity={layerOpacities.muscular}
          onOpacityChange={setOpacity('muscular')}
          labelColor="#1e293b"
        />

        {/* Muscular Insertions & Origins Footprints */}
        <LayerToggle
          label="Tendon Attachments (Insertions)"
          checked={showMuscularInsertions}
          onChange={setShowMuscularInsertions}
          opacity={layerOpacities.muscularInsertions}
          onOpacityChange={setOpacity('muscularInsertions')}
          indent
        />

        {/* Visceral */}
        <LayerToggle
          label="Visceral System"
          checked={showVisceral}
          onChange={handleToggleVisceral}
          opacity={layerOpacities.visceral}
          onOpacityChange={setOpacity('visceral')}
        >
          <SubsystemChecklist
            title="Visceral Organs"
            items={VISCERAL_SUBSYSTEMS}
            values={visceralSubsystems}
            onToggle={handleToggleVisceralSubsystem}
            onSelectAll={handleSelectAllVisceral}
            variant="visceral"
          />
        </LayerToggle>
      </div>
    </div>
  );
}
