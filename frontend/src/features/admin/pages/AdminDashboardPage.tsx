import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bot,
  CheckCircle2,
  Clock,
  Eye,
  Landmark,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Department, Issue, IssueSeverity, Profile } from '@/types';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

type TriageTab = 'all' | 'submitted' | 'verified' | 'active' | 'resolved';

export function AdminDashboardPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as TriageTab | null) ?? 'all';
  const [tab, setTab] = useState<TriageTab>(
    ['all', 'submitted', 'verified', 'active', 'resolved'].includes(initialTab) ? initialTab : 'all',
  );

  useEffect(() => {
    const paramTab = searchParams.get('tab') as TriageTab | null;
    if (paramTab && ['all', 'submitted', 'verified', 'active', 'resolved'].includes(paramTab)) {
      setTab(paramTab);
    }
  }, [searchParams]);

  const selectTab = (next: TriageTab) => {
    setTab(next);
    if (next === 'all') {
      searchParams.delete('tab');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ tab: next }, { replace: true });
    }
  };
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | IssueSeverity>('all');
  const [pendingAction, setPendingAction] = useState<{ id: string; status: string } | null>(null);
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
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      setPendingAction({ id, status });
      return api.patch(`/issues/${id}/status`, { status, note: `Updated by admin to ${status}` });
    },
    onSuccess: () => {
      toast.success('Issue status updated.');
      queryClient.invalidateQueries({ queryKey: ['admin-issues'] });
      queryClient.invalidateQueries({ queryKey: ['government-dashboard'] });
    },
    onError: (err: unknown) => {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(detail ?? 'Failed to update issue status.');
    },
    onSettled: () => setPendingAction(null),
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
      queryClient.invalidateQueries({ queryKey: ['government-dashboard'] });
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

  const q = search.trim().toLowerCase();
  const filteredIssues = issues
    .filter((i) => {
      if (tab === 'submitted' && i.status !== 'submitted' && i.status !== 'under_review') return false;
      if (tab === 'verified' && i.status !== 'verified') return false;
      if (tab === 'active' && i.status !== 'assigned' && i.status !== 'in_progress') return false;
      if (tab === 'resolved' && i.status !== 'resolved' && i.status !== 'closed') return false;
      if (severityFilter !== 'all' && i.severity !== severityFilter) return false;
      if (q) {
        return (
          i.report_code.toLowerCase().includes(q) ||
          i.title.toLowerCase().includes(q) ||
          (i.address ?? '').toLowerCase().includes(q) ||
          (i.reporter?.full_name ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9));

  const isRowBusy = (id: string) =>
    transitionMutation.isPending && pendingAction?.id === id;

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#17231E]">
            Admin Triage &amp; Dispatch Queue
          </h1>
          <p className="text-xs text-[#68766F]">
            Verify incoming reports, assign departments &amp; field workers, and close resolved work.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            <Landmark className="h-3.5 w-3.5 text-[#176B4D]" />
            Command Centre
          </Link>
          <button
            type="button"
            disabled={autoTriageMutation.isPending || needsVerify === 0}
            onClick={() => autoTriageMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
          >
            <Bot className="h-3.5 w-3.5" />
            {autoTriageMutation.isPending ? 'AI Triaging...' : `AI Auto-Triage (${needsVerify})`}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          title="Needs Verification"
          value={needsVerify}
          icon={Clock}
          accent="amber"
          active={tab === 'submitted'}
          onClick={() => selectTab(tab === 'submitted' ? 'all' : 'submitted')}
        />
        <StatCard
          title="Ready to Assign"
          value={readyToAssign}
          icon={ShieldCheck}
          accent="blue"
          active={tab === 'verified'}
          onClick={() => selectTab(tab === 'verified' ? 'all' : 'verified')}
        />
        <StatCard
          title="In Progress"
          value={inProgressCount}
          icon={Wrench}
          accent="blue"
          active={tab === 'active'}
          onClick={() => selectTab(tab === 'active' ? 'all' : 'active')}
        />
        <StatCard
          title="Resolved / Closed"
          value={resolvedCount}
          icon={CheckCircle2}
          accent="green"
          active={tab === 'resolved'}
          onClick={() => selectTab(tab === 'resolved' ? 'all' : 'resolved')}
        />
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : isError ? (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#D94B4B]">
          <span>Failed to load issues from the server.</span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-md border border-[#E5EBE7] bg-white px-3 py-1 font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
          {/* Operations Filter Bar */}
          <div className="flex flex-col justify-between gap-2.5 border-b border-[#E5EBE7] px-3.5 py-2.5 lg:flex-row lg:items-center">
            <div className="inline-flex flex-wrap rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-0.5">
              {(
                [
                  { id: 'all', label: `All (${issues.length})` },
                  { id: 'submitted', label: `Needs Verify (${needsVerify})` },
                  { id: 'verified', label: `Ready to Assign (${readyToAssign})` },
                  { id: 'active', label: `In Progress (${inProgressCount})` },
                  { id: 'resolved', label: `Resolved (${resolvedCount})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectTab(t.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    tab === t.id ? 'bg-[#176B4D] text-white' : 'text-[#68766F] hover:text-[#17231E]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-[#68766F]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search code, title, reporter..."
                  className="w-full rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] py-1.5 pl-8 pr-3 text-xs focus:border-[#176B4D] focus:bg-white focus:outline-none"
                />
              </div>
              <select
                aria-label="Filter by severity"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value as 'all' | IssueSeverity)}
                className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] py-1.5 pl-2.5 pr-8 text-xs text-[#17231E]"
              >
                <option value="all">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-[11px] font-semibold uppercase tracking-wider text-[#68766F]">
                <tr>
                  <th className="px-3 py-2.5">Code</th>
                  <th className="px-3 py-2.5">Issue</th>
                  <th className="px-3 py-2.5">Reporter</th>
                  <th className="px-3 py-2.5">Evidence</th>
                  <th className="px-3 py-2.5">Severity</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EBE7]">
                {filteredIssues.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#68766F]">
                      No issues match this triage queue.
                    </td>
                  </tr>
                ) : (
                  filteredIssues.map((issue) => {
                    const rowBusy = isRowBusy(issue.id);
                    return (
                      <tr key={issue.id} className="hover:bg-[#F8FAF9]">
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] font-medium text-[#176B4D]">
                          <Link to={`/admin/issues/${issue.id}`} className="hover:underline">
                            {issue.report_code}
                          </Link>
                        </td>
                        <td className="max-w-xs px-3 py-2.5">
                          <Link
                            to={`/admin/issues/${issue.id}`}
                            className="line-clamp-1 font-semibold text-[#17231E] hover:text-[#176B4D] hover:underline"
                          >
                            {issue.title}
                          </Link>
                          <div className="line-clamp-1 text-[11px] text-[#68766F]">
                            {issue.address ?? 'No address'}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          {issue.reporter ? (
                            <div className="flex items-center gap-2">
                              {issue.reporter.avatar_url ? (
                                <img
                                  src={issue.reporter.avatar_url}
                                  alt={issue.reporter.full_name}
                                  referrerPolicy="no-referrer"
                                  className="h-6 w-6 shrink-0 rounded-full object-cover"
                                />
                              ) : (
                                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F1EC] text-[10px] font-semibold text-[#176B4D]">
                                  {issue.reporter.full_name.charAt(0).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="truncate text-[11px] font-medium text-[#17231E]">
                                  {issue.reporter.full_name}
                                </div>
                                <div className="truncate text-[10px] text-[#68766F]">
                                  {issue.reporter.email}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#68766F]">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {issue.images && issue.images.length > 0 ? (
                            <div className="flex items-center gap-1">
                              {issue.images.slice(0, 2).map((img) => (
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
                                    className="h-7 w-7 rounded border border-[#E5EBE7] object-cover hover:opacity-80"
                                  />
                                </a>
                              ))}
                              {issue.images.length > 2 && (
                                <span className="text-[10px] text-[#68766F]">
                                  +{issue.images.length - 2}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#68766F]">None</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <PriorityBadge severity={issue.severity} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <StatusBadge status={issue.status} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            {(issue.status === 'submitted' || issue.status === 'under_review') && (
                              <>
                                <button
                                  type="button"
                                  disabled={rowBusy}
                                  onClick={() =>
                                    transitionMutation.mutate({ id: issue.id, status: 'verified' })
                                  }
                                  className="inline-flex items-center gap-1 rounded-md bg-[#E8F1EC] px-2 py-1 text-[11px] font-medium text-[#176B4D] hover:bg-[#176B4D] hover:text-white disabled:opacity-50"
                                >
                                  <ShieldCheck className="h-3 w-3" />
                                  {rowBusy && pendingAction?.status === 'verified' ? '...' : 'Verify'}
                                </button>
                                <button
                                  type="button"
                                  disabled={rowBusy}
                                  onClick={() =>
                                    transitionMutation.mutate({ id: issue.id, status: 'rejected' })
                                  }
                                  className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-1 text-[11px] font-medium text-[#D94B4B] hover:bg-[#D94B4B] hover:text-white disabled:opacity-50"
                                >
                                  <XCircle className="h-3 w-3" />
                                  {rowBusy && pendingAction?.status === 'rejected' ? '...' : 'Reject'}
                                </button>
                              </>
                            )}
                            {issue.status === 'verified' && (
                              <button
                                type="button"
                                onClick={() => void openAssignModal(issue)}
                                className="inline-flex items-center gap-1 rounded-md bg-[#176B4D] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#2E8B68]"
                              >
                                <UserPlus className="h-3 w-3" />
                                Assign
                              </button>
                            )}
                            {(issue.status === 'assigned' || issue.status === 'in_progress') && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void openAssignModal(issue)}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#E5EBE7] bg-white px-2 py-1 text-[11px] font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                                >
                                  <UserPlus className="h-3 w-3" />
                                  Reassign
                                </button>
                                <button
                                  type="button"
                                  disabled={rowBusy}
                                  onClick={() =>
                                    transitionMutation.mutate({ id: issue.id, status: 'resolved' })
                                  }
                                  className="inline-flex items-center gap-1 rounded-md bg-[#E8F1EC] px-2 py-1 text-[11px] font-medium text-[#176B4D] hover:bg-[#176B4D] hover:text-white disabled:opacity-50"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  {rowBusy && pendingAction?.status === 'resolved' ? '...' : 'Resolve'}
                                </button>
                              </>
                            )}
                            {issue.status === 'resolved' && (
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() =>
                                  transitionMutation.mutate({ id: issue.id, status: 'closed' })
                                }
                                className="inline-flex items-center gap-1 rounded-md bg-[#176B4D] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                {rowBusy && pendingAction?.status === 'closed' ? '...' : 'Close'}
                              </button>
                            )}
                            <Link
                              to={`/admin/issues/${issue.id}`}
                              className="inline-flex items-center gap-1 rounded-md border border-[#E5EBE7] bg-white px-2 py-1 text-[11px] font-medium text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]"
                            >
                              <Eye className="h-3 w-3" />
                              View
                            </Link>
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
      )}

      {assignIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#17231E]">
                Assign Issue ({assignIssue.report_code})
              </h2>
              <button
                type="button"
                onClick={() => setAssignIssue(null)}
                aria-label="Close assignment modal"
                className="rounded-lg p-1 text-[#68766F] hover:bg-[#F8FAF9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-3">
              {aiLoading && (
                <div className="flex items-center gap-2 rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2 text-xs text-[#68766F]">
                  <Sparkles className="h-3.5 w-3.5 animate-pulse text-[#176B4D]" />
                  <span>AI is analyzing category &amp; worker workload...</span>
                </div>
              )}
              {aiRec && !aiLoading && (
                <div className="rounded-lg border border-[#176B4D]/25 bg-[#E8F1EC]/70 p-2.5 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-[#176B4D]">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>AI Dispatch Recommendation Applied</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#17231E]">{aiRec.reason}</p>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#17231E]">Department</label>
                <select
                  value={deptId}
                  onChange={(e) => setDeptId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs"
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
                <label className="block text-xs font-medium text-[#17231E]">Field Worker</label>
                <div className="mt-1 max-h-44 space-y-1 overflow-y-auto rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-1.5">
                  {workers.filter((w) => w.is_active).length === 0 ? (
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
                            className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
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
                                className="h-7 w-7 shrink-0 rounded-full object-cover"
                              />
                            ) : (
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8F1EC] text-[11px] font-semibold text-[#176B4D]">
                                {w.full_name.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-medium text-[#17231E]">
                                {w.full_name}
                              </div>
                              <div className="truncate text-[10px] text-[#68766F]">{w.email}</div>
                            </div>
                          </button>
                        );
                      })
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAssignIssue(null)}
                  className="rounded-lg border border-[#E5EBE7] px-3.5 py-1.5 text-xs font-medium text-[#17231E]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!deptId || !workerId || assignMutation.isPending}
                  onClick={() => assignMutation.mutate()}
                  className="rounded-lg bg-[#176B4D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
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
