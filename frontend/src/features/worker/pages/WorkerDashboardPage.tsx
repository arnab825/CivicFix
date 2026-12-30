import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CalendarClock,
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
import type { Assignment, Issue, IssueSeverity } from '@/types';
import { MapPanel } from '@/components/map/MapPanel';
import { StatCard } from '@/components/ui/StatCard';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export interface WorkerCoordination {
  id: string;
  issue_id: string;
  report_code: string;
  issue_title: string;
  issue_address?: string | null;
  issue_severity?: IssueSeverity;
  issue_status?: string;
  latitude?: number | null;
  longitude?: number | null;
  department_name: string;
  role_type: string;
  task_description: string;
  status: string;
  deadline?: string | null;
  created_at: string;
  updated_at?: string;
}

type UnifiedStatus = 'pending' | 'in_progress' | 'completed';
type TaskType = 'primary' | 'supporting';
type TaskFilter = 'all' | 'pending' | 'in_progress' | 'completed' | 'primary' | 'supporting';

interface UnifiedTask {
  key: string;
  id: string;
  issueId: string;
  type: TaskType;
  typeLabel: string;
  reportCode: string;
  title: string;
  address?: string | null;
  severity: IssueSeverity;
  departmentName: string;
  deadline?: string | null;
  status: UnifiedStatus;
  notes?: string | null;
  issue?: Issue;
  createdAt: string;
}

const STATUS_BADGE: Record<UnifiedStatus, { label: string; cls: string }> = {
  pending: { label: 'Pending', cls: 'bg-amber-50 text-[#D99A27] border-amber-200' },
  in_progress: { label: 'In Progress', cls: 'bg-blue-50 text-[#3977C5] border-blue-200' },
  completed: { label: 'Completed', cls: 'bg-[#E8F1EC] text-[#176B4D] border-[#176B4D]/25' },
};

export function WorkerDashboardPage() {
  const location = useLocation();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<TaskFilter>(
    location.pathname === '/worker/dashboard' ? 'primary' : 'all',
  );
  const [search, setSearch] = useState('');
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  useEffect(() => {
    setFilter(location.pathname === '/worker/dashboard' ? 'primary' : 'all');
  }, [location.pathname]);

  const {
    data: assignments = [],
    isLoading: loadingAssignments,
    isError: errorAssignments,
    refetch: refetchAssignments,
  } = useQuery({
    queryKey: ['worker-assignments'],
    queryFn: async () => (await api.get<Assignment[]>('/assignments/me')).data,
  });

  const {
    data: coordinations = [],
    isLoading: loadingCoords,
    isError: errorCoords,
    refetch: refetchCoords,
  } = useQuery({
    queryKey: ['worker-coordinations'],
    queryFn: async () => (await api.get<WorkerCoordination[]>('/government/my-coordinations')).data,
  });

  const updateAssignmentMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'accepted' | 'completed' }) => {
      setPendingKey(`primary:${id}`);
      return api.patch(`/assignments/${id}`, {
        status,
        notes: `Marked ${status} by field worker`,
      });
    },
    onSuccess: (_res, vars) => {
      toast.success('Primary assignment updated.');
      queryClient.setQueryData<Assignment[]>(['worker-assignments'], (prev) =>
        prev?.map((a) => (a.id === vars.id ? { ...a, status: vars.status } : a)),
      );
      queryClient.invalidateQueries({ queryKey: ['worker-assignments'] });
    },
    onError: (err: unknown) => {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(detail ?? 'Failed to update assignment.');
    },
    onSettled: () => setPendingKey(null),
  });

  const updateCoordMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'in_progress' | 'completed' }) => {
      setPendingKey(`supporting:${id}`);
      return api.patch(`/government/my-coordinations/${id}`, { status });
    },
    onSuccess: (_res, vars) => {
      toast.success('Supporting task updated.');
      queryClient.setQueryData<WorkerCoordination[]>(['worker-coordinations'], (prev) =>
        prev?.map((c) => (c.id === vars.id ? { ...c, status: vars.status } : c)),
      );
      queryClient.invalidateQueries({ queryKey: ['worker-coordinations'] });
    },
    onError: (err: unknown) => {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(detail ?? 'Failed to update supporting task.');
    },
    onSettled: () => setPendingKey(null),
  });

  const tasks = useMemo<UnifiedTask[]>(() => {
    const primaryTasks: UnifiedTask[] = assignments
      .filter((a) => a.status !== 'rejected')
      .map((a) => ({
        key: `primary:${a.id}`,
        id: a.id,
        issueId: a.issue_id,
        type: 'primary',
        typeLabel: 'Primary Assignment',
        reportCode: a.issue?.report_code ?? a.issue_id,
        title: a.issue?.title ?? 'Assigned Issue',
        address: a.issue?.address,
        severity: a.issue?.severity ?? 'medium',
        departmentName: a.issue?.department?.name ?? 'Assigned Dept',
        deadline: a.issue?.resolution_deadline ?? null,
        status:
          a.status === 'completed'
            ? 'completed'
            : a.status === 'accepted'
              ? 'in_progress'
              : 'pending',
        notes: a.notes,
        issue: a.issue ?? undefined,
        createdAt: a.created_at,
      }));

    const supportingTasks: UnifiedTask[] = coordinations.map((c) => ({
      key: `supporting:${c.id}`,
      id: c.id,
      issueId: c.issue_id,
      type: 'supporting',
      typeLabel: 'Supporting Task',
      reportCode: c.report_code || c.issue_id,
      title: c.issue_title || 'Coordinated Work',
      address: c.issue_address,
      severity: c.issue_severity ?? 'medium',
      departmentName: c.department_name || 'Supporting Dept',
      deadline: c.deadline ?? null,
      status:
        c.status === 'completed'
          ? 'completed'
          : c.status === 'in_progress'
            ? 'in_progress'
            : 'pending',
      notes: c.task_description,
      issue:
        c.latitude != null && c.longitude != null
          ? ({
              id: c.issue_id,
              report_code: c.report_code,
              reporter_id: '',
              title: c.issue_title,
              description: c.task_description,
              severity: c.issue_severity ?? 'medium',
              status: (c.issue_status as Issue['status']) ?? 'assigned',
              latitude: c.latitude,
              longitude: c.longitude,
              address: c.issue_address ?? undefined,
              created_at: c.created_at,
              updated_at: c.updated_at ?? c.created_at,
            } as Issue)
          : undefined,
      createdAt: c.created_at,
    }));

    return [...primaryTasks, ...supportingTasks].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [assignments, coordinations]);

  const totalCount = tasks.length;
  const pendingCount = tasks.filter((t) => t.status === 'pending').length;
  const inProgressCount = tasks.filter((t) => t.status === 'in_progress').length;
  const supportingCount = tasks.filter((t) => t.type === 'supporting').length;
  const primaryCount = tasks.filter((t) => t.type === 'primary').length;
  const completedCount = tasks.filter((t) => t.status === 'completed').length;

  const q = search.trim().toLowerCase();
  const filteredTasks = tasks.filter((t) => {
    if (filter === 'pending' && t.status !== 'pending') return false;
    if (filter === 'in_progress' && t.status !== 'in_progress') return false;
    if (filter === 'completed' && t.status !== 'completed') return false;
    if (filter === 'primary' && t.type !== 'primary') return false;
    if (filter === 'supporting' && t.type !== 'supporting') return false;
    if (q) {
      return (
        t.reportCode.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        (t.address ?? '').toLowerCase().includes(q) ||
        t.departmentName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const mappedIssues: Issue[] = filteredTasks
    .map((t) => t.issue)
    .filter((i): i is Issue => Boolean(i));

  const isLoading = loadingAssignments || loadingCoords;
  const isError = errorAssignments || errorCoords;

  const pendingCoordIssueIds = useMemo(
    () => new Set(coordinations.filter((c) => c.status !== 'completed').map((c) => c.issue_id)),
    [coordinations],
  );

  return (
    <div className="space-y-4 pb-16 lg:pb-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#17231E]">My Work</h1>
          <p className="text-xs text-[#68766F]">
            Unified queue of your primary assignments and supporting department coordination tasks.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-[#68766F]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code, title, department..."
            className="w-full rounded-lg border border-[#E5EBE7] bg-white py-1.5 pl-8 pr-3 text-xs focus:border-[#176B4D] focus:outline-none"
          />
        </div>
      </div>

      {/* 5 Dashboard KPIs */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard
          title="Total Tasks"
          value={totalCount}
          icon={ClipboardList}
          accent="blue"
          active={filter === 'all'}
          onClick={() => setFilter('all')}
        />
        <StatCard
          title="Pending Acceptance"
          value={pendingCount}
          icon={Clock}
          accent="amber"
          active={filter === 'pending'}
          onClick={() => setFilter(filter === 'pending' ? 'all' : 'pending')}
        />
        <StatCard
          title="In Progress"
          value={inProgressCount}
          icon={Wrench}
          accent="blue"
          active={filter === 'in_progress'}
          onClick={() => setFilter(filter === 'in_progress' ? 'all' : 'in_progress')}
        />
        <StatCard
          title="Supporting Tasks"
          value={supportingCount}
          icon={GitMerge}
          accent="amber"
          active={filter === 'supporting'}
          onClick={() => setFilter(filter === 'supporting' ? 'all' : 'supporting')}
        />
        <div className="col-span-2 md:col-span-1">
          <StatCard
            title="Completed Tasks"
            value={completedCount}
            icon={CheckCircle2}
            accent="green"
            active={filter === 'completed'}
            onClick={() => setFilter(filter === 'completed' ? 'all' : 'completed')}
          />
        </div>
      </div>

      {/* 6 Unified Filters */}
      <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#E5EBE7] bg-white p-1 sm:inline-flex sm:flex-wrap">
        {(
          [
            { id: 'all', label: `All Tasks (${totalCount})` },
            { id: 'pending', label: `Pending (${pendingCount})` },
            { id: 'in_progress', label: `In Progress (${inProgressCount})` },
            { id: 'completed', label: `Completed (${completedCount})` },
            { id: 'primary', label: `Primary Assignments (${primaryCount})` },
            { id: 'supporting', label: `Supporting Tasks (${supportingCount})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              filter === tab.id ? 'bg-[#176B4D] text-white' : 'text-[#68766F] hover:text-[#17231E]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : isError ? (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#D94B4B]">
          <span>Failed to load your work queue.</span>
          <button
            type="button"
            onClick={() => {
              void refetchAssignments();
              void refetchCoords();
            }}
            className="rounded-md border border-[#E5EBE7] bg-white px-3 py-1 font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            Retry
          </button>
        </div>
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title={filter === 'completed' ? 'No completed tasks yet' : 'No matching tasks'}
          description="No primary assignments or supporting coordination tasks match your current filter."
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
          <div className={`space-y-2.5 ${mappedIssues.length > 0 ? 'xl:col-span-7' : 'xl:col-span-12'}`}>
            {filteredTasks.map((task) => {
              const isRowPending =
                pendingKey === task.key &&
                (updateAssignmentMutation.isPending || updateCoordMutation.isPending);
              const badge = STATUS_BADGE[task.status];
              return (
                <div
                  key={task.key}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5EBE7] bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        to={`/worker/tasks/${task.issueId}`}
                        className="font-mono text-[11px] font-semibold text-[#176B4D] hover:underline"
                      >
                        {task.reportCode}
                      </Link>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          task.type === 'primary'
                            ? 'bg-[#E8F1EC] text-[#176B4D]'
                            : 'bg-slate-100 text-[#17231E]'
                        }`}
                      >
                        {task.type === 'supporting' && <GitMerge className="h-2.5 w-2.5" />}
                        {task.typeLabel}
                      </span>
                      <PriorityBadge severity={task.severity} />
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <h3 className="truncate text-sm font-semibold text-[#17231E]">{task.title}</h3>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#68766F]">
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="h-3 w-3 shrink-0 text-[#176B4D]" />
                        {task.departmentName}
                      </span>
                      {task.address && (
                        <span className="inline-flex min-w-0 items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0 text-[#176B4D]" />
                          <span className="truncate">{task.address}</span>
                        </span>
                      )}
                      {task.deadline && (
                        <span className="inline-flex items-center gap-1 text-[#D99A27]">
                          <CalendarClock className="h-3 w-3 shrink-0" />
                          Due {new Date(task.deadline).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    {task.type === 'primary' && pendingCoordIssueIds.has(task.issueId) && (
                      <Link
                        to="/worker/coordination"
                        className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-[#D99A27] hover:underline"
                      >
                        <GitMerge className="h-2.5 w-2.5" />
                        Supporting task pending
                      </Link>
                    )}

                    {task.notes && (
                      <p className="line-clamp-1 text-xs text-[#68766F]">{task.notes}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Link
                      to={`/worker/tasks/${task.issueId}`}
                      className="rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                    >
                      Details
                    </Link>
                    {task.status === 'pending' && (
                      <button
                        type="button"
                        disabled={isRowPending}
                        onClick={() =>
                          task.type === 'primary'
                            ? updateAssignmentMutation.mutate({ id: task.id, status: 'accepted' })
                            : updateCoordMutation.mutate({ id: task.id, status: 'in_progress' })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-[#176B4D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
                      >
                        <Play className="h-3 w-3" />
                        {isRowPending
                          ? 'Starting...'
                          : task.type === 'primary'
                            ? 'Accept & Start'
                            : 'Start Task'}
                      </button>
                    )}
                    {task.status === 'in_progress' && (
                      <button
                        type="button"
                        disabled={isRowPending}
                        onClick={() =>
                          task.type === 'primary'
                            ? updateAssignmentMutation.mutate({ id: task.id, status: 'completed' })
                            : updateCoordMutation.mutate({ id: task.id, status: 'completed' })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {isRowPending
                          ? 'Saving...'
                          : task.type === 'primary'
                            ? 'Mark Resolved'
                            : 'Complete'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {mappedIssues.length > 0 && (
            <div className="rounded-xl border border-[#E5EBE7] bg-white p-3 shadow-2xs xl:sticky xl:top-16 xl:col-span-5">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[#17231E]">
                  Assigned Site Locations ({mappedIssues.length})
                </h2>
                <Link
                  to="/worker/map"
                  className="text-[11px] font-medium text-[#176B4D] hover:underline"
                >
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
