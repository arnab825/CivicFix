import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  GitMerge,
  MapPin,
  Play,
  Search,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Assignment, Issue } from '@/types';
import { MapPanel } from '@/components/map/MapPanel';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';

interface WorkerCoordination {
  id: string;
  issue_id: string;
  report_code: string;
  issue_title: string;
  issue_address?: string | null;
  department_name: string;
  role_type: string;
  task_description: string;
  status: string;
  deadline?: string | null;
}

type TaskTab = 'active' | 'completed' | 'all';

export function WorkerDashboardPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TaskTab>('active');
  const [search, setSearch] = useState('');
  const [pendingAssignmentId, setPendingAssignmentId] = useState<string | null>(null);
  const [pendingCoordId, setPendingCoordId] = useState<string | null>(null);

  const {
    data: assignments = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['worker-assignments'],
    queryFn: async () => (await api.get<Assignment[]>('/assignments/me')).data,
  });

  const { data: coordinations = [] } = useQuery({
    queryKey: ['worker-coordinations'],
    queryFn: async () => (await api.get<WorkerCoordination[]>('/government/my-coordinations')).data,
  });

  const coordMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'in_progress' | 'completed' }) => {
      setPendingCoordId(id);
      return api.patch(`/government/my-coordinations/${id}`, { status });
    },
    onSuccess: () => {
      toast.success('Coordination task updated.');
      queryClient.invalidateQueries({ queryKey: ['worker-coordinations'] });
    },
    onError: () => toast.error('Failed to update coordination task.'),
    onSettled: () => setPendingCoordId(null),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      setPendingAssignmentId(id);
      return api.patch(`/assignments/${id}`, {
        status,
        notes: `Marked ${status} by field worker`,
      });
    },
    onSuccess: () => {
      toast.success('Assignment status updated.');
      queryClient.invalidateQueries({ queryKey: ['worker-assignments'] });
    },
    onError: (err: unknown) => {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(detail ?? 'Failed to update assignment.');
    },
    onSettled: () => setPendingAssignmentId(null),
  });

  const pendingCount = assignments.filter((a) => a.status === 'pending').length;
  const activeCount = assignments.filter((a) => a.status === 'accepted').length;
  const completedCount = assignments.filter((a) => a.status === 'completed').length;

  const q = search.trim().toLowerCase();
  const filtered = assignments.filter((a) => {
    if (tab === 'active' && a.status !== 'pending' && a.status !== 'accepted') return false;
    if (tab === 'completed' && a.status !== 'completed') return false;
    if (q) {
      const code = a.issue?.report_code ?? '';
      const title = a.issue?.title ?? '';
      const addr = a.issue?.address ?? '';
      return (
        code.toLowerCase().includes(q) ||
        title.toLowerCase().includes(q) ||
        addr.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const mappedIssues: Issue[] = filtered
    .map((a) => a.issue)
    .filter((i): i is Issue => Boolean(i));

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#17231E]">
            Field Worker Assignments
          </h1>
          <p className="text-xs text-[#68766F]">
            Accept dispatched tasks, inspect site locations, and upload completion evidence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-[#68766F]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              className="w-full rounded-lg border border-[#E5EBE7] bg-white py-1.5 pl-8 pr-3 text-xs focus:border-[#176B4D] focus:outline-none"
            />
          </div>
          <div className="inline-flex rounded-lg border border-[#E5EBE7] bg-white p-0.5">
            {(
              [
                { id: 'active', label: `Active (${pendingCount + activeCount})` },
                { id: 'completed', label: `Completed (${completedCount})` },
                { id: 'all', label: `All (${assignments.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  tab === t.id ? 'bg-[#176B4D] text-white' : 'text-[#68766F] hover:text-[#17231E]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          title="Total Assigned"
          value={assignments.length}
          icon={ClipboardList}
          accent="blue"
          active={tab === 'all'}
          onClick={() => setTab('all')}
        />
        <StatCard
          title="Pending Acceptance"
          value={pendingCount}
          icon={Clock}
          accent="amber"
          active={tab === 'active' && pendingCount > 0}
          onClick={() => setTab('active')}
        />
        <StatCard
          title="In Progress"
          value={activeCount}
          icon={Wrench}
          accent="blue"
          onClick={() => setTab('active')}
        />
        <StatCard
          title="Completed"
          value={completedCount}
          icon={CheckCircle2}
          accent="green"
          active={tab === 'completed'}
          onClick={() => setTab('completed')}
        />
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : isError ? (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#D94B4B]">
          <span>Failed to load your assignments.</span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-md border border-[#E5EBE7] bg-white px-3 py-1 font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            Retry
          </button>
        </div>
      ) : filtered.length === 0 && coordinations.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title={tab === 'completed' ? 'No completed tasks yet' : 'No matching assignments'}
          description={
            tab === 'completed'
              ? 'Tasks you mark as resolved will appear here.'
              : 'No active field work matches your current filter.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
          <div className={`space-y-4 ${mappedIssues.length > 0 ? 'xl:col-span-7' : 'xl:col-span-12'}`}>
            {filtered.length === 0 ? (
              <EmptyState
                icon={Wrench}
                title={tab === 'completed' ? 'No completed tasks yet' : 'No matching assignments'}
                description={
                  tab === 'completed'
                    ? 'Tasks you mark as resolved will appear here.'
                    : 'No active field work matches your current filter.'
                }
              />
            ) : (
              <div className="space-y-2.5">
                {filtered.map((a) => {
              const isRowPending = pendingAssignmentId === a.id && updateMutation.isPending;
              return (
                <div
                  key={a.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5EBE7] bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        to={`/worker/tasks/${a.issue_id}`}
                        className="font-mono text-[11px] font-semibold text-[#176B4D] hover:underline"
                      >
                        {a.issue?.report_code ?? a.issue_id}
                      </Link>
                      {a.issue && <PriorityBadge severity={a.issue.severity} />}
                      {a.issue && <StatusBadge status={a.issue.status} />}
                    </div>
                    <h3 className="truncate text-sm font-semibold text-[#17231E]">
                      {a.issue?.title ?? 'Assigned Issue'}
                    </h3>
                    {a.issue?.address && (
                      <p className="flex items-center gap-1 text-[11px] text-[#68766F]">
                        <MapPin className="h-3 w-3 shrink-0 text-[#176B4D]" />
                        <span className="truncate">{a.issue.address}</span>
                      </p>
                    )}
                    {a.notes && <p className="line-clamp-1 text-xs text-[#68766F]">{a.notes}</p>}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Link
                      to={`/worker/tasks/${a.issue_id}`}
                      className="rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                    >
                      Details
                    </Link>
                    {a.status === 'pending' && (
                      <button
                        type="button"
                        disabled={isRowPending}
                        onClick={() => updateMutation.mutate({ id: a.id, status: 'accepted' })}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#176B4D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
                      >
                        <Play className="h-3 w-3" />
                        {isRowPending ? 'Accepting...' : 'Accept & Start'}
                      </button>
                    )}
                    {a.status === 'accepted' && (
                      <button
                        type="button"
                        disabled={isRowPending}
                        onClick={() => updateMutation.mutate({ id: a.id, status: 'completed' })}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {isRowPending ? 'Resolving...' : 'Mark Resolved'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
              </div>
            )}

            {coordinations.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#17231E]">
                  <GitMerge className="h-3.5 w-3.5 text-[#176B4D]" />
                  <span>Interdepartmental Coordination Tasks ({coordinations.length})</span>
                </div>
                <div className="space-y-2.5">
                  {coordinations.map((c) => {
                    const isCoordPending = pendingCoordId === c.id && coordMutation.isPending;
                    return (
                      <div
                        key={c.id}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5EBE7] bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] font-semibold text-[#176B4D]">
                              {c.report_code}
                            </span>
                            <span className="rounded-full bg-[#E8F1EC] px-2 py-0.5 text-[10px] font-medium capitalize text-[#176B4D]">
                              {c.department_name} · {c.role_type}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium capitalize text-[#68766F]">
                              {c.status.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="truncate text-xs font-semibold text-[#17231E]">
                            {c.issue_title}
                          </div>
                          <p className="line-clamp-2 text-[11px] text-[#68766F]">{c.task_description}</p>
                          {c.deadline && (
                            <p className="text-[10px] text-[#D99A27]">
                              Deadline: {new Date(c.deadline).toLocaleString()}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Link
                            to={`/worker/tasks/${c.issue_id}`}
                            className="rounded-lg border border-[#E5EBE7] px-2.5 py-1 text-[11px] font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                          >
                            View
                          </Link>
                          {c.status === 'pending' && (
                            <button
                              type="button"
                              disabled={isCoordPending}
                              onClick={() => coordMutation.mutate({ id: c.id, status: 'in_progress' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#176B4D] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
                            >
                              <Play className="h-3 w-3" />
                              {isCoordPending ? 'Starting...' : 'Start'}
                            </button>
                          )}
                          {c.status !== 'completed' && (
                            <button
                              type="button"
                              disabled={isCoordPending}
                              onClick={() => coordMutation.mutate({ id: c.id, status: 'completed' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              {isCoordPending ? 'Saving...' : 'Complete'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {mappedIssues.length > 0 && (
            <div className="rounded-xl border border-[#E5EBE7] bg-white p-3 shadow-2xs xl:sticky xl:top-16 xl:col-span-5">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[#17231E]">
                  Assigned Site Locations ({mappedIssues.length})
                </h2>
                <Link to="/worker/map" className="text-[11px] font-medium text-[#176B4D] hover:underline">
                  Full Map
                </Link>
              </div>
              <MapPanel
                issues={mappedIssues}
                center={[mappedIssues[0].latitude, mappedIssues[0].longitude]}
                zoom={13}
                height="320px"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
