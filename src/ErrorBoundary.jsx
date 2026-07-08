import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("SOMA Render Crash caught by ErrorBoundary:", error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          height: '100%',
          minHeight: '400px',
          background: 'rgba(254, 242, 242, 0.4)',
          backdropFilter: 'blur(16px)',
          borderRadius: '16px',
          border: '1px solid rgba(239, 68, 68, 0.2)',
          padding: '24px',
          boxSizing: 'border-box',
          textAlign: 'center',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            background: '#fee2e2',
            color: '#ef4444',
            marginBottom: '16px',
            animation: 'pulse 2s infinite'
          }}>
            <AlertTriangle size={28} />
          </div>
          
          <h3 style={{
            fontSize: '18px',
            fontWeight: '700',
            color: '#991b1b',
            margin: '0 0 8px 0'
          }}>
            Rendering Engine Error
          </h3>
          
          <p style={{
            fontSize: '13px',
            color: '#7f1d1d',
            maxWidth: '320px',
            lineHeight: '1.5',
            margin: '0 0 20px 0'
          }}>
            An unexpected error occurred while loading or rendering the 3D anatomical models. This can sometimes happen due to temporary WebGL context loss.
          </p>
          
          <button
            onClick={this.handleReload}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 20px',
              fontSize: '14px',
              fontWeight: '600',
              color: '#ffffff',
              background: 'linear-gradient(135deg, #ef4444, #dc2626)',
              border: 'none',
              borderRadius: '8px',
              boxShadow: '0 4px 12px rgba(239, 68, 68, 0.2)',
              cursor: 'pointer',
              transition: 'transform 0.15s, box-shadow 0.15s',
              outline: 'none'
            }}
            onMouseDown={(e) => e.currentTarget.style.transform = 'scale(0.97)'}
            onMouseUp={(e) => e.currentTarget.style.transform = 'scale(1)'}
            onMouseEnter={(e) => e.currentTarget.style.boxShadow = '0 6px 16px rgba(239, 68, 68, 0.3)'}
            onMouseLeave={(e) => e.currentTarget.style.boxShadow = '0 4px 12px rgba(239, 68, 68, 0.2)'}
          >
            <RefreshCw size={16} />
            Reload Page
          </button>

          <style>{`
            @keyframes pulse {
              0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.4); }
              70% { transform: scale(1.05); box-shadow: 0 0 0 8px rgba(239, 68, 68, 0); }
              100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
            }
          `}</style>
        </div>
      );
    }

    return this.props.children;
  }
}
