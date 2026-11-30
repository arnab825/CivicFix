import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Trash2, User } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';

export function ProfilePage() {
  const { profile, setProfile, signOut } = useAuthStore();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [avatarError, setAvatarError] = useState(false);
  const [saving, setSaving] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [deleting, setDeleting] = useState(false);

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
        phone: phone || null,
      });
      setProfile(data);
      toast.success('Profile updated successfully.');
    } catch {
      toast.error('Failed to update profile.');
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
    if (!profile?.email) return;
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(profile.email, {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) throw error;
      toast.success('Password reset email sent.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to send reset email.');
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

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">My Profile</h1>
        <p className="mt-1 text-sm text-[#68766F]">
          Manage your CivicFix account details, password, and preferences.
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
            <label className="block text-sm font-medium text-[#17231E]">Phone (Optional)</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 555 0100"
              className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
            />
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

      {/* Password & Reset */}
      <div className="rounded-xl border border-[#E5EBE7] bg-white p-6 shadow-2xs">
        <h2 className="text-base font-semibold text-[#17231E]">Password &amp; Security</h2>
        <form onSubmit={handlePasswordUpdate} autoComplete="off" className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-[#17231E]">New Password</label>
              <input
                type="password"
                name="new-password"
                autoComplete="new-password"
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#17231E]">Confirm Password</label>
              <input
                type="password"
                name="confirm-password"
                autoComplete="new-password"
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={updatingPassword}
              className="rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
            >
              {updatingPassword ? 'Updating...' : 'Update Password'}
            </button>
            <button
              type="button"
              onClick={handleResetEmail}
              className="rounded-lg border border-[#E5EBE7] px-4 py-2 text-sm font-medium text-[#17231E] hover:bg-[#F8FAF9]"
            >
              Send Reset Email
            </button>
          </div>
        </form>
      </div>

      {/* Danger Zone */}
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
    </div>
  );
}
