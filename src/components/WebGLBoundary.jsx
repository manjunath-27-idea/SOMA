import { Component } from 'react';

/**
 * WebGLBoundary — keeps a GPU/WebGL failure inside the 3D viewport.
 *
 * The root ErrorBoundary in main.jsx catches render errors for the whole app,
 * which is the wrong blast radius: a lost WebGL context or a single bad mesh
 * should not take the chat, settings, and tabs down with it.
 *
 * This boundary:
 *   - catches render errors from <Canvas> and shows a compact overlay;
 *   - listens for `webglcontextlost` / `webglcontextrestored` (capture phase on
 *     the wrapper, because those events do not bubble) and offers a recovery
 *     button without unmounting the rest of SOMA.
 */
export default class WebGLBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, contextLost: false };
    this.wrapperRef = null;
    this._attachedEl = null;
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[SOMA] 3D viewport error:', error, info);
  }

  componentDidMount() {
    this.attachContextListeners();
  }

  componentDidUpdate() {
    // The canvas can be replaced (StrictMode / remount); re-attach if needed.
    this.attachContextListeners();
  }

  componentWillUnmount() {
    this.detachContextListeners();
  }

  attachContextListeners() {
    const el = this.wrapperRef;
    if (!el || el === this._attachedEl) return;
    this.detachContextListeners();
    this._attachedEl = el;
    this._onLost = (event) => {
      // Required so the browser will attempt to restore the context.
      event.preventDefault();
      console.warn('[SOMA] WebGL context lost — the rest of the app stays usable.');
      this.setState({ contextLost: true });
    };
    this._onRestored = () => {
      console.info('[SOMA] WebGL context restored.');
      this.setState({ contextLost: false });
    };
    el.addEventListener('webglcontextlost', this._onLost, true);
    el.addEventListener('webglcontextrestored', this._onRestored, true);
  }

  detachContextListeners() {
    const el = this._attachedEl;
    if (!el) return;
    if (this._onLost) el.removeEventListener('webglcontextlost', this._onLost, true);
    if (this._onRestored) el.removeEventListener('webglcontextrestored', this._onRestored, true);
    this._attachedEl = null;
  }

  handleReload = () => {
    // A fresh document is the reliable way to recreate a GPU context.
    window.location.reload();
  };

  render() {
    const { hasError, error, contextLost } = this.state;
    const broken = hasError || contextLost;

    return (
      <div
        ref={(node) => { this.wrapperRef = node; }}
        style={{ position: 'relative', width: '100%', height: '100%', minHeight: 0 }}
      >
        {this.props.children}

        {broken && (
          <div
            role="alert"
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              padding: 24,
              textAlign: 'center',
              background: 'rgba(248, 250, 252, 0.96)',
              backdropFilter: 'blur(6px)',
              zIndex: 5,
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
              The 3D viewport stopped responding
            </div>
            <div style={{ fontSize: 12, color: '#475569', maxWidth: 360, lineHeight: 1.5 }}>
              {contextLost
                ? 'The GPU context was lost. Your chat, settings, and tabs still work; reload to bring the model back.'
                : 'A rendering error was contained so the rest of SOMA can keep running.'}
            </div>
            {hasError && error?.message && (
              <code style={{ fontSize: 11, color: '#b91c1c', maxWidth: 420, overflowWrap: 'anywhere' }}>
                {error.message}
              </code>
            )}
            <button
              onClick={this.handleReload}
              style={{
                marginTop: 4,
                padding: '7px 14px',
                fontSize: 12,
                fontWeight: 700,
                color: '#fff',
                background: '#2563eb',
                border: 'none',
                borderRadius: 6,
                cursor: 'pointer',
              }}
            >
              Reload SOMA
            </button>
          </div>
        )}
      </div>
    );
  }
}
