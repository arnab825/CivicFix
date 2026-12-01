import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardList, Clock, GitMerge, MapPin, Play, Wrench } from 'lucide-react';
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

  const { data: assignments = [], isLoading } = useQuery({
    queryKey: ['worker-assignments'],
    queryFn: async () => (await api.get<Assignment[]>('/assignments/me')).data,
  });

  const { data: coordinations = [] } = useQuery({
    queryKey: ['worker-coordinations'],
    queryFn: async () => (await api.get<WorkerCoordination[]>('/government/my-coordinations')).data,
  });

  const coordMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'in_progress' | 'completed' }) =>
      api.patch(`/government/my-coordinations/${id}`, { status }),
    onSuccess: () => {
      toast.success('Coordination task updated.');
      queryClient.invalidateQueries({ queryKey: ['worker-coordinations'] });
    },
    onError: () => toast.error('Failed to update coordination task.'),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      api.patch(`/assignments/${id}`, { status, notes: `Marked ${status} by field worker` }),
    onSuccess: () => {
      toast.success('Assignment status updated.');
      queryClient.invalidateQueries({ queryKey: ['worker-assignments'] });
    },
    onError: (err: unknown) => {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(detail ?? 'Failed to update assignment.');
    },
  });

  const pendingCount = assignments.filter((a) => a.status === 'pending').length;
  const activeCount = assignments.filter((a) => a.status === 'accepted').length;
  const completedCount = assignments.filter((a) => a.status === 'completed').length;

  const filtered = assignments.filter((a) => {
    if (tab === 'active') return a.status === 'pending' || a.status === 'accepted';
    if (tab === 'completed') return a.status === 'completed';
    return true;
  });

  const mappedIssues: Issue[] = filtered
    .map((a) => a.issue)
    .filter((i): i is Issue => Boolean(i));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
            Field Worker Assignments
          </h1>
          <p className="mt-1 text-sm text-[#68766F]">
            Accept dispatched tasks, inspect site locations, and mark field work resolved.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-[#E5EBE7] bg-white p-1">
          {(
            [
              { id: 'active', label: 'Active' },
              { id: 'completed', label: 'Completed' },
              { id: 'all', label: 'All' },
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Assigned" value={assignments.length} icon={ClipboardList} accent="blue" />
        <StatCard title="Pending Acceptance" value={pendingCount} icon={Clock} accent="amber" />
        <StatCard title="In Progress" value={activeCount} icon={Wrench} accent="blue" />
        <StatCard title="Completed" value={completedCount} icon={CheckCircle2} accent="green" />
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title={tab === 'completed' ? 'No completed tasks yet' : 'No active assignments'}
          description={
            tab === 'completed'
              ? 'Tasks you mark as resolved will appear here.'
              : 'You currently have no active assigned field work. New dispatches will appear here.'
          }
        />
      ) : (
        <div className="space-y-6">
          {mappedIssues.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-[#17231E]">Assigned Site Locations</h2>
              <MapPanel
                issues={mappedIssues}
                center={[mappedIssues[0].latitude, mappedIssues[0].longitude]}
                zoom={13}
                height="260px"
              />
            </div>
          )}

          <div className="space-y-4">
          {filtered.map((a) => (
            <div
              key={a.id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs sm:flex-row sm:items-center"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/worker/tasks/${a.issue_id}`}
                    className="font-mono text-xs font-medium text-[#176B4D] hover:underline"
                  >
                    {a.issue?.report_code ?? a.issue_id}
                  </Link>
                  {a.issue && <PriorityBadge severity={a.issue.severity} />}
                  {a.issue && <StatusBadge status={a.issue.status} />}
                </div>
                <h3 className="text-base font-semibold text-[#17231E]">
                  {a.issue?.title ?? 'Assigned Issue'}
                </h3>
                {a.issue?.address && (
                  <p className="flex items-center gap-1.5 text-xs text-[#68766F]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#176B4D]" />
                    <span>{a.issue.address}</span>
                  </p>
                )}
                {a.notes && <p className="text-sm text-[#68766F]">{a.notes}</p>}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Link
                  to={`/worker/tasks/${a.issue_id}`}
                  className="rounded-lg border border-[#E5EBE7] px-3 py-2 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                >
                  View Details
                </Link>
                {a.status === 'pending' && (
                  <button
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() => updateMutation.mutate({ id: a.id, status: 'accepted' })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Accept &amp; Start
                  </button>
                )}
                {a.status === 'accepted' && (
                  <button
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() => updateMutation.mutate({ id: a.id, status: 'completed' })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Resolved
                  </button>
                )}
              </div>
            </div>
          ))}
          </div>
        </div>
      )}

      {coordinations.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#17231E]">
            <GitMerge className="h-4 w-4 text-[#176B4D]" />
            <span>Interdepartmental Coordination Tasks ({coordinations.length})</span>
          </div>
          <div className="space-y-3">
            {coordinations.map((c) => (
              <div
                key={c.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#176B4D]">{c.report_code}</span>
                    <span className="rounded-full bg-[#E8F1EC] px-2 py-0.5 text-[11px] font-medium text-[#176B4D] capitalize">
                      {c.department_name} · {c.role_type}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#68766F] capitalize">
                      {c.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-[#17231E]">{c.issue_title}</div>
                  <p className="text-xs text-[#68766F]">{c.task_description}</p>
                  {c.deadline && (
                    <p className="text-xs text-[#D99A27]">
                      Target deadline: {new Date(c.deadline).toLocaleString()}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    to={`/worker/tasks/${c.issue_id}`}
                    className="rounded-lg border border-[#E5EBE7] px-3 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                  >
                    View Issue
                  </Link>
                  {c.status === 'pending' && (
                    <button
                      type="button"
                      disabled={coordMutation.isPending}
                      onClick={() => coordMutation.mutate({ id: c.id, status: 'in_progress' })}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#176B4D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Start
                    </button>
                  )}
                  {c.status !== 'completed' && (
                    <button
                      type="button"
                      disabled={coordMutation.isPending}
                      onClick={() => coordMutation.mutate({ id: c.id, status: 'completed' })}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Complete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
