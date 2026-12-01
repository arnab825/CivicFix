import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, Eye, EyeOff, KeyRound, Mail, Trash2, User } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';

export function ProfilePage() {
  const { profile, setProfile, signOut } = useAuthStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isRecoveryRedirect = searchParams.get('recovery') === '1';

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [avatarError, setAvatarError] = useState(false);
  const [saving, setSaving] = useState(false);

  const [passwordMode, setPasswordMode] = useState<'direct' | 'otp'>('direct');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (isRecoveryRedirect) {
      toast.success('Email link verified! Enter your new password below.');
    }
  }, [isRecoveryRedirect]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await api.post('/auth/me/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setProfile(data);
      setAvatarError(false);
      toast.success('Profile photo updated!');
    } catch {
      toast.error('Failed to upload profile photo.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.patch('/auth/me', {
        full_name: fullName,
        phone: phone.trim() || null,
      });
      setProfile(data);
      setPhone(data.phone ?? '');
      toast.success('Profile updated successfully.');
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      const msg =
        Array.isArray(detail) && detail[0]?.msg
          ? String(detail[0].msg)
          : typeof detail === 'string'
            ? detail
            : 'Failed to update profile. Check phone number format.';
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }
    setUpdatingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      toast.success('Password updated successfully.');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleResetEmail = async () => {
    if (!profile?.email || resendCooldown > 0) return;
    setSendingOtp(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(profile.email, {
        redirectTo: `${window.location.origin}/profile?recovery=1`,
      });
      if (error) throw error;
      setOtpSent(true);
      setResendCooldown(60);
      toast.success('Verification email sent! Check your inbox for the link or 6-digit OTP.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to send verification email.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleOtpPasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.email) return;
    if (!/^\d{6}$/.test(otpCode.trim())) {
      toast.error('Please enter the 6-digit OTP code from your email.');
      return;
    }
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }
    setUpdatingPassword(true);
    try {
      const { error: otpErr } = await supabase.auth.verifyOtp({
        email: profile.email,
        token: otpCode.trim(),
        type: 'recovery',
      });
      if (otpErr) throw otpErr;
      const { error: pwErr } = await supabase.auth.updateUser({ password: newPassword });
      if (pwErr) throw pwErr;
      toast.success('OTP verified and password updated!');
      setOtpCode('');
      setOtpSent(false);
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMode('direct');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Invalid or expired OTP.');
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm('Are you sure you want to permanently delete your CivicFix account?')) {
      return;
    }
    setDeleting(true);
    try {
      await api.delete('/auth/me');
      await signOut();
      toast.success('Your account has been deleted.');
      navigate('/');
    } catch {
      toast.error('Failed to delete account.');
    } finally {
      setDeleting(false);
    }
  };

  const isAdmin = profile?.role === 'administrator';
  const isWorker = profile?.role === 'field_worker';

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
          {isAdmin ? 'Administrator Profile' : isWorker ? 'Field Worker Profile' : 'Citizen Profile'}
        </h1>
        <p className="mt-1 text-sm text-[#68766F]">
          {isAdmin
            ? 'Manage your staff account details and security settings.'
            : isWorker
              ? 'Manage your field operations account, contact number, and security.'
              : 'Manage your CivicFix account details, password, and preferences.'}
        </p>
      </div>

      {/* Account Details */}
      <div className="rounded-xl border border-[#E5EBE7] bg-white p-6 shadow-2xs">
        <div className="flex items-center gap-4 border-b border-[#E5EBE7] pb-5">
          {profile?.avatar_url && !avatarError ? (
            <img
              src={profile.avatar_url}
              alt={profile.full_name}
              referrerPolicy="no-referrer"
              onError={() => setAvatarError(true)}
              className="h-14 w-14 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#E8F1EC] text-lg font-semibold text-[#176B4D]">
              {profile?.full_name?.charAt(0).toUpperCase() ?? <User className="h-6 w-6" />}
            </div>
          )}
          <div>
            <div className="text-base font-semibold text-[#17231E]">{profile?.full_name}</div>
            <div className="text-xs text-[#68766F]">{profile?.email}</div>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="inline-block rounded-full bg-[#E8F1EC] px-2.5 py-0.5 text-[11px] font-medium capitalize text-[#176B4D]">
                {profile?.role.replace('_', ' ')}
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#E5EBE7] bg-[#F8FAF9] px-2 py-0.5 text-[11px] font-medium text-[#17231E] hover:bg-[#E8F1EC]">
                <Camera className="h-3 w-3" />
                {uploadingAvatar ? 'Uploading...' : 'Change Photo'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingAvatar}
                  onChange={handleAvatarUpload}
                />
              </label>
            </div>
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#17231E]">Email</label>
            <input
              type="email"
              disabled
              value={profile?.email ?? ''}
              className="mt-1 w-full rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2 text-sm text-[#68766F]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#17231E]">Full Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
            />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-[#17231E]">Phone (Optional)</label>
              {profile?.phone && (
                <span className="rounded-full bg-[#E8F1EC] px-2 py-0.5 text-[11px] font-medium text-[#176B4D]">
                  Verified E.164
                </span>
              )}
            </div>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-[#68766F]">
              Validated with open-source E.164 format (e.g. +91 98765 43210 or 10-digit mobile).
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#176B4D] px-5 py-2 text-sm font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>

      {/* Password & Security */}
      <div className="rounded-xl border border-[#E5EBE7] bg-white p-6 shadow-2xs">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h2 className="text-base font-semibold text-[#17231E]">Password &amp; Security</h2>
          <div className="inline-flex rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-1">
            <button
              type="button"
              onClick={() => setPasswordMode('direct')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                passwordMode === 'direct'
                  ? 'bg-[#176B4D] text-white'
                  : 'text-[#68766F] hover:text-[#17231E]'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Direct Change
            </button>
            <button
              type="button"
              onClick={() => setPasswordMode('otp')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                passwordMode === 'otp'
                  ? 'bg-[#176B4D] text-white'
                  : 'text-[#68766F] hover:text-[#17231E]'
              }`}
            >
              <Mail className="h-3.5 w-3.5" />
              Email Link / 6-Digit OTP
            </button>
          </div>
        </div>

        {isRecoveryRedirect && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-[#E8F1EC] px-3 py-2 text-xs font-medium text-[#176B4D]">
            Email link verified! Enter your new password below and save.
          </div>
        )}

        {passwordMode === 'direct' ? (
          <form onSubmit={handlePasswordUpdate} autoComplete="off" className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-[#17231E]">New Password</label>
                <div className="relative mt-1">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    name="new-password"
                    autoComplete="new-password"
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-[#E5EBE7] py-2 pl-3 pr-10 text-sm focus:border-[#176B4D] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2 text-[#68766F] hover:text-[#17231E]"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#17231E]">Confirm Password</label>
                <div className="relative mt-1">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    name="confirm-password"
                    autoComplete="new-password"
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-[#E5EBE7] py-2 pl-3 pr-10 text-sm focus:border-[#176B4D] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2 text-[#68766F] hover:text-[#17231E]"
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#68766F]">
                {newPassword.length > 0 && confirmPassword.length > 0 ? (
                  newPassword === confirmPassword ? (
                    <span className="font-medium text-[#176B4D]">✓ Passwords match</span>
                  ) : (
                    <span className="font-medium text-[#D94B4B]">Passwords do not match</span>
                  )
                ) : (
                  <span>Minimum 6 characters required.</span>
                )}
              </div>
              <button
                type="submit"
                disabled={updatingPassword}
                className="rounded-lg bg-[#176B4D] px-5 py-2 text-sm font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
              >
                {updatingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4 space-y-4">
            {!otpSent ? (
              <div className="rounded-xl border border-[#E5EBE7] bg-[#F8FAF9] p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E8F1EC] text-[#176B4D]">
                    <Mail className="h-4 w-4" />
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="font-semibold text-[#17231E]">
                      Verify via Email Link or 6-Digit OTP
                    </div>
                    <p className="text-[#68766F]">
                      We will send a verification email to{' '}
                      <span className="font-medium text-[#17231E]">{profile?.email}</span>. You can
                      either click the direct reset link or enter the 6-digit OTP code here.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={sendingOtp}
                    onClick={handleResetEmail}
                    className="rounded-lg bg-[#176B4D] px-4 py-2 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
                  >
                    {sendingOtp ? 'Sending...' : 'Send Verification Email'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOtpSent(true)}
                    className="text-xs font-medium text-[#176B4D] hover:underline"
                  >
                    I already have a 6-digit OTP
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleOtpPasswordUpdate} autoComplete="off" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F8FAF9] px-3 py-2 text-xs text-[#68766F]">
                  <span>Enter the 6-digit OTP from your email (or click the link directly).</span>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || sendingOtp}
                    onClick={handleResetEmail}
                    className="font-medium text-[#176B4D] hover:underline disabled:opacity-50"
                  >
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Email'}
                  </button>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#17231E]">6-Digit OTP</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 font-mono text-sm tracking-widest focus:border-[#176B4D] focus:outline-none sm:max-w-xs"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-[#17231E]">New Password</label>
                    <div className="relative mt-1">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        name="otp-new-password"
                        autoComplete="new-password"
                        minLength={6}
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-lg border border-[#E5EBE7] py-2 pl-3 pr-10 text-sm focus:border-[#176B4D] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-2 text-[#68766F] hover:text-[#17231E]"
                      >
                        {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#17231E]">Confirm Password</label>
                    <div className="relative mt-1">
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        name="otp-confirm-password"
                        autoComplete="new-password"
                        minLength={6}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-lg border border-[#E5EBE7] py-2 pl-3 pr-10 text-sm focus:border-[#176B4D] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-2 text-[#68766F] hover:text-[#17231E]"
                      >
                        {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={updatingPassword}
                  className="rounded-lg bg-[#176B4D] px-5 py-2 text-sm font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
                >
                  {updatingPassword ? 'Verifying...' : 'Verify OTP & Update Password'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Danger Zone (hidden for administrators) */}
      {!isAdmin && (
        <div className="rounded-xl border border-red-200 bg-white p-6 shadow-2xs">
        <h2 className="text-base font-semibold text-[#D94B4B]">Danger Zone</h2>
        <p className="mt-1 text-xs text-[#68766F]">
          Permanently delete your CivicFix profile and associated report records.
        </p>
        <button
          type="button"
          disabled={deleting}
          onClick={handleDeleteAccount}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#D94B4B] px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
        >
          <Trash2 className="h-4 w-4" />
          {deleting ? 'Deleting...' : 'Delete Account'}
        </button>
      </div>
      )}
    </div>
  );
}
