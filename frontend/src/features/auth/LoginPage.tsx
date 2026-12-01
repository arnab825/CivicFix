import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, Shield, User, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { PENDING_ROLE_COOKIE, setCookie } from '@/lib/cookies';
import { useAuthStore } from '@/store/authStore';
import type { Profile, UserRole } from '@/types';

export function LoginPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [portal, setPortal] = useState<UserRole>('citizen');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { setDemoRole, setProfile, signOut } = useAuthStore();
  const navigate = useNavigate();

  useEffect(() => {
    const portalErr = searchParams.get('portal_error');
    if (portalErr) {
      setError(portalErr);
      // Defer toast slightly so <Toaster /> is guaranteed mounted after OAuth redirect
      const timer = window.setTimeout(() => {
        toast.error(portalErr, { duration: 7000 });
      }, 100);
      const next = new URLSearchParams(searchParams);
      next.delete('portal_error');
      setSearchParams(next, { replace: true });
      return () => window.clearTimeout(timer);
    }
  }, [searchParams, setSearchParams]);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (!isSupabaseConfigured) {
      setError('Supabase is not configured in .env. Use Demo Access below to explore.');
      return;
    }
    setLoading(true);
    try {
      if (isSignUp) {
        const { error: err } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              requested_role: portal === 'field_worker' ? 'field_worker' : 'citizen',
            },
          },
        });
        if (err) throw err;
        toast.success('Verification email sent. Please check your inbox.');
        setMessage('Check your email for the verification link.');
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;

        // Enforce strict 1-account = 1-role lock on the backend
        try {
          const { data: verifiedProfile } = await api.post<Profile>('/auth/verify-portal', {
            expected_role: portal,
          });
          setProfile(verifiedProfile);
          toast.success('Signed in successfully.');
          if (verifiedProfile.role === 'administrator') navigate('/admin');
          else if (verifiedProfile.role === 'field_worker') navigate('/worker');
          else navigate('/dashboard');
        } catch (verifyErr: unknown) {
          await signOut();
          const detail = (verifyErr as { response?: { data?: { detail?: string } } })?.response?.data
            ?.detail;
          throw new Error(
            detail || 'This account belongs to a different portal and cannot sign in here.',
          );
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      setError(msg);
      toast.error(msg, { duration: 7000 });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    if (!isSupabaseConfigured) {
      setError('Supabase is not configured in .env. Use Demo Access below to explore.');
      return;
    }
    // Persist portal choice in a short-lived cookie so the backend can enforce role isolation after OAuth
    setCookie(PENDING_ROLE_COOKIE, portal, 600);
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/login`,
        queryParams:
          portal === 'field_worker'
            ? { requested_role: 'field_worker' }
            : undefined,
      },
    });
    if (err) setError(err.message);
  };

  const handleDemoLogin = (role: UserRole) => {
    setDemoRole(role);
    toast.success(`Switched to Demo ${role.replace('_', ' ')} mode`);
    if (role === 'administrator') navigate('/admin');
    else if (role === 'field_worker') navigate('/worker');
    else navigate('/dashboard');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-[#E5EBE7] bg-white shadow-sm md:grid-cols-12">
        {/* Left Brand Panel */}
        <div className="flex flex-col justify-between bg-[#176B4D] p-8 text-white md:col-span-5">
          <div className="space-y-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-sm font-bold text-[#176B4D]">
                C
              </div>
              <span className="text-base font-semibold tracking-tight">CivicFix</span>
            </div>
            <h2 className="text-2xl font-bold leading-snug">
              {portal === 'administrator'
                ? 'Operations Console & Governance'
                : portal === 'field_worker'
                  ? 'Field Operations & Resolution'
                  : 'Building Cleaner, Safer Communities'}
            </h2>
            <p className="text-xs leading-relaxed text-white/85">
              {portal === 'administrator'
                ? 'Authorized municipal portal for verifying reports, assigning departments, and monitoring resolution SLAs.'
                : portal === 'field_worker'
                  ? 'View assigned municipal tasks, update work progress on-site, and upload before-and-after completion evidence.'
                  : 'Connect citizens, municipal administrators, and field workers to turn public complaints into visible action.'}
            </p>
            <ul className="space-y-2.5 pt-2 text-xs text-white/90">
              {(portal === 'administrator'
                ? [
                    'Report Verification & Triage',
                    'Department & Worker Assignment',
                    'Audit Logs & SLA Monitoring',
                  ]
                : portal === 'field_worker'
                  ? [
                      'Clear Work Assignments',
                      'Live Map & Location Details',
                      'Before & After Photo Evidence',
                    ]
                  : [
                      'Transparent Issue Tracking',
                      'Location & Photo-Backed Reports',
                      'Verified Municipal Resolution',
                    ]
              ).map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#E8F1EC]" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-8 border-t border-white/15 pt-4 text-[11px] text-white/75">
            Every report matters. Every improvement counts.
          </p>
        </div>

        {/* Right Form Panel */}
        <div className="p-6 sm:p-8 md:col-span-7">
          {/* Dual Portal Switcher + Admin Icon */}
          <div className="mb-5 flex items-center justify-between gap-2">
            <div className="grid flex-1 grid-cols-2 gap-1.5 rounded-xl border border-[#E5EBE7] bg-[#F8FAF9] p-1">
              {[
                { role: 'citizen' as const, label: 'Citizen', Icon: User },
                { role: 'field_worker' as const, label: 'Worker', Icon: Wrench },
              ].map(({ role, label, Icon }) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setPortal(role)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors ${
                    portal === role
                      ? 'bg-[#176B4D] text-white shadow-2xs'
                      : 'text-[#68766F] hover:text-[#17231E]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              title="Admin Portal"
              aria-label="Admin Portal"
              onClick={() => {
                setPortal('administrator');
                setIsSignUp(false);
                setEmail('');
              }}
              className={`rounded-xl border p-2.5 transition-colors ${
                portal === 'administrator'
                  ? 'border-[#176B4D] bg-[#176B4D] text-white'
                  : 'border-[#E5EBE7] bg-[#F8FAF9] text-[#68766F] hover:text-[#17231E]'
              }`}
            >
              <Shield className="h-4 w-4" />
            </button>
          </div>

        <h1 className="text-xl font-semibold text-[#17231E]">
          {portal === 'administrator'
            ? 'Staff Sign In'
            : isSignUp
              ? `Create a ${portal === 'field_worker' ? 'Worker' : 'Citizen'} account`
              : `Sign in — ${portal === 'field_worker' ? 'Worker' : 'Citizen'} Portal`}
        </h1>
        <p className="mt-1 text-sm text-[#68766F]">
          {portal === 'administrator'
            ? 'Enter authorized administrator credentials to proceed.'
            : portal === 'field_worker'
              ? 'Access your assigned field tasks and update resolution progress.'
              : 'Report public infrastructure problems and track their resolution.'}
        </p>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-[#D94B4B]">
            {error}
          </div>
        )}
        {message && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-[#E8F1EC] p-3 text-sm text-[#176B4D]">
            {message}
          </div>
        )}

        <form onSubmit={handleEmailAuth} className="mt-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#17231E]">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#17231E]">Password</label>
            <div className="relative mt-1">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-[#E5EBE7] py-2 pl-3 pr-10 text-sm focus:border-[#176B4D] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-2 text-[#68766F] hover:text-[#17231E]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#176B4D] py-2.5 text-sm font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
          >
            {loading ? 'Please wait...' : isSignUp ? 'Create Account' : 'Sign In'}
          </button>
        </form>

        {/* Google OAuth: citizens and workers (not admins) */}
        {portal !== 'administrator' && (
          <>
            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#E5EBE7]" />
              <span className="text-xs text-[#68766F]">OR</span>
              <div className="h-px flex-1 bg-[#E5EBE7]" />
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#E5EBE7] bg-white py-2.5 text-sm font-medium text-[#17231E] hover:bg-[#F8FAF9]"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              Continue with Google
            </button>
          </>
        )}

        {portal !== 'administrator' && (
          <p className="mt-4 text-center text-sm text-[#68766F]">
            {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button
              type="button"
              onClick={() => setIsSignUp(!isSignUp)}
              className="font-medium text-[#176B4D] hover:underline"
            >
              {isSignUp ? 'Sign in' : 'Sign up'}
            </button>
          </p>
        )}
        </div>
      </div>

      {/* Demo Access */}
      <div className="rounded-xl border border-[#E5EBE7] bg-white p-6 shadow-2xs">
        <h2 className="text-sm font-semibold text-[#17231E]">Demo Mode Access</h2>
        <p className="mt-1 text-xs text-[#68766F]">
          Explore CivicFix immediately as any role without creating an account.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => handleDemoLogin('citizen')}
            className="flex items-center justify-center gap-2 rounded-lg border border-[#E5EBE7] px-3 py-2 text-xs font-medium text-[#17231E] hover:bg-[#E8F1EC] hover:text-[#176B4D]"
          >
            <User className="h-3.5 w-3.5" />
            Citizen
          </button>
          <button
            type="button"
            onClick={() => handleDemoLogin('administrator')}
            className="flex items-center justify-center gap-2 rounded-lg border border-[#E5EBE7] px-3 py-2 text-xs font-medium text-[#17231E] hover:bg-[#E8F1EC] hover:text-[#176B4D]"
          >
            <Shield className="h-3.5 w-3.5" />
            Admin
          </button>
          <button
            type="button"
            onClick={() => handleDemoLogin('field_worker')}
            className="flex items-center justify-center gap-2 rounded-lg border border-[#E5EBE7] px-3 py-2 text-xs font-medium text-[#17231E] hover:bg-[#E8F1EC] hover:text-[#176B4D]"
          >
            <Wrench className="h-3.5 w-3.5" />
            Worker
          </button>
        </div>
      </div>
    </div>
  );
}
