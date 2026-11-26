import React from 'react';

/**
 * Catches render-time crashes anywhere in the tree so users see a friendly
 * recovery screen instead of a blank page.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Console output only: never render error details into the UI.
    console.error('PrepPilot UI error:', error, info?.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="simple">
          <div className="simple-card">
            <div className="brand">
              <span className="mark">P</span>
              <b>PrepPilot</b>
            </div>
            <span className="eyebrow">SOMETHING WENT WRONG</span>
            <h1>The page stopped working</h1>
            <p>
              An unexpected error occurred while rendering this screen. Your
              account and interview history are safe — reload to continue.
            </p>
            <div className="actions">
              <button
                className="primary wide"
                onClick={() => window.location.reload()}
              >
                Reload the page
              </button>
              <button
                className="secondary wide"
                onClick={() => window.location.assign('/dashboard')}
              >
                Back to dashboard
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
