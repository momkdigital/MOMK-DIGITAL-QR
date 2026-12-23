import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected application error' };
  }

  componentDidCatch(error: Error): void {
    console.error('Restro Desk boundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="aurora-canvas flex items-center justify-center p-6">
          <div className="glass-surface rounded-3xl max-w-md w-full p-6 text-center">
            <h1 className="text-xl font-semibold text-zinc-100">Something went wrong</h1>
            <p className="text-sm text-zinc-400 mt-2">
              Please reload the page to restore your restaurant desk.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-5 min-h-[44px] rounded-xl bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 transition"
            >
              Reload app
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
