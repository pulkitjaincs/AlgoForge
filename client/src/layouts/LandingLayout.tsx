import { Outlet, Link, useNavigate } from 'react-router-dom';
import { BookOpen, LogOut, LayoutDashboard, Compass } from 'lucide-react';
import { ThemeToggle } from '../components/shared/ThemeToggle';
import { ServerWakingBanner } from '../components/shared/ServerWakingBanner';
import { useEffect, useState } from 'react';
import { useUser } from '../hooks/useAuth';
import { authApi } from '../api/auth';
import { useQueryClient } from '@tanstack/react-query';

export default function LandingLayout() {
  const [scrolled, setScrolled] = useState(false);
  const { data: user } = useUser();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleLogout = async () => {
    try {
      await authApi.logout();
      queryClient.clear();
      navigate('/');
    } catch (err) {
      console.error('Logout failed', err);
    }
  };

  return (
    <div className="min-h-screen bg-bg-canvas text-text-main flex flex-col">
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-colors duration-150 ${
          scrolled
            ? 'bg-bg-surface/95 border-b border-border-subtle py-3'
            : 'bg-transparent py-4'
        }`}
      >
        <ServerWakingBanner />
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2 font-bold text-lg text-text-main">
              <div className="p-1.5 bg-brand-primary/12 border border-brand-primary/25 rounded-lg">
                <BookOpen className="w-4 h-4 text-brand-primary" />
              </div>
              <span>AlgoForge</span>
            </Link>
            <Link
              to="/discover"
              className="hidden sm:inline-flex items-center gap-1.5 text-sm font-medium text-text-muted hover:text-text-main transition-colors"
            >
              <Compass className="w-4 h-4" />
              Explore Sheets
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            <div className="h-5 w-px bg-border-subtle hidden sm:block" />

            {user ? (
              <>
                <Link to="/app/dashboard" className="btn-primary py-1.5 px-3.5 text-xs">
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  Dashboard
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-ghost hidden sm:inline-flex text-danger"
                >
                  <LogOut className="w-4 h-4" />
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-ghost hidden sm:inline-flex">
                  Sign In
                </Link>
                <Link to="/register" className="btn-primary py-1.5 px-3.5 text-xs">
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 pt-20">
        <Outlet />
      </main>

      <footer className="border-t border-border-subtle mt-16 bg-bg-surface py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-2 font-semibold text-sm text-text-main">
            <BookOpen className="w-4 h-4 text-brand-primary" />
            AlgoForge &copy; {new Date().getFullYear()}
          </div>
          <div className="flex items-center gap-6 text-xs text-text-muted">
            <Link to="/discover" className="hover:text-text-main transition-colors">
              Discover Sheets
            </Link>
            <span>Precision DSA preparation studio.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
