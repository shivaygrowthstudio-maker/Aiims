import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'ऐप में एक तकनीकी त्रुटि आई है।',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('AIIMS HOSPITAL ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let readable = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed?.error) {
          readable = `डेटाबेस अनुमति त्रुटि: ${parsed.error}`;
        }
      } catch {
        // Keep original message
      }

      return (
        <div className="min-h-screen bg-[#F6F8F8] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-8 text-center">
            <div className="w-12 h-12 mx-auto rounded-full bg-red-50 text-[#DC2626] flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-[#112224] mb-2">
              कुछ समय के लिए समस्या आई है
            </h1>
            <p className="text-sm text-[#4B6063] mb-6 break-words">{readable}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0F766E] text-white font-semibold hover:bg-[#115E59] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              पेज दोबारा लोड करें
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
