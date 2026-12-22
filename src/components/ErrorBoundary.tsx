import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(readable) as { error?: string };
      if (parsed?.error) readable = parsed.error;
    } catch {
      // plain error string
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FFA4D3] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl sticker-card bg-[#FFF5F0] p-8 text-center">
            <span className="inline-flex items-center rounded-full border-[1.5px] border-[#1E110E] bg-[#F15E48] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FFF5F0]">
              Unexpected error
            </span>
            <h1 className="mt-4 font-display text-2xl font-black uppercase tracking-tight text-[#1E110E]">
              Something went wrong
            </h1>
            <p className="mt-3 text-sm text-[#5E4742] break-words">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-6 lime-pill inline-flex items-center justify-center px-6 py-3 text-xs font-extrabold uppercase tracking-wider min-h-[44px]"
            >
              Reload Bakbak
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
