import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, Clock, HardHat, Search, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { StatCard } from '@/components/ui/StatCard';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

interface DepartmentOption {
  id: string;
  name: string;
}

interface WorkforceResponse {
  active_workers: number;
  pending_approval: number;
  workers: {
    id: string;
    full_name: string;
    email: string;
    avatar_url?: string | null;
    department_id?: string | null;
    department: string;
    is_active: boolean;
    availability: string;
    active_assignments: number;
    completed_assignments: number;
    complexity_weighted_load: number;
  }[];
}

type WorkforceFilter = 'all' | 'active' | 'pending' | 'unassigned';

export function GovernmentWorkforcePage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<WorkforceFilter>('all');
  const [search, setSearch] = useState('');
  const [pendingWorkerId, setPendingWorkerId] = useState<string | null>(null);

  const {
    data,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['government-workforce'],
    queryFn: async () => (await api.get<WorkforceResponse>('/government/workforce')).data,
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => (await api.get<DepartmentOption[]>('/departments')).data,
  });

  const assignDeptMutation = useMutation({
    mutationFn: async ({ workerId, departmentId }: { workerId: string; departmentId: string }) => {
      setPendingWorkerId(workerId);
      return api.patch(`/users/${workerId}/role`, {
        role: 'field_worker',
        department_id: departmentId || null,
      });
    },
    onSuccess: () => {
      toast.success('Worker department updated.');
      queryClient.invalidateQueries({ queryKey: ['government-workforce'] });
      queryClient.invalidateQueries({ queryKey: ['field-workers'] });
    },
    onError: () => toast.error('Failed to update worker department.'),
    onSettled: () => setPendingWorkerId(null),
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;

  if (isError) {
    return (
      <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#D94B4B]">
        <span>Failed to load workforce data.</span>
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

  const workers = data?.workers ?? [];
  const unassignedCount = workers.filter((w) => !w.department_id).length;
  const totalActiveTasks = workers.reduce((sum, w) => sum + w.active_assignments, 0);
  const totalCompletedTasks = workers.reduce((sum, w) => sum + w.completed_assignments, 0);

  const q = search.trim().toLowerCase();
  const filteredWorkers = workers.filter((w) => {
    if (filter === 'active' && !w.is_active) return false;
    if (filter === 'pending' && w.is_active) return false;
    if (filter === 'unassigned' && w.department_id) return false;
    if (q) {
      return (
        w.full_name.toLowerCase().includes(q) ||
        w.email.toLowerCase().includes(q) ||
        w.department.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#17231E]">
            Workforce Management
          </h1>
          <p className="text-xs text-[#68766F]">
            Allocate departments, monitor crew availability, and balance assignment workload. Account approvals are handled in User Management.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/admin/users"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            <Users className="h-3.5 w-3.5 text-[#176B4D]" />
            User Approvals
          </Link>
          <Link
            to="/admin/departments"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            <Building2 className="h-3.5 w-3.5 text-[#176B4D]" />
            Departments
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          title="Active Field Workers"
          value={data?.active_workers ?? 0}
          icon={HardHat}
          accent="green"
          active={filter === 'active'}
          onClick={() => setFilter(filter === 'active' ? 'all' : 'active')}
        />
        <StatCard
          title="Awaiting Approval"
          value={data?.pending_approval ?? 0}
          icon={Clock}
          accent="amber"
          active={filter === 'pending'}
          onClick={() => setFilter(filter === 'pending' ? 'all' : 'pending')}
        />
        <StatCard
          title="Active Assignments"
          value={totalActiveTasks}
          subtitle={`${unassignedCount} unassigned dept`}
          icon={Users}
          accent="blue"
          active={filter === 'unassigned'}
          onClick={() => setFilter(filter === 'unassigned' ? 'all' : 'unassigned')}
        />
        <StatCard
          title="Completed Tasks"
          value={totalCompletedTasks}
          icon={CheckCircle2}
          accent="green"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
        <div className="flex flex-col justify-between gap-2.5 border-b border-[#E5EBE7] px-3.5 py-2.5 sm:flex-row sm:items-center">
          <div className="inline-flex flex-wrap rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-0.5">
            {(
              [
                { id: 'all', label: `All (${workers.length})` },
                { id: 'active', label: `Active (${data?.active_workers ?? 0})` },
                { id: 'pending', label: `Pending (${data?.pending_approval ?? 0})` },
                { id: 'unassigned', label: `No Dept (${unassignedCount})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  filter === t.id ? 'bg-[#176B4D] text-white' : 'text-[#68766F] hover:text-[#17231E]'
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
              placeholder="Search worker or department..."
              className="w-full rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] py-1.5 pl-8 pr-3 text-xs focus:border-[#176B4D] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-[11px] font-semibold uppercase tracking-wider text-[#68766F]">
              <tr>
                <th className="px-3.5 py-2.5">Worker</th>
                <th className="px-3.5 py-2.5">Department Allocation</th>
                <th className="px-3.5 py-2.5">Availability</th>
                <th className="px-3.5 py-2.5">Active / Completed</th>
                <th className="px-3.5 py-2.5">Workload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EBE7]">
              {filteredWorkers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#68766F]">
                    <Users className="mx-auto mb-1 h-5 w-5" />
                    No field workers match the current filter.
                  </td>
                </tr>
              ) : (
                filteredWorkers.map((w) => {
                  const rowBusy = pendingWorkerId === w.id && assignDeptMutation.isPending;
                  return (
                    <tr key={w.id} className="hover:bg-[#F8FAF9]">
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center gap-2.5">
                          {w.avatar_url ? (
                            <img
                              src={w.avatar_url}
                              alt={w.full_name}
                              referrerPolicy="no-referrer"
                              className="h-8 w-8 shrink-0 rounded-full border border-[#E5EBE7] object-cover"
                            />
                          ) : (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E8F1EC] text-[11px] font-semibold text-[#176B4D]">
                              {w.full_name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-[#17231E]">{w.full_name}</div>
                            <div className="truncate text-[11px] text-[#68766F]">{w.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <select
                          aria-label={`Assign department for ${w.full_name}`}
                          value={w.department_id ?? ''}
                          onChange={(e) =>
                            assignDeptMutation.mutate({ workerId: w.id, departmentId: e.target.value })
                          }
                          disabled={rowBusy}
                          className="rounded-lg border border-[#E5EBE7] bg-white py-1 pl-2.5 pr-8 text-xs font-medium text-[#17231E] focus:border-[#176B4D] focus:outline-none disabled:opacity-50"
                        >
                          <option value="">Unassigned</option>
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3.5 py-2.5">
                        {!w.is_active ? (
                          <Link
                            to="/admin/users"
                            className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-[#D99A27] hover:underline"
                          >
                            Pending Approval
                          </Link>
                        ) : (
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              w.availability === 'Available'
                                ? 'bg-[#E8F1EC] text-[#176B4D]'
                                : w.availability === 'Busy'
                                  ? 'bg-amber-50 text-[#D99A27]'
                                  : 'bg-slate-100 text-[#68766F]'
                            }`}
                          >
                            {w.availability}
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs text-[#17231E]">
                        {w.active_assignments} active · {w.completed_assignments} completed
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-xs text-[#176B4D]">
                        {w.complexity_weighted_load} pts
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
