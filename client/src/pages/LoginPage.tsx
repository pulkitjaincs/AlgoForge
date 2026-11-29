import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useLogin } from '../hooks/useAuth';
import { extractApiError } from '../api/client';

interface LocationState {
  from?: {
    pathname?: string;
    search?: string;
    hash?: string;
  };
}

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const login = useLogin();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as LocationState | null;
  const fromPath = state?.from?.pathname
    ? `${state.from.pathname}${state.from.search || ''}${state.from.hash || ''}`
    : '/app/dashboard';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    login.mutate(
      { email: email.trim(), password },
      {
        onSuccess: () => navigate(fromPath, { replace: true }),
      }
    );
  };

  return (
    <div className="animate-fade-in">
      <Helmet>
        <title>Sign In — AlgoForge</title>
      </Helmet>

      <div className="text-center mb-7">
        <h2 className="text-2xl font-bold text-text-main mb-1.5">Welcome back</h2>
        <p className="text-sm text-text-muted">Sign in to continue your DSA workspace</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {login.isError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 bg-danger/10 border border-danger/25 text-danger text-xs p-3 rounded-lg"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{extractApiError(login.error, 'Invalid email or password.')}</span>
          </div>
        )}

        <div>
          <label htmlFor="login-email" className="input-label">
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            className="input-field"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="login-password" className="input-label">
            Password
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              className="input-field pr-10"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-main cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={login.isPending}
          className="btn-primary w-full py-2.5 mt-2"
        >
          {login.isPending ? 'Signing in...' : 'Sign in to account'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-text-muted">
        Don&apos;t have an account?{' '}
        <Link
          to="/register"
          state={state}
          className="text-brand-primary hover:underline font-semibold"
        >
          Sign up for free
        </Link>
      </p>
    </div>
  );
}
