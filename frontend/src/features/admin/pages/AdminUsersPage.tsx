import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Ban, Bot, MessageCircle, Phone, Search, ShieldCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useOnlinePresence } from '@/hooks/useOnlinePresence';
import type { Profile } from '@/types';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

interface AuditLogEntry {
  id: string;
  action: string;
  entity_id?: string | null;
  details?: { reason?: string } | null;
  created_at: string;
}

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const onlineIds = useOnlinePresence();

  const [roleFilter, setRoleFilter] = useState<'all' | 'pending_workers' | 'field_worker' | 'citizen'>('all');
  const [search, setSearch] = useState('');
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [modalState, setModalState] = useState<{
    user: Profile;
    mode: 'warn' | 'ban';
  } | null>(null);
  const [reason, setReason] = useState('');
  const [riskMap, setRiskMap] = useState<
    Record<string, { risk_level: string; score: number; reasons: string[] }>
  >({});

  const screenMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post<{
          scanned: number;
          high_risk: number;
          flagged_users: {
            user_id: string;
            risk_level: string;
            score: number;
            reasons: string[];
          }[];
        }>('/ml/screen-users', { auto_enforce: false })
      ).data,
    onSuccess: (res) => {
      const next: Record<string, { risk_level: string; score: number; reasons: string[] }> = {};
      for (const u of res.flagged_users) {
        next[u.user_id] = {
          risk_level: u.risk_level,
          score: u.score,
          reasons: u.reasons,
        };
      }
      setRiskMap(next);
      toast.success(
        `AI Security Scan complete: ${res.scanned} accounts scanned, ${res.high_risk} high-risk found.`,
      );
    },
    onError: () => toast.error('AI security scan failed.'),
  });

  const { data: allUsers = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => (await api.get<Profile[]>('/users')).data,
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: async () => (await api.get<AuditLogEntry[]>('/audit-logs', { params: { limit: 200 } })).data,
  });

  const toggleUserMutation = useMutation({
    mutationFn: async ({ user }: { user: Profile }) => {
      setPendingUserId(user.id);
      return api.patch(`/users/${user.id}/role`, {
        role: user.role,
        is_active: !user.is_active,
      });
    },
    onSuccess: () => {
      toast.success('User status updated.');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['field-workers'] });
      queryClient.invalidateQueries({ queryKey: ['government-workforce'] });
      queryClient.invalidateQueries({ queryKey: ['government-dashboard'] });
    },
    onError: () => {
      toast.error('Failed to update user status.');
    },
    onSettled: () => setPendingUserId(null),
  });

  const moderationMutation = useMutation({
    mutationFn: async ({
      user,
      mode,
      text,
    }: {
      user: Profile;
      mode: 'warn' | 'ban' | 'unban';
      text: string;
    }) => {
      if (mode === 'warn') {
        return api.post(`/users/${user.id}/warn`, { reason: text });
      }
      return api.post(`/users/${user.id}/moderate`, {
        action: mode,
        reason: text || undefined,
      });
    },
    onSuccess: (_data, vars) => {
      toast.success(
        vars.mode === 'warn'
          ? 'Warning sent to user.'
          : vars.mode === 'ban'
            ? 'User account banned.'
            : 'User account reinstated.',
      );
      setModalState(null);
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      queryClient.invalidateQueries({ queryKey: ['field-workers'] });
      queryClient.invalidateQueries({ queryKey: ['government-workforce'] });
      queryClient.invalidateQueries({ queryKey: ['government-dashboard'] });
    },
    onError: () => toast.error('Moderation action failed.'),
  });

  if (isLoading) return <LoadingSkeleton rows={4} />;

  if (isError) {
    return (
      <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#D94B4B]">
        <span>Failed to load user accounts.</span>
        <button
          type="button"
          onClick={() => void refetch()}
          className="rounded-md border border-[#E5EBE7] bg-white px-3 py-1 font-medium text-[#17231E] hover:bg-[#F8FAF9]"
        >
          Retry
        </button>
      </div>
    );
  }

  // Compute warning count & latest ban status per user from audit logs
  const warningCounts = new Map<string, number>();
  const bannedSet = new Set<string>();
  const seenBanState = new Set<string>();

  for (const log of auditLogs) {
    if (!log.entity_id) continue;
    if (log.action === 'user.warned') {
      warningCounts.set(log.entity_id, (warningCounts.get(log.entity_id) ?? 0) + 1);
    }
    if ((log.action === 'user.banned' || log.action === 'user.unbanned') && !seenBanState.has(log.entity_id)) {
      seenBanState.add(log.entity_id);
      if (log.action === 'user.banned') bannedSet.add(log.entity_id);
    }
  }

  const managedUsers = allUsers.filter((u) => u.role !== 'administrator');
  const pendingWorkersCount = managedUsers.filter(
    (u) => u.role === 'field_worker' && !u.is_active && !bannedSet.has(u.id),
  ).length;
  const q = search.trim().toLowerCase();
  const visibleUsers = managedUsers.filter((u) => {
    if (roleFilter === 'pending_workers' && !(u.role === 'field_worker' && !u.is_active && !bannedSet.has(u.id))) {
      return false;
    }
    if (roleFilter === 'field_worker' && u.role !== 'field_worker') return false;
    if (roleFilter === 'citizen' && u.role !== 'citizen') return false;
    if (q) {
      return u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#17231E]">
            User Management &amp; Worker Approvals
          </h1>
          <p className="text-xs text-[#68766F]">
            Approve pending field workers, activate/deactivate accounts, issue warnings, and moderate violations.
          </p>
        </div>
        <button
          type="button"
          disabled={screenMutation.isPending}
          onClick={() => screenMutation.mutate()}
          className="inline-flex items-center gap-1.5 self-start rounded-lg bg-[#176B4D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50 sm:self-auto"
        >
          <Bot className="h-3.5 w-3.5" />
          {screenMutation.isPending ? 'Scanning...' : 'Run AI Security Scan'}
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
        <div className="flex flex-col justify-between gap-2.5 border-b border-[#E5EBE7] px-3.5 py-2.5 sm:flex-row sm:items-center">
          <div className="inline-flex flex-wrap rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-0.5">
            {(
              [
                { id: 'all', label: `All (${managedUsers.length})` },
                { id: 'pending_workers', label: `Pending Workers (${pendingWorkersCount})` },
                { id: 'field_worker', label: 'Field Workers' },
                { id: 'citizen', label: 'Citizens' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setRoleFilter(t.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  roleFilter === t.id ? 'bg-[#176B4D] text-white' : 'text-[#68766F] hover:text-[#17231E]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-[#68766F]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or email..."
              className="w-full rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] py-1.5 pl-8 pr-3 text-xs focus:border-[#176B4D] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-[11px] font-semibold uppercase tracking-wider text-[#68766F]">
            <tr>
              <th className="px-3.5 py-2.5">User</th>
              <th className="px-3.5 py-2.5">Phone Verify</th>
              <th className="px-3.5 py-2.5">Role</th>
              <th className="px-3.5 py-2.5">Warnings</th>
              <th className="px-3.5 py-2.5">Status</th>
              <th className="px-3.5 py-2.5 text-right">Moderation &amp; Access</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5EBE7]">
            {visibleUsers.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#68766F]">
                  No users match the current filter.
                </td>
              </tr>
            ) : (
            visibleUsers.map((u) => {
                const warnings = warningCounts.get(u.id) ?? 0;
                const isBanned = !u.is_active && bannedSet.has(u.id);
                return (
                  <tr key={u.id} className="hover:bg-[#F8FAF9]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="relative shrink-0">
                          {u.avatar_url ? (
                            <img
                              src={u.avatar_url}
                              alt={u.full_name}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 rounded-full object-cover"
                            />
                          ) : (
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E8F1EC] text-xs font-semibold text-[#176B4D]">
                              {u.full_name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <span
                            title={onlineIds.has(u.id) ? 'Online' : 'Offline'}
                            className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                              onlineIds.has(u.id) ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-[#17231E]">{u.full_name}</span>
                            {riskMap[u.id] && (
                              <span
                                title={riskMap[u.id].reasons.join(' · ')}
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                  riskMap[u.id].risk_level === 'high'
                                    ? 'bg-red-50 text-[#D94B4B]'
                                    : riskMap[u.id].risk_level === 'medium'
                                      ? 'bg-amber-50 text-[#D99A27]'
                                      : 'bg-[#E8F1EC] text-[#176B4D]'
                                }`}
                              >
                                {riskMap[u.id].risk_level} risk
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#68766F]">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {u.phone ? (
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-[#17231E]">{u.phone}</span>
                          <a
                            href={`tel:${u.phone}`}
                            title="Call to verify"
                            className="rounded bg-[#F8FAF9] p-1 text-[#176B4D] hover:bg-[#E8F1EC]"
                          >
                            <Phone className="h-3.5 w-3.5" />
                          </a>
                          <a
                            href={`https://wa.me/${u.phone.replace(/\D/g, '')}`}
                            target="_blank"
                            rel="noreferrer"
                            title="Verify via WhatsApp"
                            className="rounded bg-[#F8FAF9] p-1 text-[#176B4D] hover:bg-[#E8F1EC]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      ) : (
                        <span className="text-xs text-[#68766F]">Not provided</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs capitalize text-[#68766F]">
                      {u.role.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3">
                      {warnings > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-[#D99A27]">
                          <AlertTriangle className="h-3 w-3" />
                          {warnings}
                        </span>
                      ) : (
                        <span className="text-xs text-[#68766F]">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          u.is_active
                            ? 'bg-[#E8F1EC] text-[#176B4D]'
                            : isBanned
                              ? 'bg-red-50 text-[#D94B4B]'
                              : 'bg-amber-50 text-[#D99A27]'
                        }`}
                      >
                        {u.is_active ? 'Active' : isBanned ? 'Banned' : 'Pending Approval'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {u.is_active && (
                          <button
                            type="button"
                            onClick={() => {
                              setModalState({ user: u, mode: 'warn' });
                              setReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-[#D99A27] hover:bg-amber-100"
                          >
                            <AlertTriangle className="h-3 w-3" />
                            Warn
                          </button>
                        )}
                        {u.is_active ? (
                          <button
                            type="button"
                            onClick={() => {
                              setModalState({ user: u, mode: 'ban' });
                              setReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2.5 py-1 text-xs font-medium text-[#D94B4B] hover:bg-[#D94B4B] hover:text-white"
                          >
                            <Ban className="h-3 w-3" />
                            Ban
                          </button>
                        ) : isBanned ? (
                          <button
                            type="button"
                            onClick={() =>
                              moderationMutation.mutate({
                                user: u,
                                mode: 'unban',
                                text: 'Account reinstated by administrator',
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md bg-[#176B4D] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#2E8B68]"
                          >
                            <ShieldCheck className="h-3 w-3" />
                            Unban
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={pendingUserId === u.id && toggleUserMutation.isPending}
                            onClick={() => toggleUserMutation.mutate({ user: u })}
                            className="rounded-md bg-[#176B4D] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
                          >
                            {pendingUserId === u.id && toggleUserMutation.isPending
                              ? 'Approving...'
                              : 'Approve'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        </div>
      </div>

      {modalState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E5EBE7] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#17231E]">
                {modalState.mode === 'warn' ? 'Issue Official Warning' : 'Ban User Account'}
              </h2>
              <button
                type="button"
                onClick={() => setModalState(null)}
                className="rounded-lg p-1 text-[#68766F] hover:bg-[#F8FAF9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#68766F]">
              Target: <span className="font-medium text-[#17231E]">{modalState.user.full_name}</span> (
              {modalState.user.email})
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!reason.trim()) return;
                moderationMutation.mutate({
                  user: modalState.user,
                  mode: modalState.mode,
                  text: reason.trim(),
                });
              }}
              className="mt-4 space-y-4"
            >
              <div>
                <label className="block text-sm font-medium text-[#17231E]">Reason</label>
                <textarea
                  required
                  minLength={3}
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={
                    modalState.mode === 'warn'
                      ? 'e.g. Submitting fake/duplicate reports...'
                      : 'e.g. Repeated policy violations after warning...'
                  }
                  className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalState(null)}
                  className="rounded-lg border border-[#E5EBE7] px-4 py-2 text-xs font-medium text-[#17231E]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={moderationMutation.isPending}
                  className={`rounded-lg px-4 py-2 text-xs font-medium text-white disabled:opacity-50 ${
                    modalState.mode === 'warn'
                      ? 'bg-[#D99A27] hover:bg-amber-600'
                      : 'bg-[#D94B4B] hover:bg-red-700'
                  }`}
                >
                  {moderationMutation.isPending
                    ? 'Saving...'
                    : modalState.mode === 'warn'
                      ? 'Send Warning'
                      : 'Confirm Ban'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
