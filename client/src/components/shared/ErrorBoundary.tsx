import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in React ErrorBoundary:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-bg-canvas p-4">
          <div className="surface-card max-w-md w-full p-8 border-danger/30 text-center space-y-6">
            <div className="w-14 h-14 bg-danger/10 text-danger rounded-full flex items-center justify-center mx-auto">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-text-main">Something went wrong</h2>
              <p className="text-sm text-text-muted">
                An unexpected error occurred in the application. Please reload to continue.
              </p>
            </div>
            {import.meta.env.DEV && this.state.error && (
              <div className="bg-bg-elevated p-4 rounded-lg border border-border-subtle text-left overflow-auto max-h-40">
                <pre className="text-xs text-danger font-mono whitespace-pre-wrap">
                  {this.state.error.message}
                </pre>
              </div>
            )}
            <button
              type="button"
              onClick={this.handleReload}
              className="btn-primary w-full"
            >
              <RefreshCcw className="w-4 h-4" />
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
