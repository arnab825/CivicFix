import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, CheckCircle2, Clock, Eye, ShieldCheck, Sparkles, UserPlus, Wrench, X, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Department, Issue, Profile } from '@/types';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

type TriageTab = 'all' | 'submitted' | 'verified' | 'active' | 'resolved';

export function AdminDashboardPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TriageTab>('all');
  const [assignIssue, setAssignIssue] = useState<Issue | null>(null);
  const [deptId, setDeptId] = useState('');
  const [workerId, setWorkerId] = useState('');
  const [aiRec, setAiRec] = useState<{
    department_id: string | null;
    department_name: string | null;
    worker_id: string | null;
    worker_name: string | null;
    reason: string;
  } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const openAssignModal = async (issue: Issue) => {
    setAssignIssue(issue);
    setDeptId('');
    setWorkerId('');
    setAiRec(null);
    setAiLoading(true);
    try {
      const { data } = await api.post<{
        department_id: string | null;
        department_name: string | null;
        worker_id: string | null;
        worker_name: string | null;
        reason: string;
      }>('/ml/recommend-assignment', { issue_id: issue.id });
      setAiRec(data);
      if (data.department_id) setDeptId(data.department_id);
      if (data.worker_id) setWorkerId(data.worker_id);
    } catch {
      // Optional AI suggestion; admin can still select manually
    } finally {
      setAiLoading(false);
    }
  };

  const {
    data: issues = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['admin-issues'],
    queryFn: async () => (await api.get<Issue[]>('/issues')).data,
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => (await api.get<Department[]>('/departments')).data,
  });

  const { data: workers = [] } = useQuery({
    queryKey: ['field-workers'],
    queryFn: async () => (await api.get<Profile[]>('/users', { params: { role: 'field_worker' } })).data,
  });

  const transitionMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      api.patch(`/issues/${id}/status`, { status, note: `Updated by admin to ${status}` }),
    onSuccess: () => {
      toast.success('Issue status updated.');
      queryClient.invalidateQueries({ queryKey: ['admin-issues'] });
    },
  });

  const assignMutation = useMutation({
    mutationFn: async () => {
      if (!assignIssue) return;
      return api.post('/assignments', {
        issue_id: assignIssue.id,
        department_id: deptId,
        worker_id: workerId,
      });
    },
    onSuccess: () => {
      toast.success('Issue assigned to field worker.');
      setAssignIssue(null);
      setDeptId('');
      setWorkerId('');
      queryClient.invalidateQueries({ queryKey: ['admin-issues'] });
    },
    onError: () => {
      toast.error('Failed to assign issue. Select both department and worker.');
    },
  });

  const autoTriageMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post<{
          processed: number;
          verified_and_assigned: number;
          flagged_rejected: number;
        }>('/ml/auto-triage')
      ).data,
    onSuccess: (res) => {
      if (res.processed === 0) {
        toast.info('AI Agent: No pending reports to triage right now.');
      } else {
        toast.success(
          `AI Agent processed ${res.processed}: ${res.verified_and_assigned} verified & dispatched, ${res.flagged_rejected} flagged/rejected.`,
        );
      }
      queryClient.invalidateQueries({ queryKey: ['admin-issues'] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
    },
    onError: () => toast.error('AI Auto-Triage failed.'),
  });

  const needsVerify = issues.filter((i) => i.status === 'submitted' || i.status === 'under_review').length;
  const readyToAssign = issues.filter((i) => i.status === 'verified').length;
  const inProgressCount = issues.filter((i) => i.status === 'assigned' || i.status === 'in_progress').length;
  const resolvedCount = issues.filter((i) => i.status === 'resolved' || i.status === 'closed').length;

  const severityOrder: Record<string, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };

  const filteredIssues = issues
    .filter((i) => {
      if (tab === 'submitted') return i.status === 'submitted' || i.status === 'under_review';
      if (tab === 'verified') return i.status === 'verified';
      if (tab === 'active') return i.status === 'assigned' || i.status === 'in_progress';
      if (tab === 'resolved') return i.status === 'resolved' || i.status === 'closed';
      return true;
    })
    .sort((a, b) => (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
            Administrator Triage &amp; Operations
          </h1>
          <p className="mt-1 text-sm text-[#68766F]">
            Verify incoming reports, manage priorities, and dispatch field workers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={autoTriageMutation.isPending}
            onClick={() => autoTriageMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
          >
            <Bot className="h-3.5 w-3.5" />
            {autoTriageMutation.isPending ? 'AI Triaging...' : `Run AI Auto-Triage (${needsVerify})`}
          </button>
          <div className="inline-flex flex-wrap rounded-lg border border-[#E5EBE7] bg-white p-1">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'submitted', label: 'Needs Verify' },
              { id: 'verified', label: 'Ready to Assign' },
              { id: 'active', label: 'In Progress' },
              { id: 'resolved', label: 'Resolved' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === t.id ? 'bg-[#176B4D] text-white' : 'text-[#68766F] hover:text-[#17231E]'
              }`}
            >
              {t.label}
            </button>
          ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Needs Verification" value={needsVerify} icon={Clock} accent="amber" />
        <StatCard title="Ready to Assign" value={readyToAssign} icon={ShieldCheck} accent="blue" />
        <StatCard title="In Progress" value={inProgressCount} icon={Wrench} accent="blue" />
        <StatCard title="Resolved" value={resolvedCount} icon={CheckCircle2} accent="green" />
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : isError ? (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[#D94B4B]">
          <span>Failed to load issues from the server.</span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-[#17231E] border border-[#E5EBE7] hover:bg-[#F8FAF9]"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-xs font-medium uppercase text-[#68766F]">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Issue</th>
                <th className="px-4 py-3">Reporter</th>
                <th className="px-4 py-3">Evidence</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Quick Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EBE7]">
              {filteredIssues.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-[#68766F]">
                    No issues in this triage queue.
                  </td>
                </tr>
              ) : (
                filteredIssues.map((issue) => (
                <tr key={issue.id} className="hover:bg-[#F8FAF9]">
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-[#68766F]">
                    {issue.report_code}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#17231E]">{issue.title}</div>
                    <div className="text-xs text-[#68766F]">{issue.address ?? 'No address'}</div>
                  </td>
                  <td className="px-4 py-3">
                    {issue.reporter ? (
                      <div className="flex items-center gap-2">
                        {issue.reporter.avatar_url ? (
                          <img
                            src={issue.reporter.avatar_url}
                            alt={issue.reporter.full_name}
                            referrerPolicy="no-referrer"
                            className="h-7 w-7 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E8F1EC] text-[11px] font-semibold text-[#176B4D]">
                            {issue.reporter.full_name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-[#17231E]">
                            {issue.reporter.full_name}
                          </div>
                          <div className="truncate text-[11px] text-[#68766F]">
                            {issue.reporter.email}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-[#68766F]">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {issue.images && issue.images.length > 0 ? (
                      <div className="flex items-center gap-1.5">
                        {issue.images.slice(0, 3).map((img) => (
                          <a
                            key={img.id}
                            href={img.public_url}
                            target="_blank"
                            rel="noreferrer"
                            title="View evidence photo"
                          >
                            <img
                              src={img.public_url}
                              alt="Issue evidence"
                              className="h-9 w-9 rounded-md border border-[#E5EBE7] object-cover hover:opacity-80"
                            />
                          </a>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-[#68766F]">No photos</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5">
                    <PriorityBadge severity={issue.severity} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5">
                    <StatusBadge status={issue.status} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {(issue.status === 'submitted' || issue.status === 'under_review') && (
                        <>
                          <button
                            type="button"
                            disabled={transitionMutation.isPending}
                            onClick={() =>
                              transitionMutation.mutate({ id: issue.id, status: 'verified' })
                            }
                            className="inline-flex items-center gap-1 rounded-md bg-[#E8F1EC] px-2.5 py-1 text-xs font-medium text-[#176B4D] hover:bg-[#176B4D] hover:text-white disabled:opacity-50"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Verify
                          </button>
                          <button
                            type="button"
                            disabled={transitionMutation.isPending}
                            onClick={() =>
                              transitionMutation.mutate({ id: issue.id, status: 'rejected' })
                            }
                            className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2.5 py-1 text-xs font-medium text-[#D94B4B] hover:bg-[#D94B4B] hover:text-white disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </>
                      )}
                      {issue.status === 'verified' && (
                        <button
                          type="button"
                          onClick={() => void openAssignModal(issue)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#176B4D] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#2E8B68]"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Assign
                        </button>
                      )}
                      {(issue.status === 'assigned' || issue.status === 'in_progress') && (
                        <>
                          <button
                            type="button"
                            onClick={() => void openAssignModal(issue)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E5EBE7] bg-white px-2.5 py-1 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            Reassign
                          </button>
                          <button
                            type="button"
                            disabled={transitionMutation.isPending}
                            onClick={() =>
                              transitionMutation.mutate({ id: issue.id, status: 'resolved' })
                            }
                            className="inline-flex items-center gap-1 rounded-md bg-[#E8F1EC] px-2.5 py-1 text-xs font-medium text-[#176B4D] hover:bg-[#176B4D] hover:text-white disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Resolve
                          </button>
                        </>
                      )}
                      {issue.status === 'resolved' && (
                        <button
                          type="button"
                          disabled={transitionMutation.isPending}
                          onClick={() =>
                            transitionMutation.mutate({ id: issue.id, status: 'closed' })
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-[#176B4D] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Close
                        </button>
                      )}
                      <Link
                        to={`/admin/issues/${issue.id}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E5EBE7] px-2.5 py-1 text-xs font-medium text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </Link>
                    </div>
                  </td>
                </tr>
              ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {assignIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E5EBE7] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#17231E]">
                Assign Issue ({assignIssue.report_code})
              </h2>
              <button
                type="button"
                onClick={() => setAssignIssue(null)}
                className="rounded-lg p-1 text-[#68766F] hover:bg-[#F8FAF9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-4">
              {aiLoading && (
                <div className="flex items-center gap-2 rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2 text-xs text-[#68766F]">
                  <Sparkles className="h-3.5 w-3.5 animate-pulse text-[#176B4D]" />
                  <span>AI is analyzing category &amp; worker workload...</span>
                </div>
              )}
              {aiRec && !aiLoading && (
                <div className="rounded-lg border border-[#176B4D]/25 bg-[#E8F1EC]/70 p-3 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-[#176B4D]">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>AI Dispatch Recommendation Applied</span>
                  </div>
                  <p className="mt-1 text-[#17231E]">{aiRec.reason}</p>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-[#17231E]">Department</label>
                <select
                  value={deptId}
                  onChange={(e) => setDeptId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select department...</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#17231E]">Field Worker</label>
                <div className="mt-1.5 max-h-44 space-y-1.5 overflow-y-auto rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-1.5">
                  {workers.length === 0 ? (
                    <p className="px-2 py-3 text-center text-xs text-[#68766F]">
                      No approved field workers available.
                    </p>
                  ) : (
                    workers
                      .filter((w) => w.is_active)
                      .map((w) => {
                        const selected = workerId === w.id;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => setWorkerId(w.id)}
                            className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                              selected
                                ? 'border-[#176B4D] bg-[#E8F1EC]'
                                : 'border-transparent bg-white hover:border-[#E5EBE7]'
                            }`}
                          >
                            {w.avatar_url ? (
                              <img
                                src={w.avatar_url}
                                alt={w.full_name}
                                referrerPolicy="no-referrer"
                                className="h-8 w-8 shrink-0 rounded-full object-cover"
                              />
                            ) : (
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E8F1EC] text-xs font-semibold text-[#176B4D]">
                                {w.full_name.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-medium text-[#17231E]">
                                {w.full_name}
                              </div>
                              <div className="truncate text-[11px] text-[#68766F]">{w.email}</div>
                            </div>
                          </button>
                        );
                      })
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignIssue(null)}
                  className="rounded-lg border border-[#E5EBE7] px-4 py-2 text-xs font-medium text-[#17231E]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!deptId || !workerId || assignMutation.isPending}
                  onClick={() => assignMutation.mutate()}
                  className="rounded-lg bg-[#176B4D] px-4 py-2 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
                >
                  {assignMutation.isPending ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
