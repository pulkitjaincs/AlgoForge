import { Outlet, Link, Navigate } from 'react-router-dom';
import { BookOpen, ArrowLeft } from 'lucide-react';
import { ThemeToggle } from '../components/shared/ThemeToggle';
import { ServerWakingBanner } from '../components/shared/ServerWakingBanner';
import { LoadingSpinner } from '../components/shared/LoadingSpinner';
import { useUser } from '../hooks/useAuth';

export default function AuthLayout() {
  const { data: user, isLoading } = useUser();

  if (isLoading) {
    return <LoadingSpinner fullScreen label="Checking session..." />;
  }

  if (user) {
    return <Navigate to="/app" replace />;
  }

  return (
    <div className="min-h-screen bg-bg-canvas flex flex-col">
      <ServerWakingBanner />
      <div className="flex-1 flex flex-col md:flex-row">
        {/* Left side - Editorial Branding */}
        <div className="hidden md:flex md:w-1/2 lg:w-[52%] bg-bg-surface border-r border-border-subtle flex-col justify-between p-12">
          <div>
            <Link to="/" className="flex items-center gap-2.5 font-bold text-xl text-text-main w-fit">
              <div className="p-2 bg-brand-primary/12 border border-brand-primary/25 rounded-lg">
                <BookOpen className="w-5 h-5 text-brand-primary" />
              </div>
              <span>AlgoForge</span>
            </Link>
          </div>

          <div className="max-w-lg space-y-4">
            <p className="text-xs font-mono uppercase tracking-wider text-brand-primary">
              Precision Editorial Studio
            </p>
            <h1 className="text-4xl font-bold text-text-main leading-tight tracking-tight">
              Master algorithms, <br />
              one deliberate rep at a time.
            </h1>
            <p className="text-sm text-text-muted leading-relaxed">
              Track hierarchical problem sheets, SM-2 spaced repetition intervals, cross-platform ratings, and Socratic AI hints in one distraction-free workspace.
            </p>
          </div>

          <div className="text-xs font-mono text-text-muted">
            Ctrl+K command palette · SM-2 retention · Multi-platform telemetry
          </div>
        </div>

        {/* Right side - Form */}
        <div className="flex-1 flex flex-col justify-center py-12 px-6 sm:px-12 lg:px-20 relative">
          <div className="absolute top-5 right-6">
            <ThemeToggle />
          </div>

          <Link
            to="/"
            className="absolute top-6 left-6 md:hidden flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-text-main"
          >
            <ArrowLeft className="w-4 h-4" /> Home
          </Link>

          <div className="mx-auto w-full max-w-md">
            <div className="md:hidden flex items-center gap-2 font-bold text-xl text-text-main mb-8 justify-center">
              <BookOpen className="w-5 h-5 text-brand-primary" />
              AlgoForge
            </div>

            <div className="surface-card p-8 shadow-lg">
              <Outlet />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
