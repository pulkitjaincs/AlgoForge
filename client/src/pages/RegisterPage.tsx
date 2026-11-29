import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useRegister } from '../hooks/useAuth';
import { extractApiError } from '../api/client';

interface LocationState {
  from?: {
    pathname?: string;
    search?: string;
    hash?: string;
  };
}

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const register = useRegister();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as LocationState | null;
  const fromPath = state?.from?.pathname
    ? `${state.from.pathname}${state.from.search || ''}${state.from.hash || ''}`
    : '/app/dashboard';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    register.mutate(
      { name: name.trim(), email: email.trim(), password },
      {
        onSuccess: () => navigate(fromPath, { replace: true }),
      }
    );
  };

  return (
    <div className="animate-fade-in">
      <Helmet>
        <title>Create Account — AlgoForge</title>
      </Helmet>

      <div className="text-center mb-7">
        <h2 className="text-2xl font-bold text-text-main mb-1.5">Create an account</h2>
        <p className="text-sm text-text-muted">Start forging your path to mastery</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {register.isError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 bg-danger/10 border border-danger/25 text-danger text-xs p-3 rounded-lg"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {extractApiError(
                register.error,
                'Could not create account. Please check your details.'
              )}
            </span>
          </div>
        )}

        <div>
          <label htmlFor="register-name" className="input-label">
            Full Name
          </label>
          <input
            id="register-name"
            type="text"
            required
            autoComplete="name"
            className="input-field"
            placeholder="John Doe"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="register-email" className="input-label">
            Email address
          </label>
          <input
            id="register-email"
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
          <label htmlFor="register-password" className="input-label">
            Password
          </label>
          <div className="relative">
            <input
              id="register-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              autoComplete="new-password"
              className="input-field pr-10"
              placeholder="Min. 8 characters"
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
          <p className="text-[11px] text-text-muted mt-1">
            At least 8 characters with 1 letter and 1 number.
          </p>
        </div>

        <div className="flex items-start gap-2.5 pt-1">
          <input
            type="checkbox"
            id="terms"
            required
            className="mt-0.5 rounded border-border-strong bg-bg-elevated text-brand-primary"
          />
          <label htmlFor="terms" className="text-xs text-text-muted leading-relaxed">
            I confirm that I am creating a personal AlgoForge study workspace and agree to responsible platform usage.
          </label>
        </div>

        <button
          type="submit"
          disabled={register.isPending}
          className="btn-primary w-full py-2.5 mt-2"
        >
          {register.isPending ? 'Creating account...' : 'Create free account'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-text-muted">
        Already have an account?{' '}
        <Link
          to="/login"
          state={state}
          className="text-brand-primary hover:underline font-semibold"
        >
          Sign in here
        </Link>
      </p>
    </div>
  );
}
