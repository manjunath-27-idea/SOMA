import { lazy, Suspense } from 'react';
import { Settings, RefreshCw, X } from 'lucide-react';
import { SidebarTabs } from './SidebarTabs';
import { SystemsExplorer } from './SystemsExplorer';
import { LayerControls } from './LayerControls';
import { ClippingControls } from './ClippingControls';
import { PhysiologyControls } from './PhysiologyControls';
import { AnimationsControls } from './AnimationsControls';

// Workspaces are only needed when their tab is opened — keep them out of the
// initial bundle. (They are heavy: TMJ UI + clinical case engine.)
const SkeletonTraining = lazy(() => import('../SkeletonTraining').then((m) => ({ default: m.SkeletonTraining })));
const ClinicalSimulator = lazy(() => import('../ClinicalSimulator').then((m) => ({ default: m.ClinicalSimulator })));

// Lightweight placeholder while a lazily-loaded workspace chunk arrives.
function WorkspaceLoading({ label = 'workspace' }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: 160, gap: 10, color: '#64748b', fontSize: 13 }}>
      <RefreshCw size={15} className="soma-spin" />
      Loading {label}…
    </div>
  );
}

export function ExplorerSidebar({
  isMobile,
  sidebarOpen,
  setSidebarOpen,
  showSettings,
  setShowSettings,
  activeTab,
  setActiveTab,
  setShowSkeleton,
  setHighlightedOrgans,
  skeletonTrainingState,
  setSkeletonTrainingState,
  handleSelectOrgan,
  setMessages,
  messages,
  activeOrgan,
  showBody,
  setShowBody,
  showSkeleton,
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
  enableArrhythmia,
  setEnableArrhythmia,
  setHeartbeatActive,
  bloodFlowEnabled,
  onToggleBloodFlow,
  selectedSystem,
  handleSelectSystem,
  systemMeshes,
  breathingActive,
  setBreathingActive,
  breathingRate,
  setBreathingRate,
  setShowVisceral,
  setVisceralSubsystems,
  heartbeatActive,
  heartbeatBpm,
  setHeartbeatBpm,
  jawSpeechActive,
  setJawSpeechActive,
  jawSpeechPhoneme,
  setJawSpeechPhoneme,
  jawSpeechAngle,
  setJawSpeechAngle,
  isAlphabetTourActive,
  runAlphabetTour,
  customPhonicsText,
  setCustomPhonicsText,
  playCustomTextSequence,
  playPhonemeWithAudio,
}) {
  return (
    <div style={isMobile ? {
      position: 'absolute',
      top: 0,
      right: 0,
      height: '100%',
      width: '100%',
      maxWidth: '320px',
      zIndex: 150,
      background: 'rgba(248, 250, 252, 0.5)',
      backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
      borderLeft: '1px solid rgba(226, 232, 240, 0.3)',
      transform: sidebarOpen ? 'translateX(0)' : 'translateX(100%)',
      transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
      display: 'flex',
      flexDirection: 'column',
      pointerEvents: sidebarOpen ? 'auto' : 'none'
    } : {
      width: sidebarOpen ? '280px' : '0px',
      minWidth: '0px',
      flexShrink: 0,
      flexGrow: 0,
      pointerEvents: sidebarOpen ? 'auto' : 'none',
      borderLeft: sidebarOpen ? '1px solid #e2e8f0' : 'none',
      display: 'flex',
      flexDirection: 'column',
      background: '#f8fafc',
      transition: 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1), border-left 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
      overflow: 'hidden',
      position: 'relative',
      order: 3,
      paddingTop: '57px',
      boxSizing: 'border-box'
    }}>
      {/* Explorer Header - Rendered only on mobile view (on desktop it is integrated in the top navigation bar) */}
      {isMobile && (
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: '57px', minHeight: '57px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={() => setSidebarOpen(false)}
              title="Close Sidebar"
              style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '6px', borderRadius: '6px', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }}
              onMouseOver={(e) => e.currentTarget.style.background = '#e2e8f0'}
              onMouseOut={(e) => e.currentTarget.style.background = 'none'}
            >
              <X size={18} />
            </button>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '700', color: '#0f172a', letterSpacing: '-0.025em', whiteSpace: 'nowrap' }}>SOMA Explorer</h2>
          </div>
          <button
            onClick={() => setShowSettings(!showSettings)}
            title="Settings"
            style={{
              border: 'none',
              background: 'none',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '6px',
              color: '#64748b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.2s'
            }}
            onMouseOver={(e) => e.currentTarget.style.background = '#e2e8f0'}
            onMouseOut={(e) => e.currentTarget.style.background = 'none'}
          >
            <Settings size={18} />
          </button>
        </div>
      )}

      {/* RIGHT SIDEBAR TABS: Explorer vs Skeleton Training vs Clinical Case Simulator */}
      <SidebarTabs
        sidebarOpen={sidebarOpen}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        setShowSkeleton={setShowSkeleton}
        setHighlightedOrgans={setHighlightedOrgans}
      />

      {activeTab === 'training' ? (
        <div style={{ flex: 1, overflowY: 'auto' }}>
          <Suspense fallback={<WorkspaceLoading label="Skeleton Training" />}>
            <SkeletonTraining
              trainingState={skeletonTrainingState}
              setTrainingState={setSkeletonTrainingState}
              onFocusRegion={(region) => {
                handleSelectOrgan(region);
                setShowSkeleton(true);
              }}
              setMessages={setMessages}
              messages={messages}
            />
          </Suspense>
        </div>
      ) : activeTab === 'clinical' ? (
        <div style={{ flex: 1, overflowY: 'auto' }}>
          <Suspense fallback={<WorkspaceLoading label="Clinical Simulator" />}>
            <ClinicalSimulator
              activeOrgan={activeOrgan}
              onSelectOrgan={handleSelectOrgan}
              setMessages={setMessages}
              messages={messages}
            />
          </Suspense>
        </div>
      ) : (
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <LayerControls
            isMobile={isMobile}
            showBody={showBody}
            setShowBody={setShowBody}
            showSkeleton={showSkeleton}
            setShowSkeleton={setShowSkeleton}
            showCardio={showCardio}
            setShowCardio={setShowCardio}
            showHeart={showHeart}
            setShowHeart={setShowHeart}
            showNervous={showNervous}
            handleToggleNervous={handleToggleNervous}
            showVisceral={showVisceral}
            handleToggleVisceral={handleToggleVisceral}
            showMuscular={showMuscular}
            setShowMuscular={setShowMuscular}
            showMuscularInsertions={showMuscularInsertions}
            setShowMuscularInsertions={setShowMuscularInsertions}
            layerOpacities={layerOpacities}
            setLayerOpacities={setLayerOpacities}
            nervousSubsystems={nervousSubsystems}
            handleToggleNervousSubsystem={handleToggleNervousSubsystem}
            handleSelectAllNervous={handleSelectAllNervous}
            visceralSubsystems={visceralSubsystems}
            handleToggleVisceralSubsystem={handleToggleVisceralSubsystem}
            handleSelectAllVisceral={handleSelectAllVisceral}
          />

          <ClippingControls
            clipX={clipX}
            setClipX={setClipX}
            clipEnabledX={clipEnabledX}
            setClipEnabledX={setClipEnabledX}
            clipY={clipY}
            setClipY={setClipY}
            clipEnabledY={clipEnabledY}
            setClipEnabledY={setClipEnabledY}
            clipZ={clipZ}
            setClipZ={setClipZ}
            clipEnabledZ={clipEnabledZ}
            setClipEnabledZ={setClipEnabledZ}
          />

          <PhysiologyControls
            enableArrhythmia={enableArrhythmia}
            setEnableArrhythmia={setEnableArrhythmia}
            setHeartbeatActive={setHeartbeatActive}
            bloodFlowEnabled={bloodFlowEnabled}
            onToggleBloodFlow={onToggleBloodFlow}
          />

          {/* Systems and Regions Explorer */}
          <SystemsExplorer
            selectedSystem={selectedSystem}
            handleSelectSystem={handleSelectSystem}
            isMobile={isMobile}
            systemMeshes={systemMeshes}
            activeOrgan={activeOrgan}
            handleSelectOrgan={handleSelectOrgan}
            setSidebarOpen={setSidebarOpen}
          />

          <AnimationsControls
            breathingActive={breathingActive}
            setBreathingActive={setBreathingActive}
            breathingRate={breathingRate}
            setBreathingRate={setBreathingRate}
            setShowVisceral={setShowVisceral}
            setVisceralSubsystems={setVisceralSubsystems}
            heartbeatActive={heartbeatActive}
            setHeartbeatActive={setHeartbeatActive}
            heartbeatBpm={heartbeatBpm}
            setHeartbeatBpm={setHeartbeatBpm}
            setShowHeart={setShowHeart}
            jawSpeechActive={jawSpeechActive}
            setJawSpeechActive={setJawSpeechActive}
            jawSpeechPhoneme={jawSpeechPhoneme}
            setJawSpeechPhoneme={setJawSpeechPhoneme}
            jawSpeechAngle={jawSpeechAngle}
            setJawSpeechAngle={setJawSpeechAngle}
            setShowSkeleton={setShowSkeleton}
            isAlphabetTourActive={isAlphabetTourActive}
            runAlphabetTour={runAlphabetTour}
            customPhonicsText={customPhonicsText}
            setCustomPhonicsText={setCustomPhonicsText}
            playCustomTextSequence={playCustomTextSequence}
            playPhonemeWithAudio={playPhonemeWithAudio}
          />
        </div>
      )}
    </div>
  );
}
