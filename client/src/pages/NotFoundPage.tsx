import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Terminal, ArrowLeft } from 'lucide-react';
import { ThemeToggle } from '../components/shared/ThemeToggle';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-bg-canvas text-text-main flex flex-col items-center justify-center p-6 relative animate-fade-in">
      <Helmet>
        <title>404 — Page Not Found | AlgoForge</title>
      </Helmet>

      <div className="absolute top-5 right-6">
        <ThemeToggle />
      </div>

      <div className="surface-card p-8 max-w-md w-full text-center space-y-5">
        <div className="mx-auto w-14 h-14 bg-brand-primary/12 border border-brand-primary/25 rounded-xl flex items-center justify-center">
          <Terminal className="w-7 h-7 text-brand-primary" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-mono uppercase tracking-widest text-brand-primary">
            Error 404
          </p>
          <h1 className="text-3xl font-bold text-text-main tracking-tight">Route not found</h1>
          <p className="text-sm text-text-muted">
            The page you requested does not exist or may have been moved.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link to="/" className="btn-primary text-xs px-5 py-2.5">
            <ArrowLeft className="w-4 h-4" />
            Go Home
          </Link>
          <Link to="/discover" className="btn-secondary text-xs px-5 py-2.5">
            Discover Sheets
          </Link>
        </div>
      </div>
    </div>
  );
}
